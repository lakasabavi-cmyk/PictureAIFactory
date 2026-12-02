# Nghiên cứu tab Sửa ảnh (v2) — repo GitHub sửa ảnh đơn + hàng loạt

Ngày: 02/12/2026. Mục đích: lấy tính năng của các repo sửa ảnh được quan tâm/đánh giá cao, áp vào tab "Xưởng Edit / Chỉnh sửa" của Xưởng Ảnh H3 (bố cục 3 cột như tab Tạo ảnh), chạy trên stack ComfyUI 8GB sẵn có của Hung (H3 image + Qwen-Image-2.1/Edit + ESRGAN ncnn).

## Repo tham khảo (số sao GitHub, kiểm chứng 02/12/2026)

| Repo | Sao | Mạnh về |
|---|---|---|
| AUTOMATIC1111/stable-diffusion-webui | 165.417 | img2img, inpaint sketch/mask, Extras batch (upscale/restore hàng loạt) |
| lllyasviel/Fooocus | 54.014 | Input Image: Upscale/Vary, Inpaint/Outpaint, Image Prompt, Describe, Enhance (sửa mắt/tay/tóc/trang phục) |
| upscayl/upscayl | 53.523 | Upscale AI đơn + batch thư mục, chọn model, UX đơn giản |
| xinntao/Real-ESRGAN | 37.826 | Model upscale/restore nền tảng |
| TencentARC/GFPGAN | 37.736 | Khôi phục mặt |
| invoke-ai/InvokeAI | 29.203 | Unified Canvas: inpaint/outpaint/img2img một canvas, staging accept/re-roll, lịch sử không phá hủy, SAM chọn vật thể |
| black-forest-labs/flux | 26.089 | FLUX Kontext: sửa ảnh bằng câu lệnh |
| danielgatis/rembg | 25.860 | Xóa nền, batch thư mục |
| Sanster/IOPaint | 23.287 | Xóa vật thể (LaMa), thay vật thể, outpaint, plugin SAM + RemoveBG, batch CLI (mask chung/mask theo file) |
| Acly/krita-ai-diffusion | 10.979 | Inpaint/outpaint trong Krita, workflow sửa lặp |
| lllyasviel/IC-Light | 8.592 | Đổi ánh sáng (relight) |
| QwenLM/Qwen-Image | 8.512 | Qwen-Image-Edit: sửa bằng câu lệnh, inpaint/outpaint/relight (ComfyUI có workflow sẵn; outpaint bằng pad xám + dán lại pixel gốc, LoRA outpaint cho 2.1) |
| chaiNNer-org/chaiNNer | 6.210 | Xử lý ảnh hàng loạt theo chuỗi bước, iterator thư mục, lưu chuỗi dùng lại |

## Tính năng lấy về cho tab Sửa ảnh

