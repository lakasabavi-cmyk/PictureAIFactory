// Các công cụ chạy bằng ffmpeg (thực thi ngay) + helper ghép ảnh cho
// công cụ GPU/H3. Không import electron — đường dẫn thư mục LUT truyền vào.
import fs from 'node:fs'
import path from 'node:path'
import { tr, tf } from '../i18n'
import {
  applyFilter,
  compositeOverBackground,
  convertImage,
  escapeFilterPath,
  probeImageSize,
  readRawRgb,
  runFfmpeg,
} from './ffmpeg'
import {
  collageCanvasSize,
  collageLayoutName,
  collageRectsFor,
} from '../../../src/lib/collageLayouts'
import {
  autoBalanceFilter,
  computeStats,
  denoiseFilter,
  detectHorizonAngle,
  lightingFilter,
  type BalanceParams,
  type LightingParams,
} from './stats'

export type ToolContext = {
  source: string
  params: Record<string, unknown>
  tmpDir: string
  runId?: string
  lutDir: string
}

export type ToolOutcome = {
  /** File kết quả tạm (png/jpg) — caller chuyển vào edit-results store. */
  outputPath: string
  note?: string
}

const num = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback
const str = (v: unknown, fallback = ''): string =>
  typeof v === 'string' ? v : fallback
const bool = (v: unknown, fallback = false): boolean =>
  typeof v === 'boolean' ? v : fallback

function tmpOut(ctx: ToolContext, ext = '.png'): string {
  return path.join(
    ctx.tmpDir,
    `out_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}${ext}`
  )
}

/** Cân bằng sáng & màu (Auto Tone & White Balance). */
export async function toolAutoBalance(ctx: ToolContext): Promise<ToolOutcome> {
  const p: BalanceParams = {
    mode: str(ctx.params.mode, 'auto') === 'reference' ? 'reference' : 'auto',
    strength: num(ctx.params.strength, 80),
    temp: num(ctx.params.temp, 0),
    tint: num(ctx.params.tint, 0),
    brightness: num(ctx.params.brightness, 0),
    contrast: num(ctx.params.contrast, 0),
  }
  const raw = await readRawRgb(ctx.source, 320, { runId: ctx.runId })
  const stats = computeStats(raw.data, raw.width, raw.height)
  let refStats
  if (p.mode === 'reference') {
    const refPath = str(ctx.params.referencePath)
    if (!refPath || !fs.existsSync(refPath)) {
      throw new Error(tr('Chưa chọn ảnh mẫu để cân bằng theo'))
    }
    const r = await readRawRgb(refPath, 320, { runId: ctx.runId })
    refStats = computeStats(r.data, r.width, r.height)
  }
  const filter = autoBalanceFilter(stats, p, refStats)
  const out = tmpOut(ctx)
  await applyFilter(ctx.source, out, filter, { runId: ctx.runId })
  return {
    outputPath: out,
    note:
      p.mode === 'reference'
        ? tr('Đã khớp sáng/màu theo ảnh mẫu')
        : tf('Đã cân bằng tự động (nhiễu hạt ước lượng {0})', stats.noise.toFixed(1)),
  }
}

export const LUT_PRESETS: { id: string; name: string }[] = [
  { id: 'warm-cinematic', name: 'Ấm điện ảnh' },
  { id: 'clean-natural', name: 'Sạch tự nhiên' },
  { id: 'vivid', name: 'Đầy màu sắc' },
  { id: 'film-fade', name: 'Mờ phim' },
  { id: 'mono', name: 'Đơn sắc' },
]

export function lutFileFor(
  lutDir: string,
  presetId: string,
  cubePath: string
): string {
  if (cubePath) {
    if (!fs.existsSync(cubePath)) {
      throw new Error(tf('Không thấy file LUT: {0}', cubePath))
    }
    return cubePath
  }
  const preset = LUT_PRESETS.find((p) => p.id === presetId) ?? LUT_PRESETS[0]
  const file = path.join(lutDir, `${preset.id}.cube`)
  if (!fs.existsSync(file)) {
    throw new Error(
      tf('Thiếu file LUT có sẵn {0}.cube — chạy lại app (prebuild sinh LUT) hoặc chọn file .cube ngoài', preset.id)
    )
  }
  return file
}

