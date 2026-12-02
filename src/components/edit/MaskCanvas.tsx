import { useCallback, useEffect, useRef } from 'react'
import type { EditFaceBox } from '../../types/ipc'

export type NormBox = { x: number; y: number; w: number; h: number }
export type MaskTool = 'brush' | 'eraser' | 'box'

/**
 * Canvas vẽ mask trên ảnh nguồn: bút vẽ / tẩy / khung chữ nhật.
 * Mask lưu ở canvas ẩn đúng kích thước gốc (trắng = vùng sửa), xuất
 * PNG base64 khi vẽ xong. Khung chữ nhật trả hộp chuẩn hóa 0–1.
 */
export default function MaskCanvas({
  src,
  imageW,
  imageH,
  tool,
  brushSize,
  box,
  boxLabel,
  faceBoxes,
  maskResetKey,
  onMaskChange,
  onBoxChange,
}: {
  src: string
  imageW: number
  imageH: number
  tool: MaskTool
  /** Đường kính bút theo px hiển thị. */
  brushSize: number
  box: NormBox | null
  boxLabel?: string
  faceBoxes?: EditFaceBox[]
  /** Tăng giá trị này để xóa mask đang vẽ. */
  maskResetKey: number
  onMaskChange: (maskPngBase64: string | null) => void
  onBoxChange: (box: NormBox | null) => void
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const displayRef = useRef<HTMLCanvasElement>(null)
  const maskRef = useRef<HTMLCanvasElement | null>(null)
  const drawingRef = useRef(false)
  const lastPointRef = useRef<{ x: number; y: number } | null>(null)
  const cursorRef = useRef<{ x: number; y: number } | null>(null)
  const boxStartRef = useRef<{ x: number; y: number } | null>(null)
  const hasPaintRef = useRef(false)

  // Canvas mask ẩn đúng kích thước gốc.
  useEffect(() => {
    if (imageW <= 0 || imageH <= 0) return
    const c = document.createElement('canvas')
    c.width = imageW
    c.height = imageH
    maskRef.current = c
    hasPaintRef.current = false
    redraw()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageW, imageH, src])

  const exportMask = useCallback(() => {
    const mask = maskRef.current
    if (!mask || !hasPaintRef.current) {
      onMaskChange(null)
      return
    }
    // Kiểm tra còn nét vẽ không (tẩy hết thì coi như trống): thu nhỏ
    // 64px rồi quét alpha.
    const probe = document.createElement('canvas')
    probe.width = 64
    probe.height = Math.max(1, Math.round((64 * mask.height) / mask.width))
    const pctx = probe.getContext('2d')
    if (!pctx) {
      onMaskChange(null)
      return
    }
    pctx.drawImage(mask, 0, 0, probe.width, probe.height)
    const data = pctx.getImageData(0, 0, probe.width, probe.height).data
    let any = false
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 0) {
        any = true
        break
      }
    }
    if (!any) {
      hasPaintRef.current = false
      onMaskChange(null)
      return
    }
    const out = document.createElement('canvas')
    out.width = mask.width
    out.height = mask.height
    const octx = out.getContext('2d')
    if (!octx) {
      onMaskChange(null)
      return
    }
    octx.fillStyle = '#000'
    octx.fillRect(0, 0, out.width, out.height)
    octx.drawImage(mask, 0, 0)
    onMaskChange(out.toDataURL('image/png').split(',')[1] ?? null)
  }, [onMaskChange])

  // Xóa mask khi parent tăng maskResetKey.
  const firstResetRef = useRef(true)
  useEffect(() => {
    if (firstResetRef.current) {
      firstResetRef.current = false
      return
    }
    const mask = maskRef.current
    if (mask) {
      const ctx = mask.getContext('2d')
      ctx?.clearRect(0, 0, mask.width, mask.height)
    }
    hasPaintRef.current = false
    redraw()
    onMaskChange(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maskResetKey])

  /** Vẽ lại lớp phủ: mask nhuộm đỏ mờ + vòng tròn cỡ bút. */
  const redraw = useCallback(() => {
    const display = displayRef.current
    const container = boxRef.current
    if (!display || !container) return
    const w = container.clientWidth
    const h = container.clientHeight
    if (w <= 0 || h <= 0) return
    if (display.width !== w) display.width = w
    if (display.height !== h) display.height = h
    const ctx = display.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, w, h)
    const mask = maskRef.current
    if (mask && hasPaintRef.current) {
      const tint = document.createElement('canvas')
      tint.width = w
      tint.height = h
      const tctx = tint.getContext('2d')
      if (tctx) {
        tctx.drawImage(mask, 0, 0, w, h)
        tctx.globalCompositeOperation = 'source-in'
        tctx.fillStyle = '#ef4444'
        tctx.fillRect(0, 0, w, h)
        ctx.globalAlpha = 0.55
        ctx.drawImage(tint, 0, 0)
        ctx.globalAlpha = 1
      }
    }
    const cursor = cursorRef.current
    if (cursor && tool !== 'box') {
      ctx.beginPath()
      ctx.arc(cursor.x, cursor.y, Math.max(2, brushSize / 2), 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'
      ctx.lineWidth = 1.5
      ctx.stroke()
    }
  }, [brushSize, tool])

  // Đổi cỡ khung hiển thị → vẽ lại lớp phủ.
  useEffect(() => {
    const container = boxRef.current
    if (!container) return
    const ro = new ResizeObserver(() => redraw())
    ro.observe(container)
    return () => ro.disconnect()
  }, [redraw])

  useEffect(() => {
    redraw()
  }, [redraw, src])

  const toOriginal = (e: React.PointerEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const dx = e.clientX - rect.left
    const dy = e.clientY - rect.top
    return {
      dx,
      dy,
      ox: (dx / rect.width) * imageW,
      oy: (dy / rect.height) * imageH,
      nx: dx / rect.width,
      ny: dy / rect.height,
      rectW: rect.width,
    }
  }

  const paintTo = (ox: number, oy: number, rectW: number) => {
    const mask = maskRef.current
    if (!mask) return
    const ctx = mask.getContext('2d')
    if (!ctx) return
    const scale = imageW / rectW
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = Math.max(1, brushSize * scale)
    ctx.globalCompositeOperation =
      tool === 'eraser' ? 'destination-out' : 'source-over'
    ctx.strokeStyle = '#fff'
    const last = lastPointRef.current
    ctx.beginPath()
    if (last) {
      ctx.moveTo(last.x, last.y)
      ctx.lineTo(ox, oy)
    } else {
      ctx.moveTo(ox, oy)
      ctx.lineTo(ox + 0.01, oy + 0.01)
    }
    ctx.stroke()
    ctx.globalCompositeOperation = 'source-over'
    lastPointRef.current = { x: ox, y: oy }
    if (tool === 'brush') hasPaintRef.current = true
  }

  const boxToMask = (b: NormBox) => {
    const mask = maskRef.current
    if (!mask) return
    const ctx = mask.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, mask.width, mask.height)
    ctx.fillStyle = '#fff'
    ctx.fillRect(b.x * mask.width, b.y * mask.height, b.w * mask.width, b.h * mask.height)
    hasPaintRef.current = true
    redraw()
    exportMask()
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (imageW <= 0) return
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const p = toOriginal(e)
    drawingRef.current = true
    if (tool === 'box') {
      boxStartRef.current = { x: p.nx, y: p.ny }
      onBoxChange({ x: p.nx, y: p.ny, w: 0, h: 0 })
    } else {
      lastPointRef.current = null
      paintTo(p.ox, p.oy, p.rectW)
      redraw()
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const p = toOriginal(e)
    cursorRef.current = { x: p.dx, y: p.dy }
    if (!drawingRef.current) {
      redraw()
      return
    }
    if (tool === 'box') {
      const start = boxStartRef.current
      if (!start) return
      onBoxChange({
        x: Math.min(start.x, p.nx),
        y: Math.min(start.y, p.ny),
        w: Math.abs(p.nx - start.x),
        h: Math.abs(p.ny - start.y),
      })
    } else {
      paintTo(p.ox, p.oy, p.rectW)
      redraw()
    }
  }

  const onPointerUp = () => {
    if (!drawingRef.current) return
    drawingRef.current = false
    lastPointRef.current = null
    if (tool === 'box') {
      if (box && box.w > 0.005 && box.h > 0.005) {
        boxToMask(box)
      } else {
        onBoxChange(null)
      }
      boxStartRef.current = null
    } else {
      exportMask()
    }
  }

  return (
    <div
      ref={boxRef}
      className="relative w-full touch-none select-none overflow-hidden rounded-lg bg-slate-950"
      style={{
        aspectRatio:
          imageW > 0 && imageH > 0 ? `${imageW} / ${imageH}` : '4 / 3',
      }}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        className="absolute inset-0 h-full w-full object-fill"
      />
      <canvas
        ref={displayRef}
        className="absolute inset-0 h-full w-full cursor-crosshair"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => {
          cursorRef.current = null
          redraw()
        }}
      />
      {box && box.w > 0 && box.h > 0 ? (
        <>
          <div
            className="pointer-events-none absolute rounded border-2 border-dashed border-red-400 bg-red-500/25"
            style={{
              left: `${box.x * 100}%`,
              top: `${box.y * 100}%`,
              width: `${box.w * 100}%`,
              height: `${box.h * 100}%`,
            }}
          />
          {boxLabel ? (
            <span
              className="pointer-events-none absolute rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white"
              style={{
                left: `${box.x * 100}%`,
                top: `calc(${box.y * 100}% - 22px)`,
              }}
            >
              {boxLabel}
            </span>
          ) : null}
        </>
      ) : null}
      {(faceBoxes ?? []).map((f, i) => (
        <div
          key={i}
          className="pointer-events-none absolute rounded border-2 border-emerald-400"
          style={{
            left: `${f.x * 100}%`,
            top: `${f.y * 100}%`,
            width: `${f.w * 100}%`,
            height: `${f.h * 100}%`,
          }}
        >
          <span className="absolute -top-5 left-0 rounded bg-emerald-600 px-1 py-0.5 text-[10px] font-semibold text-white">
            Mặt {i + 1}
          </span>
        </div>
      ))}
    </div>
  )
}
