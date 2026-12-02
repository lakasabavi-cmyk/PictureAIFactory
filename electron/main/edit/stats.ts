// Thống kê ảnh + phát hiện góc chân trời + dựng filter cân bằng sáng/màu.
// Thuần JS trên buffer RGB24 (không import electron) để test được bằng node.

export type ImageStats = {
  meanR: number
  meanG: number
  meanB: number
  stdR: number
  stdG: number
  stdB: number
  /** Percentile độ sáng 0–255. */
  p1: number
  p50: number
  p99: number
  /** Ước lượng nhiễu hạt (sigma xấp xỉ, thang 0–255). */
  noise: number
  /** Màu trung bình viền ảnh (hex ffmpeg) — dùng pad mở rộng khung. */
  edgeColor: string
}

function median(sorted: Float64Array): number {
  if (sorted.length === 0) return 0
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid]
}

/** Tính thống kê từ buffer RGB24. */
export function computeStats(
  data: Buffer,
  width: number,
  height: number
): ImageStats {
  const n = width * height
  let sumR = 0
  let sumG = 0
  let sumB = 0
  let sumR2 = 0
  let sumG2 = 0
  let sumB2 = 0
  const hist = new Uint32Array(256)
  const gray = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const r = data[i * 3]
    const g = data[i * 3 + 1]
    const b = data[i * 3 + 2]
    sumR += r
    sumG += g
    sumB += b
    sumR2 += r * r
    sumG2 += g * g
    sumB2 += b * b
    const y = 0.299 * r + 0.587 * g + 0.114 * b
    gray[i] = y
    hist[Math.min(255, Math.round(y))]++
  }
  const meanR = sumR / n
  const meanG = sumG / n
  const meanB = sumB / n
  const std = (sum: number, sum2: number) =>
    Math.sqrt(Math.max(0, sum2 / n - (sum / n) * (sum / n)))
  const pct = (q: number) => {
    const target = q * n
    let acc = 0
    for (let v = 0; v < 256; v++) {
      acc += hist[v]
      if (acc >= target) return v
    }
    return 255
  }
  // Nhiễu: độ lệch pixel so với trung bình 4 hàng xóm, chỉ lấy vùng phẳng
  // (khoảng giá trị 3x3 nhỏ) để cạnh thật không bị tính là nhiễu.
  const diffs: number[] = []
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      const c = gray[i]
      const up = gray[i - width]
      const down = gray[i + width]
      const left = gray[i - 1]
      const right = gray[i + 1]
      const mn = Math.min(c, up, down, left, right)
      const mx = Math.max(c, up, down, left, right)
      if (mx - mn > 42) continue
      diffs.push(Math.abs(c - (up + down + left + right) / 4))
    }
  }
  let noise = 0
  if (diffs.length > 50) {
    const sorted = Float64Array.from(diffs).sort()
    // MAD → sigma: diff là |c - mean4|; Var(c-mean4) = sigma^2*(1+1/4)=1.25 sigma^2
    noise = (1.4826 * median(sorted)) / Math.sqrt(1.25)
  }
  // Màu viền: trung bình 2 hàng/cột ngoài cùng.
  let eR = 0
  let eG = 0
  let eB = 0
  let eN = 0
  const edgePx = (x: number, y: number) => {
    const i = (y * width + x) * 3
    eR += data[i]
    eG += data[i + 1]
    eB += data[i + 2]
    eN++
  }
  for (let x = 0; x < width; x++) {
    edgePx(x, 0)
    edgePx(x, height - 1)
    if (height > 2) edgePx(x, 1)
    if (height > 3) edgePx(x, height - 2)
  }
  for (let y = 0; y < height; y++) {
    edgePx(0, y)
    edgePx(width - 1, y)
  }
  const hex = (v: number) =>
    Math.round(v / Math.max(1, eN))
      .toString(16)
      .padStart(2, '0')
  return {
    meanR,
    meanG,
    meanB,
    stdR: std(sumR, sumR2),
    stdG: std(sumG, sumG2),
    stdB: std(sumB, sumB2),
    p1: pct(0.01),
    p50: pct(0.5),
    p99: pct(0.99),
    noise,
    edgeColor: `0x${hex(eR)}${hex(eG)}${hex(eB)}`,
  }
}

export type HorizonResult = {
  /** Góc nghiêng đường chân trời (độ, hệ tọa độ ảnh y hướng xuống:
   *  dương = đường dốc xuống về phía phải). */
  angleDeg: number
  /** true khi đủ bằng chứng cạnh ngang trội. */
  confident: boolean
  /** Tỉ trọng phiếu của góc trội (0–1) — để chẩn đoán. */
  peakShare: number
}

/**
 * Phát hiện góc nghiêng chân trời: Sobel → histogram góc đường (Hough
 * rút gọn chỉ theo góc, vì chỉ cần độ nghiêng). Chỉ xét đường gần ngang
 * (±30°). Độ tin cậy thấp → confident=false (caller giữ góc 0).
 */
