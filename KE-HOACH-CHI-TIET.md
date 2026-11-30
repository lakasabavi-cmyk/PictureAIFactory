# KẾ HOẠCH CHI TIẾT — Project Auto Ảnh + Video
## App v0.1: Xưởng Ảnh H3 (desktop, nối ComfyUI)

- Ngày viết: 30/11/2026
- Trạng thái: **CHỜ HUNG SỬA / DUYỆT — chưa build tiếp.** Anh sửa thẳng trong file này rồi báo em, em mới bắt tay làm app.
- File context: `CONTEXT.md` (cùng thư mục). Video gốc: `~/workspace/user/media_library/video/37/3740fc04d8c4b479933a902e8ee272cffdaa1e7ed712e2430811e982615afc30.mp4` (80s, 1280×720).
- Cách làm việc: theo skill `shared_repo_desktop_app_build` — chốt cơ chế trước khi build, kiểm chứng bằng chạy thật trên máy em trước khi push, giao anh đúng số commit + bước pull/chạy.

---

## 0. Tóm tắt một đoạn

Làm app desktop **Xưởng Ảnh H3** kiểu VideoAI Studio (Electron + React + TS + Vite), chạy trên máy Hung, nối ComfyUI local (127.0.0.1:8188), dùng workflow ảnh H3 v8 của anh. Giao diện học theo app **Xưởng Ảnh Krea 2** trong video Hung gửi: 3 cột (Danh sách Task | Form tạo ảnh | Gallery), lọc theo style, xem ảnh lớn có kính lúp soi, tạo hàng loạt tới 40 ảnh. **v0.1 chỉ làm ảnh.** Phần video (tên project là Auto Ảnh + Video) làm ở v0.2: lấy ảnh đã tạo làm first frame → chạy workflow video H3, nút "Đã gửi H3!" trong viewer chính là cầu nối đó.

## 0b. Những điểm cần anh sửa / quyết (đọc mục này trước)

Anh sửa trực tiếp từng dòng dưới đây, hoặc chỉ cần nhắn "duyệt hết" / "sửa điểm số…".

1. **Phạm vi v0.1 = chỉ ảnh, 2 tab Edit / Tách nền (RMBG) để đó chưa bấm được.** Đề xuất của em: để 2 tab hiện nhưng mờ + chữ "sắp có", vì video không hề quay cảnh dùng 2 tab này (chỉ thấy tên tab), làm vội sẽ đoán mò. Anh muốn làm luôn tab nào thì ghi vào đây.
2. **"Style" trong app H3 nghĩa là gì? — ĐÃ CHỐT 18:50 ngày 30/11 (tính năng 7):** Style = **preset prompt** (hậu tố prompt mẫu) + tag lọc gallery + **thư mục lưu ảnh** — prefix lưu ảnh dựa theo style, mỗi style là 1 thư mục riêng (`h3_image/<thư-mục-style>`). Danh sách style **sửa/thêm được trong Cài đặt** (tên, thư mục, hậu tố prompt, mô tả tiếng Việt cho agent). **Danh sách gốc (Hung chốt 18:58): All / Realistic / Vintage / Monochrome / Anime / Surrealism / Canvas / Sketch / 3D / Cyberpunk** — 9 style thật (All chỉ là chip lọc "Tất cả"), mặc định mở app là Realistic; 6 preset cũ do assistant tự đặt (Chân dung 85mm…) bỏ hẳn.
3. **"Sửa mặt" trong card/viewer: ẨN ở v0.1.** Lý do: workflow v8 đã bỏ nhánh facepass (mặt mosaic), chưa có workflow sửa mặt nào để gọi. Muốn có thì phải quyết workflow facefix trước. Đề xuất: ẩn nút này tới khi có workflow. Anh muốn giữ nút mà map sang "Tạo lại" thì nói.
4. **Nút "⚡4K" (upscale): làm ở v0.1 hay để v0.2?** Đề xuất của em: để v0.2, vì vừa xong buổi test upscaler hôm nay còn dở (x2plus không chạy, x4 chạy lệch scale) — chưa có model upscale nào chốt. v0.1 chỉ lưu ảnh gốc H3 ra.
5. **Batch tối đa 40 ảnh/lần** (đúng số trong video). Chế độ batch đã thấy trong screenshot Hung gửi 17:56 ngày 30/11: `Theo chủ đề` — nhập 1 chủ đề chung + số lượng 1–40 → app tạo N job (seed +1 mỗi ảnh). Lưu ý: ảnh H3 trong video chạy ~109–151 giây/ảnh, 40 ảnh = 1,5–2 giờ chạy nền, app xếp hàng đợi chứ không chạy song song (máy 8GB VRAM). Anh ok số 40 thì giữ, muốn hạ xuống (vd 10) thì ghi.
6. **"Hỏi Gemini" (nút trên header): KHÔNG làm nút riêng — gộp vào nút chọn agent (tính năng 3, Hung chốt 18:15 ngày 30/11).** Nút ở chỗ pill "ComfyUI Online" thành nút chọn agent (v0.1 chỉ có Off / Gemini). Chọn Gemini thì checkbox AI trong form được bật; **v0.1 chưa gọi API thật** (nhập key ở Cài đặt làm sau), tạm ghép prompt theo mẫu cố định. Danh sách agent + API làm sau trong Cài đặt.
7. **"Vẽ phác thảo bố cục": để v0.2.** Đây là sketch → ControlNet, cần workflow riêng, video cũng không quay cảnh dùng nó.
8. **Tên repo GitHub: `PictureAIFactory` — Hung ĐÃ TẠO 18:34 ngày 30/11** (dưới `lakasabavi-cmyk`, thay cho tên `XuongAnhH3` đề xuất trước đó). App hiển thị vẫn giữ "Xưởng Ảnh H3", tên project chung là "Auto Ảnh + Video". (Chưa kiểm chứng repo qua CLI vì gh chưa đăng nhập trên máy này — sẽ rõ lúc đẩy code, đẩy lỗi thì báo anh.)
9. **"Nhờ AI viết prompt từ ý tưởng": v0.1 chạy KHÔNG có AI thật.** Ô ý tưởng + ô prompt vẫn có đủ, nhưng khi tick thì app chỉ ghép ý tưởng vào prompt theo mẫu cố định (chưa gọi Gemini). Nối Gemini thật ở v0.2. Anh ok thì giữ, không ok thì bỏ tick này ở v0.1.

