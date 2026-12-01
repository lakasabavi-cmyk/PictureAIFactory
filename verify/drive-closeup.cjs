// Kiểm chứng tự gắn ảnh close-up: stub ComfyUI + app đóng gói dưới Xvfb.
// Luồng (submit qua IPC cho chắc, UI chỉ kiểm tra mục Cài đặt):
//  1. Kho có 2 ảnh -> submit prompt "full body" không ảnh tham chiếu:
//     Picture 1 = ảnh kho đã upload, job.autoReference = true.
//  2. Prompt không có full body -> Picture 1 giữ ảnh mặc định workflow.
//  3. Prompt full body CÓ ảnh người dùng chọn -> ảnh người dùng thắng.
//  4. Prompt tiếng Việt "toàn thân" -> vẫn tự gắn.
//  5. Tắt autoCloseupRef -> full body không ảnh -> mặc định workflow.
//  6. Cài đặt -> Output setting hiện mục Kho ảnh close-up + số ảnh.
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..')
const VERIFY = __dirname
const HOME = '/tmp/xa3-home-closeup'
const POOL = '/tmp/xa3-pool'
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
async function submitIpc(req, label) {
  const res = await evalJs(
    `window.electronAPI.submit(${JSON.stringify(req)})`
  )
  const id = res.jobs[0].id
  const job = await waitFor(async () => {
    const jobs = await evalJs('window.electronAPI.refreshJobs()')
    const j = (jobs || []).find((x) => x.id === id)
    return j && j.status === 'done' ? j : null
  }, 45000, label)
  return job
}
const baseReq = {
  seed: null,
  aspect: '3:4 (Portrait Standard)',
  quantity: 1,
  style: 'Realistic',
  topic: 'Chân dung',
  size: 16,
}

