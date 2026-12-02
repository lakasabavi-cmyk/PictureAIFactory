// Kiểm chứng Realism LoRA: stub ComfyUI + app Electron đóng gói dưới Xvfb,
// điều khiển qua CDP. Luồng:
//  1. Form hiện Realism Bật + 0.60 (mặc định).
//  2. Submit job 1 -> payload node 62 strength 0.6 + đúng file Realism,
//     prompt có trigger "Facial Realism: ", guider/scheduler qua LoRA;
//     job ghi realismStrength 0.6, card hiện "Realism 0.60".
//  3. Tắt Realism -> job 2: strength 0, prompt không trigger.
//  4. Kéo slider 0.45 + bật lại -> job 3: strength 0.45, settings lưu 0.45.
//  5. Cài đặt -> Output setting: dropdown LoRA đủ file; chọn file khác,
//     lưu -> job 4 dùng file đó, prompt KHÔNG trigger (không phải Realism).
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..')
const VERIFY = __dirname
const HOME = '/tmp/xa3-home-realism'
const CDP_PORT = 9223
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
async function screenshot(name) {
  const r = await cdpSend('Page.captureScreenshot', { format: 'png' })
  const file = path.join(VERIFY, name)
  fs.writeFileSync(file, Buffer.from(r.data, 'base64'))
  console.log(`screenshot: ${file}`)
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
  const beforeIds = new Set(((await evalJs('window.electronAPI.refreshJobs()')) || []).map((j) => j.id))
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
    const j = (jobs || []).find((x) => !beforeIds.has(x.id))
    return j && j.status === 'done' && j.outputs && j.outputs.length > 0 ? j : null
  }, 45000, label)
  return job
}

