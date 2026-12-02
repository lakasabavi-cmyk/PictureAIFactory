// Kiểm chứng end-to-end: stub ComfyUI + app Electron thật dưới Xvfb,
// điều khiển qua CDP (WebSocket có sẵn của Node 24).
// Luồng: mở app -> dropdown kích thước hiện "16 MP — Full (Max)" (mặc định,
// đọc động từ file workflow mới, đủ 16 lựa chọn 1–16 MP) -> submit 1 job
// (node 20 = True, node 22 = 16) -> ảnh hiện gallery -> đổi sang Draft
// 1 MP, submit job 2 (node 20 = False, node 21 = 1) -> chọn 8 MP, submit
// job 2b (node 20 = True, node 22 = 8) -> bấm Tạo lại -> popup compare
// hiện -> Hủy. Bước 3c kiểm tra test case chuẩn của agent (Vintage +
// Kiến trúc + "ngôi nhà ngoại ô"). Bước 8 kiểm tra tính năng 9 (panel 10 ô
// ảnh tham chiếu, bypass theo số ảnh, Tạo lại dùng lại).
// Chụp 7 ảnh làm bằng chứng.
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..')
const VERIFY = __dirname
const HOME = '/tmp/xa3-home'
const CDP_PORT = 9222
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

// --- CDP client ---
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

