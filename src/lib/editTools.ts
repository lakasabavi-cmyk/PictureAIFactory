import type { LucideIcon } from 'lucide-react'
import {
  Archive,
  Crop,
  Eraser,
  Expand,
  EyeOff,
  FileText,
  History,
  Layers,
  LayoutGrid,
  Lightbulb,
  Paintbrush,
  Palette,
  PenLine,
  Replace,
  Scale,
  ScanFace,
  Scissors,
  Shirt,
  Shuffle,
  Smile,
  Sparkles,
  Tag,
  ZoomIn,
} from 'lucide-react'
import type { EditEngine, EditToolId } from '../types/ipc'

/** 1 công cụ sửa ảnh: tên hiển thị, icon, engine mặc định, có chạy
 *  hàng loạt được không, công cụ có cần mask vẽ tay không. */
export type EditToolDef = {
  id: EditToolId
  name: string
  icon: LucideIcon
  engine: EditEngine
  batchAllowed: boolean
  /** Cần mask vẽ tay (ảnh đơn hiện canvas mask; batch dùng mask chung). */
  needsMask?: boolean
  /** Cần ô Yêu cầu sửa + prompt H3 (Sửa prompt / Thay vùng). */
  needsRequest?: boolean
  desc: string
}

export const EDIT_TOOLS: EditToolDef[] = [
  {
    id: 'restore-old',
    name: 'Phục hồi ảnh cũ',
    icon: History,
    engine: 'h3',
    batchAllowed: true,
    desc: 'Cứu ảnh thật hư hỏng: xước, ố vàng, mờ, rách góc',
  },
  {
    id: 'prompt-edit',
    name: 'Sửa prompt',
    icon: PenLine,
    engine: 'h3',
    batchAllowed: false,
    needsRequest: true,
    desc: 'Viết yêu cầu, H3 sửa trên ảnh tham chiếu',
  },
  {
    id: 'remove-object',
    name: 'Xóa vật thể',
    icon: Eraser,
    engine: 'h3',
    batchAllowed: false,
    needsMask: true,
    desc: 'Vẽ mask vùng cần xóa, H3 lấp theo bối cảnh',
  },
  {
    id: 'replace-region',
    name: 'Thay vùng',
    icon: Replace,
    engine: 'h3',
    batchAllowed: false,
    needsMask: true,
    needsRequest: true,
    desc: 'Vẽ mask + mô tả vùng mới',
  },
  {
    id: 'expand',
    name: 'Mở rộng',
    icon: Expand,
    engine: 'h3',
    batchAllowed: true,
    desc: 'Nới khung theo 4 hướng, H3 vẽ tiếp cảnh',
  },
  {
    id: 'denoise-upscale',
    name: 'Khử nhiễu & Nâng nét',
    icon: Sparkles,
    engine: 'gpu-model',
    batchAllowed: true,
    desc: 'Cứu ảnh đêm nhiễu hạt, nâng 2–4x ảnh crop sâu',
  },
  {
    id: 'upscale',
    name: 'Upscale',
    icon: ZoomIn,
    engine: 'gpu-model',
    batchAllowed: true,
    desc: 'Nâng cỡ ảnh 2–4x hoặc tới 16MP bằng Lanczos / ESRGAN',
  },
  {
    id: 'portrait-retouch',
    name: 'Hậu kỳ chân dung',
    icon: ScanFace,
    engine: 'h3',
    batchAllowed: true,
    desc: 'Mịn da giữ vân, trắng răng, sáng mắt, giảm bóng dầu',
  },
  {
    id: 'remove-bg',
    name: 'Xóa nền',
    icon: Scissors,
    engine: 'gpu-model',
    batchAllowed: true,
    desc: 'Tách nền: PNG trong suốt / nền màu / nền ảnh',
  },
  {
    id: 'change-bg',
    name: 'Đổi nền',
    icon: Layers,
    engine: 'gpu-model',
    batchAllowed: true,
    desc: 'Thay nền bằng ảnh khác, hòa viền tự nhiên',
  },
  {
    id: 'auto-balance',
    name: 'Cân bằng sáng & màu',
    icon: Scale,
    engine: 'ffmpeg',
    batchAllowed: true,
    desc: 'Tự đưa sáng/màu/Temp/Tint về mức chuẩn đồng đều',
  },
  {
    id: 'preset-lut',
    name: 'Preset / LUT',
    icon: Palette,
    engine: 'ffmpeg',
    batchAllowed: true,
    desc: 'Áp màu mẫu .cube hoặc preset có sẵn, 1 click',
  },
  {
    id: 'lighting',
    name: 'Ánh sáng',
    icon: Lightbulb,
    engine: 'ffmpeg',
    batchAllowed: true,
    desc: 'Sáng/tương phản/màu; đổi sáng thật bằng H3',
  },
  {
    id: 'variant',
    name: 'Biểu cảm',
    icon: Smile,
    engine: 'h3',
    batchAllowed: false,
    desc: 'Tạo 2–8 biểu cảm khác nhau cho ảnh đang chọn',
  },
  {
    id: 'style',
    name: 'Phong cách',
    icon: Paintbrush,
    engine: 'h3',
    batchAllowed: false,
    desc: 'Đổi phong cách vẽ, giữ bố cục và chủ thể',
  },
  {
    id: 'straighten-crop',
    name: 'Cắt & căn thẳng',
    icon: Crop,
    engine: 'ffmpeg',
    batchAllowed: true,
    desc: 'Tự xoay thẳng chân trời + cắt theo tỷ lệ',
  },
  {
    id: 'remove-watermark',
    name: 'Xóa watermark',
    icon: EyeOff,
    engine: 'h3',
    batchAllowed: true,
    needsMask: true,
    desc: 'Khoanh vùng watermark, H3 khôi phục nền sau nó',
  },
  {
    id: 'logo',
    name: 'Chèn logo',
    icon: Tag,
    engine: 'ffmpeg',
    batchAllowed: true,
    desc: 'Đóng logo theo vị trí, độ mờ, kích thước',
  },
  {
    id: 'compress',
    name: 'Nén & định dạng',
    icon: Archive,
    engine: 'ffmpeg',
    batchAllowed: true,
    desc: 'Đổi PNG/JPG/WebP, nén, thu nhỏ cạnh dài',
  },
  {
    id: 'collage',
    name: 'Ghép ảnh',
    icon: LayoutGrid,
    engine: 'ffmpeg',
    batchAllowed: true,
    desc: 'Ghép nhiều ảnh thành lưới / hàng / cột',
  },
  {
    id: 'outfit-change',
    name: 'Thay trang phục',
    icon: Shirt,
    engine: 'h3',
    batchAllowed: true,
    desc: 'Mặc trang phục từ ảnh mẫu hoặc mô tả',
  },
  {
    id: 'face-swap',
    name: 'Đổi mặt (Face swap)',
    icon: ScanFace,
    engine: 'gpu-model',
    batchAllowed: true,
    desc: 'Ghép khuôn mặt từ ảnh mẫu vào ảnh',
  },
  {
    id: 'describe',
    name: 'Mô tả ảnh',
    icon: FileText,
    engine: 'api',
    batchAllowed: true,
    desc: 'AI đọc ảnh, viết mô tả + gợi ý sửa',
  },
]

