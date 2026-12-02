// Ghép mặt (face swap) chạy local bằng ONNX trên CPU:
// YuNet nhận diện mặt + 5 điểm mốc -> ArcFace (w600k_r50) đọc khuôn
// mặt nguồn thành embedding 512 -> INSwapper 128 ghép mặt nguồn lên
// mặt đích đã căn chỉnh -> dán ngược lại với mặt nạ mềm (thu nhỏ +
// làm mờ viền) như InsightFace/ReActor. Model tải lần đầu vào
// userData/models (ArcFace 174 MB + INSwapper 554 MB).
import fs from 'node:fs'
import path from 'node:path'
import { probeImageSize, readRawRgb, writeRawRgb } from './ffmpeg'
import {
  detectFacesDetailed,
  ensureModel,
  getModelSession,
  loadOrt,
  type FaceDetection,
} from './onnx'
import { log } from '../logger'
import { tr, tf } from '../i18n'

type Pt = { x: number; y: number }
/** Ma trận affine 2x3: [a b tx; c d ty]. */
type Mat = [number, number, number, number, number, number]

/** 5 điểm chuẩn ArcFace cho khung 112 (mắt trái khung, mắt phải khung,
 *  mũi, miệng trái khung, miệng phải khung). */
const ARCFACE_DST: Pt[] = [
  { x: 38.2946, y: 51.6963 },
  { x: 73.5318, y: 51.5014 },
  { x: 56.0252, y: 71.7366 },
  { x: 41.5493, y: 92.3655 },
  { x: 70.7299, y: 92.2041 },
]

/** Điểm đích cho INSwapper 128: chuẩn ArcFace dịch +8 theo X
 *  (InsightFace norm_crop với image_size=128). */
const SWAP_DST: Pt[] = ARCFACE_DST.map((p) => ({ x: p.x + 8, y: p.y }))

/**
 * Biến đổi tương đồng (xoay + tỉ lệ đều + dịch, không lật) khớp 5 điểm
 * nguồn -> điểm đích theo bình phương tối thiểu (kiểu
 * estimateAffinePartial2D của OpenCV).
 */
function similarityTransform(src: Pt[], dst: Pt[]): Mat {
  const n = src.length
  let sx = 0
  let sy = 0
  let dx = 0
  let dy = 0
  for (let i = 0; i < n; i++) {
    sx += src[i].x
    sy += src[i].y
    dx += dst[i].x
    dy += dst[i].y
  }
  sx /= n
  sy /= n
  dx /= n
  dy /= n
  let numA = 0
  let numB = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    const x = src[i].x - sx
    const y = src[i].y - sy
    const u = dst[i].x - dx
    const v = dst[i].y - dy
    numA += x * u + y * v
    numB += x * v - y * u
    den += x * x + y * y
  }
  const a = numA / den
  const b = numB / den
  // dst = [[a,-b],[b,a]] * src + t
  return [a, -b, dx - (a * sx - b * sy), b, a, dy - (b * sx + a * sy)]
}

function invertMat(m: Mat): Mat {
  const [a, b, tx, c, d, ty] = m
  const det = a * d - b * c
  const ia = d / det
  const ib = -b / det
  const ic = -c / det
  const id = a / det
  return [ia, ib, -(ia * tx + ib * ty), ic, id, -(ic * tx + id * ty)]
}

function applyMat(m: Mat, x: number, y: number): Pt {
  return { x: m[0] * x + m[1] * y + m[2], y: m[3] * x + m[4] * y + m[5] }
}