async function main() {
  // Kho: 2 ảnh close-up mẫu
  fs.rmSync(POOL, { recursive: true, force: true })
  fs.mkdirSync(POOL, { recursive: true })
  const sample = fs.readFileSync(path.join(VERIFY, 'sample.png'))
  fs.writeFileSync(path.join(POOL, 'pool-a.png'), sample)
  fs.writeFileSync(path.join(POOL, 'pool-b.png'), sample)

  const stub = spawnLogged('node', [path.join(VERIFY, 'stub-comfy.cjs')], { cwd: ROOT }, 'stub-closeup')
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
    'app-closeup'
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
      return t && t.includes('Xưởng Ảnh H3') ? true : null
    }, 30000, 'header')

    await evalJs(
      `window.electronAPI.updateSettings({ closeupPoolDir: ${JSON.stringify(POOL)}, autoCloseupRef: true })`
    )
    const info = await evalJs('window.electronAPI.closeupPoolInfo()')
    check('Kho đọc được 2 ảnh', info.files.length === 2 && info.dir === POOL, JSON.stringify(info))

    // 1. Full body, không ảnh tham chiếu -> tự gắn từ kho
    const job1 = await submitIpc(
      { ...baseReq, prompt: 'full body shot of a woman in a black gown beside a red sports car, editorial fashion photography' },
      'job 1 done'
    )
    const p1 = readPromptLog().at(-1).prompt
    check('Job 1: Picture 1 = ảnh kho đã upload', /^pool-[ab]_/.test(String(p1['41'].inputs.image)), p1['41'].inputs.image)
    check('Job 1: ghi autoReference + pictures slot 1', job1.autoReference === true && job1.pictures?.[0]?.slot === 1 && /^pool-[ab]_/.test(job1.pictures[0].filename), JSON.stringify(job1.pictures))

    // 2. Không full body -> mặc định workflow
    const job2 = await submitIpc(
      { ...baseReq, prompt: 'a red bicycle leaning on a stone wall at golden hour' },
      'job 2 done'
    )
    const p2 = readPromptLog().at(-1).prompt
    check('Job 2: prompt thường -> Picture 1 mặc định IMG_0680.jpg', p2['41'].inputs.image === 'IMG_0680.jpg', p2['41'].inputs.image)
    check('Job 2: không autoReference', !job2.autoReference)

    // 3. Full body + ảnh người dùng -> ảnh người dùng thắng
    const userB64 = sample.toString('base64')
    const job3 = await submitIpc(
      {
        ...baseReq,
        prompt: 'full-body portrait of a woman in a white dress in a garden',
        pictures: [{ slot: 1, filename: 'user-ref.png', dataBase64: userB64 }],
      },
      'job 3 done'
    )
    const p3 = readPromptLog().at(-1).prompt
    check('Job 3: ảnh người dùng thắng kho', /^user-ref_/.test(String(p3['41'].inputs.image)), p3['41'].inputs.image)
    check('Job 3: không autoReference', !job3.autoReference)

    // 4. Tiếng Việt "toàn thân" -> tự gắn
    const job4 = await submitIpc(
      { ...baseReq, prompt: 'ảnh toàn thân cô gái mặc váy đen bên xe thể thao đỏ' },
      'job 4 done'
    )
    const p4 = readPromptLog().at(-1).prompt
    check('Job 4: "toàn thân" -> tự gắn ảnh kho', /^pool-[ab]_/.test(String(p4['41'].inputs.image)) && job4.autoReference === true, p4['41'].inputs.image)

    // 5. Tắt autoCloseupRef -> không tự gắn
    await evalJs('window.electronAPI.updateSettings({ autoCloseupRef: false })')
    const job5 = await submitIpc(
      { ...baseReq, prompt: 'full body shot of a woman in a silver gown on a runway' },
      'job 5 done'
    )
    const p5 = readPromptLog().at(-1).prompt
    check('Job 5: tắt tự gắn -> Picture 1 mặc định', p5['41'].inputs.image === 'IMG_0680.jpg' && !job5.autoReference, p5['41'].inputs.image)
    await evalJs('window.electronAPI.updateSettings({ autoCloseupRef: true })')

    // 5b. Full body động vật -> KHÔNG gắn tham chiếu người
    const job6 = await submitIpc(
      { ...baseReq, prompt: 'full body shot of a horse galloping on a beach at sunset' },
      'job 6 done'
    )
    const p6 = readPromptLog().at(-1).prompt
    check('Job 6: full body ngựa -> không gắn ảnh người', p6['41'].inputs.image === 'IMG_0680.jpg' && !job6.autoReference, p6['41'].inputs.image)
    const job7 = await submitIpc(
      { ...baseReq, prompt: 'full body shot of a woman walking her dog in a park, morning light' },
      'job 7 done'
    )
    const p7 = readPromptLog().at(-1).prompt
    check('Job 7: người dắt chó -> vẫn gắn (người là chủ thể)', /^pool-[ab]_/.test(String(p7['41'].inputs.image)) && job7.autoReference === true, p7['41'].inputs.image)
    const job8 = await submitIpc(
      { ...baseReq, prompt: 'ảnh toàn thân một chú chó lông vàng chạy trên cỏ' },
      'job 8 done'
    )
    const p8 = readPromptLog().at(-1).prompt
    check('Job 8: toàn thân chó (tiếng Việt) -> không gắn', p8['41'].inputs.image === 'IMG_0680.jpg' && !job8.autoReference, p8['41'].inputs.image)
    const job9 = await submitIpc(
      { ...baseReq, topic: 'Sản phẩm', prompt: 'full body shot of a perfume bottle on a marble pedestal, studio light' },
      'job 9 done'
    )
    const p9 = readPromptLog().at(-1).prompt
    check('Job 9: chủ đề Sản phẩm, không người -> không gắn', p9['41'].inputs.image === 'IMG_0680.jpg' && !job9.autoReference, p9['41'].inputs.image)

    // 5c. Cảnh báo 16MP: full body người + kích thước < 16MP -> hiện
    // thông báo; bấm "Đặt 16MP" -> hết cảnh báo; full body ngựa -> không
    // cảnh báo; submit khi đang cảnh báo -> toast đúng câu thông báo.
    const NOTICE = 'Để tạo ảnh fullbody rõ nét bắt buộc phải thiết lập kích thước 16MP'
    const setSize = async (v) =>
      evalJs(`(() => {
        const sel = document.querySelector('#sizeChoice');
        sel.value = '${v}';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        return sel.value;
      })()`)
    const setPrompt = async (t) =>
      evalJs(`(() => {
        const ta = [...document.querySelectorAll('textarea')].find(t => (t.placeholder || '').includes('Nhập prompt đầy đủ'));
        const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
        setter.call(ta, ${JSON.stringify(t)});
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      })()`)
    await setSize('4')
    await setPrompt('full body shot of a woman in a black gown beside a red sports car')
    const bannerOk = await waitFor(async () => {
      const t = await evalJs('document.body.innerText')
      return t && t.includes(NOTICE) ? true : null
    }, 15000, 'banner 16MP')
    check('Cảnh báo 16MP hiện khi full body người + 4MP', !!bannerOk)
    await screenshot('11-fullbody-16mp-notice.png')
    await evalJs(`(() => {
      const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Đặt 16MP');
      if (!b) throw new Error('Đặt 16MP button not found');
      b.click();
      return true;
    })()`)
    const afterFix = await waitFor(async () => {
      const v = await evalJs(`(() => {
        const sel = document.querySelector('#sizeChoice');
        return { size: sel.value, banner: document.body.innerText.includes('${NOTICE}') };
      })()`)
      return v && v.size === '16' && !v.banner ? v : null
    }, 15000, 'Đặt 16MP')
    check('Bấm "Đặt 16MP": kích thước về 16, cảnh báo biến mất', !!afterFix)
    await setSize('4')
    await setPrompt('full body shot of a horse galloping on a beach')
    await sleep(600)
    const noBanner = await evalJs(`document.body.innerText.includes('${NOTICE}')`)
    check('Full body ngựa + 4MP: không cảnh báo', noBanner === false)
    await setPrompt('full body shot of a woman in a silver gown on a runway')
    await evalJs(`(() => {
      const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Tạo ảnh');
      if (!b) throw new Error('Tạo ảnh button not found');
      b.click();
      return true;
    })()`)
    const toastOk = await waitFor(async () => {
      const t = await evalJs('document.body.innerText')
      return t && t.includes(NOTICE) ? true : null
    }, 20000, 'toast 16MP')
    check('Submit khi đang cảnh báo: toast hiện đúng câu thông báo', !!toastOk)
    await waitFor(async () => {
      const jobs = await evalJs('window.electronAPI.refreshJobs()')
      const j = jobs && jobs[0]
      return j && j.status === 'done' ? j : null
    }, 45000, 'job UI done')
    await setSize('16')

    // 6. UI Cài đặt: mục Kho ảnh close-up + số ảnh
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
    const uiOk = await waitFor(async () => {
      const t = await evalJs('document.body.innerText')
      return t && t.includes('Kho ảnh close-up') && t.includes('Kho hiện có 2 ảnh') ? true : null
    }, 15000, 'mục Kho ảnh close-up')
    check('Cài đặt: mục Kho ảnh close-up hiện đúng số ảnh (2)', !!uiOk)
    await screenshot('10-closeup-settings.png')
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