---

## 1. Video gốc đã đọc được gì (bằng chứng)

Đã đọc: 80 frame trích 1fps (`research/frames/f001–f080.png`) + 4 contact sheet + xem kỹ full-res f015, f045. Gemini phân tích độc lập 1 lượt ở chat cũ, kết luận trùng khớp (tên app, 3 cột, batch, viewer). Không đọc được caption/bình luận bài gốc vì Facebook báo mật khẩu lưu sẵn không đúng (17:31 ngày 30/11) — nên **không có link tải / giá** của app Krea 2, và cũng không cần: mình làm lại từ đầu theo giao diện, không copy code của họ.

### 1.1. Khung app (f045, f015)

- Chạy trong tab trình duyệt, địa chỉ `127.0.0.1:8188` (đúng cổng ComfyUI), tiêu đề tab "Xưởng Ảnh Krea 2 — Localhost".
- Header: `CPU 0% | RAM 12.7/31.9G | VRAM 1.1/12G | 130% | 100% | ComfyUI Online` + nút "Hỏi Gemini".
- 3 tab trên cùng: `Xưởng tạo ảnh` | `Xưởng Edit / Chỉnh sửa` | `Xưởng Tách nền (RMBG)`.
- Theme tối, nền đen/xanh đậm, nút chính xanh dương. Bố cục 3 cột: trái hẹp (Task), giữa hẹp (Form), phải rộng (Gallery 3 ảnh/hàng).
- Video **chủ yếu khoe ảnh đã tạo sẵn**, không quay cảnh đang gen: không thấy quá trình submit, không thấy tab Edit/RMBG mở ra, không thấy bấm "Hỏi Gemini". Mọi mô tả về 3 chỗ đó trong bản này đều ghi là "chưa thấy, để phase sau".

### 1.2. Form tạo ảnh (cột giữa, đọc nguyên văn từ f045)

- `Style` — dropdown, đang chọn `Anime Mix`.
- `Tỉ lệ ảnh` — dropdown, đang chọn `16:9 (Widescreen)`.
- Checkbox `Nhờ AI viết prompt từ ý tưởng` (đang tick).
- `Ý tưởng cho AI (dùng khi bật công tắc trên)` — text: "cô gái ngồi ở bến xe bus, một con bướm đang đậu trên tay, trời đang mưa."
- `Prompt tự viết / Prompt bổ sung (tiếng Anh, dùng khi tắt AI)` — text: "Nhập prompt đầy đủ (hoặc dán prompt từ ảnh đã tạo)."
- Nút `+ Thêm ô nhập prompt nữa (chạy nhiều prompt)`.
- Nút "Ảnh tham chiếu" (tính năng 9, thay checkbox "Dùng ảnh tham chiếu"): bấm mở khung upload — lúc đầu chỉ hiện 1 ô trống (Picture 1), đã upload ít nhất 1 ảnh thì hiện nút + để thêm ảnh khác, tối đa 10 ô đúng 10 slot Picture 1–10; ô 1 là ảnh để edit (nhận diện), ô 2–10 tham chiếu thêm. + nút `Vẽ phác thảo bố cục`.
- `Seed` = `658144` + nút `Ngẫu nhiên`.
- Nút xanh `Tạo ảnh`.
- Mục `Tạo hàng loạt (Batch)` + nút `Rút gọn`, dưới có `Chế độ` (dropdown, bị che).

