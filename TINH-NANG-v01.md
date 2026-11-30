# TÍNH NĂNG v0.1 — đã chốt với Hung (từng bước một)

File này là danh sách tính năng đã xác nhận, để trong repo cạnh code (theo skill shared_repo_desktop_app_build). Chỉ ghi cái nào Hung đã nói rõ; cái nào chưa nói thì không tự thêm.

## Bố cục — chốt 18:08 ngày 30/11/2026
**Hung nói (kèm screenshot toàn màn hình app Krea 2):**
> "Bố cục anh thấy làm như họ là hợp lý, chỉ khác tính năng"

- **Bố cục làm y như Krea 2:** header trên cùng (logo + 3 tab Xưởng tạo ảnh / Xưởng Edit / Xưởng Tách nền + CPU/RAM/VRAM/GPU + ComfyUI Online) + 3 cột dưới (Danh sách Task | Form tạo ảnh | Gallery). Chỉ khác **tính năng** bên trong (tính năng H3 của mình, ghi dưới đây).
- Hệ quả cho code: `App.tsx` hiện tại dùng sidebar trái kiểu VideoAI Studio — **sửa lại thành header trên + 3 cột như Krea 2**; Cài đặt mở từ header (nút/icon) thay vì mục sidebar. Ghi vào KE-HOACH-CHI-TIET.md §5 mục 6.


## Tạm thời đủ — Hung chốt 18:31 ngày 30/11/2026
Danh sách tính năng dừng ở đây (tính năng 1–5 + bố cục). Sang bước tiếp theo (sửa lỗi code → viết 2 trang → build → kiểm chứng) khi anh nói.

## Tính năng 1 — Tạo ảnh H3 từ form + batch treo máy + giải phóng tài nguyên
**Hung nói 17:56 ngày 30/11/2026 (kèm 2 screenshot app Krea 2):**
> "Tạo ảnh H3 bằng cách nhập thông số, prompt trên form của app cho phép batch hàng loạt để treo máy đi ngủ, có lệnh giải phóng tài nguyên trước hoặc sau mỗi lượt tạo"

### 1a. Form nhập thông số + prompt (bám screenshot)
- Style (dropdown), Tỉ lệ ảnh (dropdown), checkbox "Nhờ AI viết prompt từ ý tưởng" + ô "Ý tưởng cho AI", ô "Prompt tự viết / Prompt bổ sung", nút "+ Thêm ô nhập prompt nữa (chạy nhiều prompt)", checkbox "Dùng ảnh tham chiếu" + nút "Vẽ phác thảo bố cục", Seed + "Ngẫu nhiên", nút "Tạo ảnh".
- Submit 1 prompt = 1 job vào hàng đợi ComfyUI (`POST /prompt`), app theo dõi qua `/queue` + `/history`, ảnh về hiện trong gallery kèm prompt/seed/tỉ lệ/thời gian chạy thật.

### 1b. Batch hàng loạt — chế độ "Theo chủ đề" (đọc từ screenshot 1)
- Mục "⚡ Tạo hàng loạt (Batch)" có nút "Rút gọn".
- `Chế độ` — dropdown, đang chọn `Theo chủ đề`.
- `Chủ đề (ví dụ: phố cổ đêm mưa, surreal liminal tôn giáo...)` — ô "Nhập chủ đề chung...".
- `Số lượng (1–40)` — đang nhập `4`.
- Nút `Tạo hàng loạt`.
- Cơ chế: 1 chủ đề chung + số lượng N → app tạo N job (mỗi job 1 seed khác nhau, seed +1 mỗi ảnh), ComfyUI chạy tuần tự. Thời gian thật trong video: ~109–151 giây/ảnh → batch 40 ≈ 1,5–2 giờ, hợp để treo máy qua đêm.
- Các chế độ batch khác (nếu có trong dropdown) chưa thấy trong video/screenshot — đợi Hung gửi thêm hoặc quyết sau, không đoán mò.

### 1c. Treo máy đi ngủ (chạy qua đêm, không cần ngồi canh)
- Job lưu trong `jobs.json` (đã có code) nên tắt app mở lại vẫn thấy đủ, không mất hàng đợi.
- App chặn máy ngủ trong lúc batch đang chạy bằng Electron `powerSaveBlocker` (`prevent-display-sleep`) — vì Windows ngủ thì ComfyUI dừng theo. Hết batch thì thả khóa.
- ComfyUI phải đang chạy trước khi bấm batch (app không tự bật ComfyUI — ComfyUI là process riêng của anh). App báo rõ nếu ComfyUI offline lúc bấm.

### 1d. Lệnh giải phóng tài nguyên trước/sau mỗi lượt tạo (đã kiểm chứng cơ chế)
- Cơ chế dùng: `POST /free` với body `{"unload_models": true, "free_memory": true}` — đúng endpoint nút "Free model and node cache" trên toolbar ComfyUI dùng, đã kiểm chứng qua tài liệu API ComfyUI (3 nguồn khớp nhau). Không cần node lạ, không cần restart ComfyUI.
- "Lượt" ở đây = 1 batch (mặc định): **giải phóng 1 lần trước khi batch bắt đầu** (để chắc VRAM trống) **+ 1 lần sau khi batch xong**. Tùy chọn trong Cài đặt: "giải phóng sau mỗi ảnh" — chỉ bật khi VRAM căng, vì mỗi lần giải phóng là lần sau model phải load lại từ đầu (chậm hơn).
- Hiện trạng VRAM trước/sau khi giải phóng đọc từ `GET /system_stats`, hiện luôn ở header để anh thấy lệnh có tác dụng thật. Header hiện "VRAM đã dùng/tổng" (đã dùng = torch_vram_total − torch_vram_free của device 0, app tự tính vì ComfyUI không trả sẵn vram_used) và "GPU nn°C" (nhiệt độ lấy bằng `nvidia-smi` ở main process, poll cùng nhịp 2s với thông số khác; máy không có NVIDIA thì hiện "—", không crash, không báo lỗi). Bấm "Giải phóng VRAM" xong thông số refresh lại ngay.
- Nút bấm tay "Giải phóng VRAM" đặt ở header, cạnh chỉ báo VRAM — bấm lúc nào cũng được, không cần đợi batch.

## Tính năng 2 — Ảnh tạo xong sang cột phải kèm prompt, chạy lại với seed khác
**Hung nói 17:58 ngày 30/11/2026:**
> "ảnh tạo xong chuyển sang cột bên phải kèm prompt để có thể chạy lại với seed khác khi chưa thấy đạt yêu cầu"

### Cơ chế
- Ảnh chạy xong → job chuyển `Xong` → ảnh xuất hiện ở **cột phải (gallery)** thành 1 card mới, **không ghi đè** ảnh cũ, ảnh chưa ưng vẫn nằm đó (muốn xóa thì bấm xóa trên card).
- Mỗi card **gắn đủ prompt + seed + tỉ lệ + style** của lần chạy đó (lưu trong `jobs.json`, đã có code). Nút `Hiện prompt` mở prompt ngay dưới card, nút `Copy` copy prompt để dán sang form.
- **Chưa ưng → bấm `Tạo lại` trên chính card đó:** thực chất là chạy **1 tác vụ đơn** — 1 job, 1 dòng trong Danh sách Task (cùng prompt, cùng tỉ lệ, cùng Picture 1, seed random mới; không dùng seed cũ, không +1 như batch — vì mục đích là ra ảnh khác hẳn). Khi tác vụ đơn đó xong thì popup compare mở ra.
- **Popup so sánh khi ảnh tạo lại về (Hung sửa 18:05 ngày 30/11 — thay luồng cũ "ảnh mới thành card mới"):** khi job tạo lại xong, app mở **popup compare giống node Compare trong ComfyUI — 2 ảnh cạnh nhau cùng kích thước**, bên trái `Ảnh cũ` bên phải `Ảnh mới`, dưới mỗi ảnh ghi seed + thời gian chạy. Bấm vào ảnh để xem lớn. Popup có 3 nút, anh chọn 1:
  - **`Lưu ảnh mới (ghi đè)`** — card đổi sang ảnh mới (cập nhật luôn seed + thời gian mới, prompt giữ nguyên); file ảnh cũ đưa vào **Recycle Bin**, không xóa hẳn.
  - **`Hủy (giữ ảnh cũ)`** — card giữ nguyên ảnh cũ; file ảnh mới đưa vào **Recycle Bin** để thư mục output không đầy ảnh loại.
  - **`Tạo lại (thay seed)`** — app chạy tiếp 1 job nữa (cùng prompt, seed random mới), ảnh loại trước đó đưa vào Recycle Bin; khi ảnh mới về, popup cập nhật thành ảnh cũ vs ảnh mới nhất, chọn tiếp tới khi ưng.
- Popup chỉ mở với **tạo lại bấm tay từng cái**. Ảnh từ **batch không popup** (không chặn batch chạy qua đêm) — ảnh batch về thẳng gallery thành card mới như thường.
- Nếu app tắt lúc job tạo lại đang chạy: job được đánh dấu `chờ so sánh` trong `jobs.json`; mở app lại thì popup tự mở lại để anh chọn. Không mất ảnh, không tự ghi đè.
- Muốn chạy lại với **seed cụ thể** (không phải random): bấm `Copy` lấy prompt → dán vào form → gõ seed vào ô Seed → bấm `Tạo ảnh`. Không làm thêm ô nhập seed trên card, vì form đã có sẵn.
- Thứ tự gallery: ảnh mới nhất lên đầu, để ảnh vừa chạy lại luôn thấy ngay không phải cuộn tìm.
## Tính năng 3 — Nút chọn agent chạy bằng API (nút "ComfyUI Online" trên header)
**Hung nói 18:15 ngày 30/11/2026:**
> "sử dụng API (nút hiện tại của họ đang on comfyUI online). Nút đấy sẽ cho phép lựa chọn các agent để chạy (danh sách agent và api sẽ tạo sau trong setting, trước mắt chỉ có off và gemini)"

### Cơ chế
- Nút ở header phải, đúng chỗ pill `ComfyUI Online` của Krea 2, thành **nút chọn agent** (bấm mở dropdown).
- Dropdown v0.1 chỉ có 2 lựa chọn: **`Off`** và **`Gemini`**. Danh sách agent + API (thêm agent mới, nhập API key, endpoint) sẽ làm sau trong **Cài đặt** — v0.1 chưa có mục đó, chỉ hard-code 2 lựa chọn này.
- Nút hiển thị agent đang chọn (vd `Gemini` / `Off`) + **chấm màu trạng thái ComfyUI** (xanh = online, đỏ = offline) để không mất chỉ báo ComfyUI. Trạng thái chi tiết (đang chạy bao nhiêu job, lỗi gì) vẫn xem ở Cài đặt / header stats.
- Tác dụng của lựa chọn:
  - **`Off`:** không dùng agent AI nào. Checkbox "Nhờ AI viết prompt từ ý tưởng" trong form bị tắt (mờ) — chỉ nhập prompt tay.
  - **`Gemini`:** checkbox AI được bật. **v0.1 chưa gọi API Gemini thật** (API key nhập ở Cài đặt — làm sau theo lời anh), nên khi tick thì app tạm ghép ý tưởng vào prompt theo mẫu cố định (đã chốt ở KE-HOACH-CHI-TIET.md §0b-9); giao diện ghi rõ "chưa có API key" để không tưởng là AI đã chạy. Khi nào nhập key xong thì gọi Gemini thật để viết prompt từ ý tưởng.
- Nút `Hỏi Gemini` riêng trên header của Krea 2: **không làm nút riêng nữa** — chức năng chọn Gemini gộp vào nút chọn agent này (Hung sửa thì ghi lại).
- Agent sau này (thêm trong Cài đặt): mỗi agent có tên + API key + endpoint riêng; chọn agent nào thì checkbox AI dùng agent đó.

### Mở rộng — agent không chỉ viết prompt, còn có thể render thay local (Hung sửa 18:18 ngày 30/11)
> "API không chỉ riêng viết prompt đâu, có thể sẽ dùng đến API để render thay cho local khi không tiện PC" + "dĩ nhiên khi đó phải gọi những model tạo ảnh"

- Agent có **2 khả năng** (không phải chỉ viết prompt): (a) **viết prompt** từ ý tưởng, (b) **render ảnh** thay cho ComfyUI local.
- **Render qua API dùng khi local không tiện:** ComfyUI chưa chạy, GPU đang bận việc khác, hoặc muốn chạy nền trên cloud cho khỏi chiếm máy. Khi đó job không đi qua `POST /prompt` local nữa mà gửi sang API của agent đang chọn; ảnh kết quả vẫn về **gallery như ảnh local** (cùng card, cùng prompt/seed/tỉ lệ, cùng luồng Tạo lại + popup compare).
- **Render qua API thì phải gọi model tạo ảnh** (không phải model chat/viết chữ) — mỗi agent render có cấu hình **model ảnh riêng**, chọn trong Cài đặt (làm sau cùng mục API).
- **Phạm vi:** v0.1 chỉ làm agent viết prompt (Off/Gemini, chưa gọi API thật). Render qua API là **phase sau** (ghi vào KE-HOACH-CHI-TIET.md v0.3), nhưng kiến trúc từ đầu phải để agent có 2 khả năng và đường submit phải rẽ nhánh theo backend (local / API) — không khóa agent chỉ làm prompt.
- Lưu ý khi làm tới đó: seed qua API tùy model có hỗ trợ không (không phải model ảnh nào cũng nhận seed như ComfyUI) — tới lúc đó ghi rõ model nào giữ được seed để chạy lại, model nào không.

## Tính năng 4 — Nút sao "sử dụng AI" gợi ý prompt từ style + prompt đơn giản
**Hung nói 18:22 ngày 30/11/2026:**
> "agent để gợi ý prompt thì tạo icon hình mấy ngôi sao ở dưới ô nhập prompt với mouse over 'sử dụng AI' ý. Agent sẽ căn cứ style đã chọn và prompt đơn giản để tạo prompt"

### Cơ chế
- **Vị trí:** icon hình ngôi sao (Sparkles) đặt **dưới ô "Ý tưởng cho AI"** — ô nhập prompt đơn giản. Rê chuột vào hiện tooltip **`sử dụng AI`**.
- **Bấm sao → agent viết prompt đầy đủ:** agent đang chọn (xem tính năng 3) đọc 2 thứ — **Style đã chọn** trong form + **prompt đơn giản** anh gõ trong ô ý tưởng — rồi viết 1 prompt đầy đủ, chi tiết, ghi vào ô **"Prompt tự viết / Prompt bổ sung"**. App **không tự submit** — anh xem/sửa prompt đó rồi mới bấm `Tạo ảnh`.
- **Ô ý tưởng trống:** bấm sao thì báo "nhập ý tưởng trước đã" (không gọi agent với ô rỗng).
- **Điều kiện bật/tắt:**
  - Agent = **Off** → icon sao ẩn (không có AI để gợi ý).
  - Agent = **Gemini, đã có API key** → bấm sao gọi agent thật.
  - Agent = **Gemini, chưa có API key** (v0.1) → bấm sao báo "chưa nhập API key — vào Cài đặt để nhập", không bịa prompt giả làm AI. (Khác với checkbox "Nhờ AI viết prompt" ở tính năng 3 — chỗ đó v0.1 tạm ghép theo mẫu cố định và ghi rõ chưa có key.)
- Đây là cách dùng cụ thể của khả năng viết prompt của agent (tính năng 3) — nút sao là lối bấm tay theo nhu cầu, checkbox "Nhờ AI viết prompt" là lối tự động khi submit.

## Tính năng 5 — "Tạo batch prompt" thay cho "+ Thêm ô nhập prompt nữa"
**Hung nói 18:29 ngày 30/11/2026:**
> "Phần +thêm ô nhập prompt nữa (chạy nhiều prompt) của chính chủ thay bằng tạo batch prompt, khi nhấn chọn sẽ mở 1 khung nhập với hint hướng dẫn cách tạo batch (ví dụ như cách dòng là 1 queue riêng biệt hoặc gì đó)"