export const EDIT_TOOL_MAP: Record<EditToolId, EditToolDef> =
  Object.fromEntries(EDIT_TOOLS.map((t) => [t.id, t])) as Record<
    EditToolId,
    EditToolDef
  >

export function editToolName(id: EditToolId): string {
  return EDIT_TOOL_MAP[id]?.name ?? id
}

/** Engine thật của 1 lượt chạy (hợp đồng: denoise-upscale mode
 *  'denoise' → ffmpeg chạy ngay; lighting aiRelight → h3 vào hàng đợi). */
export function engineOf(
  toolId: EditToolId,
  params: Record<string, unknown>
): EditEngine {
  if (toolId === 'denoise-upscale' && params.mode === 'denoise') {
    return 'ffmpeg'
  }
  if (toolId === 'lighting' && params.aiRelight === true) {
    return 'h3'
  }
  return EDIT_TOOL_MAP[toolId]?.engine ?? 'ffmpeg'
}

/** Công cụ này có tốn token API không (đánh dấu chữ "API" vàng nhỏ
 *  trên UI). Engine chạy thật không hiện lên giao diện (Hung chốt
 *  02/12: chỉ tên công cụ, API mới đánh dấu). */
export function isApiTool(toolId: EditToolId): boolean {
  return EDIT_TOOL_MAP[toolId]?.engine === 'api'
}

