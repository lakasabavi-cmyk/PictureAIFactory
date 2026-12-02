import { contextBridge, ipcRenderer } from 'electron'
import type {
  AgentComposeRequest,
  AgentComposeResult,
  AgentTestResult,
  AppInfo,
  AppSettings,
  ComfyStatusInfo,
  DetectedNodesInfo,
  EditFaceBox,
  EditImageInfo,
  EditProgressEvent,
  EditResultRecord,
  EditRunRequest,
  EditSavedPreset,
  EditTokenEstimate,
  JobRecord,
  SubmitRequest,
  SubmitResult,
} from '@/types/ipc'

/** API tab Sửa ảnh (v2) — expose ở cả window.api.edit và electronAPI.edit. */
const editApi = {
  listFolder: (dir: string): Promise<EditImageInfo[]> =>
    ipcRenderer.invoke('edit:listFolder', dir),
  imageInfo: (p: string): Promise<EditImageInfo> =>
    ipcRenderer.invoke('edit:imageInfo', p),
  readDataUrl: (p: string, maxDim?: number): Promise<string> =>
    ipcRenderer.invoke('edit:readDataUrl', p, maxDim),
  runImmediate: (req: EditRunRequest): Promise<{ runId: string }> =>
    ipcRenderer.invoke('edit:runImmediate', req),
  queue: (req: EditRunRequest): Promise<{ jobIds: string[] }> =>
    ipcRenderer.invoke('edit:queue', req),
  cancelRun: (runId: string): Promise<void> =>
    ipcRenderer.invoke('edit:cancelRun', runId),
  results: (): Promise<EditResultRecord[]> => ipcRenderer.invoke('edit:results'),
  acceptResult: (id: string): Promise<EditResultRecord> =>
    ipcRenderer.invoke('edit:acceptResult', id),
  deleteResult: (id: string): Promise<void> =>
    ipcRenderer.invoke('edit:deleteResult', id),
  estimateTokens: (req: EditRunRequest): Promise<EditTokenEstimate> =>
    ipcRenderer.invoke('edit:estimateTokens', req),
  describe: (p: string): Promise<{ text: string; tokensUsed: number }> =>
    ipcRenderer.invoke('edit:describe', p),
  detectWatermark: (
    p: string
  ): Promise<{
    box: { x: number; y: number; w: number; h: number } | null
    tokensUsed: number
  }> => ipcRenderer.invoke('edit:detectWatermark', p),
  detectFaces: (p: string): Promise<EditFaceBox[]> =>
    ipcRenderer.invoke('edit:detectFaces', p),
  pickCube: (): Promise<string | null> => ipcRenderer.invoke('edit:pickCube'),
  pickEsrgan: (): Promise<string | null> =>
    ipcRenderer.invoke('edit:pickEsrgan'),
  pickLogo: (): Promise<string | null> => ipcRenderer.invoke('edit:pickLogo'),
  pickImage: (): Promise<string | null> => ipcRenderer.invoke('edit:pickImage'),
  lutPresets: (): Promise<{ id: string; name: string }[]> =>
    ipcRenderer.invoke('edit:lutPresets'),
  previewLut: (
    p: string,
    presetId: string,
    cubePath: string,
    strength: number
  ): Promise<string> =>
    ipcRenderer.invoke('edit:previewLut', p, presetId, cubePath, strength),
  saveParams: (
    toolId: string,
    params: Record<string, unknown>
  ): Promise<void> => ipcRenderer.invoke('edit:saveParams', toolId, params),
  savePreset: (preset: EditSavedPreset): Promise<void> =>
    ipcRenderer.invoke('edit:savePreset', preset),
  deletePreset: (id: string): Promise<void> =>
    ipcRenderer.invoke('edit:deletePreset', id),
  /** Đăng ký nghe tiến trình sửa ảnh; trả hàm hủy đăng ký. */
  onEditProgress: (
    cb: (ev: EditProgressEvent) => void
  ): (() => void) => {
    const listener = (_e: unknown, ev: EditProgressEvent) => cb(ev)
    ipcRenderer.on('edit:progress', listener)
    return () => ipcRenderer.removeListener('edit:progress', listener)
  },
  /** Đăng ký nghe thay đổi danh sách kết quả; trả hàm hủy đăng ký. */
  onEditResultsChanged: (cb: () => void): (() => void) => {
    const listener = () => cb()
    ipcRenderer.on('edit:results-changed', listener)
    return () => ipcRenderer.removeListener('edit:results-changed', listener)
  },
}

export type EditAPI = typeof editApi

