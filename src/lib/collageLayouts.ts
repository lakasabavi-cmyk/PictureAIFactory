/**
 * Bố cục ghép ảnh (collage) — dùng chung cho UI (hình thu nhỏ chọn
 * bố cục) và pipeline ghép phía main. Mỗi số ảnh 2–9 có 5 mẫu khung
 * dọc + 5 mẫu khung ngang (Hung chốt 02/12/2026). Mỗi mẫu là danh
 * sách ô [x, y, w, h] theo tỉ lệ 0..1 của khung kết quả; thứ tự ô
 * khớp thứ tự ảnh nguồn. Mẫu tham khảo các họ bố cục phổ biến trên
 * GitHub (hero + vệ tinh, chữ L, kim tự tháp, lệch bất đối xứng,
 * lưới contact sheet, dải story).
 */

export type CollageRect = [number, number, number, number]
export type CollageOrientation = 'portrait' | 'landscape'

export type CollageLayout = {
  id: string
  name: string
  count: number
  orientation: CollageOrientation
  rects: CollageRect[]
}

/** Hàng ngang: counts[i] ô ở hàng i, heights tỉ lệ chiều cao từng hàng. */
function rowsLayout(counts: number[], heights?: number[]): CollageRect[] {
  const hs = heights ?? counts.map(() => 1)
  const total = hs.reduce((a, b) => a + b, 0)
  const out: CollageRect[] = []
  let y = 0
  counts.forEach((n, r) => {
    const h = hs[r] / total
    for (let c = 0; c < n; c++) out.push([c / n, y, 1 / n, h])
    y += h
  })
  return out
}

/** Cột dọc: counts[i] ô ở cột i, widths tỉ lệ chiều rộng từng cột. */
function colsLayout(counts: number[], widths?: number[]): CollageRect[] {
  const ws = widths ?? counts.map(() => 1)
  const total = ws.reduce((a, b) => a + b, 0)
  const out: CollageRect[] = []
  let x = 0
  counts.forEach((n, c) => {
    const w = ws[c] / total
    for (let r = 0; r < n; r++) out.push([x, r / n, w, 1 / n])
    x += w
  })
  return out
}

/** Lưới cols×rows trong vùng [x,y,w,h]. */
function gridIn(
  cols: number,
  rows: number,
  x: number,
  y: number,
  w: number,
  h: number
): CollageRect[] {
  const out: CollageRect[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out.push([x + (c * w) / cols, y + (r * h) / rows, w / cols, h / rows])
    }
  }
  return out
}

/** Một hàng `n` ô trong vùng [x,y,w,h]. */
function rowIn(n: number, x: number, y: number, w: number, h: number): CollageRect[] {
  return Array.from({ length: n }, (_, i) => [x + (i * w) / n, y, w / n, h])
}

/** Lật ngang (hero trái -> hero phải, giữ thứ tự ảnh). */
function mirrorX(rects: CollageRect[]): CollageRect[] {
  const mirrored = rects.map(
    ([x, y, w, h]): CollageRect => [1 - x - w, y, w, h]
  )
  // Giữ ảnh chính (ô đầu) đứng đầu, các ô vệ tinh xếp lại theo thứ
  // tự đọc trái->phải, trên->dưới để đánh số tự nhiên.
  const [hero, ...rest] = mirrored
  rest.sort((a, b) => a[1] - b[1] || a[0] - b[0])
  return [hero, ...rest]
}

const P = 'portrait' as const
const L = 'landscape' as const

function lay(
  id: string,
  name: string,
  orientation: CollageOrientation,
  rects: CollageRect[]
): CollageLayout {
  return { id, name, count: rects.length, orientation, rects }
}

