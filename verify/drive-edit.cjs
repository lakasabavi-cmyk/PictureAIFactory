// Kiểm chứng tab Sửa ảnh v2: stub ComfyUI + app đóng gói dưới Xvfb.
// Luồng:
//  1. Mở tab Xưởng Edit / Chỉnh sửa -> lưới công cụ + Phục hồi ảnh cũ + nhãn API.
//  2. ffmpeg chạy ngay: Cân bằng sáng & màu qua IPC -> card kết quả hiện trên UI.
//  3. Chấp nhận -> file lưu + sidecar .edit.json, hash ảnh gốc không đổi.
//  4. H3 hàng đợi: Xóa watermark (box) qua stub -> job edit done + card kết quả.
//  5. Phục hồi ảnh cũ qua stub -> job done, prompt gửi stub chứa câu phục hồi.
//  6. So sánh kéo-thả mở được. Hàng loạt: seg + chạy batch 2 ảnh qua IPC.
//  7. Tab Tạo ảnh không lẫn job edit. Cài đặt có mục ESRGAN + nút Chọn file.
const { spawn, execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')

const ROOT = path.resolve(__dirname, '..')
const VERIFY = __dirname
const HOME = '/tmp/xa3-home-edit'
const SRC_DIR = '/tmp/xa3-edit-src'
const CDP_PORT = 9225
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
const sha256 = (f) =>
  crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')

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
    throw new Error(
      'evaluate failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 600)
    )
  }
  return r.result.value
}
async function screenshot(name) {
  const r = await cdpSend('Page.captureScreenshot', { format: 'png' })
  const file = path.join(VERIFY, name)
  fs.writeFileSync(file, Buffer.from(r.data, 'base64'))
  console.log(`screenshot: ${file}`)
}
const bodyText = () => evalJs('document.body.innerText')
async function clickText(text) {
  const ok = await evalJs(`(() => {
    const els = [...document.querySelectorAll('button')];
    const el = els.find(e => e.innerText && e.innerText.includes(${JSON.stringify(text)}) && e.offsetParent !== null);
    if (!el) return false;
    el.click();
    return true;
  })()`)
  if (!ok) throw new Error('không thấy nút: ' + text)
}

