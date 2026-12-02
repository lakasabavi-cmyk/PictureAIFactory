// Chạy ffmpeg cho tab Sửa ảnh: tìm binary (ffmpeg-static → 'ffmpeg' trên
// PATH), spawn + thu lỗi, đọc kích thước ảnh, đọc pixel thô, và các helper
// ghép ảnh dùng chung (ghép mask, pad canvas, đổi định dạng...).
// Module này KHÔNG import electron để test được bằng node thuần
// (verify/test-edit-engines.mjs).
import { spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { tr, tf } from '../i18n'

let cachedBin: string | null = null

/** Đường dẫn ffmpeg: ffmpeg-static (đã unpack khỏi asar khi đóng gói),
 *  không có thì 'ffmpeg' trên PATH (máy dev/VM). */
export function ffmpegBin(): string {
  if (cachedBin) return cachedBin
  try {
    // ffmpeg-static export thẳng đường dẫn binary (module.exports = path).
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const p = require('ffmpeg-static') as string | null
    if (p && typeof p === 'string') {
      const unpacked = p.replace('app.asar', 'app.asar.unpacked')
      if (fs.existsSync(unpacked)) {
        cachedBin = unpacked
        return cachedBin
      }
      if (fs.existsSync(p)) {
        cachedBin = p
        return cachedBin
      }
    }
  } catch {
    // rơi xuống PATH
  }
  cachedBin = 'ffmpeg'
  return cachedBin
}

export type FfmpegResult = {
  stdout: Buffer
  stderr: string
}

/** Registry process đang chạy theo runId để hủy được (edit:cancelRun). */
const activeChildren = new Map<string, Set<ChildProcess>>()

export function killRunChildren(runId: string): void {
  const set = activeChildren.get(runId)
  if (!set) return
  for (const child of set) {
    try {
      child.kill('SIGKILL')
    } catch {
      // đã chết
    }
  }
  activeChildren.delete(runId)
}

/** Đăng ký process ngoài (vd ESRGAN) vào registry hủy theo runId. */
export function trackExternalChild(
  runId: string | undefined,
  child: ChildProcess
): void {
  trackChild(runId, child)
}

function trackChild(runId: string | undefined, child: ChildProcess): void {
  if (!runId) return
  let set = activeChildren.get(runId)
  if (!set) {
    set = new Set()
    activeChildren.set(runId, set)
  }
  set.add(child)
  child.on('close', () => {
    set.delete(child)
    if (set.size === 0) activeChildren.delete(runId)
  })
}

/** Chạy ffmpeg với args; ném lỗi tiếng Việt kèm đuôi stderr khi thất bại. */
export function runFfmpeg(
  args: string[],
  opts: { runId?: string; input?: Buffer; timeoutMs?: number } = {}
): Promise<FfmpegResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegBin(), args, { windowsHide: true })
    trackChild(opts.runId, child)
    const outChunks: Buffer[] = []
    let stderr = ''
    let settled = false
    const timer =
      opts.timeoutMs && opts.timeoutMs > 0
        ? setTimeout(() => {
            try {
              child.kill('SIGKILL')
            } catch {
              // ignore
            }
            if (!settled) {
              settled = true
              reject(new Error(tr('ffmpeg chạy quá lâu, đã dừng')))
            }
          }, opts.timeoutMs)
        : null
    child.stdout.on('data', (d: Buffer) => outChunks.push(d))
    child.stderr.on('data', (d: Buffer) => {
      stderr += d.toString('utf8')
      if (stderr.length > 200_000) stderr = stderr.slice(-100_000)
    })
    child.on('error', (e) => {
      if (timer) clearTimeout(timer)
      if (!settled) {
        settled = true
        reject(
          new Error(
            tf('Không chạy được ffmpeg ({0}): {1}. Cài lại app hoặc kiểm tra ffmpeg-static.', ffmpegBin(), e.message)
          )
        )
      }
    })
    child.on('close', (code) => {
      if (timer) clearTimeout(timer)
      if (settled) return
      settled = true
      if (code === 0) {
        resolve({ stdout: Buffer.concat(outChunks), stderr })
      } else {
        const tail = stderr.trim().split('\n').slice(-6).join('\n')
        reject(new Error(tf('ffmpeg lỗi (mã {0}): {1}', code, tail.slice(0, 800))))
      }
    })
    if (opts.input) {
      child.stdin.on('error', () => {
        // ffmpeg đóng stdin sớm (lỗi args) — lỗi thật nằm ở stderr/exit code.
      })
      child.stdin.end(opts.input)
    } else {
      child.stdin.end()
    }
  })
}

