// Style presets (tính năng 1 + 7 / KE-HOACH §0b-2, chốt 18:58 30/11/2026):
// trong app H3 chỉ có 1 model ảnh nên Style KHÔNG đổi model — Style là
// preset prompt (hậu tố gắn vào prompt khi submit) + tag để lọc gallery +
// thư mục lưu ảnh (prefix `h3_image/<folder>/<folder>_<chủ-đề>` ở node
// SaveImage — ảnh lưu vào output/h3_image/<folder>/<folder>_<chủ-đề>_00001_.png)
// bằng tiếng Việt để agent (tính năng 3/4) viết prompt đúng chất style.
// Danh sách mặc định ban đầu; Hung sửa/thêm trong Cài đặt — danh sách thật
// nằm trong settings (`AppSettings.styles`), file này chỉ là seed.
// "All" KHÔNG phải style — chỉ là chip lọc "Tất cả" trên gallery.
import type { Topic } from './topics'
export type StylePreset = {
  name: string
  /** Thư mục lưu ảnh (slug): ảnh style này lưu vào `h3_image/<folder>/` với tên file `<folder>_<chủ-đề>_00001_.png…`. */
  folder: string
  /** Hậu tố gắn vào cuối prompt khi submit. '' = không gắn gì. */
  suffix: string
  /** Mô tả style bằng tiếng Việt (1–2 câu tả cái nhìn của style) — agent
   *  đọc mô tả này để viết prompt đúng chất, thay vì chỉ gắn hậu tố. */
  description: string
}

export const STYLE_PRESETS: StylePreset[] = [
  {
    name: 'Realistic',
    folder: 'realistic',
    suffix:
      'photorealistic, smooth clear skin with soft even complexion, natural light, true-to-life colors',
    description:
      'Ảnh chụp thật như máy ảnh ghi lại: ánh sáng tự nhiên đúng hướng, màu đúng đời thực, da mịn, đều màu, tự nhiên như thật, không làm mịn quá, không stylize.',
  },
  {
    name: 'Vintage',
    folder: 'vintage',
    suffix:
      'vintage film photography, warm faded tones, soft grain, nostalgic mood',
    description:
      'Ảnh phim cũ: tông ấm phai màu, hạt film rõ, tương phản dịu, ánh sáng mềm hoài cổ như thập niên 70–90.',
  },
  {
    name: 'Monochrome',
    folder: 'monochrome',
    suffix:
      'black and white photography, monochrome, high contrast, timeless',
    description:
      'Ảnh đen trắng: chỉ có thang xám, tương phản cao, chú trọng ánh sáng, bóng đổ và kết cấu bề mặt, không một chút màu.',
  },
  {
    name: 'Anime',
    folder: 'anime',
    suffix:
      'anime style, clean line art, vibrant colors, detailed background',
    description:
      'Phong cách anime Nhật: nét vẽ sạch, màu tươi rực, nhân vật mắt to biểu cảm, nền vẽ chi tiết.',
  },
  {
    name: 'Surrealism',
    folder: 'surrealism',
    suffix:
      'surrealist art, dreamlike, unexpected juxtapositions, vivid imagination',
    description:
      'Siêu thực mơ mộng: vật thể đặt cạnh nhau phi logic, tỉ lệ bất thường, ánh sáng kỳ ảo, cảm giác như trong giấc mơ.',
  },
  {
    name: 'Canvas',
    folder: 'canvas',
    suffix: 'oil painting on canvas, visible brushstrokes, rich texture',
    description:
      'Tranh sơn dầu trên vải: nét cọ thấy rõ, màu dày xếp lớp, kết cấu vải canvas, ánh sáng hội họa cổ điển.',
  },
  {
    name: 'Sketch',
    folder: 'sketch',
    suffix: 'pencil sketch, hand-drawn, fine lines, paper texture',
    description:
      'Phác thảo chì tay: nét vẽ mảnh, giấy trắng lộ nền, chi tiết gợi ý không tô kín, cảm giác đang vẽ dở.',
  },
  {
    name: '3D',
    folder: '3d',
    suffix: '3D render, smooth shading, detailed modeling, studio lighting',
    description:
      'Render 3D: bề mặt mịn, ánh sáng studio mềm, chiều sâu rõ, nhân vật như figure phim hoạt hình 3D.',
  },
  {
    name: 'Cyberpunk',
    folder: 'cyberpunk',
    suffix:
      'cyberpunk, neon lights, futuristic city, high-tech atmosphere',
    description:
      'Thành phố tương lai: đèn neon xanh-hồng-tím, đường ướt phản chiếu, mưa, khói, công nghệ cao đời sống thấp.',
  },
]

export const DEFAULT_STYLE = 'Realistic'

export function styleSuffix(
  name: string,
  presets: StylePreset[] = STYLE_PRESETS
): string {
  return presets.find((p) => p.name === name)?.suffix ?? ''
}

export function styleDescription(
  name: string,
  presets: StylePreset[] = STYLE_PRESETS
): string {
  return presets.find((p) => p.name === name)?.description ?? ''
}

