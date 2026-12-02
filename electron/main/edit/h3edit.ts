// Pipeline hàng đợi cho công cụ H3 + model GPU: submit H3 sửa trên tham
// chiếu (ảnh nguồn = Picture 1), chờ kết quả, hậu xử lý (ghép mask, dán
// gốc mở rộng khung, retouch chân dung, tách nền, nâng nét).
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import {
  detectOverrides,
  getHistoryOne,
  getObjectInfo,
  graphToApi,
  loraOptionsFromObjectInfo,
  makeBlankPng,
  submitPrompt,
  uploadImage,
  viewUrl,
  type GraphWorkflow,
} from '../comfy'
import { loadSettings } from '../settings'
import { log } from '../logger'
import { translatePromptToEn } from '../translate'
import {
  applyFilter,
  compositeOverBackground,
  compositeWithMask,
  convertImage,
  maskFromBox,
  overlayAt,
  padCanvas,
  probeImageSize,
  readRawRgb,
  readRawRgbSized,
  runFfmpeg,
  writeRawRgb,
} from './ffmpeg'
import { computeStats } from './stats'
import {
  denoiseOnly,
  removeBgWithMask,
  applyAlphaMask,
  toolAutoBalance,
} from './tools'
import { esrganModelSpec, upscaleImage } from './esrgan'
import { QwenUnavailableError, qwenSizeFor, submitQwen } from './qwen'
import { detectFacesDetailed, segmentSubject } from './onnx'
import { swapFace } from './faceswap'
import { detectWatermarkBox } from './gemini'
import { tr, tf } from '../i18n'
import {
  adoptResultFile,
  addResult,
  buildHistory,
  deleteSidecar,
  loadSidecars,
  editModelsDir,
  editTmpDir,
  getSidecar,
  newResultId,
  publicRecord,
  saveSidecar,
  type EditJobSidecar,
  type InternalEditRecord,
} from './store'
import type {
  EditEngine,
  EditProgressEvent,
  EditRunRequest,
  EditToolId,
  JobRecord,
} from '../../../src/types/ipc'

export type EditDeps = {
  send: (channel: string, payload: unknown) => void
  loadJobs: () => JobRecord[]
  saveJobs: (jobs: JobRecord[]) => void
  readWorkflow: () => GraphWorkflow
  workflowFile: () => string
  makeUniqueFilename: (filename: string) => string
  appPath: string
}

let deps: EditDeps | null = null

export function initEditEngine(d: EditDeps): void {
  deps = d
}

function D(): EditDeps {
  if (!deps) throw new Error(tr('Edit engine chưa khởi tạo'))
  return deps
}

const num = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback
const str = (v: unknown, fallback = ''): string =>
  typeof v === 'string' ? v : fallback
const bool = (v: unknown, fallback = false): boolean =>
  typeof v === 'boolean' ? v : fallback

/** Engine của công cụ theo params (hợp đồng v2). */
export function engineOf(
  toolId: EditToolId,
  params: Record<string, unknown>
): EditEngine {
  switch (toolId) {
    case 'denoise-upscale':
      return str(params.mode, 'auto') === 'denoise' ? 'ffmpeg' : 'gpu-model'
    case 'lighting':
      return bool(params.aiRelight) ? 'h3' : 'ffmpeg'
    case 'remove-bg':
    case 'change-bg':
      return 'gpu-model'
    case 'describe':
      return 'api'
    case 'auto-balance':
    case 'preset-lut':
    case 'straighten-crop':
    case 'logo':
    case 'compress':
    case 'collage':
      return 'ffmpeg'
    case 'restore-old':
      return 'h3'
    case 'upscale':
      return 'gpu-model'
    default:
      return 'h3'
  }
}

const STYLE_EN: Record<string, string> = {
  'Điện ảnh': 'cinematic film',
  Anime: 'anime',
  'Sơn dầu': 'oil painting',
  Cyberpunk: 'cyberpunk',
  'Cổ điển': 'vintage classic film',
  'Tối giản': 'minimalist',
}

export const FIXED_PROMPTS = {
  removeObject:
    'Edit the reference image: remove the object in the marked area and fill it with a seamless continuation of the surrounding scene. Keep everything else exactly the same. Photorealistic.',
  removeWatermark:
    'Edit the reference image: remove the watermark or logo text in the marked area and restore the background behind it seamlessly, matching the surrounding texture, light and color. Keep everything else exactly the same. Photorealistic.',
  expand:
    'Extend the reference image into the blank border areas, continuing the scene seamlessly with matching light, color and detail. Keep the original central image unchanged. Photorealistic.',
  retouch:
    'Retouch this face photo gently: even out the skin tone, reduce blemishes, dark spots and under-eye bags, keep natural skin pores, fine texture and grain — the skin must stay realistic, never plastic or airbrushed. Keep the same person, same face shape, same expression and same lighting. Photorealistic, smooth clear skin, soft even complexion.',
  variant:
    'Change only the facial expression of the person in the reference image. Keep the same person, same face identity, same pose, same outfit, same background, same lighting and composition. Photorealistic, smooth clear skin, soft even complexion.',
  blendBg:
    'Blend the subject into the new background with natural light, soft shadow and matching color temperature. Keep the subject unchanged. Photorealistic.',
}

/** Danh sách biểu cảm cho công cụ Biểu cảm (thứ tự cố định; số lượng
 *  chọn 2/4/6/8 lấy từ đầu danh sách). */
export const EXPRESSIONS: { vi: string; en: string }[] = [
  { vi: 'Cười nhẹ ấm áp', en: 'a gentle warm smile, soft relaxed eyes, lips slightly curved' },
  { vi: 'Cười tươi rạng rỡ', en: 'a bright joyful laugh, mouth open showing teeth, eyes crinkled with happiness' },
  { vi: 'Nháy mắt tinh nghịch', en: 'a playful wink with a cheeky grin' },
  { vi: 'Ngạc nhiên', en: 'a surprised expression, eyebrows raised, lips slightly parted' },
  { vi: 'Trầm ngâm suy nghĩ', en: 'a thoughtful expression, lips gently pursed, gaze slightly away' },
  { vi: 'Tự tin nhếch môi', en: 'a confident smirk, chin slightly lifted' },
  { vi: 'Ngượng ngùng dịu dàng', en: 'a shy soft smile, eyes gently lowered, slight blush on the cheeks' },
  { vi: 'Nghiêm túc điềm tĩnh', en: 'a serious calm neutral expression' },
]

/** Mức nâng nét sau upscale (unsharp luma amount). */
export const UPSCALE_SHARPEN: Record<string, number> = {
  none: 0,
  light: 0.4,
  medium: 0.8,
  strong: 1.2,
}

/**
 * Kích thước đích của công cụ Upscale: '2x'/'3x'/'4x' theo hệ số,
 * '4mp'/'8mp'/'16mp' theo MP đích (không bao giờ thu nhỏ ảnh gốc).
 */
export function upscaleTargetFor(
  w: number,
  h: number,
  sizeParam: string
): { width: number; height: number } {
  const even = (v: number) => Math.max(2, Math.round(v / 2) * 2)
  const factor = /^([234])x$/.exec(sizeParam)
  if (factor) {
    const f = Number(factor[1])
    return { width: w * f, height: h * f }
  }
  const mp = /^(4|8|16)mp$/.exec(sizeParam)
  if (mp) {
    const targetPx = Number(mp[1]) * 1_000_000
    if (w * h >= targetPx) return { width: w, height: h }
    const scale = Math.sqrt(targetPx / (w * h))
    return { width: even(w * scale), height: even(h * scale) }
  }
  return { width: w * 2, height: h * 2 }
}

function tmpFile(ext = '.png'): string {
  return path.join(
    editTmpDir(),
    `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}${ext}`
  )
}

function emitProgress(ev: EditProgressEvent): void {
  D().send('edit:progress', ev)
}

function emitResultsChanged(): void {
  D().send('edit:results-changed', null)
}

function updateJob(jobId: string, patch: Partial<JobRecord>): JobRecord | undefined {
  const jobs = D().loadJobs()
  const idx = jobs.findIndex((j) => j.id === jobId)
  if (idx < 0) return undefined
  jobs[idx] = { ...jobs[idx], ...patch }
  D().saveJobs(jobs)
  return jobs[idx]
}

function jobCancelled(jobId: string): boolean {
  return D().loadJobs().find((j) => j.id === jobId)?.status === 'cancelled'
}

/** Tỉ lệ từ chuỗi option của ResolutionSelector, vd "9:16 (Portrait...)". */
function parseAspectOption(opt: string): number | null {
  const m = opt.match(/(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)/)
  if (!m) return null
  return Number(m[1]) / Number(m[2])
}

function pickAspect(
  options: string[] | undefined,
  srcRatio: number
): string | undefined {
  if (!options || options.length === 0) return undefined
  let best: string | undefined
  let bestDist = Number.POSITIVE_INFINITY
  for (const opt of options) {
    const r = parseAspectOption(opt)
    if (!r) continue
    const dist = Math.abs(Math.log(r / srcRatio))
    if (dist < bestDist) {
      bestDist = dist
      best = opt
    }
  }
  return best
}

