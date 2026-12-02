// Test sửa lỗi hậu kỳ chân dung (02/12/2026):
//  1) Quầng tròn quanh mắt + quầng chữ nhật quanh miệng (biên cứng cũ)
//     → đo bước nhảy luma tại biên cũ, so logic CŨ (cài lại tại đây) vs MỚI.
//  2) Mịn quá mức → reinjectDetail phải trả lại năng lượng chi tiết mịn
//     mà vẫn giữ vết thâm đã được làm mờ (tần số thấp).
//  3) Mask elip: tâm 255, góc 0, chuyển mép mượt (không bước nhảy).
// Chạy: node verify/test-portrait-fix.mjs
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tmp = path.join(root, 'verify', '.tmp', 'portrait-fix')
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

// ---- Ảnh tổng hợp: da sáng đều (vùng bóng dầu) + hạt mịn + 1 vết thâm ----
const W = 640
const H = 640
const buf = Buffer.alloc(W * H * 3)
let seed = 42
const rnd = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648
  return seed / 2147483648
}
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3
    const grain = (rnd() - 0.5) * 14 // hạt da ±7
    let r = 232 + grain
    let g = 205 + grain
    let b = 185 + grain
    // Vết thâm tần số thấp tại (180,180) bán kính 18: tối đi 45.
    const dBlemish = Math.hypot(x - 180, y - 180)
    if (dBlemish < 18) {
      const k = 1 - dBlemish / 18
      r -= 45 * k
      g -= 45 * k
      b -= 45 * k
    }
    buf[i] = Math.max(0, Math.min(255, Math.round(r)))
    buf[i + 1] = Math.max(0, Math.min(255, Math.round(g)))
    buf[i + 2] = Math.max(0, Math.min(255, Math.round(b)))
  }
}
const srcPath = path.join(tmp, 'synth.png')
await E.writeRawRgb(buf, W, H, srcPath)
// Bản không hạt để đo bước nhảy biên (hạt da làm nhiễu phép đo).
const cleanBuf = Buffer.alloc(W * H * 3)
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3
    cleanBuf[i] = 232
    cleanBuf[i + 1] = 205
    cleanBuf[i + 2] = 185
  }
}
const cleanPath = path.join(tmp, 'synth-clean.png')
await E.writeRawRgb(cleanBuf, W, H, cleanPath)

// Mặt giả: box 0.2–0.8, mắt tại (0.38,0.42)/(0.62,0.42), miệng y 0.68.
const face = {
  box: { x: 0.2, y: 0.2, w: 0.6, h: 0.6 },
  landmarks: [
    { x: 0.38, y: 0.42 },
    { x: 0.62, y: 0.42 },
    { x: 0.5, y: 0.55 },
    { x: 0.42, y: 0.68 },
    { x: 0.58, y: 0.68 },
  ],
}
const fw = face.box.w * W
const eyeR = Math.max(3, fw * 0.09)
const eyeL = { x: 0.38 * W, y: 0.42 * H }
const mouthCx = 0.5 * W
const mouthCy = 0.68 * H
const mouthW = 0.16 * W

// ---- Logic CŨ (biên cứng) cài lại để đối chứng trên cùng buffer ----
function oldLogic(src) {
  const b = Buffer.from(src)
  const smooth = (v, lo, hi) => {
    const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)))
    return t * t * (3 - 2 * t)
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3
      let r = b[i]
      let g = b[i + 1]
      let bl = b[i + 2]
      const luma = 0.299 * r + 0.587 * g + 0.114 * bl
      const satv = Math.max(r, g, bl) - Math.min(r, g, bl)
      const inEye =
        Math.hypot(x - eyeL.x, y - eyeL.y) < eyeR * 1.7 ||
        Math.hypot(x - 0.62 * W, y - eyeL.y) < eyeR * 1.7
      const inMouth =
        Math.abs(x - mouthCx) < mouthW * 0.6 && Math.abs(y - mouthCy) < mouthW * 0.3
      if (!inEye && !inMouth) {
        const w = smooth(luma, 175, 235) * (1 - smooth(satv, 40, 90))
        if (w > 0) {
          const f = 1 - ((luma - 175) / Math.max(1, luma)) * 0.55 * 0.6 * w
          r *= f
          g *= f
          bl *= f
        }
      }
      b[i] = Math.max(0, Math.min(255, Math.round(r)))
      b[i + 1] = Math.max(0, Math.min(255, Math.round(g)))
      b[i + 2] = Math.max(0, Math.min(255, Math.round(bl)))
    }
  }
  return b
}

// Bước nhảy luma lớn nhất giữa 2 pixel kề nhau dọc hàng ngang qua tâm mắt,
// chỉ tính vùng quanh biên tròn cũ (eyeR*1.7) — bỏ qua hạt da bằng cách
// lấy trung bình cột 5 hàng.
function maxStepNearEye(b) {
  const yC = Math.round(eyeL.y)
  const lumaAt = (x) => {
    let s = 0
    for (let dy = -10; dy <= 10; dy++) {
      const i = ((yC + dy) * W + x) * 3
      s += 0.299 * b[i] + 0.587 * b[i + 1] + 0.114 * b[i + 2]
    }
    return s / 21
  }
  let maxStep = 0
  const xFrom = Math.round(eyeL.x + eyeR * 1.7) - 14
  const xTo = Math.round(eyeL.x + eyeR * 1.7) + 14
  for (let x = xFrom; x < xTo; x++) {
    maxStep = Math.max(maxStep, Math.abs(lumaAt(x + 1) - lumaAt(x)))
  }
  return maxStep
}
function maxStepNearMouth(b) {
  const xC = Math.round(mouthCx)
  const lumaAt = (y) => {
    let s = 0
    for (let dx = -10; dx <= 10; dx++) {
      const i = (y * W + xC + dx) * 3
      s += 0.299 * b[i] + 0.587 * b[i + 1] + 0.114 * b[i + 2]
    }
    return s / 21
  }
  let maxStep = 0
  const yFrom = Math.round(mouthCy + mouthW * 0.3) - 14
  const yTo = Math.round(mouthCy + mouthW * 0.3) + 14
  for (let y = yFrom; y < yTo; y++) {
    maxStep = Math.max(maxStep, Math.abs(lumaAt(y + 1) - lumaAt(y)))
  }
  return maxStep
}

