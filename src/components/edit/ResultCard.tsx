import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Check,
  Copy,
  FolderOpen,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import type { EditResultRecord } from '../../types/ipc'
import { editToolName } from '../../lib/editTools'
import { baseName, editDataUrl, fmtDuration, fmtTokens } from './api'
import { tr } from '../../lib/i18n'

function Thumb({
  path,
  label,
  badge,
}: {
  path: string
  label: string
  badge?: string
}) {
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let cancelled = false
    setSrc(null)
    setFailed(false)
    if (!path) return
    editDataUrl(path, 480)
      .then((u) => {
        if (!cancelled) setSrc(u)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [path])
  return (
    <div className="relative min-w-0 flex-1" style={{
          backgroundImage:
            'repeating-conic-gradient(#334155 0% 25%, #1e293b 0% 50%)',
          backgroundSize: '16px 16px',
        }}>
      {src ? (
        <img src={src} alt="" className="aspect-[4/3] w-full object-cover" />
      ) : (
        <div className="flex aspect-[4/3] w-full items-center justify-center bg-slate-900 text-[11px] text-slate-500">
          {failed ? tr('Không đọc được ảnh') : tr('Đang tải…')}
        </div>
      )}
      <span className="absolute bottom-1.5 left-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
        {label}
      </span>
      {badge ? (
        <span className="absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-white">
          {badge}
        </span>
      ) : null}
    </div>
  )
}

/** Card 1 kết quả sửa: trước → sau + So sánh/Sửa tiếp/Tạo lại/Chấp nhận. */
export default function ResultCard({
  result,
  onCompare,
  onEditNext,
  onRerun,
  onAccept,
  onDelete,
  onCopyNote,
  onOpenSaved,
  busy,
}: {
  result: EditResultRecord
  onCompare: (r: EditResultRecord) => void
  onEditNext: (r: EditResultRecord) => void
  onRerun: (r: EditResultRecord) => void
  onAccept: (r: EditResultRecord) => void
  onDelete: (r: EditResultRecord) => void
  onCopyNote: (r: EditResultRecord) => void
  onOpenSaved: (r: EditResultRecord) => void
  busy: boolean
}) {
  const isDescribe = result.toolId === 'describe'
  const isLocal = result.id.startsWith('local-')
  const statusBadge =
    result.status === 'failed'
      ? { text: tr('Lỗi'), cls: 'bg-red-600' }
      : result.status === 'skipped'
        ? { text: tr('Bỏ qua'), cls: 'bg-amber-600' }
        : result.accepted
          ? { text: tr('Đã lưu'), cls: 'bg-emerald-600' }
          : { text: tr('Xong'), cls: 'bg-emerald-600' }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
      <div className="relative flex">
        <span
          className={`absolute left-2 top-2 z-10 rounded px-1.5 py-0.5 text-[10px] font-semibold text-white ${statusBadge.cls}`}
        >
          {statusBadge.text}
        </span>
        <Thumb path={result.sourcePath} label={tr('TRƯỚC')} />
        {result.status === 'done' && result.resultPath ? (
          <>
            <div className="absolute left-1/2 top-1/2 z-10 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-indigo-600 text-white shadow">
              <ArrowRight size={14} />
            </div>
            <Thumb
              path={result.resultPath}
              label="SAU"
              badge={
                result.toolId === 'remove-bg' ? tr('PNG trong suốt') : undefined
              }
            />
          </>
        ) : (
          <div className="flex aspect-[4/3] min-w-0 flex-1 items-center justify-center bg-slate-900 px-3 text-center text-[11px] leading-relaxed text-slate-400">
            {result.status === 'failed'
              ? result.note || tr('Sửa thất bại')
              : isDescribe
                ? tr('Mô tả ở dưới')
                : result.note || tr('Đã bỏ qua')}
          </div>
        )}
      </div>

      <div className="p-2.5">
        <p className="truncate text-xs text-slate-300">
          <span className="font-semibold text-slate-100">
            {baseName(result.sourcePath)}
          </span>{' '}
          • {editToolName(result.toolId)}
          {result.durationMs ? ` • ${fmtDuration(result.durationMs)}` : ''}
          {result.tokensUsed
            ? ` • ${fmtTokens(result.tokensUsed)} token`
            : ''}
        </p>
        {isDescribe && result.note ? (
          <p className="mt-1.5 max-h-28 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-800 bg-slate-950 p-2 text-[11px] leading-relaxed text-slate-300">
            {result.note}
          </p>
        ) : result.note && result.status === 'done' ? (
          <p className="mt-1 truncate text-[11px] text-slate-500">
            {result.note}
          </p>
        ) : null}
        {result.accepted && result.savedPath ? (
          <p
            className="mt-1 truncate text-[11px] text-emerald-400"
            title={result.savedPath}
          >
            Đã lưu: {baseName(result.savedPath)}
          </p>
        ) : null}
        {result.history && result.history.length > 1 ? (
          <p
            className="mt-1 truncate text-[11px] text-slate-500"
            title={result.history
              .map(
                (op) =>
                  `${editToolName(op.toolId)} — ${new Date(op.timestamp).toLocaleString('vi-VN')}`
              )
              .join('\n')}
          >
            Lịch sử:{' '}
            {result.history.map((op) => editToolName(op.toolId)).join(' → ')}
          </p>
        ) : null}

        <div className="mt-2 flex flex-wrap gap-1.5">
          {result.status === 'done' && result.resultPath ? (
            <>
              <button
                className="rounded-md border border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-800"
                onClick={() => onCompare(result)}
              >
                {tr('So sánh')}
              </button>
              <button
                className="rounded-md border border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-800"
                onClick={() => onEditNext(result)}
              >
                {tr('Sửa tiếp')}
              </button>
              <button
                className="flex items-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-800 disabled:opacity-40"
                disabled={busy}
                onClick={() => onRerun(result)}
              >
                <RefreshCw size={11} /> {tr('Tạo lại')}
              </button>
              {!result.accepted && !isLocal ? (
                <button
                  className="flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                  disabled={busy}
                  onClick={() => onAccept(result)}
                >
                  <Check size={11} /> {tr('Chấp nhận')}
                </button>
              ) : null}
              {result.accepted && result.savedPath ? (
                <button
                  className="flex items-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-800"
                  onClick={() => onOpenSaved(result)}
                >
                  <FolderOpen size={11} /> {tr('Mở ảnh')}
                </button>
              ) : null}
            </>
          ) : null}
          {isDescribe && result.note ? (
            <button
              className="flex items-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-800"
              onClick={() => onCopyNote(result)}
            >
              <Copy size={11} /> {tr('Sao chép mô tả')}
            </button>
          ) : null}
          {result.status === 'failed' ? (
            <button
              className="flex items-center gap-1 rounded-md border border-indigo-600 px-2 py-1 text-[11px] text-indigo-300 hover:bg-indigo-600/20 disabled:opacity-40"
              disabled={busy}
              onClick={() => onRerun(result)}
            >
              <RefreshCw size={11} /> {tr('Chạy lại')}
            </button>
          ) : null}
          <button
            className="ml-auto flex items-center gap-1 rounded-md border border-red-900 px-2 py-1 text-[11px] text-red-400 hover:bg-red-950 disabled:opacity-40"
            disabled={busy}
            onClick={() => onDelete(result)}
            title={tr('Xóa kết quả này')}
          >
            <Trash2 size={11} /> {tr('Xóa')}
          </button>
        </div>
      </div>
    </div>
  )
}
