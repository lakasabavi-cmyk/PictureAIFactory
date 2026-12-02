// Test số VRAM trên thanh status (v0.3.2, 02/12/2026): header phải
// hiện VRAM của CARD (vram_total/vram_free toàn thiết bị), không phải
// vùng nhớ PyTorch của riêng ComfyUI đang giữ chỗ (torch_vram_* —
// lỗi "82,2 MB/576 MB" trên máy Hung, card RTX 4070 8GB).
// Chạy: node verify/test-status-vram.mjs
import { execFileSync } from 'node:child_process'
import http from 'node:http'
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
let statsBody = {}
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' })
  if ((req.url || '').startsWith('/system_stats')) res.end(JSON.stringify(statsBody))
  else if ((req.url || '').startsWith('/queue')) res.end(JSON.stringify({ queue_running: [], queue_pending: [] }))
  else res.end('{}')
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const url = `http://127.0.0.1:${server.address().port}`
try {
  // Đúng dạng máy Hung: card 8188MB, trống 2000MB; torch giữ 576MB, dùng 82MB.
  statsBody = {
    devices: [
      {
        name: 'cuda:0 NVIDIA GeForce RTX 4070 Laptop GPU',
        type: 'cuda',
        vram_total: 8188 * MB,
        vram_free: 2000 * MB,
        torch_vram_total: 576 * MB,
        torch_vram_free: 494 * MB,
      },
    ],
  }
  const s1 = await E.getStatus(url)
  const d1 = s1.devices[0]
  check('tổng VRAM = của card 8188MB, không phải 576MB torch', d1.vram_total === 8188 * MB, `${d1.vram_total / MB}MB`)
  check('VRAM đã dùng = 6188MB (tổng card − trống card)', d1.vram_used === 6188 * MB, `${d1.vram_used / MB}MB`)

  // Thiết bị không báo vram_total → lùi sang số torch.
  statsBody = {
    devices: [
      {
        name: 'cuda:0',
        type: 'cuda',
        torch_vram_total: 576 * MB,
        torch_vram_free: 494 * MB,
      },
    ],
  }
  const s2 = await E.getStatus(url)
  const d2 = s2.devices[0]
  check('thiếu số card → lùi sang torch (576MB, dùng 82MB)', d2.vram_total === 576 * MB && d2.vram_used === 82 * MB, `${d2.vram_total / MB}/${d2.vram_used / MB}MB`)
} finally {
  server.close()
}

console.log(failures === 0 ? '\nTẤT CẢ PASS' : `\n${failures} mục FAIL`)
process.exit(failures === 0 ? 0 : 1)