### Cơ chế
- **Bỏ hẳn nút `+ Thêm ô nhập prompt nữa`** của app gốc (bấm mỗi lần thêm 1 ô prompt — rối khi nhiều prompt). Thay bằng nút **`Tạo batch prompt`** đặt đúng chỗ đó trong form.
- **Bấm nút → mở 1 khung nhập (popup):** ô text lớn nhiều dòng + dòng hint hướng dẫn ngay trong khung + số đếm prompt + 2 nút `Nạp prompt` / `Hủy`.
- **Cách tạo batch (hint trong khung, ghi nguyên văn hướng dẫn):** **mỗi dòng là 1 prompt riêng — mỗi dòng chạy thành 1 tác vụ riêng trong hàng đợi.** Dòng trống được bỏ qua, không tạo job. Ví dụ hint trong khung:
  > "Mỗi dòng là 1 prompt riêng, mỗi dòng chạy thành 1 tác vụ riêng trong hàng đợi. Dòng trống sẽ được bỏ qua."
- **Chạy (Hung sửa 23:35 ngày 30/11/2026):** bấm `Nạp prompt` chỉ ĐIỀN prompt vào form, KHÔNG đưa thẳng vào hàng đợi. Quay ra kiểm tra/đặt các thông số khác rồi nhấn `Tạo ảnh` như bình thường — lúc đó mới đưa cả batch vào hàng đợi (nút Tạo ảnh đổi thành `Tạo N ảnh (batch)` và hiện chip "Đã nạp N prompt batch" kèm nút Hủy để bỏ batch đã nạp). **Chủ đề và style của batch vẫn lấy theo cấu hình như tạo ảnh đơn** (Hung chốt 23:36 ngày 30/11/2026): Style, Chủ đề, Tỉ lệ, Kích thước, Ảnh tham chiếu lấy từ form hiện tại lúc nhấn Tạo ảnh; mỗi dòng +1 seed từ ô Seed (ô Seed trống thì mỗi dòng 1 seed random). Nạp xong thì danh sách batch đã nạp bị xóa để lần nhấn Tạo ảnh sau lại tạo ảnh đơn như thường. Các job xếp hàng chạy tuần tự như batch thường, hiện trong Danh sách Task và gallery như mọi job khác.
- **Khác với batch "Theo chủ đề" (tính năng 1):** batch chủ đề = 1 chủ đề chung × số lượng N (app tự sinh N job cùng 1 ý); batch prompt = N prompt viết sẵn, mỗi dòng 1 prompt khác nhau. Hai đường batch cùng tồn tại, không thay thế nhau.
- **Không giới hạn cứng số dòng** (giới hạn thực tế là hàng đợi ComfyUI + thời gian chạy ~2 phút/ảnh — khung nhập hiện luôn số dòng hợp lệ để anh tự cân).

## Tính năng 6 — Lựa chọn kích thước ảnh dưới phần Tỉ lệ ảnh
**Hung nói 18:42 ngày 30/11/2026:**
> "dưới phần tỷ lệ ảnh thêm phần lựa chọn kích thước ảnh nhé"

**Hung sửa tối 30/11/2026 (20:20):**
> "cái kích thước ảnh phải cho chọn từ 1 đến 16 MP giống các lựa chọn trong workflow, khi chọn kích thước dòng chữ mô tả sẽ thay đổi theo, draf mặc định chuyển thành 1MP, Full megamixel cho lựa chọn từ 2MP đến 16MP (Max) chứ."

### Cơ chế (đã đọc từ file workflow thật — không đoán)
- Kích thước trong workflow không phải nhập width/height tay, mà là **số megapixels** đưa vào node ResolutionSelector (node 24 "ASPECT RATIO", tính width/height từ tỉ lệ + megapixels):
  - Node 21 `PrimitiveFloat` "Draft megapixels" = **2** (đã sửa từ 4 → 1 tối 30/11, rồi 1 → 2 tối 30/11 theo yêu cầu Hung "đổi draft size = 2")
  - Node 22 `PrimitiveFloat` "Full megapixels (max 16)" = **16**
  - Node 20 `PrimitiveBoolean` "16 MP (off = 2 MP draft)" = **True** (hiện workflow đang chạy 16 MP)
  - Node 23 `ComfySwitchNode` "Megapixels: draft / 16 MP" chọn Draft hay Full theo node 20.
- **Form thêm mục `Kích thước ảnh` ngay dưới `Tỉ lệ ảnh`**, dạng dropdown chọn số MP 2–16 (danh sách đọc động từ Draft tới Full tối đa trong file workflow đang dùng, không hard-code 2/16):
  - **`2 MP — Draft (nháp)`** → node 20 = False + node 21 = 2
  - **`X MP — Full`** (X = 3–15) → node 20 = True + node 22 = X
  - **`16 MP — Full (Max)`** → node 20 = True + node 22 = 16
  - Mặc định mở app: **16 MP (Full Max)**.
- **Dưới dropdown có dòng mô tả đổi theo lựa chọn** (helper chung `src/lib/sizes.ts`, dùng cho cả form lẫn Cài đặt): dòng mô tả mở đầu bằng **kích thước pixel tương ứng của số MP + tỉ lệ đã chọn** (tính theo công thức ResolutionSelector của workflow: MP theo MiP, mỗi chiều làm tròn về bội gần nhất của 32 — vd 4 MP + 3:4 → `1760×2368 px`; 16 MP + 3:4 → `3552×4736`; 16 MP + 9:16 → `3072×5472`), rồi mới tới ghi chú chất lượng:
  - 2 MP: "1760×2368 px — Bản nháp 2 MP — ..." (tỉ lệ 3:4; đổi tỉ lệ thì số px đổi theo)
  - 3–4 MP: "1760×2368 px — Full 4 MP — chi tiết vừa, chạy nhanh, hợp đăng mạng xã hội." (tỉ lệ 3:4)
  - 5–8 MP: "Full X MP — chi tiết tốt, cân bằng giữa chất lượng và thời gian chạy. Workflow khuyên dùng 8 MP khi gắn nhiều ảnh tham chiếu để đỡ chậm."
  - 9–15 MP: "Full X MP — chi tiết cao, chạy lâu hơn, hợp ảnh cần crop lại hoặc in ấn."
  - 16 MP: "Full tối đa 16 MP — chi tiết cao nhất, chạy lâu nhất."
- Cài đặt → "Kích thước mặc định": cùng lựa chọn MP 2–16 + dòng mô tả; job/settings cũ lưu dạng chuỗi 'full'/'draft' được quy ra số MP (draft → 2, full → 16) để tương thích; khi submit kẹp giá trị vào [1, fullMp đọc từ file].
- **Lưu ý 18:48: Hung đổi Full lại 16** — node 22 trong `workflows/minimax_h3_image_8gb_vram_original.json` đã sửa từ 2 → 16 (cả `widgets_values` và `widgets_values_named`). File gốc anh gửi ở `workspace/user/files/` vẫn giữ nguyên — chưa động vào, nếu anh muốn đồng bộ thì bảo em.
- Code: `detectOverrides` đã có sẵn node 20 + node 21/22 (id + widget input); khi submit, main tính `sizeMp` rồi set node 20 boolean + ghi đè node 21 (khi Draft) / node 22 (khi Full). Job lưu `size` dạng số MP.

## Tính năng 7 — Prefix lưu ảnh theo Style, mỗi style một thư mục riêng
**Hung nói 18:50 ngày 30/11/2026:**
> "prefix lưu ảnh dựa theo style đi, mỗi style là một thư mục riêng, cho phép sửa, thêm style trong setting"

### Thiết kế
- Mỗi style có 3 thứ: **tên hiển thị** (vd "Chân dung 85mm"), **thư mục** (slug, vd `chan-dung-85mm`), **hậu tố prompt** (như cũ).
- Khi submit, app override node SaveImage (node 34) — `filename_prefix` = **`h3_image/<thư-mục-style>/<thư-mục-style>_<chủ-đề>`** (giữ gốc `h3_image/`, thay phần sau bằng thư mục của style đang chọn + tên file `<style>_<chủ-đề>`; prefix cũ trong file workflow là `h3_image/aibolit/caochongnang` sẽ không dùng nữa). ComfyUI tách prefix thành thư mục + tên file → ảnh lưu vào `output/h3_image/<thư-mục-style>/<thư-mục-style>_<chủ-đề>_00001_.png` (chủ đề slug hóa, vd "Chân dung" → "chan-dung"). **Lưu ý: chỉ ghi `h3_image/<style>` (không có phần tên file) thì ComfyUI lấy `<style>` làm TÊN FILE (`output/h3_image/<style>_00001_.png`) chứ không tạo thư mục style — sai cấu trúc Hung muốn (`output/h3_image/<tên style>/<tên prefix>`).**
- Dropdown Style trong form lấy từ danh sách style trong Cài đặt (không hard-code nữa). Danh sách mặc định ban đầu = 6 preset sẵn có trong `src/lib/styles.ts` (Mặc định → `mac-dinh`, Chân dung 85mm → `chan-dung-85mm`, Toàn thân → `toan-than`, Phong cảnh → `phong-canh`, Anime đời thường → `anime-doi-thuong`, Đạp xe Ba Vì → `dap-xe-ba-vi`).
- **Cài đặt → mục Style:** xem danh sách, **sửa** (tên / thư mục / hậu tố prompt), **thêm** style mới. Slug thư mục: chữ thường, không dấu, khoảng trắng → `-`, chỉ `[a-z0-9-]`; trùng thư mục hoặc để trống thì báo lỗi, không lưu.
- Tạo lại (regenerate) giữ nguyên style → ảnh mới vào cùng thư mục. Đổi style trong viewer (`jobs:updateStyle`) chỉ đổi tag của job, **file không dời thư mục** (chưa làm tính năng dời file).
- Ảnh đã tạo trước đó vẫn nằm ở thư mục cũ, không dời theo; chỉ các ảnh submit mới mới dùng thư mục theo style.

### Danh sách style gốc (Hung chốt 18:58 ngày 30/11/2026)
> "style gốc bao gồm: All / Realistic / Vintage / Monochrome / Anime / Surrealism / Canvas / Sketch / 3D / Cyberpunk"

- **Danh sách mặc định trong app = 9 style này** (thay 6 preset do assistant tự đặt trước đó — Chân dung 85mm / Toàn thân / Phong cảnh / Anime đời thường / Đạp xe Ba Vì / Mặc định — các preset đó chưa từng được Hung chốt, bỏ hẳn):
  | Tên | Thư mục | Hậu tố prompt mặc định (sửa được trong Cài đặt) |
  |---|---|---|
  | Realistic | `realistic` | photorealistic, natural skin texture with visible pores, natural light, true-to-life colors |
  | Vintage | `vintage` | vintage film photography, warm faded tones, soft grain, nostalgic mood |
  | Monochrome | `monochrome` | black and white photography, monochrome, high contrast, timeless |
  | Anime | `anime` | anime style, clean line art, vibrant colors, detailed background |
  | Surrealism | `surrealism` | surrealist art, dreamlike, unexpected juxtapositions, vivid imagination |
  | Canvas | `canvas` | oil painting on canvas, visible brushstrokes, rich texture |
  | Sketch | `sketch` | pencil sketch, hand-drawn, fine lines, paper texture |
  | 3D | `3d` | 3D render, smooth shading, detailed modeling, studio lighting |
  | Cyberpunk | `cyberpunk` | cyberpunk, neon lights, futuristic city, high-tech atmosphere |
- **"All" không phải style** — chỉ là chip lọc "Tất cả" trên gallery (đã có sẵn), không có trong dropdown Style của form và không có thư mục riêng.
- Style mặc định khi mở app: **Realistic**.
- Hậu tố prompt trên là bản đề xuất mặc định — Hung sửa/thêm trong Cài đặt (tính năng 7).

### Mô tả style cho agent viết prompt (Hung dặn 18:59: "ghi style thế này sau agent tạo prompt mới dễ")
Mỗi style lưu thêm 1 trường **mô tả** (bằng tiếng Việt, ngắn gọn, tả cái nhìn của style đó) — khi agent (tính năng 3/4) viết prompt từ Style + ý tưởng đơn giản, nó đọc mô tả này để viết đúng chất style, thay vì chỉ gắn hậu tố ngắn ở cuối. Mô tả cũng sửa được trong Cài đặt như tên/thư mục/hậu tố.

| Style | Mô tả cho agent |
|---|---|
| Realistic | Ảnh chụp thật như máy ảnh ghi lại: ánh sáng tự nhiên đúng hướng, màu đúng đời thực, da thật có lỗ chân lông và khuyết điểm nhỏ, không làm mịn, không stylize. |
| Vintage | Ảnh phim cũ: tông ấm phai màu, hạt film rõ, tương phản dịu, ánh sáng mềm hoài cổ như thập niên 70–90. |
| Monochrome | Ảnh đen trắng: chỉ có thang xám, tương phản cao, chú trọng ánh sáng, bóng đổ và kết cấu bề mặt, không một chút màu. |
| Anime | Phong cách anime Nhật: nét vẽ sạch, màu tươi rực, nhân vật mắt to biểu cảm, nền vẽ chi tiết. |
| Surrealism | Siêu thực mơ mộng: vật thể đặt cạnh nhau phi logic, tỉ lệ bất thường, ánh sáng kỳ ảo, cảm giác như trong giấc mơ. |
| Canvas | Tranh sơn dầu trên vải: nét cọ thấy rõ, màu dày xếp lớp, kết cấu vải canvas, ánh sáng hội họa cổ điển. |
| Sketch | Phác thảo chì tay: nét vẽ mảnh, giấy trắng lộ nền, chi tiết gợi ý không tô kín, cảm giác đang vẽ dở. |
| 3D | Render 3D: bề mặt mịn, ánh sáng studio mềm, chiều sâu rõ, nhân vật như figure phim hoạt hình 3D. |
| Cyberpunk | Thành phố tương lai: đèn neon xanh-hồng-tím, đường ướt phản chiếu, mưa, khói, công nghệ cao đời sống thấp. |

## Tính năng 8 — Chọn Chủ đề dưới phần chọn Style
**Hung nói 19:08 ngày 30/11/2026:**
> "Dưới phần chọn style là chọn chủ đề: Chân dung / Thể thao / Thời trang / Nghệ thuật / Sự kiện / Phong cảnh / Kiến trúc / Nội Thất / Macro / Sản phẩm / Poster / Ẩm thực / Phóng sự (Cũng cho phép thay đổi, tạo mới trong setting)"

### Thiết kế
- Form thêm dropdown **Chủ đề** ngay dưới dropdown **Style**. Mặc định: **Chân dung**.
- Danh sách mặc định (13 chủ đề, theo đúng thứ tự Hung ghi):
  | Chủ đề | Mô tả cho agent |
  |---|---|
  | Chân dung | Chụp người: mặt, bán thân, toàn thân; biểu cảm, thần thái, ánh sáng chân dung. |
  | Thể thao | Vận động và hành động: chuyển động, năng lượng, mồ hôi, sân đấu, khoảnh khắc quyết định. |
  | Thời trang | Trang phục và phong cách: người mẫu, catwalk, studio, phụ kiện, xu hướng. |
  | Nghệ thuật | Sáng tạo và ý tưởng: thử nghiệm, bố cục phá cách, cảm xúc, chất liệu nghệ thuật. |
  | Sự kiện | Lễ hội, cưới hỏi, biểu diễn, đám đông, khoảnh khắc đáng nhớ của một dịp. |
  | Phong cảnh | Thiên nhiên: núi, biển, rừng, hoàng hôn, thời tiết, không gian rộng. |
  | Kiến trúc | Nhà và công trình: đường nét, hình khối, vật liệu, không gian, ánh sáng kiến trúc. |
  | Nội Thất | Không gian trong nhà: phòng, đồ nội thất, cách bài trí, ánh sáng nội thất. |
  | Macro | Cận cảnh cực gần: chi tiết nhỏ, côn trùng, giọt nước, kết cấu bề mặt. |
  | Sản phẩm | Hàng hóa: chụp quảng cáo, nền sạch, sản phẩm nổi bật, ánh sáng thương mại. |
  | Poster | Thiết kế áp phích: bố cục đồ họa, chữ, thông điệp, màu sắc ấn tượng. |
  | Ẩm thực | Món ăn và đồ uống: bàn ăn, hơi nóng, màu sắc hấp dẫn, cảm giác ngon miệng. |
  | Phóng sự | Đời thường kể chuyện: khoảnh khắc thật, không dàn dựng, con người và cuộc sống. |
