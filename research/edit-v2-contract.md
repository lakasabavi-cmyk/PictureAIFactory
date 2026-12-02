# Xưởng Ảnh H3 v2 — Tab Sửa ảnh: hợp đồng triển khai (02/12/2026)

Đọc kèm: `research/edit-tab-v2-research.md` (thiết kế đã duyệt) + demo
`verify/edit-tab-demo-v17.png` (Ảnh đơn) + `verify/edit-tab-demo-batch-v14.png`
(Hàng loạt). Types đã có trong `src/types/ipc.ts` (EditToolId, EditRunRequest,
EditResultRecord, EditProgressEvent, EditImageInfo, EditTokenEstimate,
EditSavedPreset; AppSettings thêm esrganPath/lightModel/apiConfirmThreshold/
editLastParams/editSavedPresets; JobRecord thêm kind/editToolId/editSourcePath/
editResultId).

## Quy tắc đã chốt (bắt buộc)

1. Engine: ffmpeg được thì ffmpeg; H3 image cho ca khó (sửa trên tham chiếu:
   ảnh nguồn = Picture 1 + prompt yêu cầu sửa); không Qwen; ưu tiên model nhẹ.
2. Thực thi: công cụ ffmpeg bấm là chạy ngay (không queue); H3 + model GPU
   (ESRGAN, BiRefNet) vào hàng đợi Danh sách Task. Nút chính đổi nhãn:
   "⚡ Thực thi ngay" / "Đưa vào hàng đợi".
3. Hàng loạt KHÔNG dùng prompt; chạy từng công cụ một (chọn công cụ → chạy
   ngay công cụ đó; xong mới chọn tiếp; kết quả tự thành nguồn lượt sau;
   không xếp chuỗi).
4. Công cụ H3/model local không làm được → đánh dấu "API • tốn token":
   Mô tả ảnh, Tự động tìm watermark. Hiện ước tính token trước khi chạy
   (batch hiện tổng), token thực tế trên card kết quả. Ô công cụ chỉ hiện
   tên, KHÔNG ghi engine (chỉnh 04:29); chỉ công cụ tốn token có chữ "API"
   nhỏ màu vàng.
4b. Prompt H3 cho mỗi chức năng là PROMPT CỨNG theo mẫu (chỉnh 04:32) —
   không dùng AI soạn prompt. Sửa prompt/Thay vùng: mẫu cố định chèn yêu
   cầu của người dùng vào. Hộp xem prompt vẫn cho sửa tay trước khi chạy.
5. So sánh trước/sau: 2 ảnh đè cùng 1 frame, kéo chuột đóng/mở ảnh trên
   (clip-path theo vị trí kéo).
6. Nhãn UI ngắn gọn, không giải thích workflow/slot nội bộ. Tiếng Việt.
7. Không đẩy package-lock.json. Không sửa tab Tạo ảnh trừ thêm tab mới.
8. Lịch sử không phá hủy (04:35): ảnh gốc TUYỆT ĐỐI không bị ghi đè.
   Mọi thay đổi lưu vào sidecar JSON riêng: khi Chấp nhận, ghi
   `<stem>.edit.json` cạnh file kết quả (nguồn gốc + chuỗi operations:
   toolId/params/requestText/h3Prompt/timestamp/tokens). Kết quả dùng làm
   nguồn cho lượt sửa sau thì sidecar nối tiếp lịch sử cũ. Chấp nhận mà
   đường đích trùng file gốc (hoặc file đã có) thì tự đổi tên hậu tố,
   không ghi đè. EditResultRecord.history mang chuỗi bước cho UI.

## IPC (main đăng ký, preload expose `window.api.edit.*`)

- `edit:listFolder(dir: string): Promise<EditImageInfo[]>` — quét ảnh
  (png/jpg/jpeg/webp) trong thư mục (không đệ quy), lấy w/h bằng ffprobe
  hoặc parse header; lỗi từng file thì bỏ qua.
