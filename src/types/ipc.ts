// Shared types between main and renderer (imported by both).
import type { StylePreset } from '../lib/styles'
import type { Topic } from '../lib/topics'

/** Id agent đang chọn: 'off' = tắt, còn lại là id trong AppSettings.agents. */
export type AgentId = string

/** 1 agent đã nhập key (mục API trong Cài đặt, v0.1.30): tên + URL API +
 *  API key. Menu agent trên header chỉ liệt kê agent đã nhập key.
 *  Model (v0.1.33): model text dùng để soạn prompt (Gemini mặc định
 *  gemini-2.5-flash) — nhập trong form agent, đổi được. */
export type AgentConfig = {
  id: string
  name: string
  apiUrl: string
  apiKey: string
  /** Model text dùng để soạn prompt (v0.1.33) — '' = mặc định. */
  model?: string
}

/** Yêu cầu agent soạn prompt thật (nút ✨, v0.1.33): agent gọi Gemini
 *  generateContent để viết prompt, không dùng mẫu cố định nữa. */
export type AgentComposeRequest = {
  agentId: string
  topic: string
  style: string
  /** Ý tưởng người dùng nhập (prompt đơn) — để trống khi soạn batch. */
  idea?: string
  /** Số prompt cần soạn (1 = prompt đơn, 10 = batch). */
  count: number
}

/** Kết quả agent soạn prompt thật (v0.1.33). */
export type AgentComposeResult = {
  ok: boolean
  /** Prompt đã soạn (1 prompt, hoặc N prompt đánh số khi count > 1). */
  text?: string
  error?: string
}

/** Kết quả kiểm tra API (nút "Kiểm tra API" trong Cài đặt → API). */
export type AgentTestResult = {
  ok: boolean
  /** Số model API trả về (Gemini: GET {url}/models). */
  models?: number
  error?: string
}

export type AppSettings = {
  comfyUrl: string
  workflowPath: string
  outputDir: string
  aspectRatio: string
  defaultQuantity: number
  /** Agent đang chọn (tính năng 3): 'off' hoặc id trong `agents`. */
  agent: AgentId
  /** Giải phóng VRAM sau mỗi ảnh (tính năng 1). Mặc định chỉ free trước/sau batch. */
  freeAfterEachImage: boolean
  /** Kích thước mặc định (tính năng 6, sửa 30/11 tối): số MP 1–16.
   *  1 = Draft (node 21), 2–16 = Full (node 22, tối đa đọc từ file
   *  workflow). Số MP thật đọc động từ file workflow. */
  defaultSize: number
  /** Danh sách style (tính năng 7): tên + thư mục lưu ảnh + hậu tố prompt.
   *  Sửa/thêm trong Cài đặt; seed mặc định = 9 style trong lib/styles. */
  styles: StylePreset[]
  /** Danh sách chủ đề (tính năng 8): tên + mô tả cho agent.
   *  Sửa/thêm trong Cài đặt; seed mặc định = 13 chủ đề trong lib/topics. */
  topics: Topic[]
  /** Danh sách agent đã nhập key (mục API trong Cài đặt, v0.1.30).
   *  Mỗi agent có tên + URL API + API key; menu agent trên header chỉ
   *  liệt kê agent đã nhập key. */
  agents: AgentConfig[]
  /** Token API đã dùng (mục API — Status). App chưa gọi API nên = 0; số liệu
   *  cập nhật khi agent dùng key ở trên. */
  apiTokensUsed: number
  /** Giới hạn token (mục API — Status). 0 = không đặt giới hạn. */
  apiTokensLimit: number
  /** Ngôn ngữ giao diện (mục General — Language). */
  language: 'vi' | 'en'
  /** Giao diện (mục General — Appearance). */
  appearance: 'dark' | 'light'
  /** Realism LoRA (Facial Realism CloseUp): bật thì submit gắn LoRA vào
   *  chuỗi model + tự thêm trigger "Facial Realism: " đầu prompt. */
  realismEnabled: boolean
  /** Cường độ LoRA Realism 0–1 (mặc định 0.6 — mức Hung đã kiểm chứng
   *  02/12/2026: da thêm chi tiết lỗ chân lông tự nhiên). */
  realismStrength: number
  /** File LoRA đã chọn trong Cài đặt; '' = tự chọn file Realism đầu tiên
   *  ComfyUI có lúc submit. */
  realismLora: string
  /** Tự gắn ảnh tham chiếu close-up: prompt có "full body" mà không chọn
   *  ảnh tham chiếu thì app lấy ngẫu nhiên 1 ảnh trong kho close-up đưa
   *  vào Picture 1 (ảnh toàn thân có tham chiếu chân dung thì da sạch —
   *  chốt 02/12/2026). */
  autoCloseupRef: boolean
  /** Nguồn close-up tự động: tạo mới từ prompt (pipeline close-up-trước)
   *  hoặc bốc từ kho có sẵn. */
  /** Thư mục kho ảnh close-up; '' = mặc định (outputDir/closeup-pool,
   *  chưa có outputDir thì thư mục dữ liệu app/closeup-pool). */
  closeupPoolDir: string
  /** Đường dẫn realesrgan-ncnn-vulkan.exe cho Khử nhiễu & Nâng nét;
   *  '' = tự tìm (C:\tools\realesrgan\...). */
  esrganPath: string
  /** Ưu tiên model nhẹ (BiRefNet-lite, ESRGAN nhanh, H3 Draft khi thử). */
  lightModel: boolean
  /** Ngưỡng hỏi xác nhận trước khi gọi API (token ước tính); 0 = không hỏi. */
  apiConfirmThreshold: number
  /** Thông số dùng gần nhất theo công cụ sửa. */
  editLastParams: Record<string, Record<string, unknown>>
  /** Thông số đã lưu theo công cụ sửa. */
  editSavedPresets: EditSavedPreset[]
}