### 1.3. Danh sách Task (cột trái)

- Từng dòng: `<style> • <tỉ lệ|Edit>` + trạng thái `Xong` (xanh) / `Đã hủy` (đỏ). Ví dụ thấy trong video: `H3 Edit/H3 Image - 16:9 — Đã hủy`, `rmbg - Alpha — Xong`, `Anime Mix - 16:9 — Xong`, `H3 Image - 9:16 — Xong`.
- Task có cả loại Edit và rmbg, tức app gốc chung một hàng đợi cho cả 3 xưởng.

### 1.4. Gallery + lọc (cột phải)

- Chip lọc: `Tất cả | Anime Mix | Mecha_LinhThu_LinhThe | Thủy mặc | Fantasy Art | H3 Image | Niji Sweet Spot | Anime in real` + nút `Hiển tất cả prompt` góc phải.
- Card ảnh: badge style góc trên (vd `Fantasy Art`), ảnh, dòng meta `16:9 • Seed 12345 • 160s`, hàng nút `Hiện prompt | Copy | Tạo lại | Sửa mặt`, hàng 2: `⚡4K | mở thư mục | xóa`.
- Thời gian chạy thật trong video: `151.6s – 151.8s` / ảnh (ghi trên card Fantasy Art). Tức 1 ảnh H3/Krea ~2,5 phút.

### 1.5. Viewer (lightbox, f015)

- Bấm ảnh mở viewer: ảnh lớn giữa màn, nền mờ phía sau.
- Kính lúp soi chi tiết: vòng tròn phóng đại theo chuột (thấy rõ ở f015, vòng tròn trên vai nhân vật).
- Toolbar dưới: `Soi ảnh | 1.5x | Tạo lại | Sửa mặt | ⚡4K | Edit / Sửa ảnh | Tách nền | Đã gửi H3! | Thư mục | Xóa | [dropdown đổi style: Mecha_LinhThu_LinhThe…] | Đóng`.
- Meta dưới ảnh: `Style: Anime Mix • 16:9 (Widescreen) • Seed: 595711 • 2026-11-30 11:48:50`.
- Nút `Đã gửi H3!` chứng tỏ app gốc có luồng đưa ảnh sang H3 (video) — đây chính là cầu nối sang phần Video của project mình (v0.2).

---

## 2. Mục tiêu & phạm vi

### Mục tiêu

Một app desktop duy nhất để **tạo ảnh H3 rồi đưa ảnh đó làm video H3**, không phải mở ComfyUI bấm tay từng node nữa. Mở app → gõ ý tưởng/prompt → bấm Tạo ảnh → ảnh xong hiện trong gallery → bấm "Đã gửi H3!" → sang xưởng video.

### Phạm vi theo phase

| Phase | Việc | Kết quả giao |
|---|---|---|
| **v0.1** | Xưởng Ảnh H3: form + task + gallery + viewer + settings, nối ComfyUI, workflow ảnh v8 | App chạy được trên máy Hung, tạo ảnh H3 thật |
| **v0.2** | Xưởng Video H3: nhận ảnh từ viewer ("Đã gửi H3!"), form prompt video, workflow video H3 hiện hành (`10eros_audio_refmod_goc_facefix` v3), nối clip 8s bằng last frame; **app tự bật/tắt server ComfyUI chạy ngầm** (spawn process, không cần mở giao diện ComfyUI — Hung hỏi 19:58 ngày 30/11; **Hung chốt 20:01: khi dev thì vẫn mở UI để theo dõi lỗi, bản hoàn thiện (đóng gói) server chạy ngầm, đóng/tắt theo app**) | Tạo video từ ảnh đã tạo |
| **v0.3** | Auto: "Hỏi Gemini" viết prompt từ ý tưởng (connector Gemini có sẵn), batch nhiều prompt, upscale 4K (model nào chốt sau buổi test 30/11), tab Edit + RMBG, **render qua API thay local** (agent render + model ảnh, dùng khi không tiện PC — Hung chốt 18:18 ngày 30/11) | Pipeline gần như tự động |

Không làm ở bất kỳ phase nào: bán hàng, đăng bài tự động, cloud render. App chỉ chạy local trên máy Hung.

---

