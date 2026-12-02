// Entry bundle cho các test verify/*.mjs — re-export engine sửa ảnh.
export * from '../electron/main/edit/ffmpeg'
export * from '../electron/main/edit/stats'
export * from '../electron/main/edit/tools'
export * from '../electron/main/edit/esrgan'
export * from '../electron/main/edit/store'
export { detectFacesDetailed } from '../electron/main/edit/onnx'
export {
  QwenUnavailableError,
  buildQwenApiPrompt,
  qwenSizeFor,
  resolveQwenModels,
  submitQwen,
} from '../electron/main/edit/qwen'
export { esrganModelSpec } from '../electron/main/edit/esrgan'
export { getStatus } from '../electron/main/comfy'
export { parseNvidiaSmiCsv, getGpuStats } from '../electron/main/gpustats'
export {
  UPSCALE_SHARPEN,
  upscaleTargetFor,
} from '../electron/main/edit/h3edit'
export {
  engineOf,
  resolveEditPrompt,
  restorePrompt,
  preCleanOldPhoto,
  FIXED_PROMPTS,
  applyFaceDetailAdjustments,
  featherEllipseMask,
  reinjectDetail,
} from '../electron/main/edit/h3edit'
