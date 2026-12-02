// Tiny persisted settings (JSON in the app's userData folder).
import { app } from 'electron'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { AgentConfig, AppSettings } from '../../src/types/ipc'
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
  agents: [],
  apiTokensUsed: 0,
  apiTokensLimit: 0,
  language: 'vi',
  appearance: 'dark',
  realismEnabled: true,
  realismStrength: 0.6,
  realismLora: '',
  autoCloseupRef: true,
  closeupPoolDir: '',
  // Tab Sửa ảnh (v2): đường dẫn ESRGAN ('' = tự tìm), ưu tiên model nhẹ,
  // ngưỡng hỏi API, thông số công cụ sửa.
  esrganPath: '',
  lightModel: true,
  apiConfirmThreshold: 0,
  editLastParams: {},
  editSavedPresets: [],
}

/** URL API mặc định cho agent Gemini (khi thêm agent mới). */
export const DEFAULT_GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta'

/** Model text mặc định để soạn prompt (v0.1.33): Gemini 3.8 Flash —
 *  model chính của connector Gemini (chat). Đổi trong form agent
 *  (Cài đặt → API). */
export const DEFAULT_AGENT_MODEL = 'gemini-3.8-flash'

/** Model dự phòng khi model chính trả 404 (không có cho key này — vd
 *  gemini-2.5-flash) hoặc 503 (quá tải — vd gemini-3.8-flash lúc cao
 *  điểm): gọi lại 1 lần bằng model này. Đã kiểm chứng 01/12/2026:
 *  2.5-flash 404, 3.8-flash 503, 3.5-flash-lite chạy được. */
