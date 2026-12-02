// Qwen-Image-2.1 sửa ảnh — đồ thị API dựng thẳng từ workflow
// Qwen_Images_Edit_Factory.json của Hung (02/12/2026). Workflow gốc là
// subgraph 10 ảnh tham chiếu + nhánh nâng cấp prompt bằng model PE 9B
// đang TẮT (switch chọn prompt gốc, latent chọn EmptyLatentImage) nên
// đường chạy thật chỉ còn: UNET qwen_image_2.1 int8 → QwenImage21Cache
// → KSampler; CLIP qwen3vl_8b + VAE → TextEncodeQwenImage21 (ảnh tham
// chiếu vào thẳng); EmptyLatentImage → KSampler → VAEDecode → SaveImage.
// Bộ chuyển đổi graphToApi của app không bung subgraph nên đồ thị được
// dựng trực tiếp ở đây; file gốc nằm ở workflows/qwen-image-edit-factory.json.
import {
  getObjectInfo,
  submitPrompt,
  uploadImage,
  type ApiPrompt,
  type ObjectInfo,
} from '../comfy'
import { log } from '../logger'
import { tr, tf } from '../i18n'

/** Qwen không dùng được trên ComfyUI này (thiếu node/model) — caller rơi về H3. */
export class QwenUnavailableError extends Error {}

export type QwenModels = {
  unet: string
  clip: string
  vae: string
  hasCache: boolean
}

const REQUIRED_NODES = [
  'UNETLoader',
  'CLIPLoader',
  'VAELoader',
  'LoadImage',
  'TextEncodeQwenImage21',
  'EmptyLatentImage',
  'KSampler',
  'VAEDecode',
  'SaveImage',
]

function comboOptions(
  objectInfo: ObjectInfo,
  nodeType: string,
  input: string
): string[] {
  const spec =
    objectInfo[nodeType]?.input?.required?.[input] ??
    objectInfo[nodeType]?.input?.optional?.[input]
  if (!Array.isArray(spec)) return []
  if (Array.isArray(spec[0])) return spec[0].filter((v) => typeof v === 'string')
  if (spec[0] === 'COMBO') {
    const opts = (spec[1] as { options?: unknown } | undefined)?.options
    return Array.isArray(opts) ? opts.filter((v) => typeof v === 'string') : []
  }
  return []
}

function pickModel(
  options: string[],
  exact: string,
  patterns: RegExp[],
  label: string
): string {
  if (options.includes(exact)) return exact
  for (const re of patterns) {
    const hit = options.find((o) => re.test(o))
    if (hit) return hit
  }
  throw new QwenUnavailableError(
    tf('ComfyUI chưa có model {0} cho Qwen (cần {1})', label, exact)
  )
}

/** Kiểm tra node + chọn model Qwen từ /object_info. Ném QwenUnavailableError nếu thiếu. */
export function resolveQwenModels(objectInfo: ObjectInfo): QwenModels {
  const missing = REQUIRED_NODES.filter((t) => !objectInfo[t])
  if (missing.length > 0) {
    throw new QwenUnavailableError(
      tf('ComfyUI thiếu node cho Qwen: {0}', missing.join(', '))
    )
  }
  const unet = pickModel(
    comboOptions(objectInfo, 'UNETLoader', 'unet_name'),
    'qwen_image_2.1_int8_convrot.safetensors',
    [/qwen.*image.*2\.1/i, /qwen.*image/i],
    'UNET Qwen-Image-2.1'
  )
  const clip = pickModel(
    comboOptions(objectInfo, 'CLIPLoader', 'clip_name'),
    'qwen3vl_8b_int8_convrot.safetensors',
    [/qwen3vl.*8b/i, /qwen3vl/i],
    'CLIP qwen3vl 8B'
  )
  const vae = pickModel(
    comboOptions(objectInfo, 'VAELoader', 'vae_name'),
    'qwen_image_2.1_vae_bf16.safetensors',
    [/qwen.*image.*vae/i, /qwen.*vae/i],
    'VAE Qwen-Image-2.1'
  )
  return { unet, clip, vae, hasCache: Boolean(objectInfo['QwenImage21Cache']) }
}

/**
 * Cỡ chạy Qwen ~1MP: giữ tỉ lệ, bội số 16, chỉ thu nhỏ (ảnh gốc đã
 * ≤1MP thì chỉ làm tròn bội 16). 1MP cho nhanh trên card 8GB; phần
 * kích thước còn lại ESRGAN bù sau.
 */