/** Lấy mẫu song tuyến tính 1 kênh màu; ngoài khung trả 0. */
function sampleBilinear(
  data: Buffer | Float32Array,
  w: number,
  h: number,
  channels: number,
  x: number,
  y: number,
  ch: number
): number {
  if (x < -0.5 || y < -0.5 || x > w - 0.5 || y > h - 0.5) return 0
  const x0 = Math.max(0, Math.floor(x))
  const y0 = Math.max(0, Math.floor(y))
  const x1 = Math.min(w - 1, x0 + 1)
  const y1 = Math.min(h - 1, y0 + 1)
  const fx = Math.min(1, Math.max(0, x - x0))
  const fy = Math.min(1, Math.max(0, y - y0))
  const idx = (xx: number, yy: number) => data[(yy * w + xx) * channels + ch]
  const top = idx(x0, y0) * (1 - fx) + idx(x1, y0) * fx
  const bot = idx(x0, y1) * (1 - fx) + idx(x1, y1) * fx
  return top * (1 - fy) + bot * fy
}

/** Warp ảnh RGB theo M (nguồn -> đích) ra khung outW x outH. */
function warpRgb(
  src: Buffer,
  sw: number,
  sh: number,
  m: Mat,
  outW: number,
  outH: number
): Buffer {
  const inv = invertMat(m)
  const out = Buffer.alloc(outW * outH * 3)
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const p = applyMat(inv, x, y)
      for (let ch = 0; ch < 3; ch++) {
        out[(y * outW + x) * 3 + ch] = Math.round(
          sampleBilinear(src, sw, sh, 3, p.x, p.y, ch)
        )
      }
    }
  }
  return out
}

/** Điểm mốc YuNet (chuẩn hóa 0-1) -> pixel. Thứ tự YuNet: mắt phải
 *  người (= trái khung khi mặt chính diện), mắt trái người, mũi,
 *  miệng phải người, miệng trái người — khớp thứ tự ARCFACE_DST. */
function landmarksPx(face: FaceDetection, w: number, h: number): Pt[] {
  return face.landmarks.map((p) => ({ x: p.x * w, y: p.y * h }))
}

function faceArea(face: FaceDetection): number {
  return face.box.w * face.box.h
}

function l2Normalize(v: Float32Array): Float32Array {
  let s = 0
  for (let i = 0; i < v.length; i++) s += v[i] * v[i]
  const n = Math.sqrt(s) || 1
  const out = new Float32Array(v.length)
  for (let i = 0; i < v.length; i++) out[i] = v[i] / n
  return out
}

/** Đọc embedding khuôn mặt lớn nhất trong ảnh (ArcFace 112). */
async function faceEmbedding(opts: {
  source: string
  modelsDir: string
  runId?: string
  onProgress?: (note: string) => void
}): Promise<Float32Array> {
  const faces = await detectFacesDetailed({
    source: opts.source,
    modelsDir: opts.modelsDir,
    runId: opts.runId,
    onProgress: opts.onProgress,
  })
  if (!faces.length) {
    throw new Error(
      tr('Không tìm thấy khuôn mặt trong ảnh mặt nguồn. Chọn ảnh có khuôn mặt rõ, nhìn thẳng.')
    )
  }
  const face = faces.reduce((a, b) => (faceArea(b) > faceArea(a) ? b : a))
  const { data, width, height } = await readRawRgb(opts.source, 4096, {
    runId: opts.runId,
  })
  const m = similarityTransform(landmarksPx(face, width, height), ARCFACE_DST)
  const aligned = warpRgb(data, width, height, m, 112, 112)
  const ort = loadOrt()
  await ensureModel(opts.modelsDir, 'arcface', opts.onProgress)
  const session = await getModelSession(opts.modelsDir, 'arcface')
  const input = new Float32Array(3 * 112 * 112)
  for (let i = 0; i < 112 * 112; i++) {
    input[i] = (aligned[i * 3] - 127.5) / 127.5
    input[112 * 112 + i] = (aligned[i * 3 + 1] - 127.5) / 127.5
    input[2 * 112 * 112 + i] = (aligned[i * 3 + 2] - 127.5) / 127.5
  }
  const outputs = await session.run({
    [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, 112, 112]),
  })
  const emb = outputs[session.outputNames[0]].data
  return l2Normalize(Float32Array.from(emb))
}

// --- Đọc ma trận emap từ file ONNX của INSwapper ---------------------
// INSwapper cần latent = normalize(embedding * emap); emap là
// initializer cuối (512x512) trong graph. Đọc protobuf tối giản rồi
// cache ra file .bin để lần sau khỏi đọc lại 554 MB.

