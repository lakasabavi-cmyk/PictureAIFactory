// Test đường Qwen cho Phục hồi ảnh cũ (v0.3.0, 02/12/2026):
//  - qwenSizeFor: ~1MP, bội 16, chỉ thu nhỏ.
//  - resolveQwenModels: chọn đúng model, thiếu node/model → QwenUnavailableError.
//  - buildQwenApiPrompt: đồ thị 10 node đường thật của workflow Hung
//    (không nhánh PE), link khớp, vá đúng prompt/seed/cỡ/tên file.
//  - submitQwen với ComfyUI giả lập: bắt payload /prompt kiểm chứng,
//    node_errors → QwenUnavailableError (để rơi về H3).
// Chạy: node verify/test-qwen-restore.mjs
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tmp = path.join(root, 'verify', '.tmp', 'qwen-test')
fs.rmSync(tmp, { recursive: true, force: true })
fs.mkdirSync(tmp, { recursive: true })
process.env.EDIT_TEST_TMP = tmp

execFileSync(
  'npx',
  [
    'esbuild',
    'verify/entry.ts',
    '--bundle',
    '--platform=node',
    '--format=cjs',
    '--external:ffmpeg-static',
    '--external:onnxruntime-node',
    '--alias:electron=./verify/electron-stub.cjs',
    '--outfile=verify/.tmp/engines.cjs',
  ],
  { cwd: root, stdio: 'inherit' }
)
const require = createRequire(import.meta.url)
const E = require('./.tmp/engines.cjs')

let failures = 0
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
  if (!cond) failures++
}

// ---- qwenSizeFor ----
const s1 = E.qwenSizeFor(4000, 3000)
check('4000x3000 → ~1MP bội 16', s1.width % 16 === 0 && s1.height % 16 === 0 && s1.width * s1.height <= 1_100_000 && s1.width * s1.height >= 900_000, `${s1.width}x${s1.height}`)
const s2 = E.qwenSizeFor(800, 600)
check('800x600 giữ cỡ (chỉ làm tròn bội 16)', s2.width === 800 && s2.height === 608, `${s2.width}x${s2.height}`)
const s3 = E.qwenSizeFor(1024, 1024)
check('1024x1024 giữ nguyên', s3.width === 1024 && s3.height === 1024)
const s4 = E.qwenSizeFor(6000, 1000)
check('6000x1000 (toàn cảnh) → ~1MP giữ tỉ lệ', Math.abs(s4.width / s4.height - 6) < 0.15 && s4.width * s4.height <= 1_100_000, `${s4.width}x${s4.height}`)

// ---- object_info giả lập ----
function combo(list) {
  return [list, {}]
}
function fakeObjectInfo({ withCache = true, unets, clips, vaes, drop = [] } = {}) {
  const info = {
    UNETLoader: { input: { required: { unet_name: combo(unets ?? ['qwen_image_2.1_int8_convrot.safetensors', 'flux1-dev.safetensors']) } } },
    CLIPLoader: { input: { required: { clip_name: combo(clips ?? ['qwen3vl_8b_int8_convrot.safetensors', 'clip_l.safetensors']) } } },
    VAELoader: { input: { required: { vae_name: combo(vaes ?? ['qwen_image_2.1_vae_bf16.safetensors', 'ae.safetensors']) } } },
    LoadImage: { input: { required: { image: combo(['a.png']) } } },
    TextEncodeQwenImage21: { input: { required: {} } },
    EmptyLatentImage: { input: { required: {} } },
    KSampler: { input: { required: {} } },
    VAEDecode: { input: { required: {} } },
    SaveImage: { input: { required: {} } },
  }
  if (withCache) info['QwenImage21Cache'] = { input: { required: {} } }
  for (const d of drop) delete info[d]
  return info
}

const m1 = E.resolveQwenModels(fakeObjectInfo())
check('chọn đúng 3 model của workflow Hung', m1.unet === 'qwen_image_2.1_int8_convrot.safetensors' && m1.clip === 'qwen3vl_8b_int8_convrot.safetensors' && m1.vae === 'qwen_image_2.1_vae_bf16.safetensors' && m1.hasCache === true)
const m2 = E.resolveQwenModels(fakeObjectInfo({ withCache: false, unets: ['my_qwen_image_2.1_fp8.safetensors'] }))
check('thiếu Cache vẫn chạy, UNET chọn theo mẫu tên', m2.hasCache === false && m2.unet === 'my_qwen_image_2.1_fp8.safetensors')
let threw = ''
try {
  E.resolveQwenModels(fakeObjectInfo({ drop: ['TextEncodeQwenImage21'] }))
} catch (e) {
  threw = e.message
}
check('thiếu node TextEncodeQwenImage21 → QwenUnavailableError', /thiếu node/.test(threw), threw)
threw = ''
try {
  E.resolveQwenModels(fakeObjectInfo({ unets: ['flux1-dev.safetensors'] }))
} catch (e) {
  threw = e.message
}
check('thiếu UNET Qwen → QwenUnavailableError', /chưa có model/.test(threw), threw)

