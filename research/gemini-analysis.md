# Phân tích video "Xưởng Ảnh Krea 2" bằng Gemini (đối chiếu frame thật)

- Nguồn: `~/workspace/user/media_library/video/37/3740fc04d8c4b479933a902e8ee272cffdaa1e7ed712e2430811e982615afc30.mp4` — 80,3 giây, 1280×720, 30fps, quay màn hình ngày 30/11/2026 lúc ~12:29 trưa (đồng hồ taskbar).
- Phương pháp: chạy Gemini `analyze-video` (model `gemini-3.8-flash` bị 503 nên helper tự fallback sang `gemini-3.5-flash-lite`), sau đó **đối chiếu từng frame thật** bằng ffmpeg tại các mốc 3/8/12/21/27/35/47/55/60/70/75 giây + crop phóng to thanh địa chỉ, top bar, hàng tab, khu Batch. Gemini bịa khá nhiều nhãn — tất cả những chỗ đó đã được sửa lại theo frame thật trong báo cáo này. Chỉ phân tích, không build/sửa file nào (frame trích ra nằm ở `/tmp/krea-frames/`, không lưu gì vào workspace).
- Ngày phân tích: 30/11/2026. Lưu bởi subagent Gemini.

---

## 1. Tổng quan

- App web chạy local, mở bằng Chrome. Tiêu đề tab trình duyệt: **"Xưởng Ảnh Krea 2 — Localhost"**.
- **Địa chỉ thật trong video: `127.0.0.1:8788`** — KHÔNG phải cổng 8188 (cổng mặc định của ComfyUI). App có server riêng ở cổng 8788, còn ComfyUI chạy riêng phía sau (xem mục 8).
- Giao diện tối (dark), tiếng Việt hoàn toàn, bố cục 3 cột. Đây là "xưởng" tạo ảnh hàng loạt bằng model Krea 2: nhập ý tưởng → AI viết prompt → chọn style → tạo 1 ảnh hoặc tạo hàng loạt tới 40 ảnh → xem trong gallery → xử lý tiếp từng ảnh (sửa mặt, upscale 4K, tách nền, gửi sang H3).
- Trong suốt 80 giây, người quay **chỉ duyệt gallery và mở xem ảnh** — không bấm "Tạo ảnh", không bấm "Tạo hàng loạt", không mở 2 tab Xưởng Edit / Xưởng Tách nền.

## 2. Bố cục màn hình chính (thấy từ 0:03)

**Thanh trên cùng (top bar), từ trái sang phải:**
- Logo + tên **"Xưởng Ảnh Krea 2"**
- 3 tab xưởng (chỉ tab đầu được mở trong video):
  1. **"Xưởng tạo ảnh"** (đang active, nền xanh)
  2. **"Xưởng Edit / Chỉnh sửa"**
  3. **"Xưởng Tách nền (RMBG)"**
- Cụm chỉ số hệ thống: `CPU [thanh] 0%–8,3%` · `RAM [thanh] 12,4–13,1/31,9G` · `VRAM [thanh] 1,1/12G`
- Nút `− 130% +` (điều chỉnh % — khả năng là zoom giao diện, không xác định chắc được từ video)
- Chỉ số `100%` (chức năng không xác định được từ video)
- `● ComfyUI Online` (chấm xanh lá — báo ComfyUI đang nối được)

**Cột trái — "Danh sách Task":** danh sách các job đã chạy, mỗi dòng gồm loại task + tỉ lệ + pill trạng thái. Các dòng đọc được:
- `H3 Edit/H3 image · 16:9` — **Đã hủy** (pill đỏ, dòng duy nhất bị hủy)
- `H3 Edit/H3 image · 16:9` — Xong; `rmbg - Alpha` — Xong; `Anime Mix · 16:9` — Xong (2 dòng); `Fantasy Art · 16:9` — Xong; `H3 Edit/H3 image · Edit` — Xong (3 dòng); `H3 Edit/H3 image · 9:16` — Xong (3 dòng); `H3 image · 9:16` — Xong; `H3 image · 16:9` — Xong (nhiều dòng)
- Trạng thái chỉ có 2 loại thấy được: **Xong** (xanh lá) và **Đã hủy** (đỏ). Không có ID task, không có nút dark/light mode (Gemini bịa 2 chi tiết này).

**Cột giữa — bảng điều khiển tạo ảnh** (chi tiết mục 3–4).

**Cột phải — gallery ảnh** (chi tiết mục 5). Góc phải trên gallery có nút **"Hiện tất cả prompt"**.

