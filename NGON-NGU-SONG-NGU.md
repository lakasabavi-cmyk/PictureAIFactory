# Ngôn ngữ song ngữ — LAFDEV AI IMAGES TOOL

File này là **nguồn sự thật duy nhất** cho ngôn ngữ giao diện.
App sinh từ điển dịch trực tiếp từ bảng dưới đây.

## Cách sửa

- Anh sửa **cột English** theo ý mình. Cột Tiếng Việt là khóa tra cứu — **không sửa cột Tiếng Việt** (muốn đổi chữ tiếng Việt trong app thì ghi chú ở cột cuối, em sửa cả code lẫn file này).
- `{0}`, `{1}`... là chỗ app chèn số/tên file — giữ nguyên, được đổi vị trí trong câu.
- Chuỗi nào muốn giữ nguyên tiếng Việt cả khi chọn English thì ghi `GIỮ VI` ở cột Ghi chú.
- Sửa xong báo em một câu, em sinh lại từ điển + nối vào app + kiểm chứng.

## Kế hoạch xử lý dứt điểm phần ngôn ngữ

1. **File này** — toàn bộ chuỗi hiển thị trong app (quét tự động từ code, gồm cả thông báo lỗi từ hệ thống mà bản 1.0.0 Beta chưa dịch).
2. Anh duyệt/sửa cột English.
3. Em sinh từ điển từ file này và nối **toàn bộ**: giao diện (renderer) + thông báo/lỗi/ghi chú job từ hệ thống (main process đọc `settings.language`). Không còn chuỗi tiếng Việt cứng nào lọt khi chọn English, trừ những dòng anh đánh dấu GIỮ VI.
4. Thêm **script kiểm tra tự động**: quét code, chuỗi tiếng Việt mới nào chưa có trong file này sẽ báo lỗi ngay khi build — để ngôn ngữ không bao giờ lệch nữa.
5. Kiểm chứng: chụp màn hình English toàn bộ màn hình chính + chạy lại 6 bộ test.

Chuỗi đã là tiếng Anh sẵn trong app (Style, Seed, API, MP...) giữ nguyên, không nằm trong bảng.

## 1. Header & điều hướng (12 chuỗi)

*Thanh trên cùng, tab, nút Giải phóng VRAM.*

| # | Tiếng Việt | English | Vị trí | Ghi chú |
| --- | --- | --- | --- | --- |
| 1 | Xong | Done | src/pages/Workshop.tsx:107 | thêm tay (không dấu) |
| 2 | Đã giải phóng VRAM | Memory Optimized | src/App.tsx:103 |  |
| 2 | Giải phóng thất bại: {0} | Optimization Failed VRAM: {0} | src/App.tsx:107 |  |
| 3 | Trang chủ — Xưởng tạo ảnh | Home —  AI Images Factory | src/App.tsx:135 |  |
| 4 | Xưởng tạo ảnh | AI Images Factory | src/App.tsx:151 |  |
| 5 | Xưởng sửa ảnh | AI Images edit | src/App.tsx:161 |  |
| 6 | CPU máy | Local CPU | src/App.tsx:166 |  |
| 7 | RAM máy | Local RAM | src/App.tsx:172 |  |
| 8 | Tải GPU và nhiệt độ (nvidia-smi) | GPU load and temperature (nvidia-smi) | src/App.tsx:188 |  |
| 9 | Giải phóng VRAM/RAM trên ComfyUI (POST /free) | Optimize VRAM/RAM on ComfyUI (POST /free) | src/App.tsx:199 |  |
| 10 | Giải phóng VRAM | Optimize VRAM | src/App.tsx:202 |  |
| 11 | Chưa có API Key nào nhập key — thêm trong Cài đặt → API. | No agent has an API key yet — add one in Settings → API. | src/App.tsx:256 |  |
| 12 | Cài đặt | Settings | src/App.tsx:266 |  |

## 2. Xưởng tạo ảnh (126 chuỗi)

*Form tạo ảnh, danh sách Task, gallery, batch.*