- `edit:imageInfo(path: string): Promise<EditImageInfo>`
- `edit:readDataUrl(path: string, maxDim?: number): Promise<string>` —
  data URL ảnh (thu nhỏ bằng ffmpeg nếu maxDim) cho preview/mask/so sánh.
- `edit:runImmediate(req: EditRunRequest): Promise<{ runId: string }>` —
  công cụ ffmpeg (+ phần ffmpeg của denoise). Chạy nền, bắn event
  `edit:progress` (EditProgressEvent) cho từng ảnh + finished. Kết quả ghi
  vào edit-results store. Batch chạy song song tối đa 4 luồng ffmpeg.
- `edit:queue(req: EditRunRequest): Promise<{ jobIds: string[] }>` — công
  cụ H3/GPU: tạo JobRecord kind:'edit' cho từng ảnh nguồn, chạy tuần tự
  qua hàng đợi hiện có; xong từng job thì hậu xử lý (ghép mask...) tạo
  EditResultRecord + bắn `edit:progress` + `edit:results-changed`.
- `edit:cancelRun(runId: string): Promise<void>` — dừng run ffmpeg đang chạy
  (kill process con) / hủy các job edit chưa chạy của run.
- `edit:results(): Promise<EditResultRecord[]>` — mới nhất trước, tối đa 200.
- `edit:acceptResult(id: string): Promise<EditResultRecord>` — copy kết quả
  ra thư mục đích theo output options đã lưu kèm result (lưu output options
  trong record nội bộ), đặt tên prefix+stem, đổi định dạng nếu cần; ghi
  savedPath + accepted.
- `edit:deleteResult(id: string): Promise<void>` — xóa record + file tạm.
- `edit:estimateTokens(req: EditRunRequest): Promise<EditTokenEstimate>` —
  ước tính cho công cụ API (describe/draft/auto-watermark): ~300 token/ảnh
  vision + ~200 output; draft prompt ~400.
- `edit:describe(path: string): Promise<{ text: string; tokensUsed: number }>`
  — Gemini vision mô tả ảnh (tiếng Việt, dùng agent đang chọn; agent off
  hoặc chưa có key → throw lỗi rõ ràng). Cộng tokensUsed vào
  settings.apiTokensUsed.
- ~~edit:draftPrompt~~ BỎ (04:32): prompt H3 là mẫu cứng, không AI soạn.
- `edit:detectWatermark(path: string): Promise<{ box: {x:number;y:number;w:number;h:number} | null; tokensUsed: number }>`
  — Gemini vision trả hộp chuẩn hóa 0–1.
- `edit:detectFaces(path: string): Promise<EditFaceBox[]>` — YuNet local.
- `edit:pickCube(): Promise<string | null>`, `edit:pickLogo(): Promise<string | null>`,
  `edit:pickImage(): Promise<string | null>` — dialog chọn file.