/** Phong cách có sẵn cho công cụ Phong cách (prompt cố định theo tên). */
export const EDIT_STYLES: { name: string; prompt: string }[] = [
  { name: 'Điện ảnh', prompt: 'cinematic film still' },
  { name: 'Anime', prompt: 'anime illustration' },
  { name: 'Sơn dầu', prompt: 'classic oil painting' },
  { name: 'Cyberpunk', prompt: 'cyberpunk neon' },
  { name: 'Cổ điển', prompt: 'vintage film photography' },
  { name: 'Tối giản', prompt: 'minimalist clean' },
]

/** Tỷ lệ cắt cho Cắt & căn thẳng ('keep' = giữ tỷ lệ gốc). */
export const CROP_RATIOS: { value: string; label: string }[] = [
  { value: '1:1', label: '1:1' },
  { value: '3:2', label: '3:2' },
  { value: '4:5', label: '4:5' },
  { value: '5:4', label: '5:4' },
  { value: '16:9', label: '16:9' },
  { value: '9:16', label: '9:16' },
  { value: '3:4', label: '3:4' },
  { value: '4:3', label: '4:3' },
  { value: 'keep', label: 'Gốc' },
]

/** Thông số mặc định theo hợp đồng (mục Công cụ + params). */
export function defaultEditParams(
  toolId: EditToolId
): Record<string, unknown> {
  switch (toolId) {
    case 'restore-old':
      return {
        engine: 'qwen',
        strength: 0.7,
        fixScratches: true,
        fixColor: true,
        sharpen: true,
        colorize: false,
        faceEnhance: false,
        preClean: true,
      }
    case 'prompt-edit':
      return { strength: 0.65, size: 'keep' }
    case 'remove-object':
      return { strength: 0.65 }
    case 'replace-region':
      return { strength: 0.65 }
    case 'expand':
      return { left: 256, right: 256, top: 0, bottom: 0 }
    case 'denoise-upscale':
      return { mode: 'auto', scale: 2, denoise: 'auto', model: 'light' }
    case 'upscale':
      return { model: 'x4plus', size: '2x', sharpen: 'none' }
    case 'portrait-retouch':
      return { skin: 40, teeth: 50, eyes: 40, oil: 60 }
    case 'remove-bg':
      return {
        output: 'transparent',
        bgColor: '#ffffff',
        bgImagePath: '',
        feather: 3,
      }
    case 'change-bg':
      return { bgImagePath: '', feather: 3, blendEdges: true }
    case 'auto-balance':
      return {
        mode: 'auto',
        referencePath: '',
        strength: 80,
        temp: 0,
        tint: 0,
        brightness: 0,
        contrast: 0,
      }
    case 'preset-lut':
      return { presetId: '', cubePath: '', strength: 70 }
    case 'lighting':
      return {
        brightness: 0,
        contrast: 0,
        saturation: 0,
        temp: 0,
        tint: 0,
        aiRelight: false,
        relightRequest: '',
      }
    case 'variant':
      return { count: 4, strength: 0.5 }
    case 'style':
      return { styleName: 'Điện ảnh', strength: 0.65 }
    case 'straighten-crop':
      return {
        autoStraighten: true,
        ratio: '4:5',
        position: 'center',
        maxAngle: 15,
        manualAngle: 0,
      }
    case 'remove-watermark':
      return { regionMode: 'box', sharedMask: true, strength: 0.7 }
    case 'logo':
      return {
        logoPath: '',
        position: 'br',
        scalePct: 15,
        opacity: 90,
        marginPx: 24,
      }
    case 'compress':
      return { format: 'jpg', quality: 85 }
    case 'collage':
      return { layout: 'grid', columns: 3, gap: 8, bgColor: '#111827' }
    case 'outfit-change':
      return { outfitImagePath: '', outfitText: '', extractOutfit: true, strength: 0.85 }
    case 'face-swap':
      return { faceSourcePath: '', swapAllFaces: false }
    case 'describe':
      return {}
    default:
      return {}
  }
}

