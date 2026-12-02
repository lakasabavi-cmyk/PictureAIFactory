/**
 * Bố cục ghép ảnh (collage) — dùng chung cho UI (hình thu nhỏ chọn
 * bố cục) và pipeline ghép phía main. Mỗi bố cục là danh sách ô
 * [x, y, w, h] theo tỉ lệ 0..1 của khung kết quả; thứ tự ô khớp thứ
 * tự ảnh nguồn.
 */

export type CollageRect = [number, number, number, number]

export type CollageLayout = {
  id: string
  name: string
  count: number
  rects: CollageRect[]
}

function grid(cols: number, rows: number): CollageRect[] {
  const out: CollageRect[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out.push([c / cols, r / rows, 1 / cols, 1 / rows])
    }
  }
  return out
}

/** Một hàng ngang `n` ô bằng nhau trong dải [y, y+h]. */
function rowOf(n: number, y: number, h: number): CollageRect[] {
  return Array.from({ length: n }, (_, i) => [i / n, y, 1 / n, h])
}

/** Một cột dọc `n` ô bằng nhau trong dải [x, x+w]. */
function colOf(n: number, x: number, w: number): CollageRect[] {
  return Array.from({ length: n }, (_, i) => [x, i / n, w, 1 / n])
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

export const COLLAGE_LAYOUTS: CollageLayout[] = [
  // 2 ảnh
  { id: '2-ngang', name: 'Hai ảnh ngang', count: 2, rects: grid(2, 1) },
  { id: '2-doc', name: 'Hai ảnh dọc', count: 2, rects: grid(1, 2) },
  {
    id: '2-lon-trai',
    name: 'Lớn trái, nhỏ phải',
    count: 2,
    rects: [
      [0, 0, 0.67, 1],
      [0.67, 0, 0.33, 1],
    ],
  },
  {
    id: '2-lon-tren',
    name: 'Lớn trên, nhỏ dưới',
    count: 2,
    rects: [
      [0, 0, 1, 0.67],
      [0, 0.67, 1, 0.33],
    ],
  },
  // 3 ảnh
  {
    id: '3-lon-trai',
    name: 'Một lớn, hai phải',
    count: 3,
    rects: [[0, 0, 0.6, 1], ...colOf(2, 0.6, 0.4)],
  },
  {
    id: '3-lon-phai',
    name: 'Một lớn, hai trái',
    count: 3,
    rects: [[0.4, 0, 0.6, 1], ...colOf(2, 0, 0.4)],
  },
  {
    id: '3-lon-tren',
    name: 'Một lớn, hai dưới',
    count: 3,
    rects: [[0, 0, 1, 0.6], ...rowOf(2, 0.6, 0.4)],
  },
  { id: '3-ngang', name: 'Ba cột', count: 3, rects: grid(3, 1) },
  { id: '3-doc', name: 'Ba hàng', count: 3, rects: grid(1, 3) },
  // 4 ảnh
  { id: '4-luoi', name: 'Lưới 2×2', count: 4, rects: grid(2, 2) },
  {
    id: '4-lon-trai',
    name: 'Một lớn, ba phải',
    count: 4,
    rects: [[0, 0, 0.55, 1], ...colOf(3, 0.55, 0.45)],
  },
  {
    id: '4-lon-tren',
    name: 'Một lớn, ba dưới',
    count: 4,
    rects: [[0, 0, 1, 0.55], ...rowOf(3, 0.55, 0.45)],
  },
  { id: '4-ngang', name: 'Bốn cột', count: 4, rects: grid(4, 1) },
  { id: '4-doc', name: 'Bốn hàng', count: 4, rects: grid(1, 4) },
  // 5 ảnh
  {
    id: '5-lon-trai',
    name: 'Một lớn, bốn phải',
    count: 5,
    rects: [[0, 0, 0.5, 1], ...gridIn(2, 2, 0.5, 0, 0.5, 1)],
  },
  {
    id: '5-lon-tren',
    name: 'Một lớn, bốn dưới',
    count: 5,
    rects: [[0, 0, 1, 0.55], ...rowOf(4, 0.55, 0.45)],
  },
  {
    id: '5-tren2-duoi3',
    name: 'Trên 2, dưới 3',
    count: 5,
    rects: [...rowOf(2, 0, 0.5), ...rowOf(3, 0.5, 0.5)],
  },
  {
    id: '5-tren3-duoi2',
    name: 'Trên 3, dưới 2',
    count: 5,
    rects: [...rowOf(3, 0, 0.5), ...rowOf(2, 0.5, 0.5)],
  },
  // 6 ảnh
  { id: '6-luoi32', name: 'Lưới 3×2', count: 6, rects: grid(3, 2) },
  { id: '6-luoi23', name: 'Lưới 2×3', count: 6, rects: grid(2, 3) },
  {
    id: '6-lon-trai',
    name: 'Một lớn, năm phải',
    count: 6,
    rects: [
      [0, 0, 0.5, 1],
      ...rowOf(2, 0, 1 / 3).map(
        (r): CollageRect => [0.5 + r[0] / 2, r[1], r[2] / 2, r[3]]
      ),
      ...rowOf(2, 1 / 3, 1 / 3).map(
        (r): CollageRect => [0.5 + r[0] / 2, r[1], r[2] / 2, r[3]]
      ),
      [0.5, 2 / 3, 0.5, 1 / 3],
    ],
  },
  // 7 ảnh
  {
    id: '7-lon-trai',
    name: 'Một lớn, sáu phải',
    count: 7,
    rects: [[0, 0, 0.45, 1], ...gridIn(2, 3, 0.45, 0, 0.55, 1)],
  },
  {
    id: '7-tren3-duoi4',
    name: 'Trên 3, dưới 4',
    count: 7,
    rects: [...rowOf(3, 0, 0.5), ...rowOf(4, 0.5, 0.5)],
  },
  {
    id: '7-tren4-duoi3',
    name: 'Trên 4, dưới 3',
    count: 7,
    rects: [...rowOf(4, 0, 0.5), ...rowOf(3, 0.5, 0.5)],
  },
  // 8 ảnh
  { id: '8-luoi42', name: 'Lưới 4×2', count: 8, rects: grid(4, 2) },
  { id: '8-luoi24', name: 'Lưới 2×4', count: 8, rects: grid(2, 4) },
  {
    id: '8-lon-trai',
    name: 'Một lớn, bảy phải',
    count: 8,
    rects: [
      [0, 0, 0.4, 1],
      ...gridIn(2, 2, 0.4, 0, 0.6, 2 / 3),
      ...rowOf(3, 2 / 3, 1 / 3).map(
        (r): CollageRect => [0.4 + r[0] * 0.6, r[1], r[2] * 0.6, r[3]]
      ),
    ],
  },
  // 9 ảnh
  { id: '9-luoi33', name: 'Lưới 3×3', count: 9, rects: grid(3, 3) },
  {
    id: '9-lon-trai',
    name: 'Một lớn, tám phải',
    count: 9,
    rects: [[0, 0, 0.4, 1], ...gridIn(2, 4, 0.4, 0, 0.6, 1)],
  },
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

/** Danh sách bố cục cho đúng số ảnh (kèm Lưới tự động ở cuối). */
export function collageLayoutsFor(count: number): CollageLayout[] {
  const list = COLLAGE_LAYOUTS.filter((l) => l.count === count)
  return [
    ...list,
    { id: AUTO_LAYOUT_ID, name: 'Lưới tự động', count, rects: autoGridRects(count) },
  ]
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

export const COLLAGE_ASPECTS: { value: string; label: string }[] = [
  { value: '1:1', label: '1:1' },
  { value: '4:5', label: '4:5' },
  { value: '3:4', label: '3:4' },
  { value: '9:16', label: '9:16' },
  { value: '16:9', label: '16:9' },
  { value: '3:2', label: '3:2' },
  { value: '2:3', label: '2:3' },
  { value: '4:3', label: '4:3' },
  { value: 'first', label: 'Ảnh đầu' },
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
