// Kiểm chứng v0.3.5 (02/12/2026): không chọn ảnh Picture 1 thì node
// Picture 1 (41) bị loại khỏi payload — ảnh mặc định workflow
// (IMG_0680.jpg, ảnh nhà Hung) không còn lái bối cảnh. Khi kho close-up
// có ảnh và prompt full body người, app gắn ảnh kho vào Picture 1 như cũ.
// Luồng: stub ComfyUI + app đóng gói dưới Xvfb, điều khiển qua CDP.
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..')
const VERIFY = __dirname
const HOME = '/tmp/xa3-home-picture1'
const OUT = path.join(HOME, 'out')
const CDP_PORT = 9224
const RESULTS = []

function check(name, ok, detail = '') {
  RESULTS.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now()
  let lastErr = ''
  while (Date.now() - t0 < timeoutMs) {
    try {
      const v = await fn()
      if (v) return v
    } catch (e) {
      lastErr = String(e && e.message ? e.message : e)
    }
    await sleep(500)
  }
  throw new Error(`timeout waiting for ${label}: ${lastErr}`)
}
function spawnLogged(cmd, args, opts, tag) {
  const logFile = path.join(VERIFY, `${tag}.log`)
  const stream = fs.createWriteStream(logFile, { flags: 'w' })
  const p = spawn(cmd, args, { ...opts, stdio: ['ignore', 'pipe', 'pipe'] })
  p.stdout.on('data', (d) => stream.write(d))
  p.stderr.on('data', (d) => stream.write(d))
  return p
}

