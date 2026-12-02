import {
  app,
  BrowserWindow,
  Menu,
  ipcMain,
  dialog,
  shell,
  powerSaveBlocker,
} from 'electron'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { isDev } from './utils'
import { getGpuStats } from './gpustats'
import {
  agentStyleBrief,
  styleFolder,
  slugifyFolder,
} from '../../src/lib/styles'
import { DEFAULT_TOPIC, TOPIC_EN } from '../../src/lib/topics'
import { isHumanFullBody } from '../../src/lib/fullbody'
import {
  loadSettings,
  updateSettings,
  defaultWorkflowPath,
  closeupPoolPath,
  listCloseupPool,
  DEFAULT_AGENT_MODEL,
  FALLBACK_AGENT_MODEL,
} from './settings'
import { setMainLang } from './i18n'
import {
  initLogger,
  log,
  getLogPath,
  readLogTail,
  clearLog,
} from './logger'
import { translatePromptToEn } from './translate'
import {
  getStatus,
  getQueue,
  getHistory,
  getHistoryOne,
  getObjectInfo,
  viewUrl,
  interrupt,
  freeMemory,
  clearQueue,
  uploadImage,
  makeBlankPng,
  graphToApi,
  detectOverrides,
  loraOptionsFromObjectInfo,
  submitPrompt,
  type GraphWorkflow,
} from './comfy'
import { registerEditIpc, kickEditQueue } from './edit/ipc'
import { getSidecar } from './edit/store'
import { killRunChildren } from './edit/ffmpeg'
import { tr, tf } from './i18n'
import type {
  AgentComposeRequest,
  AgentComposeResult,
  AgentConfig,
  AgentTestResult,
  AppInfo,
  AppSettings,
  ComfyStatusInfo,
  DetectedNodesInfo,
  JobRecord,
  JobStatus,
  OutputFileInfo,
  SubmitRequest,
  SubmitResult,
} from '../../src/types/ipc'

// v0.5.1 lesson from RoboCleaner: this is a small utility app with tiny
// canvases; software rendering is plenty, and it removes the Chromium GPU
// process entirely — on the user's PC that process crashed 3 times in a
// row. Must be called before the app is ready.
app.disableHardwareAcceleration()

let mainWindow: BrowserWindow | null = null

/** Icon cửa sổ (title bar + icon app trên taskbar khi chạy dev): icon LA chuẩn.
 * Theo cùng pattern defaultWorkflowPath — app.getAppPath() là project root khi
 * dev, thư mục app trong resources khi đóng gói; fallback sang resourcesPath.
 * Windows dùng icon.ico (có đủ size 16/32/48/256), hệ khác dùng icon.png. */
function windowIconPath(): string | undefined {
  const file = process.platform === 'win32' ? 'icon.ico' : 'icon.png'
  const fromAppPath = path.join(app.getAppPath(), 'assets', file)
  if (fs.existsSync(fromAppPath)) return fromAppPath
  const fromResources = path.join(process.resourcesPath ?? '', 'assets', file)
  if (fromResources && fs.existsSync(fromResources)) return fromResources
  return undefined
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1020,
    minHeight: 640,
    icon: windowIconPath(),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
  })

  mainWindow.webContents.on('preload-error', (_event, preloadPath, error) => {
    console.error(`[preload] failed to load ${preloadPath}:`, error)
  })

  const startUrl = isDev
    ? 'http://localhost:5173'
    : `file://${path.join(__dirname, '../app/index.html')}`

  mainWindow.loadURL(startUrl)
  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

// Chỉ 1 bản app chạy cùng lúc: 2 bản cùng userData sẽ giành nhau
// hàng đợi sửa ảnh (job bị xử lý 2 lần, file tạm của bản này bị bản
// kia dọn mất — lỗi ghép mask "No such file" khi test 02/12).
const gotSingleInstanceLock = app.requestSingleInstanceLock()
if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  // Nhật ký bền vững (v0.1.2): ghi từ lúc khởi động, xem lại ở Cài đặt.
  initLogger(app.getPath('userData'))
  const bootSettings = loadSettings()
  setMainLang(bootSettings.language)
  log('info', tr('App khởi động'), {
    version: app.getVersion(),
    comfyUrl: bootSettings.comfyUrl,
    workflow: path.basename(workflowFile(bootSettings)),
  })
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  app.quit()
})

// ---------------------------------------------------------------------------
// Job store (userData/jobs.json): the app's own record of submitted jobs,
// so the task list + gallery survive restarts and ComfyUI history trimming.
// ---------------------------------------------------------------------------

function jobsPath(): string {
  return path.join(app.getPath('userData'), 'jobs.json')
}