/** Ghép prompt người dùng + hậu tố style (bỏ khoảng trắng thừa). */
export function applyStyle(
  prompt: string,
  styleName: string,
  presets: StylePreset[] = STYLE_PRESETS
): string {
  const suffix = styleSuffix(styleName, presets)
  const base = prompt.trim()
  if (!suffix) return base
  if (!base) return suffix
  return `${base}, ${suffix}`
}

/** Slug thư mục: chữ thường, không dấu, khoảng trắng → '-', chỉ [a-z0-9-]. */
export function slugifyFolder(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function isValidFolderSlug(folder: string): boolean {
  return /^[a-z0-9-]+$/.test(folder)
}

/** Thư mục lưu ảnh của 1 style: tìm trong presets, không có thì slug từ tên. */
export function styleFolder(
  name: string,
  presets: StylePreset[] = STYLE_PRESETS
): string {
  const found = presets.find((p) => p.name === name)
  if (found && isValidFolderSlug(found.folder)) return found.folder
  return slugifyFolder(name) || 'realistic'
}

/**
 * Hướng dẫn gửi cho agent khi viết prompt (tính năng 3/4): gồm tên style +
 * mô tả style + hậu tố prompt, kèm tên + mô tả chủ đề (tính năng 8) và ý
 * tưởng của người dùng — để agent viết prompt đúng chất style và đúng loại
 * ảnh, thay vì chỉ gắn hậu tố ở cuối.
 */
// Ví dụ chuẩn cho đường agent viết prompt (tính năng 4, Hung nói 19:11
// 30/11/2026, ghi trong TINH-NANG-v01.md): đầu vào 3 mảnh (style + chủ đề
// + ý tưởng ngắn) -> prompt đầy đủ đúng chất style, đúng loại ảnh của chủ
// đề, giữ nguyên chủ thể người dùng nhập. Dùng làm few-shot example trong
// hướng dẫn gửi cho agent — kể cả bản template tạm khi chưa có API key
// (preview "Hướng dẫn sẽ gửi cho agent" ở Workshop) lẫn khi gọi Gemini thật.
// Prompt mẫu lấy đúng nguyên văn trong file spec, không tự bịa khác.
export const AGENT_PROMPT_EXAMPLE = {
  style: 'Vintage',
  topic: 'Kiến trúc',
  idea: 'ngôi nhà ngoại ô',
  expectedPrompt:
    'A vintage film photograph of a suburban house, warm faded tones, soft film grain, gentle nostalgic light, gabled roof and brick facade, quiet garden in front, late afternoon sun, 35mm lens, timeless countryside mood.',
}

export function agentStyleBrief(
  styleName: string,
  idea: string,
  presets: StylePreset[] = STYLE_PRESETS,
  topicName?: string,
  topics?: Topic[]
): string {
  const preset = presets.find((p) => p.name === styleName)
  const lines = [`Style: ${styleName}`]
  if (preset?.description) lines.push(`Mô tả style: ${preset.description}`)
  if (preset?.suffix) lines.push(`Hậu tố prompt: ${preset.suffix}`)
  if (topicName) {
    lines.push(`Chủ đề: ${topicName}`)
    const desc = topics?.find((t) => t.name === topicName)?.description
    if (desc) lines.push(`Mô tả chủ đề: ${desc}`)
  }
  const ideaText = idea.trim()
  if (ideaText) lines.push(`Ý tưởng: ${ideaText}`)
  lines.push(
    // Dạng prompt chuẩn (Hung chốt 01/12/2026): "tạo một bức ảnh <chủ đề>,
    // với <phong cách>, <nội dung mẫu>..." — áp cho cả agent mẫu cố định
    // lẫn agent thật. Prompt viết ra tiếng Anh cho H3 theo dạng:
    // "a <chủ đề> image in <phong cách> style, <nội dung>".
    'Dạng prompt bắt buộc: "tạo một bức ảnh <chủ đề>, với <phong cách>, <nội dung mẫu>" — viết ra tiếng Anh cho H3 theo dạng "a <chủ đề> image in <phong cách> style, <nội dung>" (chủ đề và phong cách lấy đúng từ mục trên, nội dung là ý tưởng đã diễn đạt lại).'
  )
  lines.push(
    'Viết 1 prompt tạo ảnh đầy đủ theo đúng chất style và đúng chủ đề trên (diễn đạt lại ý tưởng bằng ngôn ngữ của style và chủ đề, không chỉ gắn hậu tố vào cuối).'
  )
  lines.push(
    '',
    `Ví dụ chuẩn (Style ${AGENT_PROMPT_EXAMPLE.style}, Chủ đề ${AGENT_PROMPT_EXAMPLE.topic}, Ý tưởng "${AGENT_PROMPT_EXAMPLE.idea}") — viết đúng theo mẫu này:`,
    `Prompt mẫu: ${AGENT_PROMPT_EXAMPLE.expectedPrompt}`,
    'Giữ nguyên chủ thể người dùng nhập, chỉ diễn đạt lại bằng ngôn ngữ của style và chủ đề đã chọn.'
  )
  return lines.join('\n')
}