export const preload = {
  getAppInfo: (): Promise<AppInfo> => ipcRenderer.invoke('app:info'),

  /** Mở link https:// bằng trình duyệt ngoài. */
  openExternal: (url: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('app:openExternal', url),

  /** Kiểm tra API key/URL (nút "Kiểm tra API" trong Cài đặt → API). */
  testApi: (req: {
    apiUrl: string
    apiKey: string
  }): Promise<AgentTestResult> => ipcRenderer.invoke('agent:testApi', req),

  /** Nhờ agent soạn prompt thật (nút ✨, v0.1.33): gọi Gemini
   *  generateContent bằng key/model của agent đang chọn. */
  composePrompt: (req: AgentComposeRequest): Promise<AgentComposeResult> =>
    ipcRenderer.invoke('agent:composePrompt', req),

  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),

  updateSettings: (partial: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:update', partial),

  getStatus: (): Promise<ComfyStatusInfo> =>
    ipcRenderer.invoke('comfy:status'),

  detectNodes: (): Promise<DetectedNodesInfo> =>
    ipcRenderer.invoke('comfy:detectNodes'),

  listLoras: (): Promise<string[]> =>
    ipcRenderer.invoke('comfy:listLoras'),

  closeupPoolInfo: (): Promise<{ dir: string; files: string[] }> =>
    ipcRenderer.invoke('comfy:closeupPoolInfo'),

  getJobs: (): Promise<JobRecord[]> => ipcRenderer.invoke('jobs:get'),

  refreshJobs: (): Promise<JobRecord[]> => ipcRenderer.invoke('jobs:refresh'),

  removeJob: (id: string): Promise<JobRecord[]> =>
    ipcRenderer.invoke('jobs:remove', id),

  clearFinishedJobs: (): Promise<JobRecord[]> =>
    ipcRenderer.invoke('jobs:clearFinished'),

  submit: (req: SubmitRequest): Promise<SubmitResult> =>
    ipcRenderer.invoke('comfy:submit', req),

  interrupt: (): Promise<void> => ipcRenderer.invoke('comfy:interrupt'),

  clearQueue: (): Promise<void> => ipcRenderer.invoke('comfy:clearQueue'),

  /** Giải phóng VRAM/RAM trên ComfyUI (POST /free). */
  freeMemory: (): Promise<void> => ipcRenderer.invoke('comfy:free'),

  /** Ngăn máy ngủ trong lúc batch chạy / thả ra khi xong. */
  preventSleep: (): Promise<void> =>
    ipcRenderer.invoke('power:preventSleep'),

  allowSleep: (): Promise<void> => ipcRenderer.invoke('power:allowSleep'),

  /** Đưa 1 file output của ComfyUI vào Recycle Bin (popup compare). */
  trashOutput: (req: {
    filename: string
    subfolder: string
  }): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('file:trashOutput', req),

  /** Mở thư mục chứa 1 file output. */
  revealOutput: (req: {
    filename: string
    subfolder: string
  }): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('file:revealOutput', req),

  /** Đọc 1 file ảnh output từ ổ đĩa local, trả về data URL (base64). */
  getImageDataUrl: (req: {
    filename: string
    subfolder: string
  }): Promise<{ ok: boolean; dataUrl?: string; error?: string }> =>
    ipcRenderer.invoke('image:getDataUrl', req),

  /** Cập nhật outputs/seed của 1 job (popup compare: lưu ảnh mới ghi đè). */
  updateJobOutputs: (req: {
    id: string
    outputs: import('@/types/ipc').OutputFileInfo[]
    seed?: number
  }): Promise<JobRecord[]> => ipcRenderer.invoke('jobs:updateOutputs', req),

  /** Đổi tag style của 1 job (dropdown đổi style trong viewer). */
  updateJobStyle: (req: {
    id: string
    style: string
  }): Promise<JobRecord[]> => ipcRenderer.invoke('jobs:updateStyle', req),

  /** Hủy 1 job đang đợi/chạy (đánh dấu Đã hủy + dừng ComfyUI). */
  cancelJob: (id: string): Promise<JobRecord[]> =>
    ipcRenderer.invoke('jobs:cancel', id),

  /** Chọn ảnh tham chiếu cho 1 slot Picture (tính năng 9): slot 1 là
   *  ảnh để edit (nhận diện), slot 2–10 là ảnh tham chiếu thêm. */
  selectImage: (slot?: number): Promise<{
    filename: string
    dataBase64: string
  } | null> => ipcRenderer.invoke('dialog:selectImage', slot),

  selectWorkflow: (): Promise<string | null> =>
    ipcRenderer.invoke('dialog:selectWorkflow'),

  selectFolder: (): Promise<string | null> =>
    ipcRenderer.invoke('dialog:selectFolder'),

  downloadFile: (
    url: string,
    filename: string
  ): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('file:download', url, filename),

  openPath: (filePath: string): Promise<void> =>
    ipcRenderer.invoke('file:openPath', filePath),

  /** Nhật ký bền vững (v0.1.2): đường dẫn file log. */
  getLogPath: (): Promise<string> => ipcRenderer.invoke('app:getLogPath'),

  /** Đọc ~N dòng cuối của file log. */
  readLog: (maxLines?: number): Promise<string> =>
    ipcRenderer.invoke('app:readLog', maxLines),

  /** Mở file log bằng app mặc định của hệ thống. */
  openLog: (): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('app:openLog'),

  /** Xóa trắng file log. */
  clearLog: (): Promise<void> => ipcRenderer.invoke('app:clearLog'),

  /** Tab Sửa ảnh (v2). */
  edit: editApi,
}

export type XuongAnhH3API = typeof preload

contextBridge.exposeInMainWorld('electronAPI', preload)
contextBridge.exposeInMainWorld('api', { edit: editApi })