| # | Tiếng Việt | English | Vị trí | Ghi chú |
| --- | --- | --- | --- | --- |
| 1 | Đang đợi | Waiting | src/pages/Workshop.tsx:105 |  |
| 2 | Đang chạy | Running | src/pages/Workshop.tsx:106 |  |
| 3 | Batch {0} ảnh • render {1} • tổng {2} • gửi {3} | Batch of {0} images • render {1} • total {2} • sent {3} | src/pages/Workshop.tsx:150 |  |
| 4 | Batch {0} ảnh • xong {1}/{2} • render {3} • gửi {4} | Batch of {0} images • done {1}/{2} • render {3} • sent {4} | src/pages/Workshop.tsx:152 |  |
| 5 | Tất cả | All | src/pages/Workshop.tsx:311 |  |
| 6 | ComfyUI chưa chạy — kiểm tra lại Cài đặt | ComfyUI is not running — check Settings | src/pages/Workshop.tsx:556 |  |
| 7 | Nhập prompt hoặc ý tưởng trước | Enter a prompt or idea first | src/pages/Workshop.tsx:576 |  |
| 8 | Tạo ảnh thất bại: {0} | Image generation failed: {0} | src/pages/Workshop.tsx:592 |  |
| 9 | Đã đưa {0} lượt chay vào danh sách | Batch of {0} images added to the queue | src/pages/Workshop.tsx:647 |  |
| 10 | Đã đưa {0} prompt vào danh sách chạy | Added {0} prompts to the queue | src/pages/Workshop.tsx:648 |  |
| 11 | Lượt chạy thất bại: {0} | Batch failed: {0} | src/pages/Workshop.tsx:659 |  |
| 12 | Chưa có prompt nào — đánh số 1. 2. 3... trước mỗi prompt | No prompts found — number each prompt 1. 2. 3... | src/pages/Workshop.tsx:666 |  |
| 13 | Đã nạp {0} prompt — kiểm tra thông số rồi nhấn Tạo ảnh | Loaded {0} prompts — check the settings, then click Generate | src/pages/Workshop.tsx:674 |  |
| 14 | Đang tạo lại với seed mới… | Regenerating with a new seed… | src/pages/Workshop.tsx:711 |  |
| 15 | Tạo lại thất bại: {0} | Regenerate failed: {0} | src/pages/Workshop.tsx:713 |  |
| 16 | Đã lưu ảnh mới (ghi đè) | Saved the new image (overwritten) | src/pages/Workshop.tsx:755 |  |
| 17 | Đã giữ ảnh cũ | Kept the old image | src/pages/Workshop.tsx:772 |  |
| 18 | Hủy thất bại: {0} | Cancel failed: {0} | src/pages/Workshop.tsx:775 |  |
| 19 | Không mở được thư mục | Could not open the folder | src/pages/Workshop.tsx:898 |  |
| 20 | Không mở được thư mục: {0} | Could not open the folder: {0} | src/pages/Workshop.tsx:900 |  |
| 21 | Đã copy prompt | Prompt copied | src/pages/Workshop.tsx:907 |  |
| 22 | Copy thất bại | Copy failed | src/pages/Workshop.tsx:909 |  |
| 23 | Chọn agent ở header để sử dụng AI soạn prompt | Select an agent in the header to use AI prompt writing | src/pages/Workshop.tsx:978 |  |
| 24 | Nhập ý tưởng vào ô Prompt trước | Enter an idea in the Prompt box first | src/pages/Workshop.tsx:983 |  |
| 25 | Tạo prompt thất bại: {0} | Prompt writing failed: {0} | src/pages/Workshop.tsx:996 |  |
| 26 | Đã tạo prompt — xem lại rồi nhấn Tạo ảnh | Prompt written — review it, then click Generate | src/pages/Workshop.tsx:1000 |  |
| 27 | Hãy nhập ý tưởng vào ô Ý tưởng trước | Enter an idea in the Idea box first | src/pages/Workshop.tsx:1023 |  |
| 28 | Soạn danh sách chạy thất bại: {0} | Batch writing failed: {0} | src/pages/Workshop.tsx:1036 |  |
| 29 | Đã soạn danh sách 10 prompt — xem lại rồi nhấn Nạp prompt | Wrote a batch of 10 prompts — review them, then click Load prompts | src/pages/Workshop.tsx:1040 |  |
| 30 | Xóa các tác vụ đã xong/lỗi/hủy | Clear finished/failed/canceled tasks | src/pages/Workshop.tsx:1078 |  |
| 31 | Dọn dẹp hoàn tất | Clear done | src/pages/Workshop.tsx:1081 |  |
| 32 | Chưa có tác vụ nào. Nhập prompt rồi bấm Tạo ảnh. | No tasks yet. Enter a prompt and press Create. | src/pages/Workshop.tsx:1087 |  |
| 33 | Bấm để lọc gallery theo tác vụ này | Click to filter the gallery by this task | src/pages/Workshop.tsx:1099 |  |
| 34 | Hủy tác vụ đang chạy | Cancel the running task | src/pages/Workshop.tsx:1128 |  |
| 35 | Xóa tác vụ | Delete task | src/pages/Workshop.tsx:1142 |  |
| 36 | Danh sách đang chạy — màn hình không tắt tới khi xong. | Batch is running — the computer will not sleep until it finishes. | src/pages/Workshop.tsx:1155 |  |
| 37 | Chọn phong cách | Choose a style | src/pages/Workshop.tsx:1179 |  |
| 38 | Chủ đề ảnh | Topic | src/pages/Workshop.tsx:1184 |  |
| 39 | Chọn chủ đề | Choose a topic | src/pages/Workshop.tsx:1198 |  |
| 40 | Da mặt thật hơn | More realistic skin | src/pages/Workshop.tsx:1248 |  |
| 41 | Tỉ lệ ảnh | Aspect ratio | src/pages/Workshop.tsx:1255 |  |
| 42 | Kích thước ảnh | Image size | src/pages/Workshop.tsx:1274 |  |
| 43 | Lưu ý: với workflow này xuất ảnh nhỏ hơn bản nháp. | Note: with this workflow, Full is smaller than Draft. | src/pages/Workshop.tsx:1304 |  |
| 44 | Thiết lập 16MP | Set 16MP | src/pages/Workshop.tsx:1315 |  |
| 45 | Prompt (Nên dùng tiếng Anh khi tắt AI) | Prompt (English with AI off) | src/pages/Workshop.tsx:1323 |  |
| 46 | Nhập prompt đầy đủ (hoặc dán prompt từ ảnh đã tạo)... | Enter a full prompt (or paste a prompt from a generated image)... | src/pages/Workshop.tsx:1331 |  |
| 47 | Chọn agent ở header để bật | Select an agent in the header to enable | src/pages/Workshop.tsx:1340 |  |
| 48 | Nhờ agent soạn prompt đầy đủ từ ý tưởng trong ô rồi điền vào ô này | Ask the agent to write a full prompt from the idea in the box and fill it in here | src/pages/Workshop.tsx:1341 |  |
| 49 | Đang soạn… | Writing… | src/pages/Workshop.tsx:1345 |  |
| 50 | Nhờ AI soạn prompt ✨ | Write prompt with AI ✨ | src/pages/Workshop.tsx:1345 |  |
| 51 | + Tạo hàng loạt (Batch) | + Batch create | src/pages/Workshop.tsx:1354 |  |
| 52 | Ảnh tham chiếu | Reference images | src/pages/Workshop.tsx:1369 |  |
| 53 | Xóa tất cả | Clear all | src/pages/Workshop.tsx:1387 |  |
| 54 | Picture 1 — ảnh gốc để sửa (nhận diện) | Picture 1 — image to edit (identity) | src/pages/Workshop.tsx:1397 |  |
| 55 | Picture {0} — ảnh tham chiếu thêm | Picture {0} — additional reference image | src/pages/Workshop.tsx:1398 |  |
| 56 | Bấm để thay ảnh khác | Click to replace with another image | src/pages/Workshop.tsx:1414 |  |
| 57 | Xóa ảnh khỏi slot (các ảnh sau dồn lên) | Remove the image from this slot (later images shift up) | src/pages/Workshop.tsx:1425 |  |
| 58 | Bấm để thêm ảnh vào slot này | Click to add an image to this slot | src/pages/Workshop.tsx:1451 |  |
| 59 | Thêm ảnh tham chiếu khác | Add another reference image | src/pages/Workshop.tsx:1462 |  |
| 60 | Thêm ảnh tham chiếu | Add reference image | src/pages/Workshop.tsx:1465 |  |
| 61 | Sắp có (v0.2) — phác thảo bố cục rồi đưa vào ControlNet | Coming soon (v0.2) — sketch the layout, then feed it into ControlNet | src/pages/Workshop.tsx:1475 |  |
| 62 | ✎ Vẽ phác thảo bố cục (sắp có) | ✎ Sketch layout (coming soon) | src/pages/Workshop.tsx:1477 |  |
| 63 | Trống = ngẫu nhiên | Empty = random | src/pages/Workshop.tsx:1490 |  |
| 64 | Ngẫu nhiên | Random | src/pages/Workshop.tsx:1500 |  |
| 65 | Đang đưa vào hàng đợi… | Adding to the queue… | src/pages/Workshop.tsx:1527 |  |
| 66 | Tạo {0} ảnh (batch) | Generate {0} images (batch) | src/pages/Workshop.tsx:1529 |  |
| 67 | Tạo ảnh | Create | src/pages/Workshop.tsx:1530 |  |
| 68 | Ẩn prompt | Hide prompts | src/pages/Workshop.tsx:1554 |  |
| 69 | Hiện tất cả prompt | Show all prompts | src/pages/Workshop.tsx:1554 |  |
| 70 | Bỏ lọc theo task ✕ | Clear task filter ✕ | src/pages/Workshop.tsx:1560 |  |
| 71 | Chưa có ảnh nào. Tạo ảnh xong sẽ hiện ở đây. | No images yet. Generated images will appear here. | src/pages/Workshop.tsx:1569 |  |
| 72 | Không có ảnh nào khớp bộ lọc. | No images match the filter. | src/pages/Workshop.tsx:1570 |  |
| 73 | Không tải được ảnh | Could not load the image | src/pages/Workshop.tsx:1604 |  |
| 74 | Kiểm tra file có trong thư mục output không, rồi                             xem log (Cài đặt → Nhật ký) dòng "Job xong". | Check that the file is in the output folder, then                             check the log (Settings → Log) for the "Job done" line. | src/pages/Workshop.tsx:1611 |  |
| 75 | Thử tải lại | Try reloading | src/pages/Workshop.tsx:1624 |  |
| 76 | • Ref tự động | • Auto ref | src/pages/Workshop.tsx:1654 |  |
| 77 | Hiện prompt | Show prompt | src/pages/Workshop.tsx:1675 |  |
| 78 | Tạo lại | Regenerate | src/pages/Workshop.tsx:1687 |  |
| 79 | Mở thư mục chứa ảnh | Open the folder containing the image | src/pages/Workshop.tsx:1693 |  |
| 80 | Thư mục | Folder | src/pages/Workshop.tsx:1696 |  |
| 81 | Xóa task này (chỉ xóa trong app, file gốc vẫn nằm ở thư mục output) | Delete this task (removes it from the app only; the original file stays in the output folder) | src/pages/Workshop.tsx:1705 |  |
| 82 | Tạo hàng loạt (Batch) | Batch create | src/pages/Workshop.tsx:1728 |  |
| 83 | Đánh số thứ tự 1. 2. 3... trước mỗi prompt khác nhau để phân               biệt. | Number each different prompt 1. 2. 3... to tell them               apart. | src/pages/Workshop.tsx:1731 |  |
| 84 | Ý tưởng (cho AI soạn batch) | Idea (for AI batch writing) | src/pages/Workshop.tsx:1736 |  |
| 85 | Nhập ý tưởng — vd: cô gái mặc áo dài trắng (tiếng Việt cũng được) | Enter an idea — e.g. a girl in a white ao dai (Vietnamese works too) | src/pages/Workshop.tsx:1743 |  |
| 86 | 1. cô gái đi dạo trên phố cổ Hà Nội lúc bình minh,    áo dài trắng, nắng sớm xuyên qua tán cây 2. cô gái ngồi ở bến xe bus, trời đang mưa ... | 1. a girl strolling through Hanoi's Old Quarter at dawn,    white ao dai, early sunlight through the trees 2. a girl sitting at a bus stop while it rains ... | src/pages/Workshop.tsx:1751 |  |
| 87 | • khoảng {0} phút trở lên (mỗi ảnh \~2 phút) | • about {0} minutes or more (each image \~2 minutes) | src/pages/Workshop.tsx:1758 |  |
| 88 | Nhờ agent dịch ý tưởng sang tiếng Anh rồi soạn batch 10 prompt theo Style và Chủ đề | Ask the agent to translate the idea into English and write a batch of 10 prompts by Style and Topic | src/pages/Workshop.tsx:1767 |  |
| 89 | Nạp prompt | Load prompts | src/pages/Workshop.tsx:1785 |  |
| 90 | Lăn chuột / chụm 2 ngón để đổi mức phóng đại (1x–5x) | Scroll / pinch with 2 fingers to change zoom (1x–5x) | src/pages/Workshop.tsx:1916 |  |
| 91 | Chuyển ảnh sang video H3 — sắp có | Convert image to H3 video — coming soon | src/pages/Workshop.tsx:1929 |  |
| 92 | Đã gửi H3! | Sent to H3! | src/pages/Workshop.tsx:1932 |  |
| 93 | Đổi style (tag + preset prompt của ảnh) | Change style (the image's tag + prompt preset) | src/pages/Workshop.tsx:1964 |  |
| 94 | So sánh ảnh tạo lại | Compare regenerated image | src/pages/Workshop.tsx:1988 |  |
| 95 | Ảnh mới chạy với seed khác — chọn 1 trong 3: | The new image ran with a different seed — choose 1 of 3: | src/pages/Workshop.tsx:1991 |  |
| 96 | Ảnh cũ | Old image | src/pages/Workshop.tsx:1996 |  |
| 97 | Ảnh mới | New image | src/pages/Workshop.tsx:1997 |  |
| 98 | Lưu ảnh mới (ghi đè) | Save new image (overwrite) | src/pages/Workshop.tsx:2019 |  |
| 99 | Hủy (giữ ảnh cũ) | Cancel (keep old image) | src/pages/Workshop.tsx:2026 |  |
| 100 | Tạo lại (thay seed) | Regenerate (change seed) | src/pages/Workshop.tsx:2033 |  |
| 101 | File ảnh bị loại sẽ đưa vào Recycle Bin (cần đặt thư mục output               trong Cài đặt). | Discarded image files go to the Recycle Bin (requires an output folder               set in Settings). | src/pages/Workshop.tsx:2037 |  |

| 102 | ComfyUI chưa chạy — kiểm tra lại ở Cài đặt | ComfyUI is not running — check again in Settings | src/pages/Workshop.tsx:556 | bổ sung khi nối i18n |
| 103 | Nhập prompt hoặc ý tưởng trước đã | Enter a prompt or an idea first | src/pages/Workshop.tsx:576 | bổ sung khi nối i18n |
| 104 | Đã đưa batch {0} ảnh vào hàng đợi | Queued a batch of {0} images | src/pages/Workshop.tsx:647 | bổ sung khi nối i18n |
| 105 | Đã đưa {0} prompt vào hàng đợi | Queued {0} prompts | src/pages/Workshop.tsx:648 | bổ sung khi nối i18n |
| 106 | Batch thất bại: {0} | Batch failed: {0} | src/pages/Workshop.tsx:659 | bổ sung khi nối i18n |
| 107 | Chọn agent ở header để dùng AI soạn prompt | Pick an agent in the header to use AI prompt writing | src/pages/Workshop.tsx:978 | bổ sung khi nối i18n |
| 108 | Nhập ý tưởng vào ô Prompt trước đã | Enter an idea in the Prompt box first | src/pages/Workshop.tsx:983 | bổ sung khi nối i18n |
| 109 | Soạn prompt thất bại: {0} | Prompt writing failed: {0} | src/pages/Workshop.tsx:996 | bổ sung khi nối i18n |
| 110 | Đã soạn prompt — xem lại rồi nhấn Tạo ảnh | Prompt written — review it, then press Create | src/pages/Workshop.tsx:1000 | bổ sung khi nối i18n |
| 111 | Nhập ý tưởng vào ô Ý tưởng trước đã | Enter an idea in the Idea box first | src/pages/Workshop.tsx:1023 | bổ sung khi nối i18n |
| 112 | Soạn batch thất bại: {0} | Batch writing failed: {0} | src/pages/Workshop.tsx:1036 | bổ sung khi nối i18n |
| 113 | Đã soạn batch 10 prompt — xem lại rồi nhấn Nạp prompt | Wrote a batch of 10 prompts — review, then press Load prompts | src/pages/Workshop.tsx:1040 | bổ sung khi nối i18n |
| 114 | Xóa các task đã xong/lỗi/hủy | Delete finished/failed/cancelled tasks | src/pages/Workshop.tsx:1078 | bổ sung khi nối i18n |
| 115 | Dọn xong | Cleaned up | src/pages/Workshop.tsx:1081 | bổ sung khi nối i18n |
| 116 | Chưa có task nào. Nhập prompt rồi bấm Tạo ảnh. | No tasks yet. Enter a prompt and press Create. | src/pages/Workshop.tsx:1087 | bổ sung khi nối i18n |
| 117 | Bấm để lọc gallery theo task này | Click to filter the gallery by this task | src/pages/Workshop.tsx:1099 | bổ sung khi nối i18n |
| 118 | Hủy task đang chạy | Cancel the running task | src/pages/Workshop.tsx:1128 | bổ sung khi nối i18n |
| 119 | Xóa task | Delete task | src/pages/Workshop.tsx:1142 | bổ sung khi nối i18n |
| 120 | Batch đang chạy — máy sẽ không ngủ tới khi xong. | Batch running — the machine will stay awake until it finishes. | src/pages/Workshop.tsx:1156 | bổ sung khi nối i18n |
| 121 | Lưu ý: với workflow này Full nhỏ hơn Draft. | Note: with this workflow, Full is smaller than Draft. | src/pages/Workshop.tsx:1304 | bổ sung khi nối i18n |
| 122 | Đặt 16MP | Set 16MP | src/pages/Workshop.tsx:1316 | bổ sung khi nối i18n |
| 123 | Prompt (Sử dụng tiếng Anh khi tắt AI) | Prompt (use English when AI is off) | src/pages/Workshop.tsx:1324 | bổ sung khi nối i18n |
| 124 | Sử dụng AI soạn prompt ✨ | Write prompt with AI ✨ | src/pages/Workshop.tsx:1345 | bổ sung khi nối i18n |
| 125 | Picture 1 — ảnh để edit (nhận diện) | Picture 1 — image to edit (identity) | src/pages/Workshop.tsx:1397 | bổ sung khi nối i18n |

| 126 | (Theo workflow) | (From workflow) | src/pages/Workshop.tsx:1263 | bổ sung khi nối i18n |

## 3. Xưởng chỉnh sửa (364 chuỗi)

*Tên/mô tả 23 công cụ, tham số, hàng đợi, kết quả, so sánh.*

| # | Tiếng Việt | English | Vị trí | Ghi chú |
| --- | --- | --- | --- | --- |
| 1 | Kéo để so sánh trước / sau | Drag to compare before / after | src/components/edit/CompareSlider.tsx:57 |  |
| 2 | TRƯỚC | BEFORE | src/components/edit/CompareSlider.tsx:85 |  |
| 3 | Không đọc được ảnh | Could not read the image | src/components/edit/ResultCard.tsx:51 |  |
| 4 | Bỏ qua | Skipped | src/components/edit/ResultCard.tsx:94 |  |
| 5 | PNG trong suốt | Transparent PNG | src/components/edit/ResultCard.tsx:117 |  |
| 6 | Sửa thất bại | Edit failed | src/components/edit/ResultCard.tsx:124 |  |
| 7 | Mô tả ở dưới | Description below | src/components/edit/ResultCard.tsx:126 |  |
| 8 | Đã bỏ qua | Skipped | src/components/edit/ResultCard.tsx:127 |  |
| 9 | So sánh | Compare | src/components/edit/ResultCard.tsx:181 |  |
| 10 | Sửa tiếp | Edit more | src/components/edit/ResultCard.tsx:187 |  |
| 11 | Mở ảnh | Open image | src/components/edit/ResultCard.tsx:211 |  |
| 12 | Sao chép mô tả | Copy description | src/components/edit/ResultCard.tsx:221 |  |
| 13 | Chạy lại | Run again | src/components/edit/ResultCard.tsx:230 |  |
| 14 | Xóa kết quả này | Delete this result | src/components/edit/ResultCard.tsx:237 |  |
| 15 | Mức sửa (giữ ảnh gốc ↔ đổi mạnh) | Edit strength (keep original ↔ change strongly) | src/components/edit/ToolParams.tsx:57 |  |
| 16 | Engine phục hồi | Restore engine | src/components/edit/ToolParams.tsx:71 |  |
| 17 | Qwen (mặt nhỏ rõ hơn) | Qwen (clearer small faces) | src/components/edit/ToolParams.tsx:77 |  |
| 18 | Xóa xước & vết bẩn | Remove scratches & stains | src/components/edit/ToolParams.tsx:82 |  |
| 19 | xước, nứt, bụi, ố mốc, nếp gấp | scratches, cracks, dust, mold spots, creases | src/components/edit/ToolParams.tsx:85 |  |
| 20 | Khử ố & mờ màu | Remove yellowing & faded colors | src/components/edit/ToolParams.tsx:88 |  |
| 21 | màu phai, ngả vàng, bạc màu | faded colors, yellowing, washed-out tones | src/components/edit/ToolParams.tsx:91 |  |
| 22 | Làm nét chi tiết | Sharpen details | src/components/edit/ToolParams.tsx:94 |  |
| 23 | Tô màu ảnh đen trắng | Colorize black-and-white photos | src/components/edit/ToolParams.tsx:99 |  |
| 24 | màu tự nhiên đúng thời kỳ | natural, period-accurate colors | src/components/edit/ToolParams.tsx:102 |  |
| 25 | Làm rõ khuôn mặt | Enhance faces | src/components/edit/ToolParams.tsx:105 |  |
| 26 | phục hồi riêng vùng mặt, giữ nhận diện | restores the face area only, keeping identity | src/components/edit/ToolParams.tsx:108 |  |
| 27 | Làm sạch sơ bộ | Pre-clean | src/components/edit/ToolParams.tsx:111 |  |
| 28 | khử ố + khử nhiễu nhẹ trước khi phục hồi | light de-yellowing + denoising before restoration | src/components/edit/ToolParams.tsx:114 |  |
| 29 | Cường độ phục hồi | Restore intensity | src/components/edit/ToolParams.tsx:117 |  |
| 30 | Ảnh rách/mất góc: vẽ mask lên vùng hư hỏng để phục hồi đúng chỗ đó. | Torn/missing-corner photos: paint a mask over the damaged area to restore exactly there. | src/components/edit/ToolParams.tsx:127 |  |
| 31 | Ảnh rách/mất góc: chuyển sang Ảnh đơn để vẽ mask vùng hư hỏng. | Torn/missing-corner photos: switch to Single image to paint a mask over the damaged area. | src/components/edit/ToolParams.tsx:128 |  |
| 32 | Kích thước đầu ra | Output size | src/components/edit/ToolParams.tsx:137 |  |
| 33 | Giữ nguyên gốc | Keep original | src/components/edit/ToolParams.tsx:143 |  |
| 34 | 16MP (rõ nét) | 16MP (sharp) | src/components/edit/ToolParams.tsx:145 |  |
| 35 | Số px nới thêm mỗi phía. AI vẽ tiếp cảnh vào phần mới. | Pixels to extend on each side. AI paints the scene into the new area. | src/components/edit/ToolParams.tsx:158 |  |
| 36 | Trái | Left | src/components/edit/ToolParams.tsx:164 |  |
| 37 | Phải | Right | src/components/edit/ToolParams.tsx:165 |  |
| 38 | Trên | Top | src/components/edit/ToolParams.tsx:166 |  |
| 39 | Dưới | Bottom | src/components/edit/ToolParams.tsx:167 |  |
| 40 | Dọc 256 | Vertical 256 | src/components/edit/ToolParams.tsx:208 |  |
| 41 | Đều 256 | Even 256 | src/components/edit/ToolParams.tsx:219 |  |
| 42 | Lanczos — nhanh nhất | Lanczos — fastest | src/components/edit/ToolParams.tsx:235 |  |
| 43 | ESRGAN x4plus — ảnh thật | ESRGAN x4plus — real photos | src/components/edit/ToolParams.tsx:239 |  |
| 44 | Kích thước đích | Target size | src/components/edit/ToolParams.tsx:242 |  |
| 45 | Nâng nét sau upscale | Sharpen after upscale | src/components/edit/ToolParams.tsx:256 |  |
| 46 | Không | None | src/components/edit/ToolParams.tsx:262 |  |
| 47 | Nhẹ | Light | src/components/edit/ToolParams.tsx:263 |  |
| 48 | Vừa | Medium | src/components/edit/ToolParams.tsx:264 |  |
| 49 | Mạnh | Strong | src/components/edit/ToolParams.tsx:265 |  |
| 50 | Anime hợp ảnh vẽ/tranh, x4plus hợp ảnh thật. Đích cần hơn hệ             số của model thì app chạy thêm lượt ESRGAN. | Anime suits drawings/paintings, x4plus suits real photos. If the target exceeds the             model's factor, the app runs extra ESRGAN passes. | src/components/edit/ToolParams.tsx:268 |  |
| 51 | Chế độ | Mode | src/components/edit/ToolParams.tsx:281 |  |
| 52 | Chỉ khử nhiễu | Denoise only | src/components/edit/ToolParams.tsx:288 |  |
| 53 | Chỉ nâng nét | Sharpen only | src/components/edit/ToolParams.tsx:289 |  |
| 54 | Cả hai | Both | src/components/edit/ToolParams.tsx:290 |  |
| 55 | Model nâng nét | Sharpening model | src/components/edit/ToolParams.tsx:293 |  |
| 56 | Nhẹ — nhanh | Light — fast | src/components/edit/ToolParams.tsx:299 |  |
| 57 | Chuẩn — đẹp | Standard — best quality | src/components/edit/ToolParams.tsx:300 |  |
| 58 | Hệ số nâng nét | Sharpening factor | src/components/edit/ToolParams.tsx:304 |  |
| 59 | Cạnh dài 3000px | Long edge 3000px | src/components/edit/ToolParams.tsx:310 |  |
| 60 | Khử nhiễu tự động | Auto denoise | src/components/edit/ToolParams.tsx:328 |  |
| 61 | app tự đo mức nhiễu | the app measures the noise level | src/components/edit/ToolParams.tsx:331 |  |
| 62 | Mức khử nhiễu | Denoise level | src/components/edit/ToolParams.tsx:335 |  |
| 63 | Tự động: ảnh đêm nhiễu hạt thì khử nhiễu, ảnh nhỏ/crop sâu thì             nâng 2–4x. Khử nhiễu chạy trước nâng nét. | Auto: grainy night photos get denoised, small/deep-cropped images get             upscaled 2–4x. Denoising runs before sharpening. | src/components/edit/ToolParams.tsx:342 |  |
| 64 | Mịn da giữ vân (xóa mụn, thâm, bọng mắt) | Smooth skin, keep texture (remove acne, dark spots, eye bags) | src/components/edit/ToolParams.tsx:354 |  |
| 65 | Trắng răng | Whiten teeth | src/components/edit/ToolParams.tsx:361 |  |
| 66 | Sáng mắt | Brighten eyes | src/components/edit/ToolParams.tsx:369 |  |
| 67 | Giảm bóng dầu | Reduce oily shine | src/components/edit/ToolParams.tsx:376 |  |
| 68 | Giữ nguyên lỗ chân lông và nhận diện. Ảnh không có mặt sẽ bỏ             qua. | Keeps pores and identity intact. Images without a face are skipped. | src/components/edit/ToolParams.tsx:397 |  |
| 69 | Nền màu | Color background | src/components/edit/ToolParams.tsx:414 |  |
| 70 | Nền ảnh khác | Another image as background | src/components/edit/ToolParams.tsx:415 |  |
| 71 | Màu nền | Background color | src/components/edit/ToolParams.tsx:419 |  |
| 72 | Làm mịn viền | Feather edges | src/components/edit/ToolParams.tsx:443 |  |
| 73 | Không chọn ảnh nền thì nhập prompt ở ô PROMPT H3 bên dưới —             AI tạo nền từ prompt rồi ghép chủ thể lên. | If no background image is chosen, enter a prompt in the H3 PROMPT box below —             AI creates the background from the prompt and composites the subject onto it. | src/components/edit/ToolParams.tsx:461 |  |
| 74 | Hòa sáng với nền mới bằng AI | Blend lighting with the new background using AI | src/components/edit/ToolParams.tsx:474 |  |
| 75 | đổ bóng + khớp màu nhiệt | casts shadows + matches color temperature | src/components/edit/ToolParams.tsx:477 |  |
| 76 | Chế độ cân bằng | Balance mode | src/components/edit/ToolParams.tsx:486 |  |
| 77 | Tự động chuẩn | Auto standard | src/components/edit/ToolParams.tsx:492 |  |
| 78 | Theo ảnh mẫu | Match a sample image | src/components/edit/ToolParams.tsx:493 |  |
| 79 | Cường độ | Intensity | src/components/edit/ToolParams.tsx:496 |  |
| 80 | Ảnh mẫu (mọi ảnh khớp theo ảnh này) | Sample image (every image is matched to this one) | src/components/edit/ToolParams.tsx:510 |  |
| 81 | Nhiệt độ màu (Temp) | Color temperature (Temp) | src/components/edit/ToolParams.tsx:517 |  |
| 82 | Tự động | Auto | src/components/edit/ToolParams.tsx:521 |  |
| 83 | Độ sáng | Brightness | src/components/edit/ToolParams.tsx:534 |  |
| 84 | Tương phản | Contrast | src/components/edit/ToolParams.tsx:542 |  |
| 85 | AI tự tính từng ảnh và đưa về mức chuẩn đồng đều; kéo thanh để             chỉnh tay thêm. | AI computes each image and brings it to an even standard level; drag the sliders to             fine-tune manually. | src/components/edit/ToolParams.tsx:550 |  |
| 86 | Độ bão hòa | Saturation | src/components/edit/ToolParams.tsx:588 |  |
| 87 | Đổi sáng thật bằng AI | Relight for real with AI | src/components/edit/ToolParams.tsx:616 |  |
| 88 | chạy trong hàng đợi | runs in the queue | src/components/edit/ToolParams.tsx:619 |  |
| 89 | Ánh sáng mới | New lighting | src/components/edit/ToolParams.tsx:622 |  |
| 90 | vd: nắng hoàng hôn ấm từ bên trái | e.g. warm sunset light from the left | src/components/edit/ToolParams.tsx:628 |  |
| 91 | Hàng loạt chỉ chạy phần chỉnh sáng nhanh. Đổi sáng thật bằng               AI nằm ở Ảnh đơn. | Batch mode only runs the quick lighting adjustments. Real AI relighting               is in Single image. | src/components/edit/ToolParams.tsx:635 |  |
| 92 | Tự động căn thẳng chân trời | Auto-straighten the horizon | src/components/edit/ToolParams.tsx:671 |  |
| 93 | Góc xoay tay | Manual rotation angle | src/components/edit/ToolParams.tsx:677 |  |
| 94 | Tỷ lệ cắt | Crop ratio | src/components/edit/ToolParams.tsx:686 |  |
| 95 | Vị trí cắt | Crop position | src/components/edit/ToolParams.tsx:694 |  |
| 96 | Góc xoay tối đa | Maximum rotation angle | src/components/edit/ToolParams.tsx:707 |  |
| 97 | Ảnh không rõ chân trời sẽ giữ nguyên góc và ghi chú trong kết             quả. | Images without a clear horizon keep their angle, noted in the result. | src/components/edit/ToolParams.tsx:719 |  |
| 98 | Vùng watermark | Watermark area | src/components/edit/ToolParams.tsx:731 |  |
| 99 | Khung chữ nhật | Rectangle frame | src/components/edit/ToolParams.tsx:734 |  |
| 100 | Vẽ mask | Paint mask | src/components/edit/ToolParams.tsx:735 |  |
| 101 | Tự động tìm | Auto-detect | src/components/edit/ToolParams.tsx:736 |  |
| 102 | 1 mask dùng chung cho cả batch | 1 shared mask for the whole batch | src/components/edit/ToolParams.tsx:761 |  |
| 103 | watermark cùng vị trí | watermark in the same position | src/components/edit/ToolParams.tsx:764 |  |
| 104 | Mức sửa | Strength | src/components/edit/ToolParams.tsx:768 |  |
| 105 | AI lấp vùng watermark theo bối cảnh xung quanh; ngoài vùng             mask giữ nguyên 100%. | AI fills the watermark area from the surrounding scene; outside the             mask stays 100% unchanged. | src/components/edit/ToolParams.tsx:776 |  |
| 106 | File logo (PNG nền trong suốt) | Logo file (transparent PNG) | src/components/edit/ToolParams.tsx:787 |  |
| 107 | Chưa chọn logo | No logo selected | src/components/edit/ToolParams.tsx:792 |  |
| 108 | Chọn logo thất bại: {0} | Failed to select logo: {0} | src/components/edit/ToolParams.tsx:804 |  |
| 109 | Chọn… | Choose… | src/components/edit/ToolParams.tsx:808 |  |
| 110 | Vị trí | Position | src/components/edit/ToolParams.tsx:812 |  |
| 111 | Trên trái | Top left | src/components/edit/ToolParams.tsx:815 |  |
| 112 | Trên phải | Top right | src/components/edit/ToolParams.tsx:816 |  |
| 113 | Dưới trái | Bottom left | src/components/edit/ToolParams.tsx:817 |  |
| 114 | Dưới phải | Bottom right | src/components/edit/ToolParams.tsx:818 |  |
| 115 | Giữa | Center | src/components/edit/ToolParams.tsx:819 |  |
| 116 | Kích thước (% chiều rộng ảnh) | Size (% of image width) | src/components/edit/ToolParams.tsx:826 |  |
| 117 | Độ rõ | Opacity | src/components/edit/ToolParams.tsx:835 |  |
| 118 | Định dạng ra | Output format | src/components/edit/ToolParams.tsx:858 |  |
| 119 | Chất lượng | Quality | src/components/edit/ToolParams.tsx:871 |  |
| 120 | Cạnh dài tối đa (px, trống = giữ nguyên) | Maximum long edge (px, empty = keep original) | src/components/edit/ToolParams.tsx:878 |  |
| 121 | Ảnh mặt nguồn (khuôn mặt muốn ghép vào) | Source face image (the face to swap in) | src/components/edit/ToolParams.tsx:919 |  |
| 122 | Ghép mọi khuôn mặt trong ảnh (tắt = chỉ mặt lớn nhất) | Swap every face (off = largest face only) | src/components/edit/ToolParams.tsx:925 |  |
| 123 | Ảnh mặt nguồn nên rõ mặt, nhìn thẳng, đủ sáng. Lần đầu chạy app             tải model ghép mặt (\~730 MB) rồi dùng offline. Muốn mặt nét hơn             sau khi ghép, chạy tiếp Hậu kỳ chân dung hoặc Upscale. | The source face image should show a clear face, looking straight at the camera, in good light. On first run the app downloads the face-swap models (\~730 MB), then works offline. For a sharper face after swapping, run Portrait retouch or Upscale next. | src/components/edit/ToolParams.tsx:929 |  |
| 124 | Ảnh trang phục (mẫu mặc sẵn hoặc ảnh sản phẩm) | Outfit image (worn sample or product photo) | src/components/edit/ToolParams.tsx:941 |  |
| 125 | Tách trang phục sạch từ ảnh đính kèm trước khi mặc | Isolate the outfit from the attached image first | src/components/edit/ToolParams.tsx:948 |  |
| 126 | Mô tả trang phục (khi không có ảnh, hoặc bổ sung) | Outfit description (when no image, or as extra detail) | src/components/edit/ToolParams.tsx:953 |  |
| 127 | vd: áo dài trắng thêu hoa sen, váy dạ hội đỏ xẻ tà… | e.g. white ao dai with lotus embroidery, red evening gown with a slit… | src/components/edit/ToolParams.tsx:957 |  |
| 128 | áo dài trắng thêu hoa sen | white ao dai with lotus embroidery | src/components/edit/ToolParams.tsx:962 |  |
| 129 | váy dạ hội đỏ xẻ tà | red evening gown with a slit | src/components/edit/ToolParams.tsx:963 |  |
| 130 | vest đen lịch lãm | elegant black suit | src/components/edit/ToolParams.tsx:964 |  |
| 131 | áo thun trắng và quần jean | white t-shirt and jeans | src/components/edit/ToolParams.tsx:965 |  |
| 132 | váy hoa mùa hè | summer floral dress | src/components/edit/ToolParams.tsx:966 |  |
| 133 | áo khoác phao ấm | warm puffer jacket | src/components/edit/ToolParams.tsx:967 |  |
| 134 | đầm cưới trắng ren | white lace wedding dress | src/components/edit/ToolParams.tsx:968 |  |
| 135 | đồ thể thao năng động | dynamic sportswear | src/components/edit/ToolParams.tsx:969 |  |
| 136 | Mức thay trang phục | Outfit change strength | src/components/edit/ToolParams.tsx:983 |  |
| 137 | Có ảnh trang phục thì người trong ảnh nguồn sẽ mặc đúng bộ             đó; chỉ gõ mô tả thì H3 tự tạo trang phục theo mô tả. Mô             tả tiếng Việt được Agent dịch sang tiếng Anh giàu chi             tiết. Giữ nguyên mặt, tư thế và bối cảnh. | With an outfit image, the person in the source image will wear exactly that outfit; with only a description, H3 creates the outfit from the description. Vietnamese descriptions are translated by the Agent into detailed English. Face, pose and background stay unchanged. | src/components/edit/ToolParams.tsx:991 |  |
| 138 | AI đọc ảnh và viết mô tả tiếng Việt kèm gợi ý sửa. Kết quả hiện           trên card, bấm Sao chép để lấy text làm prompt. | AI reads the image and writes a Vietnamese description with editing suggestions. The result appears on the card; click Copy to use the text as a prompt. | src/components/edit/ToolParams.tsx:1002 |  |
| 139 | Biểu cảm mẫu — đã chọn {0} | Sample expressions — {0} selected | src/components/edit/ToolParams.tsx:1047 |  |
| 140 | Thêm biểu cảm khác | Add another expression | src/components/edit/ToolParams.tsx:1069 |  |
| 141 | vd: khóc rơm rớm nước mắt, lè lưỡi tinh nghịch | e.g. teary-eyed, playfully sticking out her tongue | src/components/edit/ToolParams.tsx:1077 |  |
| 142 | Thêm | Add | src/components/edit/ToolParams.tsx:1080 |  |
| 143 | Bỏ biểu cảm này | Remove this expression | src/components/edit/ToolParams.tsx:1094 |  |
| 144 | Mức biểu cảm | Expression strength | src/components/edit/ToolParams.tsx:1111 |  |
| 145 | Chưa chọn biểu cảm nào — bấm vào biểu cảm mẫu để chọn. | No expression selected yet — click a sample expression to select it. | src/components/edit/ToolParams.tsx:1121 |  |
| 146 | Sẽ tạo {0} ảnh, mỗi ảnh một biểu cảm — giữ nguyên người, tư thế, trang phục và bối cảnh, chỉ đổi nét mặt. | Will create {0} images, one expression each — same person, pose, outfit and background, only the facial expression changes. | src/components/edit/ToolParams.tsx:1122 |  |
| 147 | Số ảnh ghép | Number of images | src/components/edit/ToolParams.tsx:1205 |  |
| 148 | Đang có {0} ảnh nguồn — cần thêm {1} ảnh nữa. | Currently {0} source images — need {1} more. | src/components/edit/ToolParams.tsx:1221 |  |
| 149 | Đang có {0} ảnh nguồn — sẽ dùng {1} ảnh đầu. | Currently {0} source images — the first {1} will be used. | src/components/edit/ToolParams.tsx:1223 |  |
| 150 | Thêm ảnh ở phần Ảnh nguồn, số trong ô là thứ tự ảnh. | Add images in the Source images section; the number in each cell is the image order. | src/components/edit/ToolParams.tsx:1225 |  |
| 151 | Số trong ô là thứ tự ảnh. | The number in each cell is the image order. | src/components/edit/ToolParams.tsx:1226 |  |
| 152 | Mẫu khung dọc | Portrait layouts | src/components/edit/ToolParams.tsx:1229 |  |
| 153 | Mẫu khung ngang | Landscape layouts | src/components/edit/ToolParams.tsx:1230 |  |
| 154 | Tỉ lệ khung hình | Aspect ratio | src/components/edit/ToolParams.tsx:1242 |  |
| 155 | Kích thước ra (cạnh dài) | Output size (long edge) | src/components/edit/ToolParams.tsx:1249 |  |
| 156 | Khoảng cách | Gap | src/components/edit/ToolParams.tsx:1263 |  |
| 157 | Ảnh nền | Background image | src/components/edit/ToolParams.tsx:1315 |  |
| 158 | Chưa chọn ảnh | No image chosen | src/components/edit/ToolParams.tsx:1358 |  |
| 159 | Xóa ảnh nền | Remove background image | src/components/edit/ToolParams.tsx:1383 |  |
| 160 | Preset màu (xem trước trên ảnh đầu danh sách) | Color presets (preview on the first image in the list) | src/components/edit/ToolParams.tsx:1490 |  |
| 161 | Chưa có ảnh | No image yet | src/components/edit/ToolParams.tsx:1529 |  |
| 162 | File .cube của bạn (để trống = dùng preset) | Your .cube file (leave empty to use a preset) | src/components/edit/ToolParams.tsx:1569 |  |
| 163 | Chọn file .cube thất bại: {0} | Failed to select .cube file: {0} | src/components/edit/ToolParams.tsx:1584 |  |
| 164 | Chọn .cube… | Choose .cube… | src/components/edit/ToolParams.tsx:1588 |  |
| 165 | Bấm chạy là áp preset lên toàn bộ danh sách. | Press Run to apply the preset to the whole list. | src/components/edit/ToolParams.tsx:1599 |  |
| 166 | Tính năng sửa ảnh chưa sẵn sàng (main process chưa đăng ký kênh edit) | Image editing is not ready yet (the main process has not registered the edit channel) | src/components/edit/api.ts:13 |  |
| 167 | Phục hồi ảnh cũ | Restore old photo | src/lib/editTools.ts:47 |  |
| 168 | Cứu ảnh thật hư hỏng: xước, ố vàng, mờ, rách góc | Rescue damaged real photos: scratches, yellowing, blur, torn corners | src/lib/editTools.ts:51 |  |
| 169 | Sửa prompt | Prompt edit | src/lib/editTools.ts:55 |  |
| 170 | Viết yêu cầu, H3 sửa trên ảnh tham chiếu | Write a request; H3 edits on the reference image | src/lib/editTools.ts:60 |  |
| 171 | Xóa vật thể | Remove object | src/lib/editTools.ts:64 |  |
| 172 | Vẽ mask vùng cần xóa, H3 lấp theo bối cảnh | Paint a mask over the area to remove; H3 fills it from the scene | src/lib/editTools.ts:69 |  |
| 173 | Thay vùng | Replace region | src/lib/editTools.ts:73 |  |
| 174 | Vẽ mask + mô tả vùng mới | Paint a mask + describe the new content | src/lib/editTools.ts:79 |  |
| 175 | Mở rộng | Expand | src/lib/editTools.ts:83 |  |
| 176 | Nới khung theo 4 hướng, H3 vẽ tiếp cảnh | Expand the frame in 4 directions; H3 continues the scene | src/lib/editTools.ts:87 |  |
| 177 | Khử nhiễu & Nâng nét | Denoise & sharpen | src/lib/editTools.ts:91 |  |
| 178 | Cứu ảnh đêm nhiễu hạt, nâng 2–4x ảnh crop sâu | Rescue grainy night photos; upscale deep crops 2–4x | src/lib/editTools.ts:95 |  |
| 179 | Nâng cỡ ảnh 2–4x hoặc tới 16MP bằng Lanczos / ESRGAN | Upscale images 2–4x or up to 16MP with Lanczos / ESRGAN | src/lib/editTools.ts:103 |  |
| 180 | Hậu kỳ chân dung | Portrait retouch | src/lib/editTools.ts:107 |  |
| 181 | Mịn da giữ vân, trắng răng, sáng mắt, giảm bóng dầu | Smooth skin keeping texture, whiten teeth, brighten eyes, reduce oily shine | src/lib/editTools.ts:111 |  |
| 182 | Xóa nền | Remove background | src/lib/editTools.ts:115 |  |
| 183 | Tách nền: PNG trong suốt / nền màu / nền ảnh | Remove background: transparent PNG / color background / image background | src/lib/editTools.ts:119 |  |
| 184 | Đổi nền | Change background | src/lib/editTools.ts:123 |  |
| 185 | Thay nền bằng ảnh khác, hòa viền tự nhiên | Replace the background with another image, with natural edge blending | src/lib/editTools.ts:127 |  |
| 186 | Cân bằng sáng & màu | Auto balance | src/lib/editTools.ts:131 |  |
| 187 | Tự đưa sáng/màu/Temp/Tint về mức chuẩn đồng đều | Automatically bring light/color/Temp/Tint to a consistent standard level | src/lib/editTools.ts:135 |  |
| 188 | Áp màu mẫu .cube hoặc preset có sẵn, 1 click | Apply a .cube color file or a built-in preset in 1 click | src/lib/editTools.ts:143 |  |
| 189 | Ánh sáng | Lighting | src/lib/editTools.ts:147 |  |
| 190 | Sáng/tương phản/màu; đổi sáng thật bằng H3 | Brightness/contrast/color; relight for real with H3 | src/lib/editTools.ts:151 |  |
| 191 | Biểu cảm | Expressions | src/lib/editTools.ts:155 |  |
| 192 | Tạo 2–8 biểu cảm khác nhau cho ảnh đang chọn | Create 2–8 different expressions for the selected image | src/lib/editTools.ts:159 |  |
| 193 | Phong cách | Style | src/lib/editTools.ts:163 |  |
| 194 | Đổi phong cách vẽ, giữ bố cục và chủ thể | Change the art style while keeping composition and subject | src/lib/editTools.ts:167 |  |
| 195 | Cắt & căn thẳng | Crop & straighten | src/lib/editTools.ts:171 |  |
| 196 | Tự xoay thẳng chân trời + cắt theo tỷ lệ | Auto-straighten the horizon + crop to ratio | src/lib/editTools.ts:175 |  |
| 197 | Xóa watermark | Remove watermark | src/lib/editTools.ts:179 |  |
| 198 | Khoanh vùng watermark, H3 khôi phục nền sau nó | Mark the watermark area; H3 restores the background behind it | src/lib/editTools.ts:184 |  |
| 199 | Chèn logo | Insert logo | src/lib/editTools.ts:188 |  |
| 200 | Đóng logo theo vị trí, độ mờ, kích thước | Stamp a logo with position, opacity and size controls | src/lib/editTools.ts:192 |  |
| 201 | Nén & định dạng | Compress & format | src/lib/editTools.ts:196 |  |
| 202 | Đổi PNG/JPG/WebP, nén, thu nhỏ cạnh dài | Convert PNG/JPG/WebP, compress, shrink the long edge | src/lib/editTools.ts:200 |  |
| 203 | Ghép ảnh | Collage | src/lib/editTools.ts:204 |  |
| 204 | Ghép nhiều ảnh thành lưới / hàng / cột | Combine multiple images into a grid / row / column | src/lib/editTools.ts:208 |  |
| 205 | Thay trang phục | Change outfit | src/lib/editTools.ts:212 |  |
| 206 | Mặc trang phục từ ảnh mẫu hoặc mô tả | Dress from a sample image or description | src/lib/editTools.ts:216 |  |
| 207 | Đổi mặt (Face swap) | Face swap | src/lib/editTools.ts:220 |  |
| 208 | Ghép khuôn mặt từ ảnh mẫu vào ảnh | Swap a face from a sample image | src/lib/editTools.ts:224 |  |
| 209 | Mô tả ảnh | Describe image | src/lib/editTools.ts:228 |  |
| 210 | AI đọc ảnh, viết mô tả + gợi ý sửa | AI reads the image and writes a description + editing suggestions | src/lib/editTools.ts:232 |  |
| 211 | Điện ảnh | Cinematic | src/lib/editTools.ts:270 |  |
| 212 | Sơn dầu | Oil painting | src/lib/editTools.ts:272 |  |
| 213 | Cổ điển | Classic | src/lib/editTools.ts:274 |  |
| 214 | Tối giản | Minimalist | src/lib/editTools.ts:275 |  |
| 215 | Gốc | Original | src/lib/editTools.ts:288 |  |
| 216 | Cười nhẹ ấm áp | Warm gentle smile | src/lib/editTools.ts:406 |  |
| 217 | Cười tươi rạng rỡ | Bright radiant smile | src/lib/editTools.ts:407 |  |
| 218 | Nháy mắt tinh nghịch | Playful wink | src/lib/editTools.ts:408 |  |
| 219 | Ngạc nhiên | Surprised | src/lib/editTools.ts:409 |  |
| 220 | Trầm ngâm suy nghĩ | Thoughtful and pensive | src/lib/editTools.ts:410 |  |
| 221 | Tự tin nhếch môi | Confident smirk | src/lib/editTools.ts:411 |  |
| 222 | Ngượng ngùng dịu dàng | Shy and gentle | src/lib/editTools.ts:412 |  |
| 223 | Nghiêm túc điềm tĩnh | Serious and calm | src/lib/editTools.ts:413 |  |
| 224 | Chờ | Queued | src/pages/EditTab.tsx:66 |  |
| 225 | Đang sửa | Editing | src/pages/EditTab.tsx:67 |  |
| 226 | Lỗi | Error | src/pages/EditTab.tsx:69 |  |
| 227 | Đã hủy | Cancelled | src/pages/EditTab.tsx:70 |  |
| 228 | Batch xong — chọn công cụ tiếp theo hoặc dùng kết quả làm nguồn | Batch done — choose the next tool or use the results as source | src/pages/EditTab.tsx:372 |  |
| 229 | Sửa ảnh lỗi: {0} | Image editing failed: {0} | src/pages/EditTab.tsx:402 |  |
| 230 | Xong {0}: {1}/{2} ảnh | Done {0}: {1}/{2} images | src/pages/EditTab.tsx:413 |  |
| 231 | Đọc ảnh thất bại: {0} | Failed to read image: {0} | src/pages/EditTab.tsx:542 |  |
| 232 | Chọn ảnh thất bại: {0} | Failed to select image: {0} | src/pages/EditTab.tsx:553 |  |
| 233 | Không lấy được đường dẫn file — dùng nút Chọn ảnh | Could not get the file path — use the Choose image button | src/pages/EditTab.tsx:575 |  |
| 234 | Không lấy được đường dẫn file — dùng nút Chọn thư mục | Could not get the file path — use the Choose folder button | src/pages/EditTab.tsx:585 |  |
| 235 | Thư mục không có ảnh PNG/JPG/WebP nào | The folder contains no PNG/JPG/WebP images | src/pages/EditTab.tsx:620 |  |
| 236 | Quét thư mục thất bại: {0} | Failed to scan folder: {0} | src/pages/EditTab.tsx:623 |  |
| 237 | Chọn thư mục thất bại: {0} | Failed to select folder: {0} | src/pages/EditTab.tsx:634 |  |
| 238 | Lượt này ước tính dùng \~{0} token Gemini (ngưỡng hỏi: {1}). Tiếp tục? | This run is estimated to use \~{0} Gemini tokens (ask threshold: {1}). Continue? | src/pages/EditTab.tsx:652 |  |
| 239 | Đã khoanh vùng watermark ({0} token) — kéo lại khung nếu chưa đúng | Watermark area marked ({0} tokens) — drag the box again if it is not right | src/pages/EditTab.tsx:676 |  |
| 240 | Không thấy watermark rõ — khoanh tay bằng khung chữ nhật | No clear watermark found — mark it manually with a rectangle | src/pages/EditTab.tsx:679 |  |
| 241 | Tìm watermark thất bại: {0} | Failed to find watermark: {0} | src/pages/EditTab.tsx:682 |  |
| 242 | Thấy {0} khuôn mặt | Found {0} face(s) | src/pages/EditTab.tsx:696 |  |
| 243 | Không thấy mặt trong ảnh này | No face found in this image | src/pages/EditTab.tsx:697 |  |
| 244 | Nhận diện mặt thất bại: {0} | Face detection failed: {0} | src/pages/EditTab.tsx:700 |  |
| 245 | Chọn thư mục và tick ít nhất 1 ảnh | Select a folder and tick at least 1 image | src/pages/EditTab.tsx:712 |  |
| 246 | Chọn ảnh nguồn trước đã | Select a source image first | src/pages/EditTab.tsx:713 |  |
| 247 | Kéo khung quanh vùng watermark trước đã | Drag a box around the watermark area first | src/pages/EditTab.tsx:728 |  |
| 248 | Vẽ mask vùng watermark trước đã | Paint a mask over the watermark area first | src/pages/EditTab.tsx:732 |  |
| 249 | Vẽ mask vùng cần sửa trước đã | Paint a mask over the area to edit first | src/pages/EditTab.tsx:740 |  |
| 250 | Nhập yêu cầu sửa trước đã | Enter an edit request first | src/pages/EditTab.tsx:748 |  |
| 251 | Chọn ảnh nền mới trước đã | Select a new background image first | src/pages/EditTab.tsx:752 |  |
| 252 | Chọn ảnh nền trước đã | Select a background image first | src/pages/EditTab.tsx:760 |  |
| 253 | Chọn file logo trước đã | Select a logo file first | src/pages/EditTab.tsx:764 |  |
| 254 | Chọn preset màu hoặc file .cube trước đã | Select a color preset or a .cube file first | src/pages/EditTab.tsx:772 |  |
| 255 | Chọn ảnh mẫu trước đã | Select a sample image first | src/pages/EditTab.tsx:780 |  |
| 256 | Mô tả ánh sáng mới trước đã | Describe the new lighting first | src/pages/EditTab.tsx:788 |  |
| 257 | Ghép ảnh cần ít nhất 2 ảnh | Collage needs at least 2 images | src/pages/EditTab.tsx:792 |  |
| 258 | Nhập số px mở rộng ít nhất 1 phía | Enter expansion pixels for at least 1 side | src/pages/EditTab.tsx:802 |  |
| 259 | Đã đưa vào hàng đợi ({0} ảnh) | Added to queue ({0} images) | src/pages/EditTab.tsx:857 |  |
| 260 | Mô tả xong {0}/{1} ảnh | Described {0}/{1} images | src/pages/EditTab.tsx:938 |  |
| 261 | Chọn agent ở header (cần API key) để chạy công cụ này | Select an agent in the header (API key required) to run this tool | src/pages/EditTab.tsx:948 |  |
| 262 | Đang chạy… | Running… | src/pages/EditTab.tsx:979 |  |
| 263 | Chạy thất bại: {0} | Run failed: {0} | src/pages/EditTab.tsx:991 |  |
| 264 | Đã dừng batch | Batch stopped | src/pages/EditTab.tsx:1014 |  |
| 265 | Dừng batch thất bại: {0} | Failed to stop batch: {0} | src/pages/EditTab.tsx:1017 |  |
| 266 | Đã lấy {0} kết quả làm nguồn cho lượt sau | Set {0} results as source for the next run | src/pages/EditTab.tsx:1034 |  |
| 267 | Lấy kết quả làm nguồn thất bại: {0} | Failed to set results as source: {0} | src/pages/EditTab.tsx:1036 |  |
| 268 | Mở so sánh thất bại: {0} | Failed to open comparison: {0} | src/pages/EditTab.tsx:1051 |  |
| 269 | Đã lấy kết quả làm ảnh nguồn — chọn công cụ sửa tiếp | Result set as source image — choose a tool to keep editing | src/pages/EditTab.tsx:1064 |  |
| 270 | Đang chạy lại… | Re-running… | src/pages/EditTab.tsx:1097 |  |
| 271 | Đã đưa vào hàng đợi | Added to queue | src/pages/EditTab.tsx:1101 |  |
| 272 | Chạy lại thất bại: {0} | Re-run failed: {0} | src/pages/EditTab.tsx:1105 |  |
| 273 | Đã lưu: {0} | Saved: {0} | src/pages/EditTab.tsx:1124 |  |
| 274 | Đã chấp nhận kết quả | Result accepted | src/pages/EditTab.tsx:1125 |  |
| 275 | Chấp nhận thất bại: {0} | Accept failed: {0} | src/pages/EditTab.tsx:1128 |  |
| 276 | Đã lưu {0}/{1} kết quả | Saved {0}/{1} results | src/pages/EditTab.tsx:1153 |  |
| 277 | Xóa kết quả thất bại: {0} | Failed to delete result: {0} | src/pages/EditTab.tsx:1167 |  |
| 278 | Đã sao chép mô tả | Description copied | src/pages/EditTab.tsx:1179 |  |
| 279 | Sao chép thất bại | Copy failed | src/pages/EditTab.tsx:1181 |  |
| 280 | Nhập tên thông số trước đã | Enter a preset name first | src/pages/EditTab.tsx:1213 |  |
| 281 | Đã lưu thông số "{0}" | Saved preset "{0}" | src/pages/EditTab.tsx:1225 |  |
| 282 | Lưu thông số thất bại: {0} | Failed to save preset: {0} | src/pages/EditTab.tsx:1227 |  |
| 283 | Đã áp thông số "{0}" | Applied preset "{0}" | src/pages/EditTab.tsx:1239 |  |
| 284 | Xóa thông số thất bại: {0} | Failed to delete preset: {0} | src/pages/EditTab.tsx:1250 |  |
| 285 | Chạy mô tả (API • tốn token) ({0} ảnh) | Run description (API • uses tokens) ({0} images) | src/pages/EditTab.tsx:1280 |  |
| 286 | Chạy mô tả (API • tốn token) | Run description (API • uses tokens) | src/pages/EditTab.tsx:1281 |  |
| 287 | ⚡ Thực thi ngay ({0} ảnh) | ⚡ Run now ({0} images) | src/pages/EditTab.tsx:1285 |  |
| 288 | ⚡ Thực thi ngay | ⚡ Run now | src/pages/EditTab.tsx:1286 |  |
| 289 | Đưa vào hàng đợi ({0} ảnh) | Add to queue ({0} images) | src/pages/EditTab.tsx:1288 |  |
| 290 | Đưa vào hàng đợi | Add to queue | src/pages/EditTab.tsx:1288 |  |
| 291 | Bút vẽ mask | Mask brush | src/pages/EditTab.tsx:1333 |  |
| 292 | Tẩy | Eraser | src/pages/EditTab.tsx:1339 |  |
| 293 | Xóa mask | Clear mask | src/pages/EditTab.tsx:1348 |  |
| 294 | Cỡ bút | Brush size | src/pages/EditTab.tsx:1350 |  |
| 295 | Đầu ra | Output | src/pages/EditTab.tsx:1406 |  |
| 296 | Thư mục đích (trống = cạnh ảnh nguồn) | Destination folder (empty = next to source image) | src/pages/EditTab.tsx:1415 |  |
| 297 | Đích… | Destination… | src/pages/EditTab.tsx:1429 |  |
| 298 | Định dạng: Giữ gốc | Format: Keep original | src/pages/EditTab.tsx:1443 |  |
| 299 | Định dạng: PNG | Format: PNG | src/pages/EditTab.tsx:1444 |  |
| 300 | Định dạng: JPG | Format: JPG | src/pages/EditTab.tsx:1445 |  |
| 301 | Định dạng: WebP | Format: WebP | src/pages/EditTab.tsx:1446 |  |
| 302 | Tiền tố tên file | Filename prefix | src/pages/EditTab.tsx:1451 |  |
| 303 | Bỏ qua ảnh đã có | Skip existing images | src/pages/EditTab.tsx:1464 |  |
| 304 | Giữ thư mục con | Keep subfolders | src/pages/EditTab.tsx:1476 |  |
| 305 | Thông số đã lưu | Saved presets | src/pages/EditTab.tsx:1485 |  |
| 306 | (Chọn thông số đã lưu) | (Select a saved preset) | src/pages/EditTab.tsx:1495 |  |
| 307 | Xóa thông số đã lưu này | Delete this saved preset | src/pages/EditTab.tsx:1505 |  |
| 308 | Tên thông số… | Preset name… | src/pages/EditTab.tsx:1519 |  |
| 309 | Lưu thông số | Save preset | src/pages/EditTab.tsx:1525 |  |
| 310 | Công cụ này dùng API — tốn token Gemini. | This tool uses an API — it consumes Gemini tokens. | src/pages/EditTab.tsx:1538 |  |
| 311 | Bấm là chạy ngay, kết quả hiện tức thì. | Runs instantly when clicked; results appear right away. | src/pages/EditTab.tsx:1540 |  |
| 312 | Chạy trong Danh sách Task, xong sẽ hiện kết quả ở cột phải. | Runs in the Task list; results appear in the right column when done. | src/pages/EditTab.tsx:1541 |  |
| 313 | Danh sách Task | Tasks | src/pages/EditTab.tsx:1548 |  |
| 314 | Hủy | Cancel | src/pages/EditTab.tsx:1592 |  |
| 315 | Chưa có task sửa ảnh nào. Chọn ảnh rồi bấm chạy. | No image editing tasks yet. Select an image and press Run. | src/pages/EditTab.tsx:1599 |  |
| 316 | Sửa ảnh | Edit | src/pages/EditTab.tsx:1616 |  |
| 317 | Xóa task khỏi danh sách | Remove task from list | src/pages/EditTab.tsx:1650 |  |
| 318 | Chế độ sửa | Mode | src/pages/EditTab.tsx:1676 |  |
| 319 | Ảnh đơn | Single | src/pages/EditTab.tsx:1686 |  |
| 320 | Hàng loạt | Batch | src/pages/EditTab.tsx:1696 |  |
| 321 | Ảnh nguồn | Source image | src/pages/EditTab.tsx:1702 |  |
| 322 | Thêm ảnh | Add image | src/pages/EditTab.tsx:1736 |  |
| 323 | Chọn ảnh khác… | Choose another image… | src/pages/EditTab.tsx:1772 |  |
| 324 | Bấm để chọn ảnh, hoặc kéo thả ảnh vào đây | Click to choose an image, or drag and drop here | src/pages/EditTab.tsx:1785 |  |
| 325 | Công cụ sửa | Tools | src/pages/EditTab.tsx:1789 |  |
| 326 | Ảnh hàng loạt | Batch images | src/pages/EditTab.tsx:1795 |  |
| 327 | Thư mục chứa ảnh… | Folder containing images… | src/pages/EditTab.tsx:1814 |  |
| 328 | Chọn thư mục… | Choose folder… | src/pages/EditTab.tsx:1821 |  |
| 329 | Bấm vào ảnh để chọn/bỏ chọn | Click an image to select/deselect it | src/pages/EditTab.tsx:1842 |  |
| 330 | Chọn tất cả | Select all | src/pages/EditTab.tsx:1853 |  |
| 331 | Bỏ chọn | Deselect | src/pages/EditTab.tsx:1859 |  |
| 332 | Chọn thư mục hoặc kéo thả ảnh vào đây | Select a folder or drag and drop images here | src/pages/EditTab.tsx:1866 |  |
| 333 | Công cụ hàng loạt | Batch tools | src/pages/EditTab.tsx:1872 |  |
| 334 | Chạy từng công cụ một: chạy xong mới chọn được công cụ tiếp               theo, kết quả tự thành nguồn cho lượt sau. | Run one tool at a time: finish a run before choosing the next tool; results automatically become the source for the next run. | src/pages/EditTab.tsx:1874 |  |
| 335 | Thông số áp cho tất cả | Settings applied to all | src/pages/EditTab.tsx:1884 |  |
| 336 | Vùng watermark (vẽ trên ảnh đầu danh sách) | Watermark area (drawn on the first image in the list) | src/pages/EditTab.tsx:1908 |  |
| 337 | Yêu cầu sửa | Edit request | src/pages/EditTab.tsx:1935 |  |
| 338 | vd: Xóa người đàn ông phía sau, giữ nguyên cô gái và bối cảnh | e.g. Remove the man in the back, keep the girl and the background unchanged | src/pages/EditTab.tsx:1940 |  |
| 339 | PROMPT H3 — SỬA TRÊN ẢNH THAM CHIẾU (Picture 1) | H3 PROMPT — EDIT ON THE REFERENCE IMAGE (Picture 1) | src/pages/EditTab.tsx:1948 |  |
| 340 | Điền lại mẫu | Refill template | src/pages/EditTab.tsx:1955 |  |
| 341 | Prompt H3 gửi kèm khi chạy… | H3 prompt sent when running… | src/pages/EditTab.tsx:1967 |  |
| 342 | Tự điền theo mẫu của công cụ — sửa tay được trước khi chạy. | Auto-filled from the tool template — you can edit it before running. | src/pages/EditTab.tsx:1970 |  |
| 343 | Model nhẹ | Light model | src/pages/EditTab.tsx:1979 |  |
| 344 | chạy nhanh hơn trên máy 8GB | runs faster on 8GB machines | src/pages/EditTab.tsx:1982 |  |
| 345 | Bật | On | src/pages/EditTab.tsx:2001 |  |
| 346 | Tắt | Off | src/pages/EditTab.tsx:2001 |  |
| 347 | Đang chạy: {0} | Running: {0} | src/pages/EditTab.tsx:2059 |  |
| 348 | Đang chờ… | Waiting… | src/pages/EditTab.tsx:2060 |  |
| 349 | Dừng batch | Stop batch | src/pages/EditTab.tsx:2066 |  |
| 350 | ComfyUI chưa chạy — mở ComfyUI rồi chạy lại. | ComfyUI is not running — start ComfyUI and try again. | src/pages/EditTab.tsx:2103 |  |
| 351 | Dừng | Stop | src/pages/EditTab.tsx:2122 |  |
| 352 | Lỗi ({0}) | Failed ({0}) | src/pages/EditTab.tsx:2150 |  |
| 353 | Bỏ qua ({0}) | Skipped ({0}) | src/pages/EditTab.tsx:2151 |  |
| 354 | Chấp nhận tất cả | Accept all | src/pages/EditTab.tsx:2171 |  |
| 355 | Chưa có kết quả nào. Chọn ảnh, chọn công cụ rồi bấm chạy. | No results yet. Select an image, choose a tool, then press Run. | src/pages/EditTab.tsx:2177 |  |
| 356 | xếp hàng sau ảnh đang sửa | queued after the image being edited | src/pages/EditTab.tsx:2207 |  |
| 357 | Đóng | Close | src/pages/EditTab.tsx:2254 |  |
| 358 | Sửa tiếp từ kết quả | Keep editing from result | src/pages/EditTab.tsx:2269 |  |
| 359 | Chấp nhận | Accept | src/pages/EditTab.tsx:2278 |  |
| 360 | Đã lưu | Saved | src/pages/EditTab.tsx:2282 |  |
| 361 | Bỏ ảnh này | Discard this image | src/pages/EditTab.tsx:2381 |  |

| 362 | Lề | Margin | src/components/edit/ToolParams.tsx:836 | bổ sung khi nối i18n |

| 363 | {0} đang chạy | {0} running | src/pages/EditTab.tsx:1552 | bổ sung khi nối i18n |
| 364 | Xong ({0}) | Done ({0}) | src/pages/EditTab.tsx:2148 | bổ sung khi nối i18n |

## 4. Cài đặt (112 chuỗi)

*API, General, Output, Sửa ảnh, Nhật ký, About.*

| # | Tiếng Việt | English | Vị trí | Ghi chú |
| --- | --- | --- | --- | --- |
| 1 | Mở file log thất bại: {0} | Failed to open log file: {0} | src/pages/Settings.tsx:184 |  |
| 2 | Đã xóa log | Log cleared | src/pages/Settings.tsx:195 |  |
| 3 | Xóa log thất bại: {0} | Failed to clear log: {0} | src/pages/Settings.tsx:199 |  |
| 4 | Đang tải cài đặt… | Loading settings… | src/pages/Settings.tsx:206 |  |
| 5 | Đã lưu cài đặt | Settings saved | src/pages/Settings.tsx:230 |  |
| 6 | Lưu thất bại: {0} | Save failed: {0} | src/pages/Settings.tsx:234 |  |
| 7 | Style #{0}: chưa nhập tên | Style #{0}: name is empty | src/pages/Settings.tsx:261 |  |
| 8 | Style "{0}": thư mục phải là slug [a-z0-9-], không dấu/khoảng trắng (vd realistic) | Style "{0}": folder must be a slug [a-z0-9-], no diacritics or spaces (e.g. realistic) | src/pages/Settings.tsx:266 |  |
| 9 | Thư mục "{0}" bị trùng — mỗi style 1 thư mục riêng | Folder "{0}" is duplicated — each style needs its own folder | src/pages/Settings.tsx:271 |  |
| 10 | Đã lưu danh sách style | Style list saved | src/pages/Settings.tsx:285 |  |
| 11 | Chủ đề #{0}: chưa nhập tên | Topic #{0}: name is empty | src/pages/Settings.tsx:306 |  |
| 12 | Chủ đề "{0}" bị trùng tên | Topic "{0}" has a duplicate name | src/pages/Settings.tsx:310 |  |
| 13 | Đã lưu danh sách chủ đề | Topic list saved | src/pages/Settings.tsx:322 |  |
| 14 | Chưa nhập tên agent | Agent name is empty | src/pages/Settings.tsx:341 |  |
| 15 | Chưa nhập API Key | API Key is empty | src/pages/Settings.tsx:345 |  |
| 16 | Agent "{0}" đã có — mỗi agent 1 tên riêng | Agent "{0}" already exists — each agent needs a unique name | src/pages/Settings.tsx:356 |  |
| 17 | Đã lưu agent | Agent saved | src/pages/Settings.tsx:375 |  |
| 18 | Đã thêm agent — chọn ở menu agent trên header | Agent added — select it in the agent menu on the header | src/pages/Settings.tsx:375 |  |
| 19 | API đúng — tìm thấy {0} model | API OK — found {0} models | src/pages/Settings.tsx:416 |  |
| 20 | API lỗi: {0} | API error: {0} | src/pages/Settings.tsx:417 |  |
| 21 | Kiểm tra thất bại: {0} | Check failed: {0} | src/pages/Settings.tsx:423 |  |
| 22 | Nhật ký (log) | Log | src/pages/Settings.tsx:460 |  |
| 23 | Số token API đã dùng / còn lại. App chưa gọi API nên chưa                   có số liệu — số liệu sẽ hiện sau khi agent dùng API key ở                   dưới. | API tokens used / remaining. The app has not called the API yet, so there is no data — figures will appear after an agent uses an API key below. | src/pages/Settings.tsx:510 |  |
| 24 | Token đã dùng | Tokens used | src/pages/Settings.tsx:517 |  |
| 25 | Token còn lại | Tokens remaining | src/pages/Settings.tsx:521 |  |
| 26 | Giới hạn token (0 = không đặt giới hạn) | Token limit (0 = no limit) | src/pages/Settings.tsx:530 |  |
| 27 | (đổi ở menu agent                   trên header — menu chỉ liệt kê agent đã nhập key). Nhập                   tên, URL và API key của agent để agent soạn prompt bằng AI                   thật thay cho mẫu cố định. Key chỉ lưu trên máy này (file                   settings.json). | (switch in the agent menu on the header — the menu only lists agents with a key entered). Enter an agent name, URL and API key so the agent writes prompts with real AI instead of fixed templates. The key is stored only on this computer (settings.json file). | src/pages/Settings.tsx:553 |  |
| 28 | Chưa có agent nào — nhập tên, URL và API key ở dưới để                     thêm. | No agents yet — enter a name, URL and API key below to add one. | src/pages/Settings.tsx:562 |  |
| 29 | đang chọn | selected | src/pages/Settings.tsx:576 |  |
| 30 | (chưa nhập URL) | (no URL entered) | src/pages/Settings.tsx:586 |  |
| 31 | Đang kiểm tra… | Checking… | src/pages/Settings.tsx:595 |  |
| 32 | Kiểm tra API | Check API | src/pages/Settings.tsx:596 |  |
| 33 | Sửa | Edit | src/pages/Settings.tsx:601 |  |
| 34 | Xóa | Delete | src/pages/Settings.tsx:607 |  |
| 35 | Sửa agent | Edit agent | src/pages/Settings.tsx:629 |  |
| 36 | Thêm agent mới | Add new agent | src/pages/Settings.tsx:629 |  |
| 37 | Dán API key vào đây | Paste the API key here | src/pages/Settings.tsx:688 |  |
| 38 | Ẩn API key | Hide API key | src/pages/Settings.tsx:693 |  |
| 39 | Hiện API key | Show API key | src/pages/Settings.tsx:693 |  |
| 40 | Lưu agent | Save agent | src/pages/Settings.tsx:709 |  |
| 41 | + Thêm agent | + Add agent | src/pages/Settings.tsx:709 |  |
| 42 | Lấy API key | Get API key | src/pages/Settings.tsx:738 |  |
| 43 | App nối ComfyUI đang chạy trên máy này. ComfyUI chưa chạy                   thì nút Tạo ảnh sẽ báo rõ. | The app connects to ComfyUI running on this computer. If ComfyUI is not running, the Generate button will say so clearly. | src/pages/Settings.tsx:784 |  |
| 44 | Trống = dùng workflow v8 đi kèm app | Empty = use the bundled v8 workflow | src/pages/Settings.tsx:799 |  |
| 45 | Chọn file… | Choose file… | src/pages/Settings.tsx:812 |  |
| 46 | Mặc định: workflows/minimax\_h3\_image\_8gb\_vram\_original.json                   đi kèm app (39 node, single-pass, không facepass). | Default: workflows/minimax\_h3\_image\_8gb\_vram\_original.json bundled with the app (39 nodes, single-pass, no facepass). | src/pages/Settings.tsx:816 |  |
| 47 | Thư mục output của ComfyUI | ComfyUI output folder | src/pages/Settings.tsx:823 |  |
| 48 | Vd: C:\\ComfyUI\\output — để mở thư mục / đưa file loại vào Recycle Bin | E.g. C:\\ComfyUI\\output — for opening the folder / sending rejected files to the Recycle Bin | src/pages/Settings.tsx:831 |  |
| 49 | Giải phóng VRAM sau mỗi ảnh | Free VRAM after each image | src/pages/Settings.tsx:860 |  |
| 50 | Mặc định app chỉ giải phóng VRAM trước và sau mỗi batch. Chỉ                 bật mục này khi VRAM căng — vì mỗi lần giải phóng là lần sau                 model phải load lại từ đầu (chậm hơn). | By default the app only frees VRAM before and after each batch. Only enable this when VRAM is tight — each free forces the model to reload from scratch next time (slower). | src/pages/Settings.tsx:864 |  |
| 51 | Kiểm tra workflow | Check workflow | src/pages/Settings.tsx:871 |  |
| 52 | Đọc file workflow + hỏi ComfyUI để biết app tìm thấy các                   node Prompt / Seed / Picture 1 / Tỉ lệ chưa. | Read the workflow file and ask ComfyUI whether the app found the Prompt / Seed / Picture 1 / Aspect nodes. | src/pages/Settings.tsx:874 |  |
| 53 | Kiểm tra node | Check nodes | src/pages/Settings.tsx:883 |  |
| 54 | Số node | Node count | src/pages/Settings.tsx:895 |  |
| 55 | không tìm thấy | not found | src/pages/Settings.tsx:903 |  |
| 56 | Node Tỉ lệ | Aspect node | src/pages/Settings.tsx:934 |  |
| 57 | Node Kích thước (16 MP) | Size node (16 MP) | src/pages/Settings.tsx:942 |  |
| 58 | Tỉ lệ có sẵn | Available aspect ratios | src/pages/Settings.tsx:963 |  |
| 59 | Ngôn ngữ giao diện | Interface language | src/pages/Settings.tsx:977 |  |
| 60 | Tiếng Việt | Vietnamese | src/pages/Settings.tsx:988 |  |
| 61 | Tiếng Anh | English | src/pages/Settings.tsx:989 |  |
| 62 | Ngôn ngữ áp dụng ngay sau khi lưu. Một số thông báo chi tiết vẫn có thể hiển thị tiếng Việt. | Language applies immediately after saving. Some detailed messages may still show in Vietnamese. | src/pages/Settings.tsx:994 |  |
| 63 | Màu giao diện | Interface theme | src/pages/Settings.tsx:1002 |  |
| 64 | Tối | Dark | src/pages/Settings.tsx:1013 |  |
| 65 | Sáng | Light | src/pages/Settings.tsx:1014 |  |
| 66 | Giao diện sáng sẽ áp dụng ở bản sau — hiện app dùng giao                   diện tối. | The light theme will arrive in a later version — the app currently uses the dark theme. | src/pages/Settings.tsx:1016 |  |
| 67 | Tỉ lệ mặc định | Default aspect ratio | src/pages/Settings.tsx:1031 |  |
| 68 | Số lượng mặc định (batch) | Default count (batch) | src/pages/Settings.tsx:1055 |  |
| 69 | Kích thước mặc định | Default size | src/pages/Settings.tsx:1074 |  |
| 70 | LoRA da mặt thật. Bật thì mỗi ảnh tự gắn LoRA + trigger                   "Facial Realism: ". Chỉnh nhanh ở form Xưởng tạo ảnh. | Realistic-skin LoRA. When on, every image gets the LoRA plus the "Facial Realism: " trigger. Quick-adjust in the Create form. | src/pages/Settings.tsx:1111 |  |
| 71 | (Tự chọn file Realism) | (Choose a Realism file) | src/pages/Settings.tsx:1157 |  |
| 72 | Làm mới | Refresh | src/pages/Settings.tsx:1168 |  |
| 73 | Chưa thấy file LoRA — kiểm tra ComfyUI đang chạy và thư                     mục models/loras. | No LoRA files found — check that ComfyUI is running and the models/loras folder. | src/pages/Settings.tsx:1173 |  |
| 74 | Kho ảnh close-up | Close-up pool | src/pages/Settings.tsx:1181 |  |
| 75 | Prompt full body của người mà không chọn ảnh tham chiếu                   thì app tự chuẩn bị 1 ảnh close-up làm Picture 1 — ảnh                   toàn thân có tham chiếu chân dung thì da sạch. Nguồn                   close-up chọn ở dưới: tạo mới từ prompt hoặc bốc từ                   kho. Prompt động vật không bị gắn. | For a human full-body prompt with no reference image chosen, the app prepares a close-up as Picture 1 — full-body images with a portrait reference have clean skin. Choose the close-up source below: generate one from the prompt or pick from the pool. Animal prompts are not affected. | src/pages/Settings.tsx:1184 |  |
| 76 | Tự gắn ảnh close-up khi prompt full body | Auto-attach a close-up for full-body prompts | src/pages/Settings.tsx:1201 |  |
| 77 | Thư mục kho | Pool folder | src/pages/Settings.tsx:1206 |  |
| 78 | Để trống = thư mục mặc định | Empty = default folder | src/pages/Settings.tsx:1219 |  |
| 79 | Mở thư mục | Open folder | src/pages/Settings.tsx:1246 |  |
| 80 | Kho hiện có {0} ảnh | Pool currently has {0} images | src/pages/Settings.tsx:1252 |  |
| 81 | Chưa đọc được kho | Could not read the pool | src/pages/Settings.tsx:1253 |  |
| 82 | Style — preset prompt + thư mục lưu ảnh | Style — prompt preset + image folder | src/pages/Settings.tsx:1266 |  |
| 83 | Mỗi style có tên hiển thị, thư mục (slug), hậu tố prompt và                   mô tả bằng tiếng Việt (agent đọc mô tả để viết prompt đúng                   chất style). Ảnh submit mới lưu vào                   h3\_image/&lt;thư-mục&gt;/&lt;thư-mục&gt;\_&lt;chủ-đề&gt;\_00001\_.png                   (thư mục style tạo khi submit lần đầu, đã có thì lưu vào                   đấy). Ảnh đã tạo trước đó vẫn nằm thư mục cũ, không dời                   theo; đổi style trong viewer chỉ đổi tag, không dời file. | Each style has a display name, a folder (slug), a prompt suffix and a Vietnamese description (the agent reads the description to write prompts in that style). New submissions are saved to h3\_image/&lt;folder&gt;/&lt;folder&gt;\_&lt;topic&gt;\_00001\_.png (the style folder is created on first submit, then reused). Previously generated images stay in their old folder and are not moved; changing the style in the viewer only changes the tag, not the file location. | src/pages/Settings.tsx:1269 |  |
| 84 | Tên style (vd Realistic) | Style name (e.g. Realistic) | src/pages/Settings.tsx:1294 |  |
| 85 | thư mục (vd realistic) | folder (e.g. realistic) | src/pages/Settings.tsx:1302 |  |
| 86 | Hậu tố prompt (để trống = không gắn gì) | Prompt suffix (empty = append nothing) | src/pages/Settings.tsx:1310 |  |
| 87 | Mô tả style bằng tiếng Việt — agent đọc để viết prompt đúng chất style | Style description in Vietnamese — the agent reads it to write prompts in this style | src/pages/Settings.tsx:1319 |  |
| 88 | + Thêm style | + Add style | src/pages/Settings.tsx:1333 |  |
| 89 | Lưu danh sách style | Save style list | src/pages/Settings.tsx:1339 |  |
| 90 | Chủ đề — thể loại ảnh cho agent | Topic — image genre for the agent | src/pages/Settings.tsx:1354 |  |
| 91 | Mỗi chủ đề có tên và mô tả bằng tiếng Việt (agent đọc mô tả                   chủ đề cùng với mô tả style để viết prompt đúng loại ảnh).                   Chủ đề không đổi thư mục lưu ảnh và không gắn hậu tố                   prompt. Khác với ô &ldquo;Chủ đề chung&rdquo; của batch                   (text tự do). | Each topic has a name and a Vietnamese description (the agent reads the topic description together with the style description to write prompts for the right kind of image). Topics do not change the save folder and do not append a prompt suffix. Different from the batch &ldquo;Common topic&rdquo; field (free text). | src/pages/Settings.tsx:1357 |  |
| 92 | Tên chủ đề (vd Chân dung) | Topic name (e.g. Portrait) | src/pages/Settings.tsx:1374 |  |
| 93 | Mô tả chủ đề bằng tiếng Việt — agent đọc để viết prompt đúng loại ảnh | Topic description in Vietnamese — the agent reads it to write prompts for this image type | src/pages/Settings.tsx:1383 |  |
| 94 | + Thêm chủ đề | + Add topic | src/pages/Settings.tsx:1392 |  |
| 95 | Lưu danh sách chủ đề | Save topic list | src/pages/Settings.tsx:1398 |  |
| 96 | Nâng nét ảnh (ESRGAN) | Image sharpening (ESRGAN) | src/pages/Settings.tsx:1421 |  |
| 97 | Đường dẫn ESRGAN | ESRGAN path | src/pages/Settings.tsx:1432 |  |
| 98 | Ưu tiên model nhẹ (chạy nhanh hơn trên máy 8GB) | Prefer light models (faster on 8GB machines) | src/pages/Settings.tsx:1462 |  |
| 99 | Công cụ dùng API | API tools | src/pages/Settings.tsx:1468 |  |
| 100 | Trước khi chạy công cụ gắn dấu API, app ước tính số token                   sẽ tốn. Nếu ước tính vượt ngưỡng dưới đây, app sẽ hỏi lại                   trước khi chạy. Đặt 0 để không hỏi. | Before running a tool marked API, the app estimates the tokens it will cost. If the estimate exceeds the threshold below, the app asks before running. Set 0 to never ask. | src/pages/Settings.tsx:1471 |  |
| 101 | Ngưỡng hỏi API (token, 0 = không hỏi) | API ask threshold (tokens, 0 = never ask) | src/pages/Settings.tsx:1476 |  |
| 102 | App ghi lại quá trình chạy (khởi động, submit, job xong/lỗi,                   giải phóng VRAM, lỗi ComfyUI đầy đủ) vào file log — để xem                   lại khi lỗi toast ẩn quá nhanh. | The app logs its activity (startup, submits, job done/failed, VRAM frees, full ComfyUI errors) to a log file — so you can review it when an error toast disappears too fast. | src/pages/Settings.tsx:1500 |  |
| 103 | Đang tải… | Loading… | src/pages/Settings.tsx:1506 |  |
| 104 | Mở file log | Open log file | src/pages/Settings.tsx:1512 |  |
| 105 | Xóa log | Clear log | src/pages/Settings.tsx:1524 |  |
| 106 | Chưa có log. | No log yet. | src/pages/Settings.tsx:1532 |  |
| 107 | Phiên bản | Version | src/pages/Settings.tsx:1551 |  |
| 108 | Workflow mặc định | Default workflow | src/pages/Settings.tsx:1555 |  |
| 109 | Lưu cài đặt | Save settings | src/pages/Settings.tsx:1592 |  |

| 110 | không rõ nguyên nhân | unknown cause | src/pages/Settings.tsx:417 | bổ sung khi nối i18n |

| 111 | Agent đang chọn: | Selected agent: | src/pages/Settings.tsx:550 | bổ sung khi nối i18n |
| 112 | Vd: Gemini | E.g. Gemini | src/pages/Settings.tsx:634 | bổ sung khi nối i18n |

## 5. Chung (renderer) (114 chuỗi)

*Chuỗi dùng chung: style/chủ đề, phân trang, định dạng...*

| # | Tiếng Việt | English | Vị trí | Ghi chú |
| --- | --- | --- | --- | --- |
| 1 | ‹ Trước | ‹ Prev | src/components/Pagination.tsx:32 |  |
| 2 | Hai hàng đều | Two equal rows | src/lib/collageLayouts.ts:99 |  |
| 3 | Lớn trên | Large top | src/lib/collageLayouts.ts:100 |  |
| 4 | Lớn dưới | Large bottom | src/lib/collageLayouts.ts:101 |  |
| 5 | Hai cột dọc | Two vertical columns | src/lib/collageLayouts.ts:102 |  |
| 6 | Lệch cột | Offset columns | src/lib/collageLayouts.ts:103 |  |
| 7 | Hai cột đều | Two equal columns | src/lib/collageLayouts.ts:104 |  |
| 8 | Lớn trái | Large left | src/lib/collageLayouts.ts:105 |  |
| 9 | Lớn phải | Large right | src/lib/collageLayouts.ts:106 |  |
| 10 | Hai hàng | Two rows | src/lib/collageLayouts.ts:107 |  |
| 11 | Lệch hàng | Offset rows | src/lib/collageLayouts.ts:108 |  |
| 12 | Ba hàng đều | Three equal rows | src/lib/collageLayouts.ts:110 |  |
| 13 | Lớn trên, hai dưới | Large top, two below | src/lib/collageLayouts.ts:111 |  |
| 14 | Hai trên, lớn dưới | Two above, large below | src/lib/collageLayouts.ts:112 |  |
| 15 | Lớn giữa | Large center | src/lib/collageLayouts.ts:113 |  |
| 16 | Lớn trái, hai phải | Large left, two right | src/lib/collageLayouts.ts:114 |  |
| 17 | Ba cột đều | Three equal columns | src/lib/collageLayouts.ts:115 |  |
| 18 | Lớn phải, hai trái | Large right, two left | src/lib/collageLayouts.ts:117 |  |
| 19 | Lưới 2×2 | Grid 2×2 | src/lib/collageLayouts.ts:121 |  |
| 20 | Lớn trên, ba dưới | Large top, three below | src/lib/collageLayouts.ts:122 |  |
| 21 | Ba trên, lớn dưới | Three above, large below | src/lib/collageLayouts.ts:123 |  |
| 22 | Bốn hàng | Four rows | src/lib/collageLayouts.ts:124 |  |
| 23 | Lớn trái, ba phải | Large left, three right | src/lib/collageLayouts.ts:125 |  |
| 24 | Lớn phải, ba trái | Large right, three left | src/lib/collageLayouts.ts:128 |  |
| 25 | Bốn cột | Four columns | src/lib/collageLayouts.ts:129 |  |
| 26 | Lớn trên, bốn dưới | Large top, four below | src/lib/collageLayouts.ts:132 |  |
| 27 | Bốn trên, lớn dưới | Four above, large below | src/lib/collageLayouts.ts:133 |  |
| 28 | Trên 2, dưới 3 | Top 2, bottom 3 | src/lib/collageLayouts.ts:134 |  |
| 29 | Trên 3, dưới 2 | Top 3, bottom 2 | src/lib/collageLayouts.ts:135 |  |
| 30 | Chữ L | L shape | src/lib/collageLayouts.ts:136 |  |
| 31 | Lớn trái, bốn phải | Large left, four right | src/lib/collageLayouts.ts:141 |  |
| 32 | Lớn phải, bốn trái | Large right, four left | src/lib/collageLayouts.ts:142 |  |
| 33 | Năm cột | Five columns | src/lib/collageLayouts.ts:145 |  |
| 34 | Lưới 2×3 | Grid 2×3 | src/lib/collageLayouts.ts:147 |  |
| 35 | Lớn trên, năm dưới | Large top, five below | src/lib/collageLayouts.ts:148 |  |
| 36 | Trên 3, dưới 3 | Top 3, bottom 3 | src/lib/collageLayouts.ts:149 |  |
| 37 | Lớn trái, năm phải | Large left, five right | src/lib/collageLayouts.ts:150 |  |
| 38 | Kim tự tháp 1-2-3 | Pyramid 1-2-3 | src/lib/collageLayouts.ts:155 |  |
| 39 | Lưới 3×2 | Grid 3×2 | src/lib/collageLayouts.ts:156 |  |
| 40 | Lớn phải, năm trái | Large right, five left | src/lib/collageLayouts.ts:162 |  |
| 41 | Sáu cột | Six columns | src/lib/collageLayouts.ts:167 |  |
| 42 | Lớn trên, sáu dưới | Large top, six below | src/lib/collageLayouts.ts:170 |  |
| 43 | Trên 3, dưới 4 | Top 3, bottom 4 | src/lib/collageLayouts.ts:171 |  |
| 44 | Trên 4, dưới 3 | Top 4, bottom 3 | src/lib/collageLayouts.ts:172 |  |
| 45 | Lớn trái, sáu phải | Large left, six right | src/lib/collageLayouts.ts:173 |  |
| 46 | Hàng 1-3-3 | Rows 1-3-3 | src/lib/collageLayouts.ts:174 |  |
| 47 | Lớn phải, sáu trái | Large right, six left | src/lib/collageLayouts.ts:176 |  |
| 48 | Cột 1-3-3 | Columns 1-3-3 | src/lib/collageLayouts.ts:179 |  |
| 49 | Lưới 2×4 | Grid 2×4 | src/lib/collageLayouts.ts:181 |  |
| 50 | Lớn trên, bảy dưới | Large top, seven below | src/lib/collageLayouts.ts:182 |  |
| 51 | Trên 4, dưới 4 | Top 4, bottom 4 | src/lib/collageLayouts.ts:183 |  |
| 52 | Lớn trái, bảy phải | Large left, seven right | src/lib/collageLayouts.ts:184 |  |
| 53 | Hàng 2-3-3 | Rows 2-3-3 | src/lib/collageLayouts.ts:190 |  |
| 54 | Lưới 4×2 | Grid 4×2 | src/lib/collageLayouts.ts:191 |  |
| 55 | Lớn phải, bảy trái | Large right, seven left | src/lib/collageLayouts.ts:197 |  |
| 56 | Tám cột | Eight columns | src/lib/collageLayouts.ts:202 |  |
| 57 | Cột 2-3-3 | Columns 2-3-3 | src/lib/collageLayouts.ts:203 |  |
| 58 | Lưới 3×3 | Grid 3×3 | src/lib/collageLayouts.ts:205 |  |
| 59 | Lớn trên, tám dưới | Large top, eight below | src/lib/collageLayouts.ts:206 |  |
| 60 | Lớn trái, tám phải | Large left, eight right | src/lib/collageLayouts.ts:207 |  |
| 61 | Kim tự tháp 1-4-4 | Pyramid 1-4-4 | src/lib/collageLayouts.ts:208 |  |
| 62 | Hàng 2-3-4 | Rows 2-3-4 | src/lib/collageLayouts.ts:209 |  |
| 63 | Lớn phải, tám trái | Large right, eight left | src/lib/collageLayouts.ts:212 |  |
| 64 | Cột 2-3-4 | Columns 2-3-4 | src/lib/collageLayouts.ts:213 |  |
| 65 | Hàng 4-3-2 | Rows 4-3-2 | src/lib/collageLayouts.ts:214 |  |
| 66 | Lưới tự động | Auto grid | src/lib/collageLayouts.ts:258 |  |
| 67 | {0} giây | {0} s | src/lib/format.ts:22 |  |
| 68 | {0} phút {1} giây | {0} min {1} s | src/lib/format.ts:25 |  |
| 69 | Phong cảnh | Landscape | src/lib/fullbody.ts:18 |  |
| 70 | Kiến trúc | Architecture | src/lib/fullbody.ts:19 |  |
| 71 | Nội Thất | Interior | src/lib/fullbody.ts:20 |  |
| 72 | Sản phẩm | Product | src/lib/fullbody.ts:22 |  |
| 73 | Ẩm thực | Food | src/lib/fullbody.ts:23 |  |
| 74 | Để tạo ảnh fullbody rõ nét bắt buộc phải thiết lập kích thước 16MP | To create sharp full-body images, the size must be set to 16MP | src/lib/fullbody.ts:41 |  |
| 75 | {0} MP — Draft (nháp) | {0} MP — Draft | src/lib/sizes.ts:29 |  |
| 76 | Ảnh chụp thật như máy ảnh ghi lại: ánh sáng tự nhiên đúng hướng, màu đúng đời thực, da mịn, đều màu, tự nhiên như thật, không làm mịn quá, không stylize. | A true photograph as a camera captures it: natural light from the right direction, true-to-life colors, smooth even natural skin, no over-smoothing, no stylization. | src/lib/styles.ts:29 |  |
| 77 | Ảnh phim cũ: tông ấm phai màu, hạt film rõ, tương phản dịu, ánh sáng mềm hoài cổ như thập niên 70–90. | Old film photo: warm faded tones, visible film grain, gentle contrast, soft nostalgic light like the 70s–90s. | src/lib/styles.ts:37 |  |
| 78 | Ảnh đen trắng: chỉ có thang xám, tương phản cao, chú trọng ánh sáng, bóng đổ và kết cấu bề mặt, không một chút màu. | Black-and-white photo: grayscale only, high contrast, focused on light, shadows and surface texture, not a hint of color. | src/lib/styles.ts:45 |  |
| 79 | Phong cách anime Nhật: nét vẽ sạch, màu tươi rực, nhân vật mắt to biểu cảm, nền vẽ chi tiết. | Japanese anime style: clean linework, vivid colors, big-eyed expressive characters, detailed drawn backgrounds. | src/lib/styles.ts:53 |  |
| 80 | Siêu thực mơ mộng: vật thể đặt cạnh nhau phi logic, tỉ lệ bất thường, ánh sáng kỳ ảo, cảm giác như trong giấc mơ. | Dreamlike surrealism: illogically juxtaposed objects, unusual proportions, magical light, a dreamlike feeling. | src/lib/styles.ts:61 |  |
| 81 | Tranh sơn dầu trên vải: nét cọ thấy rõ, màu dày xếp lớp, kết cấu vải canvas, ánh sáng hội họa cổ điển. | Oil painting on canvas: visible brushstrokes, thick layered paint, canvas texture, classical painterly light. | src/lib/styles.ts:68 |  |
| 82 | Phác thảo chì tay: nét vẽ mảnh, giấy trắng lộ nền, chi tiết gợi ý không tô kín, cảm giác đang vẽ dở. | Hand pencil sketch: fine lines, white paper showing through, suggested details left unfilled, an unfinished drawing feel. | src/lib/styles.ts:75 |  |
| 83 | Render 3D: bề mặt mịn, ánh sáng studio mềm, chiều sâu rõ, nhân vật như figure phim hoạt hình 3D. | 3D render: smooth surfaces, soft studio light, clear depth, characters like 3D animated film figures. | src/lib/styles.ts:82 |  |
| 84 | Thành phố tương lai: đèn neon xanh-hồng-tím, đường ướt phản chiếu, mưa, khói, công nghệ cao đời sống thấp. | Future city: blue-pink-purple neon lights, wet reflective streets, rain, smoke, high tech low life. | src/lib/styles.ts:90 |  |
| 85 | ngôi nhà ngoại ô | suburban house | src/lib/styles.ts:166 |  |
| 86 | Mô tả style: {0} | Style description: {0} | src/lib/styles.ts:180 |  |
| 87 | Hậu tố prompt: {0} | Prompt suffix: {0} | src/lib/styles.ts:181 |  |
| 88 | Chủ đề: {0} | Topic: {0} | src/lib/styles.ts:183 |  |
| 89 | Mô tả chủ đề: {0} | Topic description: {0} | src/lib/styles.ts:185 |  |
| 90 | Ý tưởng: {0} | Idea: {0} | src/lib/styles.ts:188 |  |
| 91 | Dạng prompt bắt buộc: "tạo một bức ảnh <chủ đề>, với <phong cách>, <nội dung mẫu>" — viết ra tiếng Anh cho H3 theo dạng "a <chủ đề> image in <phong cách> style, <nội dung>" (chủ đề và phong cách lấy đúng từ mục trên, nội dung là ý tưởng đã diễn đạt lại). | Required prompt form: "tạo một bức ảnh <topic>, với <style>, <sample content>" — write it in English for H3 as "a <topic> image in <style> style, <content>" (topic and style taken exactly from the sections above, content is the rephrased idea). | src/lib/styles.ts:194 |  |
| 92 | Viết 1 prompt tạo ảnh đầy đủ theo đúng chất style và đúng chủ đề trên (diễn đạt lại ý tưởng bằng ngôn ngữ của style và chủ đề, không chỉ gắn hậu tố vào cuối). | Write one complete image prompt in exactly the style and topic above (rephrase the idea in the language of the style and topic, do not just append a suffix at the end). | src/lib/styles.ts:197 |  |
| 93 | Ví dụ chuẩn (Style {0}, Chủ đề {1}, Ý tưởng "{2}") — viết đúng theo mẫu này: | Standard example (Style {0}, Topic {1}, Idea "{2}") — follow this template exactly: | src/lib/styles.ts:201 |  |
| 94 | Prompt mẫu: {0} | Sample prompt: {0} | src/lib/styles.ts:202 |  |
| 95 | Giữ nguyên chủ thể người dùng nhập, chỉ diễn đạt lại bằng ngôn ngữ của style và chủ đề đã chọn. | Keep the subject the user entered, only rephrase it in the language of the chosen style and topic. | src/lib/styles.ts:203 |  |
| 96 | Chân dung | Portrait | src/lib/topics.ts:17 |  |
| 97 | Thể thao | Sports | src/lib/topics.ts:18 |  |
| 98 | Thời trang | Fashion | src/lib/topics.ts:19 |  |
| 99 | Nghệ thuật | Art | src/lib/topics.ts:20 |  |
| 100 | Sự kiện | Events | src/lib/topics.ts:21 |  |
| 101 | Phóng sự | Documentary | src/lib/topics.ts:29 |  |
| 102 | Chụp người: mặt, bán thân, toàn thân; biểu cảm, thần thái, ánh sáng chân dung. | People: faces, half-body, full-body; expressions, mood, portrait lighting. | src/lib/topics.ts:36 |  |
| 103 | Vận động và hành động: chuyển động, năng lượng, mồ hôi, sân đấu, khoảnh khắc quyết định. | Sports and action: movement, energy, sweat, the arena, decisive moments. | src/lib/topics.ts:41 |  |
| 104 | Trang phục và phong cách: người mẫu, catwalk, studio, phụ kiện, xu hướng. | Fashion and style: models, catwalk, studio, accessories, trends. | src/lib/topics.ts:46 |  |
| 105 | Sáng tạo và ý tưởng: thử nghiệm, bố cục phá cách, cảm xúc, chất liệu nghệ thuật. | Creativity and ideas: experimentation, bold compositions, emotion, artistic textures. | src/lib/topics.ts:51 |  |
| 106 | Lễ hội, cưới hỏi, biểu diễn, đám đông, khoảnh khắc đáng nhớ của một dịp. | Festivals, weddings, performances, crowds, memorable moments of an occasion. | src/lib/topics.ts:56 |  |
| 107 | Thiên nhiên: núi, biển, rừng, hoàng hôn, thời tiết, không gian rộng. | Nature: mountains, sea, forests, sunsets, weather, open spaces. | src/lib/topics.ts:61 |  |
| 108 | Nhà và công trình: đường nét, hình khối, vật liệu, không gian, ánh sáng kiến trúc. | Buildings and structures: lines, forms, materials, space, architectural light. | src/lib/topics.ts:66 |  |
| 109 | Không gian trong nhà: phòng, đồ nội thất, cách bài trí, ánh sáng nội thất. | Interiors: rooms, furniture, layout, interior lighting. | src/lib/topics.ts:71 |  |
| 110 | Cận cảnh cực gần: chi tiết nhỏ, côn trùng, giọt nước, kết cấu bề mặt. | Extreme close-ups: tiny details, insects, water droplets, surface textures. | src/lib/topics.ts:76 |  |
| 111 | Hàng hóa: chụp quảng cáo, nền sạch, sản phẩm nổi bật, ánh sáng thương mại. | Products: advertising shots, clean backgrounds, standout products, commercial lighting. | src/lib/topics.ts:81 |  |
| 112 | Thiết kế áp phích: bố cục đồ họa, chữ, thông điệp, màu sắc ấn tượng. | Poster design: graphic layouts, typography, messages, striking colors. | src/lib/topics.ts:86 |  |
| 113 | Món ăn và đồ uống: bàn ăn, hơi nóng, màu sắc hấp dẫn, cảm giác ngon miệng. | Food and drinks: dining tables, steam, appetizing colors, a delicious feel. | src/lib/topics.ts:91 |  |
| 114 | Đời thường kể chuyện: khoảnh khắc thật, không dàn dựng, con người và cuộc sống. | Everyday storytelling: real, unstaged moments, people and life. | src/lib/topics.ts:96 |  |

## 6. Hệ thống (main process) (162 chuỗi)

*Lỗi, tiến trình, ghi chú job từ phía hệ thống — phần này trước đây luôn tiếng Việt kể cả khi chọn English.*

| # | Tiếng Việt | English | Vị trí | Ghi chú |
| --- | --- | --- | --- | --- |
| 1 | Upload ảnh thất bại: HTTP {0} {1} | Image upload failed: HTTP {0} {1} | electron/main/comfy.ts:333 |  |
| 2 | ComfyUI không trả prompt\_id | ComfyUI did not return a prompt\_id | electron/main/comfy.ts:858 |  |
| 3 | Submit lỗi | Submit failed | electron/main/comfy.ts:913 |  |
| 4 | nhận: {0} | received: {0} | electron/main/comfy.ts:925 |  |
| 5 | ComfyUI từ chối prompt ({0}): {1} | ComfyUI rejected the prompt ({0}): {1} | electron/main/comfy.ts:931 |  |
| 6 | Submit lỗi — ComfyUI từ chối prompt | Submit failed — ComfyUI rejected the prompt | electron/main/comfy.ts:933 |  |
| 7 | ComfyUI từ chối prompt: {0} | ComfyUI rejected the prompt: {0} | electron/main/comfy.ts:934 |  |
| 8 | ComfyUI từ chối prompt ({0}): {1} {2} | ComfyUI rejected the prompt ({0}): {1} {2} | electron/main/comfy.ts:939 |  |
| 9 | Chưa tìm thấy Real-ESRGAN (realesrgan-ncnn-vulkan.exe) — đặt đường dẫn trong Cài đặt → Sửa ảnh, hoặc cài vào C:\\tools\\realesrgan | Real-ESRGAN not found (realesrgan-ncnn-vulkan.exe) — set its path in Settings → Edit, or install it to C:\\tools\\realesrgan | electron/main/edit/esrgan.ts:39 |  |
| 10 | Không chạy được Real-ESRGAN: {0} | Could not run Real-ESRGAN: {0} | electron/main/edit/esrgan.ts:146 |  |
| 11 | Real-ESRGAN lỗi (mã {0}) — kiểm tra model {1} trong thư mục models cạnh exe. {2} | Real-ESRGAN error (code {0}) — check model {1} in the models folder next to the exe. {2} | electron/main/edit/esrgan.ts:155 |  |
| 12 | Không tìm thấy khuôn mặt trong ảnh mặt nguồn. Chọn ảnh có khuôn mặt rõ, nhìn thẳng. | No face found in the source face image. Choose an image with a clear, front-facing face. | electron/main/edit/faceswap.ts:172 |  |
| 13 | protobuf wire type lạ: {0} | Unknown protobuf wire type: {0} | electron/main/edit/faceswap.ts:239 |  |
| 14 | Không đọc được graph trong file INSwapper | Could not read the graph in the INSwapper file | electron/main/edit/faceswap.ts:251 |  |
| 15 | Không tìm thấy ma trận emap 512x512 trong file INSwapper | Could not find the 512x512 emap matrix in the INSwapper file | electron/main/edit/faceswap.ts:290 |  |
| 16 | Đang đọc khuôn mặt nguồn… | Reading the source face… | electron/main/edit/faceswap.ts:455 |  |
| 17 | Không tìm thấy khuôn mặt nào trong ảnh đích để ghép. | No face found in the target image to swap. | electron/main/edit/faceswap.ts:469 |  |
| 18 | Đang ghép mặt {0}/{1}… | Swapping face {0}/{1}… | electron/main/edit/faceswap.ts:494 |  |
| 19 | Đang ghép mặt… | Swapping face… | electron/main/edit/faceswap.ts:495 |  |
| 20 | ffmpeg chạy quá lâu, đã dừng | ffmpeg took too long and was stopped | electron/main/edit/ffmpeg.ts:102 |  |
| 21 | Không chạy được ffmpeg ({0}): {1}. Cài lại app hoặc kiểm tra ffmpeg-static. | Could not run ffmpeg ({0}): {1}. Reinstall the app or check ffmpeg-static. | electron/main/edit/ffmpeg.ts:117 |  |
| 22 | ffmpeg lỗi (mã {0}): {1} | ffmpeg error (code {0}): {1} | electron/main/edit/ffmpeg.ts:130 |  |
| 23 | Không đọc được kích thước ảnh: {0} | Could not read the image size: {0} | electron/main/edit/ffmpeg.ts:159 |  |
| 24 | Đọc pixel ảnh thất bại: {0} | Failed to read image pixels: {0} | electron/main/edit/ffmpeg.ts:189 |  |
| 25 | Đọc pixel ảnh thất bại | Failed to read image pixels | electron/main/edit/ffmpeg.ts:217 |  |
| 26 | Chưa bật agent — chọn agent Gemini ở thanh trên cùng (công cụ này dùng API, tốn token) | Agent is off — select the Gemini agent in the top bar (this tool uses the API and costs tokens) | electron/main/edit/gemini.ts:26 |  |
| 27 | Agent "{0}" chưa nhập API Key (Cài đặt → API) | Agent "{0}" has no API Key yet (Settings → API) | electron/main/edit/gemini.ts:30 |  |
| 28 | Agent "{0}" chưa nhập URL API (Cài đặt → API) | Agent "{0}" has no API URL yet (Settings → API) | electron/main/edit/gemini.ts:33 |  |
| 29 | Gemini trả về nội dung trống | Gemini returned empty content | electron/main/edit/gemini.ts:90 |  |
| 30 | Gemini lỗi không rõ | Unknown Gemini error | electron/main/edit/gemini.ts:126 |  |
| 31 | Mô tả ảnh này bằng tiếng Việt, ngắn gọn nhưng đủ chi tiết: chủ thể, bối cảnh, ánh sáng, màu sắc, bố cục. Cuối cùng thêm 1-2 gợi ý sửa ảnh nếu thấy điểm chưa đẹp. Chỉ trả nội dung mô tả, không mở đầu xã giao. | Describe this image in Vietnamese, briefly but with enough detail: subject, setting, lighting, colors, composition. At the end, add 1–2 editing suggestions if anything could look better. Return only the description, with no polite opening. | electron/main/edit/gemini.ts:137 |  |
| 32 | Edit engine chưa khởi tạo | Edit engine not initialized yet | electron/main/edit/h3edit.ts:88 |  |
| 33 | Không nối được ComfyUI — mở ComfyUI rồi thử lại (kiểm tra địa chỉ ở Cài đặt) | Cannot connect to ComfyUI — open ComfyUI and try again (check the address in Settings) | electron/main/edit/h3edit.ts:295 |  |
| 34 | Không tìm thấy node prompt trong workflow — kiểm tra file workflow ở Cài đặt | Prompt node not found in the workflow — check the workflow file in Settings | electron/main/edit/h3edit.ts:300 |  |
| 35 | Workflow không có slot Picture 1 để đưa ảnh nguồn vào | The workflow has no Picture 1 slot for the source image | electron/main/edit/h3edit.ts:304 |  |
| 36 | [edit] Submit có node\_errors | [edit] Submit returned node\_errors | electron/main/edit/h3edit.ts:391 |  |
| 37 | ComfyUI loại output lưu ảnh vì lỗi validation: {0} | ComfyUI dropped the image-save output due to a validation error: {0} | electron/main/edit/h3edit.ts:404 |  |
| 38 | Tải ảnh kết quả từ ComfyUI lỗi: HTTP {0} | Failed to download the result image from ComfyUI: HTTP {0} | electron/main/edit/h3edit.ts:441 |  |
| 39 | ComfyUI chạy xong nhưng không ra ảnh — kiểm tra workflow/ComfyUI | ComfyUI finished but produced no image — check the workflow/ComfyUI | electron/main/edit/h3edit.ts:451 |  |
| 40 | ComfyUI chạy quá 30 phút, đã dừng chờ | ComfyUI ran for over 30 minutes; stopped waiting | electron/main/edit/h3edit.ts:454 |  |
| 41 | Chưa nhập yêu cầu sửa | No edit request entered yet | electron/main/edit/h3edit.ts:597 |  |
| 42 | Chưa khoanh vùng watermark | Watermark area not marked yet | electron/main/edit/h3edit.ts:628 |  |
| 43 | Prompt tiếng Việt đã dịch sang tiếng Anh bằng Agent | Vietnamese prompt translated to English by the Agent | electron/main/edit/h3edit.ts:679 |  |
| 44 | Job đã bị xóa | Job was deleted | electron/main/edit/h3edit.ts:692 |  |
| 45 | Qwen chạy lỗi trên ComfyUI | Qwen failed on ComfyUI | electron/main/edit/h3edit.ts:758 |  |
| 46 | Chưa chọn ảnh mặt nguồn. Chọn ảnh có khuôn mặt muốn ghép vào. | No source face image selected. Choose an image with the face you want to swap in. | electron/main/edit/h3edit.ts:1039 |  |
| 47 | Đã ghép mặt từ ảnh mẫu ({0} khuôn mặt) | Swapped the face from the sample image ({0} face(s)) | electron/main/edit/h3edit.ts:1062 |  |
| 48 | Chưa chọn ảnh nền mới — chọn ảnh nền, hoặc nhập prompt tạo nền ở ô PROMPT H3 | No new background image selected — choose a background image, or enter a background prompt in the PROMPT H3 box | electron/main/edit/h3edit.ts:1074 |  |
| 49 | Đang tạo nền bằng H3… | Generating the background with H3… | electron/main/edit/h3edit.ts:1082 |  |
| 50 | Nền tạo bằng H3 từ prompt | Background generated by H3 from the prompt | electron/main/edit/h3edit.ts:1094 |  |
| 51 | Ghép viền bằng H3 lỗi ({0}) — đã dùng bản ghép thường | H3 edge blending failed ({0}) — used the standard composite | electron/main/edit/h3edit.ts:1129 |  |
| 52 | Đã khử nhiễu (mức nhiễu {0}) | Denoised (noise level {0}) | electron/main/edit/h3edit.ts:1159 |  |
| 53 | Đã nâng nét {0}x | Sharpened {0}x | electron/main/edit/h3edit.ts:1178 |  |
| 54 | Ảnh đã sạch và đủ lớn — giữ nguyên | Image is already clean and large enough — kept as is | electron/main/edit/h3edit.ts:1184 |  |
| 55 | Ảnh đã đủ lớn cho đích đã chọn — giữ nguyên | Image is already large enough for the chosen target — kept as is | electron/main/edit/h3edit.ts:1213 |  |
| 56 | Lanczos (chưa có ESRGAN) | Lanczos (ESRGAN not available yet) | electron/main/edit/h3edit.ts:1245 |  |
| 57 | Đã upscale {0}×{1} → {2}×{3} | Upscaled {0}×{1} → {2}×{3} | electron/main/edit/h3edit.ts:1257 |  |
| 58 | Chưa đặt số px mở rộng cho phía nào | No expansion size (px) set for any side | electron/main/edit/h3edit.ts:1266 |  |
| 59 | Không thấy mặt trong ảnh | No face found in the image | electron/main/edit/h3edit.ts:1300 |  |
| 60 | Đã hậu kỳ {0} khuôn mặt | Retouched {0} face(s) | electron/main/edit/h3edit.ts:1365 |  |
| 61 | Không tìm thấy watermark | No watermark found | electron/main/edit/h3edit.ts:1371 |  |
| 62 | Chưa vẽ vùng cần xóa | Area to remove not drawn yet | electron/main/edit/h3edit.ts:1398 |  |
| 63 | Chưa vẽ vùng cần thay | Area to replace not drawn yet | electron/main/edit/h3edit.ts:1399 |  |
| 64 | Không thấy file ảnh trang phục — chọn lại ảnh trang phục | Outfit image file not found — choose the outfit image again | electron/main/edit/h3edit.ts:1463 |  |
| 65 | Đã tách trang phục từ ảnh đính kèm | Outfit isolated from the attached image | electron/main/edit/h3edit.ts:1475 |  |
| 66 | Chưa có trang phục: chọn ảnh trang phục hoặc gõ mô tả trang phục | No outfit yet: choose an outfit image or type an outfit description | electron/main/edit/h3edit.ts:1490 |  |
| 67 | Biểu cảm: {0} | Expression: {0} | electron/main/edit/h3edit.ts:1537 |  |
| 68 | Chưa nhập yêu cầu đổi ánh sáng | No lighting-change request entered yet | electron/main/edit/h3edit.ts:1562 |  |
| 69 | Đã tiền xử lý khử ố vàng + nhiễu | Pre-cleaned: removed yellowing + noise | electron/main/edit/h3edit.ts:1580 |  |
| 70 | Qwen phục hồi 1MP, ESRGAN nâng về cỡ gốc | Qwen restored at 1MP, ESRGAN upscaled back to original size | electron/main/edit/h3edit.ts:1634 |  |
| 71 | Qwen phục hồi 1MP, nâng cỡ thường (chưa có ESRGAN) | Qwen restored at 1MP, standard upscale (ESRGAN not available yet) | electron/main/edit/h3edit.ts:1639 |  |
| 72 | Đã phục hồi bằng Qwen | Restored with Qwen | electron/main/edit/h3edit.ts:1642 |  |
| 73 | Không thấy mặt — bỏ qua làm rõ mặt | No face found — skipped face enhancement | electron/main/edit/h3edit.ts:1692 |  |
| 74 | Đã làm rõ {0} khuôn mặt | Enhanced {0} face(s) | electron/main/edit/h3edit.ts:1733 |  |
| 75 | Qwen không chạy được ({0}) — đã dùng H3 | Qwen could not run ({0}) — used H3 instead | electron/main/edit/h3edit.ts:1746 |  |
| 76 | Đã lấp vùng vẽ mask, ngoài mask giữ nguyên ảnh gốc | Filled the masked area; outside the mask the original image is unchanged | electron/main/edit/h3edit.ts:1773 |  |
| 77 | Công cụ {0} không chạy trong hàng đợi | Tool {0} does not run in the queue | electron/main/edit/h3edit.ts:1789 |  |
| 78 | [edit] Job sửa ảnh lỗi | [edit] Edit job failed | electron/main/edit/h3edit.ts:1907 |  |
| 79 | Mất dữ liệu job sửa ảnh (app đã khởi động lại?) — chạy lại công cụ này | Edit job data lost (did the app restart?) — run this tool again | electron/main/edit/h3edit.ts:1922 |  |
| 80 | Edit IPC chưa khởi tạo | Edit IPC not initialized yet | electron/main/edit/ipc.ts:67 |  |
| 81 | Công cụ {0} không chạy ngay được | Tool {0} cannot run immediately | electron/main/edit/ipc.ts:201 |  |
| 82 | Đã dừng | Stopped | electron/main/edit/ipc.ts:309 |  |
| 83 | [edit] Runner hàng đợi lỗi | [edit] Queue runner error | electron/main/edit/ipc.ts:358 |  |
| 84 | Mô tả ảnh dùng Gemini: \~300 token/ảnh × {0} ảnh | Image description uses Gemini: \~300 tokens/image × {0} image(s) | electron/main/edit/ipc.ts:373 |  |
| 85 | Tự động tìm watermark dùng Gemini: \~300 token/ảnh × {0} ảnh | Automatic watermark detection uses Gemini: \~300 tokens/image × {0} image(s) | electron/main/edit/ipc.ts:383 |  |
| 86 | Công cụ này chạy local, không tốn token | This tool runs locally and costs no tokens | electron/main/edit/ipc.ts:386 |  |
| 87 | Công cụ này phải đưa vào hàng đợi (H3/GPU) | This tool must go through the queue (H3/GPU) | electron/main/edit/ipc.ts:429 |  |
| 88 | Công cụ này chạy ngay, không qua hàng đợi | This tool runs immediately, without the queue | electron/main/edit/ipc.ts:442 |  |
| 89 | Chưa chọn ảnh nguồn | No source image selected | electron/main/edit/ipc.ts:444 |  |
| 90 | Chưa chọn biểu cảm nào — bấm chọn ít nhất 1 biểu cảm | No expression selected — pick at least 1 expression | electron/main/edit/ipc.ts:481 |  |
| 91 | Chọn file LUT .cube | Choose a LUT .cube file | electron/main/edit/ipc.ts:633 |  |
| 92 | Chọn file logo | Choose a logo file | electron/main/edit/ipc.ts:642 |  |
| 93 | Chọn file chạy Real-ESRGAN | Choose the Real-ESRGAN executable | electron/main/edit/ipc.ts:653 |  |
| 94 | File chạy | Executable | electron/main/edit/ipc.ts:654 |  |
| 95 | Chọn ảnh | Choose image | electron/main/edit/ipc.ts:662 |  |
| 96 | Chưa nạp được onnxruntime-node (cần cho Tách nền / Nhận diện mặt): {0}. Cài lại app hoặc chạy npm install trong thư mục app. | Could not load onnxruntime-node (needed for background removal / face detection): {0}. Reinstall the app or run npm install in the app folder. | electron/main/edit/onnx.ts:43 |  |
| 97 | YuNet (nhận diện mặt) | YuNet (face detection) | electron/main/edit/onnx.ts:56 |  |
| 98 | ArcFace (đọc khuôn mặt, 174 MB) | ArcFace (face recognition, 174 MB) | electron/main/edit/onnx.ts:64 |  |
| 99 | INSwapper (ghép mặt, 554 MB) | INSwapper (face swap, 554 MB) | electron/main/edit/onnx.ts:72 |  |
| 100 | BiRefNet-lite (tách nền) | BiRefNet-lite (background removal) | electron/main/edit/onnx.ts:80 |  |
| 101 | Đang tải model {0}… | Downloading model {0}… | electron/main/edit/onnx.ts:105 |  |
| 102 | Đang tải model {0}: {1}% | Downloading model {0}: {1}% | electron/main/edit/onnx.ts:124 |  |
| 103 | file tải về chưa đủ (mạng đứt giữa chừng) | downloaded file is incomplete (connection dropped mid-download) | electron/main/edit/onnx.ts:134 |  |
| 104 | Đã tải xong model {0} | Model {0} downloaded | electron/main/edit/onnx.ts:138 |  |
| 105 | Không tải được model {0} ({1}). Kiểm tra mạng rồi thử lại, hoặc đặt file {2} vào thư mục {3}. | Could not download model {0} ({1}). Check your network and try again, or place the file {2} in the folder {3}. | electron/main/edit/onnx.ts:145 |  |
| 106 | ComfyUI chưa có model {0} cho Qwen (cần {1}) | ComfyUI is missing model {0} for Qwen (needs {1}) | electron/main/edit/qwen.ts:70 |  |
| 107 | ComfyUI thiếu node cho Qwen: {0} | ComfyUI is missing nodes for Qwen: {0} | electron/main/edit/qwen.ts:79 |  |
| 108 | [edit] Submit Qwen có node\_errors | [edit] Qwen submit returned node\_errors | electron/main/edit/qwen.ts:228 |  |
| 109 | ComfyUI từ chối đồ thị Qwen: {0} | ComfyUI rejected the Qwen graph: {0} | electron/main/edit/qwen.ts:230 |  |
| 110 | Không tìm thấy kết quả sửa ảnh | Edit result not found | electron/main/edit/store.ts:313 |  |
| 111 | Kết quả này chưa sẵn sàng để lưu | This result is not ready to save yet | electron/main/edit/store.ts:315 |  |
| 112 | File kết quả tạm không còn — chạy lại công cụ này | Temporary result file is gone — run this tool again | electron/main/edit/store.ts:318 |  |
| 113 | File đích đã có — bỏ qua ghi đè | Destination file already exists — skipped overwrite | electron/main/edit/store.ts:336 |  |
| 114 | Chưa chọn ảnh mẫu để cân bằng theo | No reference image selected to balance against | electron/main/edit/tools.ts:73 |  |
| 115 | Đã khớp sáng/màu theo ảnh mẫu | Matched light/color to the reference image | electron/main/edit/tools.ts:85 |  |
| 116 | Đã cân bằng tự động (nhiễu hạt ước lượng {0}) | Auto-balanced (estimated grain noise {0}) | electron/main/edit/tools.ts:86 |  |
| 117 | Ấm điện ảnh | Cinematic warm | electron/main/edit/tools.ts:91 |  |
| 118 | Sạch tự nhiên | Clean natural | electron/main/edit/tools.ts:92 |  |
| 119 | Đầy màu sắc | Vivid color | electron/main/edit/tools.ts:93 |  |
| 120 | Mờ phim | Film fade | electron/main/edit/tools.ts:94 |  |
| 121 | Đơn sắc | Monochrome | electron/main/edit/tools.ts:95 |  |
| 122 | Không thấy file LUT: {0} | LUT file not found: {0} | electron/main/edit/tools.ts:105 |  |
| 123 | Thiếu file LUT có sẵn {0}.cube — chạy lại app (prebuild sinh LUT) hoặc chọn file .cube ngoài | Built-in LUT file {0}.cube is missing — restart the app (prebuild generates LUTs) or choose an external .cube file | electron/main/edit/tools.ts:113 |  |
| 124 | Đã áp preset {0} | Applied preset {0} | electron/main/edit/tools.ts:142 |  |
| 125 | Đã căn thẳng {0}° | Straightened by {0}° | electron/main/edit/tools.ts:243 |  |
| 126 | Không rõ chân trời — giữ nguyên góc | Horizon unclear — kept the original angle | electron/main/edit/tools.ts:245 |  |
| 127 | Chưa chọn file logo (hoặc file không tồn tại) | No logo file selected (or the file does not exist) | electron/main/edit/tools.ts:273 |  |
| 128 | Ghép {0} ảnh cần thêm {1} ảnh nguồn (đang có {2}) | Collaging {0} images needs {1} more source image(s) (currently {2}) | electron/main/edit/tools.ts:352 |  |
| 129 | Đã ghép {0} ảnh • {1} • {2}×{3} | Collaged {0} images • {1} • {2}×{3} | electron/main/edit/tools.ts:396 |  |
| 130 | Đã ghép {0} ảnh | Collaged {0} images | electron/main/edit/tools.ts:459 |  |
| 131 | Chỉ mở được link https:// | Only https:// links can be opened | electron/main/main.ts:225 |  |
| 132 | Chưa nhập URL API | No API URL entered yet | electron/main/main.ts:240 |  |
| 133 | Chưa chọn agent | No agent selected | electron/main/main.ts:285 |  |
| 134 | Agent chưa nhập URL API | Agent has no API URL yet | electron/main/main.ts:331 |  |
| 135 | Agent chưa nhập API Key | Agent has no API Key yet | electron/main/main.ts:332 |  |
| 136 | Gemini trả về prompt trống | Gemini returned an empty prompt | electron/main/main.ts:370 |  |
| 137 | Gemini phản hồi quá chậm (timeout) | Gemini responded too slowly (timeout) | electron/main/main.ts:380 |  |
| 138 | [agent] model {0} lỗi {1}, thử lại bằng {2} | [agent] model {0} failed with {1}, retrying with {2} | electron/main/main.ts:398 |  |
| 139 | Chưa có file log | No log file yet | electron/main/main.ts:416 |  |
| 140 | ComfyUI báo lỗi lúc chạy — xem console ComfyUI | ComfyUI reported a runtime error — check the ComfyUI console | electron/main/main.ts:610 |  |
| 141 | Job lỗi lúc chạy | Job failed at runtime | electron/main/main.ts:614 |  |
| 142 | Không thấy trong hàng đợi/lịch sử — xem console ComfyUI | Not found in queue/history — check the ComfyUI console | electron/main/main.ts:676 |  |
| 143 | Job lỗi | Job failed | electron/main/main.ts:678 |  |
| 144 | Không tìm thấy node prompt trong workflow — kiểm tra lại file workflow ở Cài đặt | Prompt node not found in the workflow — re-check the workflow file in Settings | electron/main/main.ts:753 |  |
| 145 | ComfyUI không có file LoRA nào — kiểm tra thư mục models/loras (cần file Facial Realism), hoặc tắt Realism trong form | ComfyUI has no LoRA files — check the models/loras folder (needs the Facial Realism file), or turn off Realism in the form | electron/main/main.ts:774 |  |
| 146 | Tỉ lệ "{0}" không có trong workflow — chọn lại tỉ lệ trong danh sách | Aspect ratio "{0}" is not in the workflow — pick a ratio from the list | electron/main/main.ts:961 |  |
| 147 | Submit có node\_errors — một số output bị loại | Submit returned node\_errors — some outputs were dropped | electron/main/main.ts:1063 |  |
| 148 | ComfyUI loại output SaveImage vì lỗi validation (xem node\_errors trong log): {0} | ComfyUI dropped the SaveImage output due to a validation error (see node\_errors in the log): {0} | electron/main/main.ts:1088 |  |
| 149 | Chưa đặt thư mục output trong Cài đặt | Output folder not set in Settings | electron/main/main.ts:1189 |  |
| 150 | Không tìm thấy file | File not found | electron/main/main.ts:1194 |  |
| 151 | Chọn ảnh Picture 1 — ảnh để edit (nhận diện) | Choose the Picture 1 image — the image to edit (identity) | electron/main/main.ts:1352 |  |
| 152 | Chọn ảnh Picture {0} — ảnh tham chiếu thêm | Choose the Picture {0} image — extra reference image | electron/main/main.ts:1354 |  |
| 153 | Chọn ảnh tham chiếu | Choose a reference image | electron/main/main.ts:1355 |  |
| 154 | Ảnh | Image | electron/main/main.ts:1359 |  |
| 155 | Chọn file workflow ComfyUI (.json) | Choose a ComfyUI workflow file (.json) | electron/main/main.ts:1377 |  |
| 156 | Chọn thư mục output của ComfyUI | Choose the ComfyUI output folder | electron/main/main.ts:1391 |  |
| 157 | Không có cửa sổ | No window available | electron/main/main.ts:1406 |  |
| 158 | Lưu ảnh | Save image | electron/main/main.ts:1408 |  |
| 159 | da thật có lỗ chân lông | real skin with visible pores | electron/main/settings.ts:153 |  |
| 160 | da thật có lỗ chân lông và khuyết điểm nhỏ | real skin with visible pores and small imperfections | electron/main/settings.ts:155 |  |
| 161 | da mịn, đều màu, tự nhiên như thật | smooth, even-toned, naturally realistic skin | electron/main/settings.ts:156 |  |
| 162 | [translate] Không dịch được prompt tiếng Việt ({0}) — giữ nguyên văn | [translate] Could not translate the Vietnamese prompt ({0}) — kept the original text | electron/main/translate.ts:141 |  |

## 7. Nhật ký (log) (16 chuỗi)

*Dòng ghi trong Nhật ký kỹ thuật. Anh quyết: dịch theo giao diện hay giữ tiếng Việt cố định.*

| # | Tiếng Việt | English | Vị trí | Ghi chú |
| --- | --- | --- | --- | --- |
| 1 | [faceswap] Đang đọc ma trận emap từ INSwapper (lần đầu)… | [faceswap] Reading the emap matrix from INSwapper (first time)… | electron/main/edit/faceswap.ts:307 |  |
| 2 | [faceswap] Ghép mặt xong | [faceswap] Face swap done | electron/main/edit/faceswap.ts:521 |  |
| 3 | [edit-api] model {0} lỗi, thử lại bằng {1} | [edit-api] model {0} failed, retrying with {1} | electron/main/edit/gemini.ts:119 |  |
| 4 | [edit] Đã submit H3 | [edit] Submitted to H3 | electron/main/edit/h3edit.ts:420 |  |
| 5 | [edit] Đã submit Qwen | [edit] Submitted to Qwen | electron/main/edit/h3edit.ts:749 |  |
| 6 | [edit] Đã đưa vào hàng đợi | [edit] Added to queue | electron/main/edit/ipc.ts:531 |  |
| 7 | App khởi động | App started | electron/main/main.ts:148 |  |
| 8 | Job xong (không có ảnh) | Job finished (no image) | electron/main/main.ts:658 |  |
| 9 | Workflow không có node Realism LoRA — bỏ qua Realism | Workflow has no Realism LoRA node — skipping Realism | electron/main/main.ts:784 |  |
| 10 | Prompt tạo ảnh tiếng Việt đã dịch sang tiếng Anh bằng Agent | Vietnamese image prompt translated to English by the Agent | electron/main/main.ts:792 |  |
| 11 | Tự gắn ảnh close-up từ kho | Auto-attached a close-up image from the pool | electron/main/main.ts:868 |  |
| 12 | Không gắn được ảnh close-up từ kho | Could not attach a close-up image from the pool | electron/main/main.ts:873 |  |
| 13 | Prompt full body nhưng kho close-up trống | Full-body prompt but the close-up pool is empty | electron/main/main.ts:879 |  |
| 14 | Picture 1: dùng ảnh tham chiếu trống | Picture 1: using the blank reference image | electron/main/main.ts:899 |  |
| 15 | Không upload được ảnh trống, loại node Picture 1 | Could not upload the blank image; removing the Picture 1 node | electron/main/main.ts:902 |  |
| 16 | Không tạo được thư mục style trong output | Could not create the style folder in the output | electron/main/main.ts:1037 |  |