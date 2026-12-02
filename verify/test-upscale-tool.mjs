// Test công cụ Upscale (v0.3.1, 02/12/2026):
//  - upscaleTargetFor: hệ số 2x/3x/4x và MP đích 4/8/16, không thu nhỏ.
//  - esrganModelSpec: Lanczos / Anime 2-3-4x / x4plus đúng tên + hệ số.
//  - engineOf: Upscale luôn vào hàng đợi 'gpu-model'.
//  - UPSCALE_SHARPEN: mức nâng nét tăng dần.
// Chạy: node verify/test-upscale-tool.mjs
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tmp = path.join(root, 'verify', '.tmp', 'upscale-test')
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

// ---- upscaleTargetFor ----
const t2 = E.upscaleTargetFor(1024, 768, '2x')
check('2x: 1024x768 → 2048x1536', t2.width === 2048 && t2.height === 1536)
const t4 = E.upscaleTargetFor(800, 600, '4x')
check('4x: 800x600 → 3200x2400', t4.width === 3200 && t4.height === 2400)
const t16 = E.upscaleTargetFor(1024, 1024, '16mp')
check('16mp từ 1024x1024 → ~16MP', t16.width * t16.height >= 15_500_000 && t16.width * t16.height <= 16_500_000, `${t16.width}x${t16.height}`)
const tKeep = E.upscaleTargetFor(4000, 3000, '4mp')
check('4mp trên ảnh 12MP: không thu nhỏ', tKeep.width === 4000 && tKeep.height === 3000)
const t8 = E.upscaleTargetFor(1600, 1200, '8mp')
check('8mp từ 1600x1200 → ~8MP giữ tỉ lệ 4:3', Math.abs(t8.width / t8.height - 4 / 3) < 0.02 && t8.width * t8.height >= 7_700_000 && t8.width * t8.height <= 8_300_000, `${t8.width}x${t8.height}`)
const tBad = E.upscaleTargetFor(1000, 500, 'xyz')
check('tham số lạ → mặc định 2x', tBad.width === 2000 && tBad.height === 1000)

// ---- esrganModelSpec (Lanczos / Anime 2-3-4x / x4plus) ----
check('lanczos → không qua ESRGAN', E.esrganModelSpec('lanczos') === null)
const a2 = E.esrganModelSpec('anime-2x')
check('anime-2x → realesr-animevideov3-x2, hệ số 2', a2?.modelName === 'realesr-animevideov3-x2' && a2?.runScale === 2)
const a3 = E.esrganModelSpec('anime-3x')
check('anime-3x → realesr-animevideov3-x3, hệ số 3', a3?.modelName === 'realesr-animevideov3-x3' && a3?.runScale === 3)
const a4 = E.esrganModelSpec('anime-4x')
check('anime-4x → realesr-animevideov3-x4, hệ số 4', a4?.modelName === 'realesr-animevideov3-x4' && a4?.runScale === 4)
const xp = E.esrganModelSpec('x4plus')
check('x4plus → realesrgan-x4plus, hệ số 4', xp?.modelName === 'realesrgan-x4plus' && xp?.runScale === 4)
check('model lạ → null', E.esrganModelSpec('qwen') === null)

// ---- engineOf ----
check('Upscale Lanczos → gpu-model (hàng đợi)', E.engineOf('upscale', { model: 'lanczos' }) === 'gpu-model')
check('Upscale x4plus → gpu-model', E.engineOf('upscale', { model: 'x4plus' }) === 'gpu-model')
check('Upscale không model → gpu-model', E.engineOf('upscale', {}) === 'gpu-model')

// ---- sharpen ----
const s = E.UPSCALE_SHARPEN
check('nâng nét: none=0 < light < medium < strong', s.none === 0 && s.light > 0 && s.light < s.medium && s.medium < s.strong)

console.log(failures === 0 ? '\nTẤT CẢ PASS' : `\n${failures} mục FAIL`)
process.exit(failures === 0 ? 0 : 1)