## 3. Kiến trúc (đã viết dở v0.1 — xem §5 để biết chỗ nào lỗi)

- **Stack:** Electron 27 + React 18 + Vite 5 + Tailwind (giống hệt VideoAI Studio / RoboCleaner, cùng cách pull code qua GitHub Desktop).
- **ComfyUI:** gọi HTTP API, không nhúng ComfyUI vào app. Dùng: `GET /system_stats` (CPU/RAM/VRAM + nhiệt độ GPU qua `nvidia-smi` ở main process + ComfyUI Online), `GET /queue`, `GET /history`, `POST /prompt`, `POST /upload/image` (Picture 1), `GET /view` (lấy ảnh), `POST /interrupt`, `POST /queue {clear:true}`, **`POST /free` `{"unload_models": true, "free_memory": true}` (giải phóng VRAM/RAM — đúng endpoint nút "Free model and node cache" của ComfyUI, đã kiểm chứng 30/11)**.
- **Treo máy qua đêm:** job lưu trong `jobs.json` nên tắt app mở lại vẫn thấy; Electron `powerSaveBlocker` (`prevent-display-sleep`) chặn Windows ngủ trong lúc batch chạy, hết batch thì thả.
- **Workflow:** file `workflows/minimax_h3_image_8gb_vram_original.json` đi kèm app (39 node, single-pass, không facepass — file thật Hung gửi 30/11/2026; file cũ `workflows/h3-image-v8.json` giữ lại làm bản cũ). App đọc file graph JSON → chuyển sang API format bằng `/object_info` (code converter đã xong trong `electron/main/comfy.ts`, không phụ thuộc tay).
- **Override khi submit** (tự detect theo type + title, chạy được cả bản workflow khác):
  - Prompt → node 10 `PrimitiveStringMultiline` "PROMPT"
  - Seed → node 35 `RandomNoise` "Seed" (kèm control "fixed")
  - Picture 1 → node 41 `LoadImage` "Picture 1 (the one to edit)" — upload trước qua `/upload/image`
  - Tỉ lệ → node 24 `ResolutionSelector` "ASPECT RATIO"
  - Kích thước → chọn số MP 1–16 (tính năng 6, sửa tối 30/11): 1 MP = Draft (node 20 = False + node 21 "Draft megapixels" = 1), 2–16 MP = Full (node 20 = True + node 22 "Full megapixels" = số MP, tối đa 16); mặc định 16 MP
  - Picture 2–10 (node 42–50, mode 4 bypassed trong file workflow): tính năng 9 — upload N ảnh thì N slot chạy (lấp đầy từ Picture 1 trở lên), slot trống bypass, không dùng ảnh cũ trong file.
- **Job store:** `jobs.json` trong userData — task list + gallery sống qua lần tắt app, không phụ thuộc history ComfyUI (history hay bị trim). Giữ tối đa 200 job.
- **IPC (main ↔ renderer):** `app:info`, `settings:get/update`, `comfy:status`, `comfy:detectNodes`, `jobs:get/refresh/remove/clearFinished`, `comfy:submit/interrupt/clearQueue/historyOne`, dialog chọn ảnh/workflow/thư mục, `file:download`, `file:openPath`.
- **Layout app (Hung chốt 18:08 ngày 30/11): làm y bố cục Krea 2 — header trên cùng + 3 cột (Task | Form | Gallery), chỉ khác tính năng.** `App.tsx` hiện dùng sidebar trái kiểu VideoAI Studio → sửa thành header trên như Krea 2; Cài đặt mở từ header thay vì mục sidebar. Xưởng Video sau này thêm làm 1 tab trên header, không đập layout.
- **Luật repo (như VideoAI Studio/RoboCleaner):** TUYỆT ĐỐI không đẩy `package-lock.json`; không đẩy file nhị phân qua snapshot — icon nhúng base64 trong `scripts/generate-assets.mjs` (đã làm xong). Bump version chỉ sửa `package.json`.
- **RAM/GPU:** học vụ RoboCleaner v0.5.1 — `app.disableHardwareAcceleration()` đã có trong `main.ts` (app này canvas nhỏ, không cần GPU Chromium). **Không chạy ComfyUI + VideoAI Studio cùng lúc** (card 8GB).

---

## 4. Tính năng v0.1 — chi tiết từng cái

### 4.1. Header trạng thái
- Hiện CPU % / RAM đã dùng-tổng / VRAM đã dùng-tổng (đã dùng = torch_vram_total − torch_vram_free của device 0, tự tính vì ComfyUI không trả sẵn vram_used) / nhiệt độ GPU (lấy bằng `nvidia-smi` ở main process, không có NVIDIA thì hiện "—") + nút chọn agent ở chỗ pill "ComfyUI Online" (tính năng 3: Off / Gemini + chấm màu trạng thái ComfyUI). Poll `GET /system_stats` + `/queue` mỗi 2s. ComfyUI chưa chạy → form vẫn mở được nhưng nút Tạo ảnh báo rõ "ComfyUI chưa chạy".