function sizeMpFor(
  srcW: number,
  srcH: number,
  sizeParam: unknown,
  strength: number,
  draftMp: number,
  fullMp: number
): number {
  const settings = loadSettings()
  let mp: number
  if (sizeParam === '4mp') mp = 4
  else if (sizeParam === '16mp') mp = 16
  else mp = Math.ceil((srcW * srcH) / 1_000_000)
  if (settings.lightModel && strength <= 0.5 && sizeParam !== '16mp') {
    mp = Math.min(mp, Math.max(draftMp, 4))
  }
  return Math.max(1, Math.min(fullMp, mp))
}

/**
 * Submit 1 job H3 sửa ảnh: upload ảnh Picture 1 (+ Picture 2 nếu có),
 * override prompt/seed/tỉ lệ/kích thước/Realism như luồng tạo ảnh, ghi
 * promptId vào job. Trả promptId.
 */
async function submitH3(job: JobRecord, opts: {
  picturePath: string
  picture2Path?: string
  prompt: string
  strength: number
  sizeParam?: unknown
  srcW: number
  srcH: number
}): Promise<string> {
  const settings = loadSettings()
  const comfyUrl = settings.comfyUrl
  const graph = D().readWorkflow()
  let objectInfo
  try {
    objectInfo = await getObjectInfo(comfyUrl)
  } catch {
    throw new Error(
      tr('Không nối được ComfyUI — mở ComfyUI rồi thử lại (kiểm tra địa chỉ ở Cài đặt)')
    )
  }
  const detected = detectOverrides(graph, graphToApi(graph, objectInfo), objectInfo)
  if (!detected.prompt) {
    throw new Error(tr('Không tìm thấy node prompt trong workflow — kiểm tra file workflow ở Cài đặt'))
  }
  const slot1 = detected.pictures?.find((p) => p.slot === 1)
  if (!slot1) {
    throw new Error(tr('Workflow không có slot Picture 1 để đưa ảnh nguồn vào'))
  }
  const pictures: { slot: number; nodeId: number; input: string; filename: string }[] = []
  const up1 = await uploadImage(
    comfyUrl,
    D().makeUniqueFilename(path.basename(opts.picturePath)),
    fs.readFileSync(opts.picturePath)
  )
  pictures.push({ ...slot1, filename: up1.name })
  if (opts.picture2Path) {
    const slot2 = detected.pictures?.find((p) => p.slot === 2)
    if (slot2) {
      const up2 = await uploadImage(
        comfyUrl,
        D().makeUniqueFilename(path.basename(opts.picture2Path)),
        fs.readFileSync(opts.picture2Path)
      )
      pictures.push({ ...slot2, filename: up2.name })
    }
  }
  const conversion = graphToApi(graph, objectInfo, {
    includeNodeIds: new Set(pictures.map((p) => p.nodeId)),
  })
  const apiPrompt = JSON.parse(JSON.stringify(conversion.api)) as typeof conversion.api

  // Realism LoRA như luồng tạo ảnh.
  let realismEffective = 0
  let realismLoraName = ''
  if (detected.lora) {
    const loraOptions = loraOptionsFromObjectInfo(objectInfo)
    if (loraOptions.length > 0) {
      realismLoraName =
        settings.realismLora && loraOptions.includes(settings.realismLora)
          ? settings.realismLora
          : (loraOptions.find((o) => /facial.*realism|realism/i.test(o)) ?? loraOptions[0])
      realismEffective = settings.realismEnabled ? settings.realismStrength : 0
      const loraApi = apiPrompt[String(detected.lora.nodeId)]
      if (loraApi) {
        loraApi.inputs[detected.lora.nameInput] = realismLoraName
        loraApi.inputs[detected.lora.strengthInput] = realismEffective
      }
    }
  }
  const finalPrompt =
    realismEffective > 0 &&
    /realism/i.test(realismLoraName) &&
    !/^\s*Facial Realism:/i.test(opts.prompt)
      ? `Facial Realism: ${opts.prompt}`
      : opts.prompt

  apiPrompt[String(detected.prompt.nodeId)].inputs[detected.prompt.input] = finalPrompt
  const seed = Math.floor(Math.random() * 2 ** 48)
  if (detected.seed) {
    apiPrompt[String(detected.seed.nodeId)].inputs[detected.seed.input] = seed
    if (detected.seed.controlInput) {
      apiPrompt[String(detected.seed.nodeId)].inputs[detected.seed.controlInput] = 'fixed'
    }
  }
  for (const pic of pictures) {
    const node = apiPrompt[String(pic.nodeId)]
    if (node) node.inputs[pic.input] = pic.filename
  }
  const aspect = pickAspect(detected.aspect?.options, opts.srcW / opts.srcH)
  if (detected.aspect && aspect) {
    apiPrompt[String(detected.aspect.nodeId)].inputs[detected.aspect.input] = aspect
  }
  const draftMp = detected.size?.draftMp ?? 1
  const fullMp = detected.size?.fullMp ?? 16
  const sizeMp = sizeMpFor(opts.srcW, opts.srcH, opts.sizeParam, opts.strength, draftMp, fullMp)
  if (detected.size) {
    const sizeApi = apiPrompt[String(detected.size.nodeId)]
    if (sizeApi) sizeApi.inputs[detected.size.input] = sizeMp > draftMp
    if (sizeMp <= draftMp && detected.size.draftNodeId != null && detected.size.draftInput) {
      const d = apiPrompt[String(detected.size.draftNodeId)]
      if (d) d.inputs[detected.size.draftInput] = sizeMp
    }
    if (sizeMp > draftMp && detected.size.fullNodeId != null && detected.size.fullInput) {
      const f = apiPrompt[String(detected.size.fullNodeId)]
      if (f) f.inputs[detected.size.fullInput] = sizeMp
    }
  }
  if (detected.saveImage) {
    apiPrompt[String(detected.saveImage.nodeId)].inputs[detected.saveImage.input] =
      `h3_image/edit/${job.editToolId ?? 'edit'}`
  }
  const { promptId, nodeErrors } = await submitPrompt(comfyUrl, apiPrompt, randomUUID())
  if (Object.keys(nodeErrors).length > 0) {
    log('error', tr('[edit] Submit có node_errors'), { promptId, nodeErrors })
    const saveId = detected.saveImage ? String(detected.saveImage.nodeId) : null
    const excluded =
      saveId != null &&
      Object.values(nodeErrors).some(
        (v) =>
          v != null &&
          typeof v === 'object' &&
          Array.isArray((v as { dependent_outputs?: unknown }).dependent_outputs) &&
          ((v as { dependent_outputs: unknown[] }).dependent_outputs).includes(saveId)
      )
    if (excluded) {
      throw new Error(
        tf('ComfyUI loại output lưu ảnh vì lỗi validation: {0}', JSON.stringify(nodeErrors).slice(0, 600))
      )
    }
  }
  updateJob(job.id, {
    promptId,
    status: 'running',
    seed,
    prompt: finalPrompt,
    picture1: pictures[0].filename,
    pictures: pictures.map(({ slot, filename }) => ({ slot, filename })),
    realismStrength: realismEffective,
    realismLora: realismLoraName,
    size: sizeMp,
    aspect: aspect ?? '',
  })
  log('info', tr('[edit] Đã submit H3'), { jobId: job.id, promptId, tool: job.editToolId })
  return promptId
}

/** Chờ job H3 xong (poll history), tải ảnh output đầu tiên về file tạm. */
async function waitH3Output(job: JobRecord): Promise<string> {
  const settings = loadSettings()
  const comfyUrl = settings.comfyUrl
  const deadline = Date.now() + 30 * 60_000
  for (;;) {
    if (jobCancelled(job.id)) throw new Error('__cancelled__')
    const h = await getHistoryOne(comfyUrl, job.promptId)
    if (h) {
      if (h.status?.status_str === 'error') {
        const msg = (h.status.messages ?? []).join('\n').trim()
        throw new Error(msg ? msg.slice(0, 800) : tr('ComfyUI báo lỗi lúc chạy — xem console ComfyUI'))
      }
      for (const out of Object.values(h.outputs ?? {})) {
        for (const img of out.images ?? []) {
          const url = viewUrl(comfyUrl, img)
          const res = await fetch(url)
          if (!res.ok) throw new Error(tf('Tải ảnh kết quả từ ComfyUI lỗi: HTTP {0}', res.status))
          const buf = Buffer.from(await res.arrayBuffer())
          const ext = path.extname(img.filename).toLowerCase() || '.png'
          const file = tmpFile(ext)
          fs.writeFileSync(file, buf)
          return file
        }
      }
      // Có entry nhưng chưa có ảnh: nếu status success mà không ảnh → lỗi.
      if (h.status?.status_str === 'success') {
        throw new Error(tr('ComfyUI chạy xong nhưng không ra ảnh — kiểm tra workflow/ComfyUI'))
      }
    }
    if (Date.now() > deadline) throw new Error(tr('ComfyUI chạy quá 30 phút, đã dừng chờ'))
    await new Promise((r) => setTimeout(r, 3000))
  }
}