function readVarint(buf: Buffer, pos: number): [number, number] {
  let result = 0
  let shift = 0
  let p = pos
  for (;;) {
    const byte = buf[p++]
    result += (byte & 0x7f) * 2 ** shift
    if ((byte & 0x80) === 0) break
    shift += 7
  }
  return [result, p]
}

type ProtoField = { field: number; wire: number; start: number; end: number; value: number }

function* protoFields(buf: Buffer, start: number, end: number): Generator<ProtoField> {
  let pos = start
  while (pos < end) {
    const [tag, p1] = readVarint(buf, pos)
    const field = Math.floor(tag / 8)
    const wire = tag % 8
    pos = p1
    if (wire === 0) {
      const [value, p2] = readVarint(buf, pos)
      yield { field, wire, start: pos, end: p2, value }
      pos = p2
    } else if (wire === 2) {
      const [len, p2] = readVarint(buf, pos)
      yield { field, wire, start: p2, end: p2 + len, value: len }
      pos = p2 + len
    } else if (wire === 5) {
      yield { field, wire, start: pos, end: pos + 4, value: 0 }
      pos += 4
    } else if (wire === 1) {
      yield { field, wire, start: pos, end: pos + 8, value: 0 }
      pos += 8
    } else {
      throw new Error(tf('protobuf wire type lạ: {0}', wire))
    }
  }
}

function parseEmap(modelPath: string): Float32Array {
  const buf = fs.readFileSync(modelPath)
  // ModelProto: field 7 = graph.
  let graph: ProtoField | null = null
  for (const f of protoFields(buf, 0, buf.length)) {
    if (f.field === 7 && f.wire === 2) graph = f
  }
  if (!graph) throw new Error(tr('Không đọc được graph trong file INSwapper'))
  // GraphProto: field 5 = initializer (TensorProto, lặp).
  let found: Float32Array | null = null
  for (const init of protoFields(buf, graph.start, graph.end)) {
    if (init.field !== 5 || init.wire !== 2) continue
    const dims: number[] = []
    let raw: ProtoField | null = null
    let floats: ProtoField | null = null
    for (const tf of protoFields(buf, init.start, init.end)) {
      if (tf.field === 1 && tf.wire === 2) {
        let pos = tf.start
        while (pos < tf.end) {
          const [v, p2] = readVarint(buf, pos)
          dims.push(v)
          pos = p2
        }
      } else if (tf.field === 1 && tf.wire === 0) {
        dims.push(tf.value)
      } else if (tf.field === 9 && tf.wire === 2) {
        raw = tf
      } else if (tf.field === 4 && tf.wire === 2) {
        floats = tf
      }
    }
    if (dims.length === 2 && dims[0] === 512 && dims[1] === 512) {
      if (raw) {
        const bytes = buf.subarray(raw.start, raw.end)
        found = new Float32Array(
          bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
        )
      } else if (floats) {
        const bytes = buf.subarray(floats.start, floats.end)
        found = new Float32Array(
          bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
        )
      }
    }
  }
  if (!found || found.length !== 512 * 512) {
    throw new Error(tr('Không tìm thấy ma trận emap 512x512 trong file INSwapper'))
  }
  return found
}

let emapCache: Float32Array | null = null

async function loadEmap(modelsDir: string, modelPath: string): Promise<Float32Array> {
  if (emapCache) return emapCache
  const cachePath = path.join(modelsDir, 'inswapper_emap.bin')
  if (fs.existsSync(cachePath) && fs.statSync(cachePath).size === 512 * 512 * 4) {
    const bytes = fs.readFileSync(cachePath)
    emapCache = new Float32Array(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    )
    return emapCache
  }
  log('info', tr('[faceswap] Đang đọc ma trận emap từ INSwapper (lần đầu)…'))
  const emap = parseEmap(modelPath)
  fs.writeFileSync(cachePath, Buffer.from(emap.buffer))
  emapCache = emap
  return emap
}

