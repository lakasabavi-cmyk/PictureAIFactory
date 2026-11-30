import type { XuongAnhH3API } from '../../electron/preload/index'

declare global {
  interface Window {
    electronAPI: XuongAnhH3API
  }
}

export {}
