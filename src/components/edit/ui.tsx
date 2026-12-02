import type { ReactNode } from 'react'
import { tr } from '../../lib/i18n'

export const inputCls =
  'w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none'
export const labelCls = 'mb-1 block text-xs font-medium text-slate-400'
export const smallBtnCls =
  'flex items-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40'

/** Thanh trượt kèm nhãn + giá trị (kiểu form Xưởng tạo ảnh). */
export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  format,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  format?: (v: number) => string
  onChange: (v: number) => void
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs font-medium text-slate-400">{tr(label)}</span>
        <span className="text-xs font-semibold text-slate-200">
          {format ? format(value) : value}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-indigo-500"
      />
    </div>
  )
}

/** Nút Bật/Tắt (kiểu Realism trong Cài đặt). */
export function Toggle({
  label,
  value,
  onChange,
  hint,
}: {
  label: string
  value: boolean
  onChange: (v: boolean) => void
  hint?: string
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs font-medium text-slate-400">{tr(label)}</span>
      <button
        onClick={() => onChange(!value)}
        className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
          value
            ? 'border-indigo-500 bg-indigo-600 text-white'
            : 'border-slate-700 text-slate-400 hover:bg-slate-800'
        }`}
      >
        {value ? tr('Bật') : tr('Tắt')}
      </button>
      {hint ? <span className="text-[11px] text-slate-500">{hint}</span> : null}
    </div>
  )
}

/** Hàng nút chọn 1 trong nhiều (chip). badge: chữ nhỏ vàng kèm theo
 *  (vd "API" cho lựa chọn tốn token). */
export function ChoiceRow<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; badge?: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium ${
            value === o.value
              ? 'border-indigo-500 bg-indigo-600 text-white'
              : 'border-slate-700 text-slate-300 hover:bg-slate-800'
          }`}
        >
          {tr(o.label)}
          {o.badge ? (
            <span className="text-[9px] font-bold text-amber-300">
              {o.badge}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  )
}

/** Dấu "API" vàng nhỏ cho công cụ/lựa chọn tốn token. */
export function ApiBadge() {
  return (
    <span className="text-[9px] font-bold tracking-wide text-amber-300">
      API
    </span>
  )
}

export function Field({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div>
      <label className={labelCls}>{tr(label)}</label>
      {children}
    </div>
  )
}

/** Đọc số từ params (params lưu dạng Record<string, unknown>). */
export function numParam(
  params: Record<string, unknown>,
  key: string,
  fallback: number
): number {
  const v = params[key]
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

export function strParam(
  params: Record<string, unknown>,
  key: string,
  fallback = ''
): string {
  const v = params[key]
  return typeof v === 'string' ? v : fallback
}

export function boolParam(
  params: Record<string, unknown>,
  key: string,
  fallback = false
): boolean {
  const v = params[key]
  return typeof v === 'boolean' ? v : fallback
}