/** Filter áp LUT với cường độ trộn 0–100. */
export function lutFilter(cubeFile: string, strength: number): string {
  const s = Math.max(0, Math.min(1, strength / 100))
  const lut = `lut3d=file='${escapeFilterPath(cubeFile)}':interp=tetrahedral`
  if (s >= 0.999) return lut
  if (s <= 0.001) return 'null'
  return `split[a][b];[b]${lut}[x];[a][x]blend=all_mode=normal:all_opacity=${s.toFixed(3)}`
}

/** Preset / LUT. */
export async function toolPresetLut(ctx: ToolContext): Promise<ToolOutcome> {
  const cube = lutFileFor(
    ctx.lutDir,
    str(ctx.params.presetId),
    str(ctx.params.cubePath)
  )
  const out = tmpOut(ctx)
  await applyFilter(ctx.source, out, lutFilter(cube, num(ctx.params.strength, 70)), {
    runId: ctx.runId,
  })
  const name =
    LUT_PRESETS.find((p) => p.id === str(ctx.params.presetId))?.name ??
    path.basename(cube)
  return { outputPath: out, note: tf('Đã áp preset {0}', name) }
}

/** Ánh sáng cơ bản (phần ffmpeg). */
export async function toolLighting(ctx: ToolContext): Promise<ToolOutcome> {
  const p: LightingParams = {
    brightness: num(ctx.params.brightness, 0),
    contrast: num(ctx.params.contrast, 0),
    saturation: num(ctx.params.saturation, 0),
    temp: num(ctx.params.temp, 0),
    tint: num(ctx.params.tint, 0),
  }
  const out = tmpOut(ctx)
  await applyFilter(ctx.source, out, lightingFilter(p), { runId: ctx.runId })
  return { outputPath: out }
}

export type CropRect = { x: number; y: number; w: number; h: number }

/**
 * Hình chữ nhật cắt lớn nhất theo tỉ lệ r nằm trọn trong ảnh W×H sau khi
 * xoay θ độ (không dính góc đen), tâm lệch theo vị trí chọn.
 * Tọa độ tính trong khung đã xoay (RW×RH).
 */
export function straightenCropRect(
  W: number,
  H: number,
  angleDeg: number,
  ratio: number,
  position: 'center' | 'top' | 'bottom' | 'left' | 'right'
): { rect: CropRect; rotatedW: number; rotatedH: number } {
  const th = (Math.abs(angleDeg) * Math.PI) / 180
  const cos = Math.cos(th)
  const sin = Math.sin(th)
  const RW = W * cos + H * sin
  const RH = W * sin + H * cos
  // Nửa bề rộng a, nửa bề cao b=a/ratio; ràng buộc góc nằm trong ảnh gốc:
  // a*cos + b*sin <= W/2 và a*sin + b*cos <= H/2.
  const a = Math.min(
    W / 2 / (cos + sin / ratio),
    H / 2 / (sin + cos / ratio)
  )
  const b = a / ratio
  let dx = 0
  let dy = 0
  const slack1 = W / 2 - (a * cos + b * sin)
  const slack2 = H / 2 - (a * sin + b * cos)
  if (position === 'top' || position === 'bottom') {
    // dy lệch dọc: |dy|*sin <= slack1 và |dy|*cos <= slack2
    const t = Math.min(
      sin > 1e-6 ? slack1 / sin : Number.POSITIVE_INFINITY,
      slack2 / cos
    )
    dy = position === 'top' ? -t : t
  } else if (position === 'left' || position === 'right') {
    const t = Math.min(
      slack1 / cos,
      sin > 1e-6 ? slack2 / sin : Number.POSITIVE_INFINITY
    )
    dx = position === 'left' ? -t : t
  }
  const w = Math.max(2, Math.floor(a * 2))
  const h = Math.max(2, Math.floor(b * 2))
  const x = Math.round(RW / 2 + dx - w / 2)
  const y = Math.round(RH / 2 + dy - h / 2)
  return {
    rect: {
      x: Math.max(0, Math.min(Math.floor(RW) - w, x)),
      y: Math.max(0, Math.min(Math.floor(RH) - h, y)),
      w,
      h,
    },
    rotatedW: Math.round(RW),
    rotatedH: Math.round(RH),
  }
}

export function parseRatio(ratio: string, W: number, H: number): number {
  const m = ratio.match(/^(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)$/)
  if (!m) return W / H
  return Number(m[1]) / Number(m[2])
}

