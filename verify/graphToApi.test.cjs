const { graphToApi, detectOverrides } = require('./comfy-test.cjs')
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
assert(c1.api['30'].inputs['images.image_1'] && JSON.stringify(c1.api['30'].inputs['images.image_1']) === '[41,0]', 'node 30 giữ image_1 từ node 41')
assert(!('images.image_2' in c1.api['30'].inputs) && !('images.image_10' in c1.api['30'].inputs), 'node 30 bỏ image_2..image_10 từ node bypassed')
assert(!keys1.includes('60') && !keys1.includes('61'), 'MarkdownNote 60-61 (không link) loại khỏi payload')
assert(JSON.stringify(c1.excludedNodeIds) === JSON.stringify([12,13,14,15,16,17,42,43,44,45,46,47,48,49,50,60,61]), 'excludedNodeIds đủ 17 node: ' + c1.excludedNodeIds.join(','))
const d1 = detectOverrides(graph, c1, OI)
assert(d1.pictures && d1.pictures.length === 10 && d1.pictures[0].nodeId === 41 && d1.pictures[9].nodeId === 50, 'detect đủ 10 slot Picture (node 41..50)')
assert(d1.pictures[2].slot === 3 && d1.pictures[2].input === 'image', 'slot 3 -> node 43, input image')

// 2. Chọn 2 ảnh -> slot 1+2 (node 41 đã có sẵn, node 42 đưa trở lại)
const c2 = graphToApi(graph, OI, { includeNodeIds: new Set([42]) })
assert(c2.api['42'] && c2.api['42'].inputs.image === 'bacsi_00002_.png', 'include node 42 trở lại với ảnh workflow')
assert(!c2.api['43'], 'node 43 vẫn loại khi không chọn')
assert(JSON.stringify(c2.api['30'].inputs['images.image_2']) === '[42,0]', 'node 30 có lại image_2 từ node 42')
assert(!('images.image_3' in c2.api['30'].inputs), 'node 30 vẫn bỏ image_3 (node 43 chưa chọn)')
// override tên file như main.ts làm
c2.api['42'].inputs.image = 'upload_anh_moi.png'
assert(c2.api['42'].inputs.image === 'upload_anh_moi.png', 'override tên file slot 2 được')

// 3. Chọn đủ 10 ảnh
const c3 = graphToApi(graph, OI, { includeNodeIds: new Set([42,43,44,45,46,47,48,49,50]) })
assert(c3.excludedNodeIds.length === 8, 'chọn 10 ảnh: chỉ còn 8 node bị loại (6 muted + 2 note không link), không bypass slot nào')
assert(c3.api['50'] && c3.api['30'].inputs['images.image_10'], 'slot 10 chạy, node 30 có image_10')
console.log('DONE')