export type ComfyDeviceInfo = {
  name: string
  type: string
  vram_total?: number
  vram_free?: number
  vram_used?: number
}

export type ComfyStatusInfo = {
  online: boolean
  devices: ComfyDeviceInfo[]
  running: number
  pending: number
  error?: string
  /** Stats máy local (CPU % lấy mẫu giữa 2 lần gọi, RAM dùng/tổng). */
  cpuPercent?: number
  ramTotal?: number
  ramUsed?: number
  /** Nhiệt độ GPU °C (nvidia-smi, main process); null = không có NVIDIA
   *  (UI hiện "—"). */
  gpuTempC?: number | null
  /** VRAM/tải GPU từ nvidia-smi (driver) — ưu tiên hơn số ComfyUI. */
  gpuVramUsed?: number
  gpuVramTotal?: number
  gpuUtilPercent?: number
}

export type OutputFileInfo = {
  filename: string
  subfolder: string
  type: 'output' | 'temp' | 'input'
  url: string
}

export type JobStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled'

/** 1 ảnh tham chiếu đã chọn (tính năng 9): ảnh thứ k trong danh sách
 *  (k = 1..10) xếp vào slot Picture k của workflow — lấp đầy từ 1 trở
 *  lên, không để lỗ trống giữa ("Fill slots from 1 upward"). */
export type ReferenceImageInput = {
  slot: number
  filename: string
  /** Có thì upload lên ComfyUI input/; vắng thì file đã có sẵn trên
   *  server — Tạo lại dùng lại tên file, không upload lại. */
  dataBase64?: string
}

/** Ảnh tham chiếu đã lưu trên job (để Tạo lại dùng lại + viewer hiện). */
export type JobReferenceImage = {
  slot: number
  filename: string
}