/** Cắt & căn thẳng (Auto Straighten & Crop). */
export async function toolStraightenCrop(
  ctx: ToolContext
): Promise<ToolOutcome> {
  const { width: W, height: H } = await probeImageSize(ctx.source)
  const auto = bool(ctx.params.autoStraighten, true)
  const maxAngle = Math.max(0, num(ctx.params.maxAngle, 15))
  const manual = ctx.params.manualAngle
  let angle = 0
  let note = ''
  if (typeof manual === 'number' && Number.isFinite(manual) && manual !== 0) {
    angle = manual
    note = `Xoay tay ${manual.toFixed(1)}°`
  } else if (auto) {
    const raw = await readRawRgb(ctx.source, 320, { runId: ctx.runId })
    const det = detectHorizonAngle(raw.data, raw.width, raw.height)
    if (det.confident) {
      angle = Math.max(-maxAngle, Math.min(maxAngle, det.angleDeg))
      note = tf('Đã căn thẳng {0}°', angle.toFixed(1))
    } else {
      note = tr('Không rõ chân trời — giữ nguyên góc')
    }
  }
  const ratio = parseRatio(str(ctx.params.ratio, 'keep'), W, H)
  const position = (str(ctx.params.position, 'center') || 'center') as
    | 'center'
    | 'top'
    | 'bottom'
    | 'left'
    | 'right'
  const { rect } = straightenCropRect(W, H, angle, ratio, position)
  const out = tmpOut(ctx)
  // ffmpeg rotate: góc dương xoay theo chiều kim đồng hồ (hệ tọa độ ảnh
  // y hướng xuống) — đường chân trời nghiêng +angle (dốc xuống phải) thì
  // xoay -angle để thẳng. Đã kiểm chứng bằng test (test-edit-engines).
  const rad = (-angle * Math.PI) / 180
  const filter =
    angle !== 0
      ? `rotate=${rad.toFixed(6)}:ow=rotw(${rad.toFixed(6)}):oh=roth(${rad.toFixed(6)}):c=black,crop=${rect.w}:${rect.h}:${rect.x}:${rect.y}`
      : `crop=${rect.w}:${rect.h}:${rect.x}:${rect.y}`
  await applyFilter(ctx.source, out, filter, { runId: ctx.runId })
  return { outputPath: out, note: note || undefined }
}

/** Chèn logo. */
export async function toolLogo(ctx: ToolContext): Promise<ToolOutcome> {
  const logoPath = str(ctx.params.logoPath)
  if (!logoPath || !fs.existsSync(logoPath)) {
    throw new Error(tr('Chưa chọn file logo (hoặc file không tồn tại)'))
  }
  const { width: W } = await probeImageSize(ctx.source)
  const scalePct = Math.max(1, Math.min(80, num(ctx.params.scalePct, 15)))
  const opacity = Math.max(0, Math.min(1, num(ctx.params.opacity, 90) / 100))
  const margin = Math.max(0, Math.round(num(ctx.params.marginPx, 24)))
  const logoW = Math.max(8, Math.round((W * scalePct) / 100))
  const pos = str(ctx.params.position, 'br')
  const xy =
    pos === 'bl'
      ? `${margin}:H-h-${margin}`
      : pos === 'tr'
        ? `W-w-${margin}:${margin}`
        : pos === 'tl'
          ? `${margin}:${margin}`
          : pos === 'center'
            ? '(W-w)/2:(H-h)/2'
            : `W-w-${margin}:H-h-${margin}`
  const out = tmpOut(ctx)
  await runFfmpeg(
    [
      '-y', '-v', 'error',
      '-i', ctx.source,
      '-i', logoPath,
      '-filter_complex',
      `[1:v]scale=${logoW}:-1,format=rgba,colorchannelmixer=aa=${opacity.toFixed(3)}[lg];[0:v][lg]overlay=${xy}[out]`,
      '-map', '[out]',
      '-frames:v', '1',
      out,
    ],
    { runId: ctx.runId }
  )
  return { outputPath: out }
}

/** Nén & định dạng. */
export async function toolCompress(ctx: ToolContext): Promise<ToolOutcome> {
  const format = str(ctx.params.format, 'jpg')
  const ext = format === 'png' ? '.png' : format === 'webp' ? '.webp' : '.jpg'
  const out = tmpOut(ctx, ext)
  const maxLongEdge = num(ctx.params.maxLongEdge, 0)
  await convertImage(ctx.source, out, {
    runId: ctx.runId,
    quality: num(ctx.params.quality, 85),
    maxLongEdge: maxLongEdge > 0 ? maxLongEdge : undefined,
  })
  const before = fs.statSync(ctx.source).size
  const after = fs.statSync(out).size
  return {
    outputPath: out,
    note: `${(before / 1024).toFixed(0)}KB → ${(after / 1024).toFixed(0)}KB`,
  }
}