export function detectHorizonAngle(
  data: Buffer,
  width: number,
  height: number
): HorizonResult {
  const gray = new Float32Array(width * height)
  for (let i = 0; i < width * height; i++) {
    gray[i] =
      0.299 * data[i * 3] + 0.587 * data[i * 3 + 1] + 0.114 * data[i * 3 + 2]
  }
  const STEP = 0.5
  const RANGE = 30
  const bins = Math.round((RANGE * 2) / STEP) + 1
  const votes = new Float64Array(bins)
  let totalWeight = 0
  // Ngưỡng cạnh: lấy theo phân bố gradient — cố định 48 đủ tách cạnh thật
  // khỏi nhiễu JPEG ở ảnh 320px.
  const MAG_MIN = 48
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      const gx =
        -gray[i - width - 1] -
        2 * gray[i - 1] -
        gray[i + width - 1] +
        gray[i - width + 1] +
        2 * gray[i + 1] +
        gray[i + width + 1]
      const gy =
        -gray[i - width - 1] -
        2 * gray[i - width] -
        gray[i - width + 1] +
        gray[i + width - 1] +
        2 * gray[i + width] +
        gray[i + width + 1]
      const mag = Math.hypot(gx, gy)
      if (mag < MAG_MIN) continue
      // Hướng gradient vuông góc với đường cạnh → góc đường = góc gradient - 90°.
      let line = (Math.atan2(gy, gx) * 180) / Math.PI - 90
      while (line < -90) line += 180
      while (line >= 90) line -= 180
      if (Math.abs(line) > RANGE) continue
      const idx = Math.round((line + RANGE) / STEP)
      votes[idx] += mag
      totalWeight += mag
    }
  }
  if (totalWeight <= 0) return { angleDeg: 0, confident: false, peakShare: 0 }
  // Làm mượt histogram (cửa sổ 3) rồi tìm đỉnh.
  const smooth = new Float64Array(bins)
  for (let i = 0; i < bins; i++) {
    smooth[i] =
      (votes[Math.max(0, i - 1)] + 2 * votes[i] + votes[Math.min(bins - 1, i + 1)]) / 4
  }
  let peak = 0
  for (let i = 1; i < bins; i++) if (smooth[i] > smooth[peak]) peak = i
  const peakShare = smooth[peak] / totalWeight
  // Trọng tâm quanh đỉnh (±2 bin) cho góc mịn hơn bước 0.5°.
  let wSum = 0
  let aSum = 0
  for (let i = Math.max(0, peak - 2); i <= Math.min(bins - 1, peak + 2); i++) {
    wSum += smooth[i]
    aSum += smooth[i] * (i * STEP - RANGE)
  }
  const angle = wSum > 0 ? aSum / wSum : peak * STEP - RANGE
  // Đỉnh phải chiếm tỉ trọng đủ lớn mới tin (cạnh ngang thật thường > 0.16
  // sau làm mượt; ảnh không có đường ngang trội sẽ tản mát).
  const confident = peakShare >= 0.16
  return { angleDeg: confident ? angle : 0, confident, peakShare }
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v))

/** Hệ số kênh từ Temp (Kelvin, -2000..2000) + Tint (-100..100). */
export function tempTintGains(temp: number, tint: number): [number, number, number] {
  const t = clamp(temp / 4000, -0.5, 0.5)
  const ti = clamp(tint / 100, -1, 1)
  return [
    clamp((1 + t) * (1 + ti * 0.08), 0.4, 2.2),
    clamp(1 - ti * 0.12, 0.4, 2.2),
    clamp((1 - t) * (1 + ti * 0.08), 0.4, 2.2),
  ]
}

export type BalanceParams = {
  mode: 'auto' | 'reference'
  strength: number // 0–100
  temp: number
  tint: number
  brightness: number // -100..100
  contrast: number // -100..100
}

/**
 * Dựng filter cân bằng sáng & màu.
 * - auto: gray-world gains (kẹp 0.6–1.67) + kéo giãn tương phản theo
 *   percentile 1%/99% về 8/247, pha theo strength.
 * - reference: khớp mean/std từng kênh theo ảnh mẫu (Reinhard đơn giản).
 * Temp/Tint + sáng/tương phản tay cộng thêm sau cùng.
 */
