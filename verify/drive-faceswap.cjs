// Kiểm chứng tool Đổi mặt (Face swap): seed model ArcFace + INSwapper
// từ faceswap-lab (khỏi tải 730 MB), ghép mặt LakasaNguyen lên ảnh
// Kiều Kiều qua hàng đợi IPC, kiểm tra kết quả + đo độ giống mặt bằng
// ArcFace (venv faceswap-lab): cos(nguồn, kết quả) phải cao hơn
// cos(nguồn, đích gốc) rõ rệt.
const { spawn, execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..')
const VERIFY = __dirname
const HOME = '/tmp/xa3-home-faceswap'
const CDP_PORT = 9233
const SRC_FACE =
  '/home/hatch/workspace/datasets/reference-angles-2026-10-26/lakasa-nguyen/01-front.jpg'
const TARGET =
  '/home/hatch/workspace/datasets/reference-angles-2026-10-26/kieu-kieu/01-front.png'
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
    }, 60000)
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
  // Seed models (symlink từ faceswap-lab + yunet từ lần chạy trước nếu có).
  const modelsDir = path.join(HOME, '.config', 'xuong-anh-h3', 'models')
  fs.rmSync(HOME, { recursive: true, force: true })
  fs.mkdirSync(modelsDir, { recursive: true })
  fs.symlinkSync(
    '/home/hatch/workspace/faceswap-lab/models/buffalo_l/w600k_r50.onnx',
    path.join(modelsDir, 'w600k_r50.onnx')
  )
  fs.symlinkSync(
    '/home/hatch/workspace/faceswap-lab/models/swapper/inswapper_128.onnx',
    path.join(modelsDir, 'inswapper_128.onnx')
  )
  fs.copyFileSync(
    '/tmp/face_detection_yunet_2023mar.onnx',
    path.join(modelsDir, 'face_detection_yunet_2023mar.onnx')
  )
  const stub = spawnLogged('node', [path.join(VERIFY, 'stub-comfy.cjs')], { cwd: ROOT }, 'stub-faceswap')
  await waitFor(async () => (await fetch('http://127.0.0.1:8188/system_stats')).ok, 30000, 'stub')
  const app = spawnLogged(
    'xvfb-run',
    ['-a', path.join(ROOT, 'release', 'linux-unpacked', 'xuong-anh-h3'), '--remote-debugging-port=' + CDP_PORT, '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
    { cwd: ROOT, env: { ...process.env, HOME, ELECTRON_DISABLE_SANDBOX: '1' } },
    'app-faceswap'
  )
  try {
    await waitFor(async () => (await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)).ok, 60000, 'CDP')
    const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()
    const page = targets.find((t) => t.type === 'page')
    ws = new WebSocket(page.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      ws.onopen = resolve
      ws.onerror = () => reject(new Error('ws error'))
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
    }, 30000, 'app load')
    // UI: tab Edit có tool Đổi mặt.
    await evalJs(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Xưởng chỉnh sửa')); b.click(); return true; })()`)
    await waitFor(async () => {
      const t = await evalJs('document.body.innerText')
      return t && t.includes('Đổi mặt (Face swap)') ? true : null
    }, 15000, 'face swap tool in grid')
    check('Lưới công cụ có Đổi mặt (Face swap)', true)
    await evalJs(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Đổi mặt')); if (b) b.click(); return true; })()`)
    await sleep(500)
    const paramsText = await evalJs('document.body.innerText')
    check('Tham số: Ảnh mặt nguồn + Ghép mọi khuôn mặt',
      paramsText.includes('Ảnh mặt nguồn') && paramsText.includes('Ghép mọi khuôn mặt'))
    await screenshot('22-faceswap-params.png')
    // Chạy ghép mặt qua hàng đợi IPC.
    const output = { dir: '', prefix: '', format: 'keep', skipExisting: false, keepSubfolders: false }
    const q = await evalJs(`window.api.edit.queue(${JSON.stringify({
      toolId: 'face-swap', mode: 'single', sources: [TARGET],
      params: { faceSourcePath: SRC_FACE, swapAllFaces: false },
      output,
    })})`)
    check('Ghép mặt vào hàng đợi', Array.isArray(q.jobIds) && q.jobIds.length === 1, JSON.stringify(q))
    const result = await waitFor(async () => {
      const rs = await evalJs('window.api.edit.results()')
      const r = (rs || []).find((x) => x.toolId === 'face-swap' && x.sourcePath === TARGET)
      return r && (r.status === 'done' || r.status === 'failed') ? r : null
    }, 300000, 'face swap done')
    check('Ghép mặt xong, có file kết quả',
      result.status === 'done' && !!result.resultPath && fs.existsSync(result.resultPath),
      result.note || result.resultPath || '')
    if (result.status === 'done') {
      fs.copyFileSync(result.resultPath, path.join(VERIFY, 'faceswap-result.png'))
      // Đo độ giống mặt bằng ArcFace (venv faceswap-lab).
      const py = '/home/hatch/workspace/faceswap-lab/venv/bin/python'
      const script = `
import sys
sys.path.insert(0, '/home/hatch/workspace/faceswap-lab')
import cv2, numpy as np
from rcore.inswap import ArcFaceONNX as ArcFace
from rcore.face_objects import BaseONNXModel
# Dùng detector SCRFD của buffalo_l qua insightface nếu có; fallback: đọc embedding bằng ArcFace + kps từ det_10g qua rcore
from rcore.inswap import SCRFD
det = SCRFD('/home/hatch/workspace/faceswap-lab/models/buffalo_l/det_10g.onnx')
rec = ArcFace('/home/hatch/workspace/faceswap-lab/models/buffalo_l/w600k_r50.onnx')
def emb(p):
    img = cv2.imread(p)
    bboxes, kpss = det.detect(img)
    areas = (bboxes[:,2]-bboxes[:,0])*(bboxes[:,3]-bboxes[:,1])
    i = int(np.argmax(areas))
    class F: pass
    f = F(); f.kps = kpss[i]
    e = rec.get(img, f)
    return e / np.linalg.norm(e)
src = emb(sys.argv[1]); tgt = emb(sys.argv[2]); out = emb(sys.argv[3])
print(f"{float(src @ tgt):.4f} {float(src @ out):.4f}")
`
      const outTxt = execFileSync(py, ['-c', script, SRC_FACE, TARGET, result.resultPath], { encoding: 'utf8', timeout: 180000 })
      const [cosBefore, cosAfter] = outTxt.trim().split(/\s+/).map(Number)
      check('Mặt kết quả giống mặt nguồn hơn hẳn mặt gốc',
        cosAfter > cosBefore + 0.25 && cosAfter > 0.35,
        `cos trước=${cosBefore} sau=${cosAfter}`)
    }
    // Thiếu ảnh nguồn -> lỗi rõ ràng.
    const q2 = await evalJs(`window.api.edit.queue(${JSON.stringify({
      toolId: 'face-swap', mode: 'single', sources: [TARGET],
      params: { faceSourcePath: '', swapAllFaces: false },
      output,
    })})`)
    const r2 = await waitFor(async () => {
      const rs = await evalJs('window.api.edit.results()')
      const list = (rs || []).filter((x) => x.toolId === 'face-swap' && x.sourcePath === TARGET && x.id !== (result && result.id))
      const r = list.find((x) => x.status === 'done' || x.status === 'failed')
      return r || null
    }, 120000, 'missing source error')
    check('Thiếu ảnh mặt nguồn báo lỗi rõ', r2.status === 'failed' && /mặt nguồn/.test(r2.note || ''), r2.note || '')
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