### Sửa ảnh đơn
1. **Sửa bằng prompt** (Qwen-Image-Edit / H3): viết câu lệnh sửa ("đổi váy thành màu đỏ", "thêm kính râm"...) — mẫu FLUX Kontext + Qwen Edit.
2. **Xóa / thay vùng (inpaint)**: bút vẽ mask trên ảnh (bút, tẩy, cỡ bút, xóa mask, phóng to xem), xóa vật thể bằng LaMa (nhanh, không cần prompt) hoặc thay vùng bằng prompt (Fooocus "Modify Content", InvokeAI inpaint mask). Bấm chọn vật thể bằng SAM (IOPaint/InvokeAI) — để pha 2.
3. **Mở rộng khung (outpaint)**: nút hướng Trái/Phải/Trên/Dưới + số px mỗi phía (Fooocus); chạy Qwen pad xám + dán lại pixel gốc (không dùng SetLatentNoiseMask — đúng bài học seam của Hung với H3).
4. **Nâng nét (upscale)**: hệ số 2x/3x/4x + chọn model ESRGAN (Upscayl) — máy Hung đã có ESRGAN ncnn; thêm lựa chọn vẽ lại 16MP bằng H3.
5. **Sửa mặt**: khôi phục mặt GFPGAN/CodeFormer + sửa chi tiết mắt/tay/tóc (Fooocus Enhance).
6. **Xóa nền / Đổi nền**: rembg/BiRefNet tách nền; đổi nền bằng màu hoặc prompt. **Hung chốt 03:18 02/12: tab "Xưởng Tách nền (RMBG)" gộp luôn vào tab Sửa ảnh** — xóa nền là một công cụ trong lưới công cụ sửa (thông số riêng: model tách nền, đầu ra PNG trong suốt / nền màu / nền ảnh khác, làm mịn viền), không còn tab riêng.
7. **Đổi ánh sáng**: relight (IC-Light hoặc Qwen Edit bằng prompt).
8. **Biến thể (Vary)**: tạo bản khác nhẹ/mạnh từ ảnh gốc (Fooocus Vary Subtle/Strong).
9. **Đổi phong cách**: ảnh tham chiếu phong cách (Fooocus Image Prompt) — dùng slot Picture sẵn có.
10. **Mô tả ảnh**: agent Gemini đọc ảnh → viết prompt sửa gợi ý (Fooocus Describe + agent sẵn có của app).
11. **So sánh trước/sau**: 2 ảnh đè lên nhau trên cùng 1 frame, kéo chuột để đóng/mở ảnh phía trên (clip theo vị trí kéo) — so sánh trực quan tại cùng vị trí khung (Hung chốt 03:39 02/12). Bấm "So sánh" mở khung so sánh kéo-thả này (nâng cấp popup compare sẵn có của tab Tạo ảnh). Kèm nút Chấp nhận / Làm lại / Bỏ; "Sửa tiếp từ kết quả" để sửa chuỗi nhiều bước, giữ lịch sử.

### Sửa hàng loạt (batch)
**Hàng loạt KHÔNG dùng prompt (Hung chốt 03:55 02/12/2026)** — batch là áp cùng một phép sửa theo thông số cho nhiều ảnh; công cụ cần chỉ dẫn sáng tạo từng ảnh (Sửa prompt, Xóa vật thể, Thay vùng, Biến thể, Phong cách, Ánh sáng AI, Mô tả ảnh) chỉ ở chế độ Ảnh đơn. Công cụ batch: Khử nhiễu & Nâng nét (Denoise & Upscale), Xóa nền, Đổi nền (nền cố định), Mở rộng (hướng + px cố định), Hậu kỳ chân dung (AI Portrait Retouch), **Cân bằng sáng & màu (Auto Tone & White Balance)**, **Preset / LUT**, Ánh sáng cơ bản, Cắt & căn thẳng (Auto Straighten & Crop), Xóa watermark (mask dùng chung), Chèn logo, Nén & định dạng, Ghép ảnh. Mở rộng/Sửa mặt chạy H3 với chỉ dẫn cố định nội bộ của công cụ — người dùng không nhập prompt.
1. **Thư mục nguồn → 1 công thức cho tất cả**: chọn thư mục, tick từng ảnh, áp cùng một công cụ + thông số (Upscayl batch, chaiNNer iterator).
2. **Chạy từng công cụ một, không xếp chuỗi (Hung chốt 04:20 02/12)**: chọn công cụ nào thì đưa ngay công cụ đó vào hàng đợi để chạy (ffmpeg chạy ngay tại chỗ); chạy xong mới chọn được công cụ tiếp theo, kết quả tự thành nguồn cho lượt sau. Không có chuỗi nhiều bước xếp hàng sẵn.
3. **Thông số lưu sẵn**: lưu bộ thông số của một công cụ thành tên gọi, lần sau chọn là chạy.
4. **Đầu ra**: thư mục đích, tiền tố tên file, định dạng PNG/JPG/WebP, đổi kích thước, bỏ qua ảnh đã có, giữ thư mục con.
5. **Mask hàng loạt**: 1 mask dùng chung cho cả thư mục, hoặc mask theo tên file (IOPaint CLI batch).
6. **Tiến trình**: từng ảnh + tổng, lỗi 1 ảnh không dừng cả batch (gom ảnh lỗi chạy lại riêng), dừng/tiếp tục được.