export const COLLAGE_LAYOUTS: CollageLayout[] = [
  // ---- 2 ảnh ----
  lay('p2-1', 'Hai hàng đều', P, rowsLayout([1, 1])),
  lay('p2-2', 'Lớn trên', P, rowsLayout([1, 1], [65, 35])),
  lay('p2-3', 'Lớn dưới', P, rowsLayout([1, 1], [35, 65])),
  lay('p2-4', 'Hai cột dọc', P, colsLayout([1, 1])),
  lay('p2-5', 'Lệch cột', P, colsLayout([1, 1], [62, 38])),
  lay('l2-1', 'Hai cột đều', L, colsLayout([1, 1])),
  lay('l2-2', 'Lớn trái', L, colsLayout([1, 1], [65, 35])),
  lay('l2-3', 'Lớn phải', L, colsLayout([1, 1], [35, 65])),
  lay('l2-4', 'Hai hàng', L, rowsLayout([1, 1])),
  lay('l2-5', 'Lệch hàng', L, rowsLayout([1, 1], [62, 38])),
  // ---- 3 ảnh ----
  lay('p3-1', 'Ba hàng đều', P, rowsLayout([1, 1, 1])),
  lay('p3-2', 'Lớn trên, hai dưới', P, rowsLayout([1, 2], [55, 45])),
  lay('p3-3', 'Hai trên, lớn dưới', P, rowsLayout([2, 1], [45, 55])),
  lay('p3-4', 'Lớn giữa', P, rowsLayout([1, 1, 1], [25, 50, 25])),
  lay('p3-5', 'Lớn trái, hai phải', P, colsLayout([1, 2], [55, 45])),
  lay('l3-1', 'Ba cột đều', L, colsLayout([1, 1, 1])),
  lay('l3-2', 'Lớn trái, hai phải', L, colsLayout([1, 2], [55, 45])),
  lay('l3-3', 'Lớn phải, hai trái', L, colsLayout([2, 1], [45, 55])),
  lay('l3-4', 'Lớn giữa', L, colsLayout([1, 1, 1], [25, 50, 25])),
  lay('l3-5', 'Lớn trên, hai dưới', L, rowsLayout([1, 2], [55, 45])),
  // ---- 4 ảnh ----
  lay('p4-1', 'Lưới 2×2', P, rowsLayout([2, 2])),
  lay('p4-2', 'Lớn trên, ba dưới', P, rowsLayout([1, 3], [52, 48])),
  lay('p4-3', 'Ba trên, lớn dưới', P, rowsLayout([3, 1], [48, 52])),
  lay('p4-4', 'Bốn hàng', P, rowsLayout([1, 1, 1, 1])),
  lay('p4-5', 'Lớn trái, ba phải', P, colsLayout([1, 3], [52, 48])),
  lay('l4-1', 'Lưới 2×2', L, rowsLayout([2, 2])),
  lay('l4-2', 'Lớn trái, ba phải', L, colsLayout([1, 3], [52, 48])),
  lay('l4-3', 'Lớn phải, ba trái', L, colsLayout([3, 1], [48, 52])),
  lay('l4-4', 'Bốn cột', L, colsLayout([1, 1, 1, 1])),
  lay('l4-5', 'Lớn trên, ba dưới', L, rowsLayout([1, 3], [52, 48])),
  // ---- 5 ảnh ----
  lay('p5-1', 'Lớn trên, bốn dưới', P, rowsLayout([1, 2, 2], [46, 27, 27])),
  lay('p5-2', 'Bốn trên, lớn dưới', P, rowsLayout([2, 2, 1], [27, 27, 46])),
  lay('p5-3', 'Trên 2, dưới 3', P, rowsLayout([2, 3])),
  lay('p5-4', 'Trên 3, dưới 2', P, rowsLayout([3, 2])),
  lay('p5-5', 'Chữ L', P, [
    [0, 0, 0.6, 0.55],
    [0.6, 0, 0.4, 0.55],
    ...rowIn(3, 0, 0.55, 1, 0.45),
  ]),
  lay('l5-1', 'Lớn trái, bốn phải', L, [[0, 0, 0.5, 1], ...gridIn(2, 2, 0.5, 0, 0.5, 1)]),
  lay('l5-2', 'Lớn phải, bốn trái', L, mirrorX([[0, 0, 0.5, 1], ...gridIn(2, 2, 0.5, 0, 0.5, 1)])),
  lay('l5-3', 'Trên 3, dưới 2', L, rowsLayout([3, 2])),
  lay('l5-4', 'Trên 2, dưới 3', L, rowsLayout([2, 3])),
  lay('l5-5', 'Năm cột', L, colsLayout([1, 1, 1, 1, 1])),
  // ---- 6 ảnh ----
  lay('p6-1', 'Lưới 2×3', P, rowsLayout([2, 2, 2])),
  lay('p6-2', 'Lớn trên, năm dưới', P, rowsLayout([1, 2, 3], [40, 30, 30])),
  lay('p6-3', 'Trên 3, dưới 3', P, rowsLayout([3, 3])),
  lay('p6-4', 'Lớn trái, năm phải', P, [
    [0, 0, 0.5, 1],
    ...gridIn(2, 2, 0.5, 0, 0.5, 2 / 3),
    [0.5, 2 / 3, 0.5, 1 / 3],
  ]),
  lay('p6-5', 'Kim tự tháp 1-2-3', P, rowsLayout([1, 2, 3])),
  lay('l6-1', 'Lưới 3×2', L, rowsLayout([3, 3])),
  lay('l6-2', 'Lớn trái, năm phải', L, [
    [0, 0, 0.45, 1],
    ...rowIn(2, 0.45, 0, 0.55, 0.5),
    ...rowIn(3, 0.45, 0.5, 0.55, 0.5),
  ]),
  lay('l6-3', 'Lớn phải, năm trái', L, mirrorX([
    [0, 0, 0.45, 1],
    ...rowIn(2, 0.45, 0, 0.55, 0.5),
    ...rowIn(3, 0.45, 0.5, 0.55, 0.5),
  ])),
  lay('l6-4', 'Sáu cột', L, colsLayout([1, 1, 1, 1, 1, 1])),
  lay('l6-5', 'Kim tự tháp 1-2-3', L, colsLayout([1, 2, 3])),
  // ---- 7 ảnh ----
  lay('p7-1', 'Lớn trên, sáu dưới', P, rowsLayout([1, 3, 3], [46, 27, 27])),
  lay('p7-2', 'Trên 3, dưới 4', P, rowsLayout([3, 4])),
  lay('p7-3', 'Trên 4, dưới 3', P, rowsLayout([4, 3])),
  lay('p7-4', 'Lớn trái, sáu phải', P, [[0, 0, 0.45, 1], ...gridIn(2, 3, 0.45, 0, 0.55, 1)]),
  lay('p7-5', 'Hàng 1-3-3', P, rowsLayout([1, 3, 3])),
  lay('l7-1', 'Lớn trái, sáu phải', L, [[0, 0, 0.4, 1], ...gridIn(3, 2, 0.4, 0, 0.6, 1)]),
  lay('l7-2', 'Lớn phải, sáu trái', L, mirrorX([[0, 0, 0.4, 1], ...gridIn(3, 2, 0.4, 0, 0.6, 1)])),
  lay('l7-3', 'Trên 4, dưới 3', L, rowsLayout([4, 3])),
  lay('l7-4', 'Trên 3, dưới 4', L, rowsLayout([3, 4])),
  lay('l7-5', 'Cột 1-3-3', L, colsLayout([1, 3, 3])),
  // ---- 8 ảnh ----
  lay('p8-1', 'Lưới 2×4', P, rowsLayout([2, 2, 2, 2])),
  lay('p8-2', 'Lớn trên, bảy dưới', P, rowsLayout([1, 3, 4], [40, 30, 30])),
  lay('p8-3', 'Trên 4, dưới 4', P, rowsLayout([4, 4])),
  lay('p8-4', 'Lớn trái, bảy phải', P, [
    [0, 0, 0.45, 1],
    ...rowIn(2, 0.45, 0, 0.55, 1 / 3),
    ...rowIn(2, 0.45, 1 / 3, 0.55, 1 / 3),
    ...rowIn(3, 0.45, 2 / 3, 0.55, 1 / 3),
  ]),
  lay('p8-5', 'Hàng 2-3-3', P, rowsLayout([2, 3, 3])),
  lay('l8-1', 'Lưới 4×2', L, rowsLayout([4, 4])),
  lay('l8-2', 'Lớn trái, bảy phải', L, [
    [0, 0, 0.4, 1],
    ...gridIn(3, 2, 0.4, 0, 0.6, 2 / 3),
    [0.4, 2 / 3, 0.6, 1 / 3],
  ]),
  lay('l8-3', 'Lớn phải, bảy trái', L, mirrorX([
    [0, 0, 0.4, 1],
    ...gridIn(3, 2, 0.4, 0, 0.6, 2 / 3),
    [0.4, 2 / 3, 0.6, 1 / 3],
  ])),
  lay('l8-4', 'Tám cột', L, colsLayout([1, 1, 1, 1, 1, 1, 1, 1])),
  lay('l8-5', 'Cột 2-3-3', L, colsLayout([2, 3, 3])),
  // ---- 9 ảnh ----
  lay('p9-1', 'Lưới 3×3', P, rowsLayout([3, 3, 3])),
  lay('p9-2', 'Lớn trên, tám dưới', P, rowsLayout([1, 4, 4], [40, 30, 30])),
  lay('p9-3', 'Lớn trái, tám phải', P, [[0, 0, 0.4, 1], ...gridIn(2, 4, 0.4, 0, 0.6, 1)]),
  lay('p9-4', 'Kim tự tháp 1-4-4', P, rowsLayout([1, 4, 4])),
  lay('p9-5', 'Hàng 2-3-4', P, rowsLayout([2, 3, 4])),
  lay('l9-1', 'Lưới 3×3', L, rowsLayout([3, 3, 3])),
  lay('l9-2', 'Lớn trái, tám phải', L, [[0, 0, 0.4, 1], ...gridIn(4, 2, 0.4, 0, 0.6, 1)]),
  lay('l9-3', 'Lớn phải, tám trái', L, mirrorX([[0, 0, 0.4, 1], ...gridIn(4, 2, 0.4, 0, 0.6, 1)])),
  lay('l9-4', 'Cột 2-3-4', L, colsLayout([2, 3, 4])),
  lay('l9-5', 'Hàng 4-3-2', L, rowsLayout([4, 3, 2])),
]