/** Trộn ảnh sửa lên ảnh gốc theo cường độ (khi không có mask). */
async function blendOver(
  base: string,
  top: string,
  opacity: number,
  runId?: string
): Promise<string> {
  const out = tmpFile()
  if (opacity >= 0.999) {
    fs.copyFileSync(top, out)
    return out
  }
  const { width, height } = await probeImageSize(base)
  const topResized = tmpFile()
  await convertImage(top, topResized, { width, height, runId })
  await runFfmpeg(
    [
      '-y', '-v', 'error',
      '-i', base,
      '-i', topResized,
      '-filter_complex', `[0:v][1:v]blend=all_mode=normal:all_opacity=${opacity.toFixed(3)}[out]`,
      '-map', '[out]',
      '-frames:v', '1',
      out,
    ],
    { runId }
  )
  return out
}

/** Ghép crop đã sửa trở lại ảnh gốc tại (x,y) với mask lông vũ. */
async function compositeCrop(opts: {
  original: string
  cropEdited: string
  maskPath: string
  x: number
  y: number
  runId?: string
}): Promise<string> {
  const out = tmpFile()
  const { width: cw, height: ch } = await probeImageSize(opts.cropEdited)
  await runFfmpeg(
    [
      '-y', '-v', 'error',
      '-i', opts.original,
      '-i', opts.cropEdited,
      '-i', opts.maskPath,
      '-filter_complex',
      `[2:v]scale=${cw}:${ch},format=gray[mk];[1:v]format=rgba[c];[c][mk]alphamerge[cm];[0:v][cm]overlay=${opts.x}:${opts.y}[out]`,
      '-map', '[out]',
      '-frames:v', '1',
      out,
    ],
    { runId: opts.runId }
  )
  return out
}

/**
 * Mask lông vũ hình elip ôm khuôn mặt (thay mask chữ nhật — góc vuông
 * của mask cũ lộ viền khi ghép). Tâm/bán kính theo tọa độ trong crop;
 * mép chuyển dần bằng smoothstep trên dải lông vũ rộng ~40% bán kính nhỏ.
 */
export async function featherEllipseMask(
  w: number,
  h: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  runId?: string
): Promise<string> {
  const feather = Math.max(4, Math.min(rx, ry) * 0.4)
  const buf = Buffer.alloc(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.hypot((x - cx) / rx, (y - cy) / ry)
      // Khoảng cách xấp xỉ tới biên elip theo pixel dọc hướng bán kính nhỏ.
      const distPx = (d - 1) * Math.min(rx, ry)
      const t = Math.max(0, Math.min(1, 0.5 - distPx / feather))
      const s = t * t * (3 - 2 * t)
      buf[y * w + x] = Math.round(s * 255)
    }
  }
  const out = tmpFile()
  await runFfmpeg(
    [
      '-y', '-v', 'error',
      '-f', 'rawvideo',
      '-pix_fmt', 'gray',
      '-s', `${w}x${h}`,
      '-i', '-',
      '-frames:v', '1',
      out,
    ],
    { runId, input: buf }
  )
  return out
}

/**
 * Trả lại chi tiết tần số cao của ảnh gốc lên bản đã mịn da
 * (tách tần số: out = bản mịn + (gốc − gốc đã mờ) × k) — lỗ chân lông
 * và hạt da gốc quay lại, hết cảm giác da nhựa/mịn quá mức.
 */
export async function reinjectDetail(
  origPath: string,
  smoothedPath: string,
  k: number,
  runId?: string
): Promise<string> {
  const { width: w, height: h } = await probeImageSize(smoothedPath)
  const blurred = tmpFile()
  await applyFilter(origPath, blurred, 'gblur=sigma=2', { runId })
  const [orig, blur, smooth] = await Promise.all([
    readRawRgbSized(origPath, w, h, { runId }),
    readRawRgbSized(blurred, w, h, { runId }),
    readRawRgbSized(smoothedPath, w, h, { runId }),
  ])
  const out = Buffer.alloc(w * h * 3)
  for (let i = 0; i < out.length; i++) {
    const v = smooth[i] + (orig[i] - blur[i]) * k
    out[i] = Math.max(0, Math.min(255, Math.round(v)))
  }
  const outPath = tmpFile()
  await writeRawRgb(out, w, h, outPath, { runId })
  return outPath
}

/**
 * Prompt H3 cứng theo mẫu (chốt 04:32 02/12 — không AI soạn prompt):
 * h3Prompt người dùng đã sửa tay thì dùng nguyên văn; không thì chèn
 * requestText vào mẫu cố định của công cụ.
 */
export function resolveEditPrompt(req: EditRunRequest): string {
  if (req.h3Prompt && req.h3Prompt.trim()) return req.h3Prompt.trim()
  const requestText = (req.requestText ?? '').trim()
  if (!requestText) {
    throw new Error(tr('Chưa nhập yêu cầu sửa'))
  }
  if (req.toolId === 'replace-region') {
    return `Edit the reference image: in the marked area, ${requestText}. Blend the edited area seamlessly with the surrounding scene, matching light, color and perspective. Keep everything else exactly the same. Photorealistic, smooth clear skin.`
  }
  return `Edit the reference image: ${requestText}. Keep everything else exactly the same — same person, same face, same composition, same lighting unless the edit requires otherwise. Photorealistic, smooth clear skin.`
}

/** Mask cho job: từ sidecar (vẽ tay dùng chung), box, hoặc tự động tìm. */
async function resolveMask(
  job: JobRecord,
  sidecar: EditJobSidecar,
  sourcePath: string
): Promise<string | null> {
  const req = sidecar.req
  const { width, height } = await probeImageSize(sourcePath)
  if (req.toolId === 'remove-watermark') {
    const mode = str(req.params.regionMode, 'box')
    if (mode === 'auto') {
      const found = await detectWatermarkBox(sourcePath)
      sidecar.tokensUsed += found.tokensUsed
      if (!found.box) return null
      const mask = tmpFile()
      await maskFromBox({ width, height, box: found.box, output: mask })
      sidecar.tmpFiles.push(mask)
      return mask
    }
    if (mode === 'box') {
      const box = req.params.box as
        | { x: number; y: number; w: number; h: number }
        | undefined
      if (!box) throw new Error(tr('Chưa khoanh vùng watermark'))
      const mask = tmpFile()
      await maskFromBox({ width, height, box, output: mask })
      sidecar.tmpFiles.push(mask)
      return mask
    }
  }
  // Mask vẽ tay: file trong sidecar; batch không dùng chung thì tìm mask
  // theo tên file (<stem>_mask.png cạnh ảnh nguồn hoặc trong params.maskDir).
  if (sidecar.maskFile && fs.existsSync(sidecar.maskFile)) {
    // restore-old: mask vẽ tay áp cho mọi ảnh batch (như watermark dùng chung).
    const shared =
      req.toolId === 'restore-old'
        ? true
        : bool(req.params.sharedMask, req.mode === 'single')
    if (req.mode === 'single' || shared) return sidecar.maskFile
  }
  const maskDir = str(req.params.maskDir)
  const stem = path.basename(sourcePath, path.extname(sourcePath))
  const candidates = [
    maskDir ? path.join(maskDir, `${stem}_mask.png`) : '',
    path.join(path.dirname(sourcePath), `${stem}_mask.png`),
  ].filter(Boolean)
  for (const c of candidates) {
    if (fs.existsSync(c)) return c
  }
  return sidecar.maskFile && fs.existsSync(sidecar.maskFile)
    ? sidecar.maskFile
    : null
}

/** Chạy H3 1 lượt: submit → chờ → tải output → resize về kích thước đích. */
async function runH3Once(
  job: JobRecord,
  sidecar: EditJobSidecar,
  opts: {
    picturePath: string
    picture2Path?: string
    prompt: string
    strength: number
    sizeParam?: unknown
    expectW: number
    expectH: number
  }
): Promise<string> {
  sidecar.stage = 'h3'
  saveSidecar(job.id, sidecar)
  // Prompt chứa tiếng Việt -> Agent dịch sang tiếng Anh giàu chi
  // tiết trước khi gửi H3 (chốt 02/12/2026, mọi tool).
  const translated = await translatePromptToEn(opts.prompt, { kind: 'prompt' })
  if (translated.translated) {
    sidecar.notes.push(tr('Prompt tiếng Việt đã dịch sang tiếng Anh bằng Agent'))
    saveSidecar(job.id, sidecar)
  }
  await submitH3(job, {
    picturePath: opts.picturePath,
    picture2Path: opts.picture2Path,
    prompt: translated.text,
    strength: opts.strength,
    sizeParam: opts.sizeParam,
    srcW: opts.expectW,
    srcH: opts.expectH,
  })
  const fresh = D().loadJobs().find((j) => j.id === job.id)
  if (!fresh) throw new Error(tr('Job đã bị xóa'))
  const rawOut = await waitH3Output(fresh)
  sidecar.tmpFiles.push(rawOut)
  const got = await probeImageSize(rawOut)
  if (got.width === opts.expectW && got.height === opts.expectH) return rawOut
  const resized = tmpFile()
  await convertImage(rawOut, resized, {
    width: opts.expectW,
    height: opts.expectH,
  })
  sidecar.tmpFiles.push(resized)
  return resized
}

/**
 * Chạy Qwen sửa ảnh 1 lượt (đồ thị dựng trong qwen.ts từ workflow của
 * Hung): submit → chờ → tải output → chuẩn hóa đúng kích thước đích.
 * Lỗi khâu submit/kiểm tra model ném QwenUnavailableError để caller
 * rơi về H3; lỗi lúc chạy cũng gói thành QwenUnavailableError trừ hủy.
 */