const oldBuf = oldLogic(cleanBuf)
const oldEye = maxStepNearEye(oldBuf)
const oldMouth = maxStepNearMouth(oldBuf)
console.log(`  [đối chứng] bước nhảy biên mắt logic cũ: ${oldEye.toFixed(2)}, biên miệng: ${oldMouth.toFixed(2)}`)

// ---- Logic MỚI qua engine thật ----
const adjustedPath = await E.applyFaceDetailAdjustments({
  image: cleanPath,
  faces: [face],
  teeth: 50,
  eyes: 40,
  oil: 60,
})
const newBuf = await E.readRawRgbSized(adjustedPath, W, H)
const newEye = maxStepNearEye(newBuf)
const newMouth = maxStepNearMouth(newBuf)
console.log(`  [mới] bước nhảy biên mắt: ${newEye.toFixed(2)}, biên miệng: ${newMouth.toFixed(2)}`)
check('biên cũ thật sự có bước nhảy (đối chứng hợp lệ)', oldEye > 2 && oldMouth > 2,
  `mắt ${oldEye.toFixed(2)}, miệng ${oldMouth.toFixed(2)}`)
check('hết quầng tròn quanh mắt (bước nhảy < 1/3 cũ và < 1.2)', newEye < oldEye / 3 && newEye < 1.2,
  `mới ${newEye.toFixed(2)} vs cũ ${oldEye.toFixed(2)}`)
check('hết quầng chữ nhật quanh miệng (bước nhảy < 1/3 cũ và < 1.2)', newMouth < oldMouth / 3 && newMouth < 1.2,
  `mới ${newMouth.toFixed(2)} vs cũ ${oldMouth.toFixed(2)}`)

// ---- reinjectDetail: trả hạt da, giữ vết thâm đã mờ ----
const smoothedPath = path.join(tmp, 'smoothed.png')
await E.applyFilter(srcPath, smoothedPath, 'gblur=sigma=8')
const detailedPath = await E.reinjectDetail(srcPath, smoothedPath, 0.6)
function hfEnergy(b) {
  // Năng lượng tần số cao xấp xỉ: trung bình |pixel − trung bình 3x3| kênh R.
  let s = 0
  let n = 0
  for (let y = 300; y < 340; y++) {
    for (let x = 300; x < 340; x++) {
      let avg = 0
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) avg += b[((y + dy) * W + x + dx) * 3]
      avg /= 9
      s += Math.abs(b[(y * W + x) * 3] - avg)
      n++
    }
  }
  return s / n
}
function blemishDepth(b) {
  const at = (x, y) => b[(y * W + x) * 3]
  return at(180, 140) - at(180, 180) // nền trừ tâm vết thâm
}
const smoothBuf = await E.readRawRgbSized(smoothedPath, W, H)
const detailBuf = await E.readRawRgbSized(detailedPath, W, H)
const hfOrig = hfEnergy(buf)
const hfSmooth = hfEnergy(smoothBuf)
const hfDetail = hfEnergy(detailBuf)
console.log(`  [chi tiết] HF gốc ${hfOrig.toFixed(2)}, sau mịn ${hfSmooth.toFixed(2)}, sau trả chi tiết ${hfDetail.toFixed(2)}`)
check('trả lại ≥50% hạt da gốc', hfDetail >= hfOrig * 0.5, `${hfDetail.toFixed(2)} vs gốc ${hfOrig.toFixed(2)}`)
check('vết thâm vẫn mờ đi (không bị trả lại)', blemishDepth(detailBuf) < blemishDepth(buf) * 0.6,
  `sâu vết: gốc ${blemishDepth(buf)}, sau sửa ${blemishDepth(detailBuf)}`)

// ---- Mask elip ----
const maskPath = await E.featherEllipseMask(400, 400, 200, 200, 130, 160)
const maskBuf = await E.readRawRgbSized(maskPath, 400, 400)
const at = (x, y) => maskBuf[(y * 400 + x) * 3]
let maxMaskStep = 0
for (let x = 0; x < 399; x++) maxMaskStep = Math.max(maxMaskStep, Math.abs(at(x + 1, 200) - at(x, 200)))
check('mask elip: tâm 255, góc 0', at(200, 200) === 255 && at(2, 2) === 0)
check('mask elip: mép mượt (bước ≤ 8/255 mỗi pixel)', maxMaskStep <= 8, `bước lớn nhất ${maxMaskStep}`)

console.log(failures === 0 ? '\nTẤT CẢ PASS' : `\n${failures} mục FAIL`)
process.exit(failures === 0 ? 0 : 1)