Ngoài app: góc phải toolbar Chrome có nút tím **"Hỏi Gemini"** (nút của extension trình duyệt, không phải của app). Đầu và cuối video (0:00–0:02 và 1:16–1:20) hiện overlay NVIDIA GeForce Experience (Gallery, Record, Instant Replay, Screenshot, Highlights, Game filters, Microphone, Statistics) — chỉ là công cụ quay màn hình của người quay.

## 3. Bảng điều khiển tạo ảnh (cột giữa, xem rõ nhất ở 0:03 và 0:55)

Theo đúng thứ tự từ trên xuống:

| Ô / nút | Nhãn chính xác | Giá trị đang hiển thị |
|---|---|---|
| Dropdown Style | `Style` | **Anime Mix** (đang chọn; danh sách đầy đủ không mở ra trong video) |
| Dropdown tỉ lệ | `Tỉ lệ ảnh` | **16:9 (Widescreen)** |
| Checkbox | `Nhờ AI viết prompt từ ý tưởng` | ☑ đang bật |
| Textarea ý tưởng | `Ý tưởng cho AI (dùng khi bật công tắc trên)` | `cô gái ngồi ở bến xe bus, một con bướm đang đậu trên tay, trời đang mưa.` (có nút 🔍/✨ ở góc phải ô) |
| Textarea prompt tay | `Prompt tự viết / Prompt bổ sung (tiếng Anh, dùng khi tắt AI)` | Trống; placeholder: `Nhập prompt đầy đủ (hoặc dán prompt từ ảnh đã tạo).` |
| Nút thêm ô | `+ Thêm ô nhập prompt nữa (chạy nhiều prompt)` | — |
| Checkbox | `Dùng ảnh tham chiếu` | ☐ đang tắt |
| Nút | `Vẽ phác thảo bố cục` | Nằm ngay dưới checkbox ảnh tham chiếu |
| Ô Seed | `Seed` | `658144` + nút **Ngẫu nhiên** bên cạnh |
| Nút chính | **Tạo ảnh** | Nút xanh lớn toàn chiều rộng cột |

Luồng tạo ảnh 1 cái (suy ra từ giao diện, không được bấm thử trong video): bật/tắt "Nhờ AI viết prompt" → nhập ý tưởng tiếng Việt (AI viết prompt) hoặc tự viết prompt tiếng Anh → chọn Style + Tỉ lệ ảnh → (tùy chọn) ảnh tham chiếu / phác thảo bố cục → Seed (hoặc Ngẫu nhiên) → bấm **Tạo ảnh**.

## 4. Khu "Tạo hàng loạt (Batch)" (thấy rõ ở ~0:35, khi người quay cuộn cột điều khiển xuống)

- Tiêu đề: **⚡ Tạo hàng loạt (Batch)** + nút **Rút gọn** (thu gọn khu này).
- Dropdown **Chế độ**: đang chọn **"Theo chủ đề"**.
- Ô nhập: nhãn `Chủ đề (ví dụ: phố cổ đèn mưa, surreal liminal tôn giáo...)`, placeholder `Nhập chủ đề chung...`
- Ô nhập: nhãn **`Số lượng (1–40)`**, giá trị đang nhập là **`4`**.
- Nút: **Tạo hàng loạt**.
- Phần dưới nút này nằm ngoài khung hình, không thấy được trong video. Chế độ "Theo chủ đề" là 1 trong các chế độ — các chế độ khác (có thể có "Theo style"...) không mở dropdown ra nên không đọc được.

## 5. Gallery ảnh (cột phải)

**Hàng tab lọc theo style** (đọc chính xác từ frame, đã crop phóng to): **Tất cả** (active) · **Anime Mix** · **Mecha_LinhThu_LinhThe** · **Thủy mặc** · **Fantasy Art** · **H3 Image** · **Niji Sweet Spot** · **Anime in real**.

**Cấu trúc mỗi thẻ ảnh:**
- Badge style góc trái trên ảnh (vd `Anime Mix` xanh, `Fantasy Art` cam, `H3 Image` xanh lá, `Mecha_LinhThu_LinhThe` tím, `Niji Sweet Spot` hồng, `Anime in real` xanh dương).
- Dòng thông tin dưới ảnh: `<tỉ lệ> · Seed <số>` + thời gian tạo ở góc phải, vd `16:9 · Seed 595711 — 131.6s`, `9:16 · Seed 202617178 — 60.1s`. Con số giây là thời gian tạo ảnh đó (dao động 60–160 giây/ảnh; loạt Mecha lên tới 238–277 giây).
- Hàng nút dưới mỗi thẻ: **Hiện prompt** · **Copy** · **Tạo lại** · **Sửa mặt** · hàng 2: **⚡4K** · (icon thư mục) · (icon thùng rác).

