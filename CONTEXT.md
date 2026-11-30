# Xưởng Ảnh H3 — CONTEXT (chuyển tab mới ngày 30/11/2026)

File này là điểm vào cho tab mới. Đọc nó trước khi làm tiếp.

## Dự án là gì
- Build app desktop **Xưởng Ảnh H3** kiểu **VideoAI Studio** (Electron + React + TS + Vite + Tailwind), chạy trên máy Hung, **nối ComfyUI local** (127.0.0.1:8188).
- Mục đích: pipeline hoàn thiện để việc **tạo ảnh bằng H3** đơn giản hơn — làm theo mẫu app **"Xưởng Ảnh Krea 2"** trong video Facebook Hung gửi (xem `research/`).
- **KHÔNG phải web.** Đã đổi hướng 2 lần trong chat cũ: app desktop → web pipeline → chốt lại app desktop như VideoAI Studio.

## Quyết định đã chốt
- App desktop Electron như VideoAI Studio / RoboCleaner (cùng stack, cùng cách pull code qua GitHub Desktop).
- Model ảnh: workflow H3 image của Hung, file chuẩn là `workflows/minimax_h3_image_8gb_vram_original.json` (Hung gửi 18:45 ngày 30/11/2026 — tool chạy trên file này; 39 node, single-pass, không facepass). File cũ `workflows/h3-image-v8.json` vẫn giữ trong thư mục làm bản cũ. Diff 2 file: cùng cấu trúc, chỉ khác giá trị widget ở 7 node (prompt G63, tỉ lệ 9:16, Picture 1 = IMG_0680.jpg, Picture 2–7 là ảnh thật khác nhau, SaveImage prefix `h3_image/aibolit/caochongnang`, Full megapixels = 2 thay vì 16).
- Cách nối ComfyUI: gọi HTTP API — `POST /prompt` với workflow chuyển từ graph JSON sang API format bằng `/object_info` (code converter đã viết xong trong `electron/main/comfy.ts`).
- Override khi submit: prompt → node PrimitiveStringMultiline "PROMPT" (id 10); seed → RandomNoise (id 35, kèm control "fixed"); Picture 1 → LoadImage "Picture 1" (id 41, upload trước qua `POST /upload/image`); tỉ lệ → ResolutionSelector (id 24); kích thước → PrimitiveBoolean "16 MP (off = 4 MP draft)" (id 20), nhãn dropdown đọc động từ giá trị thật của node 21 (Draft) và node 22 (Full) trong file đang dùng — file hiện tại Full = 16 MP (Hung đổi lại từ 2 lên 16 lúc 18:48), Draft = 4 MP. Tự detect theo type + title để chạy được cả bản workflow khác. **Nguyên tắc (Hung nói 18:51): file workflow chỉ là mẫu — giá trị chạy thật lấy từ Cài đặt của app override lúc submit, nên file gốc anh gửi cứ để nguyên, không cần đồng bộ.**
- Luật repo như VideoAI Studio/RoboCleaner: TUYỆT ĐỐI không đẩy `package-lock.json`; file nhị phân không qua snapshot push → icon nhúng base64 trong `scripts/generate-assets.mjs` (đã làm xong, regenerate OK).
- Repo GitHub: **PictureAIFactory** (Hung tạo 30/11/2026, dưới `lakasabavi-cmyk`) — KHÔNG phải tên XuongAnhH3 như dự kiến ban đầu.
- **Quy tắc đẩy code (Hung sửa 30/11 — thay quy tắc "accept 1 lần" gửi trước đó): đẩy lẻ tẻ khi cần edit là bình thường, nhưng gom đủ thay đổi rồi đẩy 1 lần mỗi lượt để số lần accept là ít nhất có thể** (đã kiểm tra: KHÔNG có chế độ accept 1 lần cho 1 repo — mỗi lệnh push qua connector GitHub đều xin approval mới). Chỉ đẩy sau khi build + kiểm chứng pass, và báo cáo trước khi đẩy.
- ✅ Repo **PictureAIFactory** Hung đã tạo 18:34 ngày 30/11 (dưới `lakasabavi-cmyk`). Đẩy code sau khi build + kiểm chứng xong.