export type JobRecord = {
  id: string
  /** 'create' = tạo ảnh (mặc định, job cũ), 'edit' = sửa ảnh bằng H3/GPU. */
  kind?: 'create' | 'edit'
  /** Job edit: công cụ sửa + ảnh nguồn + id kết quả edit sẽ tạo. */
  editToolId?: EditToolId
  editSourcePath?: string
  editResultId?: string
  promptId: string
  prompt: string
  seed: number
  /** Cường độ Realism LoRA lúc chạy job (0 = tắt). Job cũ không có
   *  trường này = chưa có Realism. */
  realismStrength?: number
  /** File LoRA Realism đã dùng (để Tạo lại chạy đúng file). */
  realismLora?: string
  /** Ảnh Picture 1 do app tự lấy từ kho close-up (prompt full body,
   *  người dùng không chọn ảnh tham chiếu). */
  autoReference?: boolean
  /** Tên style (preset prompt) của job — '' là mặc định. */
  style?: string
  /** Kích thước lúc chạy job (tính năng 6, sửa 30/11 tối): số MP 1–16. */
  size?: number
  /** Chủ đề lúc chạy job (tính năng 8) — chỉ để ghi chú + đưa cho agent. */
  topic?: string
  aspect: string
  picture1: string
  /** Danh sách ảnh tham chiếu đã dùng (tính năng 9): slot + tên file đã
   *  upload lên ComfyUI input/. Slot 1 trống thì mảng rỗng và Picture 1
   *  dùng ảnh mặc định trong file workflow. */
  pictures?: JobReferenceImage[]
  status: JobStatus
  createdAt: number
  /** Lúc job xong (để tính thời gian chạy thật trên card). */
  doneAt?: number
  /** Lúc job bắt đầu chạy thật (poll thấy running lần đầu) — thời gian
   *  render = doneAt - startedAt, không tính thời gian chờ hàng đợi. */
  startedAt?: number
  /** Batch của job (v0.3.5): cùng 1 lần nhấn Tạo ảnh = cùng batchId;
   *  card hiện vị trí #i/n, gallery hiện dòng tổng thời gian batch. */
  batchId?: string
  batchIndex?: number
  batchSize?: number
  outputs: OutputFileInfo[]
  error?: string
  /**
   * Job "Tạo lại" của job nào (tính năng 2). Job có trường này khi xong
   * sẽ mở popup compare với job gốc — batch không bao giờ có trường này.
   */
  regenerateOf?: string
}

export type SubmitRequest = {
  prompt: string
  seed: number | null // null = random
  aspect: string // '' = keep workflow default
  quantity: number
  batchId?: string
  batchIndex?: number
  batchSize?: number
  style: string
  /** Realism LoRA cho lượt submit này; vắng = lấy từ Cài đặt. */
  realism?: { enabled: boolean; strength: number }
  /** Kích thước ảnh (tính năng 6, sửa 30/11 tối): số MP 1–16.
   *  1 = Draft (node 20 = False, node 21 = 1), 2–16 = Full
   *  (node 20 = True, node 22 = số MP). */
  size?: number
  /** Chủ đề ảnh (tính năng 8): loại ảnh — ghi vào job + đưa cho agent,
   *  không đổi thư mục lưu, không gắn hậu tố prompt. */
  topic?: string
  /** Ảnh tham chiếu (tính năng 9): danh sách ảnh theo thứ tự — ảnh thứ k
   *  xếp vào slot Picture k (1..10), lấp đầy từ 1 trở lên. Slot nào
   *  không có ảnh thì bypass (loại khỏi payload), riêng Picture 1 trống
   *  thì dùng ảnh mặc định trong file workflow. */
  pictures?: ReferenceImageInput[]
  /** Tạo lại (tác vụ đơn) của job id này — để mở popup compare khi xong. */
  regenerateOf?: string
}

export type SubmitResult = {
  jobs: JobRecord[]
}

export type DetectedNodesInfo = {
  promptNodeId?: number
  seedNodeId?: number
  picture1NodeId?: number
  /** 10 slot Picture (tính năng 9): slot + node LoadImage tương ứng. */
  pictureSlots?: { slot: number; nodeId: number }[]
  aspectNodeId?: number
  aspectOptions?: string[]
  /** Tỉ lệ workflow đang để sẵn (khi chọn "(Theo workflow)"). */
  aspectCurrent?: string
  /** Node kích thước (tính năng 6): node 20 PrimitiveBoolean "16 MP". */
  sizeNodeId?: number
  /** Số MP thật đọc từ node 22 (Full) / node 21 (Draft) của workflow. */
  sizeFullMp?: number
  sizeDraftMp?: number
  /** Node lưu ảnh (tính năng 7): SaveImage, override filename_prefix. */
  saveImageNodeId?: number
  /** Node Realism LoRA (LoraLoaderModelOnly) nếu workflow có. */
  loraNodeId?: number
  nodeCount: number
  workflowTitle: string
}

