import type { EditAPI } from '../../types/electron'
import { tr } from '../../lib/i18n'

/** Lấy API sửa ảnh từ preload. Hợp đồng: preload expose window.api.edit;
 *  dự phòng cả trường hợp main gắn edit vào electronAPI sẵn có. */
export function editApi(): EditAPI {
  const w = window as unknown as {
    api?: { edit?: unknown }
    electronAPI?: { edit?: unknown }
  }
  const found = w.api?.edit ?? w.electronAPI?.edit
  if (!found) {
    throw new Error(
      tr('Tính năng sửa ảnh chưa sẵn sàng (main process chưa đăng ký kênh edit)')
    )
  }
  return found as EditAPI
}

export function hasEditApi(): boolean {
  const w = window as unknown as {
    api?: { edit?: unknown }
    electronAPI?: { edit?: unknown }
  }
  return Boolean(w.api?.edit ?? w.electronAPI?.edit)
}

export function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

/** Tên file từ đường dẫn (cả \ và /). */
export function baseName(p: string): string {
  const parts = p.split(/[\\/]/)
  return parts[parts.length - 1] || p
}

/** Thư mục chứa file. */
export function dirName(p: string): string {
  const idx = Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/'))
  return idx > 0 ? p.slice(0, idx) : ''
}

export function fmtDuration(ms?: number): string {
  if (ms == null || !Number.isFinite(ms)) return ''
  return `${(ms / 1000).toFixed(1)}s`
}

export function fmtTokens(n: number): string {
  return n.toLocaleString('vi-VN')
}

// Cache data URL ảnh sửa theo đường dẫn + cỡ (đọc 1 lần / phiên).
const dataUrlCache = new Map<string, string>()

export async function editDataUrl(
  path: string,
  maxDim: number
): Promise<string> {
  const key = `${maxDim}|${path}`
  const hit = dataUrlCache.get(key)
  if (hit) return hit
  const url = await editApi().readDataUrl(path, maxDim)
  dataUrlCache.set(key, url)
  return url
}

export function clearEditDataUrlCache(): void {
  dataUrlCache.clear()
}
