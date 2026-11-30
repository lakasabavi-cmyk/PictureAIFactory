#!/bin/bash
# Unit test cho graphToApi (bug mode 2/4, tính năng 9): bundle comfy.ts rồi
# chạy assert trên file workflow thật. Không cần Electron/ComfyUI.
set -e
cd "$(dirname "$0")/.."
./node_modules/.bin/esbuild electron/main/comfy.ts --bundle --platform=node --format=cjs --outfile=verify/comfy-test.cjs --log-level=error
node verify/graphToApi.test.cjs