async function main() {
  // Ảnh nguồn mẫu: ảnh vàng ố (cân bằng sửa được) + ảnh thường
  fs.rmSync(SRC_DIR, { recursive: true, force: true })
  fs.mkdirSync(SRC_DIR, { recursive: true })
  const sample = path.join(VERIFY, 'sample.png')
  const yellow = path.join(SRC_DIR, 'edit-src-zzz.png')
  execFileSync('ffmpeg', [
    '-y', '-i', sample,
    '-vf', 'colorbalance=rs=.35:gs=.1:bs=-.35,eq=contrast=0.7:brightness=0.05',
    yellow,
  ])
  const plain = path.join(SRC_DIR, 'edit-src-plain.png')
  fs.copyFileSync(sample, plain)
  const hashBefore = sha256(yellow)

  const stub = spawnLogged('node', [path.join(VERIFY, 'stub-comfy.cjs')], { cwd: ROOT }, 'stub-edit')
  await waitFor(async () => {
    const r = await fetch('http://127.0.0.1:8188/system_stats')
    return r.ok
  }, 15000, 'stub /system_stats')

  // Dọn app còn sót từ lần chạy trước: xvfb-run bị SIGKILL vẫn để lại
  // Electron con giữ cổng CDP + trạng thái cũ, làm lần chạy sau đọc
  // nhầm app cũ (lỗi flaky 02/12).
  const killLeftovers = () => {
    try {
      execFileSync('pkill', ['-f', 'xuong-anh-h3 --remote-debugging-port'])
    } catch {}
  }
  killLeftovers()
  await sleep(1500)
  fs.rmSync(HOME, { recursive: true, force: true })
  // Model BiRefNet giả (mask = trung bình kênh màu) để test Đổi nền
  // không cần tải model thật 224MB + inference nặng trên máy test.
  const fakeModelDir = path.join(HOME, '.config', 'xuong-anh-h3', 'models')
  fs.mkdirSync(fakeModelDir, { recursive: true })
  const fakeOnnx = path.join(VERIFY, 'fixtures', 'fake-birefnet.onnx')
  if (!fs.existsSync(fakeOnnx)) {
    // Repo chỉ chứa bản base64 (push-files chỉ nhận UTF-8) — giải mã tại chỗ.
    const b64 = fs.readFileSync(fakeOnnx + '.b64', 'utf8')
    fs.writeFileSync(fakeOnnx, Buffer.from(b64, 'base64'))
  }
  fs.copyFileSync(fakeOnnx, path.join(fakeModelDir, 'birefnet-general-lite.onnx'))
  fs.mkdirSync(HOME, { recursive: true })
  const electronBin = path.join(ROOT, 'release', 'linux-unpacked', 'xuong-anh-h3')
  const app = spawnLogged(
    'xvfb-run',
    ['-a', electronBin, '--remote-debugging-port=' + CDP_PORT, '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
    { cwd: ROOT, env: { ...process.env, HOME, ELECTRON_DISABLE_SANDBOX: '1' } },
    'app-edit'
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
    await cdpSend('Emulation.setDeviceMetricsOverride', {
      width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false,
    })
    await waitFor(async () => {
      const t = await bodyText()
      return t && t.includes('Xưởng tạo ảnh') ? true : null
    }, 30000, 'header')

    // 1. Mở tab Sửa ảnh
    await clickText('Xưởng chỉnh sửa')
    await waitFor(async () => {
      const t = await bodyText()
      return t.includes('Phục hồi ảnh cũ') ? true : null
    }, 15000, 'tab Sửa ảnh')
    const t1 = await bodyText()
    check('Tab Sửa ảnh: có Phục hồi ảnh cũ + Sửa prompt + Xóa nền',
      t1.includes('Phục hồi ảnh cũ') && t1.includes('Sửa prompt') && t1.includes('Xóa nền'))
    check('Tab Sửa ảnh: có nhãn API cho Mô tả ảnh', t1.includes('Mô tả ảnh') && t1.includes('API'))
    check('Tab Sửa ảnh: không ghi nhãn engine ffmpeg/H3 trên ô công cụ',
      !/ffmpeg/i.test(t1))
    await screenshot('12-edit-single.png')

    const output = { dir: '', prefix: '', format: 'keep', skipExisting: false, keepSubfolders: false }

    // 2. ffmpeg chạy ngay: Cân bằng sáng & màu
    await evalJs(`window.api.edit.runImmediate(${JSON.stringify({
      toolId: 'auto-balance', mode: 'single', sources: [yellow],
      params: { mode: 'auto', strength: 80, temp: 0, tint: 0, brightness: 0, contrast: 0 },
      output,
    })})`)
    const balResult = await waitFor(async () => {
      const rs = await evalJs('window.api.edit.results()')
      const r = (rs || []).find((x) => x.toolId === 'auto-balance' && x.sourcePath === yellow)
      return r && r.status === 'done' ? r : null
    }, 30000, 'auto-balance done')
    check('Cân bằng chạy ngay ra kết quả', !!balResult.resultPath && fs.existsSync(balResult.resultPath), balResult.resultPath)
    await waitFor(async () => {
      const t = await bodyText()
      return t.includes('edit-src-zzz.png') && t.includes('Chấp nhận') ? true : null
    }, 15000, 'card kết quả trên UI')
    check('Card kết quả hiện trên UI', true)
    await screenshot('13-edit-result.png')

    // 3. Chấp nhận -> sidecar + gốc nguyên vẹn
    const accepted = await evalJs(`window.api.edit.acceptResult(${JSON.stringify(balResult.id)})`)
    check('Chấp nhận lưu file', !!accepted.savedPath && fs.existsSync(accepted.savedPath), accepted.savedPath)
    const sidecar = accepted.savedPath.replace(/\.[^.]+$/, '.edit.json')
    let sidecarOk = false
    let sidecarOps = 0
    if (fs.existsSync(sidecar)) {
      const sc = JSON.parse(fs.readFileSync(sidecar, 'utf8'))
      sidecarOps = (sc.operations || []).length
      sidecarOk = sidecarOps === 1 && sc.operations[0].toolId === 'auto-balance' && sc.original.name === 'edit-src-zzz.png'
    }
    check('Sidecar .edit.json đúng 1 bước + gốc đúng', sidecarOk, sidecar)
    check('Ảnh gốc không đổi (hash)', sha256(yellow) === hashBefore)
    check('File lưu không đè ảnh gốc', accepted.savedPath !== yellow, accepted.savedPath)

    // 4. H3 hàng đợi: Xóa watermark theo khung
    const q = await evalJs(`window.api.edit.queue(${JSON.stringify({
      toolId: 'remove-watermark', mode: 'single', sources: [plain],
      params: { regionMode: 'box', box: { x: 0.7, y: 0.85, w: 0.25, h: 0.1 }, sharedMask: false, strength: 0.7 },
      output,
    })})`)
    check('Xóa watermark vào hàng đợi', Array.isArray(q.jobIds) && q.jobIds.length === 1, JSON.stringify(q))
    const wmResult = await waitFor(async () => {
      const rs = await evalJs('window.api.edit.results()')
      const r = (rs || []).find((x) => x.toolId === 'remove-watermark' && x.sourcePath === plain)
      return r && (r.status === 'done' || r.status === 'failed') ? r : null
    }, 90000, 'watermark done')
    check('Xóa watermark H3 (stub) ra kết quả ghép mask',
      wmResult.status === 'done' && !!wmResult.resultPath && fs.existsSync(wmResult.resultPath),
      wmResult.note || wmResult.resultPath)

    // 5. Phục hồi ảnh cũ qua stub
    await evalJs(`window.api.edit.queue(${JSON.stringify({
      toolId: 'restore-old', mode: 'single', sources: [yellow],
      params: { strength: 0.7, fixScratches: true, fixColor: true, sharpen: true, colorize: false, faceEnhance: false, preClean: true },
      output,
    })})`)
    const rsResult = await waitFor(async () => {
      const rs = await evalJs('window.api.edit.results()')
      const r = (rs || []).find((x) => x.toolId === 'restore-old' && x.sourcePath === yellow)
      return r && (r.status === 'done' || r.status === 'failed') ? r : null
    }, 90000, 'restore done')
    check('Phục hồi ảnh cũ (stub) ra kết quả',
      rsResult.status === 'done' && !!rsResult.resultPath && fs.existsSync(rsResult.resultPath),
      rsResult.note || rsResult.resultPath)
    const promptLog = fs.readFileSync(path.join(VERIFY, 'prompt-log.jsonl'), 'utf8')
    check('Prompt phục hồi gửi stub chứa mẫu cứng',
      promptLog.includes('Restore this old damaged photograph'))



    // 5a. Đổi nền bằng prompt H3 (không có ảnh nền)
    await evalJs(`window.api.edit.queue(${JSON.stringify({
      toolId: 'change-bg', mode: 'single', sources: [plain],
      params: { bgImagePath: '', feather: 3, blendEdges: false },
      h3Prompt: 'Photorealistic empty background scene, no people. Scene: test beach at golden hour.',
      output,
    })})`)
    const bgResult = await waitFor(async () => {
      const rs = await evalJs('window.api.edit.results()')
      const r = (rs || []).find((x) => x.toolId === 'change-bg' && x.sourcePath === plain)
      return r && (r.status === 'done' || r.status === 'failed') ? r : null
    }, 90000, 'change-bg prompt done')
    check('Đổi nền bằng prompt H3 ra kết quả', bgResult.status === 'done' && !!bgResult.resultPath && fs.existsSync(bgResult.resultPath), bgResult.note || bgResult.resultPath)
    check('Đổi nền bằng prompt: ghi chú nền tạo bằng H3', (bgResult.note || '').includes('Nền tạo bằng H3'), bgResult.note)
    const plog2 = fs.readFileSync(path.join(VERIFY, 'prompt-log.jsonl'), 'utf8')
    check('Prompt tạo nền đã gửi tới H3 (stub)', plog2.includes('test beach at golden hour'))


    // 5a2. Biểu cảm: chọn mẫu 2,4 + 1 text tự thêm -> 3 job
    await evalJs(`window.api.edit.queue(${JSON.stringify({
      toolId: 'variant', mode: 'single', sources: [yellow],
      params: { selectedExpressions: [2, 4], customExpressions: ['khóc rơm rớm nước mắt'], strength: 0.6 },
      output,
    })})`)
    await waitFor(async () => {
      const rs = await evalJs('window.api.edit.results()')
      const vs = (rs || []).filter((x) => x.toolId === 'variant' && x.sourcePath === yellow && (x.status === 'done' || x.status === 'failed'))
      return vs.length >= 3 ? true : null
    }, 90000, '3 biểu cảm xong')
    const vrs = (await evalJs('window.api.edit.results()')).filter((x) => x.toolId === 'variant' && x.sourcePath === yellow)
    check('Biểu cảm: ra đúng 3 kết quả (2 mẫu + 1 tự thêm)', vrs.length === 3 && vrs.every((x) => x.status === 'done'), JSON.stringify(vrs.map((x) => x.status)))
    check('Biểu cảm: ghi chú tên biểu cảm từng ảnh', vrs.every((x) => (x.note || '').includes('Biểu cảm:')), JSON.stringify(vrs.map((x) => x.note)))
    // Không trộn lên ảnh gốc: pixel kết quả = pixel output H3 (stub trả
    // sample.png = plain), không phải pha 85/15 với yellow (bóng ma đè ảnh)
    const rawHash = (f) => {
      const { execFileSync: ex } = require('node:child_process')
      const raw = ex('ffmpeg', ['-v', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 64 * 1024 * 1024 })
      return require('node:crypto').createHash('sha256').update(raw).digest('hex')
    }
    check('Biểu cảm: kết quả là nguyên bản H3, không trộn đè ảnh gốc', rawHash(vrs[0].resultPath) === rawHash(plain))
    const plog3 = fs.readFileSync(path.join(VERIFY, 'prompt-log.jsonl'), 'utf8')
    check('Biểu cảm: prompt đúng lựa chọn (nháy mắt + trầm ngâm + text tự thêm)', plog3.includes('playful wink') && plog3.includes('thoughtful expression') && plog3.includes('teary-eyed'))
    check('Biểu cảm: text Việt tự dịch sang mô tả vật lý tiếng Anh', plog3.includes('glistening with tears') && !plog3.includes('rơm rớm'))


    // 5a3. Ghép ảnh theo bố cục: 4 ảnh màu đặc, lưới 2x2, khung 16:9
    const { execFileSync: exf } = require('node:child_process')
    const solid = (name, color) => {
      const f = path.join(VERIFY, name)
      exf('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=c=${color}:s=320x240`, '-frames:v', '1', f])
      return f
    }
    const cRed = solid('c-red.png', 'red')
    const cGreen = solid('c-green.png', 'green')
    const cBlue = solid('c-blue.png', 'blue')
    const cWhite = solid('c-white.png', 'white')
    const probeWH = (f) => {
      const o = exf('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f]).toString().trim()
      const [w, h] = o.split(',').map(Number)
      return { w, h }
    }
    const pixelAt = (f, x, y) => {
      const raw = exf('ffmpeg', ['-v', 'error', '-i', f, '-vf', `crop=1:1:${x}:${y}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1024 * 1024 })
      return [raw[0], raw[1], raw[2]]
    }
    const near = (px, rgb) => rgb.every((v, i) => Math.abs(px[i] - v) <= 12)
    await evalJs(`window.api.edit.runImmediate(${JSON.stringify({
      toolId: 'collage', mode: 'single', sources: [cRed, cGreen, cBlue, cWhite],
      params: { collageCount: 4, layoutId: 'l4-1', aspect: '16:9', outputLongEdge: 1024, gap: 0, bgColor: '#000000' },
      output,
    })})`)
    await waitFor(async () => {
      const rs = await evalJs('window.api.edit.results()')
      const c = (rs || []).find((x) => x.toolId === 'collage' && (x.status === 'done' || x.status === 'failed'))
      return c ? true : null
    }, 60000, 'ghép 2x2 xong')
    const col1 = (await evalJs('window.api.edit.results()')).find((x) => x.toolId === 'collage')
    check('Ghép ảnh: lưới 2x2 xong', col1 && col1.status === 'done', JSON.stringify(col1 && col1.status))
    const wh1 = probeWH(col1.resultPath)
    check('Ghép ảnh: khung 16:9 ra 1024x576', wh1.w === 1024 && wh1.h === 576, JSON.stringify(wh1))
    check('Ghép ảnh: 4 ô đúng thứ tự màu',
      near(pixelAt(col1.resultPath, 256, 144), [255, 0, 0]) &&
      near(pixelAt(col1.resultPath, 768, 144), [0, 128, 0]) &&
      near(pixelAt(col1.resultPath, 256, 432), [0, 0, 255]) &&
      near(pixelAt(col1.resultPath, 768, 432), [255, 255, 255]))
    // Bố cục dọc Lớn trên + 2 dưới; chọn ghép 3 trong 4 ảnh nguồn
    await evalJs(`window.api.edit.runImmediate(${JSON.stringify({
      toolId: 'collage', mode: 'single', sources: [cRed, cGreen, cBlue, cWhite],
      params: { collageCount: 3, layoutId: 'p3-2', aspect: '3:4', outputLongEdge: 800, gap: 0, bgColor: '#000000' },
      output,
    })})`)
    await waitFor(async () => {
      const rs = await evalJs('window.api.edit.results()')
      const cs = (rs || []).filter((x) => x.toolId === 'collage' && (x.status === 'done' || x.status === 'failed'))
      return cs.length >= 2 ? true : null
    }, 60000, 'ghép dọc 3 ảnh xong')
    const col2 = (await evalJs('window.api.edit.results()')).filter((x) => x.toolId === 'collage')[0]
    const wh2 = probeWH(col2.resultPath)
    check('Ghép ảnh: mẫu dọc ra khung 3:4 (600x800)', wh2.w === 600 && wh2.h === 800, JSON.stringify(wh2))
    check('Ghép ảnh: chọn 3 ảnh thì chỉ dùng 3 ảnh đầu, đúng vị trí',
      col2.status === 'done' &&
      near(pixelAt(col2.resultPath, 300, 200), [255, 0, 0]) &&
      near(pixelAt(col2.resultPath, 150, 620), [0, 128, 0]) &&
      near(pixelAt(col2.resultPath, 450, 620), [0, 0, 255]),
      JSON.stringify(col2 && col2.note))

    // Chụp panel Ghép ảnh để soi bộ chọn bố cục
    await clickText('Ghép ảnh')
    await new Promise((r) => setTimeout(r, 600))
    await screenshot('17-collage-layouts.png')
    const colText = await bodyText()
    check('Ghép ảnh: panel có chọn số ảnh + mẫu dọc/ngang', colText.includes('Số ảnh ghép') && colText.includes('Mẫu khung dọc') && colText.includes('Mẫu khung ngang'))
    await clickText('Biểu cảm')
    await new Promise((r) => setTimeout(r, 600))
    await screenshot('18-expression-picker.png')
    const exprText = await bodyText()
    check('Biểu cảm: panel có chip chọn + thêm text', exprText.includes('Biểu cảm mẫu') && exprText.includes('Thêm biểu cảm khác'))


    // 5a4. Thay trang phục: ảnh trang phục (tách trước) + mô tả Việt
    await evalJs(`window.api.edit.queue(${JSON.stringify({
      toolId: 'outfit-change', mode: 'single', sources: [plain],
      params: { outfitImagePath: yellow, extractOutfit: true, outfitText: 'áo dài trắng thêu hoa sen', strength: 0.85 },
      output,
    })})`)
    await waitFor(async () => {
      const rs = await evalJs('window.api.edit.results()')
      const o = (rs || []).find((x) => x.toolId === 'outfit-change' && (x.status === 'done' || x.status === 'failed'))
      return o ? true : null
    }, 90000, 'thay trang phục xong')
    const out1 = (await evalJs('window.api.edit.results()')).find((x) => x.toolId === 'outfit-change')
    check('Thay trang phục: ra kết quả + ghi chú tách trang phục', out1 && out1.status === 'done' && (out1.note || '').includes('tách trang phục'), JSON.stringify(out1 && out1.note))
    const plog4 = fs.readFileSync(path.join(VERIFY, 'prompt-log.jsonl'), 'utf8')
    check('Thay trang phục: có lượt tách trang phục sạch', plog4.includes('Isolate only the outfit'))
    check('Thay trang phục: prompt mặc theo Picture 2 + mô tả đã dịch', plog4.includes('<Picture 2>') && plog4.includes('ao dai'))
    // Chỉ mô tả text, không ảnh trang phục
    await evalJs(`window.api.edit.queue(${JSON.stringify({
      toolId: 'outfit-change', mode: 'single', sources: [plain],
      params: { outfitText: 'váy dạ hội đỏ xẻ tà', strength: 0.85 },
      output,
    })})`)
    await waitFor(async () => {
      const rs = await evalJs('window.api.edit.results()')
      const os = (rs || []).filter((x) => x.toolId === 'outfit-change' && (x.status === 'done' || x.status === 'failed'))
      return os.length >= 2 ? true : null
    }, 90000, 'thay trang phục bằng text xong')
    const plog5 = fs.readFileSync(path.join(VERIFY, 'prompt-log.jsonl'), 'utf8')
    check('Thay trang phục: mô tả Việt dịch sang evening gown', plog5.includes('evening gown'))
    await clickText('Thay trang phục')
    await new Promise((r) => setTimeout(r, 600))
    await screenshot('19-outfit-change.png')
    const outfitText2 = await bodyText()
    check('Thay trang phục: panel có ảnh trang phục + ví dụ', outfitText2.includes('Ảnh trang phục') && outfitText2.includes('áo dài trắng thêu hoa sen'))

    // 5b. Run hàng đợi xong thì dòng "Đang sửa" phải biến mất (v0.3.5:
    // trước đây finishJob không phát finished nên run treo mãi)
    await waitFor(async () => {
      const t = await bodyText()
      return t.includes('0 đang chạy') ? true : null
    }, 15000, '0 đang chạy')
    check('Task list: 0 đang chạy sau khi job hàng đợi xong', true)

    // 5c. Preview giữ alpha: PNG trong suốt thu nhỏ vẫn là PNG (không ép JPEG)
    const rgbaPng = path.join(HOME, 'rgba-test.png')
    await evalJs(`window.api.edit.readDataUrl(${JSON.stringify(rgbaPng)}, 100)`).catch(() => null)
    const { execFileSync } = require('node:child_process')
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=400x400:d=1', '-vf', 'format=rgba,drawbox=x=0:y=0:w=200:h=400:color=black@0:t=fill', '-frames:v', '1', rgbaPng])
    const durl = await evalJs(`window.api.edit.readDataUrl(${JSON.stringify(rgbaPng)}, 100)`)
    check('Preview PNG giữ alpha (data:image/png)', typeof durl === 'string' && durl.startsWith('data:image/png'), String(durl).slice(0, 30))

    // 6. So sánh kéo-thả
    await clickText('So sánh')
    await waitFor(async () => {
      const t = await bodyText()
      return t.includes('TRƯỚC') && t.includes('SAU') ? true : null
    }, 15000, 'popup so sánh')
    check('Popup so sánh TRƯỚC/SAU mở được', true)
    await screenshot('14-edit-compare.png')
    await cdpSend('Input.dispatchKeyEvent', {
      type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27,
    })
    await cdpSend('Input.dispatchKeyEvent', {
      type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27,
    })
    await waitFor(async () => {
      const t = await bodyText()
      return !t.includes('Sửa tiếp từ kết quả') ? true : null
    }, 10000, 'Esc đóng popup so sánh')
    check('Esc đóng popup so sánh', true)

    // Hàng loạt: seg + batch qua IPC
    await clickText('Hàng loạt')
    await sleep(800)
    await screenshot('15-edit-batch.png')
    await evalJs(`window.api.edit.runImmediate(${JSON.stringify({
      toolId: 'compress', mode: 'batch', sources: [yellow, plain],
      params: { format: 'jpg', quality: 80 },
      output,
    })})`)
    const batchResults = await waitFor(async () => {
      const rs = await evalJs('window.api.edit.results()')
      const done = (rs || []).filter((x) => x.toolId === 'compress' && x.status === 'done')
      return done.length >= 2 ? done : null
    }, 30000, 'batch compress done')
    check('Batch nén 2 ảnh ra 2 kết quả', batchResults.length >= 2)

    // 7. Tab Tạo ảnh không lẫn job edit
    await clickText('Xưởng tạo ảnh')
    await sleep(1000)
    const tCreate = await bodyText()
    check('Tab Tạo ảnh không hiện job sửa ảnh', !tCreate.includes('edit-src-zzz'))

    // 7. Phân trang 30 ảnh/trang (v0.3.5): tạo thêm 31 kết quả nén
    const beforeCount = (await evalJs('window.api.edit.results()')).length
    await evalJs(`window.api.edit.runImmediate(${JSON.stringify({
      toolId: 'compress', mode: 'batch',
      sources: Array.from({ length: 31 }, () => plain),
      params: { format: 'jpg', quality: 70 },
      output,
    })})`)
    await waitFor(async () => {
      const rs = await evalJs('window.api.edit.results()')
      return rs && rs.length >= beforeCount + 31 ? true : null
    }, 120000, '31 kết quả nén')
    const totalResults = (await evalJs('window.api.edit.results()')).length
    await sleep(1200)
    const gridInfo = await evalJs(`(() => {
      const grids = [...document.querySelectorAll('div.grid')].filter(g => g.className.includes('grid-cols-2'))
      const g = grids[grids.length - 1]
      return { children: g ? g.children.length : -1, text: document.body.innerText.slice(-300) }
    })()`)
    check('Phân trang: trang 1 hiện đúng 30 card + thanh trang', gridInfo.children === 31, JSON.stringify(gridInfo).slice(0, 200))
    await evalJs(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '2'); b && b.click(); return !!b })()`)
    await sleep(800)
    const grid2 = await evalJs(`(() => {
      const grids = [...document.querySelectorAll('div.grid')].filter(g => g.className.includes('grid-cols-2'))
      const g = grids[grids.length - 1]
      return g ? g.children.length : -1
    })()`)
    check('Phân trang: trang 2 hiện phần còn lại', grid2 === totalResults - 30 + 1, `children=${grid2} total=${totalResults}`)

    // Cài đặt: mục ESRGAN + nút Chọn file
    await clickText('Cài đặt')
    await sleep(800)
    await clickText('Sửa ảnh')
    await waitFor(async () => {
      const t = await bodyText()
      return t.includes('Nâng nét ảnh (ESRGAN)') ? true : null
    }, 15000, 'mục ESRGAN')
    const tSettings = await bodyText()
    check('Cài đặt có nút Chọn file ESRGAN + Ưu tiên model nhẹ',
      tSettings.includes('Chọn file') && tSettings.includes('Ưu tiên model nhẹ'))
    await screenshot('16-edit-settings.png')
  } finally {
    try { app.kill('SIGKILL') } catch {}
    try { stub.kill('SIGKILL') } catch {}
    killLeftovers()
  }

  const failed = RESULTS.filter((r) => !r.ok)
  console.log(`\n${RESULTS.length - failed.length}/${RESULTS.length} PASS`)
  process.exit(failed.length ? 1 : 0)
}

main().catch((e) => {
  console.error('DRIVE FAIL:', e.message)
  process.exit(1)
})