**Nội dung từng style (nhìn từ ảnh trong gallery):**
- **Anime Mix**: tranh anime — nữ sinh, mưa, neon, tàu điện, phố đêm.
- **Mecha_LinhThu_LinhThe**: samurai/mecha, linh thú, rồng vàng.
- **Fantasy Art**: sinh vật huyền ảo, thiên thần, sói khổng lồ, hổ trắng, phượng lửa.
- **H3 Image**: ảnh phong cảnh giống ảnh thật — thác nước, hồ sương mù, đồi chè (đây là style dùng model H3 Image).
- **Niji Sweet Spot**: mecha + nhân vật tóc trắng, tông Niji.
- **Anime in real**: cảnh đời thường phong cách anime — tàu điện lúc hoàng hôn, phố hoa anh đào.
- **Thủy mặc**: có tab nhưng không được mở xem trong video.

## 6. Cửa sổ xem ảnh (modal, mở khi bấm 1 thẻ ảnh)

Modal tối nền, ảnh lớn ở giữa, có **kính lúp tròn "Soi ảnh"** đi theo chuột (phóng to vùng dưới con trỏ; mức zoom hiển thị thay đổi: **1.5x** ở ảnh 1/4, **2.5x** ở ảnh 3).

**Dòng metadata dưới ảnh:** `Style: <style> · <tỉ lệ> (<nhãn tỉ lệ>) · Seed: <số> · <ngày giờ tạo>`. Ví dụ thật:
- `Style: Anime Mix · 16:9 (Widescreen) · Seed: 595711 · 2026-11-30 11:48:50`
- `Style: Anime Mix · 16:9 (Widescreen) · Seed: 649212 · 2026-11-30 11:46:13`
- `Style: Fantasy Art · 16:9 (Widescreen) · Seed: 12345 · 2026-11-30 11:22:47`
- `Style: Anime in real · 9:16 (Portrait Widescreen) · Seed: 202611693 · 2026-11-30 09:45:02` (lưu ý: 9:16 được ghi nhãn "Portrait Widescreen")

**Hàng nút trong modal, từ trái sang phải:** `Soi ảnh` · `1.5x` (mức zoom) · `Tạo lại` · `Sửa mặt` · `⚡ 4K` · `Edit / Sửa ảnh` · `Tách nền` · **`Đã gửi H3!`** (nút xanh lá) · `Thư mục` · `Xóa` · dropdown chọn style (hiển thị style hiện tại, vd `Mecha_LinhThu_LinhThe` / `Anime Mix`) · nút bắt đầu bằng `Đổi…` (bị cắt ở mép phải cửa sổ, không đọc hết được).

Đóng modal bằng cách bấm ra ngoài. Nút **"Đã gửi H3!"** cho thấy mỗi ảnh có thể được gửi sang pipeline H3 (làm ảnh first-frame/tham chiếu cho video H3) — đây là điểm nối quan trọng nhất của app này với H3.

## 7. Luồng thao tác trong video (mốc thời gian)

| Mốc | Diễn biến |
|---|---|
| 0:00–0:02 | Overlay NVIDIA GeForce Experience hiện bên trái; trình duyệt phía sau đã mở app ở `127.0.0.1:8788`. |
| ~0:03 | Overlay tắt. Màn hình chính, tab gallery **Tất cả**, cột điều khiển ở đầu (Style Anime Mix, Seed 658144). |
| ~0:06–0:17 | Bấm thẻ ảnh → modal 1: nữ tóc đỏ đọc sách dưới mưa, bướm đậu trên tay (Anime Mix, Seed 595711). Người quay rê kính lúp "Soi ảnh" quanh ảnh. |
| ~0:17–0:24 | Đóng modal 1, mở modal 2: nữ mặc áo mưa trong suốt, biển neon (Anime Mix, Seed 649212). |
| ~0:24–0:35 | Về gallery, chuyển tab **Mecha_LinhThu_LinhThe**; cuộn cột điều khiển xuống để lộ khu **Batch** (Chế độ "Theo chủ đề", Số lượng 1–40 = 4). |
| ~0:36–0:47 | Chuyển tab **Fantasy Art**; mở modal 3: nữ chiến binh + sói khổng lồ (Fantasy Art, Seed 12345, zoom lúp 2.5x). |
| ~0:50–0:58 | Về gallery, xem **Fantasy Art** rồi **Tất cả** (ảnh phong cảnh style H3 Image). |
| ~0:58–1:05 | Chuyển tab **Niji Sweet Spot** (xác nhận bằng frame 60s). |
| ~1:05–1:11 | Mở modal 4: người ngồi trên tàu điện lúc hoàng hôn (**Anime in real**, 9:16, Seed 202611693). |
| ~1:11–1:16 | Về gallery **Anime Mix**, xem lưới tranh anime. |
| 1:16–1:20 | Overlay NVIDIA hiện lại; video kết thúc ở 80,3 giây. |

