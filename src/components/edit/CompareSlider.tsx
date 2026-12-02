import { useRef, useState } from 'react'
import { ChevronsLeftRight } from 'lucide-react'
import { tr } from '../../lib/i18n'

/**
 * So sánh trước/sau: 2 ảnh đè lên nhau trên cùng 1 frame, kéo chuột để
 * đóng/mở ảnh phía trên (clip-path theo vị trí kéo) — chốt 03:39 02/12.
 * Ảnh "trước" nằm trên, bị cắt dần từ phải sang trái theo thanh kéo.
 */
export default function CompareSlider({
  beforeSrc,
  afterSrc,
  className = '',
  heightCls = 'h-full',
}: {
  beforeSrc: string
  afterSrc: string
  className?: string
  /** Lớp chiều cao khung (popup dùng h-[70vh], card dùng aspect). */
  heightCls?: string
}) {
  const [pct, setPct] = useState(50)
  const boxRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)

  const updateFromClientX = (clientX: number) => {
    const box = boxRef.current
    if (!box) return
    const r = box.getBoundingClientRect()
    if (r.width <= 0) return
    const next = ((clientX - r.left) / r.width) * 100
    setPct(Math.max(0, Math.min(100, next)))
  }

  return (
    <div
      ref={boxRef}
      className={`relative w-full touch-none select-none overflow-hidden ${heightCls} ${className}`}
      style={{
        backgroundImage:
          'repeating-conic-gradient(#334155 0% 25%, #1e293b 0% 50%)',
        backgroundSize: '16px 16px',
      }}
      onPointerDown={(e) => {
        draggingRef.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
        updateFromClientX(e.clientX)
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) updateFromClientX(e.clientX)
      }}
      onPointerUp={() => {
        draggingRef.current = false
      }}
      onPointerCancel={() => {
        draggingRef.current = false
      }}
      title={tr('Kéo để so sánh trước / sau')}
    >
      {/* Ảnh SAU (nằm dưới, hiện toàn khung) */}
      <img
        src={afterSrc}
        alt=""
        draggable={false}
        className="absolute inset-0 h-full w-full object-contain"
      />
      {/* Ảnh TRƯỚC (nằm trên, đóng/mở theo thanh kéo) */}
      <img
        src={beforeSrc}
        alt=""
        draggable={false}
        className="absolute inset-0 h-full w-full object-contain"
        style={{ clipPath: `inset(0 ${100 - pct}% 0 0)` }}
      />
      {/* Thanh kéo + tay nắm */}
      <div
        className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_6px_rgba(0,0,0,0.8)]"
        style={{ left: `calc(${pct}% - 1px)` }}
      />
      <div
        className="pointer-events-none absolute top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 shadow-lg"
        style={{ left: `${pct}%` }}
      >
        <ChevronsLeftRight size={18} />
      </div>
      <span className="pointer-events-none absolute bottom-2 left-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
        {tr('TRƯỚC')}
      </span>
      <span className="pointer-events-none absolute bottom-2 right-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
        SAU
      </span>
    </div>
  )
}
