// Dịch biểu cảm tự thêm (tiếng Việt) sang mô tả tiếng Anh giàu chi
// tiết vật lý cho H3 — H3 không hiểu text tiếng Việt nguyên văn
// (Hung báo 02/12/2026: "khóc rơm rớm nước mắt" không ra).
// Thứ tự: từ điển biểu cảm phổ biến -> Gemini dịch (khi agent bật)
// -> giữ nguyên văn.

import { geminiCall } from './gemini'
import { log } from '../logger'

/** Chuẩn hóa để khớp từ điển: thường hóa, bỏ dấu, đ -> d. */
export function normalizeVi(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim()
}

function hasVietnamese(text: string): boolean {
  return /[àáâãèéêìíòóôõùúýăđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(
    text
  )
}

/** Từ điển: khóa (đã bỏ dấu) -> mô tả tiếng Anh theo dấu hiệu vật lý. */
const VN_EXPRESSIONS: { keys: string[]; en: string }[] = [
  {
    keys: ['rom rom', 'sap khoc', 'muon khoc', 'ngan le', 'nuoc mat'],
    en: 'teary-eyed, eyes glistening with tears welling up, wet lower eyelids, lips slightly trembling, holding back tears',
  },
  {
    keys: ['khoc'],
    en: 'crying, tears streaming down the cheeks, reddened wet eyes, trembling lips, eyebrows raised in the middle',
  },
  {
    keys: ['cuoi ha ha', 'cuoi lon', 'cuoi pha', 'cuoi nga'],
    en: 'laughing out loud, mouth wide open, eyes crinkled shut with joy, head tilted slightly back',
  },
  {
    keys: ['cuoi mim', 'cuoi nhe', 'mim cuoi'],
    en: 'a gentle closed-lip smile, soft relaxed eyes',
  },
  {
    keys: ['cuoi tuoi', 'cuoi rang ro', 'cuoi toe'],
    en: 'a bright joyful smile showing teeth, eyes crinkled with happiness',
  },
  {
    keys: ['cuoi nham hiem', 'cuoi deo', 'cuoi gia'],
    en: 'a sly forced smile, lips stretched thin, eyes not smiling',
  },
  {
    keys: ['nhay mat', 'nham mat mot ben'],
    en: 'a playful wink, one eye closed, cheeky grin',
  },
  {
    keys: ['le luoi', 'the luoi'],
    en: 'playfully sticking the tongue out, mischievous grin',
  },
  {
    keys: ['chu moi', 'hon gio', 'moi chu'],
    en: 'pouting lips blowing a kiss toward the camera, playful eyes',
  },
  {
    keys: ['biu moi', 'dau moi', 'phung phiu'],
    en: 'a sulky pout, lower lip pushed out, eyebrows slightly furrowed',
  },
  {
    keys: ['can moi'],
    en: 'gently biting the lower lip, soft shy gaze',
  },
  {
    keys: ['gian', 'tuc', 'du du', 'cau may'],
    en: 'angry, furrowed brows, tight pressed lips, intense glare',
  },
  {
    keys: ['buon', 'u sau', 'sau tham'],
    en: 'sad, drooping eyelids, downturned lips, gaze lowered',
  },
  {
    keys: ['ngac nhien', 'bat ngo', 'sung sot'],
    en: 'surprised, eyebrows raised high, eyes wide, lips slightly parted',
  },
  {
    keys: ['ha hoc', 'ha mom', 'ngac nhien den ha'],
    en: 'mouth agape in amazement, wide eyes, raised eyebrows',
  },
  {
    keys: ['so hai', 'hoang so', 'so set'],
    en: 'scared, wide eyes, eyebrows raised and drawn together, mouth slightly open',
  },
  {
    keys: ['buon ngu', 'met moi', 'ngu gat'],
    en: 'sleepy, half-closed heavy eyelids, relaxed mouth',
  },
  {
    keys: ['ngap'],
    en: 'yawning, mouth wide open, eyes squeezed shut',
  },
  {
    keys: ['nguong', 'xau ho', 'do mat', 'e then'],
    en: 'a shy soft smile, eyes gently lowered, slight blush on the cheeks',
  },
  {
    keys: ['tu tin', 'tu hao'],
    en: 'a confident smirk, chin slightly lifted, steady direct gaze',
  },
  {
    keys: ['lanh lung', 'vo cam', 'tho o'],
    en: 'a cool indifferent expression, relaxed eyelids, neutral lips, detached gaze',
  },
  {
    keys: ['quyen ru', 'goi cam', 'sexy'],
    en: 'an alluring soft gaze, slightly parted lips, relaxed eyelids',
  },
  {
    keys: ['long lanh', 'mat sang', 'mat dep'],
    en: 'sparkling bright eyes, gentle happy smile',
  },
  {
    keys: ['nhin xa xam', 'xa xam', 'mo mang'],
    en: 'gazing wistfully into the distance, soft unfocused eyes, faint smile',
  },
  {
    keys: ['nham mat', 'thu gian', 'binh yen'],
    en: 'eyes gently closed, serene relaxed expression, soft lips',
  },
  {
    keys: ['nghiem tuc', 'diem tinh'],
    en: 'a serious calm neutral expression, steady gaze, relaxed lips',
  },
  {
    keys: ['boi roi', 'luong cuong', 'kho hieu'],
    en: 'confused, one eyebrow raised, lips pressed together, tilted head',
  },
  {
    keys: ['chan', 'chan nan', 'vo vi'],
    en: 'bored, flat expression, half-lidded eyes, slack lips',
  },
  {
    keys: ['tram ngam', 'suy nghi', 'dang nghi'],
    en: 'a thoughtful expression, lips gently pursed, gaze slightly away',
  },
  {
    keys: ['vui ve', 'hanh phuc', 'phan khoi'],
    en: 'a happy cheerful expression, bright eyes, warm open smile',
  },
  {
    keys: ['dau don', 'dau kho', 'nhan nho'],
    en: 'in pain, eyes squeezed shut, furrowed brows, grimacing lips',
  },
  {
    keys: ['kinh ngac', 'ngac nhien vui', 'wow'],
    en: 'amazed and delighted, wide sparkling eyes, open smiling mouth',
  },
]

/** Khớp từ điển theo cụm khóa dài nhất xuất hiện trong text. */
export function dictionaryExpressionEn(text: string): string | null {
  const norm = normalizeVi(text)
  let best: { len: number; en: string } | null = null
  for (const entry of VN_EXPRESSIONS) {
    for (const key of entry.keys) {
      if (norm.includes(key) && (!best || key.length > best.len)) {
        best = { len: key.length, en: entry.en }
      }
    }
  }
  return best?.en ?? null
}

/**
 * Biểu cảm tự thêm -> mô tả tiếng Anh cho prompt H3.
 * Text tiếng Anh giữ nguyên; tiếng Việt tra từ điển, không có thì
 * nhờ Gemini dịch (agent bật), lỗi thì giữ nguyên văn.
 */
export async function resolveExpressionEn(text: string): Promise<string> {
  const t = text.trim()
  if (!t) return t
  const dict = dictionaryExpressionEn(t)
  if (dict) return dict
  if (!hasVietnamese(t)) return t
  try {
    const r = await geminiCall([
      {
        text:
          'Translate this Vietnamese facial expression description into a short English phrase for an image generation prompt. ' +
          'Describe only visible facial cues: eyes, eyebrows, lips, cheeks, tears, gaze. ' +
          'Reply with the English phrase only, no explanation, no quotes.\n' +
          `Vietnamese: ${t}`,
      },
    ])
    const en = (r.text ?? '').trim().replace(/^["']|["']$/g, '')
    if (en) {
      log('info', `[edit] Đã dịch biểu cảm "${t}" -> "${en}"`)
      return en
    }
  } catch (e) {
    log(
      'warn',
      `[edit] Không dịch được biểu cảm "${t}" (${e instanceof Error ? e.message : String(e)}) — giữ nguyên văn`
    )
  }
  return t
}