/** Ghép ảnh theo bố cục chọn sẵn (ô theo tỉ lệ khung) + tỉ lệ khung
 *  hình + cạnh dài đầu ra. Không có layoutId thì chạy kiểu cũ
 *  (grid/row/column) cho tương thích lịch sử. */
export async function toolCollage(
  sources: string[],
  params: Record<string, unknown>,
  tmpDir: string,
  runId?: string
): Promise<ToolOutcome> {
  if (sources.length < 2) throw new Error(tr('Ghép ảnh cần ít nhất 2 ảnh'))
  const gap = Math.max(0, Math.round(num(params.gap, 8)))
  const bg = str(params.bgColor, '#111827').replace('#', '0x')
  const out = path.join(
    tmpDir,
    `collage_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}.png`
  )
  const layoutId = str(params.layoutId)
  if (!layoutId) {
    return toolCollageLegacy(sources, params, out, gap, bg, runId)
  }
  // Số ảnh ghép do người dùng chọn trước (2–9): lấy đúng số ảnh đầu,
  // thiếu ảnh thì báo rõ thay vì ghép lệch bố cục.
  const want = Math.max(2, Math.min(9, Math.round(num(params.collageCount, sources.length)) || sources.length))
  if (sources.length < want) {
    throw new Error(
      tf('Ghép {0} ảnh cần thêm {1} ảnh nguồn (đang có {2})', want, want - sources.length, sources.length)
    )
  }
  sources = sources.slice(0, want)
  const sizes = await Promise.all(sources.map((s) => probeImageSize(s)))
  const { w: W, h: H } = collageCanvasSize(
    str(params.aspect, '1:1'),
    num(params.outputLongEdge, 2048),
    sizes[0].width,
    sizes[0].height
  )
  const rects = collageRectsFor(layoutId, sources.length)
  const inputs: string[] = []
  for (const s of sources) inputs.push('-i', s)
  const fc: string[] = [`color=c=${bg}:s=${W}x${H}[bg]`]
  const half = Math.floor(gap / 2)
  rects.forEach((rect, i) => {
    const x = Math.round(rect[0] * W) + half
    const y = Math.round(rect[1] * H) + half
    const w = Math.max(2, Math.round(rect[2] * W) - gap)
    const h = Math.max(2, Math.round(rect[3] * H) - gap)
    fc.push(
      `[${i}:v]scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h}[c${i}]`
    )
    fc.push(
      i === 0
        ? `[bg][c0]overlay=${x}:${y}[t0]`
        : `[t${i - 1}][c${i}]overlay=${x}:${y}[t${i}]`
    )
  })
  fc.push(`[t${rects.length - 1}]null[out]`)
  await runFfmpeg(
    [
      '-y', '-v', 'error',
      ...inputs,
      '-filter_complex', fc.join(';'),
      '-map', '[out]',
      '-frames:v', '1',
      out,
    ],
    { runId }
  )
  return {
    outputPath: out,
    note: tf('Đã ghép {0} ảnh • {1} • {2}×{3}', sources.length, collageLayoutName(layoutId, sources.length), W, H),
  }
}