### 4.2. Cột Task (trái)
- Liệt kê job mới nhất lên đầu: `<style> • <tỉ lệ>` + trạng thái `Đang đợi / Đang chạy / Xong / Lỗi / Đã hủy`.
- Bấm job → lọc gallery tới ảnh của job đó. Nút hủy job đang chạy (`POST /interrupt`), nút xóa job đã xong. Job lỗi hiện lý do (vd "Không thấy trong hàng đợi/lịch sử — xem console ComfyUI").

### 4.3. Form tạo ảnh (giữa) — bám đúng f045
- Style (dropdown preset prompt, xem quyết định 2 ở §0b). Chủ đề (dropdown ngay dưới Style, tính năng 8: Chân dung / Thể thao / Thời trang / Nghệ thuật / Sự kiện / Phong cảnh / Kiến trúc / Nội Thất / Macro / Sản phẩm / Poster / Ẩm thực / Phóng sự — sửa/thêm trong Cài đặt; khác ô "Chủ đề chung" của batch). Tỉ lệ (dropdown lấy options thật từ node ResolutionSelector qua `comfy:detectNodes`, không hard-code).
- Kích thước ảnh (dropdown ngay dưới Tỉ lệ, tính năng 6): chọn số MP 1–16 — 1 MP = Draft (node 20 = False + node 21 = 1), 2–16 MP = Full (node 20 = True + node 22 = số MP, tối đa 16); dưới dropdown có dòng mô tả đổi theo lựa chọn (1 MP nháp nhanh / 2–4 vừa / 5–8 tốt / 9–15 cao / 16 Max); mặc định 16 MP.
- Checkbox "Nhờ AI viết prompt từ ý tưởng" + ô ý tưởng + ô prompt tự viết/bổ sung. v0.1: tick thì ghép ý tưởng vào prompt theo mẫu cố định (chưa gọi Gemini — xem quyết định 9).
- Icon sao (Sparkles) dưới ô ý tưởng, tooltip "sử dụng AI" (tính năng 4): bấm để agent viết prompt đầy đủ từ Style đã chọn + prompt đơn giản, ghi vào ô prompt — không tự submit; agent Off thì ẩn, chưa có API key thì báo rõ.
- Nút "Tạo batch prompt" (tính năng 5, thay hẳn nút "+ Thêm ô nhập prompt nữa" của app gốc): bấm mở khung nhập nhiều dòng — mỗi dòng là 1 prompt riêng, mỗi dòng thành 1 tác vụ riêng trong hàng đợi; dòng trống bỏ qua; seed gốc từ ô Seed, mỗi dòng +1.
- Nút "Ảnh tham chiếu" (tính năng 9, thay checkbox "Dùng ảnh tham chiếu"): bấm mở khung upload — lúc đầu chỉ hiện 1 ô trống (Picture 1), đã upload ít nhất 1 ảnh thì hiện nút + để thêm ảnh khác, tối đa 10 ô đúng 10 slot Picture 1–10 của workflow — ô 1 là ảnh để edit (nhận diện), ô 2–10 tham chiếu thêm; mỗi ô chọn/thay/xóa ảnh, hiện n/10. Nhắc trong UI: chỉ ảnh của đúng nhân vật mới làm Picture 1 (luật Hung chốt 20/11). **BUG kèm theo (đọc từ file workflow thật): `graphToApi` đang đưa cả node muted (mode 2: node 12–17 chuỗi upsampler 9B) và bypassed (mode 4: node 42–50 Picture 2–10) vào API payload — submit phải loại node mode 2/4, chỉ đưa slot Picture trở lại khi người dùng đã chọn ảnh cho slot đó. Thêm 30/11 tối: loại cả node không có link nào trong graph — node ghi chú MarkdownNote (id 60, 61) là frontend-only, backend không có type đó nên submit bị HTTP 400 missing_node_type (lỗi Hung gặp trên máy thật).**
- "Vẽ phác thảo bố cục": v0.1 là nút mờ "sắp có" (xem quyết định 7).
- Seed + "Ngẫu nhiên". Seed trống = random. Batch: số lượng 1–40 (xem quyết định 5), seed tự +1 mỗi ảnh trong batch (code đã làm thế).
- Nút "Tạo ảnh": submit → job vào hàng đợi ComfyUI → Task chuyển trạng thái → ảnh về thì gallery hiện.
- Batch (tính năng 1, Hung chốt 30/11 — chi tiết đầy đủ trong `TINH-NANG-v01.md`): chế độ `Theo chủ đề` — nhập chủ đề chung + số lượng 1–40 → N job (seed +1 mỗi ảnh), chạy tuần tự qua đêm; giải phóng tài nguyên bằng `POST /free` trước khi batch bắt đầu + sau khi batch xong (tùy chọn: sau mỗi ảnh), nút "Giải phóng VRAM" bấm tay ở header, hiện VRAM trước/sau từ `/system_stats`.

