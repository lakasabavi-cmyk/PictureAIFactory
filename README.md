# LAFDEV AI IMAGES TOOL — v1.0.1 Beta

Local app use ComfyUI, MiniMax H3, Qwen-Image, Gemini API, BiRefNet, YuNet, Real-ESRGAN, FFmpeg, ONNX Runtime, Electron + React + Vite + Tailwind + TypeScript.

Mở app, gõ ý tưởng/prompt, bấm Tạo ảnh, khỏi mở ComfyUI bấm tay từng node. Giao diện học theo app Xưởng Ảnh Krea 2 (header + 3 cột Task | Form | Gallery), tính năng làm theo danh sách đã chốt trong `TINH-NANG-v01.md`.

Repo GitHub: **https://github.com/lakasabavi-cmyk/PictureAIFactory**

## Chạy

```bash
npm install
npm run dev      # chạy dev (Vite :5173 + Electron)
npm run build    # build app + main + preload
npm run dist     # build + đóng gói Windows installer (electron-builder)
```

## Cần có trước

- **ComfyUI đang chạy** trên máy, mặc định `http://127.0.0.1:8188` (đổi trong Cài đặt nếu khác cổng).
- Workflow ảnh H3: file `workflows/minimax_h3_image_8gb_vram_original.json` đi kèm app (39 node, single-pass, không facepass — file thật Hung gửi 30/11/2026; file cũ `workflows/h3-image-v8.json` vẫn giữ trong thư mục làm bản cũ). App đọc file graph JSON, chuyển sang API format bằng `/object_info`, rồi override khi submit:
  - Prompt → node 10 `PrimitiveStringMultiline` "PROMPT"
  - Seed → node 35 `RandomNoise` "Seed" (kèm control "fixed")
  - Picture 1 → node 41 `LoadImage` "Picture 1 (the one to edit)" (upload trước qua `/upload/image`)
  - Ảnh tham chiếu (tính năng 9): tối đa 10 ảnh, xếp vào slot Picture 1–10 theo thứ tự từ 1 trở lên; upload N ảnh thì N slot chạy, 10−N slot còn lại bypass
  - Tỉ lệ → node 24 `ResolutionSelector` "ASPECT RATIO"
  - Kích thước → chọn số MP 2–16: mức Draft đọc từ workflow (chuẩn 2 MP), cao hơn là Full (tối đa 16 MP); dưới dropdown hiện kích thước pixel; mặc định 16 MP
- App **không sửa file workflow** — chỉ override các chỗ trên khi submit. Converter loại node muted (mode 2: chuỗi upsampler 12–17) và bypassed (mode 4: Picture 2–10 khi không chọn) khỏi payload; slot Picture chỉ đưa trở lại khi người dùng đã chọn ảnh cho slot đó. Map widget theo đúng thứ tự spec — input dạng widget đã link vẫn chiếm 1 slot `widgets_values` (để node 24 ResolutionSelector nhận đúng `multiple=32`, không lấy nhầm giá trị stale của megapixels).

## Tính năng v0.1 (đã chốt — xem `TINH-NANG-v01.md`)

1. **Form + batch treo máy + giải phóng tài nguyên:** Style (preset prompt), tỉ lệ, ý tưởng/prompt, Seed, nút Tạo ảnh; batch chế độ "Theo chủ đề" (chủ đề chung + số lượng 1–40, seed +1 mỗi ảnh); app tự giải phóng VRAM (`POST /free`) trước/sau batch, chặn máy ngủ trong lúc batch chạy; nút "Giải phóng VRAM" bấm tay ở header. **Ảnh tham chiếu (tính năng 9):** nút "Ảnh tham chiếu" mở khung upload 10 ô đúng 10 slot Picture 1–10 — ô 1 là ảnh để edit (nhận diện), ô 2–10 tham chiếu thêm; ảnh xếp theo thứ tự từ Picture 1 trở lên, xóa ảnh thì các ảnh sau dồn lên, upload N ảnh thì N slot chạy, 10−N slot còn lại bypass; job lưu danh sách ảnh để Tạo lại dùng lại (không upload lại), viewer hiện danh sách ảnh.
2. **Gallery kèm prompt + Tạo lại:** ảnh xong sang cột phải kèm đủ prompt/seed/tỉ lệ/style; bấm "Tạo lại" chạy 1 tác vụ đơn với seed random mới, xong mở popup compare cũ/mới (Lưu ảnh mới ghi đè / Hủy giữ ảnh cũ / Tạo lại thay seed — file bị loại vào Recycle Bin, cần đặt thư mục output trong Cài đặt). Ảnh batch không popup.
3. **Nút chọn agent** ở header (chỗ pill "ComfyUI Online"): v0.1 chỉ có Off / Gemini. Off thì tắt checkbox AI + nút sao; Gemini thì bật nhưng v0.1 chưa gọi API thật (nhập key ở Cài đặt làm sau). Về sau agent còn render ảnh qua API thay local khi không tiện PC (cần model tạo ảnh).
4. **Nút sao "sử dụng AI":** icon sao dưới ô ý tưởng, tooltip "sử dụng AI" — agent viết prompt đầy đủ từ Style đã chọn + prompt đơn giản, ghi vào ô prompt (không tự submit). Chưa có API key thì báo rõ, không bịa prompt.
5. **Tạo batch prompt:** thay nút "+ Thêm ô nhập prompt nữa" — mở khung nhập nhiều dòng, mỗi dòng là 1 prompt riêng = 1 tác vụ riêng trong hàng đợi, dòng trống bỏ qua.
- **Bố cục:** y như Krea 2 (header trên + 3 cột), chỉ khác tính năng. 2 tab Xưởng Edit / Tách nền để mờ "sắp có" (v0.3). Không có nút Sửa mặt / 4K ở v0.1.
- **Style preset** mặc định: 9 style (Realistic, Vintage, Monochrome, Anime, Surrealism, Canvas, Sketch, 3D, Cyberpunk — "All" chỉ là chip lọc "Tất cả" trên gallery). Mỗi style có tên + thư mục lưu ảnh (`h3_image/<thư-mục>`) + hậu tố prompt + mô tả tiếng Việt cho agent viết prompt; sửa/thêm trong Cài đặt → mục Style. Seed mặc định nằm trong `src/lib/styles.ts`.
- **Chủ đề ảnh** (dropdown ngay dưới Style, mặc định Chân dung): 13 chủ đề (Chân dung, Thể thao, Thời trang, Nghệ thuật, Sự kiện, Phong cảnh, Kiến trúc, Nội Thất, Macro, Sản phẩm, Poster, Ẩm thực, Phóng sự), mỗi chủ đề có mô tả tiếng Việt cho agent. Chủ đề ghi vào job + hiện trong meta, đưa cho agent cùng với style — không đổi thư mục lưu, không gắn hậu tố prompt; sửa/thêm trong Cài đặt → mục Chủ đề. Khác với ô "Chủ đề chung" (text tự do) của batch Theo chủ đề.

