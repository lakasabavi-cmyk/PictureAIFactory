// Tiny persisted settings (JSON in the app's userData folder).
import { app } from 'electron'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { AppSettings } from '../../src/types/ipc'
import { STYLE_PRESETS, type StylePreset } from '../../src/lib/styles'
import { TOPICS, type Topic } from '../../src/lib/topics'

const DEFAULTS: AppSettings = {
  comfyUrl: 'http://127.0.0.1:8188',
  workflowPath: '',
  outputDir: '',
  aspectRatio: '',
  defaultQuantity: 1,
  agent: 'off',
  freeAfterEachImage: false,
  defaultSize: 16,
  styles: STYLE_PRESETS,
  topics: TOPICS,
  geminiApiKey: '',
  geminiApiUrl: 'https://generativelanguage.googleapis.com/v1beta',
  apiTokensUsed: 0,
  apiTokensLimit: 0,
  language: 'vi',
  appearance: 'dark',
}

/**
 * Thư mục output mặc định của Comfy Desktop trên Windows:
 * %LOCALAPPDATA%\Comfy-Desktop\ComfyUI-Shared\output (máy Hung:
 * C:\Users\Admin\AppData\Local\Comfy-Desktop\ComfyUI-Shared\output).
 * Project app nằm ở C:\PictureAIFactory, còn ảnh ComfyUI lưu ở thư mục
 * này — hai chỗ khác nhau nên app không đoán outputDir từ thư mục project.
 * Trả '' nếu không tìm thấy (vd máy không cài Comfy Desktop) — khi đó app
 * vẫn chạy, chỉ bỏ qua mkdir thư mục style và nút "Mở thư mục".
 */
export function detectComfyOutputDir(): string {
  const candidates: string[] = []
  const localAppData = process.env.LOCALAPPDATA
  if (localAppData) {
    candidates.push(
      path.join(localAppData, 'Comfy-Desktop', 'ComfyUI-Shared', 'output')
    )
  }
  candidates.push(
    path.join(
      os.homedir(),
      'AppData',
      'Local',
      'Comfy-Desktop',
      'ComfyUI-Shared',
      'output'
    )
  )
  for (const c of candidates) {
    try {
      if (c && fs.existsSync(c)) return c
    } catch {
      // ignore
    }
  }
  return ''
}

function settingsPath(): string {
  return path.join(app.getPath('userData'), 'settings.json')
}

export function loadSettings(): AppSettings {
  try {
    const parsed = JSON.parse(
      fs.readFileSync(settingsPath(), 'utf8')
    ) as Partial<AppSettings>
    const merged: AppSettings = { ...DEFAULTS, ...parsed }
    // Thư mục output: nếu chưa đặt trong Cài đặt thì tự nhận thư mục output
    // của Comfy Desktop (máy Hung) để nút "Mở thư mục" + mkdir thư mục
    // style hoạt động mà không cần cấu hình tay. Đặt tay thì ưu tiên giá
    // trị đã đặt (không bị detect ghi đè).
    if (!merged.outputDir) {
      merged.outputDir = detectComfyOutputDir()
    }
    // Trường cũ lastPicture1Name (bỏ từ tính năng 9 — ảnh tham chiếu giờ
    // lưu theo job, không lưu "ảnh lần trước" trong settings nữa): dọn
    // khỏi file settings cũ để lần save sau không mang theo.
    delete (merged as Record<string, unknown>).lastPicture1Name
    // Danh sách style (tính năng 7): file settings cũ chưa có styles, hoặc
    // danh sách rỗng / hỏng thì seed lại 9 preset mặc định. Style cũ thiếu
    // trường description (thêm 18:59) thì giữ lại, description để trống.
    const validStyles = (
      Array.isArray(merged.styles) ? merged.styles : []
    )
      .filter(
        (s): s is StylePreset =>
          !!s &&
          typeof s.name === 'string' &&
          s.name.trim() !== '' &&
          typeof s.folder === 'string' &&
          typeof s.suffix === 'string'
      )
      .map((s) => ({
        name: s.name,
        folder: s.folder,
        suffix: s.suffix,
        description: typeof s.description === 'string' ? s.description : '',
      }))
    merged.styles = validStyles.length > 0 ? validStyles : [...STYLE_PRESETS]
    // Danh sách chủ đề (tính năng 8): cùng cách làm với style.
    const validTopics = (Array.isArray(merged.topics) ? merged.topics : [])
      .filter(
        (t): t is Topic =>
          !!t &&
          typeof t.name === 'string' &&
          t.name.trim() !== '' &&
          typeof t.description === 'string'
      )
      .map((t) => ({ name: t.name, description: t.description }))
    merged.topics = validTopics.length > 0 ? validTopics : [...TOPICS]
    return merged
  } catch {
    const fallback: AppSettings = {
      ...DEFAULTS,
      styles: [...STYLE_PRESETS],
      topics: [...TOPICS],
    }
    if (!fallback.outputDir) fallback.outputDir = detectComfyOutputDir()
    return fallback
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    fs.mkdirSync(path.dirname(settingsPath()), { recursive: true })
    fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2))
  } catch {
    // Settings are best-effort; a failed write must never break the app.
  }
}

export function updateSettings(
  partial: Partial<AppSettings>
): AppSettings {
  const merged: AppSettings = { ...loadSettings(), ...partial }
  saveSettings(merged)
  return merged
}

/** Default workflow shipped with the app (workflows/minimax_h3_image_8gb_vram_original.json — file thật Hung gửi 30/11/2026; h3-image-v8.json giữ lại làm bản cũ). */
export function defaultWorkflowPath(): string {
  // In dev, app.getAppPath() is the project root; in the packaged build the
  // workflows folder is bundled under resources (see package.json files).
  const fromAppPath = path.join(
    app.getAppPath(),
    'workflows',
    'minimax_h3_image_8gb_vram_original.json'
  )
  if (fs.existsSync(fromAppPath)) return fromAppPath
  const fromResources = path.join(
    process.resourcesPath ?? '',
    'workflows',
    'minimax_h3_image_8gb_vram_original.json'
  )
  if (fromResources && fs.existsSync(fromResources)) return fromResources
  return fromAppPath
}
