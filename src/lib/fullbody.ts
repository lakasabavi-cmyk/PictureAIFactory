// Nhận diện prompt "full body của người" — dùng chung cho main process
// (tự gắn ảnh close-up từ kho) và form Xưởng tạo ảnh (cảnh báo 16MP).
// Quy tắc (Hung chốt 02/12/2026): có tín hiệu người thì là người (kể cả
// prompt có động vật đi kèm, vd người dắt chó); có tín hiệu động vật mà
// không có tín hiệu người thì không phải người; chủ đề rõ ràng không
// phải người mà prompt không nhắc người cũng không phải người.

export const FULL_BODY_RE =
  /full[-\s]?body|full[-\s]?length|head[-\s]to[-\s]toe|toàn\s*thân/i

export const HUMAN_RE =
  /\b(woman|women|man|men|girl|boy|lady|ladies|gentleman|person|people|model|female|male|she|her|he|his|bride|groom|dancer|singer|athlete|cyclist|runner|swimmer|mother|father|daughter|son|sister|brother|queen|princess|actress|actor|human)\b|người|phụ nữ|cô gái|chàng trai|đàn ông|đàn bà|thiếu nữ|thiếu niên|cô ấy|anh ấy|em gái|chị gái|người mẫu|nhân vật|cô dâu|chú rể|vũ công|ca sĩ|vận động viên/i

export const ANIMAL_RE =
  /\b(dog|puppy|cat|kitten|horse|pony|bird|fish|lion|tiger|elephant|bear|wolf|fox|deer|rabbit|monkey|panda|cow|pig|sheep|goat|duck|chicken|animal|animals|pet|wildlife|butterfly|snake|frog|turtle|eagle|owl|penguin|giraffe|zebra|kangaroo|dolphin|whale|shark|bee|ant|spider|crab|shrimp|buffalo|donkey|camel|llama|alpaca|squirrel|mouse|rat|bat|crocodile|hippo|rhino|leopard|cheetah|jaguar|otter|beaver|raccoon|koala|sloth|peacock|flamingo|swan|goose|pigeon|parrot|hamster|ferret|hedgehog)\b|chó|cún|mèo|ngựa|chim|cá|sư tử|hổ|voi|gấu|sói|cáo|hươu|nai|thỏ|khỉ|bò|lợn|heo|cừu|dê|vịt|gà|động vật|thú cưng|thú|bướm|rắn|ếch|rùa|đại bàng|cú|chim cánh cụt|ngựa vằn|cá heo|cá voi|cá mập|ong|kiến|nhện|cua|tôm|trâu|lừa|lạc đà|sóc|chuột|dơi|cá sấu|hà mã|tê giác|báo|thiên nga|ngỗng|bồ câu|vẹt|nhím/i

export const NON_HUMAN_TOPICS = new Set([
  'Phong cảnh',
  'Kiến trúc',
  'Nội Thất',
  'Macro',
  'Sản phẩm',
  'Ẩm thực',
])

/** Prompt có phải full body của người không (theo quy tắc trên). */
export function isHumanFullBody(prompt: string, topic?: string): boolean {
  const text = prompt ?? ''
  if (!FULL_BODY_RE.test(text)) return false
  const hasHuman = HUMAN_RE.test(text)
  const hasAnimal = ANIMAL_RE.test(text)
  if (hasAnimal && !hasHuman) return false
  if (NON_HUMAN_TOPICS.has(topic ?? '') && !hasHuman) return false
  return true
}

/** Câu cảnh báo khi tạo ảnh fullbody người mà kích thước dưới 16MP
 *  (Hung chốt 02/12/2026 — ảnh toàn thân H3 rõ nét bắt buộc 16MP +
 *  ảnh tham chiếu). */
export const FULLBODY_16MP_NOTICE =
  'Để tạo ảnh fullbody rõ nét bắt buộc phải thiết lập kích thước 16MP'
