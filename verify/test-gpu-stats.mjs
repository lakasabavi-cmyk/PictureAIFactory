// Test đọc GPU bằng nvidia-smi (v0.3.3, 02/12/2026): VRAM/tải/nhiệt
// phải lấy từ driver như VideoAI Studio — số suy từ ComfyUI đứng im
// ở 1,5/8GB. Kiểm parse CSV + gọi thật qua nvidia-smi giả trên PATH.
// Chạy: node verify/test-gpu-stats.mjs
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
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

const MB = 1024 * 1024
const p = E.parseNvidiaSmiCsv('NVIDIA GeForce RTX 4070 Laptop GPU, 87, 6123, 8188, 66\n')
check('parse đúng dòng nvidia-smi', p != null && p.utilPercent === 87 && p.vramUsedBytes === 6123 * MB && p.vramTotalBytes === 8188 * MB && p.tempC === 66, JSON.stringify(p))
check('dòng rác -> null', E.parseNvidiaSmiCsv('') === null && E.parseNvidiaSmiCsv('a,b') === null && E.parseNvidiaSmiCsv('x, 1, NaN, 0, 50') === null)

// nvidia-smi giả: in số thay đổi theo file đếm để chứng minh không cache cứng.
const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-smi-'))
const counter = path.join(bin, 'count')
fs.writeFileSync(counter, '0')
fs.writeFileSync(
  path.join(bin, 'nvidia-smi'),
  `#!/bin/sh\nc=$(cat ${counter})\nc=$((c+1))\necho $c > ${counter}\necho "NVIDIA GeForce RTX 4070 Laptop GPU, $((40+c)), $((1500+c*100)), 8188, 66"\n`,
  { mode: 0o755 }
)
const oldPath = process.env.PATH
process.env.PATH = `${bin}:${oldPath}`
try {
  const g1 = await E.getGpuStats()
  check('gọi nvidia-smi thật (giả) ra số', g1 != null && g1.vramUsedBytes === 1600 * MB, JSON.stringify(g1))
  await new Promise((r) => setTimeout(r, 1700))
  const g2 = await E.getGpuStats()
  check('sau 1,7s số cập nhật (không treo)', g2 != null && g2.vramUsedBytes === 1700 * MB && g2.utilPercent === 42, JSON.stringify(g2))
} finally {
  process.env.PATH = oldPath
  fs.rmSync(bin, { recursive: true, force: true })
}

console.log(failures === 0 ? '\nTẤT CẢ PASS' : `\n${failures} mục FAIL`)
process.exit(failures === 0 ? 0 : 1)