// --- Dán mặt đã ghép ngược về ảnh đích -------------------------------

/** Thu nhỏ mặt nạ (erode hộp, tách trục) trên mảng float 0..255. */
function erodeMask(mask: Float32Array, w: number, h: number, k: number): Float32Array {
  if (k <= 0) return mask
  const tmp = new Float32Array(w * h)
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = Infinity
      for (let dx = -k; dx <= k; dx++) {
        const xx = Math.min(w - 1, Math.max(0, x + dx))
        m = Math.min(m, mask[y * w + xx])
      }
      tmp[y * w + x] = m
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = Infinity
      for (let dy = -k; dy <= k; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy))
        m = Math.min(m, tmp[yy * w + x])
      }
      out[y * w + x] = m
    }
  }
  return out
}

/** Làm mờ hộp 3 lượt (xấp xỉ Gaussian) trên mảng float. */
function blurMask(mask: Float32Array, w: number, h: number, r: number): Float32Array {
  if (r <= 0) return mask
  let cur = mask
  for (let pass = 0; pass < 3; pass++) {
    const tmp = new Float32Array(w * h)
    const out = new Float32Array(w * h)
    for (let y = 0; y < h; y++) {
      let acc = 0
      for (let x = -r; x <= r; x++) acc += cur[y * w + Math.min(w - 1, Math.max(0, x))]
      for (let x = 0; x < w; x++) {
        tmp[y * w + x] = acc / (2 * r + 1)
        const xOut = Math.max(0, x - r)
        const xIn = Math.min(w - 1, x + r + 1)
        acc += cur[y * w + xIn] - cur[y * w + xOut]
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0
      for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x]
      for (let y = 0; y < h; y++) {
        out[y * w + x] = acc / (2 * r + 1)
        const yOut = Math.max(0, y - r)
        const yIn = Math.min(h - 1, y + r + 1)
        acc += tmp[yIn * w + x] - tmp[yOut * w + x]
      }
    }
    cur = out
  }
  return cur
}

/**
 * Dán mặt 128 đã ghép vào ảnh đích tại vị trí theo M (đích -> 128):
 * mặt nạ trắng warp ngược, thu nhỏ + làm mờ viền rồi trộn.
 */
function pasteBack(
  target: Buffer,
  tw: number,
  th: number,
  swapped: Buffer,
  m: Mat
): void {
  const inv = invertMat(m)
  const corners = [
    applyMat(inv, 0, 0),
    applyMat(inv, 128, 0),
    applyMat(inv, 128, 128),
    applyMat(inv, 0, 128),
  ]
  const x0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.x))))
  const x1 = Math.min(tw - 1, Math.ceil(Math.max(...corners.map((c) => c.x))))
  const y0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.y))))
  const y1 = Math.min(th - 1, Math.ceil(Math.max(...corners.map((c) => c.y))))
  const bw = x1 - x0 + 1
  const bh = y1 - y0 + 1
  if (bw <= 0 || bh <= 0) return
  const faceRegion = new Float32Array(bw * bh * 3)
  let mask: Float32Array = new Float32Array(bw * bh)
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const q = applyMat(m, x0 + x, y0 + y)
      const inside = q.x >= 0 && q.x < 128 && q.y >= 0 && q.y < 128
      mask[y * bw + x] = inside ? 255 : 0
      if (inside) {
        for (let ch = 0; ch < 3; ch++) {
          faceRegion[(y * bw + x) * 3 + ch] = sampleBilinear(
            swapped,
            128,
            128,
            3,
            q.x,
            q.y,
            ch
          )
        }
      }
    }
  }
  const maskSize = Math.round(Math.sqrt(bw * bh))
  mask = erodeMask(mask, bw, bh, Math.max(Math.floor(maskSize / 10), 10))
  mask = blurMask(mask, bw, bh, Math.max(Math.floor(maskSize / 20), 5))
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const a = Math.min(1, Math.max(0, mask[y * bw + x] / 255))
      if (a <= 0) continue
      const ti = ((y0 + y) * tw + (x0 + x)) * 3
      const fi = (y * bw + x) * 3
      for (let ch = 0; ch < 3; ch++) {
        target[ti + ch] = Math.round(
          faceRegion[fi + ch] * a + target[ti + ch] * (1 - a)
        )
      }
    }
  }
}