## Quy tắc engine (Hung chốt 03:28 02/12/2026)

**Công cụ nào dùng ffmpeg được thì dùng ffmpeg, công cụ nào dùng H3 image được thì dùng H3 image. Không dùng Qwen (nặng, chạy lâu).**

| Công cụ | Engine | Cách chạy |
|---|---|---|
| Sửa prompt | H3 image | Ảnh nguồn làm Picture 1 + prompt sửa (xem mục "H3 sửa ca khó" dưới) |
| Xóa vật thể | H3 image | Mask + H3 sửa, ghép lại pixel gốc ngoài mask bằng node composite (ngoài vùng mask giữ nguyên 100%) |
| Xóa watermark | H3 image | Xác định vùng watermark: vẽ mask / khung chữ nhật / tự động tìm bằng agent; H3 sửa trên tham chiếu lấp vùng đó + ghép lại pixel gốc ngoài mask 100%. Hàng loạt: 1 mask dùng chung khi watermark cùng vị trí trên mọi ảnh (Hung chốt 04:05 02/12) |
| Thay vùng | H3 image | Mask + prompt vùng mới + composite như trên |
| Mở rộng khung | ffmpeg + H3 | ffmpeg pad canvas theo hướng/px → H3 điền phần mới → dán lại pixel gốc (không SetLatentNoiseMask) |
| Khử nhiễu & Nâng nét (Denoise & Upscale) | ffmpeg + ESRGAN ncnn | Cứu ảnh đêm nhiễu hạt ISO cao và ảnh crop sâu (Hung chốt 04:03 02/12). Khử nhiễu: ffmpeg hqdn3d (nhanh) / nlmeans (đẹp hơn), app tự ước lượng mức nhiễu để chọn cường độ. Nâng nét 2x/3x/4x: ESRGAN ncnn đã có trên máy (model Nhẹ nhanh / Chuẩn đẹp). Chế độ Tự động: ảnh nhiễu thì khử nhiễu, ảnh nhỏ/crop sâu thì nâng tới cạnh dài đích; thứ tự khử nhiễu trước, nâng nét sau. H3 vẽ lại 16MP chỉ ở Ảnh đơn khi cần đẹp tối đa |
| Hậu kỳ chân dung (AI Portrait Retouch) | H3 image + tính ở app | Nhận diện mặt nhẹ (YuNet, CPU) lấy vùng mặt + điểm mốc mắt/miệng. Mịn da giữ vân: H3 sửa trên crop mặt bằng chỉ dẫn cố định (xóa mụn, vết thâm, bọng mắt; giữ lỗ chân lông tự nhiên, không đổi nhận diện) rồi ghép lại bằng mask lông vũ — ngoài vùng mặt giữ nguyên 100%. Trắng răng / sáng mắt / giảm bóng dầu: chỉnh xác định theo mask điểm mốc ở app (nhẹ, ổn định cho batch). Thông số: Mịn da 0–100, Trắng răng 0–100, Sáng mắt 0–100, Giảm bóng dầu. Ảnh không có mặt → bỏ qua + ghi chú. Có ở cả Ảnh đơn và Hàng loạt (Hung chốt 04:02 02/12) |
| Xóa nền | BiRefNet (bắt buộc model tách nền) / ffmpeg chromakey | Nền phức tạp: BiRefNet (~100MB, nhanh); nền màu đặc: ffmpeg chromakey siêu nhanh. ffmpeg/H3 không tách nền phức tạp được — ngoại lệ duy nhất |
| Đổi nền | ffmpeg + H3 | Tách nền → ghép nền màu/ảnh bằng ffmpeg; nền tạo bằng prompt thì H3 sinh nền rồi ffmpeg ghép |
| Ánh sáng | ffmpeg (cơ bản) / H3 (AI) | Sáng/tương phản/màu/nhiệt màu: ffmpeg eq/curves, xem trước tức thì; đổi ánh sáng thật (relight): H3 |
| Cân bằng sáng & màu (Auto Tone & WB) | ffmpeg (AI tự tính) | App tính thống kê từng ảnh (histogram + gray-world cho cân bằng trắng), đưa độ sáng/tương phản/Temp/Tint về mức chuẩn đồng đều giữa các tấm; chế độ "Theo ảnh mẫu" khớp mọi ảnh theo 1 ảnh chuẩn (Reinhard); áp bằng ffmpeg eq/colorbalance/curves — nhẹ, chạy song song. Temp/Tint + sáng/tương phản chỉnh tay thêm được. Có ở cả Ảnh đơn (nút Tự động cân bằng trong công cụ Ánh sáng) và Hàng loạt |
| Preset / LUT | ffmpeg lut3d | Chọn 1 file màu mẫu .cube hoặc preset có sẵn (Ấm điện ảnh, Sạch tự nhiên, Đầy màu sắc, Mờ phim, Đơn sắc...) áp lên toàn bộ danh sách chỉ 1 click (Hung chốt 04:01 02/12). Cường độ trộn 0–100% (blend với ảnh gốc). Xem trước preset ngay trên ảnh đầu danh sách. Nhập thêm .cube ngoài, lưu vào thư viện preset của app |
| Biến thể | H3 image | Ảnh nguồn tham chiếu + seed mới / mức sửa thấp |
| Phong cách | H3 image | Ảnh phong cách làm Picture 2 |
| Cắt & căn thẳng (Auto Straighten & Crop) | ffmpeg + tính ở app | Tự động phát hiện góc nghiêng chân trời (cạnh + Hough trên ảnh thu nhỏ, nhẹ, chạy CPU) rồi ffmpeg xoay thẳng + crop theo tỷ lệ chọn trước (1:1, 3:2, 4:5, 5:4, 16:9, 9:16, 3:4, 4:3, Gốc); vị trí cắt Giữa/Trên/Dưới/Trái/Phải; góc xoay tối đa chỉnh được (mặc định ±15°); ảnh không rõ chân trời thì giữ nguyên góc và ghi chú. Ảnh đơn có nút Tự động căn thẳng + thanh góc xoay tay (Hung chốt 04:01 02/12) |
| Chèn logo/chữ | ffmpeg | Overlay logo/chữ, vị trí + độ mờ |
| Nén & định dạng | ffmpeg | Đổi PNG/JPG/WebP, nén, đổi kích thước — batch siêu nhanh không chờ GPU |
| Ghép ảnh | ffmpeg | Ghép cạnh nhau / chồng lớp |
| Mô tả ảnh | Gemini (agent sẵn có) | Đọc ảnh → gợi ý prompt sửa |

