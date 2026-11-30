#!/bin/bash
# Đóng gói bản test bằng electron-builder (linux, unpackaged) để
# app.isPackaged=true — bản release thật. Chạy sau mỗi `npm run build`
# trước khi chạy verify/drive.cjs.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
./node_modules/.bin/electron-builder --linux --dir
echo "packaged: $ROOT/release/linux-unpacked/xuong-anh-h3"