- Chủ đề **không** đổi thư mục lưu ảnh (prefix vẫn theo Style — tính năng 7) và **không** gắn hậu tố vào prompt. Tác dụng của nó:
  1. Ghi vào job (như style), hiện trong meta card/viewer.
  2. Đưa cho agent khi viết prompt (tính năng 3/4): agent đọc mô tả chủ đề + mô tả style + ý tưởng đơn giản để viết prompt đúng loại ảnh.
- **Cài đặt → mục Chủ đề:** sửa (tên / mô tả), thêm chủ đề mới — cùng cách làm với mục Style (tính năng 7). Xóa chủ đề: không làm ở v0.1 (job cũ còn trỏ tới tên đó).
- Chủ đề áp dụng cho cả batch (form-level, như style): mọi ảnh trong 1 lần batch cùng 1 chủ đề.
- **Tránh nhầm tên:** batch "Theo chủ đề" (tính năng 1) dùng ô nhập **"Chủ đề chung"** (text tự do, 1 chủ đề cho N ảnh) — khác với dropdown **"Chủ đề"** (loại ảnh) ở form. Trong UI ghi rõ nhãn để không lẫn.

## Ví dụ chuẩn: agent viết prompt từ Style + Chủ đề + ý tưởng (Hung nói 19:11 ngày 30/11/2026)
> "anh nghĩ agent hiểu cái này. Ví dụ người dùng chọn style Vintage, chủ đề kiến trúc, nhập thêm vào ô prompt ngôi nhà ngoại ô thì agent biết ngay phải làm gì rồi"

- **Đầu vào:** Style = Vintage, Chủ đề = Kiến trúc, ô prompt = "ngôi nhà ngoại ô".
- **Agent phải hiểu:** ảnh kiến trúc (đường nét, hình khối, vật liệu, không gian) chụp theo chất Vintage (phim cũ, tông ấm phai màu, hạt film, ánh sáng mềm hoài cổ) — chủ thể là một ngôi nhà ngoại ô.
- **Đầu ra mong đợi (ghi vào ô prompt, không tự submit):** một prompt đầy đủ kiểu như: "A vintage film photograph of a suburban house, warm faded tones, soft film grain, gentle nostalgic light, gabled roof and brick facade, quiet garden in front, late afternoon sun, 35mm lens, timeless countryside mood."
- Đây là test case chuẩn cho đường agent viết prompt (tính năng 4): đầu vào 3 mảnh (style + chủ đề + ý tưởng ngắn) → prompt đầy đủ đúng chất style, đúng loại ảnh của chủ đề, giữ nguyên chủ thể người dùng nhập.
- Đã cài vào code: `AGENT_PROMPT_EXAMPLE` + ví dụ few-shot trong `agentStyleBrief()` (`src/lib/styles.ts`) — hộp preview "Hướng dẫn sẽ gửi cho agent" ở Workshop hiện ví dụ này, dùng cho cả bản template tạm (v0.1, chưa có API key) lẫn khi gọi Gemini thật sau này. Kiểm chứng bằng driver `verify/drive.cjs` bước 3c (19/19 PASS 30/11/2026).

## Tính năng 9 — Nút "Ảnh tham chiếu" mở khung upload, tối đa 10 ảnh như workflow
**Hung nói 19:14 ngày 30/11/2026:**
> "check box dùng ảnh tham chiếu nên thay bằng button, nhấn vào sẽ có khung upload, tối đa 10 ảnh như workflow"

### Thiết kế
- **Bỏ checkbox "Dùng ảnh tham chiếu"** trong form (Workshop.tsx:906). Thay bằng **nút "Ảnh tham chiếu"** — bấm mở **khung upload** với các ô slot Picture của workflow.
- **Không list cả 10 ô cùng lúc (Hung sửa 19:27): lúc đầu khung chỉ hiện đúng 1 ô trống (Picture 1); thêm 1 ảnh vào thì ô trống tiếp theo mới hiện; cứ thế tới tối đa 10 ô.** Upload 1 ảnh → hiện ô 2; upload 2 → hiện ô 3…; đủ 10 ảnh thì không còn ô trống. Chỉ có đúng 1 ô trống hiện tại một thời điểm.
- **Nút + thêm ảnh (Hung thêm 19:28): khi đã upload ít nhất 1 ảnh tham chiếu thì khung hiện nút "+" ("Thêm ảnh tham chiếu")** — bấm vào là mở hộp chọn file cho slot tiếp theo (không cần bấm vào ô trống). Chưa upload ảnh nào thì chưa có nút + (chỉ có ô trống Picture 1). Đủ 10 ảnh thì nút + biến mất.
- Ô 1 ghi rõ: **"Picture 1 — ảnh để edit (nhận diện)"**. Ô 2–10: "Picture 2–10 — ảnh tham chiếu thêm". Mỗi ô: xem thumbnail, bấm để chọn/thay ảnh, nút xóa để bỏ ảnh khỏi ô. Hiện số lượng đã chọn, vd "3/10".
- Khi submit: mỗi ảnh đã chọn được upload lên ComfyUI `input/` (dùng `uploadImage` sẵn có), rồi override đúng node LoadImage của slot đó bằng tên file đã upload. Job lưu danh sách ảnh tham chiếu để Tạo lại dùng lại (không cần upload lại) và viewer hiện được.
- Không chọn ảnh ô nào thì slot đó để trống — **không** dùng ảnh cũ trong file workflow. Riêng Picture 1: nếu để trống thì giữ hành vi cũ (dùng ảnh mặc định trong file workflow, hiện là IMG_0680.jpg).
- **Quy tắc bypass theo số ảnh (Hung chốt 19:18): upload N ảnh → N slot chạy, 10−N slot bypass.** Upload 1 ảnh → bypass 9 slot; upload 2 → bypass 8; upload 10 → không bypass slot nào. Ảnh xếp vào slot theo thứ tự từ 1 trở lên; xóa ảnh ở một slot thì các ảnh sau dồn lên (không để lỗ trống giữa), đúng như ghi chú trong file workflow ("Fill slots from 1 upward").
- Nhắc trong UI như cũ: chỉ ảnh của đúng nhân vật mới làm Picture 1 (luật Hung chốt 20/11).
- Nút "Vẽ phác thảo bố cục" giữ nguyên (v0.2, mờ "sắp có").

### BUG BẮT ĐƯỢC KHI LÀM TÍNH NĂNG NÀY — converter đang đưa cả node tắt vào prompt (phải sửa cùng lượt)
Đã đọc file workflow thật (`minimax_h3_image_8gb_vram_original.json`):
- Node 42–50 (Picture 2–10) đang ở **mode 4 = bypassed**; node 12–17 (chuỗi upsampler: CLIPLoader Qwen3.5 9B + TextGenerateV2 + …) đang ở **mode 2 = muted**. Picture 1 (node 41) mode 0, đang chạy.
- `graphToApi` trong `electron/main/comfy.ts` hiện đưa **mọi** node vào API payload, không trừ node muted/bypassed — tức mỗi lần submit đều có nguy cơ: (a) ComfyUI nhận cả 9 ảnh tham chiếu cũ (bacsi, vacvara…) dù người dùng không chọn, (b) chuỗi upsampler 9B chạy theo dù "Enhance prompt" đang tắt.
- **Cách sửa (theo đúng cách ComfyUI export): submit phải loại node mode 2 (muted) và mode 4 (bypassed) khỏi API payload; chỉ đưa một slot Picture trở lại khi người dùng đã chọn ảnh cho slot đó** (coi như mode 0). Slot trống thì loại hẳn. (Sau này nếu mở tính năng "Enhance prompt" thì mới đưa lại chuỗi node 12–17 — không phải v0.1.)
- Đã cài vào code (30/11/2026): `graphToApi` (`electron/main/comfy.ts`) loại node mode 2/4 + link từ node bị loại, `detectOverrides` detect đủ 10 slot Picture; submit (`electron/main/main.ts`) upload từng ảnh rồi đưa đúng slot trở lại; form Workshop dùng danh sách ảnh có thứ tự (xóa thì dồn lên); job lưu `pictures` (slot + tên file) để Tạo lại dùng lại không upload lại; `lastPicture1Name` trong settings đã bỏ. Kiểm chứng: unit test `verify/graphToApi.test.cjs` 18/18 + driver `verify/drive.cjs` bước 8, tổng 31/31 PASS.

## v0.1.2 (30/11/2026 tối) — fix map widget + nhật ký bền vững

### Fix map widget: node 24 nhận sai `multiple` (16 thay vì 32)
- **Bug:** `widgets_values` chứa 1 giá trị cho MỖI input dạng widget theo thứ tự spec, KỂ CẢ input đã link (vd node 24 ResolutionSelector widgets [<tỉ lệ>, 16, 32] dù megapixels đã link từ node 23). Vòng lặp map widget cũ bỏ qua input đã link mà KHÔNG tiêu thụ slot nên widget sau lệch trái 1 ô — node 24 nhận `multiple=16` (giá trị stale của megapixels) thay vì `32` đúng.
- **Sửa trong `graphToApi` (`electron/main/comfy.ts`):** input dạng widget LUÔN tiêu thụ 1 slot `widgets_values`, chỉ ghi map khi CHƯA link (link thắng). Đồng thời sửa `isWidgetSpec` — bản cũ trả true cho MỌI spec dạng mảng (kể cả `['IMAGE', {}]`), khiến input nối link không phải widget vẫn "ăn" slot (lộ ra khi sửa vòng lặp: node 34 SaveImage mất `filename_prefix`, node 33 VAEDecodeTiled lệch `tile_size`); giờ chỉ INT/FLOAT/STRING/BOOLEAN và combo mới tính là widget.
- **LƯU Ý về nguyên nhân lỗi 400 tối 30/11 (node 18/33):** fix này khôi phục đúng giá trị workflow (bắt buộc), nhưng KHÔNG khẳng định là nguyên nhân duy nhất. Bảng node 60: 3:4/16 MP = 3552x4736, 9:16/16 MP = 3072x5472, đều là bội của 32 — nên ở 16 MP thì multiple=16 cho cùng kích thước, lỗi multiple một mình không giải thích được lỗi 400 nếu Hung chạy 16 MP; ở Draft 1 MP (880x1184) và 8 MP (2512x3344) thì multiple=16 cho chiều rộng sai chuẩn 32 thật. Nguyên nhân thật còn tùy cỡ ảnh Hung dùng (đang hỏi anh). Server cũng từng gán nhầm node lỗi (18/33), nên cần log đủ `node_errors` để biết chắc nếu sau fix vẫn lỗi.
- **Kiểm chứng:** unit test `verify/graphToApi.test.cjs` thêm assert node 24 `multiple=32`, `widgetMap[24] = {0: aspect_ratio, 2: multiple}`, megapixels vẫn link `[23,0]`, node 18/23/30 map rỗng; driver `verify/drive.cjs` thêm assert payload job 1 `multiple=32`.

### Nhật ký bền vững (Hung yêu cầu 30/11 tối — toast ẩn nhanh quá, không đọc kịp lỗi)
- Logger mới `electron/main/logger.ts`: ghi dòng có timestamp vào `userData/logs/app.log` (tự tạo thư mục); file > 1 MB thì xoay thành `app.log.1` rồi ghi mới; mọi thao tác try/catch, không bao giờ làm crash app.
- Ghi log: app khởi động; mỗi lần submit OK (prompt id, tỉ lệ, cỡ MP, style, seed); submit LỖI với TOÀN BỘ body lỗi server (gồm `node_errors`); job xong/lỗi; giải phóng VRAM. Console ra PowerShell vẫn giữ như cũ.
- IPC mới: `app:getLogPath`, `app:readLog` (~200 dòng cuối), `app:openLog` (mở file bằng app mặc định), `app:clearLog`.
- Cài đặt thêm mục "Nhật ký (log)": hiện đường dẫn file log (chỉ đọc), nút "Mở file log" / "Làm mới" / "Xóa log", khung xem ~100 dòng cuối (làm mới mỗi lần mở trang Cài đặt).
- Kiểm chứng: unit test `verify/logger.test.cjs` (ghi dòng + xoay file > 1 MB + đọc N dòng cuối + xóa log); driver assert sau submit thì file log tồn tại và có dòng Submit OK, trang Cài đặt có mục log.

## v0.1.4 (30/11/2026 tối) — NGUYÊN NHÂN THẬT của lỗi 400 `prompt_outputs_failed_validation` (node 18/33)

### Nguyên nhân: link origin id app gửi là số, ComfyUI API bắt buộc là chuỗi
- **Bug (có trong MỌI lần submit từ v0.1):** `graphToApi` (`electron/main/comfy.ts`) viết `linked[inp.name] = [link[1], link[2]]` — `link[1]` là số nguyên lấy thẳng từ workflow JSON nên payload chứa vd `"images": [33, 0]`, `"source": [18, 0]` (cả 26 link trong payload đều dạng `[số, số]`).
- **Chuẩn đúng (UI ComfyUI):** frontend `graphToPrompt` (`ComfyUI_frontend/src/utils/executionUtil.ts:165`) gửi `[resolvedInput.origin_id, resolvedInput.origin_slot]` với `origin_id` kiểu `ExecutionId = string` (`ExecutableNodeDTO.ts:23,41`) — tức `["33", 0]`. Chạy manual trong UI luôn đúng vì UI gửi chuỗi.
- **Cơ chế lỗi trên server:** `execution.py:974-975` `validate_inputs` làm `o_id = val[0]; o_class_type = prompt[o_id]['class_type']` KHÔNG ép kiểu. Key của prompt là chuỗi (JSON) nên `prompt[33]` (số) ném `KeyError(33)`; `str(KeyError(33))` = `"33"` (không ngoặc) — khớp đúng chuỗi details trong log của Hung. `validate_prompt` ghi thành `{"message": "Exception when validating node", "details": "33"}`.
- **Vì sao đúng 2 node 33 và 18:** prompt có 2 output node (`OUTPUT_NODE=True`) — SaveImage 34 (link đầu tiên `[33,0]`) và PreviewAny 19 (link đầu tiên `[18,0]`, `comfy_extras/nodes_preview_any.py:17` xác nhận OUTPUT_NODE=True). Mỗi node raise ở link đầu tiên của nó → details = `"Exception when validating node: 33\nException when validating node: 18"`. Mô phỏng Python trên payload app tái tạo đúng chuỗi này từng byte; đổi sang id chuỗi thì lookup thành công.
- **Vì sao `extra_info` rỗng:** theo thiết kế — `validate_prompt` trả `error.extra_info = {}` và `node_errors` chi tiết ở riêng; route `/prompt` trả `{"error": ..., "node_errors": ...}` (`server.py:1238`). App chỉ đọc `parsed.error.extra_info.node_errors` nên đã vứt mất chẩn đoán thật của server (xem fix phụ dưới).
- **Vì sao lỗi này bị che tới tận v0.1.2:** lỗi `missing_node_type` (MarkdownNote) được kiểm tra TRƯỚC validation, nên chưa submit nào tới được bước validation cho tới khi v0.1.1 loại node không link. Lỗi không phụ thuộc ảnh tham chiếu / prompt / seed / tỉ lệ / cỡ MP — khớp với test quyết định 21:27:50 của Hung (upload đúng 000_19.png làm Picture 1 vẫn lỗi y hệt).
- **Đã loại trừ (có bằng chứng):** file IMG_0680.jpg thiếu (test 21:27:50 dùng 000_19.png tồn tại vẫn lỗi); prompt rỗng (Workshop chặn submit khi prompt rỗng); seed 2^48 (seed workflow gốc 736588900306622 ≈ 7.4e14 còn lớn hơn, manual chạy được); aspect `'3:4 (Portrait Standard)'` (giá trị hợp lệ của enum `AspectRatio` thật, `comfy_extras/nodes_resolution.py`); size override (node 20 boolean + node 21/22 MP đúng; node 24 multiple=32 đúng sau v0.1.2); style prefix (chuỗi hợp lệ). Định nghĩa node thật đã đối chiếu từ source ComfyUI master: MiniMaxH3ImageConditioning (`nodes_minimax_h3.py:740`, không có VALIDATE_INPUTS riêng), ComfySwitchNode (`nodes_logic.py:125`, switch required đầu tiên, on_false/on_true optional lazy), ResolutionSelector, VAEDecodeTiled (không VALIDATE_INPUTS riêng), LoadImage (VALIDATE_INPUTS có kiểm tra file tồn tại — `nodes.py:1817-1821` — nhưng không phải đường lỗi lần này).