### 4.4. Gallery + lọc (phải)
- Chip lọc theo style + "Tất cả", nút "Hiển tất cả prompt" (mở/đóng prompt dưới từng card).
- Card: badge style, ảnh (load qua `GET /view`), meta `tỉ lệ • Seed … • …s` (thời gian chạy đo thật từ lúc submit tới lúc ảnh về), nút `Hiện prompt | Copy (copy prompt) | Tạo lại (cùng prompt + seed mới — xong mở popup compare cũ/mới, chọn Lưu ghi đè / Hủy / Tạo lại tiếp, xem TINH-NANG-v01.md tính năng 2) | Sửa mặt — ẨN ở v0.1` (xem quyết định 3), hàng 2: `⚡4K — ẨN ở v0.1` (quyết định 4) `| mở thư mục | xóa`.
- Ảnh lưu ở thư mục output ComfyUI; app không copy ảnh về máy riêng (tránh đầy ổ).

### 4.5. Viewer (lightbox)
- Bấm card mở viewer: ảnh lớn, meta `Style • tỉ lệ • Seed • ngày giờ`.
- Kính lúp soi chi tiết theo chuột (vòng tròn phóng đại — như f015).
- Toolbar v0.1: `Soi ảnh | 1.5x | Tạo lại | Thư mục | Xóa | dropdown đổi style (đổi tag + preset prompt của ảnh) | Đóng`. Các nút `Sửa mặt`, `⚡4K`, `Edit / Sửa ảnh`, `Tách nền` ẩn ở v0.1. Nút `Đã gửi H3!` hiện nhưng bấm thì báo "sang v0.2" (không gửi đi đâu cả) — hoặc anh muốn ẩn luôn thì ghi vào §0b.
- Zoom `1.5x` là mức cố định như video (không phải zoom tự do).

### 4.6. Trang Cài đặt
- ComfyUI URL (mặc định `http://127.0.0.1:8188`), file workflow (.json, nút chọn file), thư mục output, tỉ lệ mặc định, số lượng mặc định.
- Nút "Kiểm tra node": chạy `comfy:detectNodes`, hiện đã tìm thấy node Prompt/Seed/Picture 1/Tỉ lệ nào (id + tên) để biết workflow có tương thích không.

---

## 5. Code v0.1 đã viết tới đâu + lỗi đã bắt được (đọc code thật ngày 30/11)

Đã xong: `package.json` (v0.1.0), `tsconfig`, `vite.config`, `tailwind`, `index.html`, `.gitignore`, `src/index.css`, `src/main.tsx`, `src/App.tsx`, `electron/main/comfy.ts` (407 dòng), `electron/main/main.ts` (440 dòng), `electron/main/settings.ts`, `electron/main/utils.ts`, `electron/preload/index.ts`, `src/types/ipc.ts`, `src/types/electron.ts`, `src/lib/format.ts`, `scripts/generate-assets.mjs` + icon.

Chưa viết: `src/pages/Workshop.tsx`, `src/pages/Settings.tsx`, `README.md`. Chưa làm: `npm install`, type-check, build, kiểm chứng.

**Lỗi bắt được khi đọc code (sửa trước khi build, không đợi Hung báo):**

