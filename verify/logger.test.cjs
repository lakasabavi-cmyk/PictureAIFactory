// Unit test cho logger (v0.1.2): ghi dòng + xoay file khi > 1 MB.
// Bundle logger.ts rồi chạy assert trên thư mục tạm. Không cần Electron.
const { initLogger, log, getLogPath, readLogTail, clearLog, MAX_LOG_BYTES } = require('./logger-test.cjs')
const fs = require('fs')
const os = require('node:os')
const path = require('node:path')

const assert = (c, msg) => { if (!c) { console.error('FAIL:', msg); process.exitCode = 1 } else console.log('PASS:', msg) }

// 0. Chưa init thì log() lặng lẽ bỏ qua, không throw.
let threw = false
try { log('info', 'chua-init') } catch { threw = true }
assert(!threw, 'log() trước khi init không throw')
assert(getLogPath() === '', 'getLogPath trước khi init trả rỗng')

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xa3-logger-'))
initLogger(dir)
assert(getLogPath() === path.join(dir, 'logs', 'app.log'), 'getLogPath trỏ đúng userData/logs/app.log')

// 1. Ghi dòng có timestamp + level + chi tiết JSON.
log('info', 'App khởi động', { version: '0.1.0' })
log('error', 'Submit lỗi', { node: 18 })
const file = getLogPath()
const text = fs.readFileSync(file, 'utf8')
const lines = text.trim().split('\n')
assert(lines.length === 2, 'ghi đúng 2 dòng log')
assert(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} \[info\] App khởi động \{"version":"0\.1\.0"\}$/.test(lines[0]), 'dòng 1 đúng dạng timestamp + [info] + message + JSON')
assert(lines[1].includes('[error] Submit lỗi {"node":18}'), 'dòng 2 ghi level error + chi tiết')

// 2. Đọc N dòng cuối.
log('info', 'dòng ba')
assert(readLogTail(2).split('\n').length === 2, 'readLogTail(2) trả đúng 2 dòng cuối')
assert(readLogTail(2).includes('dòng ba'), 'readLogTail lấy được dòng mới nhất')
assert(readLogTail(200).split('\n').length === 3, 'readLogTail(200) trả hết 3 dòng')

// 3. Xoay file khi > 1 MB: ghi file cũ > 1 MB rồi log -> thành app.log.1, app.log mới chỉ có dòng mới.
fs.writeFileSync(file, 'x'.repeat(MAX_LOG_BYTES + 1))
log('info', 'sau-xoay')
const rotated = file + '.1'
assert(fs.existsSync(rotated), 'file > 1 MB được xoay thành app.log.1')
assert(fs.statSync(rotated).size > MAX_LOG_BYTES, 'app.log.1 giữ nguyên nội dung cũ > 1 MB')
const fresh = fs.readFileSync(file, 'utf8')
assert(fresh.includes('sau-xoay') && fresh.trim().split('\n').length === 1, 'app.log mới chỉ có dòng sau xoay')

// 4. Xóa log.
clearLog()
assert(fs.statSync(file).size === 0, 'clearLog xóa trắng file log')
assert(readLogTail() === '', 'readLogTail sau khi xóa trả rỗng')

// Dọn thư mục tạm.
fs.rmSync(dir, { recursive: true, force: true })
console.log('DONE')