export function qwenSizeFor(
  w: number,
  h: number,
  targetPx = 1_048_576
): { width: number; height: number } {
  const round16 = (v: number) => Math.max(256, Math.round(v / 16) * 16)
  const px = w * h
  if (px <= targetPx) return { width: round16(w), height: round16(h) }
  const scale = Math.sqrt(targetPx / px)
  return { width: round16(w * scale), height: round16(h * scale) }
}

export function buildQwenApiPrompt(opts: {
  models: QwenModels
  imageFilename: string
  prompt: string
  width: number
  height: number
  seed: number
  savePrefix: string
}): ApiPrompt {
  const { models } = opts
  const api: ApiPrompt = {
    '1': {
      class_type: 'UNETLoader',
      inputs: { unet_name: models.unet, weight_dtype: 'default' },
    },
    '2': {
      class_type: 'CLIPLoader',
      inputs: { clip_name: models.clip, type: 'qwen_image', device: 'default' },
    },
    '3': { class_type: 'VAELoader', inputs: { vae_name: models.vae } },
    '4': { class_type: 'LoadImage', inputs: { image: opts.imageFilename } },
    '5': {
      class_type: 'TextEncodeQwenImage21',
      inputs: {
        clip: ['2', 0],
        vae: ['3', 0],
        prompt: opts.prompt,
        negative_prompt: '',
        resolution: 0,
        'images.image_1': ['4', 0],
      },
    },
    '6': {
      class_type: 'EmptyLatentImage',
      inputs: { width: opts.width, height: opts.height, batch_size: 1 },
    },
    '8': {
      class_type: 'KSampler',
      inputs: {
        model: models.hasCache ? ['7', 0] : ['1', 0],
        positive: ['5', 0],
        negative: ['5', 1],
        latent_image: ['6', 0],
        seed: opts.seed,
        steps: 25,
        cfg: 1,
        sampler_name: 'euler',
        scheduler: 'simple',
        denoise: 1,
      },
    },
    '9': {
      class_type: 'VAEDecode',
      inputs: { samples: ['8', 0], vae: ['3', 0] },
    },
    '10': {
      class_type: 'SaveImage',
      inputs: { images: ['9', 0], filename_prefix: opts.savePrefix },
    },
  }
  if (models.hasCache) {
    api['7'] = {
      class_type: 'QwenImage21Cache',
      inputs: { model: ['1', 0], device: 'auto', dtype: 'default' },
    }
  }
  return api
}

/**
 * Submit 1 lượt Qwen sửa ảnh: kiểm tra node/model, upload ảnh tham
 * chiếu, submit. Mọi lỗi ở khâu này đều thành QwenUnavailableError để
 * caller rơi về H3. Trả promptId + seed + tên file đã upload.
 */
export async function submitQwen(
  comfyUrl: string,
  opts: {
    imageName: string
    imageData: Buffer
    prompt: string
    width: number
    height: number
    savePrefix: string
    clientId: string
  }
): Promise<{ promptId: string; seed: number; filename: string; models: QwenModels }> {
  let objectInfo: ObjectInfo
  try {
    objectInfo = await getObjectInfo(comfyUrl)
  } catch {
    throw new Error(
      tr('Không nối được ComfyUI — mở ComfyUI rồi thử lại (kiểm tra địa chỉ ở Cài đặt)')
    )
  }
  const models = resolveQwenModels(objectInfo)
  const up = await uploadImage(comfyUrl, opts.imageName, opts.imageData)
  const seed = Math.floor(Math.random() * 2 ** 48)
  const api = buildQwenApiPrompt({
    models,
    imageFilename: up.name,
    prompt: opts.prompt,
    width: opts.width,
    height: opts.height,
    seed,
    savePrefix: opts.savePrefix,
  })
  const { promptId, nodeErrors } = await submitPrompt(comfyUrl, api, opts.clientId)
  if (Object.keys(nodeErrors).length > 0) {
    log('error', tr('[edit] Submit Qwen có node_errors'), { promptId, nodeErrors })
    throw new QwenUnavailableError(
      tf('ComfyUI từ chối đồ thị Qwen: {0}', JSON.stringify(nodeErrors).slice(0, 400))
    )
  }
  return { promptId, seed, filename: up.name, models }
}