## Lưu ý

- **Không chạy ComfyUI + VideoAI Studio cùng lúc** (card 8GB).
- Ảnh lưu ở thư mục output của ComfyUI; app không copy ảnh về máy riêng. Đặt thư mục output trong Cài đặt để dùng "Mở thư mục" và đưa file loại vào Recycle Bin.
- Job lưu trong `jobs.json` (userData) nên tắt app mở lại vẫn thấy task/gallery; job "Tạo lại" đang chờ so sánh thì mở app lại popup compare tự mở lại.
- Nhật ký: app ghi log vào `userData/logs/app.log` (khởi động, submit, job xong/lỗi, giải phóng VRAM, lỗi ComfyUI đầy đủ gồm `node_errors`) — xem trong Cài đặt → mục "Nhật ký (log)" (đường dẫn + nút Mở file log / Làm mới / Xóa log); file > 1 MB tự xoay thành `app.log.1`.
- `npm run dev` chạy Vite + Electron; bản đóng gói load file local, không cần server dev.

## Đẩy code (quy tắc git)

- **Không đẩy `package-lock.json`.** Bump version chỉ sửa `package.json`.
- Đẩy lẻ tẻ khi cần edit là bình thường, nhưng gom đủ thay đổi rồi đẩy **1 lần mỗi lượt** để số lần accept là ít nhất có thể (đã kiểm tra: không có chế độ accept 1 lần cho 1 repo — mỗi lệnh push qua connector GitHub đều xin approval mới).
- Chỉ đẩy sau khi build + kiểm chứng pass, và báo cáo trước khi đẩy.

## v1.0.1 Beta (02/12/2026)

- **Ngôn ngữ dứt điểm**: toàn bộ 907 chuỗi hiển thị (giao diện + thông báo/lỗi/ghi chú từ hệ thống + nhật ký) dịch theo Cài đặt → General → Language. Nguồn sự thật duy nhất là `NGON-NGU-SONG-NGU.md` — sửa cột English trong file đó rồi chạy `python3 verify/md-to-i18n.py` để sinh lại từ điển. `npm run check:i18n` kiểm tra chuỗi mới chưa có bản dịch.
- Tab sửa ảnh đổi tên hiển thị thành **Xưởng sửa ảnh**.

## v1.0.0 Beta (02/12/2026)

- **Xưởng tạo ảnh**: prompt tiếng Việt được Agent (Gemini) dịch sang
  tiếng Anh giàu chi tiết trước khi gửi H3; ảnh tham chiếu Picture
  1–10; toàn thân người mặc định 16MP (dưới 16MP app nhắc rõ); kho
  close-up tự gắn tham chiếu cho prompt toàn thân; batch + gallery
  phân trang 30 ảnh/trang; đo thời gian render từng job.
- **Xưởng chỉnh sửa — 23 công cụ**: Phục hồi ảnh cũ (Qwen-Image-2.1),
  Sửa prompt, Xóa vật thể, Thay vùng, Mở rộng, Khử nhiễu & Nâng nét,
  Upscale (Lanczos/ESRGAN), Hậu kỳ chân dung, Xóa nền (BiRefNet),
  Đổi nền (ảnh hoặc prompt H3 tạo nền), Cân bằng sáng & màu,
  Preset/LUT, Ánh sáng, Biểu cảm (chọn tự do + tự thêm, tiếng Việt
  tự dịch), Phong cách, Cắt & căn thẳng, Xóa watermark, Chèn logo,
  Nén & định dạng, Ghép ảnh (chọn số ảnh 2–9, 80 mẫu khung dọc/ngang),
  Thay trang phục (ảnh mẫu hoặc mô tả), Đổi mặt/Face swap (ArcFace +
  INSwapper chạy local, ghép 1 hoặc mọi khuôn mặt, hàng loạt được),
  Mô tả ảnh (Gemini).
- **Ngôn ngữ giao diện**: Cài đặt → General → Language: Tiếng Việt /
  English (áp dụng ngay sau khi lưu; một số thông báo chi tiết vẫn
  tiếng Việt).
- Mọi prompt chứa tiếng Việt ở mọi tool đều qua Agent chuyển ngữ
  giàu chi tiết (từ điển cụm ngắn → Gemini → nguyên văn khi agent
  tắt); token dịch được cộng vào bộ đếm token trong Cài đặt.