let ws
let msgId = 0
const pending = new Map()
function cdpSend(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++msgId
    pending.set(id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params }))
    setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id)
        reject(new Error(`CDP timeout: ${method}`))
      }
    }, 30000)
  })
}
async function evalJs(expression) {
  const r = await cdpSend('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  })
  if (r.exceptionDetails) {
    throw new Error('evaluate failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 500))
  }
  return r.result.value
}
function readPromptLog() {
  return fs
    .readFileSync(path.join(VERIFY, 'prompt-log.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l))
}
async function submitAndWait(promptText, label) {
  await evalJs(`(() => {
    const ta = [...document.querySelectorAll('textarea')].find(t => (t.placeholder || '').includes('Nhập prompt đầy đủ'));
    if (!ta) throw new Error('prompt textarea not found');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
    setter.call(ta, ${JSON.stringify(promptText)});
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`)
  await evalJs(`(() => {
    const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Tạo ảnh');
    if (!b) throw new Error('Tạo ảnh button not found');
    b.click();
    return true;
  })()`)
  const job = await waitFor(async () => {
    const jobs = await evalJs('window.electronAPI.refreshJobs()')
    const j = jobs && jobs[0]
    return j && j.status === 'done' && j.outputs && j.outputs.length > 0 ? j : null
  }, 45000, label)
  return job
}

async function main() {
  const stub = spawnLogged('node', [path.join(VERIFY, 'stub-comfy.cjs')], { cwd: ROOT }, 'stub-picture1')
  await waitFor(async () => {
    const r = await fetch('http://127.0.0.1:8188/system_stats')
    return r.ok
  }, 15000, 'stub /system_stats')

  fs.rmSync(HOME, { recursive: true, force: true })
  fs.mkdirSync(OUT, { recursive: true })
  const electronBin = path.join(ROOT, 'release', 'linux-unpacked', 'xuong-anh-h3')
  const app = spawnLogged(
    'xvfb-run',
    ['-a', electronBin, '--remote-debugging-port=' + CDP_PORT, '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
    { cwd: ROOT, env: { ...process.env, HOME, ELECTRON_DISABLE_SANDBOX: '1' } },
    'app-picture1'
  )
  try {
    await waitFor(async () => {
      const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)
      return r.ok
    }, 60000, 'CDP /json/version')
    const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()
    const page = targets.find((t) => t.type === 'page')
    if (!page) throw new Error('no page target')
    ws = new WebSocket(page.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      ws.onopen = resolve
      ws.onerror = (e) => reject(new Error('ws error ' + JSON.stringify(e)))
    })
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data)
      if (m.id && pending.has(m.id)) {
        pending.get(m.id).resolve(m.result)
        pending.delete(m.id)
      }
    }
    await cdpSend('Runtime.enable')
    await cdpSend('Page.enable')
    await waitFor(async () => {
      const t = await evalJs('document.body.innerText')
      return t && t.includes('Xưởng tạo ảnh') ? true : null
    }, 30000, 'header')

    // outputDir cố định để kho close-up nằm ở OUT/closeup-pool (đang trống)
    await evalJs(`window.electronAPI.updateSettings({ outputDir: ${JSON.stringify(OUT)} })`)

    // 1. Không chọn Picture 1, kho trống -> payload KHÔNG có node 41
    const job1 = await submitAndWait(
      'a portrait image in Realistic style, an Asian female model standing next to a blue racing supercar on a professional track pit lane, photorealistic',
      'job 1 done'
    )
    check('Job 1 (không tham chiếu) xong', job1.status === 'done')
    const log1 = readPromptLog()
    const p1 = log1[log1.length - 1].prompt
    check('Payload job 1: có node 41 (Picture 1 = ảnh trống)', '41' in p1)
    check('Payload job 1: Picture 1 là blank-reference.png', /blank-reference/.test(String(p1['41'] && p1['41'].inputs.image)), p1['41'] && String(p1['41'].inputs.image))
    check('Payload job 1: node 30 giữ images.image_1 = ["41",0]', JSON.stringify(p1['30'].inputs['images.image_1']) === '["41",0]')
    check('Payload job 1: không còn IMG_0680.jpg ở đâu', !JSON.stringify(p1).includes('IMG_0680'))

    // 2. Thả 1 ảnh vào kho -> prompt full body người gắn ảnh kho vào Picture 1
    const poolDir = path.join(OUT, 'closeup-pool')
    fs.mkdirSync(poolDir, { recursive: true })
    fs.copyFileSync(path.join(VERIFY, 'sample.png'), path.join(poolDir, 'pool-face.png'))
    const job2 = await submitAndWait(
      'full body portrait of a young Asian woman in a white summer dress standing on a beach, editorial fashion photography',
      'job 2 done'
    )
    check('Job 2 (kho có ảnh) xong', job2.status === 'done')
    const log2 = readPromptLog()
    const p2 = log2[log2.length - 1].prompt
    check('Payload job 2: có node 41 (Picture 1 từ kho)', '41' in p2)
    check(
      'Payload job 2: Picture 1 là ảnh kho đã upload, không phải IMG_0680',
      p2['41'] && /pool-face/.test(String(p2['41'].inputs.image)),
      p2['41'] && String(p2['41'].inputs.image)
    )
    check('Payload job 2: node 30 giữ images.image_1 = ["41",0]', JSON.stringify(p2['30'].inputs['images.image_1']) === '["41",0]')


    // --- Đo thời gian batch (v0.3.5): 2 job cùng batchId qua API ---
    const batchId = 'drive-batch-' + Date.now()
    const okAspect = await evalJs(`document.getElementById('aspect')?.value || ''`)
    const mkReq = (i) => ({
      prompt: 'Facial Realism: editorial fashion photography, a woman in a studio, full body shot, photorealistic, 8k',
      seed: 7000 + i,
      aspect: okAspect,
      quantity: 1,
      batchId,
      batchIndex: i + 1,
      batchSize: 2,
      style: '',
      topic: '',
      size: 4,
      realism: { enabled: true, strength: 0.6 },
      pictures: [],
    })
    await evalJs(`window.electronAPI.submit(${JSON.stringify(mkReq(0))})`)
    await evalJs(`window.electronAPI.submit(${JSON.stringify(mkReq(1))})`)
    await waitFor(async () => {
      const js = await evalJs(`window.electronAPI.refreshJobs()`)
      const b = (js || []).filter((j) => j.batchId === batchId)
      return b.length === 2 && b.every((j) => j.status === 'done')
    }, 90000, 'batch 2 job xong')
    const bj = await evalJs(`window.electronAPI.refreshJobs()`)
    const batchJobs = (bj || []).filter((j) => j.batchId === batchId)
    check('Batch: 2 job cùng batchId, batchSize=2', batchJobs.length === 2 && batchJobs.every((j) => j.batchSize === 2))
    check('Batch: mỗi job có startedAt và doneAt > startedAt', batchJobs.every((j) => j.startedAt && j.doneAt > j.startedAt), JSON.stringify(batchJobs.map((j) => [j.startedAt, j.doneAt])))
    await sleep(2500)
    const pageText = await evalJs(`document.body.innerText`)
    check('Gallery: dòng tổng batch hiện', /Batch 2 ảnh/.test(pageText) && /render/.test(pageText))
    check('Gallery: card hiện vị trí #i/2', /#1\/2|#2\/2/.test(pageText))


    // --- Thương hiệu (v0.3.5): header chỉ còn icon + 2 tab, title LAFDEV ---
    const headerText2 = await evalJs(`document.querySelector('header')?.innerText || ''`)
    check('Header: không còn text Xưởng Ảnh H3', !headerText2.includes('Xưởng Ảnh H3'), headerText2.replace(/\n/g, ' | ').slice(0, 120))
    check('Header: có 2 tab Xưởng tạo ảnh + Xưởng chỉnh sửa', headerText2.includes('Xưởng tạo ảnh') && headerText2.includes('Xưởng chỉnh sửa'))
    const docTitle = await evalJs(`document.title`)
    check('Title: LAFDEV AI IMAGES TOOL (V1.0.0 Beta)', docTitle === 'LAFDEV AI IMAGES TOOL (V1.0.0 Beta)', docTitle)

    // 3. Cài đặt không còn mục Nguồn close-up của v0.3.4
    await evalJs(`(() => {
      const b = [...document.querySelectorAll('button')].find(b => (b.title || '').includes('Cài đặt') || b.textContent.trim() === 'Cài đặt');
      if (!b) throw new Error('settings button not found');
      b.click();
      return true;
    })()`)
    await sleep(800)
    const hasSource = await evalJs(`!!document.querySelector('#closeupSource')`)
    check('Cài đặt: không còn select Nguồn close-up (v0.3.4 đã gỡ)', hasSource === false)
  } finally {
    try { app.kill() } catch {}
    try { stub.kill() } catch {}
  }
  const failed = RESULTS.filter((r) => !r.ok)
  console.log(`\n== KẾT QUẢ: ${RESULTS.length - failed.length}/${RESULTS.length} PASS ==`)
  process.exit(failed.length ? 1 : 0)
}

main().catch((e) => {
  console.error('DRIVE ERROR:', e.message)
  process.exit(1)
})