/** Lưới tự động cho số ảnh bất kỳ (hàng cuối giãn full chiều ngang). */
export function autoGridRects(count: number): CollageRect[] {
  const n = Math.max(1, count)
  const cols = Math.ceil(Math.sqrt(n))
  const rows = Math.ceil(n / cols)
  const out: CollageRect[] = []
  let placed = 0
  for (let r = 0; r < rows; r++) {
    const inRow = Math.min(cols, n - placed)
    for (let c = 0; c < inRow; c++) {
      out.push([c / inRow, r / rows, 1 / inRow, 1 / rows])
    }
    placed += inRow
  }
  return out
}

export const AUTO_LAYOUT_ID = 'auto'

/** 5 mẫu cho đúng số ảnh + hướng khung. */
export function collageLayoutsFor(
  count: number,
  orientation: CollageOrientation
): CollageLayout[] {
  return COLLAGE_LAYOUTS.filter(
    (l) => l.count === count && l.orientation === orientation
  )
}

export function collageLayoutById(id: string): CollageLayout | undefined {
  return COLLAGE_LAYOUTS.find((l) => l.id === id)
}

/** Ô ghép cho layoutId + số ảnh; không khớp thì rơi về lưới tự động. */
export function collageRectsFor(layoutId: string, count: number): CollageRect[] {
  const found = COLLAGE_LAYOUTS.find((l) => l.id === layoutId && l.count === count)
  if (found) return found.rects
  return autoGridRects(count)
}

