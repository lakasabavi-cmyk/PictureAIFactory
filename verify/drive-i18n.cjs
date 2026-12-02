// Kiểm chứng ngôn ngữ giao diện EN (v1.0.0 Beta): đặt language=en,
// tải lại, kiểm tra chrome chính hiện tiếng Anh + chụp màn hình.
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..')
const VERIFY = __dirname
const HOME = '/tmp/xa3-home-i18n'
const CDP_PORT = 9231
const RESULTS = []
function check(name, ok, detail = '') {
  RESULTS.push({ name, ok })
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
  const stream = fs.createWriteStream(path.join(VERIFY, `${tag}.log`), { flags: 'w' })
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
        reject(new Error('cdp timeout ' + method))
      }
    }, 30000)
  })
}
async function evalJs(expr) {
  const r = await cdpSend('Runtime.evaluate', {
    expression: `(async () => { return (${expr}); })()`,
    awaitPromise: true,
    returnByValue: true,
  })
  if (r.exceptionDetails) {
    throw new Error('evaluate failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 400))
  }
  return r.result ? r.result.value : undefined
}
async function screenshot(name) {
  const r = await cdpSend('Page.captureScreenshot', { format: 'png' })
  fs.writeFileSync(path.join(VERIFY, name), Buffer.from(r.data, 'base64'))
}

async function main() {
  const stub = spawnLogged('node', [path.join(VERIFY, 'stub-comfy.cjs')], { cwd: ROOT }, 'stub-i18n')
  await waitFor(async () => {
    const r = await fetch('http://127.0.0.1:8188/system_stats')
    return r.ok
  }, 30000, 'stub comfy')
  fs.rmSync(HOME, { recursive: true, force: true })
  fs.mkdirSync(HOME, { recursive: true })
  const app = spawnLogged(
    'xvfb-run',
    ['-a', path.join(ROOT, 'release', 'linux-unpacked', 'xuong-anh-h3'), '--remote-debugging-port=' + CDP_PORT, '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
    { cwd: ROOT, env: { ...process.env, HOME, ELECTRON_DISABLE_SANDBOX: '1' } },
    'app-i18n'
  )
  try {
    await waitFor(async () => (await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)).ok, 60000, 'CDP')
    const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()
    const page = targets.find((t) => t.type === 'page')
    ws = new WebSocket(page.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      ws.onopen = resolve
      ws.onerror = (e) => reject(new Error('ws error'))
    })
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data)
      if (d.id && pending.has(d.id)) {
        pending.get(d.id).resolve(d.result)
        pending.delete(d.id)
      }
    }
    await cdpSend('Runtime.enable')
    await cdpSend('Page.enable')
    await waitFor(async () => {
      const t = await evalJs('document.body.innerText')
      return t && t.includes('Xưởng tạo ảnh') ? true : null
    }, 30000, 'app VI load')
    const titleVi = await evalJs('document.title')
    check('Title hiện V1.0.0 Beta', titleVi === 'LAFDEV AI IMAGES TOOL (V1.0.0 Beta)', titleVi)
    await evalJs(`window.electronAPI.updateSettings({ language: 'en' })`)
    await evalJs('location.reload()')
    await waitFor(async () => {
      const t = await evalJs('document.body.innerText')
      return t && t.includes('Create') && t.includes('Settings') ? true : null
    }, 30000, 'UI EN load')
    const bodyEn = await evalJs('document.body.innerText')
    check('Header EN: tab theo MD + Settings', bodyEn.includes('AI Images Factory') && bodyEn.includes('AI Images edit') && bodyEn.includes('Settings'))
    check('Form EN: Style/Topic/Image size/Create', bodyEn.includes('Image size') && bodyEn.includes('Topic'))
    await screenshot('20-i18n-en-create.png')
    await evalJs(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'AI Images edit'); if (!b) throw new Error('Edit tab not found'); b.click(); return true; })()`)
    await waitFor(async () => {
      const t = await evalJs('document.body.innerText')
      return t && t.includes('Change outfit') ? true : null
    }, 15000, 'Edit tab EN')
    const editEn = await evalJs('document.body.innerText')
    check('Edit EN: Tools/Change outfit/Expressions/Collage', editEn.includes('Tools') && editEn.includes('Expressions') && editEn.includes('Collage'))
    await evalJs(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Change outfit'); if (b) b.click(); return true; })()`)
    await sleep(600)
    const outfitEn = await evalJs('document.body.innerText')
    check('Outfit EN: Outfit image/Outfit description', outfitEn.includes('Outfit image') && outfitEn.includes('Outfit description'))
    await screenshot('21-i18n-en-edit.png')
    // Lỗi từ hệ thống (main process) cũng phải tiếng Anh:
    // queue Đổi mặt thiếu ảnh mặt nguồn -> result lỗi ghi tiếng Anh.
    const fsTarget = path.join(__dirname, 'fixtures', 'edit-src.png')
    const output = { dir: '', prefix: '', format: 'keep', skipExisting: false, keepSubfolders: false }
    await evalJs(`window.api.edit.queue(${JSON.stringify({ toolId: 'face-swap', mode: 'single', sources: [fsTarget], params: {}, output })})`)
    let lastErr = ''
    await waitFor(async () => {
      const rs = await evalJs('window.api.edit.results()')
      const r = (rs || []).find((x) => x.toolId === 'face-swap' && x.sourcePath === fsTarget)
      if (r) lastErr = `${r.status}: ${r.note || r.error || ''}`
      return r && r.status === 'failed' && /Could not read the image size|No source face image selected/.test(r.note || r.error || '') && !/[àáâãèéêìíòóôõùúýăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/.test(r.note || '') ? true : null
    }, 20000, 'main error EN').catch((e) => { throw new Error(e.message + ' | last: ' + lastErr) })
    check('EN: lỗi hệ thống tiếng Anh (face swap)', true)
    await screenshot('22-i18n-en-main-error.png')
    await evalJs(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Settings')); if (b) b.click(); return true; })()`)
    await sleep(800)
    await evalJs(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'General'); if (b) b.click(); return true; })()`)
    await sleep(600)
    const setEn = await evalJs('document.body.innerText')
    check('EN: Settings có Language/Output/Log', setEn.includes('Language') && setEn.includes('Output setting') && setEn.includes('Log'))
    await screenshot('23-i18n-en-settings.png')
    await evalJs(`window.electronAPI.updateSettings({ language: 'vi' })`)
    await evalJs('location.reload()')
    await waitFor(async () => {
      const t = await evalJs('document.body.innerText')
      return t && t.includes('Xưởng tạo ảnh') ? true : null
    }, 30000, 'UI VI back')
    check('Đổi lại tiếng Việt hoạt động', true)
  } finally {
    try { if (ws) ws.close() } catch {}
    app.kill('SIGTERM')
    stub.kill('SIGTERM')
    await sleep(800)
    try { app.kill('SIGKILL') } catch {}
    try { stub.kill('SIGKILL') } catch {}
  }
  const failed = RESULTS.filter((r) => !r.ok)
  console.log(`\n== KẾT QUẢ: ${RESULTS.length - failed.length}/${RESULTS.length} PASS ==`)
  process.exit(failed.length ? 1 : 0)
}
main().catch((e) => {
  console.error('DRIVER ERROR:', e)
  process.exit(2)
})