/** Lượt chạy này có gọi API (tốn token) không: chỉ Mô tả ảnh và Tự
 *  động tìm watermark (prompt H3 là mẫu cứng, không tốn token).
 *  Dùng để hiện ước tính + hỏi xác nhận. */
export function runUsesApi(
  toolId: EditToolId,
  params: Record<string, unknown>
): boolean {
  if (engineOf(toolId, params) === 'api') return true
  if (toolId === 'remove-watermark' && params.regionMode === 'auto') {
    return true
  }
  return false
}

/** Tên biểu cảm (tiếng Việt) cho công cụ Biểu cảm — khớp thứ tự
 *  EXPRESSIONS phía main. */
export const EXPRESSION_LABELS = [
  'Cười nhẹ ấm áp',
  'Cười tươi rạng rỡ',
  'Nháy mắt tinh nghịch',
  'Ngạc nhiên',
  'Trầm ngâm suy nghĩ',
  'Tự tin nhếch môi',
  'Ngượng ngùng dịu dàng',
  'Nghiêm túc điềm tĩnh',
]

/** Prompt H3 mẫu cứng theo công cụ (hợp đồng mục 4b). Trả null cho
 *  công cụ không dùng prompt H3. Hộp prompt tự điền từ mẫu này +
 *  yêu cầu người dùng gõ; sửa tay trong hộp thì nội dung hộp thắng. */