async function runQwenOnce(
  job: JobRecord,
  sidecar: EditJobSidecar,
  opts: {
    picturePath: string
    prompt: string
    width: number
    height: number
  }
): Promise<string> {
  const settings = loadSettings()
  sidecar.stage = 'h3'
  saveSidecar(job.id, sidecar)
  const trQ = await translatePromptToEn(opts.prompt, { kind: 'prompt' })
  if (trQ.translated) {
    sidecar.notes.push(tr('Prompt tiếng Việt đã dịch sang tiếng Anh bằng Agent'))
    saveSidecar(job.id, sidecar)
  }
  const { promptId, seed, filename } = await submitQwen(settings.comfyUrl, {
    imageName: D().makeUniqueFilename(path.basename(opts.picturePath)),
    imageData: fs.readFileSync(opts.picturePath),
    prompt: trQ.text,
    width: opts.width,
    height: opts.height,
    savePrefix: `xuong-anh/qwen-${job.editToolId ?? 'edit'}`,
    clientId: randomUUID(),
  })
  updateJob(job.id, {
    promptId,
    status: 'running',
    seed,
    prompt: opts.prompt,
    picture1: filename,
    pictures: [{ slot: 1, filename }],
    size: Math.round(((opts.width * opts.height) / 1_000_000) * 10) / 10,
    aspect: '',
  })
  log('info', tr('[edit] Đã submit Qwen'), { jobId: job.id, promptId, tool: job.editToolId })
  const fresh = D().loadJobs().find((j) => j.id === job.id)
  if (!fresh) throw new Error(tr('Job đã bị xóa'))
  let rawOut: string
  try {
    rawOut = await waitH3Output(fresh)
  } catch (e) {
    if (jobCancelled(job.id)) throw e
    throw new QwenUnavailableError(
      e instanceof Error ? e.message : tr('Qwen chạy lỗi trên ComfyUI')
    )
  }
  sidecar.tmpFiles.push(rawOut)
  const got = await probeImageSize(rawOut)
  if (got.width === opts.width && got.height === opts.height) return rawOut
  const resized = tmpFile()
  await convertImage(rawOut, resized, { width: opts.width, height: opts.height })
  sidecar.tmpFiles.push(resized)
  return resized
}

/** Điều chỉnh răng/mắt/bóng dầu bằng JS trên vùng mặt (sau khi H3 mịn da). */
export async function applyFaceDetailAdjustments(opts: {
  image: string
  faces: Awaited<ReturnType<typeof detectFacesDetailed>>
  teeth: number
  eyes: number
  oil: number
  runId?: string
}): Promise<string> {
  if (opts.teeth <= 0 && opts.eyes <= 0 && opts.oil <= 0) return opts.image
  const { width: W, height: H } = await probeImageSize(opts.image)
  // Làm việc trên vùng bao quanh mọi khuôn mặt để buffer nhỏ.
  let minX = W
  let minY = H
  let maxX = 0
  let maxY = 0
  for (const f of opts.faces) {
    minX = Math.min(minX, f.box.x * W)
    minY = Math.min(minY, f.box.y * H)
    maxX = Math.max(maxX, (f.box.x + f.box.w) * W)
    maxY = Math.max(maxY, (f.box.y + f.box.h) * H)
  }
  const padX = (maxX - minX) * 0.15
  const padY = (maxY - minY) * 0.15
  const rx = Math.max(0, Math.floor(minX - padX))
  const ry = Math.max(0, Math.floor(minY - padY))
  const rw = Math.min(W - rx, Math.ceil(maxX - minX + padX * 2))
  const rh = Math.min(H - ry, Math.ceil(maxY - minY + padY * 2))
  const regionFile = tmpFile()
  await applyFilter(opts.image, regionFile, `crop=${rw}:${rh}:${rx}:${ry}`, {
    runId: opts.runId,
  })
  const raw = await readRawRgbSized(regionFile, rw, rh, { runId: opts.runId })
  const buf = Buffer.from(raw)
  const smooth = (v: number, lo: number, hi: number) => {
    const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)))
    return t * t * (3 - 2 * t)
  }
  /**
   * Trọng số elip mềm: 1 ở trong, 0 ở ngoài, chuyển dần trên dải
   * lông vũ `feather` px quanh biên — thay các vùng cắt cứng
   * (tròn/chữ nhật) trước đây, chính là nguồn gốc quầng viền
   * quanh mắt và miệng.
   */
  const softEllipse = (
    x: number,
    y: number,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    feather: number
  ) => {
    const d = Math.hypot((x - cx) / rx, (y - cy) / ry)
    const distPx = (d - 1) * Math.min(rx, ry)
    return smooth(-distPx, -feather / 2, feather / 2)
  }
  for (const face of opts.faces) {
    const fx = face.box.x * W - rx
    const fy = face.box.y * H - ry
    const fw = face.box.w * W
    const fh = face.box.h * H
    const lm = face.landmarks.map((p) => ({
      x: p.x * W - rx,
      y: p.y * H - ry,
    }))
    const mouthL = lm[3]
    const mouthR = lm[4]
    const mouthW = Math.max(4, Math.abs(mouthR.x - mouthL.x))
    const mouthCx = (mouthL.x + mouthR.x) / 2
    const mouthCy = (mouthL.y + mouthR.y) / 2
    const eyeR = Math.max(3, fw * 0.09)
    const kTeeth = opts.teeth / 100
    const kEyes = opts.eyes / 100
    const kOil = opts.oil / 100
    const x0 = Math.max(0, Math.floor(fx))
    const x1 = Math.min(rw - 1, Math.ceil(fx + fw))
    const y0 = Math.max(0, Math.floor(fy))
    const y1 = Math.min(rh - 1, Math.ceil(fy + fh))
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = (y * rw + x) * 3
        let r = buf[i]
        let g = buf[i + 1]
        let b = buf[i + 2]
        const luma = 0.299 * r + 0.587 * g + 0.114 * b
        const satv = Math.max(r, g, b) - Math.min(r, g, b)
        // Bóng dầu: vùng da chói (sáng cao, bão hòa thấp) → hạ luma.
        // Vùng tránh mắt/miệng là elip MỀM: trọng số hạ dần về 0 khi
        // tiến vào mắt/miệng, không còn biên cứng tạo quầng.
        if (kOil > 0) {
          const eyeGuard = Math.max(
            softEllipse(x, y, lm[0].x, lm[0].y, eyeR * 1.45, eyeR * 1.05, eyeR * 0.9),
            softEllipse(x, y, lm[1].x, lm[1].y, eyeR * 1.45, eyeR * 1.05, eyeR * 0.9)
          )
          const mouthGuard = softEllipse(
            x, y, mouthCx, mouthCy, mouthW * 0.58, mouthW * 0.34, mouthW * 0.42
          )
          const w =
            smooth(luma, 175, 235) *
            (1 - smooth(satv, 40, 90)) *
            (1 - eyeGuard) *
            (1 - mouthGuard)
          if (w > 0) {
            const target = 175
            const f = 1 - ((luma - target) / Math.max(1, luma)) * 0.55 * kOil * w
            r *= f
            g *= f
            b *= f
          }
        }
        // Trắng răng: elip mềm quanh miệng, pixel vàng + sáng → khử vàng.
        if (kTeeth > 0) {
          const zone = softEllipse(
            x, y, mouthCx, mouthCy, mouthW * 0.5, mouthW * 0.22, mouthW * 0.34
          )
          if (zone > 0) {
            const yellow = r - b
            const w = zone * smooth(yellow, 8, 45) * smooth(luma, 60, 130)
            if (w > 0) {
              b += yellow * 0.6 * kTeeth * w
              const lift = (255 - luma) * 0.1 * kTeeth * w
              r += lift
              g += lift
              b += lift
            }
          }
        }
        // Sáng mắt: elip ngang ôm mắt (rộng hơn cao), tăng sáng + bão hòa nhẹ.
        if (kEyes > 0) {
          for (const eye of [lm[0], lm[1]]) {
            const w = softEllipse(x, y, eye.x, eye.y, eyeR * 1.2, eyeR * 0.8, eyeR * 0.7)
            if (w > 0) {
              const lift = (255 - luma) * 0.1 * kEyes * w
              r += lift + (r - luma) * 0.12 * kEyes * w
              g += lift + (g - luma) * 0.12 * kEyes * w
              b += lift + (b - luma) * 0.12 * kEyes * w
            }
          }
        }
        // Dither ±0.5 (cùng một giá trị cho 3 kênh, tất định theo tọa độ)
        // phá vệt bậc thang do làm tròn số nguyên trên vùng da mượt.
        const dith = (((x * 374761393 + y * 668265263) % 1000) / 1000 - 0.5) * 1.0
        buf[i] = Math.max(0, Math.min(255, Math.round(r + dith)))
        buf[i + 1] = Math.max(0, Math.min(255, Math.round(g + dith)))
        buf[i + 2] = Math.max(0, Math.min(255, Math.round(b + dith)))
      }
    }
  }
  const adjusted = tmpFile()
  await writeRawRgb(buf, rw, rh, adjusted, { runId: opts.runId })
  const out = tmpFile()
  await overlayAt({
    base: opts.image,
    top: adjusted,
    output: out,
    x: rx,
    y: ry,
    runId: opts.runId,
  })
  return out
}