### Sửa trong `electron/main/comfy.ts`
1. **Link id dạng chuỗi:** `linked[inp.name] = [String(link[1]), link[2]]` (kèm comment dẫn nguồn frontend `ExecutionId = string` + cơ chế KeyError).
2. **Hiện đúng chẩn đoán lỗi:** `toShortPromptError` giờ đọc `parsed.node_errors` ở TOP-LEVEL của response 400 (fallback `error.extra_info.node_errors` cho server cũ) và ghi toàn bộ response đã parse vào file log (type mới `NodeErrors`). Đây là lý do chẩn đoán thật từng bị ẩn.
- **Kiểm chứng:** `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test `verify/graphToApi.test.cjs` **29/29 PASS** (26 cũ + 3 mới: node 34 `images ["33",0]`, node 19 `source ["18",0]`, quét toàn payload mọi link đều có origin id chuỗi); `verify/run-logger-test.sh` PASS; driver `verify/drive.cjs` **42/42 PASS** sau khi đóng gói lại (lần chạy đầu 39/42 — 3 assert link-chuỗi fail vì driver chạy bản `release/linux-unpacked/` đóng gói TRƯỚC fix; đóng gói lại bằng `verify/package-test.sh` rồi chạy lại thì đủ 42/42 — bài học: sau mỗi `npm run build` phải đóng gói lại trước khi chạy driver).
- **CHƯA ĐẨY REPO** — chờ Hung duyệt rồi push 1 đợt (cùng bộ 40 file như v0.1.2/v0.1.3; file đổi: `electron/main/comfy.ts`, `verify/graphToApi.test.cjs`, `verify/drive.cjs` + 2 file doc này).
- **Lưu ý tiềm ẩn (chưa sửa):** spec ComfySwitchNode trong stub `verify/stub-comfy.cjs` (required on_false/on_true FLOAT, switch cuối) KHÔNG khớp spec thật (switch required đầu tiên, on_false/on_true optional `'*'`); vô hại với workflow này vì switch node 18 đã link (link thắng map widget), nhưng test qua stub không kiểm chứng đúng map switch thật. Tương tự spec MiniMaxH3ImageConditioning trong stub chỉ là xấp xỉ thô (required {image}) so với schema thật — kết quả payload giống nhau ở đây (mọi widget của nó đều đã link).

## v0.1.5 (30/11/2026 tối) — Job lỗi lúc chạy bị ghi nhầm thành "xong (không có ảnh)"

### Vấn đề: app bỏ qua `status` trong history entry
- Sau v0.1.4, prompt vào hàng đợi được nhưng chạy 0.09s rồi dừng, không ra ảnh. Hung xác nhận job id app và ComfyUI đúng là 1 → chính prompt đó lỗi lúc chạy (runtime error), không phải job khác, không phải upload.
- ComfyUI ghi prompt lỗi vào `/history` với `status: {status_str: 'error', completed: true, messages: [...]}` (source: `execution.py` `PromptQueue.ExecutionStatus` + `task_done`, `status_dict` chép vào entry). App (`jobs:refresh` trong `electron/main/main.ts`) chỉ đọc `h.outputs`, thấy không có ảnh thì ghi "Job xong (không có ảnh)" và đánh `done` — lỗi thật bị giấu.
- Lần này submit CÓ kèm ảnh tham chiếu (Hung xác nhận 21:52) → giả thuyết LoadImage tìm IMG_0680.jpg mặc định (file tác giả workflow, không có trên máy anh) CHẾT. Nguyên nhân lỗi lúc chạy 0.09s vẫn CHƯA RÕ — cần dòng lỗi đỏ trong console ComfyUI (hoặc log app sau bản này, vì giờ app đã đọc `status.messages`).

### Sửa
1. `electron/main/comfy.ts`: `HistoryEntry` thêm `status?: { status_str: 'success' | 'error'; completed: boolean; messages: string[] }`; `getHistory` và `getHistoryOne` truyền qua `v.status`.
2. `electron/main/main.ts` (`jobs:refresh`): khi entry history có `status_str === 'error'` → job `failed`, `job.error` = messages nối lại (cắt 2000 ký tự), ghi log `[error] Job lỗi lúc chạy` với promptId + error. Các nhánh còn lại không đổi (có ảnh → done; success không ảnh → done (không có ảnh)).
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS (không đổi); test `getHistory` với server mock trả entry `status_str: 'error'` + message → status và message chảy đúng, entry success vẫn đọc đúng outputs (STATUS FLOW OK).

## v0.1.6 (30/11/2026 tối) — Lỗi `comfy:free`: `SyntaxError: Unexpected end of JSON input` chỉ hiện ở console PowerShell

### Nguyên nhân: ComfyUI trả 200 body rỗng, app `res.json()` trên body rỗng
- Hung paste lỗi từ console PowerShell: `Error occurred in handler for 'comfy:free': SyntaxError: Unexpected end of JSON input` (stack `JSON.parse` trong undici). Job trong app KHÔNG báo lỗi — lỗi chỉ hiện ở console, vì các chỗ gọi `freeMemory()` ở renderer đều catch và bỏ qua (`.catch(() => undefined)` / try-catch), còn Electron log lỗi handler ra console.
- Cơ chế (đối chiếu source ComfyUI master): `POST /free` trả `web.Response(status=200)` — body RỖNG (`server.py:1303`); tương tự `POST /interrupt` và `POST /queue` (clear) cũng trả 200 rỗng. `fetchJson` (`electron/main/comfy.ts`) làm `await res.json()` trên mọi response OK → body rỗng ném `SyntaxError: Unexpected end of JSON input`. Lỗi này không chặn submit (freeMemory được gọi trước batch trong try-catch, server vẫn giải phóng xong rồi mới ném ở phía parse), nhưng ồn và gây nhầm với lỗi job.
- Ba endpoint bị ảnh hưởng: `/free` (nút Giải phóng VRAM + trước/sau batch), `/interrupt` (hủy job), `/queue` clear (hủy job). Cả ba đều qua `fetchJson`.

### Sửa (1 chỗ, `electron/main/comfy.ts` — `fetchJson`)
- Đọc body bằng `res.text()` trước: rỗng (chỉ whitespace) thì trả `null`, có nội dung mới `JSON.parse(text)`. Nhánh lỗi non-OK giữ nguyên (đọc text làm message). `freeMemory` / `interrupt` / `clearQueue` trả `Promise<void>` nên `null` là đúng.
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS; test mock server trả 200 body rỗng cho cả 3 endpoint → `freeMemory` / `interrupt` / `clearQueue` đều OK, không ném lỗi (EMPTY-BODY FIX OK). Lưu ý: lần test đầu FAIL chỉ vì bundle `verify/comfy-test.cjs` chưa build lại sau khi sửa source — phải chạy `verify/run-graphtoapi-test.sh` (nó build lại bundle bằng esbuild) rồi mới test.
- Vẫn mở: nguyên nhân lỗi lúc chạy 0.09s của prompt (job không báo lỗi trong app, chỉ console) vẫn chưa rõ — v0.1.5 đã cho app đọc `status` history để hiện đúng lỗi; cần Hung pull v0.1.5/v0.1.6 rồi submit lại để app ghi đúng message lỗi, hoặc gửi dòng lỗi đỏ trong console ComfyUI.

## v0.1.7 (30/11/2026 tối) — Log "xong (không có ảnh)" giờ ghi thêm status để chẩn đoán dứt điểm

### Vấn đề: sau khi build lại bằng `npm run dev`, log vẫn là câu cũ
- Hung chạy app bằng `npm run dev` (đã gửi log build:preload) và submit lại lúc 22:06, log vẫn `Job xong (không có ảnh)` (promptId 30327604...), anh nói "vẫn lỗi đấy mà".
- Câu cũ không phân biệt được 2 trường hợp: (a) app đang chạy vẫn là bản cũ (process Electron main chỉ load `dist/electron/main.cjs` lúc khởi động — chỉ chạy `npm run build` mà không tắt hẳn app rồi chạy lại `npm run dev` thì main vẫn cũ; bản .exe đóng gói thì phải `npm run dist` mới cập nhật), và (b) bản mới đã chạy nhưng entry history có `status` KHÔNG phải `'error'` (là `'success'` hoặc không có status — ComfyUI bản cũ có thể không trả `status` trong history), nên nhánh lỗi v0.1.5 không bắt được và rơi về câu cũ.
- Nếu là (b) thì prompt "thành công" nhưng không ra ảnh, chạy 0.09s — tức là gần như không có node nặng nào chạy (khác hẳn lỗi runtime throw). Cần biết status thật mới phân biệt được.

### Sửa (1 chỗ, `electron/main/main.ts` — nhánh "xong (không có ảnh)" trong `jobs:refresh`)
- Log thêm `status` (`h.status?.status_str ?? 'none'`), `messages`, và `outputNodes` (các key trong `h.outputs`). Lần submit tới log sẽ hiện rõ entry là `success` / `error` / `none` và có node output nào — đủ để kết luận là (a), (b), hay lỗi thật.
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS.
- Cần Hung làm: tắt hẳn app đang chạy (Ctrl+C ở cửa sổ `npm run dev`, đóng cửa sổ app) rồi chạy lại `npm run dev` từ đầu để process main load code mới, submit 1 lần, gửi log.

## v0.1.8 (30/11/2026 tối) — Log payload thật đã gửi + ĐÃ RÕ: prompt "success" nhưng chỉ chạy node PreviewAny

### Bằng chứng quyết định (log 22:14:51 + ảnh Job History Hung gửi 22:18)
- Log v0.1.7: `Job xong (không có ảnh) {"promptId":"d170503f...","status":"success","messages":[["execution_start",...],["execution_cached",{"nodes":["11"],...}],["execution_success",...]],"outputNodes":["19"]}`.
- Đọc ra: status là **"success"** (không lỗi — nhánh lỗi v0.1.5 đúng là không bắt); `execution_cached` chỉ có node **11** (PrimitiveBoolean "Enhance prompt"); `execution_start` → `execution_success` chỉ **33ms**; `outputNodes` chỉ có **["19"]** (PreviewAny — node xem trước chuỗi prompt từ switch 18, không phải ảnh).
- Ảnh Job History ComfyUI Hung gửi: Job #7 0.09s, #8 0.03s, #9 0.03s, #10 0.04s, #11 0.03s — tất cả "completed" (tick xanh) trong ~0.03–0.09s. Tạo ảnh H3 thật phải mất phút (load model 21GB + text encoder 15.7GB + sample + VAE decode), không thể 0.03s.
- Kết luận: prompt "thành công" nhưng chuỗi tạo ảnh (node 30 conditioning → 39 sampler → 33 VAE decode → 34 SaveImage) **không hề chạy**. Chỉ có subgraph nhẹ (prompt 10 → switch 18 → PreviewAny 19, + boolean 11 từ cache) chạy. Vì vậy không lỗi, không ảnh, xong trong 33ms.
- Chưa rõ nguyên nhân: payload (theo converter + stub) có đủ 22 node gồm cả 34, nhưng thực tế chạy chỉ có node 19 ra output. Khả năng: (a) payload thật gửi lên thiếu chuỗi nặng (do file workflow trong Settings khác file đã kiểm chứng, hoặc node 34 bị loại vì mode/link), hoặc (b) ComfyUI không chạy chuỗi nặng vì lý do khác. Cần log payload thật mới phân biệt được.

### Sửa (1 chỗ, `electron/main/main.ts` — sau `submitPrompt`, trong handler submit)
- Log thêm dòng `Submit payload`: đường dẫn file workflow đang dùng (`workflowFile(settings)`), danh sách node trong payload (`id:class_type`, đã sắp xếp), danh sách node bị loại (`conversion.excludedNodeIds`), và inputs của node SaveImage (hoặc `'absent'` nếu không có trong payload).
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần, submit 1 lần, gửi dòng log `Submit payload` — sẽ thấy ngay node 34 có trong payload không và file workflow nào đang được dùng.

## v0.1.9 (30/11/2026 tối) — NGUYÊN NHÂN THẬT job 0.03s: output SaveImage lỗi validation nên bị loại khỏi hàng đợi, chỉ PreviewAny chạy

### Bằng chứng (log 22:24:14 "Submit payload" Hung gửi)
- Payload ĐÚNG và ĐỦ: workflow `C:\PictureAIFactory\workflows\minimax_h3_image_8gb_vram_original.json`; 22 node gồm đủ chuỗi nặng (1 UNETLoader, 2 CLIPLoader, 3 VAELoader, 30 MiniMaxH3ImageConditioning, 31 ConditioningZeroOut, 33 VAEDecodeTiled, **34 SaveImage**, 35 RandomNoise, 36 CFGGuider, 37 BasicScheduler, 38 SamplerLCM, 39 SamplerCustomAdvanced, 41 LoadImage); loại đúng 12–17 (upsampler muted), 42–50 (Picture 2–10 bypassed), 60–61 (note); SaveImage inputs `{"images":["33",0],"filename_prefix":"h3_image/realistic"}` — link id chuỗi đúng (v0.1.4).
- Nhưng job vẫn "success" 28ms, `execution_cached` chỉ [10,11,18,19], `outputNodes` chỉ ["19"]. Payload đúng mà chuỗi nặng không chạy → lỗi KHÔNG nằm ở payload, mà ở cách ComfyUI xử lý prompt.

### Cơ chế (đọc từ source ComfyUI master — `execution.py` `validate_prompt` + `server.py` `/prompt`)
- `validate_prompt` kiểm tra TỪNG output node riêng (node có `OUTPUT_NODE=True`): output nào lỗi validation thì bị loại khỏi `good_outputs` (log server "Output will be ignored"), output nào đạt thì giữ lại.
- Nếu còn ≥1 output đạt → `/prompt` trả **200** (không phải 400) với `{"prompt_id", "number", "node_errors"}`; prompt được đưa vào hàng đợi với `outputs_to_execute` = CHỈ các output đạt. Các output lỗi KHÔNG chạy, không ảnh, không báo lỗi 400.
- Ở đây: output 19 (PreviewAny, chỉ cần prompt 10→18) đạt → chạy 28ms, success, ra preview text. Output 34 (SaveImage, cần cả chuỗi 41→30→39→33→34) lỗi validation → bị loại, chuỗi nặng không chạy. Khớp 100% mọi quan sát: 200, success, 0.03s, chỉ node 19, không ảnh, không lỗi.
- Nghi nhất cho lỗi validation của chuỗi 34: **LoadImage (node 41) kiểm tra file tồn tại trong `VALIDATE_INPUTS`** (theo báo cáo điều tra: `nodes.py:1817-1821`) — file ảnh Picture 1 không có trên server thì cả chuỗi 41→30→39→33→34 lỗi validation. Các khả năng: submit không kèm ảnh (node 41 giữ mặc định workflow IMG_0680.jpg — file của tác giả, không có trên máy anh; file manual của anh là 000_19.png), hoặc ảnh upload lên nhưng tên/subfolder không khớp nên LoadImage không tìm thấy.

### Sửa (v0.1.9)
1. `electron/main/comfy.ts` — `submitPrompt` giờ trả `{promptId, nodeErrors}` (đọc `node_errors` trong response 200, trước đây chỉ đọc `prompt_id` nên chẩn đoán thật bị vứt).
2. `electron/main/main.ts` — sau submit, nếu `nodeErrors` khác rỗng thì log `[error] Submit có node_errors — một số output bị loại` kèm toàn bộ node_errors; log `Submit payload` thêm `picture1` (inputs thật của node LoadImage 41) và `nodeErrors`.
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần, submit 1 lần, gửi dòng log `Submit payload` + dòng `[error] Submit có node_errors` (nếu có) — sẽ thấy đúng node nào lỗi validation và vì sao (tên file LoadImage đang dùng).

## v0.1.10 (30/11/2026 tối) — Chống cache theo chẩn đoán của Hung: tên file ảnh duy nhất + seed random mỗi lần

### Chẩn đoán của Hung (22:30)
- ComfyUI chỉ chạy lại node nào có input thay đổi. Nếu app gửi lại cùng seed + cùng prompt + cùng tên file ảnh thì toàn bộ graph lấy từ cache, xong trong vài chục ms. Cách xử lý: random seed mỗi lần chạy; upload ảnh với tên file duy nhất (timestamp/uuid) hoặc overwrite kèm tên mới.
- Bổ sung từ log: các node nhẹ (10, 11, 18, 19) ĐÃ được lấy từ cache (nằm trong `execution_cached`), còn chuỗi nặng (30/39/33/34) không nằm trong cached lẫn outputNodes — tức là không chỉ cache mà output 34 còn bị loại khỏi hàng đợi ở bước validation (v0.1.9). Hai sửa dưới đây xử cả hai: tên mới buộc LoadImage chạy lại + đảm bảo file tồn tại khi LoadImage kiểm tra; seed mới buộc sampler chạy lại.

### Sửa
1. `electron/main/main.ts` — thêm `makeUniqueFilename()`: mỗi lần upload ảnh tham chiếu thì đổi tên thành `<tên gốc>_<YYYYMMDDHHMMSS>_<random 6 ký tự><đuôi>` rồi mới upload; LoadImage nhận đúng tên mới trả về (`up.name`). File cũ trên server không bị ghi đè, không mất.
2. `src/pages/Workshop.tsx` — sau khi submit đơn / submit batch thành công thì xóa ô Seed (`setSeedText('')`): ô seed giữ số cũ thì lần sau gửi lại cùng seed → cache. Seed dùng trong job vẫn xem được ở danh sách job và trong log; muốn ghim 1 seed thì nhập lại cho lần chạy đó.
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần, submit 1 lần (kèm ảnh tham chiếu như mọi khi), gửi log — kỳ vọng job chạy vài phút và có ảnh; nếu vẫn 0.03s thì dòng `[error] Submit có node_errors` (v0.1.9) sẽ cho biết node nào lỗi validation.

## v0.1.11 (30/11/2026 tối) — SỬA GỐC: combo (dropdown) bị bỏ qua khi ánh xạ widgets_values + SaveImage bị loại thì coi là lỗi

### Chẩn đoán của Hung (22:37) — ĐÚNG, đã xác nhận bằng log + code
- Log 22:35:36 `node_errors`: node 24 thiếu `aspect_ratio`; node 37 thiếu `scheduler`, `steps="simple"`, `denoise=6`. Tức là combo bị bỏ qua, mọi giá trị sau lệch 1 ô. Vì node 24 + 37 lỗi validation nên output 34 (SaveImage) bị loại khỏi hàng đợi, chỉ còn 19 (PreviewAny) chạy → success 0.03s, không ảnh.
- Nguyên nhân trong code: `/object_info` thật trả combo với kiểu chuỗi `'COMBO'` (vd `["COMBO", {options: [...]}]`) thay vì mảng lựa chọn như stub; `isWidgetSpec` cũ không có `'COMBO'` trong tập kiểu widget nên combo bị bỏ qua (không tiêu thụ slot), các widget sau lệch trái. Ngoài ra spec thật của RandomNoise (35) chỉ có `noise_seed` (control_after_generate là option của seed, không phải input riêng) nhưng `widgets_values` có thêm `'randomize'` ngay sau seed — phải bỏ qua thêm 1 ô.

### Sửa
1. `electron/main/comfy.ts` — `isWidgetSpec`: thêm `'COMBO'` vào tập kiểu widget (khớp snippet Hung gửi). `ObjectInfo` thêm `input_order?: string[]`; `graphToApi` duyệt input theo `input_order` của server nếu có (chuẩn nhất), nếu không thì required rồi optional. Sau input seed (`seed`/`noise_seed`): nếu spec không liệt kê `control_after_generate` mà `widgets_values` còn 1 giá trị chuỗi ngay sau seed thì bỏ qua thêm 1 ô.
2. `electron/main/main.ts` — sau submit, nếu `node_errors` có `dependent_outputs` chứa node SaveImage thì throw lỗi luôn (job không bao giờ có ảnh), thay vì để nó chạy 0.03s rồi báo "Job xong (không có ảnh)" như thành công. Thông báo lỗi kèm toàn bộ node_errors (cắt 1000 ký tự).
3. `verify/graphToApi.test.cjs` — thêm mục 4 dùng định dạng `/object_info` thật: combo kiểu chuỗi `'COMBO'`, RandomNoise spec chỉ có `noise_seed` (widgets_values `[seed, 'randomize']`). Kiểm tra node 37 (scheduler='simple', steps=6, denoise=1), node 24 (aspect_ratio='9:16…', multiple=32, megapixels link), node 35 (noise_seed đúng, không đưa control_after_generate vào payload).
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS (cả mục 4 mới: 9/9, tổng 35+).
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần, submit 1 lần kèm ảnh tham chiếu, gửi log — kỳ vọng job chạy vài phút và có ảnh. Nếu submit lỗi validation thì app báo lỗi ngay (không còn "Job xong" giả).

## v0.1.12 (30/11/2026 tối) — Tạo thư mục style trong output khi tạo ảnh lần đầu

### Yêu cầu của Hung (22:50)
- Sửa `filename_prefix` để thêm thư mục nếu chưa có, theo tên style, khi tạo ảnh lần đầu với style đó; nếu thư mục trùng tên đã có thì cứ lưu ảnh vào đấy. Nhờ vậy thư mục chứa ảnh ở cột Gallery bên phải mới hoạt động (nút "Mở thư mục chứa ảnh" mở được thư mục).

### Sửa (1 chỗ, `electron/main/main.ts` — handler submit, ngay chỗ đặt `filename_prefix`)
- Trước khi submit, app tạo thư mục `outputDir/h3_image/<folder-của-style>` bằng `fs.mkdirSync(..., { recursive: true })` (không lỗi khi thư mục đã tồn tại — cứ lưu vào đấy). Lỗi tạo thư mục chỉ ghi log `[warn]` chứ không chặn submit (ComfyUI vẫn tự tạo thư mục khi lưu). Nếu chưa đặt thư mục output trong Cài đặt thì bỏ qua bước này (ComfyUI tự tạo khi lưu).
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần, submit 1 lần với 1 style (vd Realistic) rồi bấm nút "Mở thư mục chứa ảnh" ở cột Gallery để kiểm tra thư mục `h3_image/realistic` đã có và mở được.

## v0.1.13 (30/11/2026 tối) — Draft size = 2 MP + prefix `h3_image/<style>/<style>_<chủ-đề>`

### Yêu cầu của Hung (22:55 + 22:56 + 22:58)
- "đổi draft size = 2" — Draft từ 1 MP lên 2 MP.
- "output/h3_image/<tên style>/<tên prefix>" — cấu trúc thư mục phải là `output/h3_image/<tên style>/<tên prefix>`.
- "tên prefix = tên style_tên chủ đề.xxxx.png" — tên file là `<style>_<chủ-đề>` + số đếm ComfyUI tự thêm (vd `realistic_chan-dung_00001_.png`).

### Sửa
1. **Draft size = 2 MP** (`workflows/minimax_h3_image_8gb_vram_original.json` — file project, không động file gốc anh gửi): node 21 "Draft megapixels" `widgets_values` 1 → 2; node 20 đổi tiêu đề thành "16 MP (off = 2 MP draft)". App đọc Draft/Full động từ file workflow nên tự nhận draftMp=2 (đã kiểm chứng bằng detectOverrides: draftMp=2, fullMp=16). Dropdown kích thước giờ là 2–16 MP (2 MP = Draft, 3–15 = Full, 16 = Full Max). Comment cập nhật ở `src/lib/sizes.ts` + `electron/main/main.ts` (dòng MP <= Draft).
2. **Prefix = `h3_image/<style>/<style>_<chủ-đề>`** (`electron/main/main.ts` — handler submit): tên file = `<style-folder>_<topic-slug>` (vd `realistic_chan-dung`). Chủ đề slug hóa bằng `slugifyFolder` có sẵn (không dấu, khoảng trắng → '-', vd "Chân dung" → "chan-dung", "Nội Thất" → "noi-that"; rỗng thì mặc định "chan-dung"). ComfyUI tách prefix thành thư mục + tên file → ảnh lưu vào `output/h3_image/<style>/<style>_<chủ-đề>_00001_.png`, đúng cấu trúc Hung muốn. Chỉ ghi `h3_image/<style>` thì ComfyUI lấy `<style>` làm TÊN FILE (`output/h3_image/<style>_00001_.png`) chứ không tạo thư mục style. Thư mục `outputDir/h3_image/<style>` (v0.1.12) vẫn tạo như cũ — giờ ảnh thật sự nằm trong đó. Chữ mô tả "lưu vào h3_image/…" ở form (Workshop), Cài đặt (Settings) và `src/lib/styles.ts` cập nhật theo cấu trúc mới.
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS; mô phỏng tách prefix: `h3_image/realistic/realistic_chan-dung` → thư mục `h3_image/realistic`, tên file `realistic_chan-dung`, file `output/h3_image/realistic/realistic_chan-dung_00001_.png`.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần, submit 1 lần với 1 style + 1 chủ đề rồi kiểm tra: dropdown kích thước bắt đầu từ 2 MP (Draft), và ảnh lưu vào `output/h3_image/<style>/<style>_<chủ-đề>_00001_.png` (bấm nút "Mở thư mục chứa ảnh" ở cột Gallery để mở thư mục đó).

## v0.1.14 (30/11/2026 tối) — Mô tả kích thước hiện số pixel theo MP + tỉ lệ

### Yêu cầu của Hung (23:03)
- Chi tiết "Full 4 MP — chi tiết vừa, chạy nhanh, hợp đăng mạng xã hội" đổi thành tỷ lệ pixel tương ứng của size và tỉ lệ đã chọn, vd chọn 4 MP + tỉ lệ 3:4 thì detail bên dưới đổi thành 1760x2368px, tương tự với các tỉ lệ khác.

### Sửa
- `src/lib/sizes.ts`: thêm `parseAspectRatio` (tách "w:h" từ chuỗi aspect, vd "3:4 (Portrait Standard)" → 3:4) + `pixelsForMp` (tính rộng × cao theo công thức ResolutionSelector của workflow: MP theo MiP, mỗi chiều làm tròn về bội gần nhất của 32). `sizeDescription` nhận thêm tham số `aspect` (tùy chọn) và mở đầu dòng mô tả bằng kích thước pixel, vd `1760×2368 px — Full 4 MP — chi tiết vừa, chạy nhanh, hợp đăng mạng xã hội.`; khi không có tỉ lệ thì chỉ hiện ghi chú chất lượng như trước.
- `src/pages/Workshop.tsx`: truyền `aspect` (tỉ lệ đang chọn trong form) vào `sizeDescription`; `src/pages/Settings.tsx`: truyền `settings.aspectRatio` (tỉ lệ mặc định) vào `sizeDescription`.
- Kiểm chứng: công thức khớp 3 mốc đã biết — 4 MP 3:4 → 1760×2368 (đúng ví dụ Hung đưa), 16 MP 3:4 → 3552×4736, 16 MP 9:16 → 3072×5472 (đúng bảng node 60 trong workflow); thêm: Draft 2 MP 3:4 → 1248×1664, 4 MP 9:16 → 1536×2720, 4 MP 1:1 → 2048×2048, 8 MP 16:9 → 3872×2176. `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần, đổi kích thước + tỉ lệ trong form rồi xem dòng mô tả dưới dropdown đổi số pixel theo (vd 4 MP + 3:4 → 1760×2368 px).

