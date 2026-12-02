// Stub module 'electron' cho test engine trên Node thuần:
// app.getPath trỏ vào thư mục tạm của lượt test (biến EDIT_TEST_TMP).
const path = require('node:path')
const fs = require('node:fs')

const tmp = process.env.EDIT_TEST_TMP || path.join(__dirname, '.tmp', 'userData')
const userData = path.join(tmp, 'userData')
fs.mkdirSync(userData, { recursive: true })

module.exports = {
  app: {
    getPath: () => userData,
    getAppPath: () => path.resolve(__dirname, '..'),
  },
  dialog: {
    showOpenDialog: async () => ({ canceled: true, filePaths: [] }),
  },
  ipcMain: { handle: () => {} },
  BrowserWindow: class {},
}