/** Ghép kiểu cũ (lưới/hàng/cột, ô vuông 640) — chỉ khi không có layoutId. */
async function toolCollageLegacy(
  sources: string[],
  params: Record<string, unknown>,
  out: string,
  gap: number,
  bg: string,
  runId?: string
): Promise<ToolOutcome> {
  const layout = str(params.layout, 'grid')
  const sizes = await Promise.all(sources.map((s) => probeImageSize(s)))
  const inputs: string[] = []
  for (const s of sources) inputs.push('-i', s)
  const fc: string[] = []
  if (layout === 'row' || layout === 'column') {
    const horizontal = layout === 'row'
    const target = horizontal
      ? Math.min(1200, Math.min(...sizes.map((s) => s.height)))
      : Math.min(1200, Math.min(...sizes.map((s) => s.width)))
    sources.forEach((_, i) => {
      fc.push(
        horizontal
          ? `[${i}:v]scale=-2:${target}:flags=lanczos,pad=iw+${gap}:ih+${gap}:${gap / 2}:${gap / 2}:color=${bg}[c${i}]`
          : `[${i}:v]scale=${target}:-2:flags=lanczos,pad=iw+${gap}:ih+${gap}:${gap / 2}:${gap / 2}:color=${bg}[c${i}]`
      )
    })
    const labels = sources.map((_, i) => `[c${i}]`).join('')
    fc.push(
      `${labels}${horizontal ? 'hstack' : 'vstack'}=inputs=${sources.length}[out]`
    )
  } else {
    const cols = Math.max(1, Math.min(6, Math.round(num(params.columns, 3))))
    const rows = Math.ceil(sources.length / cols)
    const cellW = 640
    const cellH = 640
    sources.forEach((_, i) => {
      fc.push(
        `[${i}:v]scale=${cellW}:${cellH}:force_original_aspect_ratio=increase,crop=${cellW}:${cellH},pad=${cellW + gap}:${cellH + gap}:${gap / 2}:${gap / 2}:color=${bg}[c${i}]`
      )
    })
    const total = cols * rows
    const labels: string[] = sources.map((_, i) => `[c${i}]`)
    for (let i = sources.length; i < total; i++) {
      fc.push(`color=c=${bg}:s=${cellW + gap}x${cellH + gap}[c${i}]`)
      labels.push(`[c${i}]`)
    }
    fc.push(`${labels.join('')}xstack=inputs=${total}:grid=${cols}x${rows}[out]`)
  }
  await runFfmpeg(
    [
      '-y', '-v', 'error',
      ...inputs,
      '-filter_complex', fc.join(';'),
      '-map', '[out]',
      '-frames:v', '1',
      out,
    ],
    { runId }
  )
  return { outputPath: out, note: tf('Đã ghép {0} ảnh', sources.length) }
}

/** Khử nhiễu bằng ffmpeg (phần denoise của Khử nhiễu & Nâng nét). */
export async function denoiseOnly(
  input: string,
  output: string,
  denoiseParam: unknown,
  runId?: string
): Promise<{ noise: number }> {
  const raw = await readRawRgb(input, 320, { runId })
  const stats = computeStats(raw.data, raw.width, raw.height)
  const manual =
    typeof denoiseParam === 'number' ? denoiseParam : undefined
  const filter = denoiseFilter(stats.noise, manual)
  if (filter === 'null') {
    await convertImage(input, output, { runId })
  } else {
    await applyFilter(input, output, filter, { runId })
  }
  return { noise: stats.noise }
}

/**
 * Ghép mặt nạ tách nền thành ảnh RGBA + làm mềm viền (feather): mask
 * (trắng = chủ thể) gblur rồi alphamerge lên ảnh gốc.
 */
export async function applyAlphaMask(opts: {
  source: string
  maskPath: string
  output: string
  feather: number
  runId?: string
}): Promise<void> {
  const { width, height } = await probeImageSize(opts.source)
  const feather = Math.max(0, opts.feather)
  const fc =
    `[1:v]scale=${width}:${height},format=gray` +
    (feather > 0 ? `,gblur=sigma=${feather}` : '') +
    `[mk];[0:v]format=rgba[src];[src][mk]alphamerge[out]`
  await runFfmpeg(
    [
      '-y', '-v', 'error',
      '-i', opts.source,
      '-i', opts.maskPath,
      '-filter_complex', fc,
      '-map', '[out]',
      '-frames:v', '1',
      opts.output,
    ],
    { runId: opts.runId }
  )
}

/** Xóa nền theo mask đã có (BiRefNet cấp mask): ra trong suốt/màu/ảnh. */
export async function removeBgWithMask(opts: {
  source: string
  maskPath: string
  output: string
  outputMode: 'transparent' | 'color' | 'image'
  bgColor?: string
  bgImagePath?: string
  feather: number
  tmpDir: string
  runId?: string
}): Promise<void> {
  const rgba = path.join(
    opts.tmpDir,
    `rgba_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}.png`
  )
  await applyAlphaMask({
    source: opts.source,
    maskPath: opts.maskPath,
    output: rgba,
    feather: opts.feather,
    runId: opts.runId,
  })
  if (opts.outputMode === 'transparent') {
    fs.copyFileSync(rgba, opts.output)
    return
  }
  await compositeOverBackground({
    subjectRgba: rgba,
    output: opts.output,
    bgColor: opts.outputMode === 'color' ? opts.bgColor ?? 'white' : undefined,
    bgImagePath: opts.outputMode === 'image' ? opts.bgImagePath : undefined,
    runId: opts.runId,
  })
}
