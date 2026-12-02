// Ngôn ngữ giao diện (v1.0.0 Beta): từ điển Việt -> Anh cho chrome
// chính của app. tr() nhận chuỗi tiếng Việt gốc; khi ngôn ngữ là
// 'en' và có trong từ điển thì trả bản Anh, không có thì giữ nguyên
// tiếng Việt (không bao giờ vỡ giao diện vì thiếu dịch).

export type Lang = 'vi' | 'en'

let currentLang: Lang = 'vi'

export function setLang(lang: Lang): void {
  currentLang = lang === 'en' ? 'en' : 'vi'
}

export function getLang(): Lang {
  return currentLang
}

const EN: Record<string, string> = {
  // Header / điều hướng
  'Xưởng tạo ảnh': 'Create',
  'Xưởng chỉnh sửa': 'Edit',
  'Trang chủ — Xưởng tạo ảnh': 'Home — Create',
  'Cài đặt': 'Settings',
  'Giải phóng VRAM': 'Free VRAM',
  'Danh sách Task': 'Tasks',
  'Dọn xong': 'Clear done',
  'Chưa có task nào. Nhập prompt rồi bấm Tạo ảnh.':
    'No tasks yet. Enter a prompt and press Create.',
  // Công cụ sửa ảnh (tên + mô tả)
  'Phục hồi ảnh cũ': 'Restore old photo',
  'Làm mới ảnh cũ, mờ, ố màu': 'Refresh old, faded, stained photos',
  'Sửa prompt': 'Prompt edit',
  'Sửa ảnh bằng mô tả': 'Edit by description',
  'Xóa vật thể': 'Remove object',
  'Xóa vật thừa, lấp nền': 'Remove unwanted objects, fill background',
  'Thay vùng': 'Replace region',
  'Thay nội dung vùng chọn': 'Replace selected region content',
  'Mở rộng': 'Expand',
  'Mở rộng khung hình': 'Expand the canvas',
  'Khử nhiễu & Nâng nét': 'Denoise & sharpen',
  'Khử nhiễu, nâng nét': 'Reduce noise, sharpen',
  Upscale: 'Upscale',
  'Phóng to ảnh 2–4x': 'Enlarge image 2–4x',
  'Hậu kỳ chân dung': 'Portrait retouch',
  'Làm đẹp da, mắt, răng': 'Beautify skin, eyes, teeth',
  'Xóa nền': 'Remove background',
  'Tách nền, xuất PNG trong suốt': 'Cut out background, transparent PNG',
  'Đổi nền': 'Change background',
  'Thay nền mới': 'Replace with a new background',
  'Cân bằng sáng & màu': 'Auto balance',
  'Tự cân bằng sáng và màu': 'Auto light and color balance',
  'Preset/LUT': 'Preset/LUT',
  'Áp màu preset': 'Apply color presets',
  'Ánh sáng': 'Lighting',
  'Chỉnh sáng và bóng': 'Adjust light and shadow',
  'Biểu cảm': 'Expressions',
  'Đổi biểu cảm khuôn mặt': 'Change facial expressions',
  'Phong cách': 'Style',
  'Đổi phong cách ảnh': 'Restyle the image',
  'Cắt & căn thẳng': 'Crop & straighten',
  'Cắt và căn thẳng ảnh': 'Crop and straighten',
  'Xóa watermark': 'Remove watermark',
  'Xóa chữ ký, logo chìm': 'Remove watermarks and logos',
  'Chèn logo': 'Insert logo',
  'Chèn logo vào ảnh': 'Stamp a logo onto the image',
  'Nén & định dạng': 'Compress & format',
  'Nén và đổi định dạng': 'Compress and convert format',
  'Ghép ảnh': 'Collage',
  'Ghép nhiều ảnh thành một': 'Combine multiple images',
  'Thay trang phục': 'Change outfit',
  'Mặc trang phục từ ảnh mẫu hoặc mô tả':
    'Dress from a sample image or description',
  'Đổi mặt (Face swap)': 'Face swap',
  'Ghép khuôn mặt từ ảnh mẫu vào ảnh': 'Swap a face from a sample image',
  'Ảnh mặt nguồn (khuôn mặt muốn ghép vào)':
    'Source face image (the face to swap in)',
  'Ghép mọi khuôn mặt trong ảnh (tắt = chỉ mặt lớn nhất)':
    'Swap every face (off = largest face only)',
  'Mô tả ảnh': 'Describe image',
  'AI mô tả nội dung ảnh': 'AI describes the image',
  // Tab sửa ảnh
  'Chế độ sửa': 'Mode',
  'Ảnh đơn': 'Single',
  'Hàng loạt': 'Batch',
  'Ảnh nguồn': 'Source image',
  'Bấm để chọn ảnh, hoặc kéo thả ảnh vào đây':
    'Click to choose an image, or drag and drop here',
  'Công cụ sửa': 'Tools',
  'Đưa vào hàng đợi': 'Add to queue',
  'Chạy ngay': 'Run now',
  'Đang chạy…': 'Running…',
  'Tất cả': 'All',
  Xong: 'Done',
  Lỗi: 'Failed',
  'Bỏ qua': 'Skipped',
  'Chấp nhận tất cả': 'Accept all',
  'Chấp nhận': 'Accept',
  Xóa: 'Delete',
  'So sánh': 'Compare',
  'Sửa tiếp': 'Edit more',
  'Tạo lại': 'Regenerate',
  'TRƯỚC': 'BEFORE',
  SAU: 'AFTER',
  'Đang sửa': 'Editing',
  'Chờ': 'Queued',
  Hủy: 'Cancel',
  // Tham số chung
  'Mức sửa': 'Strength',
  'Cường độ': 'Intensity',
  'Mức biểu cảm': 'Expression strength',
  'Mức thay trang phục': 'Outfit change strength',
  'Ảnh trang phục (mẫu mặc sẵn hoặc ảnh sản phẩm)':
    'Outfit image (worn sample or product photo)',
  'Tách trang phục sạch từ ảnh đính kèm trước khi mặc':
    'Isolate the outfit from the attached image first',
  'Mô tả trang phục (khi không có ảnh, hoặc bổ sung)':
    'Outfit description (when no image, or as extra detail)',
  'Ảnh nền': 'Background image',
  'Chưa chọn ảnh': 'No image chosen',
  'Chọn…': 'Choose…',
  'Đổi ảnh…': 'Change…',
  'Xóa ảnh': 'Remove image',
  'Tỉ lệ khung': 'Aspect ratio',
  'Kích thước ra': 'Output size',
  'Số ảnh ghép': 'Number of images',
  'Mẫu khung dọc': 'Portrait layouts',
  'Mẫu khung ngang': 'Landscape layouts',
  'Lưới tự động': 'Auto grid',
  'Khoảng cách ô (px)': 'Gap (px)',
  'Màu nền': 'Background color',
  'Định dạng ra': 'Output format',
  'Chất lượng': 'Quality',
  'Làm mịn viền': 'Feather edges',
  'Hòa sáng vào nền mới': 'Blend light into new background',
  'Giữ nguyên kích thước': 'Keep original size',
  'Thư mục xuất': 'Output folder',
  'Tiền tố tên file': 'Filename prefix',
  // Xưởng tạo ảnh
  Style: 'Style',
  'Chọn phong cách': 'Choose a style',
  'Chủ đề ảnh': 'Topic',
  'Chọn chủ đề': 'Choose a topic',
  'Tỉ lệ ảnh': 'Aspect ratio',
  '(Theo workflow)': '(Workflow default)',
  'Kích thước ảnh': 'Image size',
  'Prompt (Sử dụng tiếng Anh khi tắt AI)': 'Prompt',
  'Nhập prompt đầy đủ (hoặc dán prompt từ ảnh đã tạo)…':
    'Enter a full prompt (or paste one from a generated image)…',
  'Sử dụng AI soạn prompt ✨': 'Write prompt with AI ✨',
  'Đang soạn…': 'Writing…',
  '+ Tạo hàng loạt (Batch)': '+ Batch create',
  'Ảnh tham chiếu': 'Reference images',
  'Vẽ phác thảo bố cục (sắp có)': 'Sketch layout (coming soon)',
  Seed: 'Seed',
  'Trống = ngẫu nhiên': 'Empty = random',
  'Ngẫu nhiên': 'Random',
  'Tạo ảnh': 'Create',
  'Chưa có ảnh nào. Tạo ảnh xong sẽ hiện ở đây.':
    'No images yet. Generated images will appear here.',
  'Hiện tất cả prompt': 'Show all prompts',
  'Ẩn tất cả prompt': 'Hide all prompts',
  'Ẩn prompt': 'Hide prompts',
  Bật: 'On',
  Tắt: 'Off',
  'Da mặt thật hơn': 'More realistic skin',
  // Cài đặt
  General: 'General',
  'Output setting': 'Output',
  'Sửa ảnh': 'Edit',
  'Nhật ký (log)': 'Log',
  About: 'About',
  'Ngôn ngữ giao diện': 'Interface language',
  'Tiếng Việt': 'Vietnamese',
  'Lưu cài đặt': 'Save settings',
  'Mở file log': 'Open log file',
  'Làm mới': 'Refresh',
  'Xóa log': 'Clear log',
  'Đường dẫn file log': 'Log file path',
  // Chung
  Đóng: 'Close',
  'Lưu ảnh mới': 'Save new image',
  'Hủy (giữ ảnh cũ)': 'Cancel (keep old image)',
  'Đang chờ ComfyUI…': 'Waiting for ComfyUI…',
  'Không nối được ComfyUI': 'Cannot reach ComfyUI',
}

export function tr(vi: string): string {
  if (currentLang === 'vi') return vi
  return EN[vi] ?? vi
}
