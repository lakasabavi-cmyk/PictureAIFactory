import type { XuongAnhH3API } from '../../electron/preload/index'
import type {
  EditFaceBox,
  EditImageInfo,
  EditProgressEvent,
  EditResultRecord,
  EditRunRequest,
  EditSavedPreset,
  EditTokenEstimate,
} from './ipc'

/** API tab Sửa ảnh (v2) — main đăng ký các kênh edit:*, preload expose
 *  ở window.api.edit (hợp đồng research/edit-v2-contract.md). */
export interface EditAPI {
  listFolder(dir: string): Promise<EditImageInfo[]>
  imageInfo(path: string): Promise<EditImageInfo>
  readDataUrl(path: string, maxDim?: number): Promise<string>
  runImmediate(req: EditRunRequest): Promise<{ runId: string }>
  queue(req: EditRunRequest): Promise<{ jobIds: string[] }>
  cancelRun(runId: string): Promise<void>
  results(): Promise<EditResultRecord[]>
  acceptResult(id: string): Promise<EditResultRecord>
  deleteResult(id: string): Promise<void>
  estimateTokens(req: EditRunRequest): Promise<EditTokenEstimate>
  describe(path: string): Promise<{ text: string; tokensUsed: number }>
  // edit:draftPrompt đã bỏ (04:32) — prompt H3 là mẫu cứng phía renderer.
  detectWatermark(
    path: string
  ): Promise<{
    box: { x: number; y: number; w: number; h: number } | null
    tokensUsed: number
  }>
  detectFaces(path: string): Promise<EditFaceBox[]>
  pickCube(): Promise<string | null>
  pickEsrgan(): Promise<string | null>
  pickLogo(): Promise<string | null>
  pickImage(): Promise<string | null>
  lutPresets(): Promise<{ id: string; name: string }[]>
  previewLut(
    path: string,
    presetId: string,
    cubePath: string,
    strength: number
  ): Promise<string>
  saveParams(
    toolId: string,
    params: Record<string, unknown>
  ): Promise<void>
  savePreset(preset: EditSavedPreset): Promise<void>
  deletePreset(id: string): Promise<void>
  onEditProgress(cb: (e: EditProgressEvent) => void): () => void
  onEditResultsChanged(cb: () => void): () => void
}

declare global {
  interface Window {
    electronAPI: XuongAnhH3API
    api: { edit: EditAPI }
  }
}

export {}