## Video gốc đã đọc (chưa xong hẳn)
- Video: `~/workspace/user/media_library/video/37/3740fc04d8c4b479933a902e8ee272cffdaa1e7ed712e2430811e982615afc30.mp4` — 80s, 1280x720, quay màn hình app Xưởng Ảnh Krea 2.
- Frame đã trích: `research/frames/f001.png` … `f080.png` (1fps) + `research/sheets_1..4.png` (contact sheet).
- Đã đọc kỹ: f001, f003, f005, f010 + 4 sheet. **Gemini đã phân tích xong 17:42 — lưu tại `research/gemini-analysis.md` (đã đối chiếu frame thật, sửa các nhãn Gemini bịa).**
- Những gì đã thấy trong video (tóm tắt, chi tiết đầy đủ chờ bản kế hoạch):
  - App chạy trong tab trình duyệt ở `127.0.0.1:8788` — **server riêng, KHÔNG phải cổng ComfyUI 8188** (Gemini crop phóng to thanh địa chỉ xác nhận; bản đọc đầu của em ghi nhầm 8188). Tiêu đề tab "Xưởng Ảnh Krea 2 — Localhost". Nút "Hỏi Gemini" góc phải toolbar Chrome là của extension trình duyệt, KHÔNG phải của app.
  - Batch: chế độ "Theo chủ đề" + ô chủ đề chung + Số lượng (1–40) + nút "Tạo hàng loạt".
  - Modal xem ảnh: kính lúp "Soi ảnh" theo chuột (zoom 1.5x/2.5x), metadata đầy đủ, nút **"Đã gửi H3!"** (xanh lá) — cầu nối đẩy ảnh sang pipeline video H3 (làm first-frame/tham chiếu). Đây là điểm nối quan trọng nhất với H3.
  - Thời gian tạo mỗi ảnh 60–160s (loạt Mecha tới 238–277s). Máy người quay có VRAM 12GB — không phải máy 8GB của Hung.
  - Header: CPU % / RAM đã dùng/tổng / VRAM đã dùng/tổng + chỉ báo "ComfyUI Online" + nút "Hỏi Gemini".
  - 3 tab: Xưởng tạo ảnh | Xưởng Edit / Chỉnh sửa | Xưởng Tách nền (RMBG).
  - Form tạo ảnh (cột giữa-trái): Style (dropdown: Anime Mix, ...), Tỉ lệ ảnh (16:9 Widescreen...), checkbox "Nhờ AI viết prompt từ ý tưởng", ô "Ý tưởng cho AI", ô "Prompt tự viết / Prompt bổ sung", nút "+ Thêm ô nhập prompt nữa (chạy nhiều prompt)", checkbox "Dùng ảnh tham chiếu" + nút "Vẽ phác thảo bố cục", Seed + nút "Ngẫu nhiên", nút xanh "Tạo ảnh", mục "Tạo hàng loạt (Batch)" + "Rút gọn", "Chế độ".
  - Cột trái: "Danh sách Task" — từng dòng "<style> • <tỉ lệ|Edit>" + trạng thái Xong (xanh) / Đã hủy (đỏ). Có cả task "rmbg - Alpha".
  - Lọc style trên gallery: Tất cả, Anime Mix, Mecha_LinhThu_LinhThe, Thủy mặc, Fantasy Art, H3 Image, Niji Sweet Spot, Anime in real.
  - Card ảnh: badge style, ảnh, meta "16:9 • Seed ... • 131.6s", nút Hiện prompt / Copy / Tạo lại / Sửa mặt, hàng 2: ⚡4K / mở thư mục / xóa.
  - Viewer (lightbox): ảnh lớn + toolbar dưới: Soi ảnh, 4x, Tạo lại, Sửa mặt, ⚡4K, Edit / Sửa ảnh, Tách nền, Đã gửi H3!, Thư mục, Xóa, dropdown đổi style (Mecha_LinhThu_LinhThe...), Đóng. Có kính lúp soi chi tiết (vòng tròn phóng đại theo chuột). Meta dưới ảnh: "Style: Anime Mix • 16:9 (Widescreen) • Seed: 595711 • 2026-11-30 11:48:50".
  - Video chủ yếu khoe ảnh đã tạo sẵn theo style (anime, fantasy, thủy mặc, phong cảnh, anime đời thường), không quay cảnh đang gen.

## Code đã viết (v0.1 dở dang, chưa chạy thử)
- `package.json` (v0.1.0, electron 27, react 18, vite 5, tailwind), `tsconfig.json`, `vite.config.ts`, `tailwind.config.js`, `postcss.config.js`, `index.html`, `.gitignore`, `src/index.css`, `src/vite-env.d.ts`.
- `scripts/generate-assets.mjs` + `assets/icon.ico/.png/tray.png` (đã regenerate OK).
- `electron/main/comfy.ts` — client ComfyUI + converter graph→API + detect overrides (XONG).
- `electron/main/settings.ts`, `electron/main/utils.ts`, `electron/main/main.ts` — window + IPC (submit/queue/history/upload/download/dialogs/job store) (XONG, chưa type-check).
- `electron/preload/index.ts`, `src/types/ipc.ts`, `src/types/electron.ts`, `src/lib/format.ts`, `src/main.tsx`, `src/App.tsx` (XONG).
- **CHƯA VIẾT:** `src/pages/Workshop.tsx`, `src/pages/Settings.tsx`, `README.md`.
- **CHƯA LÀM:** `npm install`, type-check, build, kiểm chứng bằng stub ComfyUI + Xvfb (như harness RoboCleaner).