/**
 * Ghép mặt từ ảnh nguồn lên ảnh đích. Trả số khuôn mặt đã ghép.
 * allFaces=false: chỉ ghép khuôn mặt lớn nhất.
 */
export async function swapFace(opts: {
  sourceFacePath: string
  targetPath: string
  outputPath: string
  modelsDir: string
  runId?: string
  allFaces?: boolean
  onProgress?: (note: string) => void
}): Promise<{ faces: number }> {
  const ort = loadOrt()
  opts.onProgress?.(tr('Đang đọc khuôn mặt nguồn…'))
  const embedding = await faceEmbedding({
    source: opts.sourceFacePath,
    modelsDir: opts.modelsDir,
    runId: opts.runId,
    onProgress: opts.onProgress,
  })
  const faces = await detectFacesDetailed({
    source: opts.targetPath,
    modelsDir: opts.modelsDir,
    runId: opts.runId,
    onProgress: opts.onProgress,
  })
  if (!faces.length) {
    throw new Error(tr('Không tìm thấy khuôn mặt nào trong ảnh đích để ghép.'))
  }
  const targets = opts.allFaces
    ? faces
    : [faces.reduce((a, b) => (faceArea(b) > faceArea(a) ? b : a))]
  await ensureModel(opts.modelsDir, 'inswapper', opts.onProgress)
  const modelPath = path.join(opts.modelsDir, 'inswapper_128.onnx')
  const emap = await loadEmap(opts.modelsDir, modelPath)
  const session = await getModelSession(opts.modelsDir, 'inswapper')
  // latent = normalize(embedding * emap)
  const latentRaw = new Float32Array(512)
  for (let j = 0; j < 512; j++) {
    let s = 0
    for (let i = 0; i < 512; i++) s += embedding[i] * emap[i * 512 + j]
    latentRaw[j] = s
  }
  const latent = l2Normalize(latentRaw)
  const { data, width, height } = await readRawRgb(opts.targetPath, 8192, {
    runId: opts.runId,
  })
  const work = Buffer.from(data)
  let done = 0
  for (const face of targets) {
    opts.onProgress?.(
      targets.length > 1
        ? tf('Đang ghép mặt {0}/{1}…', done + 1, targets.length)
        : tr('Đang ghép mặt…')
    )
    const m = similarityTransform(landmarksPx(face, width, height), SWAP_DST)
    const aligned = warpRgb(work, width, height, m, 128, 128)
    const input = new Float32Array(3 * 128 * 128)
    for (let i = 0; i < 128 * 128; i++) {
      input[i] = aligned[i * 3] / 255
      input[128 * 128 + i] = aligned[i * 3 + 1] / 255
      input[2 * 128 * 128 + i] = aligned[i * 3 + 2] / 255
    }
    const outputs = await session.run({
      [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, 128, 128]),
      [session.inputNames[1]]: new ort.Tensor('float32', latent, [1, 512]),
    })
    const pred = outputs[session.outputNames[0]].data
    const swapped = Buffer.alloc(128 * 128 * 3)
    for (let i = 0; i < 128 * 128; i++) {
      for (let ch = 0; ch < 3; ch++) {
        const v = pred[ch * 128 * 128 + i]
        swapped[i * 3 + ch] = Math.max(0, Math.min(255, Math.round(v * 255)))
      }
    }
    pasteBack(work, width, height, swapped, m)
    done++
  }
  await writeRawRgb(work, width, height, opts.outputPath, { runId: opts.runId })
  log('info', tr('[faceswap] Ghép mặt xong'), { faces: done, size: `${width}x${height}` })
  return { faces: done }
}
