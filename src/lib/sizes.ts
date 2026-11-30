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

/** Dòng mô tả dưới dropdown, đổi theo kích thước đã chọn. */
export function sizeDescription(
  mp: number,
  draftMp?: number | null,
  fullMp?: number | null
): string {
  const d = draftMp ?? 1
  const f = fullMp ?? 16
  if (mp <= d) {
    return `Bản nháp ${mp} MP — chạy nhanh nhất, chi tiết thấp, chỉ để duyệt bố cục, màu sắc và tư thế trước khi chạy Full. Lưu ý: đổi sang Full cùng seed vẫn ra ảnh khác, không phải cùng ảnh phóng to.`
  }
  if (mp <= 4)
    return `Full ${mp} MP — chi tiết vừa, chạy nhanh, hợp đăng mạng xã hội.`
  if (mp <= 8)
    return `Full ${mp} MP — chi tiết tốt, cân bằng giữa chất lượng và thời gian chạy. Workflow khuyên dùng 8 MP khi gắn nhiều ảnh tham chiếu để đỡ chậm.`
  if (mp < f)
    return `Full ${mp} MP — chi tiết cao, chạy lâu hơn, hợp ảnh cần crop lại hoặc in ấn.`
  return `Full tối đa ${mp} MP — chi tiết cao nhất, chạy lâu nhất.`
}