(Các mốc chuyển tab giữa 2 frame mẫu được ghi dấu ~ vì video chỉ cho thấy trạng thái tại thời điểm lấy mẫu; thứ tự tab đã xác nhận bằng frame: Tất cả → Mecha → Fantasy Art → Tất cả → Niji Sweet Spot → Anime in real → Anime Mix.)

## 8. Chỉ số hệ thống & cách app nối ComfyUI

- **Trạng thái nối: `● ComfyUI Online`** (góc phải top bar, chấm xanh) — app báo ComfyUI đang chạy và nối được. Không thấy địa chỉ/cổng ComfyUI, tên workflow, tên checkpoint hay node nào trong video.
- **Máy người quay:** CPU dao động 0–8,3%, RAM ~12,4–13,1/31,9 GB, **VRAM 1,1/12 GB** (card 12 GB VRAM — không phải máy 8 GB của Hung; đây là máy của tác giả video).
- **App chạy ở cổng 8788**, tách biệt với ComfyUI — tức app là một web server riêng (frontend + backend) gọi sang ComfyUI qua API, đúng mô hình "vỏ bọc ComfyUI" như đã kết luận trước đó.
- **Điểm nối H3:** nút **`Đã gửi H3!`** trong modal từng ảnh (mục 6) — ảnh đã tạo có thể được đẩy sang quy trình H3. Không thấy trong video bấm nút này hay màn hình H3 tương ứng.
- **Bằng chứng tab Edit/RMBG tồn tại:** task list có dòng `H3 Edit/H3 image · Edit` và `rmbg - Alpha` (đã Xong) — tức Xưởng Edit và Xưởng Tách nền đã từng chạy job, nhưng nội dung 2 tab này **không xuất hiện** trong video.

## 9. Những gì KHÔNG có trong video (đừng suy ra từ đây)

- Không bấm "Tạo ảnh" / "Tạo hàng loạt" lần nào — quy trình submit, hàng đợi chạy, tiến độ % không được demo.
- Không mở dropdown Style (danh sách style đầy đủ), dropdown "Chế độ" Batch, dropdown tỉ lệ ảnh.
- Không mở tab **Xưởng Edit / Chỉnh sửa** và **Xưởng Tách nền (RMBG)**.
- Không có link tải, giá, tên tác giả, repo GitHub, hay thông tin cấu hình ComfyUI (workflow/model) trong video.
- Không thấy nút tải ảnh trực tiếp trong modal (chỉ có "Thư mục" mở thư mục chứa ảnh); nút "Đổi…" cuối hàng modal bị cắt mất nửa, chưa đọc được.

## 10. Tóm tắt để làm app tương tự (điểm mấu chốt rút từ video)

1. Web app riêng (cổng 8788), giao diện tiếng Việt, 3 xưởng: tạo ảnh / edit / tách nền (RMBG).
2. Tạo ảnh: ý tưởng tiếng Việt → AI viết prompt (có công tắc bật/tắt) + prompt tay tiếng Anh + nhiều ô prompt + ảnh tham chiếu + phác thảo bố cục + Style + tỉ lệ + Seed/Ngẫu nhiên + nút Tạo ảnh.
3. Batch: chế độ (vd "Theo chủ đề") + ô chủ đề chung + số lượng 1–40 + nút Tạo hàng loạt.
4. Task list bên trái theo dõi job (Xong/Đã hủy); gallery lọc theo style; mỗi thẻ ảnh có Hiện prompt / Copy / Tạo lại / Sửa mặt / 4K / thư mục / xóa.
5. Modal xem ảnh có kính lúp Soi ảnh (zoom 1.5x/2.5x), metadata đầy đủ (style, tỉ lệ, seed, thời gian), và nút **"Đã gửi H3!"** — cầu nối sang pipeline video H3.
6. Top bar hiển thị trực tiếp CPU/RAM/VRAM + trạng thái **ComfyUI Online**.