async function main() {
  const stub = spawnLogged('node', [path.join(VERIFY, 'stub-comfy.cjs')], { cwd: ROOT }, 'stub-realism')
  await waitFor(async () => {
    const r = await fetch('http://127.0.0.1:8188/system_stats')
    return r.ok
  }, 15000, 'stub /system_stats')

  fs.rmSync(HOME, { recursive: true, force: true })
  fs.mkdirSync(HOME, { recursive: true })
  const electronBin = path.join(ROOT, 'release', 'linux-unpacked', 'xuong-anh-h3')
  const app = spawnLogged(
    'xvfb-run',
    ['-a', electronBin, '--remote-debugging-port=' + CDP_PORT, '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
    { cwd: ROOT, env: { ...process.env, HOME, ELECTRON_DISABLE_SANDBOX: '1' } },
    'app-realism'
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

    // 1. Realism mặc định Bật 0.60
    const r1 = await waitFor(async () => {
      const v = await evalJs(`(() => {
        const b = document.querySelector('#realism-toggle');
        const s = document.querySelector('#realism-strength');
        return b && s ? { btn: b.textContent.trim(), val: s.value, disabled: s.disabled } : null;
      })()`)
      return v && v.btn === 'Bật' ? v : null
    }, 30000, 'Realism toggle')
    check('Form: Realism mặc định Bật, strength 0.60', r1.val === '0.6' && r1.disabled === false, JSON.stringify(r1))
    await screenshot('08-realism-form.png')

    // 2. Job 1: Realism bật 0.6
    const job1 = await submitAndWait('a woman in a black evening gown beside a red sports car, editorial fashion photography', 'job 1 done')
    check('Job 1 xong, ghi realismStrength 0.6', job1.realismStrength === 0.6, `strength=${job1.realismStrength} lora=${job1.realismLora}`)
    const log1 = readPromptLog()
    const p1 = log1[log1.length - 1].prompt
    check('Payload job 1: node 62 strength_model=0.6', p1['62'] && p1['62'].inputs.strength_model === 0.6, JSON.stringify(p1['62'] && p1['62'].inputs))
    check('Payload job 1: node 62 đúng file Realism', p1['62'] && p1['62'].inputs.lora_name === 'minimax-h3-facial-realism-closeup-cp2000.safetensors', p1['62'] && p1['62'].inputs.lora_name)
    check('Payload job 1: guider + scheduler lấy model qua LoRA ["62",0]', JSON.stringify(p1['36'].inputs.model) === '["62",0]' && JSON.stringify(p1['37'].inputs.model) === '["62",0]')
    check('Payload job 1: prompt có trigger "Facial Realism: "', typeof p1['10'].inputs.value === 'string' && p1['10'].inputs.value.startsWith('Facial Realism: '), String(p1['10'].inputs.value).slice(0, 50))
    const cardOk = await waitFor(async () => {
      const t = await evalJs('document.body.innerText')
      return t && t.includes('Realism 0.60') ? true : null
    }, 15000, 'card Realism 0.60')
    check('Card job 1 hiện "Realism 0.60"', !!cardOk)

    // 3. Tắt Realism -> job 2 strength 0, không trigger
    await evalJs(`document.querySelector('#realism-toggle').click()`)
    await sleep(500)
    const job2 = await submitAndWait('a woman in a black evening gown beside a red sports car, editorial fashion photography', 'job 2 done')
    check('Job 2 (tắt Realism): ghi realismStrength 0', job2.realismStrength === 0, `strength=${job2.realismStrength}`)
    const log2 = readPromptLog()
    const p2 = log2[log2.length - 1].prompt
    check('Payload job 2: strength_model=0', p2['62'].inputs.strength_model === 0, JSON.stringify(p2['62'].inputs))
    check('Payload job 2: prompt KHÔNG trigger', !String(p2['10'].inputs.value).startsWith('Facial Realism:'), String(p2['10'].inputs.value).slice(0, 50))

    // 4. Bật lại + slider 0.45 -> job 3 + settings lưu 0.45
    await evalJs(`document.querySelector('#realism-toggle').click()`)
    await sleep(300)
    await evalJs(`(() => {
      const s = document.querySelector('#realism-strength');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(s, '0.45');
      s.dispatchEvent(new Event('input', { bubbles: true }));
      s.dispatchEvent(new Event('change', { bubbles: true }));
      s.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      return s.value;
    })()`)
    await sleep(800)
    const savedStrength = await waitFor(async () => {
      const s = await evalJs('window.electronAPI.getSettings()')
      return s && s.realismStrength === 0.45 && s.realismEnabled === true ? s : null
    }, 15000, 'settings realism 0.45')
    check('Slider 0.45 lưu vào Cài đặt (realismStrength=0.45, enabled=true)', !!savedStrength)
    const job3 = await submitAndWait('a woman in a black evening gown beside a red sports car, editorial fashion photography', 'job 3 done')
    const log3 = readPromptLog()
    const p3 = log3[log3.length - 1].prompt
    check('Payload job 3: strength_model=0.45', p3['62'].inputs.strength_model === 0.45, JSON.stringify(p3['62'].inputs))
    check('Job 3 ghi realismStrength 0.45', job3.realismStrength === 0.45)

    // 5. Cài đặt -> Output setting: dropdown LoRA + chọn file khác
    await evalJs(`(() => {
      const b = [...document.querySelectorAll('button')].find(b => (b.title || '').includes('Cài đặt') || b.textContent.trim() === 'Cài đặt');
      if (!b) throw new Error('settings button not found');
      b.click();
      return true;
    })()`)
    await sleep(800)
    await evalJs(`(() => {
      const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Output setting');
      if (!b) throw new Error('Output setting menu not found');
      b.click();
      return true;
    })()`)
    const loraOpts = await waitFor(async () => {
      const v = await evalJs(`(() => {
        const sel = document.querySelector('#realismLora');
        return sel ? [...sel.options].map(o => o.value) : null;
      })()`)
      return v && v.length >= 3 ? v : null
    }, 15000, 'LoRA dropdown')
    check('Cài đặt: dropdown File LoRA đủ (Tự chọn + 2 file stub)', loraOpts.includes('minimax-h3-facial-realism-closeup-cp2000.safetensors') && loraOpts.includes('other-style-lora.safetensors'), loraOpts.join(' | '))
    await screenshot('09-realism-settings.png')
    await evalJs(`(() => {
      const sel = document.querySelector('#realismLora');
      sel.value = 'other-style-lora.safetensors';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      const save = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Lưu cài đặt');
      if (!save) throw new Error('save button not found');
      save.click();
      return true;
    })()`)
    await sleep(800)
    const savedLora = await evalJs('window.electronAPI.getSettings()')
    check('Cài đặt: lưu file LoRA đã chọn', savedLora.realismLora === 'other-style-lora.safetensors', savedLora.realismLora)
    // Quay lại Xưởng tạo ảnh, submit job 4
    await evalJs(`(() => {
      const b = [...document.querySelectorAll('button')].find(b => (b.title || '').includes('Trang chủ') || b.textContent.trim() === 'Xưởng tạo ảnh');
      if (!b) throw new Error('home button not found');
      b.click();
      return true;
    })()`)
    await sleep(800)
    const job4 = await submitAndWait('a woman in a black evening gown beside a red sports car, editorial fashion photography', 'job 4 done')
    const log4 = readPromptLog()
    const p4 = log4[log4.length - 1].prompt
    check('Payload job 4: dùng file LoRA đã chọn trong Cài đặt', p4['62'].inputs.lora_name === 'other-style-lora.safetensors', p4['62'].inputs.lora_name)
    check('Payload job 4: file không phải Realism -> prompt KHÔNG trigger', !String(p4['10'].inputs.value).startsWith('Facial Realism:'), String(p4['10'].inputs.value).slice(0, 50))
    check('Job 4 ghi realismLora đúng file', job4.realismLora === 'other-style-lora.safetensors', job4.realismLora)
  } finally {
    try { app.kill() } catch {}
    try { stub.kill() } catch {}
  }
  const failed = RESULTS.filter((r) => !r.ok)
  console.log(`\n== KẾT QUẢ: ${RESULTS.length - failed.length}/${RESULTS.length} PASS ==`)
  // Thoát cứng: pipe của xvfb-run/Electron con giữ event loop sống dù đã kill.
  process.exit(failed.length ? 1 : 0)
}

main().catch((e) => {
  console.error('DRIVE ERROR:', e.message)
  process.exit(1)
})