1. **`main.ts:32` import type không tồn tại — type-check sẽ rớt.** Dòng `type OutputFileInfo as ComfyOutputFile` import từ `./comfy`, nhưng `comfy.ts` chỉ export `HistoryOutputFile`, không có `OutputFileInfo`. Cách sửa: thêm `export type OutputFileInfo = HistoryOutputFile` trong `comfy.ts` (1 dòng).
2. **`App.tsx` import 2 trang chưa tồn tại** (`./pages/Workshop`, `./pages/Settings`) — build rớt tới khi viết xong 2 file này. Đây chính là việc chính của v0.1.
3. **Batch kẹp 1–8 trong `main.ts` (`Math.min(8, …)`), trong khi video batch tới 40.** Cách sửa: nới lên 40 (vòng submit đã tạo riêng 1 prompt_id/job, ComfyUI xếp hàng chạy tuần tự nên không nổ VRAM). Nếu anh chốt số khác ở §0b điểm 5 thì sửa theo số đó.
4. **Detect node Prompt hơi mong manh:** code tìm node `PrimitiveStringMultiline` có title chứa "PROMPT" — node 13/14 ("Upsampler system prompt") cũng chứa chữ đó, hiện đúng chỉ vì node 10 đứng trước trong mảng. Cách sửa: ưu tiên title khớp đúng "PROMPT" trước, rồi mới fallback chứa "PROMPT".
5. **Những bài học VideoAI Studio v0.1 đã áp dụng sẵn, không lặp lại:** `isDev` dùng `app.isPackaged` (đúng, `utils.ts`), Vite `base: './'`, preload build ra `dist/preload/index.cjs` và main trỏ đúng đường đó, main entry `dist/electron/main.cjs`. 4 lỗi từng làm VideoAI Studio trắng trang đã không còn ở đây.
6. **`App.tsx` dùng sidebar trái, chưa khớp bố cục đã chốt (18:08):** sidebar kiểu VideoAI Studio ăn 224px chiều ngang và không giống Krea 2. Cách sửa: bỏ sidebar, chuyển nav lên header trên (logo + tab Xưởng tạo ảnh / Cài đặt + CPU/RAM/VRAM + ComfyUI Online), trang Workshop giữ nguyên 3 cột.
7. **BUG — `graphToApi` đưa cả node tắt vào payload (bắt được khi làm tính năng 9, 30/11):** converter cũ đưa MỌI node vào API payload, kể cả node muted (mode 2: node 12–17 chuỗi upsampler 9B) và bypassed (mode 4: node 42–50 Picture 2–10) — mỗi lần submit đều có nguy cơ ComfyUI nhận cả 9 ảnh tham chiếu cũ (bacsi, vacvara…) dù người dùng không chọn, và chuỗi upsampler 9B chạy theo dù "Enhance prompt" đang tắt. Đã sửa: `graphToApi` loại node mode 2/4 khỏi payload (kèm link bắt nguồn từ node bị loại — vd node 18 bỏ input `on_true` từ node 17, node 30 bỏ `images.image_2..image_10` từ node 42–50), chỉ đưa slot Picture trở lại khi người dùng đã chọn ảnh cho slot đó (`opts.includeNodeIds`); `widgetMap` vẫn ghi cho mọi node để `detectOverrides` tìm đủ 10 slot. Kiểm chứng: unit test `verify/graphToApi.test.cjs` (18 assert trên file workflow thật) + driver bước 8 (31/31 PASS 30/11/2026).

---

## 6. Phân phase (sau khi anh duyệt bản này)

| Bước | Việc | Kiểm chứng xong mới sang bước sau |
|---|---|---|
| 1 | Sửa 3 lỗi §5 (mục 1, 3, 4) | `type-check` sạch |
| 2 | Viết `Workshop.tsx` (3 cột + viewer) + `Settings.tsx` + `README.md` | `type-check` + `build` sạch |
| 3 | `npm install` → build → chạy thật với stub ComfyUI + Xvfb (harness như RoboCleaner): submit 1 job giả, xem task/gallery/viewer đổi trạng thái đúng không | Chạy thật có số đo, chụp màn hình |
| 4 | Báo anh tạo repo `XuongAnhH3` → đẩy code (không đẩy `package-lock.json`) | Commit có tên rõ, anh pull được |
| 5 | Anh test trên máy thật với ComfyUI + workflow v8: tạo 1 ảnh → soi seed/tỉ lệ/Picture 1 đúng không | Anh chấm bằng mắt, như mọi lần |
| 6 (v0.2) | Xưởng Video: nút "Đã gửi H3!" → form prompt video → workflow video H3 → nối clip 8s bằng last frame | 1 clip 8s chạy hết trên máy anh |
| 7 (v0.3) | Auto: Gemini viết prompt, upscale 4K (model chốt sau), tab Edit + RMBG | Theo từng tính năng, duyệt từng cái |

Nhịp làm việc như RoboCleaner 30/11: mỗi version build → kiểm chứng bằng chạy thật → push trong ngày, không gộp 2 thay đổi vào 1 lần.

---

## 7. Quyết định kỹ thuật đã chốt (không cần hỏi lại)

- Desktop app, không phải web (anh chốt 17:35 ngày 30/11, sau 2 lần đổi hướng).
- Stack Electron + React + TS + Vite, giống VideoAI Studio/RoboCleaner.
- Nối ComfyUI bằng HTTP API, không sửa workflow v8 của anh (app chỉ override prompt/seed/Picture 1/tỉ lệ/kích thước).
- Không ghi nhận diện vào prompt khi identity đã nằm trong reference (luật 17/11) — prompt trong app là prompt cảnh/hành động, Picture 1 gánh identity.
- Không chạy ComfyUI + VideoAI Studio cùng lúc (card 8GB).
- Mọi bản giao dùng tên file/commit mới, không ghi đè (app Hung cache theo đường dẫn).