## v0.1.15 (30/11/2026 tối) — Gallery không hiện ảnh: URL phòng thủ + khung báo lỗi

### Vấn đề Hung báo (23:06, kèm ảnh chụp màn hình)
- Job "Realistic • Chân dung • 3:4, Seed 66354484421723" đã Xong (68.6s) nhưng cột Gallery bên phải chỉ hiện ô đen, không thấy ảnh vừa tạo. Thẻ gallery có đủ metadata (style/topic/seed/thời gian) nhưng vùng ảnh đen thui.

### Sửa
1. **`viewUrl` phòng thủ** (`electron/main/comfy.ts`): history ở vài bản ComfyUI có thể thiếu `type` (→ query `type=undefined` làm /view 404), và subfolder trên Windows có thể lẫn `\`. Chuẩn hóa về `type='output'` (khi thiếu) + subfolder dùng `/` trước khi build URL `.../view?filename=...&subfolder=...&type=output`.
2. **Log "Job xong" ghi đủ output** (`electron/main/main.ts` — jobs:refresh): thêm `files` = từng output `{filename, subfolder, type, url}` để chẩn đoán URL nào bị sai khi gallery không hiện ảnh.
3. **Gallery hiện khung báo lỗi thay vì ô đen** (`src/pages/Workshop.tsx`): thêm state `brokenImageJobIds`; `<img>` gắn `onError` → khi tải lỗi, thẻ hiện khung đỏ "Không tải được ảnh" + `subfolder/filename` + hướng dẫn kiểm tra file trong thư mục output và xem log dòng "Job xong" + nút "Thử tải lại" (xóa khỏi danh sách lỗi để thử lại).
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần. Nếu ảnh vẫn không hiện, thẻ gallery giờ hiện tên file + thư mục thay vì ô đen — gửi em tên file đó + dòng log "Job xong" (Cài đặt → Nhật ký) để em xem URL sai ở đâu. Ngoài ra kiểm tra giúp: file ảnh có nằm trong thư mục output không (vd `output/h3_image/realistic/realistic_chan-dung_00001_.png`)?

## v0.1.16 (30/11/2026 tối) — Build lại URL ảnh cho cả job đã xong (dấu `\`/`)

