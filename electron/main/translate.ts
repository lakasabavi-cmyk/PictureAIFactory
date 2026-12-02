// Dịch prompt tiếng Việt sang tiếng Anh giàu chi tiết bằng Agent
// (Gemini) trước khi gửi H3/Qwen — Hung chốt 02/12/2026: mọi tool
// dùng prompt tiếng Việt đều gọi Agent chuyển ngữ giàu chi tiết.
// Thứ tự: từ điển cụm ngắn (biểu cảm/trang phục) -> Gemini -> nguyên
// văn khi agent tắt/lỗi. Kết quả cache theo nội dung trong phiên.

import { geminiCall } from './edit/gemini'
import { dictionaryExpressionEn, normalizeVi } from './edit/expressions'
import { log } from './logger'

export function hasVietnamese(text: string): boolean {
  return /[àáâãèéêìíòóôõùúýăđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(
    text
  )
}

/** Từ điển trang phục Việt -> Anh (khóa đã bỏ dấu). */
const VN_OUTFITS: { keys: string[]; en: string }[] = [
  { keys: ['ao dai'], en: 'a traditional Vietnamese ao dai, elegant flowing silk tunic over trousers' },
  { keys: ['ao ba ba'], en: 'a traditional Vietnamese ba ba outfit, loose silk blouse and trousers' },
  { keys: ['ao yem'], en: 'a traditional Vietnamese yem bodice top' },
  { keys: ['ao tu than'], en: 'a traditional Vietnamese tu than four-panel dress' },
  { keys: ['vay da hoi', 'dam da hoi'], en: 'an elegant evening gown with flowing skirt' },
  { keys: ['vay cuoi', 'ao cuoi', 'dam cuoi'], en: 'a white wedding dress with lace details and flowing train' },
  { keys: ['vay xoe', 'dam xoe'], en: 'a flared A-line dress with a twirling skirt' },
  { keys: ['vay ngan', 'dam ngan'], en: 'a short stylish dress' },
  { keys: ['chan vay'], en: 'a flowing skirt' },
  { keys: ['vay', 'dam'], en: 'an elegant dress' },
  { keys: ['vest', 'com le', 'suit'], en: 'a tailored formal suit with blazer and trousers' },
  { keys: ['ao so mi'], en: 'a crisp button-up shirt' },
  { keys: ['ao thun', 'ao phong'], en: 'a casual t-shirt' },
  { keys: ['ao hai day'], en: 'a delicate camisole top with thin straps' },
  { keys: ['croptop', 'crop top'], en: 'a trendy crop top' },
  { keys: ['ao len'], en: 'a cozy knitted sweater' },
  { keys: ['ao khoac', 'ao phao'], en: 'a warm puffer jacket' },
  { keys: ['mang to', 'ao choang'], en: 'a long elegant trench coat' },
  { keys: ['hoodie'], en: 'a casual hoodie sweatshirt' },
  { keys: ['quan jean', 'quan bo'], en: 'blue denim jeans' },
  { keys: ['quan ong rong'], en: 'wide-leg flowing trousers' },
  { keys: ['quan short', 'quan dui'], en: 'casual shorts' },
  { keys: ['quan tay'], en: 'tailored dress trousers' },
  { keys: ['bikini'], en: 'a stylish two-piece bikini swimsuit' },
  { keys: ['do boi', 'ao tam'], en: 'an elegant one-piece swimsuit' },
  { keys: ['do the thao', 'do tap'], en: 'sporty athletic activewear' },
  { keys: ['dong phuc'], en: 'a neat school uniform with white shirt and pleated skirt' },
  { keys: ['ao lua', 'lua to tam'], en: 'a luxurious silk outfit with soft sheen' },
  { keys: ['ren'], en: 'delicate lace fabric with intricate patterns' },
  { keys: ['giay cao got'], en: 'elegant high-heeled shoes' },
  { keys: ['giay the thao', 'sneaker'], en: 'white sporty sneakers' },
  { keys: ['mu'], en: 'a stylish hat' },
  { keys: ['kinh ram'], en: 'dark sunglasses' },
  { keys: ['tui xach'], en: 'an elegant handbag' },
  { keys: ['khan choang'], en: 'a soft flowing scarf' },
  { keys: ['do ngu', 'pijama'], en: 'cozy silk pajamas' },
  { keys: ['hanbok'], en: 'a traditional Korean hanbok with flowing skirt' },
  { keys: ['kimono'], en: 'a traditional Japanese kimono with obi sash' },
  { keys: ['sari'], en: 'a colorful Indian sari with gold trim' },
]

function dictionaryOutfitEn(text: string): string | null {
  const norm = normalizeVi(text)
  let best: { len: number; en: string } | null = null
  for (const entry of VN_OUTFITS) {
    for (const key of entry.keys) {
      if (norm.includes(key) && (!best || key.length > best.len)) {
        best = { len: key.length, en: entry.en }
      }
    }
  }
  return best?.en ?? null
}

export type TranslateKind = 'prompt' | 'expression' | 'outfit'

const cache = new Map<string, string>()

function instructionFor(kind: TranslateKind, text: string): string {
  if (kind === 'expression') {
    return (
      'Translate this Vietnamese facial expression description into a short English phrase for an image generation prompt. ' +
      'Describe only visible facial cues: eyes, eyebrows, lips, cheeks, tears, gaze. ' +
      'Reply with the English phrase only, no explanation, no quotes.\n' +
      `Vietnamese: ${text}`
    )
  }
  if (kind === 'outfit') {
    return (
      'Translate this Vietnamese outfit description into a detailed English outfit description for an image generation prompt. ' +
      'Include garment types, fabric, colors, cut, and notable details. ' +
      'Reply with the English description only, no explanation, no quotes.\n' +
      `Vietnamese: ${text}`
    )
  }
  return (
    'Rewrite this image generation prompt in English. Translate every Vietnamese part into rich, physically detailed English ' +
    '(materials, colors, lighting, facial cues, textures, spatial relations). Keep English parts, tags like <Picture 1>, ' +
    'trigger words (for example "Facial Realism:"), numbers, quoted text meant to appear in the image, and overall structure unchanged. ' +
    'Reply with the rewritten prompt only, no explanation, no quotes.\n' +
    `Prompt: ${text}`
  )
}

/**
 * Dịch text chứa tiếng Việt sang tiếng Anh giàu chi tiết.
 * Không có tiếng Việt -> giữ nguyên (translated=false).
 */
export async function translatePromptToEn(
  text: string,
  opts: { kind?: TranslateKind } = {}
): Promise<{ text: string; translated: boolean }> {
  const t = text.trim()
  if (!t || !hasVietnamese(t)) return { text, translated: false }
  const kind = opts.kind ?? 'prompt'
  const cacheKey = `${kind}::${t}`
  const hit = cache.get(cacheKey)
  if (hit) return { text: hit, translated: true }
  // Cụm ngắn: từ điển nhanh, không tốn token.
  if (t.length <= 160) {
    const dict =
      kind === 'expression'
        ? dictionaryExpressionEn(t)
        : kind === 'outfit'
          ? dictionaryOutfitEn(t)
          : (dictionaryExpressionEn(t) ?? dictionaryOutfitEn(t))
    if (dict) {
      cache.set(cacheKey, dict)
      return { text: dict, translated: true }
    }
  }
  try {
    const r = await geminiCall([{ text: instructionFor(kind, t) }])
    const en = (r.text ?? '').trim().replace(/^["']|["']$/g, '')
    if (en) {
      cache.set(cacheKey, en)
      log('info', `[translate] Đã dịch prompt tiếng Việt (${kind}, ${t.length} ký tự)`)
      return { text: en, translated: true }
    }
  } catch (e) {
    log(
      'warn',
      `[translate] Không dịch được prompt tiếng Việt (${e instanceof Error ? e.message : String(e)}) — giữ nguyên văn`
    )
  }
  return { text, translated: false }
}
