const { graphToApi, detectOverrides, loraOptionsFromObjectInfo, makeBlankPng } = require('./comfy-test.cjs')
const fs = require('fs')
const path = require('path')
const graph = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'workflows', 'minimax_h3_image_8gb_vram_original.json'), 'utf8'))
// object_info tối thiểu: chỉ cần đúng widget cho node override + đủ để không crash
const OI = {
  LoadImage: { input: { required: { image: [[ 'IMG_0680.jpg' ], {}] } } },
  PrimitiveStringMultiline: { input: { required: { value: ['STRING', {}] } } },
  PrimitiveBoolean: { input: { required: { value: ['BOOLEAN', {}] } } },
  PrimitiveFloat: { input: { required: { value: ['FLOAT', {}] } } },
  ResolutionSelector: { input: { required: { aspect_ratio: [[ '9:16 (Portrait Widescreen)' ], {}], megapixels: ['INT', {}], multiple: ['INT', {}] } } },
  SaveImage: { input: { required: { images: ['IMAGE', {}], filename_prefix: ['STRING', {}] } } },
  RandomNoise: { input: { required: { noise_seed: ['INT', {}], control_after_generate: [['fixed'], {}] } } },
}
const assert = (c, msg) => { if (!c) { console.error('FAIL:', msg); process.exitCode = 1 } else console.log('PASS:', msg) }

// 1. Không chọn ảnh nào
const c1 = graphToApi(graph, OI)
const keys1 = Object.keys(c1.api)
assert(!keys1.includes('12') && !keys1.includes('17'), 'muted 12-17 loại khỏi payload')
assert(!keys1.includes('42') && !keys1.includes('50'), 'bypassed 42-50 loại khỏi payload')
assert(keys1.includes('41'), 'Picture 1 (mode 0) còn trong payload')
assert(c1.api['41'].inputs.image === 'IMG_0680.jpg', 'Picture 1 giữ ảnh mặc định workflow')
assert(!('on_true' in c1.api['18'].inputs), 'node 18 bỏ link on_true từ node 17 muted')
assert(c1.api['18'].inputs.on_false, 'node 18 giữ on_false từ node 10 PROMPT')
assert(c1.api['30'].inputs['images.image_1'] && JSON.stringify(c1.api['30'].inputs['images.image_1']) === '["41",0]', 'node 30 giữ image_1 từ node 41')
assert(!('images.image_2' in c1.api['30'].inputs) && !('images.image_10' in c1.api['30'].inputs), 'node 30 bỏ image_2..image_10 từ node bypassed')
assert(!keys1.includes('60') && !keys1.includes('61'), 'MarkdownNote 60-61 (không link) loại khỏi payload')
assert(JSON.stringify(c1.excludedNodeIds) === JSON.stringify([12,13,14,15,16,17,42,43,44,45,46,47,48,49,50,60,61]), 'excludedNodeIds đủ 17 node: ' + c1.excludedNodeIds.join(','))
// v0.1.2 (30/11 tối): map widget lệch khi input đã link vẫn giữ giá trị
// trong widgets_values — node 24 ResolutionSelector widgets ['9:16…', 16,
// 32] dù megapixels đã link từ node 23: multiple phải là widgets[2] = 32,
// không phải widgets[1] = 16 (stale của megapixels). Bảng node 60: 3:4/16 MP
// = 3552x4736, 9:16/16 MP = 3072x5472, đều là bội của 32. LƯU Ý: ở 16 MP
// hai multiple cho cùng kích thước nên lỗi multiple một mình không giải
// thích được lỗi 400 nếu chạy 16 MP; ở Draft 1 MP (880x1184) và 8 MP
// (2512x3344) thì multiple=16 cho chiều rộng sai chuẩn 32 thật. Fix này
// khôi phục đúng giá trị workflow (bắt buộc), nhưng không khẳng định là
// nguyên nhân duy nhất — log đủ node_errors (FIX 2) mới chỉ đúng nguyên
// nhân nếu sau fix vẫn lỗi.
assert(c1.api['24'].inputs.multiple === 32, 'node 24 multiple=32 (không phải 16 stale của megapixels)')
assert(c1.api['24'].inputs.aspect_ratio === '9:16 (Portrait Widescreen)', 'node 24 giữ tỉ lệ workflow 9:16')
assert(JSON.stringify(c1.api['24'].inputs.megapixels) === '["23",0]', 'node 24 megapixels vẫn link ["23",0] từ node 23')
// Fix 21:27 (30/11 tối): link origin id PHẢI là string — định dạng API của
// ComfyUI dùng id chuỗi (frontend: ExecutionId = string). App ghi số (41)
// khiến server KeyError trong validate_inputs (execution.py: prompt[o_id]
// không ép kiểu) -> HTTP 400 "Exception when validating node: 33" / "…: 18"
// cho MỌI submit (cả khi đã upload đúng ảnh 000_19.png), vì 2 output node
// SaveImage 34 <- [33,0] và PreviewAny 19 <- [18,0] đều raise ở link đầu
// tiên. Manual trong UI chạy được vì UI ghi ["33",0] / ["18",0].
assert(JSON.stringify(c1.api['34'].inputs.images) === '["33",0]', 'node 34 images link ["33",0] (đúng case lỗi 33 của Hung)')
assert(JSON.stringify(c1.api['19'].inputs.source) === '["18",0]', 'node 19 source link ["18",0] (đúng case lỗi 18 của Hung)')
const allLinksString = Object.values(c1.api).every((n) =>
  Object.values(n.inputs).every((v) => !(Array.isArray(v) && v.length === 2) || typeof v[0] === 'string')
)
assert(allLinksString, 'mọi link trong payload có origin id dạng string (["41",0], không phải [41,0])')
assert(JSON.stringify(c1.widgetMap['24']) === JSON.stringify({ 0: 'aspect_ratio', 2: 'multiple' }), 'widgetMap[24] = {0: aspect_ratio, 2: multiple}')
assert(JSON.stringify(c1.widgetMap['18']) === JSON.stringify({}), 'node 18 map rỗng như cũ')
assert(JSON.stringify(c1.widgetMap['23']) === JSON.stringify({}), 'node 23 map rỗng như cũ')
assert(JSON.stringify(c1.widgetMap['30']) === JSON.stringify({}), 'node 30 map rỗng như cũ')
const d1 = detectOverrides(graph, c1, OI)
assert(d1.pictures && d1.pictures.length === 10 && d1.pictures[0].nodeId === 41 && d1.pictures[9].nodeId === 50, 'detect đủ 10 slot Picture (node 41..50)')
assert(d1.pictures[2].slot === 3 && d1.pictures[2].input === 'image', 'slot 3 -> node 43, input image')

