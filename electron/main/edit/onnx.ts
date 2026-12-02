// Model nhẹ chạy local qua onnxruntime-node: BiRefNet-lite (tách nền) +
// YuNet (nhận diện mặt). File ONNX tải lần đầu vào userData/models rồi
// cache (không nhúng vào repo vì file nhị phân lớn).
import fs from 'node:fs'
import path from 'node:path'
import { probeImageSize, readRawRgbSized, writeRawRgb } from './ffmpeg'
import { log } from '../logger'
import type { EditFaceBox } from '../../../src/types/ipc'
import { tr, tf } from '../i18n'

type OrtModule = {
  InferenceSession: {
    create: (
      modelPath: string,
      options?: Record<string, unknown>
    ) => Promise<OrtSession>
  }
  Tensor: new (
    type: string,
    data: Float32Array,
    dims: number[]
  ) => unknown
}

export type OrtSession = {
  inputNames: string[]
  outputNames: string[]
  run: (
    feeds: Record<string, unknown>
  ) => Promise<Record<string, { data: Float32Array; dims: number[] }>>
}

let ortCache: OrtModule | null = null

export function loadOrt(): OrtModule {
  if (ortCache) return ortCache
  try {
    // onnxruntime-node là external trong esbuild (native module).
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    ortCache = require('onnxruntime-node') as OrtModule
    return ortCache
  } catch (e) {
    throw new Error(
      tf('Chưa nạp được onnxruntime-node (cần cho Tách nền / Nhận diện mặt): {0}. Cài lại app hoặc chạy npm install trong thư mục app.', e instanceof Error ? e.message : String(e))
    )
  }
}

export type ModelId = 'yunet' | 'birefnet' | 'arcface' | 'inswapper'

const MODEL_SOURCES: Record<
  ModelId,
  { file: string; urls: string[]; label: string; minBytes?: number }
> = {
  yunet: {
    file: 'face_detection_yunet_2023mar.onnx',
    label: tr('YuNet (nhận diện mặt)'),
    urls: [
      'https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx',
      'https://huggingface.co/opencv/face_detection_yunet/resolve/main/face_detection_yunet_2023mar.onnx',
    ],
  },
  arcface: {
    file: 'w600k_r50.onnx',
    label: tr('ArcFace (đọc khuôn mặt, 174 MB)'),
    minBytes: 150_000_000,
    urls: [
      'https://huggingface.co/immich-app/buffalo_l/resolve/main/recognition/model.onnx',
    ],
  },
  inswapper: {
    file: 'inswapper_128.onnx',
    label: tr('INSwapper (ghép mặt, 554 MB)'),
    minBytes: 500_000_000,
    urls: [
      'https://huggingface.co/ezioruan/inswapper_128.onnx/resolve/main/inswapper_128.onnx',
    ],
  },
  birefnet: {
    file: 'birefnet-general-lite.onnx',
    label: tr('BiRefNet-lite (tách nền)'),
    urls: [
      'https://github.com/danielgatis/rembg/releases/download/v0.0.0/BiRefNet-general-bb_swin_v1_tiny-epoch_232.onnx',
    ],
  },
}

const downloading = new Map<ModelId, Promise<string>>()

/** Đảm bảo file model có trong modelsDir; thiếu thì tải (có báo tiến trình). */
export async function ensureModel(
  modelsDir: string,
  id: ModelId,
  onProgress?: (note: string) => void
): Promise<string> {
  const src = MODEL_SOURCES[id]
  const dest = path.join(modelsDir, src.file)
  if (fs.existsSync(dest) && fs.statSync(dest).size > (src.minBytes ?? 10_000)) return dest
  const pending = downloading.get(id)
  if (pending) return pending
  const task = (async () => {
    fs.mkdirSync(modelsDir, { recursive: true })
    let lastErr = ''
    for (const url of src.urls) {
      try {
        onProgress?.(tf('Đang tải model {0}…', src.label))
        const res = await fetch(url, { redirect: 'follow' })
        if (!res.ok || !res.body) {
          lastErr = `HTTP ${res.status}`
          continue
        }
        const total = Number(res.headers.get('content-length') ?? 0)
        const tmp = `${dest}.part`
        const ws = fs.createWriteStream(tmp)
        let got = 0
        const reader = res.body.getReader()
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          if (value) {
            ws.write(Buffer.from(value))
            got += value.length
            if (total > 0) {
              onProgress?.(
                tf('Đang tải model {0}: {1}%', src.label, Math.round((got / total) * 100))
              )
            }
          }
        }
        await new Promise<void>((resolve, reject) => {
          ws.end(() => resolve())
          ws.on('error', reject)
        })
        if (fs.statSync(tmp).size < (src.minBytes ?? 10_000)) {
          lastErr = tr('file tải về chưa đủ (mạng đứt giữa chừng)')
          continue
        }
        fs.renameSync(tmp, dest)
        onProgress?.(tf('Đã tải xong model {0}', src.label))
        return dest
      } catch (e) {
        lastErr = e instanceof Error ? e.message : String(e)
      }
    }
    throw new Error(
      tf('Không tải được model {0} ({1}). Kiểm tra mạng rồi thử lại, hoặc đặt file {2} vào thư mục {3}.', src.label, lastErr, src.file, modelsDir)
    )
  })()
  downloading.set(id, task)
  try {
    return await task
  } finally {
    downloading.delete(id)
  }
}