- `edit:lutPresets(): Promise<{ id: string; name: string }[]>` — preset .cube
  có sẵn trong app (resources/luts/*.cube, sinh bằng script).
- `edit:previewLut(path: string, presetId: string, cubePath: string, strength: number): Promise<string>`
  — data URL ảnh thu nhỏ đã áp LUT (ffmpeg lut3d + blend cường độ).
- `edit:saveParams(toolId: string, params: Record<string, unknown>): Promise<void>`
  — lưu editLastParams. `edit:savePreset(preset: EditSavedPreset)` /
  `edit:deletePreset(id: string)` — qua settings:update cũng được; chọn
  cách gọn nhất nhưng phải persist.
- Events: `edit:progress`, `edit:results-changed` (preload: onEditProgress,
  onEditResultsChanged).

Kết quả edit lưu file tạm: `userData/edit-results/<id>.<ext>`; store JSON
`userData/edit-results.json` (kèm output options nội bộ). Chấp nhận mới copy
ra đích. Ảnh đơn chạy ffmpeg cũng tạo EditResultRecord như batch.

## Công cụ + engine + params

| id | Tên | Engine | Batch | Params |
|---|---|---|---|---|
| restore-old | Phục hồi ảnh cũ | h3 | có | {strength:0.7, fixScratches:true, fixColor:true, sharpen:true, colorize:false, faceEnhance:false, preClean:true} + mask tùy chọn (vùng rách/mất góc) |
| prompt-edit | Sửa prompt | h3 | không | {strength:0.65, size:'keep'\|'4mp'\|'16mp'} + requestText/h3Prompt |
| remove-object | Xóa vật thể | h3 | không | {strength} + mask |
| replace-region | Thay vùng | h3 | không | {strength} + mask + requestText/h3Prompt |
| expand | Mở rộng | h3 | có | {left,right,top,bottom} (px) |
| denoise-upscale | Khử nhiễu & Nâng nét | gpu-model (phần khử nhiễu ffmpeg chạy trong queue vì đi cùng nâng nét; chế độ chỉ khử nhiễu = ffmpeg chạy ngay) | có | {mode:'auto'\|'denoise'\|'upscale'\|'both', scale:2\|3\|4, targetLongEdge?:number, denoise:'auto'\|number, model:'light'\|'standard'} |
| portrait-retouch | Hậu kỳ chân dung | h3 | có | {skin:40, teeth:50, eyes:40, oil:60} |
| remove-bg | Xóa nền | gpu-model | có | {output:'transparent'\|'color'\|'image', bgColor?, bgImagePath?, feather:3} |
| change-bg | Đổi nền | gpu-model | có | {bgImagePath, feather:3, blendEdges:boolean} |
| auto-balance | Cân bằng sáng & màu | ffmpeg | có | {mode:'auto'\|'reference', referencePath?, strength:80, temp:0, tint:0, brightness:0, contrast:0} |
| preset-lut | Preset / LUT | ffmpeg | có | {presetId?, cubePath?, strength:70} |
| lighting | Ánh sáng | ffmpeg; aiRelight=true → h3 | có (chỉ phần ffmpeg) | {brightness:0, contrast:0, saturation:0, temp:0, tint:0, aiRelight:false, relightRequest?:string} |
| variant | Biến thể | h3 | không | {count:4, strength:0.5} |
| style | Phong cách | h3 | không | {styleName:string, strength:0.65} (styleName chọn từ danh sách style có sẵn trong registry: Điện ảnh, Anime, Sơn dầu, Cyberpunk, Cổ điển, Tối giản — prompt cố định theo tên) |
| straighten-crop | Cắt & căn thẳng | ffmpeg | có | {autoStraighten:true, ratio:'4:5', position:'center'\|'top'\|'bottom'\|'left'\|'right', maxAngle:15, manualAngle?:number} |
| remove-watermark | Xóa watermark | h3 | có | {regionMode:'box'\|'mask'\|'auto', box?:{x,y,w,h}, sharedMask:boolean, strength:0.7} + maskPngBase64 |
| logo | Chèn logo | ffmpeg | có | {logoPath, position:'br'\|'bl'\|'tr'\|'tl'\|'center', scalePct:15, opacity:90, marginPx:24} |
| compress | Nén & định dạng | ffmpeg | có | {format:'jpg'\|'png'\|'webp', quality:85, maxLongEdge?:number} |
| collage | Ghép ảnh | ffmpeg | có | {layout:'grid'\|'row'\|'column', columns:3, gap:8, bgColor:'#111827'} — sources = các ảnh ghép thành 1 kết quả |
| describe | Mô tả ảnh | api | có | {} — kết quả text hiện trên card (note), resultPath = '' |

engineOf(toolId, params): denoise-upscale mode 'denoise' → ffmpeg;
lighting aiRelight → h3; còn lại theo bảng.

## Engine chi tiết (main)

- ffmpeg: dùng `ffmpeg-static` (như VideoAI Studio: external trong esbuild,
  asarUnpack node_modules/ffmpeg-static). Helper runFfmpeg(args) spawn,
  parse tiến trình không bắt buộc (ảnh tĩnh chạy nhanh). ffprobe: dùng
  ffmpeg -i parse stderr lấy kích thước (không cần ffprobe-static).
- Thống kê ảnh: ffmpeg scale=320:-1 → rawvideo rgb24 ra stdout, JS tính:
  mean RGB (gray-world gains), percentile sáng 1%/50%/99% (auto tone),
  ước lượng nhiễu (variance vùng gradient thấp). Cân bằng: gains kênh →
  colorbalance/eq/curves; chế độ reference: khớp mean/std từng kênh theo
  ảnh mẫu (Reinhard đơn giản trên RGB). Temp/Tint tay: colorbalance cộng thêm.
- Horizon: grayscale 320px → Sobel → Hough (theta -30..30°, bước 0.5°) lấy
  góc trội gần ngang nhất; độ tin cậy thấp → góc 0 + note "không rõ chân trời".
  Xoay: ffmpeg rotate (ow/oh mở rộng) rồi crop tỷ lệ tại vị trí chọn.
- LUT: lut3d=file=...:interp=tetrahedral; cường độ: split[a][b];[b]lut3d[x];
  [a][x]blend=all_mode=normal:all_opacity=strength. Sinh 5 .cube có sẵn
  (Ấm điện ảnh, Sạch tự nhiên, Đầy màu sắc, Mờ phim, Đơn sắc) bằng script
  scripts/generate-luts.mjs (lưới 25), lưu resources/luts (đưa vào package
  files; chạy script trong prebuild/predev như generate-assets).
- Khử nhiễu: hqdn3d (mức theo ước lượng nhiễu) hoặc nlmeans khi mức cao.
  Nâng nét: realesrgan-ncnn-vulkan (settings.esrganPath, tự tìm
  C:\tools\realesrgan\realesrgan-ncnn-vulkan.exe + cạnh app). Model light:
  realesr-animevideov3-x2/x3/x4 theo scale; standard: realesrgan-x4plus
  (scale<4 thì x4 rồi downscale). Thiếu exe → lỗi rõ ràng kèm hướng dẫn đặt
  đường dẫn trong Cài đặt.
- BiRefNet + YuNet: onnxruntime-node (external esbuild, asarUnpack). YuNet
  ONNX (~340KB) nhúng base64 trong code? File nhị phân không qua snapshot
  push được → tải lúc chạy lần đầu từ URL chính thức OpenCV zoo vào
  userData/models, cache lại; BiRefNet-lite ONNX (~100MB) cũng tải lần đầu
  từ HuggingFace (ZhengPeng7/BiRefNet-lite) vào userData/models, hiện tiến
  trình tải trong note của job. Tiền xử lý ảnh bằng ffmpeg raw 1024x1024.
  BiRefNet ra mask → ffmpeg alphamerge ghép nền (trong suốt/màu/ảnh) +
  feather (gblur mask). YuNet ra hộp mặt + 5 điểm mốc (mắt/mũi/miệng) —
  dùng cho retouch (crop mặt) + mask răng/mắt.
- H3 edit: tái dùng luồng comfy:submit hiện có (đọc workflow, detectOverrides,
  graphToApi, uploadImage, submitPrompt trong comfy.ts; logic submit trong
  main.ts — tách hàm submitH3Image({prompt, pictures, size, aspect}) dùng
  chung cho create + edit nếu gọn, hoặc nhân bản tối thiểu trong edit module
  gọi các hàm comfy.ts). Ảnh nguồn upload làm Picture 1. size: 'keep' =
  chọn MP theo kích thước gốc (<=4MP → draft 4, >4 → full theo MP gốc kẹp
  16; lightModel + strength thấp thì draft). aspect: chọn tỉ lệ workflow
  gần nhất với tỉ lệ ảnh nguồn (options từ detectOverrides) — nếu không khớp
  hẳn thì H3 ra tỉ lệ gần nhất, hậu xử lý crop/resize về đúng kích thước gốc
  bằng ffmpeg trước khi ghép mask. Job edit xong (jobs:refresh phát hiện
  done) → tải output về file tạm → ghép mask (nếu có mask: feather gblur +
  alphamerge + overlay lên ảnh gốc) → EditResultRecord. Expand: pad canvas
  bằng ffmpeg trước (màu viền = trung bình mép), H3 sửa, ghép gốc trở lại.
  Portrait retouch: YuNet tìm mặt → crop mặt mở rộng 40% → H3 sửa crop
  (chỉ dẫn cố định) → ghép mask lông vũ; răng/mắt/bóng dầu chỉnh bằng
  ffmpeg theo mask điểm mốc trên ảnh đã ghép (răng: vùng miệng dưới điểm
  mốc miệng, giảm vàng+tăng sáng theo mask màu; mắt: vùng quanh điểm mốc
  mắt tăng sáng nhẹ; bóng dầu: vùng da chói (luma cao, bão hòa thấp) hạ
  luma). Không có mặt → skipped + note "không thấy mặt".
  Watermark auto: detectWatermark từng ảnh (API) → mask từ box.
  Chỉ dẫn H3 cố định (tiếng Anh, genre-first, smooth clear skin):
  - remove-object: "Edit the reference image: remove the object in the marked area and fill it with a seamless continuation of the surrounding scene. Keep everything else exactly the same. Photorealistic."
  - remove-watermark: "Edit the reference image: remove the watermark or logo text in the marked area and restore the background behind it seamlessly, matching the surrounding texture, light and color. Keep everything else exactly the same. Photorealistic."
  - expand: "Extend the reference image into the blank border areas, continuing the scene seamlessly with matching light, color and detail. Keep the original central image unchanged. Photorealistic."
  - portrait-retouch: "Retouch this face photo: smooth the skin, remove blemishes, dark spots and under-eye bags, keep natural skin pores and fine texture, keep the same person, same face shape, same expression and same lighting. Photorealistic, smooth clear skin."
  - variant: "Create a new variation of the reference image with a slightly different composition and mood, keeping the same subject and identity. Photorealistic, smooth clear skin."
  - style: "Restyle the reference image in {style} style, keeping the same subject, composition and identity."
  - lighting aiRelight: "Relight the reference image: {relightRequest}. Keep the same subject, composition and identity. Photorealistic, smooth clear skin."
  - change-bg blendEdges: "Blend the subject into the new background with natural light, soft shadow and matching color temperature. Keep the subject unchanged. Photorealistic."
  - restore-old (ghép từ toggles): "Restore this old damaged photograph to a clean, clear photo." + fixScratches: "Remove scratches, cracks, dust spots, stains, mold marks and crease lines." + fixColor: "Repair faded, yellowed and washed-out colors back to natural, balanced tones." + colorize: "Colorize the black-and-white photo with natural, realistic colors true to the era." + sharpen: "Recover fine detail and sharpness." + luôn: "Keep the same people, faces, expressions, clothing, composition and historical era exactly the same — do not modernize or change the scene. Photorealistic photo restoration, smooth clear skin." Pipeline: preClean (ffmpeg cân bằng khử ố + khử nhiễu nhẹ) → H3 → faceEnhance (YuNet crop mặt + H3 + ghép lông vũ, như retouch) → mask composite nếu có mask → sharpen nhẹ ffmpeg. Batch chạy cùng chỉ dẫn cố định.
  - prompt-edit: "Edit the reference image: {requestText}. Keep everything else exactly the same — same person, same face, same composition, same lighting unless the edit requires otherwise. Photorealistic, smooth clear skin."
  - replace-region: "Edit the reference image: in the marked area, {requestText}. Blend the edited area seamlessly with the surrounding scene, matching light, color and perspective. Keep everything else exactly the same. Photorealistic, smooth clear skin."
  - h3Prompt (người dùng sửa tay trong hộp xem prompt) có thì dùng nguyên văn thay mẫu.
- Token: geminiGenerate hiện có trả usageMetadata — cộng vào
  settings.apiTokensUsed, trả tokensUsed. Ước tính: describe/detect ~300,
  draft ~400.

## Renderer

- App.tsx: thêm tab "Xưởng Edit / Chỉnh sửa" cạnh "Xưởng tạo ảnh" (tab hiện
  có — xem cách App.tsx chuyển trang Workshop/Settings, thêm EditTab).
- src/lib/editTools.ts: registry 19 công cụ (id, tên, icon lucide, engine,
  batchAllowed, mô tả ngắn) + engineOf + danh sách style cho Phong cách +
  tỉ lệ cắt.
- src/pages/EditTab.tsx: 3 cột như demo. Cột trái: Danh sách Task (dùng
  jobs:get lọc kind edit + trạng thái run ffmpeg đang chạy). Cột giữa:
  seg Ảnh đơn/Hàng loạt; nguồn (ảnh đơn: chọn ảnh + canvas mask bút/tẩy/
  khung + cỡ bút; hàng loạt: thư mục + lưới thumbnail tick chọn); lưới công
  cụ (nhãn engine, API màu vàng "API • tốn token"); panel thông số theo công
  cụ; Ảnh đơn có ô Yêu cầu sửa + ✨ AI soạn prompt H3 (API • tốn token) +
  hộp xem prompt H3; Hàng loạt có khối Công cụ đang chạy + Đầu ra + Thông
  số đã lưu; nút chính đổi nhãn theo engine; khóa công cụ khác khi batch
  đang chạy. Cột phải: chips lọc (Tất cả/theo trạng thái), card kết quả
  (trước/sau, So sánh mở popup kéo-thả clip-path, Sửa tiếp = lấy kết quả
  làm nguồn, Tạo lại, Chấp nhận, Xóa; card API hiện token; card lỗi hiện
  Chạy lại). Hàng loạt xong: nút "Dùng kết quả làm nguồn".
- So sánh kéo-thả: component CompareSlider (2 ảnh đè, clip-path inset theo
  % kéo, tay nắm ⇔, nhãn TRƯỚC/SAU) dùng trong popup + card so sánh.
- Mask canvas: vẽ trên ảnh nguồn thu nhỏ, xuất PNG base64 đúng kích thước
  gốc; khung chữ nhật cho watermark (kéo chọn vùng → box chuẩn hóa + mask).
- Settings.tsx: thêm mục "Sửa ảnh": đường dẫn ESRGAN (chọn file), Ưu tiên
  model nhẹ (checkbox), Ngưỡng hỏi API (số token). Theo mẫu các mục hiện có.
- preload: expose window.api.edit.* + onEditProgress/onEditResultsChanged;
  types trong src/types/electron.ts cập nhật.

## Kiểm chứng

- tsc --noEmit sạch; build:app + build:electron + build:preload pass.
- Test engine thật trên VM (ffmpeg có sẵn): script verify/test-edit-engines.mjs
  chạy các công cụ ffmpeg trên ảnh mẫu (verify/demo-assets) kiểm tra file ra
  tồn tại + kích thước + thống kê đổi đúng hướng (cân bằng: mean kênh gần
  nhau hơn; straighten: ảnh nghiêng 5° tự tạo → góc phát hiện ≈5°; LUT đổi
  màu; nén giảm dung lượng; ghép ảnh đúng số ô).
- Drive UI: verify/drive-edit.cjs theo mẫu drive hiện có (mock ComfyUI cho
  H3: server giả trả /object_info + /prompt + /history + /view bằng ảnh
  mẫu) — mở tab Sửa ảnh, chạy 1 công cụ ffmpeg (Cân bằng) thấy card kết
  quả, chạy 1 công cụ H3 (Xóa watermark) thấy job vào Danh sách Task rồi
  card kết quả, mở so sánh kéo-thả. Chụp màn hình tab Sửa ảnh.