async function main() {
  // 1. Stub ComfyUI
  const stub = spawnLogged('node', [path.join(VERIFY, 'stub-comfy.cjs')], { cwd: ROOT }, 'stub')
  await waitFor(async () => {
    const r = await fetch('http://127.0.0.1:8188/system_stats')
    return r.ok
  }, 15000, 'stub /system_stats')

  // 2. Electron PACKAGED dưới Xvfb (HOME riêng để jobs/settings không dính máy thật).
  // Chạy binary do electron-builder đóng gói (release/linux-unpacked) để
  // app.isPackaged=true -> load file://dist/app/index.html như bản release
  // thật. (Chạy `electron .` sẽ rơi vào dev mode localhost:5173 và ra trang
  // trắng; tự ghép resources/app hay app.asar tay cũng vẫn isPackaged=false.)
  fs.rmSync(HOME, { recursive: true, force: true })
  fs.mkdirSync(HOME, { recursive: true })
  const electronBin = path.join(ROOT, 'release', 'linux-unpacked', 'xuong-anh-h3')
  const app = spawnLogged(
    'xvfb-run',
    ['-a', electronBin, '--remote-debugging-port=' + CDP_PORT, '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
    { cwd: ROOT, env: { ...process.env, HOME, ELECTRON_DISABLE_SANDBOX: '1' } },
    'app'
  )
  try {
    await waitFor(async () => {
      const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)
      return r.ok
    }, 60000, 'CDP /json/version')

    const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()
    const page = targets.find((t) => t.type === 'page')
    if (!page) throw new Error('no page target: ' + JSON.stringify(targets).slice(0, 500))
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

    // 3. App render + detect node xong (nhãn động Full (16 MP))
    const headerText = await waitFor(
      async () => {
        const t = await evalJs('document.body.innerText')
        return t && t.includes('Xưởng tạo ảnh') ? t.slice(0, 400) : null
      },
      30000,
      'header Xưởng tạo ảnh'
    )
    check('App mở lên, header Xưởng tạo ảnh', true, headerText.replace(/\n/g, ' | ').slice(0, 160))
    // Header hiện VRAM đã dùng/tổng (tính từ torch_vram_total/free của stub
    // /system_stats: 8 GB tổng − 6 GB trống = 2 GB đã dùng) + slot nhiệt độ
    // GPU "—" (máy verify không có NVIDIA — đường này phải hiện "—" chứ
    // không crash, không làm hỏng các thông số khác).
    const headerSlots = await waitFor(async () => {
      const v = await evalJs(`(() => {
        const el = document.querySelector('[title="VRAM GPU (ComfyUI)"]');
        return el ? el.textContent : null;
      })()`)
      const g = await evalJs(`(() => {
        const el = document.querySelector('[title="Nhiệt độ GPU (nvidia-smi)"]');
        return el ? el.textContent : null;
      })()`)
      return v && v.includes('2.00 GB/8.00 GB') && g != null && g.includes('—')
        ? { v, g }
        : null
    }, 15000, 'header VRAM + GPU temp')
    check('Header hiện VRAM đã dùng/tổng (stub: 2.00 GB/8.00 GB) + nhiệt độ GPU "—" (không NVIDIA, không crash)', !!headerSlots, headerSlots ? `vram=${headerSlots.v} gpu=${headerSlots.g}` : '')
    const stubOk = await fetch('http://127.0.0.1:8188/system_stats').then((r) => r.ok).catch(() => false)
    check('Stub ComfyUI vẫn sống trước khi submit', stubOk)
    if (!stubOk) throw new Error('stub ComfyUI chết trước khi submit — xem verify/stub.log')
    await waitFor(async () => {
      const t = await evalJs('document.body.innerText')
      return t && t.includes('16 MP — Full (Max)') ? true : null
    }, 30000, 'dropdown 16 MP — Full (Max)')
    const sizeOpts = await evalJs(`(() => {
      const sel = document.querySelector('#sizeChoice');
      if (!sel) return null;
      return [...sel.options].map(o => o.value + '=' + o.textContent);
    })()`)
    check('Dropdown Kích thước ảnh đủ 16 lựa chọn 1–16 MP, 1 = Draft (nháp), 16 = Full (Max)', Array.isArray(sizeOpts) && sizeOpts.length === 16 && sizeOpts[0] === '1=1 MP — Draft (nháp)' && sizeOpts[15] === '16=16 MP — Full (Max)', (sizeOpts || []).join(' | '))
    const desc16 = await evalJs(`document.body.innerText.includes('Full tối đa 16 MP — chi tiết cao nhất')`)
    check('Mô tả dưới dropdown đổi theo lựa chọn: mặc định 16 MP hiện "Full tối đa 16 MP — chi tiết cao nhất…"', !!desc16)
    await screenshot('01-initial.png')

    // 3b. Hướng dẫn gửi cho agent (tính năng 3/4 + description):
    // chọn agent Gemini ở header, gõ ý tưởng -> preview brief hiện đủ
    // tên style + mô tả + hậu tố prompt của style Realistic.
    await evalJs(`(() => {
      const b = [...document.querySelectorAll('button')].find(b => (b.title || '').includes('Agent:'));
      if (!b) throw new Error('agent button not found');
      b.click();
      return true;
    })()`)
    await sleep(500)
    await evalJs(`(() => {
      const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Gemini');
      if (!b) throw new Error('Gemini menu item not found');
      b.click();
      return true;
    })()`)
    await evalJs(`(() => {
      const ta = document.querySelector('#idea');
      if (!ta) throw new Error('idea textarea not found');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, 'cô gái ngồi ở bến xe bus, trời mưa');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`)
    const briefOk = await waitFor(async () => {
      const t = await evalJs('document.body.innerText')
      return t && t.includes('Hướng dẫn sẽ gửi cho agent') &&
        t.includes('Style: Realistic') &&
        t.includes('Ảnh chụp thật như máy ảnh ghi lại') &&
        t.includes('photorealistic, natural skin texture') &&
        t.includes('Chủ đề: Chân dung') &&
        t.includes('Chụp người: mặt, bán thân, toàn thân') ? true : null
    }, 15000, 'agent brief preview')
    check('Preview hướng dẫn cho agent: đủ tên style + mô tả + hậu tố (Realistic) + tên/mô tả chủ đề (Chân dung)', !!briefOk)
    const topicOk = await evalJs(`(() => { const s = document.querySelector('#topic'); return s ? s.value : null })()`)
    check('Dropdown Chủ đề ngay dưới Style, mặc định Chân dung', topicOk === 'Chân dung', `topic=${topicOk}`)
    await screenshot('01b-agent-brief.png')

    // 3c. Test case chuẩn (tính năng 4, Hung 19:11 30/11/2026): Style Vintage
    // + Chủ đề Kiến trúc + ý tưởng "ngôi nhà ngoại ô" -> hướng dẫn gửi cho
    // agent phải kèm ví dụ chuẩn (prompt mẫu "A vintage film photograph of
    // a suburban house...") và ô prompt KHÔNG bị tự ghi đè / không tự submit.
    await evalJs(`(() => {
      const styleSel = document.querySelector('#style');
      if (!styleSel) throw new Error('style select not found');
      styleSel.value = 'Vintage';
      styleSel.dispatchEvent(new Event('change', { bubbles: true }));
      const topicSel = document.querySelector('#topic');
      if (!topicSel) throw new Error('topic select not found');
      topicSel.value = 'Kiến trúc';
      topicSel.dispatchEvent(new Event('change', { bubbles: true }));
      const ta = document.querySelector('#idea');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, 'ngôi nhà ngoại ô');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`)
    const exampleOk = await waitFor(async () => {
      const t = await evalJs('document.body.innerText')
      return t && t.includes('Ví dụ chuẩn') &&
        t.includes('A vintage film photograph of a suburban house') &&
        t.includes('warm faded tones') &&
        t.includes('gabled roof and brick facade') &&
        t.includes('Chủ đề: Kiến trúc') &&
        t.includes('đường nét, hình khối, vật liệu, không gian') ? true : null
    }, 15000, 'agent brief ví dụ chuẩn Vintage/Kiến trúc')
    check('Test case agent (Vintage + Kiến trúc + "ngôi nhà ngoại ô"): brief kèm ví dụ chuẩn đúng chất Vintage + đúng loại ảnh Kiến trúc', !!exampleOk)
    const promptUntouched = await evalJs(`(() => {
      const ta = [...document.querySelectorAll('textarea')].find(t => (t.placeholder || '').includes('Nhập prompt đầy đủ'));
      return ta ? ta.value : null;
    })()`)
    check('Ví dụ chuẩn chỉ nằm trong hướng dẫn gửi agent — ô prompt chưa bị tự ghi, không tự submit', promptUntouched === '')
    await screenshot('01c-agent-example.png')
    // Khôi phục form về mặc định (Realistic / Chân dung) cho các bước sau.
    await evalJs(`(() => {
      const styleSel = document.querySelector('#style');
      styleSel.value = 'Realistic';
      styleSel.dispatchEvent(new Event('change', { bubbles: true }));
      const topicSel = document.querySelector('#topic');
      topicSel.value = 'Chân dung';
      topicSel.dispatchEvent(new Event('change', { bubbles: true }));
      const ta = document.querySelector('#idea');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, 'cô gái ngồi ở bến xe bus, trời mưa');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`)

    // 4. Submit job 1 (mặc định Full) qua form thật
    await evalJs(`(() => {
      const ta = [...document.querySelectorAll('textarea')].find(t => (t.placeholder || '').includes('Nhập prompt đầy đủ'));
      if (!ta) throw new Error('prompt textarea not found');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, 'a red bicycle leaning on a stone wall on a mountain road at golden hour, photorealistic');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`)
    await evalJs(`(() => {
      const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Tạo ảnh');
      if (!b) throw new Error('Tạo ảnh button not found');
      b.click();
      return true;
    })()`)
    const done1 = await waitFor(async () => {
      const jobs = await evalJs('window.electronAPI.refreshJobs()')
      const j = jobs && jobs[0]
      return j && j.status === 'done' && j.outputs && j.outputs.length > 0 ? j : null
    }, 45000, 'job 1 done')
    check('Job 1: pending -> running -> done, ảnh về gallery', true, `seed=${done1.seed} outputs=${done1.outputs.length} url=${String(done1.outputs[0].url).slice(0, 60)}`)
    const metaOk = await evalJs(`document.body.innerText.includes('Chân dung')`)
    check('Meta card job 1 hiện Chủ đề (Chân dung)', !!metaOk)
    await sleep(1500)
    await screenshot('02-gallery.png')

    // 5. Kiểm tra payload /prompt job 1: node 20 True, node 10 prompt, node 35 seed, node 24 tỉ lệ
    const log1 = fs.readFileSync(path.join(VERIFY, 'prompt-log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    const p1 = log1[0].prompt
    const n20 = p1['20'] && p1['20'].inputs.value
    const n22 = p1['22'] && p1['22'].inputs.value
    const n10 = p1['10'] && p1['10'].inputs.value
    const n35 = p1['35'] && p1['35'].inputs.noise_seed
    const n24 = p1['24'] && p1['24'].inputs.aspect_ratio
    const n34 = p1['34'] && p1['34'].inputs.filename_prefix
    check('Payload job 1: node 20 = True (Full)', n20 === true, `node20=${n20}`)
    check('Payload job 1: node 22 = 16 (Full 16 MP)', n22 === 16, `node22=${n22}`)
    check('Payload job 1: node 10 chứa prompt đã nhập', typeof n10 === 'string' && n10.includes('red bicycle'), String(n10).slice(0, 60))
    check('Payload job 1: node 35 seed là số', typeof n35 === 'number', `seed=${n35}`)
    check('Payload job 1: node 24 giữ tỉ lệ workflow 9:16', n24 === '9:16 (Portrait Widescreen)', `aspect=${n24}`)
    const n24mult = p1['24'] && p1['24'].inputs.multiple
    const n24mp = p1['24'] && p1['24'].inputs.megapixels
    check('Payload job 1 (fix v0.1.2): node 24 multiple=32 (không phải 16 stale), megapixels vẫn link ["23",0]', n24mult === 32 && JSON.stringify(n24mp) === '["23",0]', `multiple=${n24mult} megapixels=${JSON.stringify(n24mp)}`)
    // Fix 21:27: mọi link trong payload phải có origin id dạng string —
    // số gây KeyError ở server -> HTTP 400 "Exception when validating node".
    const linksString1 = Object.values(p1).every((n) => Object.values(n.inputs).every((v) => !(Array.isArray(v) && v.length === 2) || typeof v[0] === 'string'))
    check('Payload job 1 (fix 21:27): mọi link có origin id dạng string (["33",0], không phải [33,0])', linksString1)
    check('Payload job 1 (tính năng 7): node 34 prefix = h3_image/realistic (style Realistic)', n34 === 'h3_image/realistic', `prefix=${n34}`)

    // 5b. Nhật ký bền vững (v0.1.2): sau 1 lần submit, file log tồn tại và
    // có dòng khởi động + dòng Submit OK (prompt id, tỉ lệ, cỡ MP).
    const logPath = await evalJs('window.electronAPI.getLogPath()')
    const logExists = !!(logPath && fs.existsSync(logPath))
    const logContent = logExists ? fs.readFileSync(logPath, 'utf8') : ''
    check('File log tồn tại sau khi submit (userData/logs/app.log)', logExists, `logPath=${logPath}`)
    check('File log có dòng khởi động + dòng Submit OK (prompt id, tỉ lệ, cỡ MP)', logContent.includes('App khởi động') && logContent.includes('Submit OK'), logContent.split('\n').slice(0, 4).join(' | ').slice(0, 220))
    // Trang Cài đặt có mục Nhật ký (log): đường dẫn + nút Mở/Làm mới/Xóa +
    // khung ~100 dòng cuối (đã có dòng Submit OK nhờ làm mới khi mở trang).
    await evalJs(`(() => { const b = [...document.querySelectorAll('button')].find(b => (b.textContent || '').includes('Cài đặt')); if (!b) throw new Error('Cài đặt button not found'); b.click(); return true; })()`)
    const settingsLogOk = await waitFor(async () => {
      const t = await evalJs('document.body.innerText')
      return t && t.includes('Nhật ký (log)') && t.includes('Mở file log') && t.includes('Submit OK') ? true : null
    }, 15000, 'settings log section')
    check('Trang Cài đặt có mục Nhật ký (log): đường dẫn + nút Mở file log/Làm mới/Xóa log + khung log có dòng Submit OK', !!settingsLogOk)
    await screenshot('05-settings-log.png')
    // Quay lại Workshop cho các bước sau.
    await evalJs(`(() => { const b = [...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === 'Xưởng tạo ảnh'); if (!b) throw new Error('workshop tab not found'); b.click(); return true; })()`)

    // 6. Đổi style sang Vintage + size Draft, submit job 2
    // -> node 34 phải h3_image/vintage, node 20 phải False
    await evalJs(`(() => {
      const styleSel = document.querySelector('#style');
      if (!styleSel) throw new Error('style select not found');
      styleSel.value = 'Vintage';
      styleSel.dispatchEvent(new Event('change', { bubbles: true }));
      const sel = document.querySelector('#sizeChoice');
      if (!sel) throw new Error('size select not found');
      sel.value = '1';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      const ta = [...document.querySelectorAll('textarea')].find(t => (t.placeholder || '').includes('Nhập prompt đầy đủ'));
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, 'a white cat sitting on a wooden porch, morning light, photorealistic');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`)
    await evalJs(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Tạo ảnh').click(); return true; })()`)
    const done2 = await waitFor(async () => {
      const jobs = await evalJs('window.electronAPI.refreshJobs()')
      const j = jobs && jobs.find((x) => x.prompt && x.prompt.includes('white cat'))
      return j && j.status === 'done' && j.outputs && j.outputs.length > 0 ? j : null
    }, 45000, 'job 2 done')
    const log2 = fs.readFileSync(path.join(VERIFY, 'prompt-log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    const p2 = log2[log2.length - 1].prompt
    const n20b = p2['20'] && p2['20'].inputs.value
    const n21b = p2['21'] && p2['21'].inputs.value
    const n34b = p2['34'] && p2['34'].inputs.filename_prefix
    check('Job 2 (Draft 1 MP): node 20 = False + node 21 = 1', n20b === false && n21b === 1, `node20=${n20b} node21=${n21b}`)
    check('Job 2 (tính năng 7): node 34 prefix = h3_image/vintage', n34b === 'h3_image/vintage', `prefix=${n34b}`)
    check('Job 2 xong, có ảnh', !!done2, `seed=${done2 && done2.seed}`)

    // 6b. Chọn 8 MP (Full giữa): mô tả đổi theo lựa chọn, submit job 2b
    // -> node 20 = True, node 22 = 8.
    await evalJs(`(() => {
      const sel = document.querySelector('#sizeChoice');
      if (!sel) throw new Error('size select not found');
      sel.value = '8';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      const ta = [...document.querySelectorAll('textarea')].find(t => (t.placeholder || '').includes('Nhập prompt đầy đủ'));
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, 'a yellow school bus on a country road, photorealistic');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`)
    const desc8 = await evalJs(`document.body.innerText.includes('Full 8 MP — chi tiết tốt')`)
    check('Chọn 8 MP -> mô tả đổi thành "Full 8 MP — chi tiết tốt…"', !!desc8)
    await evalJs(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Tạo ảnh').click(); return true; })()`)
    const done2b = await waitFor(async () => {
      const jobs = await evalJs('window.electronAPI.refreshJobs()')
      const j = jobs && jobs.find((x) => x.prompt && x.prompt.includes('yellow school bus'))
      return j && j.status === 'done' && j.outputs && j.outputs.length > 0 ? j : null
    }, 45000, 'job 2b done')
    check('Job 2b (8 MP) xong, có ảnh', !!done2b, `seed=${done2b && done2b.seed}`)
    const log2b = fs.readFileSync(path.join(VERIFY, 'prompt-log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    const p2b = log2b[log2b.length - 1].prompt
    const n20c = p2b['20'] && p2b['20'].inputs.value
    const n22c = p2b['22'] && p2b['22'].inputs.value
    check('Job 2b (Full 8 MP): node 20 = True + node 22 = 8', n20c === true && n22c === 8, `node20=${n20c} node22=${n22c}`)

    // 7. Tạo lại -> popup compare
    await evalJs(`(() => {
      const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Tạo lại');
      if (!b) throw new Error('Tạo lại button not found');
      b.click();
      return true;
    })()`)
    await waitFor(async () => {
      const jobs = await evalJs('window.electronAPI.refreshJobs()')
      const t = await evalJs('document.body.innerText')
      return t && t.includes('Lưu ảnh mới') ? true : null
    }, 45000, 'compare popup')
    check('Bấm Tạo lại -> popup compare hiện (cũ/trái, mới/phải, nút Lưu ảnh mới)', true)
    await sleep(800)
    await screenshot('03-compare.png')
    // Hủy popup: nút compare ghi "Hủy (giữ ảnh cũ)" — KHÔNG khớp exact "Hủy"
    // (lỗi driver cũ: find(... === 'Hủy') trả undefined vì không có nút nào
    // mang đúng text đó khi mọi job đã xong).
    await evalJs(`(() => { const b = [...document.querySelectorAll('button')].find(b => (b.textContent || '').includes('Hủy (giữ ảnh cũ)')); if (!b) throw new Error('Hủy compare button not found'); b.click(); return true; })()`)
    await sleep(500)
    const afterCancel = await evalJs('document.body.innerText')
    check('Bấm Hủy trong popup compare -> popup đóng', !afterCancel.includes('Lưu ảnh mới'))

    // 8. Ảnh tham chiếu (tính năng 9 + quy tắc bypass 19:18 + hiện dần 19:27
    // + nút + 19:28).
    // 8a. Panel: lúc đầu chỉ hiện đúng 1 ô trống (Picture 1, ảnh để edit /
    // nhận diện), chưa có ô 2 hay ô 10, chưa có nút + (nút + chỉ hiện khi
    // đã upload ít nhất 1 ảnh). Dialog chọn file là native nên driver không
    // bấm thêm ảnh qua được — phần nút + và ô tiếp theo sau khi thêm ảnh để
    // Hung kiểm tra 1 lần bằng tay.
    await evalJs(`(() => { const b = document.querySelector('#ref-toggle'); if (!b) throw new Error('ref-toggle not found'); b.click(); return true; })()`)
    await sleep(500)
    const panelOk = await evalJs(`(() => {
      const t = document.body.innerText;
      const s1 = document.querySelector('#ref-slot-1');
      const s2 = document.querySelector('#ref-slot-2');
      const s10 = document.querySelector('#ref-slot-10');
      const addMore = document.querySelector('#ref-add-more');
      return t.includes('Picture 1 — ảnh để edit (nhận diện)') &&
        !t.includes('Picture 2 — ảnh tham chiếu thêm') &&
        t.includes('0/10') && s1 && !s1.disabled && !s2 && !s10 && !addMore ? true : null;
    })()`)
    check('Panel Ảnh tham chiếu: lúc đầu chỉ 1 ô trống (Picture 1, ảnh edit/nhận diện), chưa hiện ô 2/10 hay nút +, đếm 0/10', !!panelOk)
    // Panel nằm dưới cuối form — cuộn tới để chụp thấy khung 1 ô trống.
    await evalJs(`(() => { document.querySelector('#ref-toggle').scrollIntoView({ block: 'start' }); return true; })()`)
    await sleep(400)
    await screenshot('04b-ref-panel.png')

    // 8b. Submit 2 ảnh (slot 1 + slot 2, có dataBase64) qua IPC trực tiếp
    // (dialog chọn file là native nên driver không bấm qua được — phần
    // bấm chọn file để Hung kiểm tra 1 lần bằng tay; đường upload +
    // payload + job lưu trữ kiểm chứng ở đây). sample.png làm ảnh mẫu.
    const sampleB64 = fs.readFileSync(path.join(VERIFY, 'sample.png')).toString('base64')
    const callsBefore = fs.existsSync(path.join(VERIFY, 'calls.log')) ? fs.readFileSync(path.join(VERIFY, 'calls.log'), 'utf8') : ''
    const uploadsBefore = (callsBefore.match(/POST \/upload\/image/g) || []).length
    const job3 = await evalJs(`window.electronAPI.submit({
      prompt: 'reference test two pictures',
      seed: null, aspect: '', quantity: 1,
      style: 'Realistic', topic: 'Chân dung', size: 16,
      pictures: [
        { slot: 1, filename: 'ref_a.png', dataBase64: '${sampleB64}' },
        { slot: 2, filename: 'ref_b.png', dataBase64: '${sampleB64}' },
      ],
    }).then(r => r.jobs[0])`)
    const done3 = await waitFor(async () => {
      const jobs = await evalJs('window.electronAPI.refreshJobs()')
      const j = jobs && jobs.find((x) => x.id === job3.id)
      return j && j.status === 'done' && j.outputs && j.outputs.length > 0 ? j : null
    }, 45000, 'job 3 done')
    check('Job 3 (2 ảnh tham chiếu) chạy xong, có ảnh', !!done3)
    const callsAfter = fs.readFileSync(path.join(VERIFY, 'calls.log'), 'utf8')
    const uploadsAfter = (callsAfter.match(/POST \/upload\/image/g) || []).length
    check('Mỗi ảnh upload 1 lần lên ComfyUI input/ (2 ảnh = 2 lần)', uploadsAfter - uploadsBefore === 2, `uploads=${uploadsAfter - uploadsBefore}`)
    const log3 = fs.readFileSync(path.join(VERIFY, 'prompt-log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    const p3 = log3[log3.length - 1].prompt
    const picKeys = ['42', '43', '44', '45', '46', '47', '48', '49', '50'].filter((k) => k in p3)
    check('Payload job 3: upload 2 ảnh -> đúng 2 slot chạy (41+42), 8 slot còn lại bypass', picKeys.length === 1 && picKeys[0] === '42', `extra picture nodes=${picKeys.join(',') || 'none'}`)
    check('Payload job 3: node 41 = ref_a.png, node 42 = ref_b.png', p3['41'] && p3['41'].inputs.image === 'ref_a.png' && p3['42'] && p3['42'].inputs.image === 'ref_b.png', `41=${p3['41'] && p3['41'].inputs.image} 42=${p3['42'] && p3['42'].inputs.image}`)
    check('Payload job 3: node 30 có image_1=["41",0] + image_2=["42",0], không có image_3', JSON.stringify(p3['30'].inputs['images.image_1']) === '["41",0]' && JSON.stringify(p3['30'].inputs['images.image_2']) === '["42",0]' && !('images.image_3' in p3['30'].inputs))
    check('Payload job 3: node 12-17 (upsampler muted) vẫn loại', !['12', '13', '14', '15', '16', '17'].some((k) => k in p3))
    check('Job 3 lưu danh sách ảnh (slot + tên file) để Tạo lại dùng lại', Array.isArray(done3.pictures) && done3.pictures.length === 2 && done3.pictures[0].slot === 1 && done3.pictures[0].filename === 'ref_a.png' && done3.pictures[1].slot === 2 && done3.pictures[1].filename === 'ref_b.png' && done3.picture1 === 'ref_a.png', `pictures=${JSON.stringify(done3.pictures)}`)

    // 8c. Tạo lại kiểu "dùng lại" (chỉ tên file, không dataBase64 — đúng
    // thứ regenerate() gửi): KHÔNG upload lại, payload vẫn đủ 2 slot.
    await evalJs(`window.electronAPI.submit({
      prompt: 'reference test reuse',
      seed: null, aspect: '', quantity: 1,
      style: 'Realistic', topic: 'Chân dung', size: 16,
      pictures: [
        { slot: 1, filename: 'ref_a.png' },
        { slot: 2, filename: 'ref_b.png' },
      ],
    })`)
    const done4 = await waitFor(async () => {
      const jobs = await evalJs('window.electronAPI.refreshJobs()')
      const j = jobs && jobs.find((x) => x.prompt === 'reference test reuse')
      return j && j.status === 'done' && j.outputs && j.outputs.length > 0 ? j : null
    }, 45000, 'job 4 done')
    check('Job 4 (Tạo lại kiểu dùng lại) chạy xong', !!done4)
    const callsAfterReuse = fs.readFileSync(path.join(VERIFY, 'calls.log'), 'utf8')
    const uploadsAfterReuse = (callsAfterReuse.match(/POST \/upload\/image/g) || []).length
    check('Tạo lại dùng lại: không upload lại lần nào', uploadsAfterReuse === uploadsAfter, `uploads=${uploadsAfterReuse} (trước ${uploadsAfter})`)
    const log4 = fs.readFileSync(path.join(VERIFY, 'prompt-log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    const p4 = log4[log4.length - 1].prompt
    check('Payload job 4: vẫn đủ 2 slot với đúng tên file cũ', p4['41'] && p4['41'].inputs.image === 'ref_a.png' && p4['42'] && p4['42'].inputs.image === 'ref_b.png')

    // 8d. Viewer của job có ảnh tham chiếu hiện danh sách ảnh (job 4 mới
    // nhất cũng mang đủ 2 ảnh như job 3 — bấm ảnh đầu gallery để mở).
    await evalJs(`(() => {
      const img = [...document.querySelectorAll('img')].find(i => (i.getAttribute('src') || '').includes('/view?'));
      if (!img) throw new Error('gallery image not found');
      img.click();
      return true;
    })()`)
    const viewerOk = await waitFor(async () => {
      const t = await evalJs('document.body.innerText')
      return t && t.includes('Ảnh tham chiếu:') &&
        t.includes('Picture 1: ref_a.png') &&
        t.includes('Picture 2: ref_b.png') ? true : null
    }, 15000, 'viewer hiện danh sách ảnh tham chiếu')
    check('Viewer hiện danh sách ảnh tham chiếu (Picture 1: ref_a.png • Picture 2: ref_b.png)', !!viewerOk)
    await screenshot('04-references.png')

    // 9. Chế độ Toàn thân: chọn ở form -> Tỉ lệ/Kích thước khóa; submit
    // qua IPC (mode fullbody + 1 ảnh tham chiếu) -> payload là workflow
    // chân dung -> mở rộng (2 prompt, SetLatentNoiseMask, Picture 1 nối
    // bước 1), job lưu mode fullbody + portraitPrompt.
    await evalJs(`(() => {
      const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Đóng');
      if (b) b.click();
      return true;
    })()`)
    const modeUi = await evalJs(`(() => {
      const sel = document.querySelector('#mode');
      if (!sel) return 'no-mode-select';
      sel.value = 'fullbody';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      return 'ok';
    })()`)
    await sleep(300)
    const modeLocked = await evalJs(`(() => {
      const a = document.querySelector('#aspect');
      const s = document.querySelector('#sizeChoice');
      return {
        aspectDisabled: !!a && a.disabled,
        sizeDisabled: !!s && s.disabled,
        text: document.body.innerText.includes('3552x4736px'),
      };
    })()`)
    check('Chế độ Toàn thân: chọn được ở form, Tỉ lệ + Kích thước khóa, hiện 3552x4736px', modeUi === 'ok' && modeLocked.aspectDisabled && modeLocked.sizeDisabled && modeLocked.text, JSON.stringify(modeLocked))
    const job5 = await evalJs(`window.electronAPI.submit({
      prompt: 'fullbody mode test woman in black gown beside red car',
      seed: 424242, aspect: '', quantity: 1,
      style: 'Realistic', topic: 'Thời trang', size: 16,
      mode: 'fullbody',
      pictures: [
        { slot: 1, filename: 'ref_full.png', dataBase64: '${sampleB64}' },
      ],
    }).then(r => r.jobs[0])`)
    const done5 = await waitFor(async () => {
      const jobs = await evalJs('window.electronAPI.refreshJobs()')
      const j = jobs && jobs.find((x) => x.id === job5.id)
      return j && j.status === 'done' && j.outputs && j.outputs.length > 0 ? j : null
    }, 45000, 'job 5 (fullbody) done')
    check('Job 5 (Toàn thân) chạy xong, có ảnh', !!done5)
    check('Job 5 lưu mode fullbody + portraitPrompt + aspect 3:4', done5.mode === 'fullbody' && typeof done5.portraitPrompt === 'string' && done5.portraitPrompt.startsWith('Facial Realism:') && done5.aspect === '3:4', `mode=${done5.mode} aspect=${done5.aspect}`)
    const log5 = fs.readFileSync(path.join(VERIFY, 'prompt-log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    const p5 = log5[log5.length - 1].prompt
    check('Payload job 5: prompt toàn thân vào node 27, prompt chân dung vào node 6', p5['27'] && p5['27'].inputs.value.includes('fullbody mode test') && p5['6'] && p5['6'].inputs.value.startsWith('Facial Realism: A professional beauty editorial portrait'), `n6=${(p5['6'] && p5['6'].inputs.value || '').slice(0, 60)}`)
    check('Payload job 5: có SetLatentNoiseMask (26) + sampler bước 2 lấy latent từ 26', !!p5['26'] && JSON.stringify(p5['36'].inputs.latent_image) === '["26",0]')
    check('Payload job 5: Picture 1 (node 5) chạy + nối image_1 vào bước 1', !!p5['5'] && JSON.stringify(p5['9'].inputs['images.image_1']) === '["5",0]', `n5=${p5['5'] && p5['5'].inputs.image}`)
    check('Payload job 5: seed bước 1 = 424242, bước 2 = 424243', p5['14'].inputs.noise_seed === 424242 && p5['35'].inputs.noise_seed === 424243, `s1=${p5['14'].inputs.noise_seed} s2=${p5['35'].inputs.noise_seed}`)
    check('Payload job 5: prefix theo style/chủ đề', p5['38'] && p5['38'].inputs.filename_prefix === 'h3_image/realistic/realistic_thoi-trang', `prefix=${p5['38'] && p5['38'].inputs.filename_prefix}`)
  } finally {
    try { if (ws) ws.close() } catch {}
    app.kill('SIGTERM')
    stub.kill('SIGTERM')
    await sleep(1000)
    try { app.kill('SIGKILL') } catch {}
    try { stub.kill('SIGKILL') } catch {}
  }

  const failed = RESULTS.filter((r) => !r.ok)
  console.log(`\n== KẾT QUẢ: ${RESULTS.length - failed.length}/${RESULTS.length} PASS ==`)
  if (failed.length > 0) {
    console.log('FAILED:', failed.map((f) => f.name).join(' | '))
    process.exit(1)
  }
  process.exit(0)
}

main().catch((e) => {
  console.error('DRIVER ERROR:', e)
  process.exit(2)
})