type JobOutcome = {
  status: 'done' | 'skipped'
  resultFile?: string
  note?: string
}

/** Prompt H3 phục hồi ảnh cũ, ghép từ các toggle (h3Prompt thì dùng nguyên văn). */
export function restorePrompt(params: Record<string, unknown>): string {
  const parts = ['Restore this old damaged photograph to a clean, clear photo.']
  if (bool(params.fixScratches, true)) {
    parts.push(
      'Remove scratches, cracks, dust spots, stains, mold marks and crease lines.'
    )
  }
  if (bool(params.fixColor, true)) {
    parts.push(
      'Repair faded, yellowed and washed-out colors back to natural, balanced tones.'
    )
  }
  if (bool(params.colorize)) {
    parts.push(
      'Colorize the black-and-white photo with natural, realistic colors true to the era.'
    )
  }
  if (bool(params.sharpen, true)) {
    parts.push('Recover fine detail and sharpness.')
  }
  parts.push(
    'Keep the same people, faces, expressions, clothing, composition and historical era exactly the same — do not modernize or change the scene. Photorealistic photo restoration, smooth clear skin.'
  )
  return parts.join(' ')
}

/**
 * Tiền xử lý ảnh cũ bằng ffmpeg: cân bằng khử ố vàng + giãn tông mờ
 * (auto-balance) rồi khử nhiễu nhẹ — H3 sửa trên bản đã tiền xử lý.
 */
export async function preCleanOldPhoto(
  source: string,
  tmpDir: string,
  runId?: string
): Promise<string> {
  const balanced = await toolAutoBalance({
    source,
    params: { mode: 'auto', strength: 90 },
    tmpDir,
    runId,
    lutDir: '',
  })
  const out = tmpFile()
  await denoiseOnly(balanced.outputPath, out, undefined, runId)
  return out
}