const sessions = new Map<ModelId, Promise<OrtSession>>()

/** Session ONNX dùng chung (cache theo model). */
export async function getModelSession(
  modelsDir: string,
  id: ModelId
): Promise<OrtSession> {
  let s = sessions.get(id)
  if (!s) {
    s = (async () => {
      const modelPath = await ensureModel(modelsDir, id)
      const ort = loadOrt()
      return ort.InferenceSession.create(modelPath, {
        executionProviders: ['cpu'],
        // 'basic' thay 'all': tối ưu layout của mức 'all' tốn thêm RAM
        // đỉnh đáng kể trên model lớn mà tốc độ CPU không hơn bao nhiêu.
        graphOptimizationLevel: 'basic',
        // Tắt arena/pattern + chạy tuần tự: BiRefNet 1024x1024 trên CPU
        // ngốn RAM đỉnh rất cao với mặc định song song (đã bị OOM trên
        // máy RAM ít khi test) — tuần tự chậm hơn chút nhưng nhẹ RAM.
        enableCpuMemArena: false,
        enableMemPattern: false,
        executionMode: 'sequential',
        interOpNumThreads: 1,
      })
    })()
    sessions.set(id, s)
  }
  return s
}

/** RGB24 → tensor NCHW float32 chuẩn hóa ImageNet (cho BiRefNet). */
function toTensorImagenet(rgb: Buffer, w: number, h: number): Float32Array {
  const mean = [0.485, 0.456, 0.406]
  const std = [0.229, 0.224, 0.225]
  const out = new Float32Array(3 * w * h)
  for (let i = 0; i < w * h; i++) {
    out[i] = (rgb[i * 3] / 255 - mean[0]) / std[0]
    out[w * h + i] = (rgb[i * 3 + 1] / 255 - mean[1]) / std[1]
    out[2 * w * h + i] = (rgb[i * 3 + 2] / 255 - mean[2]) / std[2]
  }
  return out
}

/**
 * Tách nền bằng BiRefNet-lite: trả đường dẫn mask PNG (trắng = chủ thể)
 * đúng kích thước ảnh gốc.
 */
export async function segmentSubject(opts: {
  source: string
  modelsDir: string
  tmpDir: string
  runId?: string
  onProgress?: (note: string) => void
}): Promise<string> {
  const ort = loadOrt()
  await ensureModel(opts.modelsDir, 'birefnet', opts.onProgress)
  const session = await getModelSession(opts.modelsDir, 'birefnet')
  const SIZE = 1024
  const rgb = await readRawRgbSized(opts.source, SIZE, SIZE, {
    runId: opts.runId,
  })
  const input = new ort.Tensor(
    'float32',
    toTensorImagenet(rgb, SIZE, SIZE),
    [1, 3, SIZE, SIZE]
  )
  const outputs = await session.run({ [session.inputNames[0]]: input })
  // BiRefNet trả nhiều đầu ra (scaled preds); lấy đầu ra cuối, áp sigmoid.
  const names = session.outputNames
  const last = outputs[names[names.length - 1]]
  const maskData = last.data
  const mh = last.dims[last.dims.length - 2]
  const mw = last.dims[last.dims.length - 1]
  const gray = Buffer.alloc(mw * mh * 3)
  let fgCount = 0
  for (let i = 0; i < mw * mh; i++) {
    const v = 1 / (1 + Math.exp(-maskData[i]))
    if (v > 0.5) fgCount++
    const g = Math.round(v * 255)
    gray[i * 3] = g
    gray[i * 3 + 1] = g
    gray[i * 3 + 2] = g
  }
  const smallMask = path.join(
    opts.tmpDir,
    `mask_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}.png`
  )
  log('info', '[edit] BiRefNet mask xong', {
    fgPercent: Math.round((fgCount / (mw * mh)) * 1000) / 10,
    maskSize: `${mw}x${mh}`,
  })
  await writeRawRgb(gray, mw, mh, smallMask, { runId: opts.runId })
  // Phóng mask về kích thước gốc.
  const { width, height } = await probeImageSize(opts.source)
  const maskPath = path.join(
    opts.tmpDir,
    `mask_full_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}.png`
  )
  const { applyFilter } = await import('./ffmpeg')
  await applyFilter(
    smallMask,
    maskPath,
    `scale=${width}:${height}:flags=bilinear,format=gray`,
    { runId: opts.runId }
  )
  return maskPath
}

