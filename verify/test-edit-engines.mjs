// Test engine sửa ảnh v2 (ffmpeg + stats + lịch sử + phục hồi ảnh cũ).
// Chạy: node verify/test-edit-engines.mjs — in PASS/FAIL từng mục,
// exit code khác 0 khi có mục fail. Phần H3 thật không test ở đây
// (cần ComfyUI trên máy Hung) — chỉ test prompt cứng + tiền xử lý.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tmp = path.join(root, 'verify', '.tmp', 'test-run')
fs.rmSync(tmp, { recursive: true, force: true })
fs.mkdirSync(tmp, { recursive: true })
process.env.EDIT_TEST_TMP = tmp

// Sinh LUT + bundle engine với stub electron.
execFileSync('node', ['scripts/generate-luts.mjs'], { cwd: root, stdio: 'pipe' })
execFileSync(
  'npx',
  [
    'esbuild',
    'verify/.tmp/entry.ts',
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

const assets = path.join(root, 'verify', 'demo-assets')
const lutDir = path.join(root, 'resources', 'luts')
const ctx = (source, params = {}) => ({
  source,
  params,
  tmpDir: tmp,
  runId: 'test',
  lutDir,
})
const out = (name) => path.join(tmp, name)
const hash = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')

async function statsOf(p, maxDim = 320) {
  const raw = await E.readRawRgb(p, maxDim)
  return { stats: E.computeStats(raw.data, raw.width, raw.height), raw }
}
function meanSat(raw) {
  let s = 0
  const n = raw.width * raw.height
  for (let i = 0; i < n; i++) {
    const r = raw.data[i * 3]
    const g = raw.data[i * 3 + 1]
    const b = raw.data[i * 3 + 2]
    s += Math.max(r, g, b) - Math.min(r, g, b)
  }
  return s / n
}
function meanLuma(stats) {
  return 0.299 * stats.meanR + 0.587 * stats.meanG + 0.114 * stats.meanB
}

const portrait = path.join(assets, 'source-portrait.png')
const thumb1 = path.join(assets, 'thumb1.jpg')

// --- Probe + stats cơ bản ---
{
  const dims = await E.probeImageSize(thumb1)
  check('probe kích thước', dims.width === 520 && dims.height === 520, `${dims.width}x${dims.height}`)
}

{
  const clean = await statsOf(thumb1)
  const noisyPath = out('noisy.png')
  await E.applyFilter(thumb1, noisyPath, 'noise=alls=45:allf=t+u')
  const noisy = await statsOf(noisyPath)
  check(
    'ước lượng nhiễu: ảnh nhiễu > ảnh sạch',
    noisy.stats.noise > clean.stats.noise + 3,
    `sạch ${clean.stats.noise.toFixed(1)} / nhiễu ${noisy.stats.noise.toFixed(1)}`
  )
  const dnPath = out('denoised.png')
  await E.denoiseOnly(noisyPath, dnPath, undefined, 'test')
  const dn = await statsOf(dnPath)
  check(
    'khử nhiễu giảm mức nhiễu',
    dn.stats.noise < noisy.stats.noise,
    `${noisy.stats.noise.toFixed(1)} → ${dn.stats.noise.toFixed(1)}`
  )
}

// --- Auto-balance ---
{
  const tinted = out('tinted.png')
  await E.applyFilter(portrait, tinted, 'colorchannelmixer=rr=1.35:bb=0.65')
  const before = (await statsOf(tinted)).stats
  const res = await E.toolAutoBalance(ctx(tinted, { mode: 'auto', strength: 90 }))
  const after = (await statsOf(res.outputPath)).stats
  const dBefore = Math.abs(before.meanR - before.meanB)
  const dAfter = Math.abs(after.meanR - after.meanB)
  check(
    'cân bằng tự động giảm ám màu',
    dAfter < dBefore * 0.6,
    `|R-B| ${dBefore.toFixed(1)} → ${dAfter.toFixed(1)}`
  )
}

// --- LUT ---
{
  const before = await statsOf(portrait)
  const res = await E.toolPresetLut(ctx(portrait, { presetId: 'vivid', strength: 100 }))
  const after = await statsOf(res.outputPath)
  check(
    'LUT vivid tăng bão hòa',
    meanSat(after.raw) > meanSat(before.raw) + 3,
    `${meanSat(before.raw).toFixed(1)} → ${meanSat(after.raw).toFixed(1)}`
  )
}

// --- Lighting ---
{
  const before = (await statsOf(portrait)).stats
  const res = await E.toolLighting(
    ctx(portrait, { brightness: 30, contrast: 0, saturation: 0, temp: 0, tint: 0 })
  )
  const after = (await statsOf(res.outputPath)).stats
  check(
    'lighting brightness+30 tăng độ sáng',
    meanLuma(after) > meanLuma(before) + 5,
    `${meanLuma(before).toFixed(1)} → ${meanLuma(after).toFixed(1)}`
  )
}

// --- Straighten (hiệu chuẩn dấu xoay) ---
{
  const horizon = out('horizon.png')
  await E.runFfmpeg([
    '-y', '-v', 'error',
    '-f', 'lavfi', '-i', 'color=c=0x87CEEB:s=640x480',
    '-vf', 'drawbox=x=0:y=240:w=640:h=240:color=0x3a7d44:t=fill,drawbox=x=0:y=238:w=640:h=3:color=white:t=fill',
    '-frames:v', '1', horizon,
  ])
  const tilted = out('tilted.png')
  await E.runFfmpeg([
    '-y', '-v', 'error',
    '-i', horizon,
    '-vf', 'rotate=5*PI/180:ow=rotw(5*PI/180):oh=roth(5*PI/180),crop=iw*0.8:ih*0.8:iw*0.1:ih*0.1',
    '-frames:v', '1', tilted,
  ])
  const raw = await E.readRawRgb(tilted, 320)
  const det = E.detectHorizonAngle(raw.data, raw.width, raw.height)
  check(
    'phát hiện góc chân trời ≈5°',
    det.confident && Math.abs(Math.abs(det.angleDeg) - 5) <= 1.5,
    `góc ${det.angleDeg.toFixed(2)}° confident=${det.confident}`
  )
  const res = await E.toolStraightenCrop(
    ctx(tilted, { autoStraighten: true, ratio: '4:3', maxAngle: 15 })
  )
  const raw2 = await E.readRawRgb(res.outputPath, 320)
  const det2 = E.detectHorizonAngle(raw2.data, raw2.width, raw2.height)
  check(
    'căn thẳng xong góc dư <1.5° (đúng dấu xoay)',
    Math.abs(det2.angleDeg) < 1.5,
    `góc dư ${det2.angleDeg.toFixed(2)}° — ${res.note ?? ''}`
  )
}

// --- Compress / Logo / Collage / Pad ---
{
  const res = await E.toolCompress(ctx(portrait, { format: 'jpg', quality: 60 }))
  check(
    'nén jpg60 nhẹ hơn png gốc',
    fs.statSync(res.outputPath).size < fs.statSync(portrait).size,
    `${fs.statSync(portrait).size} → ${fs.statSync(res.outputPath).size} byte`
  )
}

{
  const logo = out('logo.png')
  await E.runFfmpeg([
    '-y', '-v', 'error',
    '-f', 'lavfi', '-i', 'color=c=red:s=100x100',
    '-frames:v', '1', logo,
  ])
  const res = await E.toolLogo(
    ctx(portrait, { logoPath: logo, position: 'br', scalePct: 25, opacity: 100, marginPx: 10 })
  )
  const dims = await E.probeImageSize(res.outputPath)
  const srcDims = await E.probeImageSize(portrait)
  const rawOut = { data: await E.readRawRgbSized(res.outputPath, dims.width, dims.height), width: dims.width, height: dims.height }
  const rawSrc = { data: await E.readRawRgbSized(portrait, srcDims.width, srcDims.height), width: srcDims.width, height: srcDims.height }
  // Vùng mẫu nằm hẳn trong logo (logo 25% bề rộng, margin 10px).
  const cornerMean = (raw, ch) => {
    let s = 0
    let n = 0
    for (let y = raw.height - 60; y < raw.height - 25; y++) {
      for (let x = raw.width - 60; x < raw.width - 25; x++) {
        s += raw.data[(y * raw.width + x) * 3 + ch]
        n++
      }
    }
    return s / n
  }
  check(
    'logo: giữ kích thước + góc dưới-phải thành màu logo đỏ',
    dims.width === srcDims.width &&
      dims.height === srcDims.height &&
      cornerMean(rawOut, 0) > 240 &&
      cornerMean(rawOut, 1) < 40 &&
      cornerMean(rawSrc, 1) > 80,
    `R ${cornerMean(rawSrc, 0).toFixed(0)}→${cornerMean(rawOut, 0).toFixed(0)}, G ${cornerMean(rawSrc, 1).toFixed(0)}→${cornerMean(rawOut, 1).toFixed(0)}`
  )
}

{
  const res = await E.toolCollage(
    [thumb1, path.join(assets, 'thumb2.jpg'), path.join(assets, 'thumb3.jpg'), path.join(assets, 'thumb4.jpg')],
    { layout: 'grid', columns: 2, gap: 8, bgColor: '#111827' },
    tmp,
    'test'
  )
  const dims = await E.probeImageSize(res.outputPath)
  check(
    'collage grid 2 cột: rộng ≈2 ô',
    dims.width >= 1280 && dims.width <= 1400 && dims.height >= 1280,
    `${dims.width}x${dims.height}`
  )
}

{
  const padded = out('padded.png')
  const { width } = await E.padCanvas({
    input: thumb1,
    output: padded,
    left: 50,
    right: 50,
    top: 0,
    bottom: 0,
    color: 'black',
  })
  check('pad mở rộng +100px chiều rộng', width === 620, `rộng ${width}`)
}

// --- Composite mask: ngoài mask giữ pixel gốc 100% ---
{
  const origPng = out('orig.png')
  await E.convertImage(thumb1, origPng, {})
  const edited = out('edited.png')
  await E.applyFilter(origPng, edited, 'negate')
  const mask = out('mask.png')
  await E.runFfmpeg([
    '-y', '-v', 'error',
    '-f', 'lavfi', '-i', 'color=c=black:s=520x520',
    '-vf', 'drawbox=x=0:y=0:w=260:h=520:color=white:t=fill',
    '-frames:v', '1', mask,
  ])
  const comp = out('comp.png')
  await E.compositeWithMask({
    original: origPng,
    edited,
    maskPath: mask,
    output: comp,
    featherPx: 1,
    strength: 1,
  })
  const rawComp = { data: await E.readRawRgbSized(comp, 520, 520) }
  const rawOrig = { data: await E.readRawRgbSized(origPng, 520, 520) }
  const rawEd = { data: await E.readRawRgbSized(edited, 520, 520) }
  let rightSame = true
  let leftEdited = true
  for (let y = 10; y < 510 && (rightSame || leftEdited); y += 7) {
    for (let x = 300; x < 510; x += 7) {
      const i = (y * 520 + x) * 3
      if (
        rawComp.data[i] !== rawOrig.data[i] ||
        rawComp.data[i + 1] !== rawOrig.data[i + 1] ||
        rawComp.data[i + 2] !== rawOrig.data[i + 2]
      ) {
        rightSame = false
      }
    }
    for (let x = 10; x < 220; x += 7) {
      const i = (y * 520 + x) * 3
      if (
        rawComp.data[i] !== rawEd.data[i] ||
        rawComp.data[i + 1] !== rawEd.data[i + 1] ||
        rawComp.data[i + 2] !== rawEd.data[i + 2]
      ) {
        leftEdited = false
      }
    }
  }
  check('ghép mask: ngoài mask = pixel gốc 100%', rightSame)
  check('ghép mask: trong mask = ảnh đã sửa', leftEdited)
}

// --- Thay nền màu với mask tổng hợp ---
{
  const origPng = out('orig.png')
  const mask = out('mask-center.png')
  await E.runFfmpeg([
    '-y', '-v', 'error',
    '-f', 'lavfi', '-i', 'color=c=black:s=520x520',
    '-vf', 'drawbox=x=160:y=160:w=200:h=200:color=white:t=fill',
    '-frames:v', '1', mask,
  ])
  const bgOut = out('bg-red.png')
  await E.removeBgWithMask({
    source: origPng,
    maskPath: mask,
    output: bgOut,
    outputMode: 'color',
    bgColor: '#ff0000',
    feather: 2,
    tmpDir: tmp,
  })
  const raw = { data: await E.readRawRgbSized(bgOut, 520, 520) }
  const rawSrc = { data: await E.readRawRgbSized(origPng, 520, 520) }
  const px = (r, x, y) => [r.data[(y * 520 + x) * 3], r.data[(y * 520 + x) * 3 + 1], r.data[(y * 520 + x) * 3 + 2]]
  const corner = px(raw, 5, 5)
  const center = px(raw, 260, 260)
  const centerSrc = px(rawSrc, 260, 260)
  check(
    'thay nền màu: góc = màu nền, giữa = ảnh gốc',
    Math.abs(corner[0] - 255) <= 12 && corner[1] <= 12 && corner[2] <= 12 &&
      Math.abs(center[0] - centerSrc[0]) <= 12 &&
      Math.abs(center[1] - centerSrc[1]) <= 12 &&
      Math.abs(center[2] - centerSrc[2]) <= 12,
    `góc [${corner}] giữa [${center}] gốc [${centerSrc}]`
  )
}

// --- ESRGAN thiếu exe ---
{
  check(
    'findEsrganExe đường dẫn rác → null',
    E.findEsrganExe('/khong-ton-tai/realesrgan.exe') === null
  )
  let errMsg = ''
  try {
    await E.upscaleImage({
      input: thumb1,
      output: out('up.png'),
      scale: 2,
      model: 'light',
      esrganPath: '/khong-ton-tai/x.exe',
      appPath: root,
      runId: 'test',
      tmpDir: tmp,
    })
  } catch (e) {
    errMsg = e.message
  }
  check('nâng nét thiếu exe → lỗi tiếng Việt rõ ràng', errMsg.includes('Real-ESRGAN'), errMsg.slice(0, 80))
}

// --- Prompt cứng (04:32) + engine restore-old ---
{
  const base = { mode: 'single', sources: [], params: {}, output: {} }
  const p1 = E.resolveEditPrompt({ ...base, toolId: 'prompt-edit', requestText: 'thêm chiếc mũ đỏ' })
  check(
    'prompt-edit dùng mẫu cứng',
    p1.startsWith('Edit the reference image: thêm chiếc mũ đỏ') &&
      p1.includes('same person, same face')
  )
  const p2 = E.resolveEditPrompt({ ...base, toolId: 'replace-region', requestText: 'đổi thành ghế gỗ' })
  check('replace-region dùng mẫu vùng đánh dấu', p2.includes('in the marked area, đổi thành ghế gỗ'))
  const p3 = E.resolveEditPrompt({ ...base, toolId: 'prompt-edit', h3Prompt: 'MY PROMPT', requestText: 'x' })
  check('h3Prompt dùng nguyên văn', p3 === 'MY PROMPT')
  check('engineOf restore-old = h3', E.engineOf('restore-old', {}) === 'h3')
  const rp = E.restorePrompt({})
  check(
    'restorePrompt mặc định đủ câu',
    rp.includes('Remove scratches, cracks') &&
      rp.includes('Repair faded, yellowed') &&
      rp.includes('Recover fine detail') &&
      rp.includes('do not modernize')
  )
  const rp2 = E.restorePrompt({ fixScratches: false, colorize: true })
  check(
    'restorePrompt theo toggle',
    !rp2.includes('Remove scratches') && rp2.includes('Colorize the black-and-white')
  )
}

// --- Phục hồi ảnh cũ: tiền xử lý ---
{
  const old = out('old-photo.png')
  await E.runFfmpeg([
    '-y', '-v', 'error',
    '-i', portrait,
    '-vf', 'colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131,eq=contrast=0.7:brightness=0.05,noise=alls=25:allf=t,drawbox=x=100:y=0:w=2:h=ih:color=white@0.6:t=fill,drawbox=x=0:y=150:w=iw:h=2:color=black@0.5:t=fill',
    '-frames:v', '1', old,
  ])
  const oldStats = (await statsOf(old)).stats
  const cleaned = await E.preCleanOldPhoto(old, tmp, 'test')
  const cleanStats = (await statsOf(cleaned)).stats
  check(
    'tiền xử lý ảnh cũ: giảm ố vàng (kênh màu cân bằng hơn)',
    Math.abs(cleanStats.meanR - cleanStats.meanB) <
      Math.abs(oldStats.meanR - oldStats.meanB),
    `|R-B| ${Math.abs(oldStats.meanR - oldStats.meanB).toFixed(1)} → ${Math.abs(cleanStats.meanR - cleanStats.meanB).toFixed(1)}`
  )
  check(
    'tiền xử lý ảnh cũ: giảm nhiễu hạt',
    cleanStats.noise < oldStats.noise,
    `${oldStats.noise.toFixed(1)} → ${cleanStats.noise.toFixed(1)}`
  )
}

// --- Lịch sử không phá hủy: 2 bước nối tiếp + sidecar ---
{
  const workDir = path.join(tmp, 'history')
  fs.mkdirSync(workDir, { recursive: true })
  const original = path.join(workDir, 'original.png')
  fs.copyFileSync(portrait, original)
  const originalHash = hash(original)

  const addTestResult = (req, sourcePath, resultFile) => {
    const id = E.newResultId()
    const chain = E.buildHistory(req, sourcePath, { note: 'test' })
    return E.addResult({
      id,
      toolId: req.toolId,
      sourcePath,
      history: chain.history,
      originalPath: chain.originalPath,
      resultPath: E.adoptResultFile(id, resultFile),
      status: 'done',
      createdAt: Date.now(),
      output: req.output,
    })
  }

  // Bước 1: cân bằng → Chấp nhận vào đúng thư mục gốc, prefix rỗng:
  // đích trùng file gốc → phải tự thêm hậu tố _edit, không ghi đè.
  const req1 = {
    toolId: 'auto-balance',
    mode: 'single',
    sources: [original],
    params: { mode: 'auto', strength: 80 },
    output: { dir: workDir, prefix: '', format: 'keep', skipExisting: false, keepSubfolders: false },
  }
  const step1 = await E.toolAutoBalance(ctx(original, req1.params))
  const rec1 = addTestResult(req1, original, step1.outputPath)
  const accepted1 = await E.acceptResult(rec1.id)
  check(
    'chấp nhận không ghi đè ảnh gốc (hậu tố _edit)',
    accepted1.savedPath === path.join(workDir, 'original_edit.png') &&
      hash(original) === originalHash,
    accepted1.savedPath
  )
  const sidecar1 = JSON.parse(
    fs.readFileSync(path.join(workDir, 'original_edit.edit.json'), 'utf8')
  )
  check(
    'sidecar bước 1: 1 operation + gốc đúng',
    sidecar1.operations.length === 1 &&
      sidecar1.operations[0].toolId === 'auto-balance' &&
      sidecar1.original.path === original &&
      sidecar1.current === 'original_edit.png'
  )
  const saved1Hash = hash(accepted1.savedPath)

  // Bước 2: nén trên kết quả bước 1 → Chấp nhận format png vào cùng thư
  // mục: đích original_edit.png đã có khác nội dung → hậu tố _edit tiếp.
  const req2 = {
    toolId: 'compress',
    mode: 'single',
    sources: [accepted1.savedPath],
    params: { format: 'jpg', quality: 80 },
    output: { dir: workDir, prefix: '', format: 'png', skipExisting: false, keepSubfolders: false },
  }
  const step2 = await E.toolCompress(ctx(accepted1.savedPath, req2.params))
  const rec2 = addTestResult(req2, accepted1.savedPath, step2.outputPath)
  const accepted2 = await E.acceptResult(rec2.id)
  check(
    'chấp nhận bước 2 không ghi đè file bước 1',
    accepted2.savedPath === path.join(workDir, 'original_edit_edit.png') &&
      hash(accepted1.savedPath) === saved1Hash &&
      hash(original) === originalHash,
    accepted2.savedPath
  )
  const sidecar2 = JSON.parse(
    fs.readFileSync(path.join(workDir, 'original_edit_edit.edit.json'), 'utf8')
  )
  check(
    'sidecar bước 2: đúng 2 operations đúng thứ tự',
    sidecar2.operations.length === 2 &&
      sidecar2.operations[0].toolId === 'auto-balance' &&
      sidecar2.operations[1].toolId === 'compress' &&
      sidecar2.original.path === original &&
      sidecar2.current === 'original_edit_edit.png',
    sidecar2.operations.map((o) => o.toolId).join(' → ')
  )
  check(
    'record trả history 2 bước cho UI',
    (accepted2.history ?? []).length === 2
  )

  // Chuỗi lịch sử đọc lại được từ sidecar khi store đã trống.
  E.saveResults([])
  const chain = E.resolveChain(accepted2.savedPath)
  check(
    'resolveChain đọc sidecar khi store trống',
    chain.history.length === 2 && chain.originalPath === original
  )

  // skipExisting: đích đã có → bỏ qua, file đích giữ nguyên nội dung.
  const rec3 = addTestResult(
    {
      toolId: 'compress',
      mode: 'single',
      sources: [accepted2.savedPath],
      params: { format: 'jpg', quality: 70 },
      output: { dir: workDir, prefix: '', format: 'png', skipExisting: true, keepSubfolders: false },
    },
    accepted2.savedPath,
    step2.outputPath
  )
  const saved2Hash = hash(accepted2.savedPath)
  const accepted3 = await E.acceptResult(rec3.id)
  check(
    'skipExisting giữ nguyên ngữ nghĩa bỏ qua ghi đè',
    accepted3.savedPath === accepted2.savedPath &&
      (accepted3.note ?? '').includes('bỏ qua ghi đè') &&
      hash(accepted2.savedPath) === saved2Hash,
    accepted3.note ?? ''
  )
}

console.log(
  failures === 0
    ? '\nTẤT CẢ PASS'
    : `\n${failures} mục FAIL`
)
process.exit(failures === 0 ? 0 : 1)