export type AppInfo = {
  version: string
  defaultWorkflowPath: string
}

// ===== Tab Sửa ảnh (v2, 02/12/2026) =====

/** Engine của công cụ sửa: ffmpeg chạy ngay; h3 + gpu-model vào hàng
 *  đợi; api tốn token Gemini (đánh dấu riêng trên UI). */
export type EditEngine = 'ffmpeg' | 'h3' | 'gpu-model' | 'api'

export type EditToolId =
  | 'restore-old'
  | 'prompt-edit'
  | 'remove-object'
  | 'replace-region'
  | 'expand'
  | 'denoise-upscale'
  | 'upscale'
  | 'portrait-retouch'
  | 'remove-bg'
  | 'change-bg'
  | 'auto-balance'
  | 'preset-lut'
  | 'lighting'
  | 'variant'
  | 'style'
  | 'straighten-crop'
  | 'remove-watermark'
  | 'logo'
  | 'compress'
  | 'collage'
  | 'describe'
  | 'outfit-change'
  | 'face-swap'

export type EditOutputOptions = {
  /** Thư mục đích; '' = thư mục cạnh ảnh nguồn (thư mục con edit-output). */
  dir: string
  prefix: string
  format: 'png' | 'jpg' | 'webp' | 'keep'
  skipExisting: boolean
  keepSubfolders: boolean
}

export type EditRunRequest = {
  toolId: EditToolId
  mode: 'single' | 'batch'
  /** Đường dẫn tuyệt đối các ảnh nguồn. */
  sources: string[]
  params: Record<string, unknown>
  /** Mask vẽ tay (PNG base64, trắng = vùng sửa) — ảnh đơn hoặc mask
   *  dùng chung cho batch. */
  maskPngBase64?: string
  /** Yêu cầu sửa ngắn (tiếng Việt) cho Sửa prompt / Thay vùng. */
  requestText?: string
  /** Prompt H3 đã soạn (agent soạn hoặc người dùng sửa) — có thì dùng
   *  nguyên văn, không thì main tự soạn từ requestText/chỉ dẫn cố định. */
  h3Prompt?: string
  output: EditOutputOptions
}

/** Một bước sửa trong lịch sử không phá hủy (sidecar). */
export type EditOperation = {
  toolId: EditToolId
  params: Record<string, unknown>
  requestText?: string
  h3Prompt?: string
  timestamp: number
  tokensUsed?: number
  note?: string
}

export type EditResultRecord = {
  id: string
  toolId: EditToolId
  sourcePath: string
  /** Lịch sử sửa tích lũy tới kết quả này (bước cuối = công cụ của
   *  record này). Ảnh gốc không bao giờ bị ghi đè. */
  history?: EditOperation[]
  /** Ảnh kết quả (file tạm trong thư mục dữ liệu app cho tới khi Chấp
   *  nhận mới copy ra thư mục đích). '' khi failed/skipped. */
  resultPath: string
  status: 'done' | 'failed' | 'skipped'
  note?: string
  tokensUsed?: number
  createdAt: number
  durationMs?: number
  accepted?: boolean
  /** Đường dẫn file đã lưu sau khi Chấp nhận. */
  savedPath?: string
}

export type EditProgressEvent = {
  runId: string
  toolId: EditToolId
  done: number
  total: number
  current?: string
  result?: EditResultRecord
  finished?: boolean
  error?: string
}

export type EditImageInfo = {
  path: string
  name: string
  width: number
  height: number
  sizeBytes: number
}

export type EditTokenEstimate = {
  perImage: number
  total: number
  note: string
}

export type EditFaceBox = { x: number; y: number; w: number; h: number }

/** Thông số đã lưu của 1 công cụ sửa (nút Lưu thông số). */
export type EditSavedPreset = {
  id: string
  toolId: EditToolId
  name: string
  params: Record<string, unknown>
}
