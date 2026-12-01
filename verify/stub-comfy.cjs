// Stub ComfyUI tối thiểu để kiểm chứng Xưởng Ảnh H3 chạy thật.
// Endpoints: /system_stats, /queue, /history, /history/{id}, /object_info,
// POST /prompt (hoàn thành sau ~3s với 1 ảnh output), /view (PNG mẫu),
// POST /free, /interrupt, /queue {clear}, /upload/image.
// Mọi payload /prompt được ghi vào prompt-log.jsonl để kiểm tra override
// (node 10 prompt, 35 seed, 24 tỉ lệ, 20 kích thước True/False).
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')

const PORT = 8188
const DIR = __dirname
const LOG = path.join(DIR, 'prompt-log.jsonl')
const CALLS = path.join(DIR, 'calls.log')
fs.writeFileSync(LOG, '')
fs.writeFileSync(CALLS, '')

function logCall(line) {
  fs.appendFileSync(CALLS, `${new Date().toISOString()} ${line}\n`)
}

const RATIOS = [
  '16:9 (Widescreen)',
  '9:16 (Portrait Widescreen)',
  '1:1 (Square)',
  '3:4 (Portrait Standard)',
  '4:3 (Landscape Standard)',
  '2:3 (Portrait)',
  '3:2 (Landscape)',
]

// object_info: đủ cho các node type trong workflow thật (39 node).
// Chỉ cần đúng thứ tự widget cho 5 node override: PROMPT(10), Seed(35),
// Picture 1(41), ASPECT RATIO(24), 16 MP(20); các node khác chỉ cần
// spec hợp lệ để graphToApi không crash.
const OBJECT_INFO = {
  LoadImage: { input: { required: { image: [['IMG_0680.jpg', '01_Elena.png'], {}] } }, output: ['IMAGE'], output_name: ['IMAGE'] },
  PrimitiveStringMultiline: { input: { required: { value: ['STRING', { multiline: true }] } }, output: ['STRING'], output_name: ['STRING'] },
  CLIPLoader: { input: { required: { clip_name: [['clip.safetensors'], {}], type: [['stable_diffusion', 'flux'], {}], device: [['auto', 'cpu'], {}] } }, output: ['CLIP'], output_name: ['CLIP'] },
  PrimitiveBoolean: { input: { required: { value: ['BOOLEAN', { default: true }] } }, output: ['BOOLEAN'], output_name: ['BOOLEAN'] },
  ComfySwitchNode: { input: { required: { on_false: ['FLOAT', {}], on_true: ['FLOAT', {}], switch: ['BOOLEAN', {}] } }, output: ['FLOAT'], output_name: ['FLOAT'] },
  PrimitiveFloat: { input: { required: { value: ['FLOAT', { default: 0 }] } }, output: ['FLOAT'], output_name: ['FLOAT'] },
  MarkdownNote: { input: { required: {} }, output: [], output_name: [] },
  UNETLoader: { input: { required: { unet_name: [['model.safetensors'], {}], weight_dtype: [['default', 'fp16', 'bf16'], {}] } }, output: ['MODEL'], output_name: ['MODEL'] },
  VAELoader: { input: { required: { vae_name: [['vae.safetensors'], {}] } }, output: ['VAE'], output_name: ['VAE'] },
  StringReplace: { input: { required: { string: ['STRING', { multiline: true }], old: ['STRING', {}], new: ['STRING', {}] } }, output: ['STRING'], output_name: ['STRING'] },
  TextGenerateV2: { input: { required: { text: ['STRING', { multiline: true }] } }, output: ['STRING'], output_name: ['STRING'] },
  JsonExtractString: { input: { required: { json: ['STRING', { multiline: true }], key: ['STRING', {}] } }, output: ['STRING'], output_name: ['STRING'] },
  PreviewAny: { input: { required: { source: ['*', {}] } }, output: ['*'], output_name: ['*'] },
  ResolutionSelector: { input: { required: { aspect_ratio: [RATIOS, {}], megapixels: ['INT', { default: 16 }], multiple: ['INT', { default: 32 }] } }, output: ['INT', 'INT'], output_name: ['width', 'height'] },
  MiniMaxH3ImageConditioning: { input: { required: { image: ['IMAGE', {}] }, optional: { prompt: ['STRING', { multiline: true }] } }, output: ['CONDITIONING'], output_name: ['CONDITIONING'] },
  ConditioningZeroOut: { input: { required: { conditioning: ['CONDITIONING', {}] } }, output: ['CONDITIONING'], output_name: ['CONDITIONING'] },
  VAEDecodeTiled: { input: { required: { samples: ['LATENT', {}], vae: ['VAE', {}], tile_size: ['INT', {}], overlap: ['INT', {}], temporal_size: ['INT', {}], temporal_overlap: ['INT', {}] } }, output: ['IMAGE'], output_name: ['IMAGE'] },
  SaveImage: { input: { required: { images: ['IMAGE', {}], filename_prefix: ['STRING', {}] } }, output: [], output_name: [] },
  RandomNoise: { input: { required: { noise_seed: ['INT', {}], control_after_generate: [['fixed', 'increment', 'decrement', 'randomize'], {}] } }, output: ['NOISE'], output_name: ['NOISE'] },
  CFGGuider: { input: { required: { model: ['MODEL', {}], positive: ['CONDITIONING', {}], negative: ['CONDITIONING', {}], cfg: ['FLOAT', {}] } }, output: ['GUIDER'], output_name: ['GUIDER'] },
  BasicScheduler: { input: { required: { model: ['MODEL', {}], scheduler: [['normal', 'karras', 'exponential', 'sgm_uniform', 'simple', 'ddim_uniform'], {}], steps: ['INT', {}], denoise: ['FLOAT', {}] } }, output: ['SIGMAS'], output_name: ['SIGMAS'] },
  SamplerLCM: { input: { required: { eta: ['FLOAT', {}], s_noise: ['FLOAT', {}], lcm_extra: ['FLOAT', {}] } }, output: ['SAMPLER'], output_name: ['SAMPLER'] },
  SamplerCustomAdvanced: { input: { required: { noise: ['NOISE', {}], guider: ['GUIDER', {}], sampler: ['SAMPLER', {}], sigmas: ['SIGMAS', {}], latent_image: ['LATENT', {}] } }, output: ['LATENT', 'LATENT'], output_name: ['output', 'denoised_output'] },
  // Realism LoRA (node 62 trong workflow chuẩn)
  LoraLoaderModelOnly: { input: { required: { model: ['MODEL', {}], lora_name: [['minimax-h3-facial-realism-closeup-cp2000.safetensors', 'other-style-lora.safetensors'], {}], strength_model: ['FLOAT', {}] } }, output: ['MODEL'], output_name: ['MODEL'] },
}