- LaMa/CodeFormer/IC-Light: không dùng nữa theo quy tắc engine (H3 gánh xóa vật thể, sửa mặt, relight). Chỉ xét lại nếu H3 thua rõ trên máy anh.
- **Ưu tiên model nhẹ (Hung bổ sung 03:28 02/12)**: chỗ nào bắt buộc dùng model thì chọn bản nhẹ nhất đủ tốt — tách nền BiRefNet-lite (thay BiRefNet full/ISNet), upscale ESRGAN bản nhanh (realesr-animevideov3/x2plus nhẹ thay UltraSharp nặng), H3 chạy Draft khi thử/chỉnh rồi mới Full khi chốt, bấm chọn vật thể (pha 2) dùng MobileSAM/FastSAM thay SAM2 lớn. Form có công tắc "Model nhẹ" bật mặc định; tắt thì dùng bản chuẩn nặng hơn.
- Không lấy: canvas layer kiểu Photoshop của InvokeAI (quá nặng cho app này — giữ form 3 cột như tab Tạo ảnh), node graph của chaiNNer (rút thành preset).
- Công cụ ffmpeg chạy song song không chờ GPU — batch ffmpeg nhanh gấp nhiều lần batch H3.

### Mô hình thực thi (Hung chốt 04:09 02/12/2026)