## Việc tiếp theo (theo thứ tự)
1. ~~Đợi kết quả Gemini → lưu `research/gemini-analysis.md`, đối chiếu với frame đã đọc.~~ Gemini xong ở chat cũ (kết luận trùng khớp) — full text sẽ bổ sung vào `research/gemini-analysis.md` khi handoff về. Đã đọc xong toàn bộ 80 frame + 4 sheet, đủ bằng chứng viết kế hoạch.
2. ✅ `KE-HOACH-CHI-TIET.md` ĐÃ VIẾT XONG 30/11 (17:46) — **chờ Hung sửa/duyệt, đặc biệt 9 điểm ở §0b** (phạm vi v0.1, nghĩa của Style, ẩn Sửa mặt/4K, batch 40, Gemini + phác thảo để v0.2, tên repo `XuongAnhH3`). Anh sửa thẳng trong file rồi báo em.
3. ✅ Tính năng v0.1 đã chốt từng bước (18:31 ngày 30/11, dừng ở 5 tính năng + bố cục — xem `TINH-NANG-v01.md`): 1) form + batch Theo chủ đề + giải phóng tài nguyên, 2) gallery kèm prompt + Tạo lại popup compare, 3) nút chọn agent Off/Gemini (+ render API phase sau), 4) nút sao "sử dụng AI", 5) tạo batch prompt. Bố cục y Krea 2, chỉ khác tính năng. **18:42 thêm tính năng 6: dropdown Kích thước ảnh dưới Tỉ lệ** (nhãn động theo file workflow, file hiện tại Full 16 MP / Draft 4 MP). **18:45 Hung gửi file workflow chuẩn `minimax_h3_image_8gb_vram_original.json` — tool chạy trên file này, thay h3-image-v8.json.** **18:50 thêm tính năng 7: prefix lưu ảnh theo Style (`h3_image/<thư-mục-style>`), sửa/thêm style trong Cài đặt.** **18:58 Hung chốt danh sách style gốc: All / Realistic / Vintage / Monochrome / Anime / Surrealism / Canvas / Sketch / 3D / Cyberpunk** (9 style thật, mặc định Realistic; All chỉ là chip lọc). **18:59 mỗi style ghi thêm mô tả để agent viết prompt dễ** (mô tả tiếng Việt tả cái nhìn của style, lưu cùng style, sửa được trong Cài đặt). **19:08 thêm tính năng 8: dropdown Chủ đề dưới Style** (13 chủ đề: Chân dung / Thể thao / Thời trang / Nghệ thuật / Sự kiện / Phong cảnh / Kiến trúc / Nội Thất / Macro / Sản phẩm / Poster / Ẩm thực / Phóng sự; sửa/thêm trong Cài đặt; khác ô "Chủ đề chung" của batch). **19:14 thêm tính năng 9: nút "Ảnh tham chiếu" mở khung upload 10 ảnh** (thay checkbox; đúng 10 slot Picture 1–10; **19:27 sửa: lúc đầu chỉ hiện 1 ô trống, thêm ảnh thì ô tiếp theo mới hiện**; **19:28 thêm nút + để thêm ảnh khác khi đã upload ít nhất 1 ảnh**) + **bug converter** (đang đưa cả node muted/bypassed vào prompt — phải loại mode 2/4 khi submit).
**19:30 kiểm chứng lại sau cả 2 sửa (hiện dần + nút +): type-check + build + đóng gói pass, driver 31/31 PASS** (bước 8a mới: lúc đầu chỉ 1 ô trống Picture 1, chưa có nút +; phần bấm + / chọn file qua dialog native vẫn để Hung kiểm tra bằng tay tối nay).
4. ✅ Bước 3 XONG 19:24 ngày 30/11: type-check 0 lỗi, build pass, unit test converter 18/18, kiểm chứng chạy thật với stub ComfyUI 31/31 (chạy 2 lần đều pass). Tính năng 1–9 đủ, bug converter (node muted/bypassed) đã sửa. CHƯA PUSH — chờ Hung test trên máy thật tối nay (ComfyUI + workflow mới): submit 1 ảnh thật, kiểm tra seed/tỉ lệ/Picture 1/kích thước/prefix thư mục theo style; thử upload 1–3 ảnh tham chiếu rồi Tạo lại; bấm nút chọn file 1 lần bằng tay (dialog native chưa kiểm chứng tự động được). Test xong mới đẩy lên repo PictureAIFactory. `release/` (271M) đã có trong `.gitignore`; `verify/` giữ script kiểm chứng + `sample.png`, ảnh chụp/log/file sinh ra không đẩy.
4. Việc treo khác (không liên quan project này, vẫn chờ Hung tối 30/11): job upscale x4 UltraSharp chạy dở ở Scale 2x (dự báo ra đen); run-book tối (RoboCleaner Disk Analyzer, siêu xe v6, 1 lượt free Comfy Cloud K-pop Shot 1 → quyết cancel Colab).

## Ghi chú
- Hung làm việc ban ngày qua điện thoại, tối mới mở laptop — nhắn ngắn gọn, dễ đọc trên điện thoại.
- Khi sửa prompt/ảnh: sửa luôn prompt trong content cho khớp; giao bản mới dùng tên file mới (app cache theo đường dẫn).
- Tuyệt đối không ghi nhận diện vào prompt khi identity đã nằm trong RefMod/reference (prompt chỉ còn tag + cảnh/hành động).
- Facebook login lưu sẵn đã bị Facebook từ chối lúc 17:31 ngày 30/11 — thẻ nhập bảo mật facebook.com đã gửi trong chat cũ (embed_token widget-f2ab3721...), Hung chưa cập nhật.