export const FALLBACK_AGENT_MODEL = 'gemini-3.5-flash-lite'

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
    // Tỉ lệ cũ sai tên (v0.1.36): settings lưu '4:3 (Landscape Standard)'
    // trong khi workflow chỉ có '4:3 (Standard)' — đổi tên cho đúng để
    // form mở lên không mang tỉ lệ sai đi submit (Hung gặp 02:24 01/12).
    if (merged.aspectRatio === '4:3 (Landscape Standard)') {
      merged.aspectRatio = '4:3 (Standard)'
    }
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
    // Sửa cụm da gây lỗi (v0.1.33): style Realistic cũ trong file settings
    // còn cụm "natural skin texture with visible pores" — H3 vẽ thành da
    // vảy rắn (Hung sửa 30/11/2026). Đổi thành cụm da mịn đã chốt để
    // prompt agent viết + hậu tố gắn lúc submit không mang cụm lỗi nữa.
    // Chỉ sửa đúng cụm này, giữ nguyên mọi style khác người dùng đã sửa.
    for (const s of merged.styles) {
      if (s.name !== 'Realistic') continue
      if (s.suffix.includes('natural skin texture with visible pores')) {
        s.suffix = s.suffix.replace(
          'natural skin texture with visible pores',
          'smooth clear skin with soft even complexion'
        )
      }
      if (s.description.includes('da thật có lỗ chân lông')) {
        s.description = s.description.replace(
          'da thật có lỗ chân lông và khuyết điểm nhỏ',
          'da mịn, đều màu, tự nhiên như thật'
        )
      }
    }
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
    // Danh sách agent (v0.1.30): file settings cũ (v0.1.28) chỉ có
    // geminiApiKey/geminiApiUrl đơn — chuyển thành 1 agent tên Gemini
    // (chỉ khi đã nhập key; URL mặc định vẫn là Gemini nên không mất gì).
    const raw = parsed as Partial<AppSettings> & {
      geminiApiKey?: string
      geminiApiUrl?: string
    }
    const validAgents = (
      Array.isArray(merged.agents) ? merged.agents : []
    )
      .filter(
        (a): a is AgentConfig =>
          !!a &&
          typeof a.id === 'string' &&
          a.id.trim() !== '' &&
          typeof a.name === 'string' &&
          a.name.trim() !== ''
      )
      .map((a) => ({
        id: a.id,
        name: a.name.trim(),
        apiUrl: typeof a.apiUrl === 'string' ? a.apiUrl : '',
        apiKey: typeof a.apiKey === 'string' ? a.apiKey : '',
        // Model (v0.1.33): agent cũ chưa có model thì dùng mặc định.
        model:
          typeof a.model === 'string' && a.model.trim() !== ''
            ? a.model.trim()
            : DEFAULT_AGENT_MODEL,
      }))
    if (
      validAgents.length === 0 &&
      typeof raw.geminiApiKey === 'string' &&
      raw.geminiApiKey.trim() !== ''
    ) {
      validAgents.push({
        id: 'gemini',
        name: 'Gemini',
        apiUrl:
          typeof raw.geminiApiUrl === 'string' && raw.geminiApiUrl.trim() !== ''
            ? raw.geminiApiUrl.trim()
            : DEFAULT_GEMINI_API_URL,
        apiKey: raw.geminiApiKey.trim(),
        model: DEFAULT_AGENT_MODEL,
      })
    }
    merged.agents = validAgents
    // Tab Sửa ảnh (v2): chuẩn hóa các trường mới (file settings cũ chưa có
    // thì DEFAULTS đã lấp; file hỏng kiểu thì về mặc định an toàn).
    if (typeof merged.esrganPath !== 'string') merged.esrganPath = ''
    if (typeof merged.lightModel !== 'boolean') merged.lightModel = true
    if (
      typeof merged.apiConfirmThreshold !== 'number' ||
      !Number.isFinite(merged.apiConfirmThreshold)
    ) {
      merged.apiConfirmThreshold = 0
    }
    if (
      !merged.editLastParams ||
      typeof merged.editLastParams !== 'object' ||
      Array.isArray(merged.editLastParams)
    ) {
      merged.editLastParams = {}
    }
    merged.editSavedPresets = (
      Array.isArray(merged.editSavedPresets) ? merged.editSavedPresets : []
    ).filter(
      (p) =>
        !!p &&
        typeof p.id === 'string' &&
        typeof p.toolId === 'string' &&
        typeof p.name === 'string' &&
        !!p.params &&
        typeof p.params === 'object'
    )
    // Dọn trường cũ geminiApiKey/geminiApiUrl khỏi file settings cũ.
    delete (merged as Record<string, unknown>).geminiApiKey
    delete (merged as Record<string, unknown>).geminiApiUrl
    // Agent đang chọn: nếu id không còn trong danh sách, hoặc agent đó
    // chưa nhập key, thì về 'off'.
    const selectedAgent = merged.agents.find((a) => a.id === merged.agent)
    if (merged.agent !== 'off' && (!selectedAgent || !selectedAgent.apiKey.trim())) {
      merged.agent = 'off'
    }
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

/** Thư mục kho ảnh close-up: thư mục đã chọn trong Cài đặt; chưa chọn
 *  thì outputDir/closeup-pool (cạnh thư mục ảnh h3_image cho dễ tìm),
 *  chưa có outputDir thì thư mục dữ liệu app/closeup-pool. */
export function closeupPoolPath(settings: AppSettings): string {
  if (settings.closeupPoolDir) return settings.closeupPoolDir
  if (settings.outputDir) return path.join(settings.outputDir, 'closeup-pool')
  return path.join(app.getPath('userData'), 'closeup-pool')
}

const CLOSEUP_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp'])

/** Ảnh trong kho close-up (tên file, xếp theo tên). Thư mục chưa có thì
 *  tạo luôn để người dùng thả ảnh vào; lỗi đọc thì trả mảng rỗng. */
export function listCloseupPool(settings: AppSettings): string[] {
  const dir = closeupPoolPath(settings)
  try {
    fs.mkdirSync(dir, { recursive: true })
    return fs
      .readdirSync(dir)
      .filter((f) => CLOSEUP_EXTS.has(path.extname(f).toLowerCase()))
      .sort()
  } catch {
    return []
  }
}
