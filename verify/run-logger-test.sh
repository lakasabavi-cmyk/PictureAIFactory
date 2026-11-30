#!/bin/bash
# Unit test cho logger (v0.1.2): bundle logger.ts rồi chạy assert trên thư
# mục tạm. Không cần Electron/ComfyUI.
set -e
cd "$(dirname "$0")/.."
./node_modules/.bin/esbuild electron/main/logger.ts --bundle --platform=node --format=cjs --outfile=verify/logger-test.cjs --log-level=error
node verify/logger.test.cjs
