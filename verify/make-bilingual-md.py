#!/usr/bin/env python3
"""Sinh NGON-NGU-SONG-NGU.md từ strings-extracted.json + translated-*.json.

Bảng song ngữ để Hung sửa cột English. Cột Tiếng Việt là khóa —
app sẽ sinh từ điển từ file này, nên không sửa cột Tiếng Việt.
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
items = json.load(open(os.path.join(ROOT, "verify/strings-extracted.json"), encoding="utf-8"))
for i in range(4):
    p = os.path.join(ROOT, f"verify/translated-{i}.json")
    if os.path.exists(p):
        m = json.load(open(p, encoding="utf-8"))
        for it in items:
            if not it["en"] and it["vi"] in m:
                it["en"] = m[it["vi"]]

missing = [it for it in items if not it["en"]]
print(f"Tổng {len(items)} chuỗi, còn thiếu bản dịch: {len(missing)}")
for it in missing[:10]:
    print("  THIẾU:", it["vi"][:70])


def esc(s: str) -> str:
    return s.replace("|", "\\|").replace("\n", " ")


GROUP_NOTES = {
    "1. Header & điều hướng": "Thanh trên cùng, tab, nút Giải phóng VRAM.",
    "2. Xưởng tạo ảnh": "Form tạo ảnh, danh sách Task, gallery, batch.",
    "3. Xưởng chỉnh sửa": "Tên/mô tả 23 công cụ, tham số, hàng đợi, kết quả, so sánh.",
    "4. Cài đặt": "API, General, Output, Sửa ảnh, Nhật ký, About.",
    "5. Chung (renderer)": "Chuỗi dùng chung: style/chủ đề, phân trang, định dạng...",
    "6. Hệ thống (main process)": "Lỗi, tiến trình, ghi chú job từ phía hệ thống — phần này trước đây luôn tiếng Việt kể cả khi chọn English.",
    "7. Nhật ký (log)": "Dòng ghi trong Nhật ký kỹ thuật. Anh quyết: dịch theo giao diện hay giữ tiếng Việt cố định.",
}

out = []
out.append("# Ngôn ngữ song ngữ — LAFDEV AI IMAGES TOOL")
out.append("")
out.append("File này là **nguồn sự thật duy nhất** cho ngôn ngữ giao diện.")
out.append("App sinh từ điển dịch trực tiếp từ bảng dưới đây.")
out.append("")
out.append("## Cách sửa")
out.append("")
out.append("- Anh sửa **cột English** theo ý mình. Cột Tiếng Việt là khóa tra cứu — **không sửa cột Tiếng Việt** (muốn đổi chữ tiếng Việt trong app thì ghi chú ở cột cuối, em sửa cả code lẫn file này).")
out.append("- `{0}`, `{1}`... là chỗ app chèn số/tên file — giữ nguyên, được đổi vị trí trong câu.")
out.append("- Chuỗi nào muốn giữ nguyên tiếng Việt cả khi chọn English thì ghi `GIỮ VI` ở cột Ghi chú.")
out.append("- Sửa xong báo em một câu, em sinh lại từ điển + nối vào app + kiểm chứng.")
out.append("")
out.append("## Kế hoạch xử lý dứt điểm phần ngôn ngữ")
out.append("")
out.append("1. **File này** — toàn bộ chuỗi hiển thị trong app (quét tự động từ code, gồm cả thông báo lỗi từ hệ thống mà bản 1.0.0 Beta chưa dịch).")
out.append("2. Anh duyệt/sửa cột English.")
out.append("3. Em sinh từ điển từ file này và nối **toàn bộ**: giao diện (renderer) + thông báo/lỗi/ghi chú job từ hệ thống (main process đọc `settings.language`). Không còn chuỗi tiếng Việt cứng nào lọt khi chọn English, trừ những dòng anh đánh dấu GIỮ VI.")
out.append("4. Thêm **script kiểm tra tự động**: quét code, chuỗi tiếng Việt mới nào chưa có trong file này sẽ báo lỗi ngay khi build — để ngôn ngữ không bao giờ lệch nữa.")
out.append("5. Kiểm chứng: chụp màn hình English toàn bộ màn hình chính + chạy lại 6 bộ test.")
out.append("")
out.append("Chuỗi đã là tiếng Anh sẵn trong app (Style, Seed, API, MP...) giữ nguyên, không nằm trong bảng.")
out.append("")

groups = []
for it in items:
    if it["group"] not in groups:
        groups.append(it["group"])
for g in sorted(groups):
    rows = [it for it in items if it["group"] == g]
    out.append(f"## {g} ({len(rows)} chuỗi)")
    out.append("")
    out.append(f"_{GROUP_NOTES.get(g, '')}_")
    out.append("")
    out.append("| # | Tiếng Việt | English | Vị trí | Ghi chú |")
    out.append("|---|---|---|---|---|")
    for idx, it in enumerate(rows, 1):
        out.append(
            f"| {idx} | {esc(it['vi'])} | {esc(it['en'])} | {it['file']}:{it['line']} | |"
        )
    out.append("")

dest = os.path.join(ROOT, "NGON-NGU-SONG-NGU.md")
open(dest, "w", encoding="utf-8").write("\n".join(out))
print("Đã ghi", dest)
