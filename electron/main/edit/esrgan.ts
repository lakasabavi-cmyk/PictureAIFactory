// Nâng nét bằng Real-ESRGAN ncnn-vulkan (exe có sẵn trên máy Hung).
// Không import electron — đường dẫn cấu hình truyền vào.
import { spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { convertImage, probeImageSize, trackExternalChild } from './ffmpeg'
import { tr, tf } from '../i18n'

const EXE_NAME =
  process.platform === 'win32'
    ? 'realesrgan-ncnn-vulkan.exe'
    : 'realesrgan-ncnn-vulkan'

/** Tìm exe ESRGAN: cấu hình → C:\tools\realesrgan → cạnh app → PATH. */
export function findEsrganExe(
  configured: string,
  appPath?: string
): string | null {
  const candidates: string[] = []
  if (configured) candidates.push(configured)
  if (process.platform === 'win32') {
    candidates.push('C:\\tools\\realesrgan\\realesrgan-ncnn-vulkan.exe')
  }
  if (appPath) {
    candidates.push(path.join(appPath, 'tools', 'realesrgan', EXE_NAME))
    candidates.push(path.join(appPath, 'tools', EXE_NAME))
  }
  for (const c of candidates) {
    try {
      if (c && fs.existsSync(c)) return c
    } catch {
      // bỏ qua
    }
  }
  return null
}

export function esrganMissingError(): Error {
  return new Error(
    tr('Chưa tìm thấy Real-ESRGAN (realesrgan-ncnn-vulkan.exe) — đặt đường dẫn trong Cài đặt → Sửa ảnh, hoặc cài vào C:\\tools\\realesrgan')
  )
}

/**
 * Model ESRGAN theo lựa chọn của công cụ Upscale (Hung chốt 02/12):
 * Anime 2x/3x/4x (realesr-animevideov3, mỗi file chạy đúng hệ số của
 * nó) hoặc x4plus (ảnh thật). 'lanczos' không qua ESRGAN → null.
 */
export function esrganModelSpec(
  model: string
): { modelName: string; runScale: number } | null {
  switch (model) {
    case 'anime-2x':
      return { modelName: 'realesr-animevideov3-x2', runScale: 2 }
    case 'anime-3x':
      return { modelName: 'realesr-animevideov3-x3', runScale: 3 }
    case 'anime-4x':
      return { modelName: 'realesr-animevideov3-x4', runScale: 4 }
    case 'x4plus':
      return { modelName: 'realesrgan-x4plus', runScale: 4 }
    default:
      return null
  }
}

/**
 * Nâng nét 1 ảnh. model 'light' = realesr-animevideov3 (nhanh),
 * 'standard' = realesrgan-x4plus (đẹp hơn; scale<4 chạy x4 rồi thu nhỏ).
 * modelName (tùy chọn): tên model ESRGAN cụ thể — chạy đúng hệ số gốc
 * của model đó, bỏ qua suy hệ số từ targetLongEdge.
 * targetLongEdge: nâng tới cạnh dài đích (chọn hệ số đủ lớn rồi resize).
 */
export async function upscaleImage(opts: {
  input: string
  output: string
  scale: number
  model: 'light' | 'standard'
  modelName?: string
  targetLongEdge?: number
  esrganPath: string
  appPath?: string
  runId?: string
  tmpDir: string
}): Promise<{ scaleUsed: number }> {
  const exe = findEsrganExe(opts.esrganPath, opts.appPath)
  if (!exe) throw esrganMissingError()
  const { width, height } = await probeImageSize(opts.input)
  const longEdge = Math.max(width, height)
  let scale = Math.max(2, Math.min(4, Math.round(opts.scale || 2)))
  if (opts.targetLongEdge && opts.targetLongEdge > longEdge) {
    scale = Math.max(2, Math.min(4, Math.ceil(opts.targetLongEdge / longEdge)))
  }
  const modelName =
    opts.modelName ??
    (opts.model === 'standard'
      ? 'realesrgan-x4plus'
      : `realesr-animevideov3-x${scale}`)
  const runScale = opts.modelName
    ? modelName.includes('x4plus')
      ? 4
      : Math.max(2, Math.min(4, Number(/-x(\d)$/.exec(modelName)?.[1] ?? scale)))
    : opts.model === 'standard'
      ? 4
      : scale
  if (opts.modelName) scale = runScale
  const tmpOut = path.join(
    opts.tmpDir,
    `esrgan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}.png`
  )
  await runEsrgan(exe, opts.input, tmpOut, modelName, runScale, opts.runId)
  // Chuẩn hóa kích thước cuối: đúng hệ số yêu cầu / cạnh dài đích.
  const wantLong = opts.targetLongEdge
    ? opts.targetLongEdge
    : longEdge * scale
  const got = await probeImageSize(tmpOut)
  if (Math.max(got.width, got.height) !== wantLong) {
    await convertImage(tmpOut, opts.output, {
      runId: opts.runId,
      maxLongEdge: wantLong,
    })
  } else {
    fs.copyFileSync(tmpOut, opts.output)
  }
  return { scaleUsed: scale }
}

function runEsrgan(
  exe: string,
  input: string,
  output: string,
  model: string,
  scale: number,
  runId?: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child: ChildProcess = spawn(
      exe,
      ['-i', input, '-o', output, '-n', model, '-s', String(scale), '-f', 'png'],
      { windowsHide: true, cwd: path.dirname(exe) }
    )
    let stderr = ''
    child.stderr?.on('data', (d: Buffer) => {
      stderr += d.toString('utf8')
      if (stderr.length > 100_000) stderr = stderr.slice(-50_000)
    })
    child.on('error', (e) => {
      reject(new Error(tf('Không chạy được Real-ESRGAN: {0}', e.message)))
    })
    child.on('close', (code) => {
      if (code === 0 && fs.existsSync(output)) {
        resolve()
      } else {
        const tail = stderr.trim().split('\n').slice(-4).join('\n')
        reject(
          new Error(
            tf('Real-ESRGAN lỗi (mã {0}) — kiểm tra model {1} trong thư mục models cạnh exe. {2}', code, model, tail.slice(0, 400))
          )
        )
      }
    })
    // Đăng ký vào registry hủy chung: edit:cancelRun kill cả ESRGAN.
    trackExternalChild(runId, child)
  })
}