let counter = 0
const running = new Map() // prompt_id -> { num, prompt, client_id }
const pending = new Map()
const history = {}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => resolve(Buffer.concat(chunks)))
  })
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://127.0.0.1:${PORT}`)
  const send = (code, obj, type = 'application/json') => {
    const body = type === 'application/json' ? JSON.stringify(obj) : obj
    res.writeHead(code, { 'Content-Type': type })
    res.end(body)
  }

  try {
    if (req.method === 'GET' && u.pathname === '/system_stats') {
      return send(200, {
        system: { os: 'posix', python_version: '3.12.0', embedded_python: false, comfyui_version: '0.3.0-stub' },
        devices: [{ name: 'Stub GPU (RTX 4070)', type: 'cuda', index: 0, vram_total: 8589934592, vram_free: 6442450944, torch_vram_total: 8589934592, torch_vram_free: 6442450944 }],
      })
    }
    if (req.method === 'GET' && u.pathname === '/queue') {
      const row = (m) => [...m.values()].map((v) => [v.num, v.id, v.prompt, { client_id: v.client_id }])
      return send(200, { queue_running: row(running), queue_pending: row(pending) })
    }
    if (req.method === 'GET' && u.pathname === '/history') {
      return send(200, history)
    }
    if (req.method === 'GET' && u.pathname.startsWith('/history/')) {
      const id = decodeURIComponent(u.pathname.slice('/history/'.length))
      return send(200, history[id] ? { [id]: history[id] } : {})
    }
    if (req.method === 'GET' && u.pathname === '/object_info') {
      return send(200, OBJECT_INFO)
    }
    if (req.method === 'GET' && u.pathname === '/view') {
      const png = fs.readFileSync(path.join(DIR, 'sample.png'))
      return send(200, png, 'image/png')
    }
    if (req.method === 'POST' && u.pathname === '/prompt') {
      const body = JSON.parse((await readBody(req)).toString('utf8'))
      counter += 1
      const id = `stub-prompt-${counter}`
      const entry = { id, num: counter, prompt: body.prompt, client_id: body.client_id }
      running.set(id, entry)
      fs.appendFileSync(LOG, JSON.stringify({ prompt_id: id, prompt: body.prompt, client_id: body.client_id }) + '\n')
      logCall(`POST /prompt -> ${id}`)
      setTimeout(() => {
        running.delete(id)
        history[id] = {
          prompt: body.prompt,
          outputs: { 34: { images: [{ filename: `stub_test_${String(counter).padStart(5, '0')}.png`, subfolder: '', type: 'output' }] } },
          status: { status_str: 'success', completed: true },
        }
        logCall(`completed ${id}`)
      }, 3000)
      return send(200, { prompt_id: id, number: counter, node_errors: {} })
    }
    if (req.method === 'POST' && u.pathname === '/free') {
      const body = (await readBody(req)).toString('utf8')
      logCall(`POST /free ${body}`)
      return send(200, {})
    }
    if (req.method === 'POST' && u.pathname === '/interrupt') {
      logCall('POST /interrupt')
      return send(200, {})
    }
    if (req.method === 'POST' && u.pathname === '/queue') {
      const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
      if (body.clear) { pending.clear(); running.clear() }
      logCall(`POST /queue ${JSON.stringify(body)}`)
      return send(200, {})
    }
    if (req.method === 'POST' && u.pathname === '/upload/image') {
      const buf = await readBody(req)
      const m = buf.toString('latin1').match(/filename="([^"]+)"/)
      const name = m ? m[1] : 'uploaded.png'
      logCall(`POST /upload/image -> ${name}`)
      return send(200, { name, subfolder: '', type: 'input' })
    }
    return send(404, { error: 'not found: ' + u.pathname })
  } catch (e) {
    console.error('stub error', e)
    return send(500, { error: String(e) })
  }
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`stub ComfyUI listening on http://127.0.0.1:${PORT}`)
})