export type FaceDetection = {
  box: EditFaceBox
  /** 5 điểm mốc chuẩn hóa 0–1: mắt trái, mắt phải, mũi, miệng trái, miệng phải
   *  (theo phía người trong ảnh — YuNet trả theo thứ tự này). */
  landmarks: { x: number; y: number }[]
  score: number
}

function iou(a: EditFaceBox, b: EditFaceBox): number {
  const x1 = Math.max(a.x, b.x)
  const y1 = Math.max(a.y, b.y)
  const x2 = Math.min(a.x + a.w, b.x + b.w)
  const y2 = Math.min(a.y + a.h, b.y + b.h)
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1)
  const union = a.w * a.h + b.w * b.h - inter
  return union > 0 ? inter / union : 0
}

/**
 * Nhận diện mặt bằng YuNet (input 640x640, BGR, anchor-free decode theo
 * OpenCV FaceDetectorYN). Trả hộp + điểm mốc chuẩn hóa 0–1.
 */
export async function detectFacesDetailed(opts: {
  source: string
  modelsDir: string
  runId?: string
  onProgress?: (note: string) => void
}): Promise<FaceDetection[]> {
  const ort = loadOrt()
  await ensureModel(opts.modelsDir, 'yunet', opts.onProgress)
  const session = await getModelSession(opts.modelsDir, 'yunet')
  const SIZE = 640
  const { width: W, height: H } = await probeImageSize(opts.source)
  // Letterbox giữ tỉ lệ (pad đen) để điểm mốc không bị méo.
  const rgb = await readRawRgbSized(opts.source, SIZE, SIZE, {
    runId: opts.runId,
    padColor: 'black',
  })
  const scale = Math.min(SIZE / W, SIZE / H)
  const padX = (SIZE - W * scale) / 2
  const padY = (SIZE - H * scale) / 2
  // YuNet (OpenCV) nhận BGR, giá trị 0–255 không chuẩn hóa.
  const data = new Float32Array(3 * SIZE * SIZE)
  for (let i = 0; i < SIZE * SIZE; i++) {
    data[i] = rgb[i * 3 + 2] // B
    data[SIZE * SIZE + i] = rgb[i * 3 + 1] // G
    data[2 * SIZE * SIZE + i] = rgb[i * 3] // R
  }
  const input = new ort.Tensor('float32', data, [1, 3, SIZE, SIZE])
  const outputs = await session.run({ [session.inputNames[0]]: input })
  const get = (name: string) => outputs[name]?.data
  const detections: FaceDetection[] = []
  for (const stride of [8, 16, 32]) {
    const cls = get(`cls_${stride}`)
    const obj = get(`obj_${stride}`)
    const bbox = get(`bbox_${stride}`)
    const kps = get(`kps_${stride}`)
    if (!cls || !obj || !bbox || !kps) continue
    const grid = SIZE / stride
    for (let row = 0; row < grid; row++) {
      for (let col = 0; col < grid; col++) {
        const idx = row * grid + col
        const score = Math.sqrt(Math.max(0, cls[idx]) * Math.max(0, obj[idx]))
        if (score < 0.5) continue
        const cx = (col + bbox[idx * 4]) * stride
        const cy = (row + bbox[idx * 4 + 1]) * stride
        const w = Math.exp(bbox[idx * 4 + 2]) * stride
        const h = Math.exp(bbox[idx * 4 + 3]) * stride
        const unmap = (x: number, y: number) => ({
          x: (x - padX) / scale / W,
          y: (y - padY) / scale / H,
        })
        const tl = unmap(cx - w / 2, cy - h / 2)
        const box: EditFaceBox = {
          x: tl.x,
          y: tl.y,
          w: w / scale / W,
          h: h / scale / H,
        }
        const landmarks: { x: number; y: number }[] = []
        for (let k = 0; k < 5; k++) {
          landmarks.push(
            unmap(
              (col + kps[idx * 10 + k * 2]) * stride,
              (row + kps[idx * 10 + k * 2 + 1]) * stride
            )
          )
        }
        detections.push({ box, landmarks, score })
      }
    }
  }
  // NMS.
  detections.sort((a, b) => b.score - a.score)
  const kept: FaceDetection[] = []
  for (const d of detections) {
    if (kept.every((k) => iou(k.box, d.box) < 0.3)) kept.push(d)
  }
  return kept
}

/** Chỉ hộp mặt (cho IPC edit:detectFaces). */
export async function detectFaces(opts: {
  source: string
  modelsDir: string
  runId?: string
  onProgress?: (note: string) => void
}): Promise<EditFaceBox[]> {
  const faces = await detectFacesDetailed(opts)
  return faces.map((f) => f.box)
}