export function collageLayoutName(layoutId: string, count: number): string {
  if (layoutId === AUTO_LAYOUT_ID) return 'Lưới tự động'
  return (
    COLLAGE_LAYOUTS.find((l) => l.id === layoutId && l.count === count)?.name ??
    'Lưới tự động'
  )
}

export const COLLAGE_ASPECTS_PORTRAIT: { value: string; label: string }[] = [
  { value: '3:4', label: '3:4' },
  { value: '4:5', label: '4:5' },
  { value: '9:16', label: '9:16' },
  { value: '2:3', label: '2:3' },
  { value: '1:1', label: '1:1' },
]

export const COLLAGE_ASPECTS_LANDSCAPE: { value: string; label: string }[] = [
  { value: '4:3', label: '4:3' },
  { value: '3:2', label: '3:2' },
  { value: '16:9', label: '16:9' },
  { value: '1:1', label: '1:1' },
]

/** Kích thước khung kết quả từ tỉ lệ + cạnh dài (số chẵn). */
export function collageCanvasSize(
  aspect: string,
  longEdge: number,
  firstW: number,
  firstH: number
): { w: number; h: number } {
  let ratio = 1
  if (aspect === 'first') {
    ratio = firstH > 0 ? firstW / firstH : 1
  } else {
    const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(aspect)
    if (m) ratio = Number(m[1]) / Number(m[2])
  }
  const edge = Math.max(64, Math.round(longEdge) || 2048)
  const even = (v: number) => Math.max(2, Math.round(v / 2) * 2)
  if (ratio >= 1) return { w: even(edge), h: even(edge / ratio) }
  return { w: even(edge * ratio), h: even(edge) }
}