function loadJobs(): JobRecord[] {
  try {
    const parsed = JSON.parse(fs.readFileSync(jobsPath(), 'utf8')) as JobRecord[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveJobs(jobs: JobRecord[]): void {
  try {
    fs.mkdirSync(path.dirname(jobsPath()), { recursive: true })
    fs.writeFileSync(jobsPath(), JSON.stringify(jobs.slice(0, 200), null, 2))
  } catch {
    // best-effort
  }
}

function workflowFile(settings: AppSettings): string {
  return settings.workflowPath || defaultWorkflowPath()
}

function readWorkflow(settings: AppSettings): GraphWorkflow {
  const p = workflowFile(settings)
  const raw = fs.readFileSync(p, 'utf8')
  return JSON.parse(raw) as GraphWorkflow
}

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------

ipcMain.handle('app:info', (): AppInfo => {
  let version = '0.1.0'
  try {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(app.getAppPath(), 'package.json'), 'utf8')
    ) as { version?: string }
    if (pkg.version) version = pkg.version
  } catch {
    // keep fallback
  }
  return { version, defaultWorkflowPath: defaultWorkflowPath() }
})

/** Mở link https:// bằng trình duyệt ngoài (vd nút Nâng cấp trong Cài đặt → API). */
ipcMain.handle(
  'app:openExternal',
  async (_event, url: string): Promise<{ ok: boolean; error?: string }> => {
    if (typeof url === 'string' && url.startsWith('https://')) {
      await shell.openExternal(url)
      return { ok: true }
    }
    return { ok: false, error: tr('Chỉ mở được link https://') }
  }
)

/** Kiểm tra API key/URL (nút "Kiểm tra API" trong Cài đặt → API):
 *  Gemini: GET {apiUrl}/models?key=... — key đúng thì 200 + danh sách
 *  model; key sai thì 400/401/403 kèm thông báo lỗi của Google. */
ipcMain.handle(
  'agent:testApi',
  async (
    _e,
    req: { apiUrl: string; apiKey: string }
  ): Promise<AgentTestResult> => {
    const base = (req.apiUrl || '').trim().replace(/\/+$/, '')
    const key = (req.apiKey || '').trim()
    if (!base) return { ok: false, error: tr('Chưa nhập URL API') }
    if (!key) return { ok: false, error: tr('Chưa nhập API Key') }
    try {
      const res = await fetch(`${base}/models?key=${encodeURIComponent(key)}`, {
        method: 'GET',
      })
      if (!res.ok) {
        let msg = `HTTP ${res.status}`
        try {
          const body = (await res.json()) as {
            error?: { message?: string }
          }
          if (body?.error?.message) msg = body.error.message
        } catch {
          // giữ nguyên HTTP status
        }
        return { ok: false, error: msg }
      }
      const data = (await res.json()) as { models?: unknown[] }
      return {
        ok: true,
        models: Array.isArray(data.models) ? data.models.length : 0,
      }
    } catch (e) {
      return {
        ok: false,
        error: e instanceof Error ? e.message : String(e),
      }
    }
  }
)

/** Agent soạn prompt thật (nút ✨, v0.1.33): gọi Gemini generateContent
 *  (POST {apiUrl}/models/{model}:generateContent?key=...) để viết prompt
 *  theo dạng chuẩn Hung chốt ("a <chủ đề> image in <phong cách> style,
 *  <nội dung>"), thay cho mẫu cố định. Key chỉ nằm trong file settings
 *  local của máy (không đẩy lên git), gọi thẳng từ main process. */
ipcMain.handle(
  'agent:composePrompt',
  async (
    _e,
    req: AgentComposeRequest
  ): Promise<AgentComposeResult> => {
    const settings = loadSettings()
    const agent = settings.agents.find((a) => a.id === req.agentId)
    if (!agent) return { ok: false, error: tr('Chưa chọn agent') }
    const count = Math.max(1, Math.min(10, req.count || 1))
    const topicEn = TOPIC_EN[req.topic] ?? req.topic
    const idea = (req.idea || '').trim()
    // Hướng dẫn gửi cho Gemini: brief style/chủ đề/ý tưởng (có dạng chuẩn
    // + ví dụ) + lệnh viết prompt tiếng Anh. Hậu tố chi tiết ("highly
    // detailed, natural lighting, sharp focus") dặn Gemini viết luôn vào
    // cuối mỗi prompt — app không gắn thêm để khỏi trùng.
    const brief = agentStyleBrief(
      req.style,
      idea,
      settings.styles,
      req.topic,
      settings.topics
    )
    const task =
      count === 1
        ? `Write exactly 1 image generation prompt in English from the idea above. Translate the idea to English if it is in Vietnamese. The prompt must follow the exact form: "a ${topicEn} image in ${req.style} style, <content>" — where <content> is the idea rewritten in the language of this style and topic. End the prompt with "highly detailed, natural lighting, sharp focus". Output ONLY the prompt, no explanation, no quotes, no numbering.`
        : idea
          ? `Write exactly ${count} different image generation prompts in English based on the idea above. Translate the idea to English if it is in Vietnamese. Each prompt must follow the exact form: "a ${topicEn} image in ${req.style} style, <content>" — keep the same subject from the idea in every prompt, vary the setting, time of day, and composition across the ${count} prompts, keep the same topic and style. End each prompt with "highly detailed, natural lighting, sharp focus". Output ONLY the numbered list (1. ... ${count}. ...), one prompt per line, no explanation, no quotes.`
          : `Write exactly ${count} different image generation prompts in English about the topic "${topicEn}" above. Each prompt must follow the exact form: "a ${topicEn} image in ${req.style} style, <content>" — vary the setting, time of day, and composition across the ${count} prompts, keep the same topic and style. End each prompt with "highly detailed, natural lighting, sharp focus". Output ONLY the numbered list (1. ... ${count}. ...), one prompt per line, no explanation, no quotes.`
    const geminiPrompt = `${brief}\n\n${task}`
    const result = await geminiGenerate(agent, geminiPrompt)
    if (!result.ok) return { ok: false, error: result.error }
    return { ok: true, text: result.text }
  }
)

type GeminiResult = {
  ok: boolean
  text?: string
  error?: string
  status?: number
  timedOut?: boolean
}

/** Gọi Gemini generateContent 1 lần (model chính, lỗi 404/503/timeout thì
 *  thử lại bằng model dự phòng — mẫu của connector Gemini chat). Timeout
 *  mỗi lần gọi 120s (v0.1.35: 60s quá ngắn — Hung nhập mẫu tiếng Việt bị
 *  timeout 02:14 01/12/2026). Dùng chung cho nút ✨ và chế độ Toàn thân. */
async function geminiGenerate(
  agent: AgentConfig,
  promptText: string
): Promise<GeminiResult> {
  const base = (agent.apiUrl || '').trim().replace(/\/+$/, '')
  const key = (agent.apiKey || '').trim()
  if (!base) return { ok: false, error: tr('Agent chưa nhập URL API') }
  if (!key) return { ok: false, error: tr('Agent chưa nhập API Key') }
  const model = (agent.model || '').trim() || DEFAULT_AGENT_MODEL
  const callModel = async (m: string): Promise<GeminiResult> => {
    try {
      const res = await fetch(
        `${base}/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptText }] }],
            generationConfig: { temperature: 0.9, maxOutputTokens: 2048 },
          }),
          signal: AbortSignal.timeout(120000),
        }
      )
      if (!res.ok) {
        let msg = `HTTP ${res.status}`
        try {
          const body = (await res.json()) as {
            error?: { message?: string }
          }
          if (body?.error?.message) msg = body.error.message
        } catch {
          // giữ nguyên HTTP status
        }
        return { ok: false, error: msg, status: res.status }
      }
      const data = (await res.json()) as {
        candidates?: {
          content?: { parts?: { text?: string }[] }
        }[]
      }
      const text =
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? '')
          .join('')
          .trim() ?? ''
      if (!text) return { ok: false, error: tr('Gemini trả về prompt trống') }
      return { ok: true, text }
    } catch (e) {
      // AbortSignal.timeout ném TimeoutError ("The operation timed out").
      const timedOut =
        (e instanceof Error && e.name === 'TimeoutError') ||
        (e instanceof Error && /timed out|aborted/i.test(e.message))
      return {
        ok: false,
        error: timedOut
          ? tr('Gemini phản hồi quá chậm (timeout)')
          : e instanceof Error
            ? e.message
            : String(e),
        timedOut,
      }
    }
  }
  let result = await callModel(model)
  if (
    !result.ok &&
    (result.status === 404 ||
      result.status === 503 ||
      result.timedOut === true) &&
    model !== FALLBACK_AGENT_MODEL
  ) {
    log(
      'warn',
      tf('[agent] model {0} lỗi {1}, thử lại bằng {2}', model, result.status ?? 'timeout', FALLBACK_AGENT_MODEL)
    )
    result = await callModel(FALLBACK_AGENT_MODEL)
  }
  return result
}

// --- Nhật ký bền vững (v0.1.2): file log xem lại từ Cài đặt ---
ipcMain.handle('app:getLogPath', (): string => getLogPath())

ipcMain.handle('app:readLog', (_e, maxLines?: number): string =>
  readLogTail(typeof maxLines === 'number' ? maxLines : 200)
)

ipcMain.handle(
  'app:openLog',
  async (): Promise<{ ok: boolean; error?: string }> => {
    const p = getLogPath()
    if (!p) return { ok: false, error: tr('Chưa có file log') }
    const err = await shell.openPath(p)
    return err ? { ok: false, error: err } : { ok: true }
  }
)

ipcMain.handle('app:clearLog', (): void => {
  clearLog()
})

ipcMain.handle('settings:get', (): AppSettings => loadSettings())

ipcMain.handle(
  'settings:update',
  (_e, partial: Partial<AppSettings>): AppSettings => {
    const next = updateSettings(partial)
    setMainLang(next.language)
    return next
  }
)

ipcMain.handle('comfy:status', async (): Promise<ComfyStatusInfo> => {
  const settings = loadSettings()
  const s = await getStatus(settings.comfyUrl)
  // Local machine stats (this PC runs ComfyUI too): CPU % sampled between
  // calls, RAM used/total from the OS. VRAM/tải/nhiệt GPU đọc thẳng
  // nvidia-smi (gpustats.ts, cách VideoAI Studio) — số VRAM suy từ
  // /system_stats của ComfyUI đứng im khi card chạy nặng.
  const cpu = sampleCpuPercent()
  const gpu = await getGpuStats()
  return {
    ...s,
    cpuPercent: cpu,
    ramTotal: os.totalmem(),
    ramUsed: os.totalmem() - os.freemem(),
    gpuTempC: gpu?.tempC ?? null,
    gpuVramUsed: gpu?.vramUsedBytes,
    gpuVramTotal: gpu?.vramTotalBytes,
    gpuUtilPercent: gpu?.utilPercent,
  }
})

// --- CPU usage sampler (node:os has no instant %; diff two samples) ---
let lastCpu: { idle: number; total: number; at: number } | null = null

function sampleCpuPercent(): number {
  const cpus = os.cpus()
  let idle = 0
  let total = 0
  for (const c of cpus) {
    idle += c.times.idle
    total +=
      c.times.user + c.times.nice + c.times.sys + c.times.idle + c.times.irq
  }
  const now = Date.now()
  if (!lastCpu || now - lastCpu.at < 200) {
    // First call (or too soon): no delta yet — store and report 0.
    if (!lastCpu) lastCpu = { idle, total, at: now }
    return 0
  }
  const idleDelta = idle - lastCpu.idle
  const totalDelta = total - lastCpu.total
  lastCpu = { idle, total, at: now }
  if (totalDelta <= 0) return 0
  return Math.max(
    0,
    Math.min(100, Math.round((1 - idleDelta / totalDelta) * 100))
  )
}

ipcMain.handle(
  'comfy:detectNodes',
  async (): Promise<DetectedNodesInfo> => {
    const settings = loadSettings()
    const graph = readWorkflow(settings)
    const objectInfo = await getObjectInfo(settings.comfyUrl)
    const conversion = graphToApi(graph, objectInfo)
    const detected = detectOverrides(graph, conversion, objectInfo)
    return {
      promptNodeId: detected.prompt?.nodeId,
      seedNodeId: detected.seed?.nodeId,
      picture1NodeId: detected.picture1?.nodeId,
      pictureSlots: detected.pictures?.map((p) => ({
        slot: p.slot,
        nodeId: p.nodeId,
      })),
      aspectNodeId: detected.aspect?.nodeId,
      aspectOptions: detected.aspect?.options,
      aspectCurrent: detected.aspect?.current,
      sizeNodeId: detected.size?.nodeId,
      sizeFullMp: detected.size?.fullMp,
      sizeDraftMp: detected.size?.draftMp,
      saveImageNodeId: detected.saveImage?.nodeId,
      loraNodeId: detected.lora?.nodeId,
      nodeCount: graph.nodes?.length ?? 0,
      workflowTitle: path.basename(workflowFile(settings)),
    }
  }
)

// Danh sách file LoRA ComfyUI đang có (cho dropdown Realism trong
// Cài đặt). ComfyUI chưa chạy thì trả mảng rỗng, UI hiện "chưa có".
ipcMain.handle('comfy:listLoras', async (): Promise<string[]> => {
  try {
    const objectInfo = await getObjectInfo(loadSettings().comfyUrl)
    return loraOptionsFromObjectInfo(objectInfo)
  } catch {
    return []
  }
})

// Kho ảnh close-up (cho mục Kho ảnh close-up trong Cài đặt): thư mục
// đang dùng + danh sách ảnh trong kho.
ipcMain.handle(
  'comfy:closeupPoolInfo',
  (): { dir: string; files: string[] } => {
    const settings = loadSettings()
    return { dir: closeupPoolPath(settings), files: listCloseupPool(settings) }
  }
)

ipcMain.handle('jobs:get', (): JobRecord[] => loadJobs())

ipcMain.handle(
  'jobs:remove',
  (_e, id: string): JobRecord[] => {
    const jobs = loadJobs().filter((j) => j.id !== id)
    saveJobs(jobs)
    return jobs
  }
)

ipcMain.handle(
  'jobs:clearFinished',
  (): JobRecord[] => {
    const jobs = loadJobs().filter(
      (j) => j.status === 'queued' || j.status === 'running'
    )
    saveJobs(jobs)
    return jobs
  }
)

/** Refresh every stored job against ComfyUI queue + history. */
ipcMain.handle('jobs:refresh', async (): Promise<JobRecord[]> => {
  const settings = loadSettings()
  const jobs = loadJobs()
  if (jobs.length === 0) return jobs
  try {
    const [queue, history] = await Promise.all([
      getQueue(settings.comfyUrl),
      getHistory(settings.comfyUrl, 100),
    ])
    const runningIds = new Set(queue.running.map((q) => q.prompt_id))
    const pendingIds = new Set(queue.pending.map((q) => q.prompt_id))
    const historyById = new Map(history.map((h) => [h.prompt_id, h]))

    let changed = false
    for (const job of jobs) {
      // Job đã xong vẫn cần build lại URL ảnh bằng viewUrl hiện tại — URL
      // lưu lúc job xong có thể sai dấu '\'/' (vụ 23:06 30/11: subfolder
      // Windows lẫn '\' làm /view 404, gallery đen thui; Hung chốt 23:12
      // "sai dấu đường dẫn \ /"). Build lại ở mỗi lần refresh để bản sửa
      // viewUrl áp dụng cho cả job cũ, không chỉ job mới xong.
      if (job.outputs && job.outputs.length > 0) {
        for (const f of job.outputs) {
          const cleanSub = (f.subfolder || '').replace(/\\/g, '/')
          if (cleanSub !== f.subfolder) {
            f.subfolder = cleanSub
            changed = true
          }
          const fixed = viewUrl(settings.comfyUrl, f)
          if (fixed !== f.url) {
            f.url = fixed
            changed = true
          }
        }
      }
      if (
        job.status === 'done' ||
        job.status === 'failed' ||
        job.status === 'cancelled'
      )
        continue
      // Job sửa ảnh: runner sửa ảnh tự quản toàn bộ vòng đời (tự poll
      // history ComfyUI, hậu xử lý ghép mask rồi mới chốt trạng thái) —
      // refresh không chuyển trạng thái hộ (không thì job H3 nhiều bước
      // bị chốt "xong" giữa chừng, hoặc job model local bị đánh dấu lỗi
      // "không thấy trong hàng đợi").
      if (job.kind === 'edit') continue
      const h = historyById.get(job.promptId)
      if (h) {
        // Lỗi lúc chạy (status_str 'error'): ComfyUI ghi entry vào history
        // với messages, KHÔNG có outputs — trước đây app ghi nhầm thành
        // "xong (không có ảnh)" nên lỗi thật bị giấu (vụ job 0.09s 21:47).
        if (h.status?.status_str === 'error') {
          const msg =
            (h.status.messages ?? []).join('\n').trim() ||
            tr('ComfyUI báo lỗi lúc chạy — xem console ComfyUI')
          job.status = 'failed'
          job.error = msg.slice(0, 2000)
          changed = true
          log('error', tr('Job lỗi lúc chạy'), {
            promptId: job.promptId,
            error: job.error,
          })
          continue
        }
        const files: OutputFileInfo[] = []
        for (const out of Object.values(h.outputs ?? {})) {
          for (const img of out.images ?? []) {
            files.push({
              filename: img.filename,
              subfolder: img.subfolder,
              type: img.type,
              url: viewUrl(settings.comfyUrl, img),
            })
          }
        }
        if (files.length > 0) {
          job.status = 'done'
          job.outputs = files
          job.doneAt = Date.now()
          if (!job.startedAt) job.startedAt = job.createdAt
          changed = true
          log('info', 'Job xong', {
            promptId: job.promptId,
            outputs: files.length,
            // Ghi đủ filename/subfolder/url để chẩn đoán khi gallery không
            // hiện ảnh (vụ 23:06 30/11: job Xong nhưng cột phải đen thui).
            files: files.map((f) => ({
              filename: f.filename,
              subfolder: f.subfolder,
              type: f.type,
              url: f.url,
            })),
          })
        } else if (!runningIds.has(job.promptId) && !pendingIds.has(job.promptId)) {
          // Finished in history but produced no image — log the entry's
          // status + output nodes so we can tell success / no-status /
          // error apart (chẩn đoán vụ job 0.09s: log cũ không ghi status
          // nên không biết entry có status 'error' hay không, hay ComfyUI
          // bản cũ không trả status).
          job.status = 'done'
          job.doneAt = Date.now()
          changed = true
          log('info', tr('Job xong (không có ảnh)'), {
            promptId: job.promptId,
            status: h.status?.status_str ?? 'none',
            messages: h.status?.messages ?? [],
            outputNodes: Object.keys(h.outputs ?? {}),
          })
        }
      } else if (runningIds.has(job.promptId)) {
        if (job.status !== 'running') {
          job.status = 'running'
          if (!job.startedAt) job.startedAt = Date.now()
          changed = true
        }
      } else if (!pendingIds.has(job.promptId)) {
        // Gone from queue and not in history: errored on the ComfyUI side.
        // Give it a grace window (fresh jobs may not appear in history yet).
        if (Date.now() - job.createdAt > 30_000) {
          job.status = 'failed'
          job.error = tr('Không thấy trong hàng đợi/lịch sử — xem console ComfyUI')
          changed = true
          log('error', tr('Job lỗi'), {
            promptId: job.promptId,
            error: job.error,
          })
        }
      }
    }
    if (changed) saveJobs(jobs)
    // Còn job sửa ảnh chờ/chạy dở thì đánh thức runner (phòng khi runner
    // đã dừng vì lỗi ngoài dự kiến).
    if (
      jobs.some(
        (j) =>
          j.kind === 'edit' &&
          (j.status === 'queued' || j.status === 'running')
      )
    ) {
      kickEditQueue()
    }
    return jobs
  } catch {
    // ComfyUI unreachable: keep the last known states.
    return jobs
  }
})

// Tên file duy nhất mỗi lần upload (timestamp + random, giữ đuôi file):
// ComfyUI chỉ chạy lại node nào có input thay đổi — cùng tên file +
// cùng prompt + cùng seed thì cả graph lấy từ cache, xong trong vài
// chục ms (vụ job 0.03s). Tên mới buộc LoadImage + chuỗi sau nó chạy
// lại, đồng thời đảm bảo file vừa upload tồn tại khi LoadImage kiểm tra.
const makeUniqueFilename = (filename: string): string => {
  const dot = filename.lastIndexOf('.')
  const base = dot > 0 ? filename.slice(0, dot) : filename
  const ext = dot > 0 ? filename.slice(dot) : ''
  const stamp = new Date()
    .toISOString()
    .replace(/[-:.TZ]/g, '')
    .slice(0, 14)
  const rnd = Math.random().toString(36).slice(2, 8)
  return `${base}_${stamp}_${rnd}${ext}`
}

// Tab Sửa ảnh (v2): đăng ký IPC edit:* + runner hàng đợi sửa ảnh.
registerEditIpc({
  send: (channel, payload) => {
    mainWindow?.webContents.send(channel, payload)
  },
  loadJobs,
  saveJobs,
  readWorkflow: () => readWorkflow(loadSettings()),
  workflowFile: () => workflowFile(loadSettings()),
  makeUniqueFilename,
  appPath: app.getAppPath(),
})


ipcMain.handle(
  'comfy:submit',
  async (_e, req: SubmitRequest): Promise<SubmitResult> => {
    const settings = loadSettings()
    const comfyUrl = settings.comfyUrl
    const graph = readWorkflow(settings)
    const objectInfo = await getObjectInfo(comfyUrl)
    // Chuyển lần 1 (không include) chỉ để detectOverrides tìm node —
    // widgetMap ghi cho mọi node kể cả node bị loại nên detect vẫn thấy
    // đủ 10 slot Picture.
    const detected = detectOverrides(
      graph,
      graphToApi(graph, objectInfo),
      objectInfo
    )

    if (!detected.prompt) {
      throw new Error(
        tr('Không tìm thấy node prompt trong workflow — kiểm tra lại file workflow ở Cài đặt')
      )
    }

    // Realism LoRA: cấu hình lấy từ req (form) hoặc Cài đặt. Bật thì gắn
    // LoRA vào chuỗi model (node LoraLoaderModelOnly trong workflow) +
    // tự thêm trigger "Facial Realism: " đầu prompt; tắt thì strength = 0
    // (node giữ nguyên trong chuỗi, không đổi dây). File LoRA: ưu tiên
    // file đã chọn trong Cài đặt nếu ComfyUI còn có; không thì tự chọn
    // file Realism đầu tiên server có.
    const realismEnabled = req.realism?.enabled ?? settings.realismEnabled
    const realismStrength = Math.max(
      0,
      Math.min(1, req.realism?.strength ?? settings.realismStrength)
    )
    let realismLoraName = ''
    let realismEffective = 0
    if (detected.lora) {
      const loraOptions = loraOptionsFromObjectInfo(objectInfo)
      if (loraOptions.length === 0) {
        throw new Error(
          tr('ComfyUI không có file LoRA nào — kiểm tra thư mục models/loras (cần file Facial Realism), hoặc tắt Realism trong form')
        )
      }
      realismLoraName =
        settings.realismLora && loraOptions.includes(settings.realismLora)
          ? settings.realismLora
          : (loraOptions.find((o) => /facial.*realism|realism/i.test(o)) ??
            loraOptions[0])
      realismEffective = realismEnabled ? realismStrength : 0
    } else if (realismEnabled) {
      log('warn', tr('Workflow không có node Realism LoRA — bỏ qua Realism'), {
        workflow: workflowFile(settings),
      })
    }
    // Prompt tạo ảnh chứa tiếng Việt -> Agent dịch sang tiếng Anh
    // giàu chi tiết trước khi gửi H3 (chốt 02/12/2026).
    const promptTr = await translatePromptToEn(req.prompt, { kind: 'prompt' })
    if (promptTr.translated) {
      log('info', tr('Prompt tạo ảnh tiếng Việt đã dịch sang tiếng Anh bằng Agent'))
    }
    const promptEn = promptTr.text
    const finalPrompt =
      realismEffective > 0 &&
      /realism/i.test(realismLoraName) &&
      !/^\s*Facial Realism:/i.test(promptEn)
        ? `Facial Realism: ${promptEn}`
        : promptEn

    // Ảnh tham chiếu (tính năng 9 + quy tắc bypass 19:18): ảnh xếp vào
    // slot theo thứ tự từ Picture 1 trở lên (danh sách đã dồn, không lỗ
    // trống). Mỗi ảnh có dataBase64 thì upload lên ComfyUI input/ trước;
    // ảnh không có dataBase64 là file đã có sẵn trên server (Tạo lại dùng
    // lại tên file, không upload lại). Slot nào có ảnh thì đưa node
    // LoadImage đó trở lại payload (coi như mode 0); slot trống loại hẳn
    // (node 42–50 bypassed sẵn trong workflow). Riêng Picture 1 trống thì
    // giữ hành vi cũ: node 41 mode 0 nên vẫn nằm trong payload với ảnh
    // mặc định trong file workflow (IMG_0680.jpg).
    const selectedPictures: {
      slot: number
      nodeId: number
      input: string
      filename: string
    }[] = []
    for (const pic of req.pictures ?? []) {
      const slotRef = detected.pictures?.find((p) => p.slot === pic.slot)
      if (!slotRef) continue
      let name = pic.filename
      if (pic.dataBase64) {
        const up = await uploadImage(
          comfyUrl,
          makeUniqueFilename(pic.filename),
          Buffer.from(pic.dataBase64, 'base64')
        )
        name = up.name
      }
      selectedPictures.push({ ...slotRef, filename: name })
    }

    // Tự gắn ảnh close-up (chốt 02/12/2026): prompt full body CỦA NGƯỜI
    // mà người dùng không chọn ảnh tham chiếu nào ở slot 1 thì lấy ngẫu
    // nhiên 1 ảnh trong kho close-up đưa vào Picture 1 — ảnh toàn thân
    // có tham chiếu chân dung sạch thì da sạch, mắt khớp. Phải chắc là
    // người: prompt full body động vật (ngựa, chó...) mà gắn tham chiếu
    // người vào là sai (Hung nhắc 03:02 02/12). Quy tắc: có tín hiệu
    // người thì gắn (kể cả prompt có nhắc động vật đi kèm, vd dắt chó);
    // có tín hiệu động vật mà không có tín hiệu người thì không gắn;
    // chủ đề rõ ràng không phải người (Phong cảnh, Sản phẩm...) mà
    // prompt không nhắc người cũng không gắn. Kho trống thì không gắn
    // gì — và node Picture 1 bị loại khỏi payload (v0.3.5) để ảnh mặc
    // định trong workflow không lái bối cảnh.
    let autoReference = false
    // Nhận diện "full body của người" dùng chung với form (src/lib/fullbody).
    const humanFullBody = isHumanFullBody(req.prompt ?? '', req.topic)
    if (
      settings.autoCloseupRef !== false &&
      !selectedPictures.some((p) => p.slot === 1) &&
      humanFullBody
    ) {
      const slot1Ref = detected.pictures?.find((p) => p.slot === 1)
      {
        const pool = listCloseupPool(settings)
        if (slot1Ref && pool.length > 0) {
          const pick = pool[Math.floor(Math.random() * pool.length)]
          try {
            const data = fs.readFileSync(
              path.join(closeupPoolPath(settings), pick)
            )
            const up = await uploadImage(
              comfyUrl,
              makeUniqueFilename(pick),
              data
            )
            selectedPictures.push({ ...slot1Ref, filename: up.name })
            autoReference = true
            log('info', tr('Tự gắn ảnh close-up từ kho'), {
              poolFile: pick,
              uploaded: up.name,
            })
          } catch (e) {
            log('warn', tr('Không gắn được ảnh close-up từ kho'), {
              poolFile: pick,
              error: e instanceof Error ? e.message : String(e),
            })
          }
        } else if (slot1Ref) {
          log('warn', tr('Prompt full body nhưng kho close-up trống'), {
            dir: closeupPoolPath(settings),
          })
        }
      }
    }

    // Ảnh tham chiếu trống (v0.3.5): slot 1 không có ảnh nào được
    // chọn/gắn thì đưa 1 ảnh trống trung tính vào Picture 1. Ảnh mặc
    // định workflow (IMG_0680.jpg) là ảnh thật của người dùng — nó
    // giúp mặt sạch (conditioning có ảnh tham chiếu) nhưng lái bối
    // cảnh khi prompt cảnh yếu (Hung phát hiện 02/12/2026: prompt
    // "pit lane" ra nhà của anh). Ảnh trống giữ hiệu quả sửa mặt mà
    // không mang theo cảnh nào. Upload lỗi thì lùi về loại node.
    const slot1Node = detected.pictures?.find((p) => p.slot === 1)
    let slot1Excluded = false
    if (slot1Node && !selectedPictures.some((p) => p.slot === 1)) {
      try {
        const up = await uploadImage(comfyUrl, 'blank-reference.png', makeBlankPng())
        selectedPictures.push({ ...slot1Node, filename: up.name })
        log('info', tr('Picture 1: dùng ảnh tham chiếu trống'), { uploaded: up.name })
      } catch (e) {
        slot1Excluded = true
        log('warn', tr('Không upload được ảnh trống, loại node Picture 1'), {
          error: e instanceof Error ? e.message : String(e),
        })
      }
    }

    // Chuyển lần 2: chỉ đưa slot Picture đã chọn trở lại payload.
    const conversion = graphToApi(graph, objectInfo, {
      includeNodeIds: new Set(selectedPictures.map((p) => p.nodeId)),
      excludeNodeIds:
        slot1Node && slot1Excluded ? new Set([slot1Node.nodeId]) : undefined,
    })

    const clientId = randomUUID()
    const jobs: JobRecord[] = []
    const quantity = Math.max(1, Math.min(40, req.quantity || 1))
    for (let i = 0; i < quantity; i++) {
      // Deep-clone the API prompt per job so seeds don't leak across jobs.
      const apiPrompt = JSON.parse(JSON.stringify(conversion.api)) as typeof conversion.api

      if (detected.prompt) {
        apiPrompt[String(detected.prompt.nodeId)].inputs[detected.prompt.input] =
          finalPrompt
      }
      // Realism LoRA: ghi đè file + cường độ (tắt = 0).
      if (detected.lora) {
        const loraApi = apiPrompt[String(detected.lora.nodeId)]
        if (loraApi) {
          loraApi.inputs[detected.lora.nameInput] = realismLoraName
          loraApi.inputs[detected.lora.strengthInput] = realismEffective
        }
      }
      const seed =
        req.seed == null
          ? Math.floor(Math.random() * 2 ** 48)
          : req.seed + i
      if (detected.seed) {
        apiPrompt[String(detected.seed.nodeId)].inputs[detected.seed.input] = seed
        if (detected.seed.controlInput) {
          apiPrompt[String(detected.seed.nodeId)].inputs[
            detected.seed.controlInput
          ] = 'fixed'
        }
      }
      // Override tên file ảnh cho từng slot đã chọn. Slot 1 trống thì
      // không đụng vào node 41 — giữ ảnh mặc định trong file workflow.
      for (const pic of selectedPictures) {
        const node = apiPrompt[String(pic.nodeId)]
        if (node) node.inputs[pic.input] = pic.filename
      }
      if (detected.aspect && req.aspect) {
        // Chặn tỉ lệ không có trong workflow (v0.1.36): vd '4:3
        // (Landscape Standard)' trong khi workflow chỉ có '4:3
        // (Standard)' — gửi đi thì ComfyUI loại SaveImage, không ra ảnh
        // (Hung gặp 02:24 01/12). Báo rõ để chọn lại, thay vì lỗi node
        // khó hiểu ở ComfyUI.
        const opts = detected.aspect.options
        if (opts && opts.length > 0 && !opts.includes(req.aspect)) {
          throw new Error(
            tf('Tỉ lệ "{0}" không có trong workflow — chọn lại tỉ lệ trong danh sách', req.aspect)
          )
        }
        apiPrompt[String(detected.aspect.nodeId)].inputs[
          detected.aspect.input
        ] = req.aspect
      }
      // Kích thước ảnh (tính năng 6, sửa 30/11 tối): chọn số MP 1–16.
      // MP <= Draft (node 21, chuẩn 2 từ 30/11/2026) -> node 20 = False + node 21 = MP;
      // MP > Draft -> node 20 = True + node 22 = MP (Full, tối đa = Full
      // MP đọc từ file, chuẩn 16). Chuỗi cũ 'draft'/'full' (job/settings
      // cũ) quy ra số MP để tương thích. Kẹp vào [1, fullMp].
      const draftMp = detected.size?.draftMp ?? 1
      const fullMp = detected.size?.fullMp ?? 16
      let sizeMp: number
      const reqSize = req.size as unknown
      if (typeof reqSize === 'number' && Number.isFinite(reqSize)) {
        sizeMp = Math.round(reqSize)
      } else if (reqSize === 'draft') {
        sizeMp = draftMp
      } else {
        sizeMp = fullMp
      }
      sizeMp = Math.max(1, Math.min(fullMp, sizeMp))
      if (detected.size) {
        const sizeApi = apiPrompt[String(detected.size.nodeId)]
        if (sizeApi) sizeApi.inputs[detected.size.input] = sizeMp > draftMp
        if (
          sizeMp <= draftMp &&
          detected.size.draftNodeId != null &&
          detected.size.draftInput
        ) {
          const d = apiPrompt[String(detected.size.draftNodeId)]
          if (d) d.inputs[detected.size.draftInput] = sizeMp
        }
        if (
          sizeMp > draftMp &&
          detected.size.fullNodeId != null &&
          detected.size.fullInput
        ) {
          const f = apiPrompt[String(detected.size.fullNodeId)]
          if (f) f.inputs[detected.size.fullInput] = sizeMp
        }
      }
      // Prefix lưu ảnh theo Style (tính năng 7): node SaveImage
      // filename_prefix = h3_image/<folder-của-style>/<style>_<chủ-đề>.
      // ComfyUI tách prefix thành thư mục + tên file: thư mục =
      // h3_image/<style>, tên file = <style>_<chủ-đề> → ảnh lưu vào
      // output/h3_image/<style>/<style>_<chủ-đề>_00001_.png (xxxx là số
      // đếm ComfyUI tự thêm). Chủ đề slug hóa (không dấu, khoảng trắng →
      // '-', vd "Chân dung" → "chan-dung") để tên file sạch. (Prefix cũ
      // trong file workflow là h3_image/aibolit/caochongnang sẽ không dùng
      // nữa.) Lưu ý: chỉ ghi h3_image/<style> (không có phần tên file)
      // thì ComfyUI lấy <style> làm TÊN FILE (output/h3_image/
      // <style>_00001_.png) chứ không tạo thư mục style — sai cấu trúc
      // Hung muốn (output/h3_image/<tên style>/<tên prefix>).
      // Tạo thư mục style trong thư mục output (nếu chưa có) ngay khi tạo
      // ảnh lần đầu với style đó — thư mục đã có thì cứ lưu vào đấy (mkdir
      // recursive không lỗi khi đã tồn tại). Nhờ vậy cột Gallery bên phải
      // mở được thư mục chứa ảnh (cần thư mục output trong Cài đặt; nếu
      // chưa đặt thì ComfyUI tự tạo thư mục khi lưu, app bỏ qua bước này).
      const styleDirName = styleFolder(req.style || '', settings.styles)
      const topicSlug =
        slugifyFolder(req.topic || DEFAULT_TOPIC) || 'chan-dung'
      if (detected.saveImage) {
        apiPrompt[String(detected.saveImage.nodeId)].inputs[
          detected.saveImage.input
        ] = `h3_image/${styleDirName}/${styleDirName}_${topicSlug}`
      }
      if (settings.outputDir) {
        try {
          fs.mkdirSync(
            path.join(settings.outputDir, 'h3_image', styleDirName),
            { recursive: true }
          )
        } catch (e) {
          log('warn', tr('Không tạo được thư mục style trong output'), {
            style: req.style || '',
            dir: styleDirName,
            error: e instanceof Error ? e.message : String(e),
          })
        }
      }

      const { promptId, nodeErrors } = await submitPrompt(
        comfyUrl,
        apiPrompt,
        clientId
      )
      log('info', 'Submit OK', {
        promptId,
        aspect: req.aspect || '',
        sizeMp,
        style: req.style || '',
        seed,
        realism: realismEffective,
        realismLora: realismLoraName,
      })
      // node_errors trên response 200: output nào lỗi validation thì bị
      // loại khỏi hàng đợi (không chạy, không ảnh) nhưng prompt vẫn 200.
      // Ghi rõ để biết SaveImage 34 (hay node nào trong chuỗi) lỗi gì.
      if (Object.keys(nodeErrors).length > 0) {
        log('error', tr('Submit có node_errors — một số output bị loại'), {
          promptId,
          nodeErrors,
        })
      }
      // Nếu output chính (SaveImage) bị loại vì lỗi validation thì job
      // này KHÔNG BAO GIỜ có ảnh — coi là lỗi luôn, đừng để nó chạy
      // 0.03s rồi báo "Job xong (không có ảnh)" như thành công.
      const saveImageId = detected.saveImage
        ? String(detected.saveImage.nodeId)
        : null
      if (saveImageId) {
        const saveImageExcluded = Object.values(nodeErrors).some(
          (v) =>
            v != null &&
            typeof v === 'object' &&
            Array.isArray(
              (v as { dependent_outputs?: unknown }).dependent_outputs
            ) &&
            (
              (v as { dependent_outputs: unknown[] }).dependent_outputs
            ).includes(saveImageId)
        )
        if (saveImageExcluded) {
          throw new Error(
            tf('ComfyUI loại output SaveImage vì lỗi validation (xem node_errors trong log): {0}', JSON.stringify(nodeErrors).slice(0, 1000))
          )
        }
      }
      // Chẩn đoán payload thật đã gửi (vụ job 0.09s: prompt "success"
      // nhưng chỉ node 19 PreviewAny ra output, không có SaveImage 34,
      // chạy 33ms — cần biết payload có chứa chuỗi tạo ảnh 30/39/33/34
      // không, và file workflow nào đang được dùng).
      log('info', 'Submit payload', {
        promptId,
        workflow: workflowFile(settings),
        nodes: Object.entries(apiPrompt)
          .map(([id, n]) => `${id}:${(n as { class_type?: string }).class_type ?? '?'}`)
          .sort()
          .join(','),
        excluded: conversion.excludedNodeIds.join(','),
        saveImage: apiPrompt[String(detected.saveImage?.nodeId ?? '')]
          ? JSON.stringify(
              apiPrompt[String(detected.saveImage?.nodeId ?? '')].inputs
            )
          : 'absent',
        // Ảnh Picture 1 thật sự đưa vào LoadImage (node 41): tên file này
        // là thứ LoadImage VALIDATE_INPUTS kiểm tra tồn tại — sai/thiếu
        // file thì cả chuỗi 41→30→39→33→34 lỗi validation, chỉ còn 19 chạy.
        picture1: (() => {
          const pic1 = detected.pictures?.find((p) => p.slot === 1)
          const n = pic1 ? apiPrompt[String(pic1.nodeId)] : undefined
          return n ? JSON.stringify(n.inputs) : 'absent'
        })(),
        nodeErrors,
      })
      const slot1 = selectedPictures.find((p) => p.slot === 1)
      jobs.push({
        id: randomUUID(),
        promptId,
        prompt: req.prompt,
        seed,
        realismStrength: realismEffective,
        realismLora: realismLoraName,
        ...(autoReference ? { autoReference: true } : {}),
        style: req.style || '',
        size: sizeMp,
        topic: req.topic || DEFAULT_TOPIC,
        aspect: req.aspect || settings.aspectRatio || '',
        picture1: slot1?.filename ?? '',
        pictures: selectedPictures.map(({ slot, filename }) => ({
          slot,
          filename,
        })),
        status: 'queued',
        createdAt: Date.now(),
        ...(req.batchId
          ? { batchId: req.batchId, batchIndex: req.batchIndex, batchSize: req.batchSize }
          : {}),
        outputs: [],
        ...(req.regenerateOf ? { regenerateOf: req.regenerateOf } : {}),
      })
    }

    const all = [...jobs, ...loadJobs()]
    saveJobs(all)
    return { jobs }
  }
)

ipcMain.handle('comfy:interrupt', async (): Promise<void> => {
  await interrupt(loadSettings().comfyUrl)
})

/** Giải phóng VRAM/RAM trên ComfyUI (POST /free). */
ipcMain.handle('comfy:free', async (): Promise<void> => {
  await freeMemory(loadSettings().comfyUrl)
  log('info', tr('Giải phóng VRAM'))
})

// --- Ngăn máy ngủ trong lúc batch chạy (tính năng 1: treo máy qua đêm) ---
let sleepBlockerId: number | null = null

ipcMain.handle('power:preventSleep', (): void => {
  if (sleepBlockerId === null) {
    sleepBlockerId = powerSaveBlocker.start('prevent-display-sleep')
  }
})

ipcMain.handle('power:allowSleep', (): void => {
  if (sleepBlockerId !== null) {
    powerSaveBlocker.stop(sleepBlockerId)
    sleepBlockerId = null
  }
})

/** Đưa 1 file output của ComfyUI vào Recycle Bin (popup compare: file bị loại).
 *  Đường dẫn local = thư mục output trong Cài đặt + subfolder + filename. */
ipcMain.handle(
  'file:trashOutput',
  async (
    _e,
    req: { filename: string; subfolder: string }
  ): Promise<{ ok: boolean; error?: string }> => {
    const outDir = loadSettings().outputDir
    if (!outDir) {
      return { ok: false, error: tr('Chưa đặt thư mục output trong Cài đặt') }
    }
    const full = path.join(outDir, req.subfolder || '', req.filename)
    try {
      if (!fs.existsSync(full)) {
        return { ok: false, error: tr('Không tìm thấy file') }
      }
      await shell.trashItem(full)
      return { ok: true }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      }
    }
  }
)

/** Mở thư mục chứa 1 file output (show in Explorer). */
ipcMain.handle(
  'file:revealOutput',
  async (
    _e,
    req: { filename: string; subfolder: string }
  ): Promise<{ ok: boolean; error?: string }> => {
    const outDir = loadSettings().outputDir
    if (!outDir) {
      return { ok: false, error: tr('Chưa đặt thư mục output trong Cài đặt') }
    }
    const full = path.join(outDir, req.subfolder || '', req.filename)
    if (!fs.existsSync(full)) {
      return { ok: false, error: tr('Không tìm thấy file') }
    }
    shell.showItemInFolder(full)
    return { ok: true }
  }
)

/**
 * Đọc 1 file ảnh output từ ổ đĩa local, trả về data URL (base64) để gallery
 * hiển thị. Đường dẫn local = thư mục output trong Cài đặt + subfolder +
 * filename — `path.join` trên Windows tự xử cả '/' lẫn '\' trong subfolder.
 * Gallery ưu tiên đọc file local (đường dẫn thật trên đĩa, đã đúng sau
 * v0.1.17) thay vì URL /view của ComfyUI — URL /view lấy đường dẫn từ
 * filename_prefix nên vẫn sai (vụ 23:22 30/11). Trả lỗi khi chưa đặt
 * outputDir hoặc file không có trên đĩa; khi đó gallery dùng lại URL /view.
 */
ipcMain.handle(
  'image:getDataUrl',
  async (
    _e,
    req: { filename: string; subfolder: string }
  ): Promise<{ ok: boolean; dataUrl?: string; error?: string }> => {
    const outDir = loadSettings().outputDir
    if (!outDir) {
      return { ok: false, error: tr('Chưa đặt thư mục output trong Cài đặt') }
    }
    const full = path.join(outDir, req.subfolder || '', req.filename)
    try {
      if (!fs.existsSync(full)) {
        return { ok: false, error: tr('Không tìm thấy file') }
      }
      const buf = fs.readFileSync(full)
      const ext = path.extname(req.filename).toLowerCase()
      const mime =
        ext === '.jpg' || ext === '.jpeg'
          ? 'image/jpeg'
          : ext === '.webp'
            ? 'image/webp'
            : 'image/png'
      return { ok: true, dataUrl: `data:${mime};base64,${buf.toString('base64')}` }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      }
    }
  }
)

/** Cập nhật outputs/seed của 1 job (popup compare: "Lưu ảnh mới (ghi đè)"). */
ipcMain.handle(
  'jobs:updateOutputs',
  (
    _e,
    req: { id: string; outputs: OutputFileInfo[]; seed?: number }
  ): JobRecord[] => {
    const jobs = loadJobs()
    const job = jobs.find((j) => j.id === req.id)
    if (job) {
      job.outputs = req.outputs
      if (req.seed != null) job.seed = req.seed
      job.doneAt = Date.now()
      job.status = 'done'
      saveJobs(jobs)
    }
    return jobs
  }
)

/** Đổi tag style của 1 job (dropdown đổi style trong viewer). */
ipcMain.handle(
  'jobs:updateStyle',
  (_e, req: { id: string; style: string }): JobRecord[] => {
    const jobs = loadJobs()
    const job = jobs.find((j) => j.id === req.id)
    if (job) {
      job.style = req.style
      saveJobs(jobs)
    }
    return jobs
  }
)

/** Hủy 1 job (tính năng: hủy job đang chạy) — dừng ComfyUI + đánh dấu Đã hủy. */
ipcMain.handle('jobs:cancel', async (_e, id: string): Promise<JobRecord[]> => {
  const jobs = loadJobs()
  const job = jobs.find((j) => j.id === id)
  if (job && (job.status === 'queued' || job.status === 'running')) {
    job.status = 'cancelled'
    saveJobs(jobs)
    if (job.kind === 'edit') {
      // Dừng tiến trình ffmpeg/ESRGAN của run; runner sửa ảnh thấy trạng
      // thái cancelled sẽ tự dọn sidecar.
      const sc = getSidecar(job.id)
      if (sc) killRunChildren(sc.runId)
    }
    try {
      await interrupt(loadSettings().comfyUrl)
    } catch {
      // ComfyUI có thể đã offline — trạng thái job vẫn là Đã hủy.
    }
    try {
      await clearQueue(loadSettings().comfyUrl)
    } catch {
      // best-effort
    }
  }
  return jobs
})

ipcMain.handle('comfy:clearQueue', async (): Promise<void> => {
  await clearQueue(loadSettings().comfyUrl)
})

ipcMain.handle(
  'comfy:historyOne',
  async (_e, promptId: string) => {
    return getHistoryOne(loadSettings().comfyUrl, promptId)
  }
)

ipcMain.handle(
  'dialog:selectImage',
  async (
    _e,
    slot?: number
  ): Promise<{ filename: string; dataBase64: string } | null> => {
    if (!mainWindow) return null
    // Tiêu đề theo slot (tính năng 9): slot 1 là ảnh để edit/nhận diện,
    // slot 2–10 là ảnh tham chiếu thêm.
    const title =
      slot === 1
        ? tr('Chọn ảnh Picture 1 — ảnh để edit (nhận diện)')
        : slot != null
          ? tf('Chọn ảnh Picture {0} — ảnh tham chiếu thêm', slot)
          : tr('Chọn ảnh tham chiếu')
    const res = await dialog.showOpenDialog(mainWindow, {
      title,
      filters: [
        { name: tr('Ảnh'), extensions: ['png', 'jpg', 'jpeg', 'webp'] },
      ],
      properties: ['openFile'],
    })
    if (res.canceled || res.filePaths.length === 0) return null
    const filePath = res.filePaths[0]
    return {
      filename: path.basename(filePath),
      dataBase64: fs.readFileSync(filePath).toString('base64'),
    }
  }
)

ipcMain.handle(
  'dialog:selectWorkflow',
  async (): Promise<string | null> => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      title: tr('Chọn file workflow ComfyUI (.json)'),
      filters: [{ name: 'Workflow JSON', extensions: ['json'] }],
      properties: ['openFile'],
    })
    if (res.canceled || res.filePaths.length === 0) return null
    return res.filePaths[0]
  }
)

ipcMain.handle(
  'dialog:selectFolder',
  async (): Promise<string | null> => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      title: tr('Chọn thư mục output của ComfyUI'),
      properties: ['openDirectory'],
    })
    if (res.canceled || res.filePaths.length === 0) return null
    return res.filePaths[0]
  }
)

ipcMain.handle(
  'file:download',
  async (
    _e,
    url: string,
    filename: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!mainWindow) return { ok: false, error: tr('Không có cửa sổ') }
    const res = await dialog.showSaveDialog(mainWindow, {
      title: tr('Lưu ảnh'),
      defaultPath: filename,
      filters: [{ name: tr('Ảnh'), extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
    })
    if (res.canceled || !res.filePath) return { ok: false }
    try {
      const r = await fetch(url)
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const buf = Buffer.from(await r.arrayBuffer())
      fs.writeFileSync(res.filePath, buf)
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  }
)

ipcMain.handle(
  'file:openPath',
  async (_e, filePath: string): Promise<void> => {
    if (fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath)
    }
  }
)