/** Pipeline từng công cụ trong hàng đợi. Ném lỗi → job failed. */
async function runToolPipeline(
  job: JobRecord,
  sidecar: EditJobSidecar
): Promise<JobOutcome> {
  const req = sidecar.req
  const source = job.editSourcePath ?? req.sources[0]
  const params = req.params
  const runId = sidecar.runId
  const { width: W, height: H } = await probeImageSize(source)
  const settings = loadSettings()

  switch (req.toolId) {
    case 'remove-bg': {
      const mask = await segmentSubject({
        source,
        modelsDir: editModelsDir(),
        tmpDir: editTmpDir(),
        runId,
        onProgress: (note) =>
          emitProgress({
            runId,
            toolId: req.toolId,
            done: 0,
            total: 1,
            current: note,
          }),
      })
      sidecar.tmpFiles.push(mask)
      const out = tmpFile()
      await removeBgWithMask({
        source,
        maskPath: mask,
        output: out,
        outputMode:
          str(params.output, 'transparent') === 'color'
            ? 'color'
            : str(params.output) === 'image'
              ? 'image'
              : 'transparent',
        bgColor: str(params.bgColor, 'white'),
        bgImagePath: str(params.bgImagePath) || undefined,
        feather: num(params.feather, 3),
        tmpDir: editTmpDir(),
        runId,
      })
      return { status: 'done', resultFile: out }
    }
    case 'face-swap': {
      const faceSourcePath = str(params.faceSourcePath)
      if (!faceSourcePath || !fs.existsSync(faceSourcePath)) {
        throw new Error(
          tr('Chưa chọn ảnh mặt nguồn. Chọn ảnh có khuôn mặt muốn ghép vào.')
        )
      }
      const out = tmpFile()
      const r = await swapFace({
        sourceFacePath: faceSourcePath,
        targetPath: source,
        outputPath: out,
        modelsDir: editModelsDir(),
        runId,
        allFaces: params.swapAllFaces === true,
        onProgress: (note) =>
          emitProgress({
            runId,
            toolId: req.toolId,
            done: 0,
            total: 1,
            current: note,
          }),
      })
      return {
        status: 'done',
        resultFile: out,
        note: tf('Đã ghép mặt từ ảnh mẫu ({0} khuôn mặt)', r.faces),
      }
    }
    case 'change-bg': {
      let bgImagePath = str(params.bgImagePath)
      if (!bgImagePath || !fs.existsSync(bgImagePath)) {
        // Không có ảnh nền: tạo nền bằng H3 từ prompt ở ô PROMPT H3
        // (Hung đề xuất 02/12/2026). Picture 1 = ảnh trống để H3 sinh
        // cảnh nền thuần, chủ thể giữ nguyên 100% qua mask BiRefNet.
        const bgPrompt = (req.h3Prompt ?? '').trim()
        if (!bgPrompt) {
          throw new Error(
            tr('Chưa chọn ảnh nền mới — chọn ảnh nền, hoặc nhập prompt tạo nền ở ô PROMPT H3')
          )
        }
        emitProgress({
          runId,
          toolId: req.toolId,
          done: 0,
          total: 1,
          current: tr('Đang tạo nền bằng H3…'),
        })
        const blankPath = tmpFile()
        fs.writeFileSync(blankPath, makeBlankPng())
        sidecar.tmpFiles.push(blankPath)
        bgImagePath = await runH3Once(job, sidecar, {
          picturePath: blankPath,
          prompt: bgPrompt,
          strength: 1,
          expectW: W,
          expectH: H,
        })
        sidecar.notes.push(tr('Nền tạo bằng H3 từ prompt'))
      }
      const mask = await segmentSubject({
        source,
        modelsDir: editModelsDir(),
        tmpDir: editTmpDir(),
        runId,
      })
      sidecar.tmpFiles.push(mask)
      const composited = tmpFile()
      await removeBgWithMask({
        source,
        maskPath: mask,
        output: composited,
        outputMode: 'image',
        bgImagePath,
        feather: num(params.feather, 3),
        tmpDir: editTmpDir(),
        runId,
      })
      sidecar.tmpFiles.push(composited)
      if (!bool(params.blendEdges)) {
        return { status: 'done', resultFile: composited }
      }
      try {
        const blended = await runH3Once(job, sidecar, {
          picturePath: composited,
          prompt: FIXED_PROMPTS.blendBg,
          strength: 0.85,
          expectW: W,
          expectH: H,
        })
        return { status: 'done', resultFile: blended }
      } catch (e) {
        sidecar.notes.push(
          tf('Ghép viền bằng H3 lỗi ({0}) — đã dùng bản ghép thường', e instanceof Error ? e.message : String(e))
        )
        return { status: 'done', resultFile: composited }
      }
    }
    case 'denoise-upscale': {
      const mode = str(params.mode, 'auto')
      const raw = await readRawRgb(source, 320, { runId })
      const stats = computeStats(raw.data, raw.width, raw.height)
      const longEdge = Math.max(W, H)
      const targetLongEdge = num(params.targetLongEdge, 0)
      const needDenoise =
        mode === 'both' || mode === 'denoise' || (mode === 'auto' && stats.noise > 3.5)
      const needUpscale =
        mode === 'both' ||
        mode === 'upscale' ||
        (mode === 'auto' &&
          (longEdge < 1600 || (targetLongEdge > 0 && targetLongEdge > longEdge)))
      let current = source
      const notes: string[] = []
      if (needDenoise) {
        const dn = tmpFile()
        await denoiseOnly(
          current,
          dn,
          typeof params.denoise === 'number' ? params.denoise : undefined,
          runId
        )
        sidecar.tmpFiles.push(dn)
        current = dn
        notes.push(tf('Đã khử nhiễu (mức nhiễu {0})', stats.noise.toFixed(1)))
      }
      if (needUpscale) {
        const up = tmpFile()
        const { scaleUsed } = await upscaleImage({
          input: current,
          output: up,
          scale: num(params.scale, 2),
          model: str(params.model, settings.lightModel ? 'light' : 'standard') === 'standard'
            ? 'standard'
            : 'light',
          targetLongEdge: targetLongEdge > 0 ? targetLongEdge : undefined,
          esrganPath: settings.esrganPath,
          appPath: D().appPath,
          runId,
          tmpDir: editTmpDir(),
        })
        sidecar.tmpFiles.push(up)
        current = up
        notes.push(tf('Đã nâng nét {0}x', scaleUsed))
      }
      if (current === source) {
        const copy = tmpFile()
        fs.copyFileSync(source, copy)
        current = copy
        notes.push(tr('Ảnh đã sạch và đủ lớn — giữ nguyên'))
      }
      return { status: 'done', resultFile: current, note: notes.join(' • ') }
    }
    case 'upscale': {
      // Công cụ Upscale riêng (Hung chốt 02/12): chỉ Lanczos hoặc
      // ESRGAN (Anime 2x/3x/4x, x4plus) — không Qwen (nặng). Model
      // ESRGAN chạy đúng hệ số gốc của nó; đích cần hơn 1 lượt thì
      // chạy tiếp lượt nữa (tối đa 3). Thiếu ESRGAN → Lanczos.
      const model = str(params.model, 'x4plus')
      const target = upscaleTargetFor(W, H, str(params.size, '2x'))
      const targetLong = Math.max(target.width, target.height)
      const notes: string[] = []
      const lanczosTo = async (input: string): Promise<string> => {
        const exact = tmpFile()
        await convertImage(input, exact, {
          width: target.width,
          height: target.height,
          runId,
        })
        sidecar.tmpFiles.push(exact)
        return exact
      }
      let current: string
      if (target.width === W && target.height === H) {
        const copy = tmpFile()
        fs.copyFileSync(source, copy)
        sidecar.tmpFiles.push(copy)
        current = copy
        notes.push(tr('Ảnh đã đủ lớn cho đích đã chọn — giữ nguyên'))
      } else if (model === 'lanczos') {
        current = await lanczosTo(source)
        notes.push('Lanczos')
      } else {
        const spec = esrganModelSpec(model) ?? esrganModelSpec('x4plus')!
        try {
          let cur = source
          for (let pass = 0; pass < 3; pass++) {
            const s = await probeImageSize(cur)
            const long = Math.max(s.width, s.height)
            if (long >= targetLong) break
            const up = tmpFile()
            await upscaleImage({
              input: cur,
              output: up,
              scale: spec.runScale,
              model: 'standard',
              modelName: spec.modelName,
              targetLongEdge: Math.min(targetLong, long * spec.runScale),
              esrganPath: settings.esrganPath,
              appPath: D().appPath,
              runId,
              tmpDir: editTmpDir(),
            })
            sidecar.tmpFiles.push(up)
            cur = up
          }
          current = await lanczosTo(cur)
          notes.push(`ESRGAN ${spec.modelName}`)
        } catch {
          current = await lanczosTo(source)
          notes.push(tr('Lanczos (chưa có ESRGAN)'))
        }
      }
      const sharpenAmt = UPSCALE_SHARPEN[str(params.sharpen, 'none')] ?? 0
      if (sharpenAmt > 0) {
        const sharp = tmpFile()
        await applyFilter(current, sharp, `unsharp=5:5:${sharpenAmt}:5:5:0.0`, {
          runId,
        })
        sidecar.tmpFiles.push(current)
        current = sharp
      }
      notes.push(tf('Đã upscale {0}×{1} → {2}×{3}', W, H, target.width, target.height))
      return { status: 'done', resultFile: current, note: notes.join(' • ') }
    }
    case 'expand': {
      const left = Math.max(0, Math.round(num(params.left, 0)))
      const right = Math.max(0, Math.round(num(params.right, 0)))
      const top = Math.max(0, Math.round(num(params.top, 0)))
      const bottom = Math.max(0, Math.round(num(params.bottom, 0)))
      if (left + right + top + bottom === 0) {
        throw new Error(tr('Chưa đặt số px mở rộng cho phía nào'))
      }
      const raw = await readRawRgb(source, 160, { runId })
      const stats = computeStats(raw.data, raw.width, raw.height)
      const padded = tmpFile()
      const { width: PW, height: PH } = await padCanvas({
        input: source,
        output: padded,
        left,
        right,
        top,
        bottom,
        color: stats.edgeColor,
        runId,
      })
      sidecar.tmpFiles.push(padded)
      const filled = await runH3Once(job, sidecar, {
        picturePath: padded,
        prompt: FIXED_PROMPTS.expand,
        strength: 1,
        expectW: PW,
        expectH: PH,
      })
      const out = tmpFile()
      await overlayAt({ base: filled, top: source, output: out, x: left, y: top, runId })
      return { status: 'done', resultFile: out }
    }
    case 'portrait-retouch': {
      const faces = await detectFacesDetailed({
        source,
        modelsDir: editModelsDir(),
        runId,
      })
      if (faces.length === 0) {
        return { status: 'skipped', note: tr('Không thấy mặt trong ảnh') }
      }
      let working = source
      const skin = num(params.skin, 40)
      if (skin > 0) {
        for (const face of faces) {
          const fx = face.box.x * W
          const fy = face.box.y * H
          const fw = face.box.w * W
          const fh = face.box.h * H
          const cx = Math.max(0, Math.floor(fx - fw * 0.45))
          const cy = Math.max(0, Math.floor(fy - fh * 0.45))
          const cw = Math.min(W - cx, Math.ceil(fw * 1.9))
          const ch = Math.min(H - cy, Math.ceil(fh * 1.9))
          const crop = tmpFile()
          await applyFilter(working, crop, `crop=${cw}:${ch}:${cx}:${cy}`, { runId })
          sidecar.tmpFiles.push(crop)
          // H3 sửa ở cường độ cố định vừa phải; thanh trượt "Mịn da"
          // chỉ là tỉ lệ trộn bản đã sửa vào gốc (trước đây skin% bị
          // áp 2 lần: vừa strength vừa trộn — khó kiểm soát, da nhựa).
          const editedCrop = await runH3Once(job, sidecar, {
            picturePath: crop,
            prompt: FIXED_PROMPTS.retouch,
            strength: 0.55,
            expectW: cw,
            expectH: ch,
          })
          const blendedCrop = await blendOver(crop, editedCrop, skin / 100, runId)
          sidecar.tmpFiles.push(blendedCrop)
          // Trả lại lỗ chân lông/hạt da gốc lên bản đã mịn.
          const detailedCrop = await reinjectDetail(crop, blendedCrop, 0.6, runId)
          sidecar.tmpFiles.push(detailedCrop)
          // Mask elip ôm mặt, tâm mặt trong tọa độ crop.
          const mask = await featherEllipseMask(
            cw,
            ch,
            fx + fw / 2 - cx,
            fy + fh / 2 - cy,
            fw * 0.66,
            fh * 0.74,
            runId
          )
          sidecar.tmpFiles.push(mask)
          working = await compositeCrop({
            original: working,
            cropEdited: detailedCrop,
            maskPath: mask,
            x: cx,
            y: cy,
            runId,
          })
          sidecar.tmpFiles.push(working)
        }
      }
      const adjusted = await applyFaceDetailAdjustments({
        image: working,
        faces,
        teeth: num(params.teeth, 50),
        eyes: num(params.eyes, 40),
        oil: num(params.oil, 60),
        runId,
      })
      return {
        status: 'done',
        resultFile: adjusted,
        note: tf('Đã hậu kỳ {0} khuôn mặt', faces.length),
      }
    }
    case 'remove-watermark': {
      const mask = await resolveMask(job, sidecar, source)
      if (!mask) {
        return { status: 'skipped', note: tr('Không tìm thấy watermark') }
      }
      const edited = await runH3Once(job, sidecar, {
        picturePath: source,
        prompt: FIXED_PROMPTS.removeWatermark,
        strength: num(params.strength, 0.7),
        expectW: W,
        expectH: H,
      })
      const out = tmpFile()
      await compositeWithMask({
        original: source,
        edited,
        maskPath: mask,
        output: out,
        featherPx: 6,
        strength: num(params.strength, 0.7),
        runId,
      })
      return { status: 'done', resultFile: out }
    }
    case 'remove-object':
    case 'replace-region': {
      const mask = await resolveMask(job, sidecar, source)
      if (!mask) {
        throw new Error(
          req.toolId === 'remove-object'
            ? tr('Chưa vẽ vùng cần xóa')
            : tr('Chưa vẽ vùng cần thay')
        )
      }
      const prompt =
        req.toolId === 'remove-object'
          ? FIXED_PROMPTS.removeObject
          : resolveEditPrompt(req)
      const edited = await runH3Once(job, sidecar, {
        picturePath: source,
        prompt,
        strength: num(params.strength, 0.65),
        expectW: W,
        expectH: H,
      })
      const out = tmpFile()
      await compositeWithMask({
        original: source,
        edited,
        maskPath: mask,
        output: out,
        featherPx: 6,
        strength: num(params.strength, 0.65),
        runId,
      })
      return { status: 'done', resultFile: out }
    }
    case 'prompt-edit': {
      const prompt = resolveEditPrompt(req)
      const strength = num(params.strength, 0.65)
      const edited = await runH3Once(job, sidecar, {
        picturePath: source,
        prompt,
        strength,
        sizeParam: params.size,
        expectW: W,
        expectH: H,
      })
      const mask = await resolveMask(job, sidecar, source)
      if (mask) {
        const out = tmpFile()
        await compositeWithMask({
          original: source,
          edited,
          maskPath: mask,
          output: out,
          featherPx: 6,
          strength,
          runId,
        })
        return { status: 'done', resultFile: out }
      }
      const out = await blendOver(source, edited, strength, runId)
      return { status: 'done', resultFile: out }
    }
    case 'outfit-change': {
      // Thay trang phục: ảnh trang phục (Picture 2, có thể tách trang
      // phục sạch từ ảnh đính kèm trước) và/hoặc mô tả text.
      const outfitPath = str(params.outfitImagePath)
      const outfitTextRaw = str(params.outfitText)
      const extract = params.extractOutfit !== false
      const strength = num(params.strength, 0.85)
      let picture2Path: string | undefined
      if (outfitPath) {
        if (!fs.existsSync(outfitPath)) {
          throw new Error(tr('Không thấy file ảnh trang phục — chọn lại ảnh trang phục'))
        }
        if (extract) {
          const osz = await probeImageSize(outfitPath)
          picture2Path = await runH3Once(job, sidecar, {
            picturePath: outfitPath,
            prompt:
              'Isolate only the outfit and clothing from the reference image as a clean e-commerce product photo: the garments alone on a plain light background, ghost mannequin style, no person, no face, no body, no text. Keep the exact colors, fabric, pattern and design of the outfit. Photorealistic, sharp fabric detail.',
            strength: 0.9,
            expectW: osz.width,
            expectH: osz.height,
          })
          sidecar.notes.push(tr('Đã tách trang phục từ ảnh đính kèm'))
          saveSidecar(job.id, sidecar)
        } else {
          picture2Path = outfitPath
        }
      }
      let outfitDesc = ''
      if (outfitTextRaw.trim()) {
        outfitDesc = (
          await translatePromptToEn(outfitTextRaw, { kind: 'outfit' })
        ).text
      }
      const editedPrompt = req.h3Prompt && req.h3Prompt.trim()
      if (!picture2Path && !outfitDesc && !editedPrompt) {
        throw new Error(
          tr('Chưa có trang phục: chọn ảnh trang phục hoặc gõ mô tả trang phục')
        )
      }
      const base = editedPrompt
        ? req.h3Prompt!.trim()
        : picture2Path
          ? 'Change the outfit of the person in <Picture 1> to the outfit shown in <Picture 2>. Keep the same person, same face and identity, same pose, same background and lighting. The new outfit fits the body naturally with realistic fabric folds and shadows. Photorealistic, smooth clear skin, soft even complexion.'
          : 'Change the outfit of the person in <Picture 1> to a new outfit. Keep the same person, same face and identity, same pose, same background and lighting. The new outfit fits the body naturally with realistic fabric folds and shadows. Photorealistic, smooth clear skin, soft even complexion.'
      const prompt =
        outfitDesc && !editedPrompt ? `${base} New outfit: ${outfitDesc}.` : base
      const edited = await runH3Once(job, sidecar, {
        picturePath: source,
        picture2Path,
        prompt,
        strength,
        expectW: W,
        expectH: H,
      })
      return { status: 'done', resultFile: edited }
    }
    case 'variant': {
      // Công cụ Biểu cảm (Hung chốt 02/12/2026, thay Biến thể): mỗi
      // job trong run tạo 1 biểu cảm khác nhau cho cùng ảnh đang chọn.
      const strength = num(params.strength, 0.5)
      const idx = Math.max(
        0,
        Math.min(EXPRESSIONS.length - 1, num(params.expressionIndex, 0))
      )
      // Biểu cảm của job này do hàng đợi gắn sẵn (mẫu đã chọn hoặc
      // text tự thêm); không có thì lấy theo expressionIndex.
      const expr = {
        vi: str(params.expressionVi) || EXPRESSIONS[idx].vi,
        en: str(params.expressionEn) || EXPRESSIONS[idx].en,
      }
      const intensity =
        strength < 0.35 ? 'subtle and natural' : strength > 0.7 ? 'strong and expressive' : 'clear and natural'
      const base =
        req.h3Prompt && req.h3Prompt.trim()
          ? req.h3Prompt.trim()
          : FIXED_PROMPTS.variant
      const edited = await runH3Once(job, sidecar, {
        picturePath: source,
        prompt: `${base} Facial expression: ${expr.en}, ${intensity}.`,
        strength,
        expectW: W,
        expectH: H,
      })
      sidecar.notes.push(tf('Biểu cảm: {0}', expr.vi))
      // Không trộn lên ảnh gốc (bóng ma đè ảnh).
      return { status: 'done', resultFile: edited }
    }
    case 'style': {
      const styleName = str(params.styleName, tr('Điện ảnh'))
      const styleEn = STYLE_EN[styleName] ?? styleName
      const strength = num(params.strength, 0.65)
      const intensity =
        strength < 0.35 ? 'subtle' : strength > 0.7 ? 'strong' : 'clear'
      const edited = await runH3Once(job, sidecar, {
        picturePath: source,
        prompt:
          req.h3Prompt && req.h3Prompt.trim()
            ? req.h3Prompt.trim()
            : `Restyle the reference image with a ${intensity} ${styleEn} style, keeping the same subject, composition and identity.`,
        strength,
        expectW: W,
        expectH: H,
      })
      // Không trộn lên ảnh gốc (bóng ma đè ảnh như Biến thể).
      return { status: 'done', resultFile: edited }
    }
    case 'lighting': {
      const relight = str(params.relightRequest) || (req.requestText ?? '').trim()
      if (!relight) throw new Error(tr('Chưa nhập yêu cầu đổi ánh sáng'))
      const edited = await runH3Once(job, sidecar, {
        picturePath: source,
        prompt: `Relight the reference image: ${relight}. Keep the same subject, composition and identity. Photorealistic, smooth clear skin.`,
        strength: 0.85,
        expectW: W,
        expectH: H,
      })
      const out = await blendOver(source, edited, 0.9, runId)
      return { status: 'done', resultFile: out }
    }
    case 'restore-old': {
      const notes: string[] = []
      // (1) Tiền xử lý ffmpeg: khử ố vàng + giãn tông + khử nhiễu nhẹ.
      let picture = source
      if (bool(params.preClean, true)) {
        picture = await preCleanOldPhoto(source, editTmpDir(), runId)
        sidecar.tmpFiles.push(picture)
        notes.push(tr('Đã tiền xử lý khử ố vàng + nhiễu'))
      }
      // (2) Phục hồi chính trên tham chiếu (bản đã tiền xử lý).
      // Engine Qwen (mặc định, Hung chốt 02/12): chạy ~1MP cho nhanh,
      // trộn theo Cường độ, ESRGAN nâng về cỡ gốc — mặt nhỏ giữ nhận
      // diện tốt hơn H3. Qwen lỗi → rơi về H3 và ghi chú rõ.
      const prompt =
        req.h3Prompt && req.h3Prompt.trim()
          ? req.h3Prompt.trim()
          : restorePrompt(params)
      const strength = num(params.strength, 0.7)
      const restoreMainH3 = async (): Promise<string> => {
        const out = await runH3Once(job, sidecar, {
          picturePath: picture,
          prompt,
          strength,
          expectW: W,
          expectH: H,
        })
        sidecar.tmpFiles.push(out)
        return out
      }
      const restoreMainQwen = async (): Promise<string> => {
        const { width: qw, height: qh } = qwenSizeFor(W, H)
        let input = picture
        if (qw !== W || qh !== H) {
          input = tmpFile()
          await convertImage(picture, input, { width: qw, height: qh, runId })
          sidecar.tmpFiles.push(input)
        }
        const qout = await runQwenOnce(job, sidecar, {
          picturePath: input,
          prompt,
          width: qw,
          height: qh,
        })
        let full = qout
        if (qw !== W || qh !== H) {
          const settings = loadSettings()
          try {
            const up = tmpFile()
            await upscaleImage({
              input: qout,
              output: up,
              scale: 2,
              model: settings.lightModel ? 'light' : 'standard',
              targetLongEdge: Math.max(W, H),
              esrganPath: settings.esrganPath,
              appPath: D().appPath,
              runId,
              tmpDir: editTmpDir(),
            })
            sidecar.tmpFiles.push(up)
            full = up
            notes.push(tr('Qwen phục hồi 1MP, ESRGAN nâng về cỡ gốc'))
          } catch {
            full = tmpFile()
            await convertImage(qout, full, { width: W, height: H, runId })
            sidecar.tmpFiles.push(full)
            notes.push(tr('Qwen phục hồi 1MP, nâng cỡ thường (chưa có ESRGAN)'))
          }
        } else {
          notes.push(tr('Đã phục hồi bằng Qwen'))
        }
        // Cường độ phục hồi = tỉ lệ trộn bản Qwen vào bản đã làm sạch.
        const blended = await blendOver(picture, full, strength, runId)
        sidecar.tmpFiles.push(blended)
        return blended
      }
      const editFaceCropH3 = async (crop: string, cw: number, ch: number) =>
        runH3Once(job, sidecar, {
          picturePath: crop,
          prompt: FIXED_PROMPTS.retouch,
          strength: 0.6,
          expectW: cw,
          expectH: ch,
        })
      const editFaceCropQwen = async (crop: string, cw: number, ch: number) => {
        const { width: qw, height: qh } = qwenSizeFor(cw, ch)
        let input = crop
        if (qw !== cw || qh !== ch) {
          input = tmpFile()
          await convertImage(crop, input, { width: qw, height: qh, runId })
          sidecar.tmpFiles.push(input)
        }
        const qout = await runQwenOnce(job, sidecar, {
          picturePath: input,
          prompt: FIXED_PROMPTS.retouch,
          width: qw,
          height: qh,
        })
        let back = qout
        if (qw !== cw || qh !== ch) {
          back = tmpFile()
          await convertImage(qout, back, { width: cw, height: ch, runId })
          sidecar.tmpFiles.push(back)
        }
        // Trộn 75% bản Qwen để neo nhận diện vào crop gốc.
        const blended = await blendOver(crop, back, 0.75, runId)
        sidecar.tmpFiles.push(blended)
        return blended
      }
      const faceEnhanceLoop = async (
        base: string,
        editCrop: (crop: string, cw: number, ch: number) => Promise<string>
      ): Promise<string> => {
        const faces = await detectFacesDetailed({
          source: base,
          modelsDir: editModelsDir(),
          runId,
        })
        if (faces.length === 0) {
          notes.push(tr('Không thấy mặt — bỏ qua làm rõ mặt'))
          return base
        }
        let current = base
        for (const face of faces) {
          const fx = face.box.x * W
          const fy = face.box.y * H
          const fw = face.box.w * W
          const fh = face.box.h * H
          const cx = Math.max(0, Math.floor(fx - fw * 0.45))
          const cy = Math.max(0, Math.floor(fy - fh * 0.45))
          const cw = Math.min(W - cx, Math.ceil(fw * 1.9))
          const ch = Math.min(H - cy, Math.ceil(fh * 1.9))
          const crop = tmpFile()
          await applyFilter(current, crop, `crop=${cw}:${ch}:${cx}:${cy}`, {
            runId,
          })
          sidecar.tmpFiles.push(crop)
          const editedCrop = await editCrop(crop, cw, ch)
          const detailedCrop = await reinjectDetail(crop, editedCrop, 0.6, runId)
          sidecar.tmpFiles.push(detailedCrop)
          const mask = await featherEllipseMask(
            cw,
            ch,
            fx + fw / 2 - cx,
            fy + fh / 2 - cy,
            fw * 0.66,
            fh * 0.74,
            runId
          )
          sidecar.tmpFiles.push(mask)
          current = await compositeCrop({
            original: current,
            cropEdited: detailedCrop,
            maskPath: mask,
            x: cx,
            y: cy,
            runId,
          })
          sidecar.tmpFiles.push(current)
        }
        notes.push(tf('Đã làm rõ {0} khuôn mặt', faces.length))
        return current
      }
      let working: string
      if (str(params.engine, 'qwen') === 'qwen') {
        try {
          working = await restoreMainQwen()
          if (bool(params.faceEnhance)) {
            working = await faceEnhanceLoop(working, editFaceCropQwen)
          }
        } catch (e) {
          if (jobCancelled(job.id)) throw e
          const why = e instanceof Error ? e.message : String(e)
          notes.push(tf('Qwen không chạy được ({0}) — đã dùng H3', why.slice(0, 160)))
          working = await restoreMainH3()
          if (bool(params.faceEnhance)) {
            working = await faceEnhanceLoop(working, editFaceCropH3)
          }
        }
      } else {
        working = await restoreMainH3()
        if (bool(params.faceEnhance)) {
          working = await faceEnhanceLoop(working, editFaceCropH3)
        }
      }
      // (4) Có mask (vùng rách/mất góc): ngoài mask giữ pixel gốc 100%.
      const mask = await resolveMask(job, sidecar, source)
      if (mask) {
        const out = tmpFile()
        await compositeWithMask({
          original: source,
          edited: working,
          maskPath: mask,
          output: out,
          featherPx: 6,
          strength: 1,
          runId,
        })
        sidecar.tmpFiles.push(working)
        working = out
        notes.push(tr('Đã lấp vùng vẽ mask, ngoài mask giữ nguyên ảnh gốc'))
      }
      // (5) Tăng nét nhẹ bước cuối.
      if (bool(params.sharpen, true)) {
        const sharp = tmpFile()
        await applyFilter(working, sharp, 'unsharp=5:5:0.6:5:5:0.0', { runId })
        sidecar.tmpFiles.push(working)
        working = sharp
      }
      return {
        status: 'done',
        resultFile: working,
        note: notes.length > 0 ? notes.join(' • ') : undefined,
      }
    }
    default:
      throw new Error(tf('Công cụ {0} không chạy trong hàng đợi', req.toolId))
  }
}

