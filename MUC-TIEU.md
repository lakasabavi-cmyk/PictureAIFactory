# MỤC TIÊU CỦA TOOL — Project Auto Ảnh + Video
## Bước 1 / từng bước một — chờ Hung sửa/duyệt rồi mới sang bước 2

## Mục tiêu (1 câu)

**Để Hung tạo ảnh H3 rồi làm video H3 bằng vài cú bấm trong một app desktop, không phải mở ComfyUI bấm tay từng node nữa.**

## Vấn đề hiện tại

Tạo 1 ảnh H3 hôm nay phải: mở ComfyUI → load workflow v8 → tìm node Prompt sửa chữ → tìm node Seed → chọn ảnh Picture 1 → chọn tỉ lệ → bấm Queue → chờ ~2,5 phút → mò ảnh trong thư mục output → muốn tạo lại thì tự nhớ seed/prompt. Làm video thì lặp lại cả quy trình đó với workflow video + first frame + last frame. Mỗi lần làm là một lần bấm tay, dễ sai node, không lưu được lịch sử để tạo lại.

## Người dùng

- Chỉ Hung, trên laptop của anh (RTX 4070 8GB, ComfyUI local 127.0.0.1:8188).
- Ban ngày dùng điện thoại, tối mở laptop làm — app chạy trên laptop, không cần dùng từ xa.

## Mục tiêu cụ thể (tiêu chí đạt — đo được)

1. **Tạo 1 ảnh H3 từ app mà không mở giao diện ComfyUI:** mở app → gõ ý tưởng/prompt → bấm Tạo ảnh → ảnh hiện trong gallery kèm đúng prompt, seed, tỉ lệ đã dùng.
2. **Tạo lại đúng ảnh cũ:** bấm "Tạo lại" trên 1 ảnh → ra ảnh cùng seed/prompt, hoặc seed mới nếu anh muốn.
3. **Tạo hàng loạt:** nhập nhiều prompt (hoặc 1 prompt × số lượng) → app xếp hàng chạy nền, ảnh về dần, tắt app mở lại vẫn thấy đủ.
4. **Tìm lại được ảnh:** lọc gallery theo style, xem ảnh lớn có soi chi tiết, xem lại prompt của từng ảnh, mở thư mục chứa ảnh.
5. **Đưa ảnh sang video (v0.2):** từ ảnh đã tạo, bấm 1 nút là sang xưởng video với ảnh đó làm first frame — không phải tự đi tìm file ảnh rồi nạp lại vào workflow video.
6. **Không làm mất workflow của anh:** app chỉ override prompt/seed/Picture 1/tỉ lệ, không sửa file workflow v8.

## Ngoài phạm vi (không phải mục tiêu của tool này)

- Không bán hàng, không đăng bài tự động.
- Không thay ComfyUI — app chỉ là cái vỏ bấm hộ, ComfyUI vẫn là máy chạy thật phía dưới (về sau agent API có thể render thay local khi không tiện PC — phase sau, xem TINH-NANG-v01.md tính năng 3).
- Không sửa mặt / upscale 4K / tách nền ở v0.1 — những cái đó là tính năng riêng, xếp phase sau (xem KE-HOACH-CHI-TIET.md §0b).

## Thứ tự các bước tiếp theo (sau khi anh duyệt bước 1)

- Bước 2: chốt tính năng v0.1 (lấy từ video Krea 2 — cái nào làm, cái nào để sau).
- Bước 3: sửa 3 lỗi code v0.1 đã bắt được.
- Bước 4: viết nốt 2 trang Workshop + Settings.
- Bước 5: build + kiểm chứng bằng chạy thật, rồi đẩy repo cho anh test trên máy thật.