/** Đọc kích thước ảnh bằng ffmpeg -i (parse stderr, không cần ffprobe). */
export async function probeImageSize(
  filePath: string
): Promise<{ width: number; height: number }> {
  const { stderr } = await runFfmpeg(['-hide_banner', '-i', filePath]).catch(
    (e: unknown) => {
      // ffmpeg -i không có output file trả mã 1 nhưng stderr vẫn có thông tin.
      const msg = e instanceof Error ? e.message : String(e)
      return { stdout: Buffer.alloc(0), stderr: msg }
    }
  )
  const m = stderr.match(/Stream #\d+:\d+.*Video:.*?(\d{2,5})x(\d{2,5})/s)
  if (!m) {
    // Thử parse dạng rút gọn trong message lỗi của runFfmpeg.
    const m2 = stderr.match(/(\d{2,5})x(\d{2,5})/)
    if (!m2) throw new Error(tf('Không đọc được kích thước ảnh: {0}', path.basename(filePath)))
    return { width: Number(m2[1]), height: Number(m2[2]) }
  }
  return { width: Number(m[1]), height: Number(m[2]) }
}

/** Đọc pixel RGB24 thô của ảnh thu nhỏ (cạnh dài <= maxDim) để tính thống kê. */
export async function readRawRgb(
  filePath: string,
  maxDim: number,
  opts: { runId?: string } = {}
): Promise<{ data: Buffer; width: number; height: number }> {
  const { width: w0, height: h0 } = await probeImageSize(filePath)
  const scale = Math.min(1, maxDim / Math.max(w0, h0))
  const width = Math.max(2, Math.round(w0 * scale))
  const height = Math.max(2, Math.round(h0 * scale))
  const { stdout } = await runFfmpeg(
    [
      '-v', 'error',
      '-i', filePath,
      '-vf', `scale=${width}:${height}:flags=area`,
      '-frames:v', '1',
      '-f', 'rawvideo',
      '-pix_fmt', 'rgb24',
      '-',
    ],
    { runId: opts.runId }
  )
  const expected = width * height * 3
  if (stdout.length < expected) {
    throw new Error(tf('Đọc pixel ảnh thất bại: {0}', path.basename(filePath)))
  }
  return { data: stdout.subarray(0, expected), width, height }
}

/** Đọc pixel RGB24 thô ở kích thước chỉ định (không giữ tỉ lệ) — cho ONNX. */
export async function readRawRgbSized(
  filePath: string,
  width: number,
  height: number,
  opts: { runId?: string; padColor?: string } = {}
): Promise<Buffer> {
  const vf = opts.padColor
    ? `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=${opts.padColor}`
    : `scale=${width}:${height}`
  const { stdout } = await runFfmpeg(
    [
      '-v', 'error',
      '-i', filePath,
      '-vf', vf,
      '-frames:v', '1',
      '-f', 'rawvideo',
      '-pix_fmt', 'rgb24',
      '-',
    ],
    { runId: opts.runId }
  )
  const expected = width * height * 3
  if (stdout.length < expected) throw new Error(tr('Đọc pixel ảnh thất bại'))
  return stdout.subarray(0, expected)
}

/** Ghi buffer RGB24 thô thành file ảnh (png/jpg) bằng ffmpeg. */
export async function writeRawRgb(
  data: Buffer,
  width: number,
  height: number,
  outPath: string,
  opts: { runId?: string; quality?: number } = {}
): Promise<void> {
  const args = [
    '-y', '-v', 'error',
    '-f', 'rawvideo',
    '-pix_fmt', 'rgb24',
    '-s', `${width}x${height}`,
    '-i', '-',
  ]
  if (/\.jpe?g$/i.test(outPath)) {
    args.push('-q:v', String(opts.quality ?? 3))
  }
  args.push('-frames:v', '1', outPath)
  await runFfmpeg(args, { runId: opts.runId, input: data })
}

/** Áp một filtergraph đơn giản (1 input → 1 output) lên ảnh. */
export async function applyFilter(
  input: string,
  output: string,
  filter: string,
  opts: { runId?: string; extraArgs?: string[] } = {}
): Promise<void> {
  await runFfmpeg(
    [
      '-y', '-v', 'error',
      '-i', input,
      '-vf', filter,
      '-frames:v', '1',
      ...(opts.extraArgs ?? []),
      output,
    ],
    { runId: opts.runId }
  )
}

/** Đổi định dạng / resize ảnh (dùng cho Chấp nhận + nén). */
export async function convertImage(
  input: string,
  output: string,
  opts: {
    runId?: string
    quality?: number
    maxLongEdge?: number
    width?: number
    height?: number
  } = {}
): Promise<void> {
  const filters: string[] = []
  if (opts.width && opts.height) {
    filters.push(`scale=${opts.width}:${opts.height}:flags=lanczos`)
  } else if (opts.maxLongEdge) {
    filters.push(
      `scale='if(gt(iw,ih),min(${opts.maxLongEdge},iw),-2)':'if(gt(iw,ih),-2,min(${opts.maxLongEdge},ih))':flags=lanczos`
    )
  }
  const args = ['-y', '-v', 'error', '-i', input]
  if (filters.length > 0) args.push('-vf', filters.join(','))
  args.push('-frames:v', '1')
  const ext = path.extname(output).toLowerCase()
  if (ext === '.jpg' || ext === '.jpeg') {
    const q = opts.quality ?? 90
    args.push('-q:v', String(Math.max(2, Math.min(31, Math.round(31 - (q / 100) * 29)))))
  } else if (ext === '.webp') {
    args.push('-quality', String(opts.quality ?? 90))
  } else if (ext === '.png') {
    args.push('-compression_level', '6')
  }
  args.push(output)
  await runFfmpeg(args, { runId: opts.runId })
}

/**
 * Ghép ảnh đã sửa lên ảnh gốc theo mask (trắng = lấy ảnh sửa, đen = giữ
 * gốc): mask được làm mềm viền (gblur) + nhân cường độ, rồi alphamerge +
 * overlay. Ngoài mask pixel gốc giữ nguyên 100% (PNG không nén mất dữ liệu).
 */
export async function compositeWithMask(opts: {
  original: string
  edited: string
  maskPath: string
  output: string
  featherPx?: number
  strength?: number
  runId?: string
}): Promise<void> {
  const { width, height } = await probeImageSize(opts.original)
  const feather = Math.max(0, opts.featherPx ?? 6)
  const strength = Math.max(0, Math.min(1, opts.strength ?? 1))
  const maskFilter =
    `scale=${width}:${height},format=gray` +
    (feather > 0 ? `,gblur=sigma=${feather}` : '') +
    (strength < 1 ? `,lut=y='val*${strength.toFixed(3)}'` : '')
  const fc =
    `[1:v]scale=${width}:${height}:flags=lanczos[ed];` +
    `[2:v]${maskFilter}[mk];` +
    `[ed][mk]alphamerge[edm];` +
    `[0:v][edm]overlay=0:0:format=auto[out]`
  await runFfmpeg(
    [
      '-y', '-v', 'error',
      '-i', opts.original,
      '-i', opts.edited,
      '-i', opts.maskPath,
      '-filter_complex', fc,
      '-map', '[out]',
      '-frames:v', '1',
      opts.output,
    ],
    { runId: opts.runId }
  )
}

/** Tạo mask PNG từ hộp chữ nhật chuẩn hóa 0–1 (trắng trong hộp). */
export async function maskFromBox(opts: {
  width: number
  height: number
  box: { x: number; y: number; w: number; h: number }
  output: string
  runId?: string
}): Promise<void> {
  const x = Math.round(opts.box.x * opts.width)
  const y = Math.round(opts.box.y * opts.height)
  const w = Math.max(1, Math.round(opts.box.w * opts.width))
  const h = Math.max(1, Math.round(opts.box.h * opts.height))
  await runFfmpeg(
    [
      '-y', '-v', 'error',
      '-f', 'lavfi',
      '-i', `color=c=black:s=${opts.width}x${opts.height}`,
      '-vf', `drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=white:t=fill`,
      '-frames:v', '1',
      opts.output,
    ],
    { runId: opts.runId }
  )
}

/** Pad canvas mở rộng khung: màu viền truyền vào (trung bình mép ảnh). */
export async function padCanvas(opts: {
  input: string
  output: string
  left: number
  right: number
  top: number
  bottom: number
  color: string
  runId?: string
}): Promise<{ width: number; height: number }> {
  const { width, height } = await probeImageSize(opts.input)
  const w = width + opts.left + opts.right
  const h = height + opts.top + opts.bottom
  await applyFilter(
    opts.input,
    opts.output,
    `pad=${w}:${h}:${opts.left}:${opts.top}:color=${opts.color}`,
    { runId: opts.runId }
  )
  return { width: w, height: h }
}

/** Dán ảnh gốc trở lại lên canvas đã mở rộng tại vị trí (x,y) — pixel gốc nguyên vẹn. */
export async function overlayAt(opts: {
  base: string
  top: string
  output: string
  x: number
  y: number
  runId?: string
}): Promise<void> {
  await runFfmpeg(
    [
      '-y', '-v', 'error',
      '-i', opts.base,
      '-i', opts.top,
      '-filter_complex', `[0:v][1:v]overlay=${opts.x}:${opts.y}[out]`,
      '-map', '[out]',
      '-frames:v', '1',
      opts.output,
    ],
    { runId: opts.runId }
  )
}

/** Ghép chủ thể (đã tách nền, có alpha) lên nền màu hoặc ảnh nền. */
export async function compositeOverBackground(opts: {
  subjectRgba: string
  output: string
  bgColor?: string
  bgImagePath?: string
  runId?: string
}): Promise<void> {
  const { width, height } = await probeImageSize(opts.subjectRgba)
  if (opts.bgImagePath) {
    await runFfmpeg(
      [
        '-y', '-v', 'error',
        '-i', opts.bgImagePath,
        '-i', opts.subjectRgba,
        '-filter_complex',
        `[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}[bg];[bg][1:v]overlay=0:0[out]`,
        '-map', '[out]',
        '-frames:v', '1',
        opts.output,
      ],
      { runId: opts.runId }
    )
  } else {
    await runFfmpeg(
      [
        '-y', '-v', 'error',
        '-f', 'lavfi',
        '-i', `color=c=${opts.bgColor ?? 'white'}:s=${width}x${height}`,
        '-i', opts.subjectRgba,
        '-filter_complex', '[0:v][1:v]overlay=0:0[out]',
        '-map', '[out]',
        '-frames:v', '1',
        opts.output,
      ],
      { runId: opts.runId }
    )
  }
}

/** Ảnh → data URL (thu nhỏ nếu maxDim) cho preview/mask/so sánh. */
export async function imageDataUrl(
  filePath: string,
  maxDim?: number
): Promise<string> {
  const ext = path.extname(filePath).toLowerCase()
  const mime =
    ext === '.png'
      ? 'image/png'
      : ext === '.webp'
        ? 'image/webp'
        : 'image/jpeg'
  if (!maxDim) {
    const data = fs.readFileSync(filePath)
    return `data:${mime};base64,${data.toString('base64')}`
  }
  const { width, height } = await probeImageSize(filePath)
  if (Math.max(width, height) <= maxDim) {
    const data = fs.readFileSync(filePath)
    return `data:${mime};base64,${data.toString('base64')}`
  }
  // PNG/WebP có thể chứa alpha (kết quả Xóa nền): thu nhỏ bằng PNG để
  // không mất kênh trong suốt — trước đây ép JPEG làm nền trong suốt
  // hiện lại như chưa xóa nền trên preview (Hung báo 02/12/2026).
  const keepAlpha = ext === '.png' || ext === '.webp'
  const { stdout } = await runFfmpeg([
    '-v', 'error',
    '-i', filePath,
    '-vf', `scale='if(gt(iw,ih),${maxDim},-2)':'if(gt(iw,ih),-2,${maxDim})':flags=area`,
    '-frames:v', '1',
    '-f', 'image2pipe',
    ...(keepAlpha
      ? ['-vcodec', 'png']
      : ['-vcodec', 'mjpeg', '-q:v', '4']),
    '-',
  ])
  return keepAlpha
    ? `data:image/png;base64,${stdout.toString('base64')}`
    : `data:image/jpeg;base64,${stdout.toString('base64')}`
}

/** Escape đường dẫn cho filter lut3d (Windows: dấu ':' và '\\'). */
export function escapeFilterPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'")
}