---

## 8. Rủi ro

- **ComfyUI chưa chạy / sai cổng:** app báo Offline rõ ràng, không crash. Cách tránh: nút kiểm tra trạng thái ở Cài đặt.
- **Ảnh H3 chạy ~151s/ảnh:** batch lớn = hàng giờ. App xếp hàng đợi, tắt app vẫn giữ job trong `jobs.json`, mở lại tiếp tục theo dõi. Không hứa chạy nhanh hơn.
- **Workflow v8 đổi node:** detect theo type+title nên đổi tên node là app vẫn tìm được; đổi type node thì trang Cài đặt báo ngay node nào không tìm thấy.
- **Upscale 4K:** chưa có model chốt (buổi test 30/11 còn dở) nên không hứa ở v0.1 — đã tách ra v0.3.
- **Facebook/Krea 2:** không có link tải/giá (login Facebook lưu sẵn bị từ chối). Không ảnh hưởng: mình không dùng code của họ.
- **Video tab Edit/RMBG của app gốc:** chưa ai thấy nó chạy ra sao, nên không đoán mò làm theo — để phase sau khi anh xem thêm hoặc gửi thêm video.

---

## 9. Kiểm chứng (theo skill shared_repo_desktop_app_build)

- Lỗi anh báo bằng screenshot → em tái hiện đúng lỗi đó trên máy em trước khi sửa, đọc đúng dòng message trong ảnh.
- Sau mỗi sửa: build + chạy thật tính năng đó trên máy em, ghi số đo thật, chụp màn hình — rồi mới push, kèm tên commit.
- Giao anh đúng bước pull/chạy có số thứ tự + kết quả mong đợi từng bước ("sau khi pull phải thấy…"), để anh biết ngay là được hay chưa.
- Một người sửa repo tại một thời điểm — khi em đang sửa thì anh đừng sửa cùng file.
- Máy anh là chuẩn cuối: fix chỉ chạy được trên máy em thì vẫn tính là chưa chứng minh xong.

---

## 10. Việc cần Hung

1. Sửa/duyệt bản kế hoạch này (§0b là đủ, hoặc sửa thẳng cả file).
2. ✅ Tạo repo GitHub — **xong 18:34 ngày 30/11: `PictureAIFactory`** (dưới `lakasabavi-cmyk`). Đẩy code v0.1 sau khi build + kiểm chứng xong.
3. Tối mở laptop: chạy ComfyUI, pull code, `npm install` + chạy thử tạo 1 ảnh H3, báo em ảnh ra đúng/sai chỗ nào.

---

## Phụ lục A — Workflow v8: node app dùng (đọc từ file thật)

- Node 10 `PrimitiveStringMultiline` "PROMPT" — prompt chính.
- Node 35 `RandomNoise` "Seed" — seed.
- Node 41 `LoadImage` "Picture 1 (the one to edit)" — ảnh nhận diện.
- Node 24 `ResolutionSelector` "ASPECT RATIO" — tỉ lệ.
- Node 34 `SaveImage` — ảnh output.
- Node 42–50 `LoadImage` "Picture 2" … "Picture 10" — để sẵn, v0.1 chưa dùng.
- Tổng 39 node, 1 SaveImage duy nhất.

## Phụ lục B — Trạng thái file code (30/11/2026 17:44)

- Xong: `package.json`, `tsconfig.json`, `vite.config.ts`, `tailwind.config.js`, `postcss.config.js`, `index.html`, `.gitignore`, `src/index.css`, `src/vite-env.d.ts`, `src/main.tsx`, `src/App.tsx`, `src/types/ipc.ts`, `src/types/electron.ts`, `src/lib/format.ts`, `electron/main/comfy.ts`, `electron/main/main.ts`, `electron/main/settings.ts`, `electron/main/utils.ts`, `electron/preload/index.ts`, `scripts/generate-assets.mjs`, `assets/icon.ico/.png/tray.png`, `workflows/minimax_h3_image_8gb_vram_original.json` (chuẩn từ 30/11/2026), `workflows/h3-image-v8.json` (bản cũ, giữ lại).
- Thiếu: `src/pages/Workshop.tsx`, `src/pages/Settings.tsx`, `README.md`.
- Research: `research/frames/f001–f080.png`, `research/sheets_1–4.png`. Chưa có: `research/gemini-analysis.md` (bản phân tích Gemini ở chat cũ, sẽ bổ sung khi handoff về).