/** Hoàn tất job: tạo EditResultRecord + cập nhật JobRecord + bắn event. */

/** Đếm tiến trình theo run hàng đợi: tổng số job của run (đọc từ
 *  sidecar lúc job đầu tiên kết thúc) để phát event finished đúng lúc.
 *  Trước đây finishJob/failJob không phát finished nên dòng "Đang sửa"
 *  của run hàng đợi treo mãi trên UI dù job đã xong (Hung báo 02/12). */
const runTotals = new Map<string, number>()

function emitRunProgress(
  sidecar: EditJobSidecar,
  record: InternalEditRecord,
  error?: string
): void {
  const runId = sidecar.runId
  let total = runTotals.get(runId)
  if (total == null) {
    const sidecars = loadSidecars()
    total = Math.max(
      1,
      Object.values(sidecars).filter((sc) => sc.runId === runId).length
    )
    runTotals.set(runId, total)
  }
  const remaining = Object.values(loadSidecars()).filter(
    (sc) => sc.runId === runId
  ).length
  const done = Math.max(1, total - remaining + 1)
  const finished = done >= total
  if (finished) runTotals.delete(runId)
  emitProgress({
    runId,
    toolId: sidecar.req.toolId,
    done: Math.min(done, total),
    total,
    result: publicRecord(record),
    finished,
    ...(error ? { error } : {}),
  })
}