// ---- buildQwenApiPrompt ----
const api = E.buildQwenApiPrompt({
  models: m1,
  imageFilename: 'old-photo.png',
  prompt: 'Restore this old damaged photograph',
  width: 1152,
  height: 864,
  seed: 12345,
  savePrefix: 'xuong-anh/qwen-restore-old',
})
const types = Object.values(api).map((n) => n.class_type)
check('đồ thị 10 node đường thật, không nhánh PE', Object.keys(api).length === 10 && !types.includes('TextGenerate') && !types.includes('BatchImagesNode'))
let linksOk = true
for (const node of Object.values(api)) {
  for (const v of Object.values(node.inputs)) {
    if (Array.isArray(v) && typeof v[0] === 'string' && typeof v[1] === 'number') {
      if (!api[v[0]]) linksOk = false
    }
  }
}
check('mọi link trỏ tới node có thật', linksOk)
check('vá đúng prompt/cỡ/seed/tên file', api['5'].inputs.prompt === 'Restore this old damaged photograph' && api['6'].inputs.width === 1152 && api['6'].inputs.height === 864 && api['8'].inputs.seed === 12345 && api['4'].inputs.image === 'old-photo.png' && api['5'].inputs['images.image_1'][0] === '4')
check('KSampler đúng thông số workflow gốc (25 bước, cfg 1, euler/simple)', api['8'].inputs.steps === 25 && api['8'].inputs.cfg === 1 && api['8'].inputs.sampler_name === 'euler' && api['8'].inputs.scheduler === 'simple' && api['8'].inputs.denoise === 1)
const apiNoCache = E.buildQwenApiPrompt({ models: m2, imageFilename: 'x.png', prompt: 'p', width: 512, height: 512, seed: 1, savePrefix: 'q' })
check('không Cache: KSampler nối thẳng UNET', apiNoCache['8'].inputs.model[0] === '1' && !apiNoCache['7'])

// ---- submitQwen với ComfyUI giả lập ----
let promptBody = null
let nodeErrorsMode = false
const server = http.createServer((req, res) => {
  const url = req.url || ''
  if (url.startsWith('/object_info')) {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(fakeObjectInfo()))
  } else if (url.startsWith('/upload/image')) {
    req.resume()
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ name: 'uploaded-old.png', subfolder: '', type: 'input' }))
    })
  } else if (url.startsWith('/prompt')) {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      promptBody = JSON.parse(Buffer.concat(chunks).toString())
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({
        prompt_id: 'test-prompt-1',
        node_errors: nodeErrorsMode ? { '5': { errors: [{ message: 'bad input' }] } } : {},
      }))
    })
  } else {
    res.writeHead(404)
    res.end()
  }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const comfyUrl = `http://127.0.0.1:${server.address().port}`
try {
  const out = await E.submitQwen(comfyUrl, {
    imageName: 'old.png',
    imageData: Buffer.from('fake-png-bytes'),
    prompt: 'Restore this old damaged photograph',
    width: 1152,
    height: 864,
    savePrefix: 'xuong-anh/qwen-restore-old',
    clientId: 'test-client',
  })
  check('submitQwen trả promptId + tên file đã upload', out.promptId === 'test-prompt-1' && out.filename === 'uploaded-old.png')
  const sent = promptBody?.prompt ?? {}
  check('payload /prompt: LoadImage dùng tên file server trả, prompt + cỡ đúng', sent['4']?.inputs?.image === 'uploaded-old.png' && sent['5']?.inputs?.prompt === 'Restore this old damaged photograph' && sent['6']?.inputs?.width === 1152 && sent['10']?.inputs?.filename_prefix === 'xuong-anh/qwen-restore-old')
  nodeErrorsMode = true
  threw = ''
  try {
    await E.submitQwen(comfyUrl, {
      imageName: 'old.png',
      imageData: Buffer.from('x'),
      prompt: 'p',
      width: 512,
      height: 512,
      savePrefix: 'q',
      clientId: 'test-client',
    })
  } catch (e) {
    threw = e.constructor.name + ': ' + e.message
  }
  check('node_errors → QwenUnavailableError (rơi về H3)', threw.startsWith('QwenUnavailableError'), threw.slice(0, 80))
} finally {
  server.close()
}

console.log(failures === 0 ? '\nTẤT CẢ PASS' : `\n${failures} mục FAIL`)
process.exit(failures === 0 ? 0 : 1)