// 2. Chọn 2 ảnh -> slot 1+2 (node 41 đã có sẵn, node 42 đưa trở lại)
const c2 = graphToApi(graph, OI, { includeNodeIds: new Set([42]) })
assert(c2.api['42'] && c2.api['42'].inputs.image === 'bacsi_00002_.png', 'include node 42 trở lại với ảnh workflow')
assert(!c2.api['43'], 'node 43 vẫn loại khi không chọn')
assert(JSON.stringify(c2.api['30'].inputs['images.image_2']) === '["42",0]', 'node 30 có lại image_2 từ node 42')
assert(!('images.image_3' in c2.api['30'].inputs), 'node 30 vẫn bỏ image_3 (node 43 chưa chọn)')
// override tên file như main.ts làm
c2.api['42'].inputs.image = 'upload_anh_moi.png'
assert(c2.api['42'].inputs.image === 'upload_anh_moi.png', 'override tên file slot 2 được')

// 3. Chọn đủ 10 ảnh
const c3 = graphToApi(graph, OI, { includeNodeIds: new Set([42,43,44,45,46,47,48,49,50]) })
assert(c3.excludedNodeIds.length === 8, 'chọn 10 ảnh: chỉ còn 8 node bị loại (6 muted + 2 note không link), không bypass slot nào')
assert(c3.api['50'] && c3.api['30'].inputs['images.image_10'], 'slot 10 chạy, node 30 có image_10')
// 4. Định dạng /object_info THẬT (lỗi node 24/37 tối 30/11/2026):
// - Combo trả kiểu chuỗi 'COMBO' thay vì mảng lựa chọn (BasicScheduler
//   scheduler, ResolutionSelector aspect_ratio).
// - ResolutionSelector giữ đúng thứ tự widgets_values: aspect_ratio,
//   megapixels, multiple (combo trả kiểu chuỗi 'COMBO').
// - RandomNoise spec thật CHỈ có noise_seed (control_after_generate là
//   option của seed, không phải input riêng) nhưng widgets_values có
//   thêm 'randomize' ngay sau seed: [736588900306622, 'randomize'].
// Converter phải cho đúng: scheduler='simple', steps=6, denoise=1;
// aspect_ratio='9:16…', multiple=32; noise_seed đúng, không lệch.
const OI_REAL = {
  ...OI,
  BasicScheduler: { input: { required: { model: ['MODEL', {}], scheduler: ['COMBO', { options: ['normal', 'karras', 'exponential', 'sgm_uniform', 'simple', 'ddim_uniform'] }], steps: ['INT', {}], denoise: ['FLOAT', {}] } } },
  ResolutionSelector: { input: { required: { aspect_ratio: ['COMBO', { options: ['9:16 (Portrait Widescreen)', '3:4 (Portrait Standard)', '1:1 (Square)'] }], megapixels: ['FLOAT', {}], multiple: ['INT', {}] } } },
  RandomNoise: { input: { required: { noise_seed: ['INT', {}] } } },
}
const c4 = graphToApi(graph, OI_REAL)
assert(c4.api['37'].inputs.scheduler === 'simple', 'node 37 (COMBO) scheduler=simple, không bị bỏ qua')
assert(c4.api['37'].inputs.steps === 6, 'node 37 steps=6, không nhận "simple"')
assert(c4.api['37'].inputs.denoise === 1, 'node 37 denoise=1, không nhận 6')
assert(c4.api['24'].inputs.aspect_ratio === '9:16 (Portrait Widescreen)', 'node 24 (COMBO) aspect_ratio=9:16, không bị mất')
assert(c4.api['24'].inputs.multiple === 32, 'node 24 multiple=32 với spec COMBO thật')
assert(JSON.stringify(c4.api['24'].inputs.megapixels) === '["23",0]', 'node 24 megapixels vẫn link ["23",0]')
assert(c4.api['35'].inputs.noise_seed === 736588900306622, 'node 35 noise_seed đúng, control_after_generate không làm lệch')
assert(!('control_after_generate' in (c4.api['35'].inputs || {})), 'node 35 không đưa control_after_generate vào payload')