### Chẩn đoán Hung chốt (23:12–23:13)
- "sai dấu đường dẫn \ /" + đường dẫn thật: `h3_image\realistic/realistic_chan-dung_00001_.png` — tức `subfolder` ComfyUI trả về trên Windows là `h3_image\realistic` (dấu `\`), còn tên file là `realistic_chan-dung_00001_.png`. Ghép vào URL `/view` thành `subfolder=h3_image%5Crealistic` → ComfyUI không tìm thấy file → 404 → gallery đen thui.

### Vì sao v0.1.15 chưa đủ
- v0.1.15 đã sửa `viewUrl` (chuẩn hóa `\` → `/`), nhưng `jobs:refresh` bỏ qua job đã 'done' (`continue`) nên URL lưu trong `jobs.json` lúc job xong vẫn giữ dấu `\` sai, không được build lại. Job cũ cứ đen mãi dù đã cập nhật app.

### Sửa (1 chỗ, `electron/main/main.ts` — jobs:refresh)
- Đầu vòng lặp mỗi job, trước khi bỏ qua job đã xong: nếu job có outputs thì chuẩn hóa `subfolder` (`\` → `/`) và build lại `url` bằng `viewUrl` hiện tại; URL đổi thì ghi `changed = true` để lưu lại `jobs.json`. Nhờ vậy bản sửa `viewUrl` áp dụng cho cả job cũ ngay lần refresh đầu sau khi cập nhật, không chỉ job mới xong.
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS; mô phỏng: URL cũ `subfolder=h3_image%5Crealistic` → URL mới `subfolder=h3_image%2Frealistic`.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — lần refresh đầu sẽ tự build lại URL cho job cũ, ảnh trong gallery hiện ra (không cần tạo lại ảnh).

## v0.1.17 (30/11/2026 tối) — Tự nhận thư mục output của Comfy Desktop

### Thông tin Hung đưa (23:17)
- Project nằm ở `C:\PictureAIFactory`, trong khi ảnh ở `C:\Users\Admin\AppData\Local\Comfy-Desktop\ComfyUI-Shared\output\h3_image\realistic\realistic_chan-dung_00001_.png` — hai chỗ khác nhau, app không đoán outputDir từ thư mục project được.

### Sửa
- `electron/main/settings.ts`: thêm `detectComfyOutputDir()` — tìm thư mục output của Comfy Desktop trên Windows (`%LOCALAPPDATA%\Comfy-Desktop\ComfyUI-Shared\output`, dự phòng đường dẫn qua `os.homedir()`), trả '' nếu không tìm thấy. `loadSettings()` (cả nhánh đọc file lẫn nhánh fallback khi lỗi) — nếu `outputDir` chưa đặt thì tự điền bằng đường dẫn detect được; đặt tay thì ưu tiên giá trị đã đặt, không bị detect ghi đè.
- Nhờ vậy nút "Mở thư mục chứa ảnh" + đưa file vào Recycle Bin + mkdir thư mục style (v0.1.12) hoạt động ngay mà không cần cấu hình tay. (Ảnh gallery hiển thị qua URL `/view` của ComfyUI — bản sửa dấu `\`/` ở v0.1.15–v0.1.16 mới là phần sửa hiển thị; outputDir chỉ phục vụ mở thư mục/xóa file/tạo thư mục.)
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS. (Detect chỉ chạy trên máy có thư mục Comfy Desktop thật — máy dev Linux không có nên trả ''.)
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần, vào Cài đặt kiểm tra ô "Thư mục output" đã tự điền `C:\Users\Admin\AppData\Local\Comfy-Desktop\ComfyUI-Shared\output` chưa; bấm nút "Mở thư mục chứa ảnh" ở cột Gallery xem mở đúng thư mục chứa ảnh không.

## v0.1.18 (30/11/2026 tối) — Gallery đọc ảnh từ file local, không dùng URL /view nữa

### Vấn đề Hung báo (23:22)
- Thư mục output đã đúng (v0.1.17 tự nhận) nhưng đường dẫn đến file ảnh vẫn lấy từ `filename_prefix` path nên chưa hiện được ảnh. Tức URL `/view` của ComfyUI (đường dẫn lấy từ `filename_prefix` qua history) vẫn không ra ảnh dù đã sửa dấu `\`/` (v0.1.15–16).