function finishJob(
  job: JobRecord,
  sidecar: EditJobSidecar,
  outcome: JobOutcome,
  startedAt: number
): void {
  const resultId = job.editResultId ?? newResultId()
  const notes = [...sidecar.notes, outcome.note].filter(Boolean)
  const note = notes.length > 0 ? notes.join(' • ') : undefined
  const sourcePath = job.editSourcePath ?? sidecar.req.sources[0]
  // Lịch sử không phá hủy: done → chuỗi cũ + bước này; skipped → giữ chuỗi cũ.
  const chain =
    outcome.status === 'done'
      ? buildHistory(sidecar.req, sourcePath, {
          tokensUsed: sidecar.tokensUsed > 0 ? sidecar.tokensUsed : undefined,
          note,
        })
      : buildHistory(sidecar.req, sourcePath)
  const record: InternalEditRecord = {
    id: resultId,
    toolId: sidecar.req.toolId,
    sourcePath,
    history:
      outcome.status === 'done' ? chain.history : chain.history.slice(0, -1),
    originalPath: chain.originalPath,
    resultPath:
      outcome.status === 'done' && outcome.resultFile
        ? adoptResultFile(resultId, outcome.resultFile)
        : '',
    status: outcome.status,
    note,
    tokensUsed: sidecar.tokensUsed > 0 ? sidecar.tokensUsed : undefined,
    createdAt: Date.now(),
    durationMs: Date.now() - startedAt,
    output: sidecar.req.output,
    sourceRoot:
      typeof sidecar.req.params.sourceRoot === 'string'
        ? sidecar.req.params.sourceRoot
        : undefined,
  }
  addResult(record)
  updateJob(job.id, {
    status: outcome.status === 'skipped' ? 'done' : 'done',
    doneAt: Date.now(),
  })
  emitRunProgress(sidecar, record)
  deleteSidecar(job.id)
  emitResultsChanged()
}

function failJob(job: JobRecord, sidecar: EditJobSidecar, error: string, startedAt: number): void {
  const resultId = job.editResultId ?? newResultId()
  const sourcePath = job.editSourcePath ?? sidecar.req.sources[0]
  // Job lỗi không sinh ảnh mới — lịch sử giữ nguyên chuỗi của nguồn.
  const chain = buildHistory(sidecar.req, sourcePath)
  const record: InternalEditRecord = {
    id: resultId,
    toolId: sidecar.req.toolId,
    sourcePath,
    history: chain.history.slice(0, -1),
    originalPath: chain.originalPath,
    resultPath: '',
    status: 'failed',
    note: error,
    tokensUsed: sidecar.tokensUsed > 0 ? sidecar.tokensUsed : undefined,
    createdAt: Date.now(),
    durationMs: Date.now() - startedAt,
    output: sidecar.req.output,
  }
  addResult(record)
  updateJob(job.id, { status: 'failed', error, doneAt: Date.now() })
  emitRunProgress(sidecar, record, error)
  deleteSidecar(job.id)
  emitResultsChanged()
  log('error', tr('[edit] Job sửa ảnh lỗi'), { jobId: job.id, tool: sidecar.req.toolId, error })
}

/** Xử lý 1 job edit trong hàng đợi (runner gọi tuần tự). */
export async function processEditJob(jobId: string): Promise<void> {
  const job = D().loadJobs().find((j) => j.id === jobId)
  if (!job || job.kind !== 'edit') return
  if (job.status === 'cancelled') {
    deleteSidecar(jobId)
    return
  }
  const sidecar = getSidecar(jobId)
  if (!sidecar) {
    updateJob(jobId, {
      status: 'failed',
      error: tr('Mất dữ liệu job sửa ảnh (app đã khởi động lại?) — chạy lại công cụ này'),
      doneAt: Date.now(),
    })
    return
  }
  const startedAt = Date.now()
  updateJob(jobId, { status: 'running' })
  try {
    // Job đã submit H3 từ phiên trước (app khởi động lại): chờ output rồi
    // chạy lại pipeline hậu xử lý từ đầu cho chắc (submit mới nếu cần).
    const outcome = await runToolPipeline(job, sidecar)
    if (jobCancelled(jobId)) {
      deleteSidecar(jobId)
      return
    }
    finishJob(job, sidecar, outcome, startedAt)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    if (msg === '__cancelled__' || jobCancelled(jobId)) {
      deleteSidecar(jobId)
      return
    }
    failJob(job, sidecar, msg, startedAt)
  }
}

export { publicRecord }