export function autoBalanceFilter(
  stats: ImageStats,
  params: BalanceParams,
  ref?: ImageStats
): string {
  const s = clamp(params.strength / 100, 0, 1)
  const parts: string[] = []
  if (params.mode === 'reference' && ref) {
    const ch = (
      meanSrc: number,
      stdSrc: number,
      meanRef: number,
      stdRef: number
    ): [number, number] => {
      const kFull = clamp(stdRef / Math.max(1, stdSrc), 0.4, 2.5)
      const k = 1 + (kFull - 1) * s
      const m = meanSrc + (meanRef - meanSrc) * s
      const y0 = clamp((0 - meanSrc) * k + m, 0, 255) / 255
      const y1 = clamp((255 - meanSrc) * k + m, 0, 255) / 255
      return [y0, y1]
    }
    const [r0, r1] = ch(stats.meanR, stats.stdR, ref.meanR, ref.stdR)
    const [g0, g1] = ch(stats.meanG, stats.stdG, ref.meanG, ref.stdG)
    const [b0, b1] = ch(stats.meanB, stats.stdB, ref.meanB, ref.stdB)
    const f = (v: number) => v.toFixed(4)
    parts.push(
      `curves=r='0/${f(r0)} 1/${f(r1)}':g='0/${f(g0)} 1/${f(g1)}':b='0/${f(b0)} 1/${f(b1)}'`
    )
  } else {
    const grayMean = (stats.meanR + stats.meanG + stats.meanB) / 3
    const gain = (mean: number) => {
      const g = clamp(grayMean / Math.max(1, mean), 0.6, 1.67)
      return 1 + (g - 1) * s
    }
    const [tr, tg, tb] = tempTintGains(params.temp, params.tint)
    const gr = gain(stats.meanR) * tr
    const gg = gain(stats.meanG) * tg
    const gb = gain(stats.meanB) * tb
    parts.push(
      `colorchannelmixer=rr=${gr.toFixed(4)}:gg=${gg.toFixed(4)}:bb=${gb.toFixed(4)}`
    )
    // Kéo tương phản: p1→8, p99→247 (pha theo strength).
    const lo = stats.p1 + (8 - stats.p1) * s
    const hi = stats.p99 + (247 - stats.p99) * s
    if (hi - lo > 20) {
      const y0 = clamp((0 - lo) / (hi - lo), 0, 1)
      const y1 = clamp((255 - lo) / (hi - lo), 0, 1)
      parts.push(
        `curves=r='0/${y0.toFixed(4)} 1/${y1.toFixed(4)}':g='0/${y0.toFixed(4)} 1/${y1.toFixed(4)}':b='0/${y0.toFixed(4)} 1/${y1.toFixed(4)}'`
      )
    }
  }
  if (params.mode === 'reference') {
    const [tr, tg, tb] = tempTintGains(params.temp, params.tint)
    if (tr !== 1 || tg !== 1 || tb !== 1) {
      parts.push(
        `colorchannelmixer=rr=${tr.toFixed(4)}:gg=${tg.toFixed(4)}:bb=${tb.toFixed(4)}`
      )
    }
  }
  const eq = eqFilter(params.brightness, params.contrast, 0)
  if (eq) parts.push(eq)
  return parts.join(',')
}

/** eq filter từ sáng/tương phản/bão hòa thang -100..100. '' nếu tất cả 0. */
export function eqFilter(
  brightness: number,
  contrast: number,
  saturation: number
): string {
  const b = clamp(brightness / 250, -0.4, 0.4)
  const c = clamp(1 + contrast / 100, 0.2, 2.4)
  const sat = clamp(1 + saturation / 100, 0, 3)
  if (b === 0 && c === 1 && sat === 1) return ''
  return `eq=brightness=${b.toFixed(3)}:contrast=${c.toFixed(3)}:saturation=${sat.toFixed(3)}`
}

export type LightingParams = {
  brightness: number
  contrast: number
  saturation: number
  temp: number
  tint: number
}

/** Filter Ánh sáng cơ bản (ffmpeg). */
export function lightingFilter(p: LightingParams): string {
  const parts: string[] = []
  const eq = eqFilter(p.brightness, p.contrast, p.saturation)
  if (eq) parts.push(eq)
  const [tr, tg, tb] = tempTintGains(p.temp, p.tint)
  if (tr !== 1 || tg !== 1 || tb !== 1) {
    parts.push(
      `colorchannelmixer=rr=${tr.toFixed(4)}:gg=${tg.toFixed(4)}:bb=${tb.toFixed(4)}`
    )
  }
  return parts.length > 0 ? parts.join(',') : 'null'
}

/**
 * Filter khử nhiễu theo mức nhiễu ước lượng (sigma thang 0–255) hoặc mức
 * tay 0–100. Nhiễu cao dùng nlmeans (đẹp hơn, chậm hơn), còn lại hqdn3d.
 */
export function denoiseFilter(noiseSigma: number, manual?: number): string {
  const level =
    manual != null && Number.isFinite(manual)
      ? clamp(manual, 0, 100)
      : clamp(noiseSigma * 9, 0, 100)
  if (level < 6) return 'null'
  if (level >= 72) {
    const s = (6 + (level - 72) * 0.25).toFixed(1)
    return `nlmeans=s=${s}:p=7:r=15`
  }
  const l = (1.5 + level * 0.07).toFixed(2)
  const c = (1.2 + level * 0.05).toFixed(2)
  const ls = (3 + level * 0.09).toFixed(2)
  const cs = (2.5 + level * 0.07).toFixed(2)
  return `hqdn3d=${l}:${c}:${ls}:${cs}`
}