### Sửa
- **Đọc ảnh từ ổ đĩa local thay vì URL /view.** Đường dẫn thật trên đĩa đã đúng sau v0.1.17 (`outputDir` tự nhận thư mục Comfy Desktop), nên gallery/viewer giờ ưu tiên đọc file local:
  - `electron/main/main.ts`: thêm IPC `image:getDataUrl` — đọc file `path.join(outputDir, subfolder, filename)` (`path.join` trên Windows tự xử cả `/` lẫn `\` trong subfolder), trả về data URL base64 (`image/png`/`jpeg`/`webp` theo đuôi file). Trả lỗi khi chưa đặt outputDir hoặc file không có trên đĩa.
  - `electron/preload/index.ts`: expose `getImageDataUrl`.
  - `src/pages/Workshop.tsx`: thêm component `GalleryImage` — mount thì gọi `getImageDataUrl` lấy data URL (cache theo `subfolder/filename` trong `galleryDataUrlCache` để đổi filter không đọc lại file); đọc local lỗi thì dùng lại URL `/view`; cả hai lỗi thì báo hỏng (khung đỏ cũ). Viewer popup cũng dùng data URL local (state `viewerSrc`, effect tải khi mở viewer, dùng cache gallery nếu có sẵn; ảnh kính lúp dùng cùng src).
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS. (Đọc file local chỉ kiểm chứng được trên máy Hung vì máy dev Linux không có thư mục Comfy Desktop/file ảnh thật.)
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — ảnh gallery cũ (job đã xong) hiện ra ngay vì file đã nằm trên đĩa; không cần tạo lại ảnh.

## v0.1.19 (30/11/2026 tối) — Batch prompt chỉ nạp, nhấn Tạo ảnh mới đưa vào hàng đợi

### Hung sửa (23:35–23:36)
- Nhập batch prompt xong KHÔNG đưa thẳng vào hàng đợi mà vẫn đơn thuần là điền prompt thôi — điền xong quay ra đặt và kiểm tra các thông số khác rồi nhấn Tạo ảnh như bình thường để đưa batch vào hàng đợi.
- Chủ đề và style của batch vẫn lấy theo cấu hình như tạo ảnh đơn.

### Sửa (chỉ `src/pages/Workshop.tsx`)
- Thêm state `batchLines: string[]` (danh sách prompt batch đã nạp, ban đầu rỗng).
- `submitBatchPrompts` (nút xác nhận popup): chỉ nạp dòng prompt vào `batchLines` + đóng popup + toast "Đã nạp N prompt — kiểm tra thông số rồi nhấn Tạo ảnh", KHÔNG gọi `startBatch` nữa. Nút xác nhận đổi tên `Thêm vào hàng đợi` → `Nạp prompt`; dòng đếm đổi "N prompt sẽ chạy" → "N prompt sẽ nạp"; hint trong popup ghi rõ "Nút Nạp prompt chỉ điền prompt vào form — quay ra kiểm tra thông số rồi nhấn Tạo ảnh mới đưa batch vào hàng đợi"; placeholder bỏ ví dụ Ba Vì đạp xe (theo vụ tự khóa 23:35) → "cô gái đi dạo trên phố cổ Hà Nội lúc bình minh".
- `submitSingle` (nút Tạo ảnh): nếu `batchLines` có dòng thì gọi `startBatch(batchLines, 'lines')` rồi xóa `batchLines` (lần nhấn sau lại tạo ảnh đơn); không có thì tạo ảnh đơn như trước. `startBatch` không đổi nên batch lấy đúng cấu hình form hiện tại như tạo ảnh đơn: Style (+hậu tố style), Chủ đề (tên file), Tỉ lệ, Kích thước, Ảnh tham chiếu; seed gốc từ ô Seed, mỗi dòng +1 (trống thì random từng dòng).
- Form hiện chip "Đã nạp N prompt batch — kiểm tra thông số rồi nhấn Tạo ảnh để đưa vào hàng đợi" + nút Hủy (bỏ batch đã nạp) phía trên nút Tạo ảnh; nhãn nút đổi thành `Tạo N ảnh (batch)` khi đã nạp batch.
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — mở Tạo batch prompt, paste 10 prompt, nhấn Nạp prompt, kiểm tra Style/Chủ đề/Tỉ lệ/Kích thước rồi nhấn Tạo ảnh (nút hiện `Tạo 10 ảnh (batch)`).

## v0.1.20 (30/11/2026 tối) — Bỏ mục "Tạo hàng loạt (Batch)" thừa

### Hung sửa (23:38)
- Ở trên đã có Tạo batch prompt rồi, ở dưới còn có Tạo hàng loạt (Batch) là thừa.

### Sửa (chỉ `src/pages/Workshop.tsx`)
- Xóa hẳn mục "⚡ Tạo hàng loạt (Batch)" ở dưới nút Tạo ảnh (cả khung thu gọn/mở rộng, dropdown Chế độ "Theo chủ đề", ô Chủ đề chung, ô Số lượng 1–40, nút Tạo hàng loạt, ghi chú chạy qua đêm). Giờ chỉ còn 1 đường batch duy nhất: nút **Tạo batch prompt** ở trên (mỗi dòng 1 prompt, Nạp prompt rồi nhấn Tạo ảnh như v0.1.19). Muốn chạy N ảnh cùng 1 chủ đề thì paste chủ đề đó thành N dòng trong Tạo batch prompt.
- Dọn code chết theo: xóa state `batchOpen`/`batchTheme`/`batchQty`, hàm `submitBatchTheme`, và dòng `setBatchQty(...)` trong effect nạp settings. Hàm `startBatch` giữ nguyên (đường lines batch vẫn dùng); `defaultQuantity` trong settings giữ lại (trường settings cũ, không xóa).
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS; grep không còn tham chiếu `batchQty`/`batchTheme`/`batchOpen`/`submitBatchTheme`.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — form chỉ còn nút Tạo batch prompt, không còn mục Tạo hàng loạt ở dưới nữa.

## v0.1.21 (30/11/2026 tối) — Đổi tên nút batch thành "Tạo hàng loạt (Batch)"

### Hung sửa (23:41)
- Rename cái "Tạo batch prompt (chạy nhiều prompt)" thành "Tạo hàng loạt (Batch)" mới đúng chính tả.

### Sửa (chỉ `src/pages/Workshop.tsx`)
- Nút mở popup batch trong form: `+ Tạo batch prompt (chạy nhiều prompt)` → `+ Tạo hàng loạt (Batch)`. Tiêu đề popup đổi theo: `Tạo batch prompt` → `Tạo hàng loạt (Batch)`. Các chữ khác giữ nguyên (nút `Nạp prompt`, chip "Đã nạp N prompt batch", toast) vì đó là tên hành động/trạng thái, không phải tên tính năng.
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — nút batch trong form giờ là `+ Tạo hàng loạt (Batch)`.

## v0.1.22 (01/12/2026) — Rút gọn chữ đếm ảnh tham chiếu

### Hung sửa (00:04)
- Dòng "Đã chọn 2/10 — đã có ít nhất 1 ảnh thì bấm + để thêm ảnh tham chiếu khác (tối đa 10). Ảnh xếp vào slot theo thứ tự từ Picture 1 trở lên, xóa ảnh thì các ảnh sau dồn lên. Upload N ảnh thì N slot chạy, 10−N slot còn lại bypass" quá chi tiết — người dùng không cần biết quy luật ảnh đẩy lên đẩy xuống thế nào, cũng không cần biết workflow. Chỉ cần ngắn gọn là "Đã chọn 2/10".

### Sửa (chỉ `src/pages/Workshop.tsx`)
- Đoạn chữ trong khung Ảnh tham chiếu rút gọn thành đúng 1 dòng: `Đã chọn {refImages.length}/10`. Hành vi không đổi (vẫn tối đa 10 ảnh, nút + thêm ảnh, xóa thì dồn lên, slot bypass) — chỉ bỏ chữ giải thích. Comment code phía trên giữ nguyên (ghi chú cho dev, không hiện ra UI).
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — mở khung Ảnh tham chiếu, dòng đếm chỉ còn "Đã chọn N/10".

## v0.1.23 (01/12/2026) — Rút gọn chữ mô tả trong form

### Hung sửa (00:15)
- Chữ mô tả dài trong form không cần thiết — rút gọn hết:
  - "Style là preset prompt gắn vào cuối prompt + tag lọc gallery. Ảnh sẽ lưu vào thư mục h3_image/realistic/ (tên file realistic_thoi-trang_00001_.png…)." → "Chọn phong cách".
  - "Thể loại của bức ảnh — agent đọc mô tả chủ đề để viết prompt đúng loại. Khác với “Chủ đề chung” của batch bên dưới (text tự do). Chủ đề không đổi thư mục lưu hay hậu tố prompt." → "Chọn chủ đề".
  - "2944×3936 px — Full 11 MP — chi tiết cao, chạy lâu hơn, hợp ảnh cần crop lại hoặc in ấn." → "2944x3936px".
  - "Prompt tự viết / Prompt bổ sung (tiếng Anh, dùng khi tắt AI)" → "Prompt (Sử dụng tiếng Anh khi tắt AI)".
  - Xóa hẳn "Chỉ dùng ảnh của đúng nhân vật làm Picture 1."

### Sửa
- `src/pages/Workshop.tsx`: mô tả dưới dropdown Style → "Chọn phong cách"; mô tả dưới dropdown Chủ đề → "Chọn chủ đề"; nhãn ô prompt → "Prompt (Sử dụng tiếng Anh khi tắt AI)"; xóa đoạn "Chỉ dùng ảnh của đúng nhân vật làm Picture 1.".
- `src/lib/sizes.ts`: `sizeDescription` giờ chỉ trả kích thước pixel dạng `2944x3936px` (x thường, không khoảng trắng, px dính liền), bỏ hết phần "Full N MP — ..." (cả Workshop lẫn Cài đặt đều dùng chung hàm này nên cùng gọn).
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — form gọn hơn: Style "Chọn phong cách", Chủ đề "Chọn chủ đề", kích thước chỉ còn "2944x3936px", nhãn prompt mới, không còn dòng Picture 1.

## v0.1.24 (01/12/2026) — Kính lúp zoom bằng cử chỉ 1x–5x

### Hung sửa (00:20)
- Ở phần xem chi tiết ảnh: "Soi ảnh" đổi thành "Kính lúp", tỷ lệ zoom từ 1x đến 5x nhưng không phải chọn bằng select mà là dùng 2 ngón tay zoom ra trên trackpad, cảm ứng hoặc scroll chuột nếu dùng chuột khi ở chế độ Kính lúp.

### Sửa (chỉ `src/pages/Workshop.tsx`)
- Nút "Soi ảnh" → "Kính lúp". Bỏ nút bấm đổi zoom 1.5x/2.5x; thay bằng ô hiển thị mức zoom hiện tại (`2.0x`, title gợi ý "Lăn chuột / chụm 2 ngón để đổi mức phóng đại (1x–5x)").
- State `zoom` đổi từ `1.5 | 2.5` (mặc định 1.5) thành `number` (mặc định 2), kẹp trong 1–5.
- Lăn chuột / chụm 2 ngón trackpad: listener wheel native non-passive gắn vào ảnh viewer (chỉ khi bật Kính lúp), `preventDefault` chặn cuộn khung viewer; zoom nhân theo `exp(-deltaY × 0.0015)` — 1 nấc lăn chuột ≈ ±15%, pinch trackpad (trình duyệt đưa thành wheel kèm ctrlKey) zoom mượt liên tục.
- Cảm ứng: `onTouchStart`/`onTouchMove` trên ảnh — chụm 2 ngón thì zoom theo tỉ lệ khoảng cách 2 điểm chạm (ghi khoảng cách + mức zoom lúc bắt đầu vào `pinchRef`); 1 ngón thì kéo di chuyển kính lúp tới điểm chạm; `onTouchEnd` xóa trạng thái chụm.
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS. (Cử chỉ pinch/trackpad/cảm ứng chỉ kiểm chứng được trên máy Hung vì máy dev Linux không có trackpad/cảm ứng.)
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — mở ảnh chi tiết, bật Kính lúp rồi lăn chuột / chụm 2 ngón trên trackpad / chụm 2 ngón cảm ứng để zoom 1x–5x, ô hiển thị đổi theo.

## v0.1.25 (01/12/2026) — Nút Home thay logo header, icon LA cho title bar + taskbar

### Hung sửa (00:26, kèm ảnh chụp header)
- 2 icon: xóa icon bên dưới (logo vuông trong header app) thay bằng icon nút home. Thay icon bên trên (title bar) và icon app dưới taskbar bằng icon đã nhận dạng (icon LA chuẩn).

### Sửa
- `src/App.tsx`: bỏ `<img src="./assets/icon.png">` trong header; thay bằng nút icon Home (lucide `Home`, 18px, h-7 w-7, hover nền slate-800, title "Trang chủ — Xưởng tạo ảnh") — bấm về trang Xưởng tạo ảnh (`setPage('workshop')`). Tên "Xưởng Ảnh H3" giữ nguyên.
- `electron/main/main.ts`: BrowserWindow trước đây KHÔNG đặt `icon` nên khi chạy dev title bar + taskbar hiện icon mặc định của Electron. Thêm `windowIconPath()` (theo cùng pattern `defaultWorkflowPath`: thử `app.getAppPath()/assets/...` trước, fallback `process.resourcesPath/assets/...`) và đặt `icon: windowIconPath()` — Windows dùng `icon.ico` (đủ size 16/32/48/256), hệ khác dùng `icon.png`. Bản đóng gói đã có `win.icon: "assets/icon.ico"` trong package.json nên taskbar bản cài cũng là icon LA.
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS; grep xác nhận không còn tham chiếu `assets/icon` nào trong renderer; file `assets/icon.ico` + `assets/icon.png` có sẵn ở gốc project (generate-assets.mjs tái tạo khi prebuild/predev).
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — header chỉ còn nút Home (không còn logo vuông), title bar + taskbar hiện icon LA.

## v0.1.26 (01/12/2026) — "Sử dụng AI soạn prompt ✨" dưới ô Prompt

### Hung sửa (00:37, kèm ảnh icon ✨)
- Bỏ checkbox "Nhờ AI viết prompt từ ý tưởng". Bỏ ô nhập prompt cho AI ("Ý tưởng cho AI"). Thêm dưới góc phải ô nhập "Prompt (Sử dụng tiếng Anh khi tắt AI)" text "Sử dụng AI soạn prompt ✨". Khi nhấn vào icon sẽ sử dụng api agent và điền trực tiếp vào ô nhập prompt cho người dùng nhìn thấy trước khi tạo ảnh.

### Sửa (chỉ `src/pages/Workshop.tsx`)
- Xóa: state `useAI` + `idea`, checkbox "Nhờ AI viết prompt từ ý tưởng", dòng chú "v0.1 chưa có API key", ô "Ý tưởng cho AI", nút "Gợi ý prompt bằng AI" (Sparkles) và khung preview "Hướng dẫn sẽ gửi cho agent" (agentStyleBrief). Xóa import `Sparkles` + `agentStyleBrief` (hàm `agentStyleBrief` + `AGENT_PROMPT_EXAMPLE` vẫn giữ trong `src/lib/styles.ts` để dùng khi nối Gemini thật).
- `buildBasePrompt` rút gọn: chỉ lấy ô Prompt (không còn fallback sang ý tưởng).
- Mới: dưới góc phải ô Prompt có nút chữ "Sử dụng AI soạn prompt ✨" (căn phải, màu amber, disabled khi agent Off — title gợi ý chọn agent Gemini ở header). Bấm vào: lấy ý tưởng thô trong ô Prompt, agent soạn thành prompt đầy đủ rồi điền trực tiếp vào ô để người dùng xem lại trước khi nhấn Tạo ảnh (không tự submit). Hậu tố style KHÔNG ghi vào ô (applyStyle vẫn gắn lúc submit) để đổi Style sau đó không bị kẹt hậu tố cũ trong ô. Bấm lại không nhân đôi hậu tố (kiểm tra đã có thì giữ nguyên).
- Lưu ý trung thực về "api agent": app v0.1 chưa có API key Gemini nên agent hiện tại là mẫu cố định — mở rộng ý tưởng bằng hậu tố chi tiết (`highly detailed, natural lighting, sharp focus`). Muốn agent viết prompt thật bằng Gemini thì cần nhập API key trong Cài đặt (phạm vi v0.3) — chưa làm trong bản này.
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS; grep xác nhận không còn tham chiếu `useAI`/`idea`/`Sparkles`/`agentStyleBrief` trong Workshop.tsx và không còn ở Settings/types/main.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — form không còn checkbox AI và ô ý tưởng; gõ ý tưởng thô vào ô Prompt, chọn agent Gemini ở header rồi bấm "Sử dụng AI soạn prompt ✨" dưới góc phải ô Prompt, prompt đầy đủ hiện ra trong ô để anh xem lại trước khi nhấn Tạo ảnh.

## v0.1.27 (01/12/2026) — Batch đánh số prompt + nút AI soạn batch 10 prompt

### Hung sửa (01:03)
- Vì nhiều prompt có dạng phải xuống dòng nên đổi phần "Mỗi dòng là 1 prompt riêng, mỗi dòng chạy thành 1 tác vụ riêng trong hàng đợi. Dòng trống sẽ được bỏ qua. Nút Nạp prompt chỉ điền prompt vào form — quay ra kiểm tra thông số rồi nhấn Tạo ảnh mới đưa batch vào hàng đợi." thành "Đánh số thứ tự 1. 2. 3... trước mỗi prompt khác nhau để phân biệt".
- Thêm nút "Sử dụng AI soạn prompt ✨" giống như phần tạo ảnh đơn dưới form nhập prompt (số prompt sẽ nạp căn lề trái, "Sử dụng AI soạn prompt ✨" căn lề phải). Agent sẽ căn cứ style, chủ đề và cách ngắt mỗi prompt để tạo 1 batch 10 prompt.

### Sửa (chỉ `src/pages/Workshop.tsx`)
- Parser mới `parseNumberedPrompts(text)`: dòng bắt đầu bằng "N." (số + dấu chấm + khoảng trắng/nội dung) thì mở prompt mới; các dòng sau không có số là phần tiếp của prompt đó (nối bằng khoảng trắng). Dòng trống bỏ qua. Nếu không có dòng nào đánh số thì fallback về dạng cũ (mỗi dòng không trống là 1 prompt) để nội dung dán cũ vẫn chạy. Guard số thập phân: "1.5 foo" không bị nhận là đánh số (sau dấu chấm phải là khoảng trắng hoặc hết dòng).
- `batchPromptLines` (đếm live) và `submitBatchPrompts` (Nạp prompt) đều dùng chung `parseNumberedPrompts` — đếm và nạp khớp nhau. Toast khi rỗng đổi thành "Chưa có prompt nào — đánh số 1. 2. 3... trước mỗi prompt".
- Help text trong popup rút gọn thành đúng 1 câu: "Đánh số thứ tự 1. 2. 3... trước mỗi prompt khác nhau để phân biệt". Placeholder đổi sang dạng đánh số có prompt xuống 2 dòng (vd "1. cô gái đi dạo... bình minh,\n   áo dài trắng, nắng sớm...").
- Hàng dưới ô nhập: bên trái là đếm "N prompt sẽ nạp • khoảng ... phút", bên phải là nút "Sử dụng AI soạn prompt ✨" (màu amber, disabled khi agent Off). Bấm vào (`onBatchStarClick`): agent căn cứ Style + Chủ đề + cách ngắt (đánh số) để tạo batch 10 prompt rồi điền vào ô nhập để xem lại trước khi nhấn Nạp prompt. Hậu tố style KHÔNG ghi vào ô (applyStyle gắn lúc submit).
- Lưu ý trung thực về agent: v0.1 chưa có API key nên agent là mẫu cố định — chủ thể mặc định theo chủ đề (`BATCH_TOPIC_SUBJECT`, 13 chủ đề, tiếng Anh) + 10 biến thể bối cảnh/thời gian (`BATCH_VARIATIONS`) + hậu tố chi tiết; khi nào nối Gemini thật thì thay bằng prompt AI viết. Nút star ghi đè nội dung ô nhập bằng batch 10 prompt mới.
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS; test parser bằng node: prompt đánh số xuống 2 dòng nối đúng thành 1 prompt, fallback dòng cũ vẫn chạy, "1.5 foo" không bị nhận là đánh số, text rỗng → [].
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — mở popup batch, gõ prompt đánh số 1. 2. 3... (prompt nào dài thì xuống dòng thoải mái), đếm khớp số prompt; bấm "Sử dụng AI soạn prompt ✨" để agent soạn sẵn batch 10 prompt theo Style + Chủ đề, xem lại rồi nhấn Nạp prompt.

## v0.1.28 (01/12/2026) — Cài đặt 2 cột: menu trái (API / General / Output setting / Nhật ký / About)

### Hung sửa (01:23)
- Phần setting chia làm 2 cột, cột bên trái là các Menu: 1. API bao gồm (Status: số lượng token đã sử dụng/còn lại — API Key (nhập tên url, API cho các loại agent — Upgrade); 2. General bao gồm: System (ComfyUI URL, File workflow (.json), Thư mục output của ComfyUI, Kiểm tra workflow, Giải phóng VRAM sau mỗi ảnh), Language (Tiếng Anh, Việt), Appearance (thay đổi màu UI); 3. Output setting bao gồm: Tỉ lệ mặc định, Số lượng mặc định (batch), Kích thước mặc định, Style — preset prompt + thư mục lưu ảnh, Chủ đề — thể loại ảnh cho agent; 4. Nhật ký (log); 5. About.

### Sửa
- `src/pages/Settings.tsx` viết lại layout: root `flex h-full` — menu trái `w-48` (5 mục, mục đang mở tô nền) + nội dung phải (cuộn riêng, nút "Lưu cài đặt" luôn hiện ở chân trang). Các mục cũ được dồn đúng chỗ: System (ComfyUI URL, workflow, outputDir, Kiểm tra workflow, Giải phóng VRAM) + Language + Appearance vào General; Tỉ lệ/Số lượng/Kích thước mặc định + Style + Chủ đề vào Output setting; log viewer vào Nhật ký; Agent cũ dồn vào API.
- **API (mới):** Status hiển thị Token đã dùng / Token còn lại + ô Giới hạn token (0 = không giới hạn, còn lại = giới hạn − đã dùng); API Key gồm URL API (Gemini, mặc định `https://generativelanguage.googleapis.com/v1beta`) + API Key (ô password, có nút hiện/ẩn); nút "Lấy API key" (mở AI Studio) và "Upgrade" (mở trang billing Gemini) bằng trình duyệt ngoài. Thêm IPC `app:openExternal` (`electron/main/main.ts` — chỉ mở link https://) + preload `openExternal` để mở link ngoài.
- **Trường settings mới** (`src/types/ipc.ts` + `electron/main/settings.ts` DEFAULTS): `geminiApiKey` (''), `geminiApiUrl`, `apiTokensUsed` (0), `apiTokensLimit` (0), `language` ('vi'), `appearance` ('dark'). Các trường cũ nạp từ settings.json vẫn tương thích (merge với DEFAULTS).
- **About (mới):** tên app + phiên bản (đọc từ `getAppInfo`), mô tả ngắn, workflow mặc định, ComfyUI URL, nút GitHub — PictureAIFactory.
- **Lưu ý trung thực:** Status token hiện "Chưa có số liệu" vì app chưa gọi API thật — số liệu chỉ có sau khi agent dùng key (v0.3). Language và Appearance lưu được lựa chọn nhưng giao diện tiếng Anh / giao diện sáng chưa áp dụng ngay — hiện app vẫn hiển thị tiếng Việt, giao diện tối; đó là việc riêng cần làm sau, không gắn chung vào lần này.
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — mở Cài đặt, bấm lần lượt 5 mục menu trái: API (nhập key Gemini nếu có, xem Status), General (System/Language/Appearance), Output setting, Nhật ký, About.

## v0.1.29 (01/12/2026) — Dạng prompt chuẩn cho agent: "tạo một bức ảnh <chủ đề>, với <phong cách>, <nội dung mẫu>"

### Hung chốt (01:28)
- Prompt mẫu cố định hay khi có agent thật cũng phải có dạng: tạo một bức ảnh <chủ đề>, với <phong cách>, <nội dung mẫu>...

### Sửa
- Dạng chuẩn render ra tiếng Anh cho H3: `a <chủ đề> image in <phong cách> style, <nội dung>` (vd "a portrait image in Realistic style, cô gái mặc áo dài trắng, highly detailed, natural lighting, sharp focus"). Áp cho cả agent mẫu cố định lẫn agent thật (Gemini, v0.3).
- `src/pages/Workshop.tsx`: thêm `TOPIC_EN` (13 chủ đề Việt → tên tiếng Anh: Chân dung→portrait, Thể thao→sports, Thời trang→fashion, Nghệ thuật→art, Sự kiện→event, Phong cảnh→landscape, Kiến trúc→architecture, Nội Thất→interior, Macro→macro, Sản phẩm→product, Poster→poster, Ẩm thực→food, Phóng sự→documentary) + hàm `buildAgentPrompt(topic, style, content)` ghép theo dạng chuẩn + hàm `stripAgentForm(text)` bóc tiền tố dạng chuẩn và hậu tố chi tiết cũ (để bấm star lại không lồng dạng 2 lần; đổi Style/Chủ đề rồi bấm lại thì soạn lại theo Style/Chủ đề mới).
- Nút star tạo ảnh đơn (`onStarClick`): ý tưởng thô trong ô Prompt được soạn thành dạng chuẩn + hậu tố chi tiết rồi điền vào ô. Nút star batch (`onBatchStarClick`): mỗi prompt trong batch 10 cũng theo dạng chuẩn (chủ thể theo chủ đề + biến thể bối cảnh/thời gian làm nội dung mẫu).
- `src/lib/styles.ts`: `agentStyleBrief` (hướng dẫn gửi cho agent thật) thêm dòng bắt buộc dạng prompt chuẩn — để khi nối Gemini (v0.3), agent thật cũng viết đúng dạng này.
- Lưu ý: tên style ghi vào ô (theo dạng chuẩn), khác hậu tố style — hậu tố vẫn KHÔNG ghi vào ô, applyStyle gắn lúc submit như cũ. Nếu đổi Style/Chủ đề sau khi đã bấm star mà không bấm lại, tên style/chủ đề trong ô sẽ cũ — bấm star lại để soạn lại.
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS; test bằng node: prompt đơn ra đúng dạng, bấm lại không lồng 2 lần, đổi style rồi bấm lại soạn đúng style mới, nội dung trống → chỉ còn dạng "a food image in Realistic style".
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — gõ ý tưởng vào ô Prompt, bấm "Sử dụng AI soạn prompt ✨", prompt trong ô giờ có dạng "a <chủ đề> image in <phong cách> style, <nội dung>"; thử batch: bấm ✨ trong popup batch, 10 prompt đều theo dạng chuẩn.

## v0.1.30 (01/12/2026) — Quản lý Agent: form nhập Agent name + URL API + API Key, menu agent liệt kê agent đã nhập key, nút Kiểm tra API

### Hung sửa (01:45)
- Chưa nhập được API Gemini key à? Tốt nhất phần setting cho API key bao gồm các form nhập Agent name, URL API, API Key. Menu Agent sẽ list danh sách Agent name đã được nhập key. Nên có button kiểm tra API để nhận biết API đã điền đúng chưa.

### Sửa
- **Dữ liệu (`src/types/ipc.ts`):** thêm `AgentConfig` {id, name, apiUrl, apiKey} + `AgentTestResult` {ok, models?, error?}; `AgentId` đổi từ `'off' | 'gemini'` thành `string` (id agent, `'off'` = tắt); `AppSettings` bỏ 2 trường đơn `geminiApiKey`/`geminiApiUrl`, thay bằng `agents: AgentConfig[]`.
- **Migration (`electron/main/settings.ts`):** file settings cũ (v0.1.28) có `geminiApiKey` thì chuyển thành 1 agent tên Gemini (id `gemini`, URL cũ hoặc mặc định); không có key thì không tạo agent. Trường cũ được dọn khỏi file settings. Agent đang chọn mà không còn trong danh sách (hoặc chưa nhập key) thì về `'off'`. `DEFAULTS.agents = []`.
- **Cài đặt → API (`src/pages/Settings.tsx`):** mục API Key viết lại thành form quản lý agent — danh sách agent đã nhập (mỗi agent hiện tên, URL, key che ••••, nút "Kiểm tra API" / "Sửa" / "Xóa", kết quả kiểm tra hiện ngay dưới agent đó) + form nhập Agent name + URL API + API Key (ô password có nút hiện/ẩn, URL mặc định là Gemini) + nút "+ Thêm agent" / "Lưu agent" / "Hủy". Thêm/sửa/xóa lưu ngay vào settings (không chờ nút "Lưu cài đặt"). Tên agent trùng thì báo lỗi; thêm agent bắt buộc phải có tên + key.
- **Nút Kiểm tra API:** IPC mới `agent:testApi` (`electron/main/main.ts` + preload `testApi`) — gọi thử `GET {URL}/models?key=...` (Gemini): key/URL đúng thì báo "API đúng — tìm thấy N model", sai thì báo lỗi của Google (HTTP status / thông báo). Chưa nhập URL/key thì báo rõ thiếu gì.
- **Menu agent trên header (`src/App.tsx`):** bỏ map cứng Off/Gemini — giờ liệt kê Off + các agent đã nhập key (lọc `apiKey` không trống), tên agent hiện trên nút header. Nạp lại danh sách khi quay về Xưởng tạo ảnh để menu khớp với danh sách vừa sửa trong Cài đặt. Toast trong Workshop đổi thành "Chọn agent ở header..." (không còn gắn cứng tên Gemini).
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS; test migration bằng node: key cũ → agent Gemini, key trống → không tạo agent, danh sách mới giữ nguyên (mục hỏng bị lọc), URL test ghép đúng `.../v1beta/models?key=...`.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — mở Cài đặt → API, nhập Agent name "Gemini" + URL + API key rồi bấm "+ Thêm agent", bấm "Kiểm tra API" để xem key đã đúng chưa (đúng thì báo số model, sai thì báo lỗi); quay ra header, menu agent giờ có tên Gemini — chọn nó rồi bấm ✨ soạn prompt.

## v0.1.31 (01/12/2026) — About: dòng ghi công "LAFDev @ Lakasa 2026"

### Hung sửa (01:51)
- About: LAFDev @ Lakasa 2026.

### Sửa
- `src/pages/Settings.tsx`: mục About thêm dòng ghi công "LAFDev @ Lakasa 2026" ở cuối thẻ About (chữ nhỏ, màu muted).
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — mở Cài đặt → About, cuối thẻ About có dòng "LAFDev @ Lakasa 2026" (căn phải).

## v0.1.32 (01/12/2026) — About: dòng "LAFDev @ Lakasa 2026" căn phải

### Hung sửa (01:54)
- LAFDev @ Lakasa 2026. Căn phải đẹp hơn.

### Sửa
- `src/pages/Settings.tsx`: dòng ghi công "LAFDev @ Lakasa 2026" trong mục About thêm `text-right` (căn phải).
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — mở Cài đặt → About, dòng "LAFDev @ Lakasa 2026" giờ căn phải.

## v0.1.33 (01/12/2026) — Nối Gemini thật để soạn prompt (tính năng v0.3 giao sớm)

### Hung sửa (01:59)
- "em nối thật để anh test chứ. key có lưu trên git đâu mà lo" — nối API Gemini thật cho nút ✨ để anh test; key chỉ nằm trong file settings local của máy, không đẩy lên git nên không lo lộ.

### Sửa
- **Model mặc định (đính chính sau khi test thật):** `AgentConfig` thêm trường `model` (mặc định **gemini-3.8-flash**, đổi được trong form agent). Ban đầu định đặt gemini-2.5-flash, nhưng test thật bằng connector Gemini cho thấy **gemini-2.5-flash trả 404** (không có cho key này — connector chat đã ghi chú sẵn), **gemini-3.8-flash trả 503** (quá tải lúc cao điểm), **gemini-3.5-flash-lite chạy được**. Nên mặc định là gemini-3.8-flash + **tự động thử lại 1 lần bằng gemini-3.5-flash-lite** khi model chính trả 404/503 (mẫu fallback của connector Gemini chat). Agent cũ chưa có model thì migration tự gán gemini-3.8-flash.
- **IPC `agent:composePrompt` mới (main.ts):** `POST {apiUrl}/models/{model}:generateContent?key=...` với body `contents + generationConfig {temperature: 0.9, maxOutputTokens: 2048}`, timeout 60s. Hướng dẫn gửi cho Gemini = `agentStyleBrief(style, idea, styles, topic, topics)` (có dạng chuẩn + ví dụ) + lệnh viết prompt tiếng Anh theo đúng dạng "a <topicEn> image in <style> style, <content>" (topicEn lấy từ `TOPIC_EN` đã chuyển sang `src/lib/topics.ts` để main dùng chung), dặn Gemini viết luôn hậu tố "highly detailed, natural lighting, sharp focus" vào cuối mỗi prompt — app không gắn thêm để khỏi trùng. `count=1` → 1 prompt; `count=10` → danh sách đánh số 1.–10. Lỗi Google (key sai, model không có, hết quota) trả về nguyên văn để UI hiện.
- **Preload + types:** `composePrompt(req: AgentComposeRequest): Promise<AgentComposeResult>` (mới trong `src/types/ipc.ts`: `AgentComposeRequest {agentId, topic, style, idea?, count}`, `AgentComposeResult {ok, text?, error?}`).
- **Workshop.tsx — nút ✨ đơn + ✨ batch gọi API thật:** `onStarClick`/`onBatchStarClick` thành async; bấm → khóa nút + hiện "Đang soạn…" → gọi `composePrompt` → điền kết quả vào ô (prompt đơn) / ô batch (10 prompt đánh số) → toast "Đã soạn prompt/batch 10 prompt — xem lại rồi nhấn Tạo ảnh/Nạp prompt". Lỗi → toast "Soạn prompt/batch thất bại: <lỗi Google>". Ý tưởng gửi đi vẫn bóc qua `stripAgentForm` (bấm lại không lồng dạng 2 lần). Code mẫu cố định đã xóa: `buildAgentPrompt`, `BATCH_TOPIC_SUBJECT`, `BATCH_VARIATIONS`, `TOPIC_EN` local (đã chuyển sang `src/lib/topics.ts`); giữ `stripAgentForm` + `IDEA_TEMPLATE_SUFFIX`.
- **Cài đặt → API — form agent thêm ô Model** (sau URL API, trước API Key; placeholder gemini-3.8-flash; lưu cùng agent). Ghi chú cuối mục API cập nhật: nút ✨ giờ gọi Gemini thật bằng key + model của agent đang chọn.
- **Sửa cụm da gây lỗi (phát hiện khi test brief):** hậu tố style Realistic còn cụm "natural skin texture with visible pores" — cụm này H3 vẽ thành da vảy rắn (Hung sửa 30/11/2026) và agent sẽ lan nó vào mọi prompt chân dung. Đổi seed trong `src/lib/styles.ts` thành "smooth clear skin with soft even complexion" (mô tả đổi "da thật có lỗ chân lông và khuyết điểm nhỏ" → "da mịn, đều màu, tự nhiên như thật") + migration trong `loadSettings` sửa luôn file settings cũ của Hung (chỉ đúng cụm này, giữ nguyên mọi style khác anh đã sửa).
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS. **Test model thật** bằng connector Gemini: gemini-2.5-flash 404, gemini-3.8-flash 503, gemini-3.5-flash-lite OK. **Test end-to-end** đúng prompt app sẽ gửi (Chân dung / Realistic / "cô gái mặc áo dài trắng") qua gemini-3.5-flash-lite → trả đúng dạng chuẩn: "a portrait image in Realistic style, a young Vietnamese woman wearing a traditional white ao dai, standing gracefully in a tranquil courtyard with soft natural daylight illuminating her features, smooth clear skin with soft even complexion, true-to-life colors, highly detailed, natural lighting, sharp focus" — đúng dạng, đúng cụm da mịn, đúng hậu tố, không giải thích thừa.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — chọn agent Gemini ở menu trên header, nhập ý tưởng vào ô Prompt rồi bấm ✨ (nút hiện "Đang soạn…" vài giây rồi điền prompt Gemini viết vào ô — xem lại rồi nhấn Tạo ảnh). Bấm ✨ trong popup batch thì Gemini viết 10 prompt đánh số. Lưu ý: key Gemini của anh dùng để gọi thật nên mỗi lần bấm ✨ tốn 1 lượt gọi API (free tier có giới hạn).

## v0.1.34 (01/12/2026) — Batch AI: bắt buộc nhập ý tưởng, dịch VI→EN rồi viết 10 biến thể

### Hung sửa (02:14)
- Dùng AI trong tạo prompt batch cũng phải yêu cầu người dùng nhập dữ liệu cơ bản vào form prompt giống tạo ảnh đơn. Nếu người dùng nhập tiếng Việt thì agent phải đổi sang tiếng Anh, sau đó thêm căn cứ style, chủ đề để tạo prompt tương ứng.

### Sửa
- **Workshop.tsx — popup batch thêm ô "Ý tưởng (cho AI soạn batch)"** (trên ô nhập prompt, placeholder "Nhập ý tưởng — vd: cô gái mặc áo dài trắng (tiếng Việt cũng được)"): nút ✨ batch giờ bắt buộc nhập ý tưởng trước — trống thì toast "Nhập ý tưởng vào ô Ý tưởng trước đã" (giống nút ✨ đơn bắt buộc ô Prompt); có ý tưởng thì gửi `idea` sang `composePrompt` (count: 10). Nhập prompt batch tay (không dùng AI) thì không cần ý tưởng — ô này chỉ bắt buộc khi bấm ✨.
- **main.ts — lệnh Gemini cho batch:** có ý tưởng thì "Write exactly 10 different image generation prompts in English based on the idea above. Translate the idea to English if it is in Vietnamese... keep the same subject from the idea in every prompt, vary the setting, time of day, and composition... dạng chuẩn + hậu tố chi tiết, chỉ trả danh sách đánh số". Không có ý tưởng (đường dự phòng) thì giữ lệnh cũ theo chủ đề. Lệnh prompt đơn cũng ghi rõ "Translate the idea to English if it is in Vietnamese" (trước đây chỉ ngầm hiểu).
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS. **Test end-to-end** đúng prompt app sẽ gửi (Chân dung / Realistic / ý tưởng tiếng Việt "cô gái mặc áo dài trắng") qua gemini-3.5-flash-lite → trả đúng 10 prompt đánh số 1.–10., cùng chủ thể (cô gái áo dài trắng, đã dịch sang tiếng Anh), khác bối cảnh/thời gian (sân trường sáng, phố cổ Hội An chiều, quán cà phê Hà Nội, đường đại học giờ vàng, vườn hoa loa kèn, hiên nhà gỗ, ruộng lúa, thuyền trên sông, sân đình, cổng đền lúc hoàng hôn), đúng dạng chuẩn, đúng cụm da mịn, đúng hậu tố, không giải thích thừa.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — mở "Tạo hàng loạt (Batch)", nhập ý tưởng vào ô "Ý tưởng (cho AI soạn batch)" (tiếng Việt cũng được), chọn Style/Chủ đề ở form chính rồi bấm ✨ trong popup — Gemini viết 10 prompt từ ý tưởng đó, xem lại rồi nhấn "Nạp prompt".

## v0.1.35 (01/12/2026) — Sửa timeout khi soạn prompt bằng mẫu tiếng Việt

### Hung sửa (02:19)
- Nhập mẫu bằng tiếng Việt bị timeout.

### Nguyên nhân
- Timeout mỗi lần gọi Gemini trong `agent:composePrompt` chỉ 60s — quá ngắn khi model quá tải với key của anh (3.8-flash đã 503 với key chat) và batch 10 prompt cần thời gian sinh dài. Lại thêm fallback cũ chỉ bắt 404/503, KHÔNG bắt timeout: model chính chậm thì cháy 60s rồi báo lỗi luôn, không thử model lite nhanh hơn.

### Sửa
- `electron/main/main.ts` — `callModel`: timeout mỗi lần gọi **60s → 120s** (`AbortSignal.timeout(120000)`). Lỗi timeout được nhận diện (`TimeoutError` hoặc message "timed out"/"aborted") và báo rõ "Gemini phản hồi quá chậm (timeout)". Fallback mở rộng: model chính lỗi **404, 503 HOẶC timeout** thì thử lại 1 lần bằng gemini-3.5-flash-lite (ghi log warn). Lỗi 404/503/timeout đều không thử lại khi model đang dùng đã là lite.
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS. (Timeout thật với key của anh không tái tạo được từ máy này — key khác, mạng khác; sửa theo cơ chế: nới timeout + fallback cả khi timeout.)
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — nhập lại mẫu tiếng Việt rồi bấm ✨ (đơn hoặc batch). Nếu vẫn timeout thì báo lại cho em kèm thời gian chờ bao lâu và lỗi hiện ra là gì — có thể model 3.8-flash quá tải với key anh, lúc đó đổi ô Model trong form agent sang gemini-3.5-flash-lite để gọi thẳng model nhanh.

## v0.1.36 (01/12/2026) — Sửa lỗi tỉ lệ 4:3 không ra ảnh

### Hung sửa (02:26)
- Lỗi với ảnh 4:3, ảnh 3:4 vẫn chạy.

### Log Hung gửi (02:25) — nguyên nhân rõ ràng
- Prompt từ AI đã soạn xong (log 02:23:47: 3.8-flash 503 → fallback sang 3.5-flash-lite OK). Lỗi ở bước submit: node 24 (ResolutionSelector) báo `value_not_in_list` — app gửi tỉ lệ `'4:3 (Landscape Standard)'` nhưng workflow chỉ có `'4:3 (Standard)'`. Vì node 34 (SaveImage) phụ thuộc node 24 nên bị loại theo → không ra ảnh. 3:4 vẫn chạy vì tên `'3:4 (Portrait Standard)'` trùng khớp ở cả hai bên.
- Gốc rễ có 2 chỗ, cùng một bệnh "lấy theo vị trí thay vì theo tên" trong `detectOverrides` (comfy.ts): (1) tìm input bằng `widgetInput(id, 0)` — chỉ đúng khi `aspect_ratio` là input đầu tiên, mà server thật có thể xếp `megapixels` trước (widgetMap đánh chỉ số theo vị trí input trong spec); (2) lấy options bằng `Object.values(required)[0]` và chỉ xử lý dạng `[danh-sách, config]`, bỏ qua dạng `["COMBO", {options}]` của server thật — nên options về `undefined`, dropdown rơi về `FALLBACK_ASPECTS` với tên 4:3 sai.

### Sửa
- `electron/main/comfy.ts` — `detectOverrides`: tìm input `aspect_ratio` theo TÊN trong widgetMap (không còn `widgetInput(id, 0)`), tìm spec `aspect_ratio` theo tên, xử lý cả 2 dạng combo (`[danh-sách, config]` và `["COMBO", {options}]`).
- `src/pages/Workshop.tsx` — `FALLBACK_ASPECTS` sửa thành đúng 8 tỉ lệ của workflow (thêm 2:3, 3:2, 21:9; `'4:3 (Landscape Standard)'` → `'4:3 (Standard)'`). Thêm effect: khi detect xong mà tỉ lệ đang chọn không có trong danh sách workflow thì tự về "(Theo workflow)".
- `electron/main/settings.ts` — migration khi load: settings cũ lưu `'4:3 (Landscape Standard)'` thì đổi thành `'4:3 (Standard)'`.
- `electron/main/main.ts` — submit chặn tỉ lệ không có trong workflow: báo rõ `Tỉ lệ "..." không có trong workflow — chọn lại tỉ lệ trong danh sách` thay vì để ComfyUI loại SaveImage rồi mới báo node_errors khó hiểu.
- Kiểm chứng: `npx tsc --noEmit` 0 lỗi; `npm run build` PASS; unit test converter PASS; test detect với object_info dạng server thật (aspect_ratio dạng `["COMBO", {options}]`, không phải key đầu tiên) → PASS: node 24, input `aspect_ratio`, đủ 8 tỉ lệ thật, có `'4:3 (Standard)'`, không còn tên sai.
- Cần Hung làm: pull về, Ctrl+C + chạy lại `npm run dev` như mọi lần — chọn tỉ lệ **4:3** rồi tạo ảnh lại. Dropdown giờ chỉ còn đúng 8 tỉ lệ của workflow, và tỉ lệ cũ sai tên trong settings cũng tự đổi đúng.