- **Công cụ ffmpeg: bấm là thực thi ngay**, không qua hàng đợi — kết quả hiện tức thì; batch ffmpeg chạy song song nhiều luồng, tiến trình hiện tại chỗ trên form.
- **Tiến trình dùng H3 mới đẩy vào queue** (Danh sách Task). Model GPU khác (ESRGAN nâng nét, BiRefNet tách nền) cũng vào queue để không tranh VRAM với H3.
- Nút chính đổi nhãn theo engine: ffmpeg = "⚡ Thực thi ngay", H3/GPU = "Đưa vào hàng đợi".
- Hàng loạt chạy từng công cụ một (04:20): không xếp chuỗi; công cụ đang chạy thì khóa chọn công cụ khác đến khi xong.

### Đánh dấu API — tốn token (Hung chốt 04:14 02/12/2026)

Công cụ nào H3 và model local không làm được thì đánh dấu **API** để biết khi dùng sẽ tốn token:

- Nhãn engine của công cụ API ghi "API • tốn token" (màu riêng, khác H3/ffmpeg/model local).
- Công cụ API hiện tại: **Mô tả ảnh** (Gemini), **✨ AI soạn prompt H3** (Gemini), **Tự động tìm watermark** (Gemini vision). Mọi thứ còn lại chạy local miễn phí.
- Trước khi chạy: hiện ước tính token (hàng loạt hiện tổng: số ảnh × token/ảnh). Sau khi chạy: card kết quả ghi token thực tế đã dùng.
- Cài đặt có tùy chọn hỏi xác nhận trước khi gọi API khi tổng ước tính vượt ngưỡng người dùng đặt.

### H3 sửa ca khó bằng prompt trên tham chiếu (Hung chốt 03:30 02/12/2026)

Ca khó (xóa người/vật trong cảnh phức tạp, sửa mặt, đổi sáng thật, thay vùng...) không chạy pipeline inpaint riêng — **tạo prompt yêu cầu H3 sửa ngay trên ảnh tham chiếu**:

1. Ảnh nguồn đưa vào làm **Picture 1** (tham chiếu).
2. Prompt viết theo mẫu: mở đầu bằng lệnh sửa trên tham chiếu ("Edit the reference image: ..."), mô tả đúng phần cần sửa, rồi khóa phần giữ nguyên (khuôn mặt, trang phục, tư thế, bố cục, ánh sáng...). Áp bài học prompt H3 đã chốt: viết theo thể loại, "smooth clear skin" khi có người, không chữ vi mô về da/mắt.
3. Người dùng chỉ viết yêu cầu ngắn (tiếng Việt cũng được) — **agent Gemini soạn prompt H3 đầy đủ** (nút ✨), người dùng xem/sửa prompt trước khi chạy.
4. Mask vẽ tay (nếu có) dùng để chỉ vùng cần sửa và để ghép lại pixel gốc ngoài vùng mask sau khi H3 sửa — ngoài vùng giữ nguyên 100%.
5. Ca dễ (sáng/màu cơ bản, cắt, nén, ghép...) vẫn đi ffmpeg cho nhanh; H3 chỉ gánh ca khó cần hiểu nội dung ảnh.

## Bố cục demo (3 cột như tab Tạo ảnh)

- Cột trái: Danh sách Task sửa (công cụ + ảnh nguồn + trạng thái).
- Cột giữa: form — Chế độ Ảnh đơn/Hàng loạt; Ảnh nguồn (xem trước + thanh công cụ mask); lưới Công cụ sửa; thông số theo công cụ; Engine + Kích thước + Realism; khối Hàng loạt (thư mục đích, định dạng, tiền tố, bỏ qua đã có); nút Sửa ảnh.
- Cột phải: Kết quả — card trước → sau, nút So sánh / Sửa tiếp / Tạo lại / Lưu; lọc theo công cụ.