export function h3TemplateFor(
  toolId: EditToolId,
  params: Record<string, unknown>,
  requestText: string
): string | null {
  const req = requestText.trim()
  switch (toolId) {
    case 'restore-old': {
      // Ghép từ toggles (hợp đồng mục Engine chi tiết): phần nền +
      // từng phần sửa bật + câu giữ nguyên luôn có. faceEnhance và
      // preClean là bước pipeline phía main, không vào prompt.
      const parts = [
        'Restore this old damaged photograph to a clean, clear photo.',
      ]
      if (params.fixScratches !== false) {
        parts.push(
          'Remove scratches, cracks, dust spots, stains, mold marks and crease lines.'
        )
      }
      if (params.fixColor !== false) {
        parts.push(
          'Repair faded, yellowed and washed-out colors back to natural, balanced tones.'
        )
      }
      if (params.colorize === true) {
        parts.push(
          'Colorize the black-and-white photo with natural, realistic colors true to the era.'
        )
      }
      if (params.sharpen !== false) {
        parts.push('Recover fine detail and sharpness.')
      }
      parts.push(
        'Keep the same people, faces, expressions, clothing, composition and historical era exactly the same — do not modernize or change the scene. Photorealistic photo restoration, smooth clear skin.'
      )
      return parts.join(' ')
    }
    case 'prompt-edit':
      return `Edit the reference image: ${req || '…'}. Keep everything else exactly the same — same person, same face, same composition, same lighting unless the edit requires otherwise. Photorealistic, smooth clear skin.`
    case 'replace-region':
      return `Edit the reference image: in the marked area, ${req || '…'}. Blend the edited area seamlessly with the surrounding scene, matching light, color and perspective. Keep everything else exactly the same. Photorealistic, smooth clear skin.`
    case 'remove-object':
      return 'Edit the reference image: remove the object in the marked area and fill it with a seamless continuation of the surrounding scene. Keep everything else exactly the same. Photorealistic.'
    case 'remove-watermark':
      return 'Edit the reference image: remove the watermark or logo text in the marked area and restore the background behind it seamlessly, matching the surrounding texture, light and color. Keep everything else exactly the same. Photorealistic.'
    case 'expand':
      return 'Extend the reference image into the blank border areas, continuing the scene seamlessly with matching light, color and detail. Keep the original central image unchanged. Photorealistic.'
    case 'portrait-retouch':
      return 'Retouch this face photo gently: even out the skin tone, reduce blemishes, dark spots and under-eye bags, keep natural skin pores, fine texture and grain — the skin must stay realistic, never plastic or airbrushed. Keep the same person, same face shape, same expression and same lighting. Photorealistic, smooth clear skin, soft even complexion.'
    case 'variant':
      // Prompt nền cho Biểu cảm — app tự gắn biểu cảm cụ thể theo từng
      // job (cười nhẹ, cười tươi, nháy mắt…) vào cuối prompt khi chạy.
      return 'Change only the facial expression of the person in the reference image. Keep the same person, same face identity, same pose, same outfit, same background, same lighting and composition. Photorealistic, smooth clear skin, soft even complexion.'
    case 'style': {
      const style = String(params.styleName ?? 'Cinematic')
      const st = typeof params.strength === 'number' ? params.strength : 0.65
      const intensity = st < 0.35 ? 'subtle' : st > 0.7 ? 'strong' : 'clear'
      return `Restyle the reference image with a ${intensity} ${style} style, keeping the same subject, composition and identity.`
    }
    case 'lighting':
      if (params.aiRelight) {
        const relight = String(params.relightRequest ?? '').trim()
        return `Relight the reference image: ${relight || '…'}. Keep the same subject, composition and identity. Photorealistic, smooth clear skin.`
      }
      return null
    case 'change-bg':
      // Chưa có ảnh nền: ô PROMPT H3 là prompt TẠO NỀN (H3 sinh cảnh
      // nền trống rồi ghép chủ thể lên). Có ảnh nền rồi thì ô này là
      // prompt hòa sáng khi bật blendEdges.
      if (!String(params.bgImagePath ?? '').trim()) {
        return 'Photorealistic empty background scene for photo compositing, no people, no animals, no text, no watermark. Scene: a beautiful tropical beach at golden hour with palm trees and a calm sea. Soft natural light, rich detail, 8k.'
      }
      if (params.blendEdges) {
        return 'Blend the subject into the new background with natural light, soft shadow and matching color temperature. Keep the subject unchanged. Photorealistic.'
      }
      return null
    case 'outfit-change': {
      const hasOutfitImage = Boolean(String(params.outfitImagePath ?? '').trim())
      const outfitText = String(params.outfitText ?? '').trim()
      if (hasOutfitImage) {
        return 'Change the outfit of the person in <Picture 1> to the outfit shown in <Picture 2>. Keep the same person, same face and identity, same pose, same background and lighting. The new outfit fits the body naturally with realistic fabric folds and shadows. Photorealistic, smooth clear skin, soft even complexion.'
      }
      return `Change the outfit of the person in <Picture 1> to a new outfit${outfitText ? `: ${outfitText}` : ''}. Keep the same person, same face and identity, same pose, same background and lighting. The new outfit fits the body naturally with realistic fabric folds and shadows. Photorealistic, smooth clear skin, soft even complexion.`
    }
    default:
      return null
  }
}
