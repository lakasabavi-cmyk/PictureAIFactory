// Chủ đề ảnh (tính năng 8, chốt 19:08 30/11/2026): loại ảnh đang chụp —
// khác với "Chủ đề chung" của batch Theo chủ đề (tính năng 1, text tự do).
// Chủ đề KHÔNG đổi thư mục lưu (prefix vẫn theo Style — tính năng 7) và
// KHÔNG gắn hậu tố vào prompt. Tác dụng: ghi vào job + hiện trong meta,
// và đưa cho agent khi viết prompt (cùng với style) để viết đúng loại ảnh.
// Danh sách thật nằm trong settings (`AppSettings.topics`), file này chỉ là seed.
export type Topic = {
  name: string
  /** Mô tả chủ đề bằng tiếng Việt — agent đọc để viết prompt đúng loại ảnh. */
  description: string
}

/** Tên chủ đề tiếng Anh (dạng prompt chuẩn Hung chốt 01/12/2026: "a
 *  <chủ đề> image in <phong cách> style, <nội dung>") — dùng khi gửi
 *  cho agent thật (Gemini) và khi ghép mẫu cố định. */
export const TOPIC_EN: Record<string, string> = {
  'Chân dung': 'portrait',
  'Thể thao': 'sports',
  'Thời trang': 'fashion',
  'Nghệ thuật': 'art',
  'Sự kiện': 'event',
  'Phong cảnh': 'landscape',
  'Kiến trúc': 'architecture',
  'Nội Thất': 'interior',
  Macro: 'macro',
  'Sản phẩm': 'product',
  Poster: 'poster',
  'Ẩm thực': 'food',
  'Phóng sự': 'documentary',
}

export const TOPICS: Topic[] = [
  {
    name: 'Chân dung',
    description:
      'Chụp người: mặt, bán thân, toàn thân; biểu cảm, thần thái, ánh sáng chân dung.',
  },
  {
    name: 'Thể thao',
    description:
      'Vận động và hành động: chuyển động, năng lượng, mồ hôi, sân đấu, khoảnh khắc quyết định.',
  },
  {
    name: 'Thời trang',
    description:
      'Trang phục và phong cách: người mẫu, catwalk, studio, phụ kiện, xu hướng.',
  },
  {
    name: 'Nghệ thuật',
    description:
      'Sáng tạo và ý tưởng: thử nghiệm, bố cục phá cách, cảm xúc, chất liệu nghệ thuật.',
  },
  {
    name: 'Sự kiện',
    description:
      'Lễ hội, cưới hỏi, biểu diễn, đám đông, khoảnh khắc đáng nhớ của một dịp.',
  },
  {
    name: 'Phong cảnh',
    description:
      'Thiên nhiên: núi, biển, rừng, hoàng hôn, thời tiết, không gian rộng.',
  },
  {
    name: 'Kiến trúc',
    description:
      'Nhà và công trình: đường nét, hình khối, vật liệu, không gian, ánh sáng kiến trúc.',
  },
  {
    name: 'Nội Thất',
    description:
      'Không gian trong nhà: phòng, đồ nội thất, cách bài trí, ánh sáng nội thất.',
  },
  {
    name: 'Macro',
    description:
      'Cận cảnh cực gần: chi tiết nhỏ, côn trùng, giọt nước, kết cấu bề mặt.',
  },
  {
    name: 'Sản phẩm',
    description:
      'Hàng hóa: chụp quảng cáo, nền sạch, sản phẩm nổi bật, ánh sáng thương mại.',
  },
  {
    name: 'Poster',
    description:
      'Thiết kế áp phích: bố cục đồ họa, chữ, thông điệp, màu sắc ấn tượng.',
  },
  {
    name: 'Ẩm thực',
    description:
      'Món ăn và đồ uống: bàn ăn, hơi nóng, màu sắc hấp dẫn, cảm giác ngon miệng.',
  },
  {
    name: 'Phóng sự',
    description:
      'Đời thường kể chuyện: khoảnh khắc thật, không dàn dựng, con người và cuộc sống.',
  },
]

export const DEFAULT_TOPIC = 'Chân dung'

export function topicDescription(
  name: string,
  topics: Topic[] = TOPICS
): string {
  return topics.find((t) => t.name === name)?.description ?? ''
}