// 5. Realism LoRA (node 62 LoraLoaderModelOnly giữa UNETLoader và
// CFGGuider/BasicScheduler): converter phải đưa node 62 vào payload với
// đúng dây model + widget (lora_name, strength_model), detectOverrides
// tìm được node + 2 input, override tắt/bật ghi đúng chỗ như main.ts.
// Spec theo dạng server thật (COMBO).
const OI_LORA = {
  ...OI_REAL,
  LoraLoaderModelOnly: { input: { required: { model: ['MODEL', {}], lora_name: ['COMBO', { options: ['minimax-h3-facial-realism-closeup-cp2000.safetensors', 'other-style-lora.safetensors'] }], strength_model: ['FLOAT', {}] } } },
}
const c5 = graphToApi(graph, OI_LORA)
assert(c5.api['62'] && c5.api['62'].class_type === 'LoraLoaderModelOnly', 'Realism: node 62 LoRA có trong payload')
assert(JSON.stringify(c5.api['62'].inputs.model) === '["1",0]', 'Realism: LoRA lấy model từ UNETLoader ["1",0]')
assert(JSON.stringify(c5.api['36'].inputs.model) === '["62",0]', 'Realism: CFGGuider lấy model qua LoRA ["62",0]')
assert(JSON.stringify(c5.api['37'].inputs.model) === '["62",0]', 'Realism: BasicScheduler lấy model qua LoRA ["62",0]')
assert(c5.api['62'].inputs.lora_name === 'minimax-h3-facial-realism-closeup-cp2000.safetensors', 'Realism: lora_name đúng file trong workflow')
assert(c5.api['62'].inputs.strength_model === 0.6, 'Realism: strength_model=0.6 từ workflow')
assert(!c5.excludedNodeIds.includes(62), 'Realism: node 62 không bị loại')
const d5 = detectOverrides(graph, c5, OI_LORA)
assert(d5.lora && d5.lora.nodeId === 62, 'Realism: detect node LoRA 62')
assert(d5.lora.nameInput === 'lora_name' && d5.lora.strengthInput === 'strength_model', 'Realism: detect đúng 2 input theo tên')
// Override như main.ts: tắt -> strength 0; bật -> file tự chọn + strength
c5.api['62'].inputs[d5.lora.strengthInput] = 0
assert(c5.api['62'].inputs.strength_model === 0, 'Realism: tắt ghi strength=0')
c5.api['62'].inputs[d5.lora.nameInput] = 'other-style-lora.safetensors'
c5.api['62'].inputs[d5.lora.strengthInput] = 0.45
assert(c5.api['62'].inputs.lora_name === 'other-style-lora.safetensors' && c5.api['62'].inputs.strength_model === 0.45, 'Realism: override file + strength đúng chỗ')
// loraOptionsFromObjectInfo: cả 2 dạng combo
assert(JSON.stringify(loraOptionsFromObjectInfo(OI_LORA)) === JSON.stringify(['minimax-h3-facial-realism-closeup-cp2000.safetensors', 'other-style-lora.safetensors']), 'Realism: đọc options dạng COMBO')
const OI_LORA2 = { LoraLoaderModelOnly: { input: { required: { lora_name: [['a.safetensors'], {}] } } } }
assert(JSON.stringify(loraOptionsFromObjectInfo(OI_LORA2)) === JSON.stringify(['a.safetensors']), 'Realism: đọc options dạng mảng cũ')
assert(JSON.stringify(loraOptionsFromObjectInfo({})) === JSON.stringify([]), 'Realism: không có spec -> mảng rỗng')

