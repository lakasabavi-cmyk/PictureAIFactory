// Kích thước ảnh (tính năng 6, sửa 30/11 tối): chọn số MP 1–16.
// MP = mức Draft của workflow là Draft (chuẩn 2 MP từ 30/11/2026, trước
// đó là 1 MP), MP cao hơn là Full (tối đa = Full MP đọc từ file workflow,
// chuẩn 16 MP). Các mức Draft / Full đọc động từ file workflow đang dùng
// — không hard-code 1/16.

/** Các mức MP cho dropdown: số nguyên từ Draft tới Full tối đa. */
export function sizeOptions(
  draftMp?: number | null,
  fullMp?: number | null
): number[] {
  const d = Number.isFinite(draftMp)
    ? Math.max(1, Math.round(draftMp as number))
    : 1
  const f = Number.isFinite(fullMp) ? Math.round(fullMp as number) : 16
  const out: number[] = []
  for (let mp = d; mp <= Math.max(d, f); mp++) out.push(mp)
  return out
}

/** Nhãn 1 lựa chọn trong dropdown kích thước. */
export function sizeOptionLabel(
  mp: number,
  draftMp?: number | null,
  fullMp?: number | null
): string {
  const d = draftMp ?? 1
  const f = fullMp ?? 16
  if (mp <= d) return `${mp} MP — Draft (nháp)`
  if (mp >= f) return `${mp} MP — Full (Max)`
  return `${mp} MP — Full`
}

/** Tách tỉ lệ "w:h" từ chuỗi aspect của workflow, vd "3:4 (Portrait Standard)" → {w:3, h:4}. */
export function parseAspectRatio(
  aspect: string | null | undefined
): { w: number; h: number } | null {
  if (!aspect) return null
  const m = aspect.match(/(\d+)\s*:\s*(\d+)/)
  if (!m) return null
  const w = Number(m[1])
  const h = Number(m[2])
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0)
    return null
  return { w, h }
}

/**
 * Kích thước pixel (rộng × cao) của 1 ảnh theo số MP và tỉ lệ — cùng công
 * thức ResolutionSelector của workflow: MP tính theo MiP (MP × 1024 × 1024),
 * rồi làm tròn mỗi chiều về bội gần nhất của `multiple` (chuẩn 32).
 * Vd: 4 MP, 3:4 → 1760×2368; 16 MP, 3:4 → 3552×4736; 16 MP, 9:16 → 3072×5472.
 */
export function pixelsForMp(
  mp: number,
  aspect: string | null | undefined,
  multiple = 32
): { w: number; h: number } | null {
  const r = parseAspectRatio(aspect)
  if (!r || !Number.isFinite(mp) || mp <= 0) return null
  const target = mp * 1024 * 1024
  const roundTo = (v: number) =>
    Math.max(multiple, Math.round(v / multiple) * multiple)
  return {
    w: roundTo(Math.sqrt((target * r.w) / r.h)),
    h: roundTo(Math.sqrt((target * r.h) / r.w)),
  }
}

/** Dòng mô tả dưới dropdown, đổi theo kích thước + tỉ lệ đã chọn. */
export function sizeDescription(
  mp: number,
  draftMp?: number | null,
  fullMp?: number | null,
  aspect?: string | null
): string {
  const d = draftMp ?? 1
  const f = fullMp ?? 16
  const px = pixelsForMp(mp, aspect)
  const dims = px ? `${px.w}×${px.h} px — ` : ''
  if (mp <= d) {
    return `${dims}Bản nháp ${mp} MP — chạy nhanh nhất, chi tiết thấp, chỉ để duyệt bố cục, màu sắc và tư thế trước khi chạy Full. Lưu ý: đổi sang Full cùng seed vẫn ra ảnh khác, không phải cùng ảnh phóng to.`
  }
  if (mp <= 4)
    return `${dims}Full ${mp} MP — chi tiết vừa, chạy nhanh, hợp đăng mạng xã hội.`
  if (mp <= 8)
    return `${dims}Full ${mp} MP — chi tiết tốt, cân bằng giữa chất lượng và thời gian chạy. Workflow khuyên dùng 8 MP khi gắn nhiều ảnh tham chiếu để đỡ chậm.`
  if (mp < f)
    return `${dims}Full ${mp} MP — chi tiết cao, chạy lâu hơn, hợp ảnh cần crop lại hoặc in ấn.`
  return `${dims}Full tối đa ${mp} MP — chi tiết cao nhất, chạy lâu nhất.`
}
