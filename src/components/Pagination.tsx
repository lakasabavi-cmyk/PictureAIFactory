import { tr } from '../lib/i18n'
/** Phân trang 30 ảnh/trang (Hung chốt 02/12/2026): cột phải càng nhiều
 *  ảnh càng nặng RAM vì mỗi card giữ data URL — chỉ render trang hiện
 *  tại, các trang khác không mount nên bộ nhớ được giải phóng. */
export const PAGE_SIZE = 30

export default function Pagination({
  page,
  totalItems,
  onPage,
}: {
  page: number
  totalItems: number
  onPage: (p: number) => void
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE))
  if (totalPages <= 1) return null
  const cur = Math.min(page, totalPages)
  // Dãy số trang gọn: 1 … 4 5 [6] 7 8 … 20
  const nums: (number | '…')[] = []
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || Math.abs(i - cur) <= 2) nums.push(i)
    else if (nums[nums.length - 1] !== '…') nums.push('…')
  }
  const btn =
    'min-w-7 rounded-md px-2 py-1 text-[11px] font-medium transition-colors'
  return (
    <div className="flex items-center justify-center gap-1 py-2">
      <button
        className={`${btn} text-slate-300 hover:bg-slate-800 disabled:opacity-40`}
        disabled={cur <= 1}
        onClick={() => onPage(cur - 1)}
      >
        {tr('‹ Trước')}
      </button>
      {nums.map((n, i) =>
        n === '…' ? (
          <span key={`e${i}`} className="px-1 text-[11px] text-slate-500">
            …
          </span>
        ) : (
          <button
            key={n}
            className={`${btn} ${
              n === cur
                ? 'bg-indigo-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            onClick={() => onPage(n)}
          >
            {n}
          </button>
        )
      )}
      <button
        className={`${btn} text-slate-300 hover:bg-slate-800 disabled:opacity-40`}
        disabled={cur >= totalPages}
        onClick={() => onPage(cur + 1)}
      >
        Sau ›
      </button>
      <span className="ml-2 text-[11px] text-slate-500">
        {totalItems} ảnh
      </span>
    </div>
  )
}