// v0.3.5 (02/12/2026): excludeNodeIds loại node đang bật theo yêu cầu —
// Picture 1 (node 41, ảnh mặc định IMG_0680.jpg) bị loại khi người dùng
// không chọn ảnh tham chiếu, để ảnh mặc định không lái bối cảnh.
const c6 = graphToApi(graph, OI, { excludeNodeIds: new Set([41]) })
assert(!Object.keys(c6.api).includes('41'), 'v0.3.5: exclude 41 -> Picture 1 vắng khỏi payload')
assert(!('images.image_1' in c6.api['30'].inputs), 'v0.3.5: node 30 bỏ images.image_1 khi Picture 1 bị loại')
assert(c6.excludedNodeIds.includes(41), 'v0.3.5: excludedNodeIds chứa 41')
// include thắng exclude (slot đã chọn ảnh thì giữ)
const c7 = graphToApi(graph, OI, { includeNodeIds: new Set([41]), excludeNodeIds: new Set([41]) })
assert(Object.keys(c7.api).includes('41'), 'v0.3.5: include thắng exclude — slot đã chọn vẫn giữ')
assert(JSON.stringify(c7.api['30'].inputs['images.image_1']) === '["41",0]', 'v0.3.5: node 30 giữ image_1 khi slot 1 được chọn')

// v0.3.5: ảnh tham chiếu trống — PNG hợp lệ, đơn sắc, không mang cảnh
const blank = makeBlankPng()
assert(blank[0] === 0x89 && blank[1] === 0x50 && blank[2] === 0x4e && blank[3] === 0x47, 'makeBlankPng: đúng chữ ký PNG')
assert(blank.readUInt32BE(16) === 512 && blank.readUInt32BE(20) === 512, 'makeBlankPng: IHDR 512x512')
assert(blank.length > 100 && blank.length < 20000, 'makeBlankPng: dung lượng hợp lý cho ảnh đơn sắc: ' + blank.length)

console.log('DONE')
