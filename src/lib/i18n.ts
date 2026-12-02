// Ngôn ngữ giao diện: từ điển sinh tự động từ NGON-NGU-SONG-NGU.md
// (verify/md-to-i18n.py -> i18n-data.ts). tr() dịch chuỗi thường,
// tf() dịch chuỗi có chỗ chèn {0}, {1}... Thiếu bản dịch thì giữ
// nguyên tiếng Việt (không bao giờ vỡ giao diện vì thiếu dịch).
import { EN } from './i18n-data'

export type Lang = 'vi' | 'en'

let currentLang: Lang = 'vi'

export function setLang(lang: Lang): void {
  currentLang = lang === 'en' ? 'en' : 'vi'
}

export function getLang(): Lang {
  return currentLang
}

export function tr(vi: string): string {
  if (currentLang === 'vi') return vi
  return EN[vi] ?? vi
}

/** Dịch chuỗi mẫu có {0}, {1}... rồi chèn giá trị. */
export function tf(vi: string, ...args: unknown[]): string {
  const tpl = tr(vi)
  return tpl.replace(/\{(\d+)\}/g, (_m, i) => {
    const v = args[Number(i)]
    return v === undefined || v === null ? '' : String(v)
  })
}
