import { tf, tr } from '../lib/i18n'
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import Pagination, { PAGE_SIZE } from '../components/Pagination'
import {
  Ban,
  Copy,
  Eye,
  FolderOpen,
  ImagePlus,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'
import {
  DEFAULT_STYLE,
  STYLE_PRESETS,
  applyStyle,
  slugifyFolder,
  styleFolder,
  type StylePreset,
} from '../lib/styles'
import { DEFAULT_TOPIC, TOPICS, type Topic } from '../lib/topics'
import { isHumanFullBody, FULLBODY_16MP_NOTICE } from '../lib/fullbody'
import { formatTime } from '../lib/format'
import {
  sizeDescription,
  sizeOptionLabel,
  sizeOptions,
} from '../lib/sizes'
import type {
  AgentId,
  AppSettings,
  ComfyStatusInfo,
  DetectedNodesInfo,
  JobRecord,
  JobStatus,
  OutputFileInfo,
} from '../types/ipc'

const FALLBACK_ASPECTS = [
  '1:1 (Square)',
  '2:3 (Portrait Photo)',
  '3:2 (Photo)',
  '3:4 (Portrait Standard)',
  '4:3 (Standard)',
  '9:16 (Portrait Widescreen)',
  '16:9 (Widescreen)',
  '21:9 (Ultrawide)',
]

// Hậu tố chi tiết ở cuối mỗi prompt đã soạn (v0.1.33: dặn Gemini viết
// luôn vào cuối prompt; stripAgentForm dùng để bóc khi bấm star lại).
const IDEA_TEMPLATE_SUFFIX = 'highly detailed, natural lighting, sharp focus'

/** Tách text batch thành các prompt theo số thứ tự (1. 2. 3...) — mỗi prompt
 *  có thể xuống nhiều dòng; dòng bắt đầu bằng "N." thì mở prompt mới, các
 *  dòng sau (không có số) là phần tiếp của prompt đó. Nếu không có dòng
 *  nào đánh số thì fallback về dạng cũ: mỗi dòng không trống là 1 prompt. */
function parseNumberedPrompts(text: string): string[] {
  const lines = text.split('\n')
  const numberedRe = /^(\d+)\.(?:\s+(.*))?$/
  const hasNumbered = lines.some((l) => numberedRe.test(l.trim()))
  if (!hasNumbered) {
    return lines.map((s) => s.trim()).filter(Boolean)
  }
  const prompts: string[] = []
  let current: string[] = []
  const flush = () => {
    const joined = current.map((s) => s.trim()).filter(Boolean).join(' ')
    if (joined) prompts.push(joined)
    current = []
  }
  for (const rawLine of lines) {
    const line = rawLine.trim()
    const m = line.match(numberedRe)
    if (m) {
      flush()
      if (m[2]) current.push(m[2])
    } else if (line) {
      current.push(line)
    }
  }
  flush()
  return prompts
}

// Bóc phần nội dung thô khỏi prompt đã soạn theo dạng chuẩn (để bấm star
// lại không lồng dạng 2 lần; đổi Style/Chủ đề rồi bấm lại thì soạn lại
// theo Style/Chủ đề mới). Bóc cả hậu tố chi tiết ở cuối để không nhân đôi.
function stripAgentForm(text: string): string {
  let t = text.trim()
  // Bóc tiền tố dạng "a <chủ đề> image in <phong cách> style, " ở đầu.
  t = t.replace(/^a\s+.+?\s+image in\s+.+?\s+style,\s*/i, '')
  // Bóc hậu tố chi tiết ở cuối.
  if (t.endsWith(`, ${IDEA_TEMPLATE_SUFFIX}`)) {
    t = t.slice(0, t.length - IDEA_TEMPLATE_SUFFIX.length - 2).trim()
  } else if (t === IDEA_TEMPLATE_SUFFIX) {
    t = ''
  }
  return t.trim()
}

const STATUS_META: Record<JobStatus, { label: string; cls: string }> = {
  queued: { label: 'Đang đợi', cls: 'text-slate-400' },
  running: { label: 'Đang chạy', cls: 'text-amber-400' },
  done: { label: 'Xong', cls: 'text-emerald-400' },
  failed: { label: 'Lỗi', cls: 'text-red-400' },
  cancelled: { label: 'Đã hủy', cls: 'text-red-400' },
}

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

function fmtDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  const r = s % 60
  if (m < 60) return `${m}m${String(r).padStart(2, '0')}s`
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}m`
}

/** Thời gian render của job (không tính chờ hàng đợi): xong thì
 *  doneAt-startedAt, đang chạy thì đếm sống từ startedAt. */
function jobDuration(job: JobRecord): string {
  const start = job.startedAt ?? job.createdAt
  if (job.doneAt) return fmtDuration(job.doneAt - start)
  if (job.status === 'running') return `${fmtDuration(Date.now() - start)}…`
  return ''
}

/** Dòng tổng thời gian của 1 batch: xong bao nhiêu, render cộng dồn,
 *  và tổng thời gian từ lúc gửi tới lúc job cuối xong. */
function batchSummary(batchJobs: JobRecord[]): string {
  const size = batchJobs[0]?.batchSize ?? batchJobs.length
  const done = batchJobs.filter((j) => j.doneAt)
  const renderMs = done.reduce(
    (sum, j) => sum + (j.doneAt! - (j.startedAt ?? j.createdAt)),
    0
  )
  const firstSent = Math.min(...batchJobs.map((j) => j.createdAt))
  const sent = new Date(firstSent).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  })
  if (done.length === batchJobs.length && done.length > 0) {
    const wall = Math.max(...done.map((j) => j.doneAt!)) - firstSent
    return tf('Batch {0} ảnh • render {1} • tổng {2} • gửi {3}', size, fmtDuration(renderMs), fmtDuration(wall), sent)
  }
  return tf('Batch {0} ảnh • xong {1}/{2} • render {3} • gửi {4}', size, done.length, size, fmtDuration(renderMs), sent)
}

function jobLabel(job: JobRecord): string {
  return `${job.style || DEFAULT_STYLE} • ${job.topic || DEFAULT_TOPIC} • ${job.aspect || '—'}`
}

// Cache data URL ảnh gallery theo file (đọc 1 lần / phiên, đổi filter không
// đọc lại file). Key = subfolder/filename.
const galleryDataUrlCache = new Map<string, string>()

/**
 * Ảnh 1 thẻ gallery: ưu tiên đọc file local qua IPC `image:getDataUrl`
 * (đường dẫn thật trên đĩa: outputDir + subfolder + filename — đã đúng
 * sau v0.1.17) thay vì URL /view của ComfyUI (URL /view lấy đường dẫn từ
 * filename_prefix nên vẫn sai, vụ 23:22 30/11). Đọc local lỗi thì dùng lại
 * URL /view; cả hai lỗi thì gọi onError để thẻ hiện khung báo lỗi.
 */
function GalleryImage({
  file,
  onOpenViewer,
  onError,
}: {
  file: OutputFileInfo
  onOpenViewer: () => void
  onError: () => void
}) {
  const cacheKey = `${file.subfolder || ''}/${file.filename}`
  const [src, setSrc] = useState<string | null>(
    galleryDataUrlCache.get(cacheKey) ?? null
  )
  const [triedViewUrl, setTriedViewUrl] = useState(false)
  useEffect(() => {
    if (src) return
    let cancelled = false
    window.electronAPI
      .getImageDataUrl({ filename: file.filename, subfolder: file.subfolder })
      .then((r) => {
        if (cancelled) return
        if (r.ok && r.dataUrl) {
          galleryDataUrlCache.set(cacheKey, r.dataUrl)
          setSrc(r.dataUrl)
        } else {
          // Không đọc được file local → dùng URL /view như trước.
          setSrc(file.url)
          setTriedViewUrl(true)
        }
      })
      .catch(() => {
        if (cancelled) return
        setSrc(file.url)
        setTriedViewUrl(true)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey])
  if (!src) {
    return <div className="aspect-[4/3] w-full animate-pulse bg-slate-900" />
  }
  return (
    <img
      src={src}
      alt=""
      onClick={onOpenViewer}
      onError={() => {
        // Data URL local lỗi (hiếm) mà chưa thử /view thì thử /view;
        // /view cũng lỗi thì báo hỏng.
        if (!triedViewUrl && src !== file.url) {
          setSrc(file.url)
          setTriedViewUrl(true)
        } else {
          onError()
        }
      }}
      className="aspect-[4/3] w-full cursor-pointer object-cover"
    />
  )
}

type Props = {
  agent: AgentId
  status: ComfyStatusInfo | null
  onRefreshStatus: () => void
}

export default function Workshop({ agent, status, onRefreshStatus }: Props) {
  const [allJobs, setAllJobs] = useState<JobRecord[]>([])
  // Tab Tạo ảnh chỉ hiện job tạo ảnh — job sửa ảnh (kind 'edit') thuộc
  // tab Sửa ảnh, không lẫn vào Danh sách Task ở đây.
  const jobs = allJobs.filter((j) => j.kind !== 'edit')
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [detected, setDetected] = useState<DetectedNodesInfo | null>(null)
  // Danh sách style thật (tính năng 7): đọc từ settings, chưa tải xong thì
  // dùng 9 style mặc định trong code làm tạm.
  const presets: StylePreset[] =
    settings?.styles && settings.styles.length > 0
      ? settings.styles
      : STYLE_PRESETS
  // Danh sách chủ đề thật (tính năng 8): cùng cách làm với style.
  const topics: Topic[] =
    settings?.topics && settings.topics.length > 0
      ? settings.topics
      : TOPICS

  // Nếu style / chủ đề đang chọn bị đổi tên/xóa trong Cài đặt thì về mục đầu tiên.
  useEffect(() => {
    if (
      settings?.styles?.length &&
      !settings.styles.some((p) => p.name === style)
    ) {
      setStyle(settings.styles[0].name)
    }
    if (
      settings?.topics?.length &&
      !settings.topics.some((t) => t.name === topic)
    ) {
      setTopic(settings.topics[0].name)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings])

  // --- Form ---
  const [style, setStyle] = useState<string>(DEFAULT_STYLE)
  const [topic, setTopic] = useState<string>(DEFAULT_TOPIC)
  const [aspect, setAspect] = useState<string>('')
  const [sizeMp, setSizeMp] = useState<number>(16) // tính năng 6 (sửa 30/11 tối): số MP 1–16, 1 = Draft, 2–16 = Full
  // Realism LoRA: bật thì submit gắn LoRA Facial Realism + trigger tự
  // động. Giá trị nạp từ Cài đặt, đổi ở form thì lưu lại vào Cài đặt.
  const [realismEnabled, setRealismEnabled] = useState(true)
  const [realismStrength, setRealismStrength] = useState(0.6)
  const [prompt, setPrompt] = useState('')
  // Ảnh tham chiếu (tính năng 9 + quy tắc bypass 19:18): danh sách theo
  // thứ tự — ảnh thứ k xếp vào slot Picture k (1..10), lấp đầy từ 1 trở
  // lên; xóa ảnh ở một slot thì các ảnh sau dồn lên, không lỗ trống giữa.
  const [refOpen, setRefOpen] = useState(false)
  const [refImages, setRefImages] = useState<
    { filename: string; dataBase64: string; previewUrl: string }[]
  >([])
  const [seedText, setSeedText] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // --- Batch prompt (tính năng 5) ---
  const [batchPromptOpen, setBatchPromptOpen] = useState(false)
  const [batchPromptText, setBatchPromptText] = useState('')
  // Ý tưởng cho AI soạn batch (v0.1.34): người dùng nhập dữ liệu cơ bản
  // (tiếng Việt cũng được) như ô Prompt của tạo ảnh đơn — agent dịch sang
  // tiếng Anh rồi căn cứ Style/Chủ đề để viết 10 biến thể từ ý tưởng đó.
  const [batchIdea, setBatchIdea] = useState('')
  // Nút ✨ đang gọi Gemini thật (v0.1.33): khóa nút + hiện "Đang soạn…".
  const [starLoading, setStarLoading] = useState(false)
  const [batchStarLoading, setBatchStarLoading] = useState(false)
  // Prompt batch đã nạp (tính năng 5): popup chỉ ĐIỀN prompt, không đưa
  // thẳng vào hàng đợi. Nạp xong, người dùng quay ra kiểm tra thông số
  // rồi nhấn Tạo ảnh — lúc đó submitSingle mới đưa cả batch vào hàng đợi.
  const [batchLines, setBatchLines] = useState<string[]>([])

  // --- Gallery / Task ---
  const [filterStyle, setFilterStyle] = useState('Tất cả')
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null)
  const [showAllPrompts, setShowAllPrompts] = useState(false)
  const [openPromptId, setOpenPromptId] = useState<string | null>(null)

  // --- Viewer ---
  const [viewerJobId, setViewerJobId] = useState<string | null>(null)
  // Src ảnh viewer (popup xem lớn): ưu tiên data URL file local (cùng lý do
  // GalleryImage), chưa tải xong thì dùng URL /view.
  const [viewerSrc, setViewerSrc] = useState<string | null>(null)
  // Job nào ảnh gallery tải lỗi (onError) — hiện khung báo lỗi thay vì ô đen
  // (chẩn đoán vụ 23:06 30/11: job Xong nhưng cột phải đen thui).
  const [brokenImageJobIds, setBrokenImageJobIds] = useState<Set<string>>(
    new Set()
  )
  const [lensOn, setLensOn] = useState(true)
  // Mức phóng đại kính lúp 1x–5x, chỉnh bằng cử chỉ (không chọn bằng select):
  // lăn chuột / chụm 2 ngón trên trackpad / chụm 2 ngón cảm ứng khi bật
  // Kính lúp. Mặc định 2x.
  const [zoom, setZoom] = useState<number>(2)
  const [lens, setLens] = useState<{ x: number; y: number; w: number } | null>(
    null
  )
  // Ref ảnh viewer + trạng thái chụm 2 ngón (cảm ứng) để zoom kính lúp.
  const viewerImgRef = useRef<HTMLImageElement | null>(null)
  const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(
    null
  )

  // --- Compare (tính năng 2) ---
  const [compare, setCompare] = useState<{
    baseId: string
    newId: string
  } | null>(null)
  const [compareBusy, setCompareBusy] = useState(false)

  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number | null>(null)
  const prevJobsRef = useRef<Map<string, JobStatus>>(new Map())
  const settingsRef = useRef<AppSettings | null>(null)
  const activeBatchRef = useRef<{ ids: string[] } | null>(null)
  const compareRef = useRef<string | null>(null)
  const [activeBatch, setActiveBatch] = useState<{ ids: string[] } | null>(
    null
  )

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 4500)
  }, [])

  useEffect(() => {
    settingsRef.current = settings
  }, [settings])

  useEffect(() => {
    activeBatchRef.current = activeBatch
  }, [activeBatch])

  const detectCompare = useCallback((list: JobRecord[]) => {
    if (compareRef.current) return
    const regen = list.find(
      (j) => j.regenerateOf && j.status === 'done' && j.outputs.length > 0
    )
    if (!regen || !regen.regenerateOf) return
    const base = list.find((j) => j.id === regen.regenerateOf)
    // Job gốc bị xóa mất rồi: để job mới như card thường, không popup.
    if (!base || base.outputs.length === 0) return
    compareRef.current = regen.id
    setCompare({ baseId: base.id, newId: regen.id })
  }, [])

  const pollJobs = useCallback(async () => {
    let fresh: JobRecord[]
    try {
      fresh = await window.electronAPI.refreshJobs()
    } catch {
      return // ComfyUI offline: giữ trạng thái cũ.
    }
    const prev = prevJobsRef.current
    let freedOnce = false
    for (const j of fresh) {
      const old = prev.get(j.id)
      if (old && old !== 'done' && j.status === 'done') {
        // Giải phóng sau mỗi ảnh (tùy chọn trong Cài đặt).
        if (settingsRef.current?.freeAfterEachImage && !freedOnce) {
          freedOnce = true
          window.electronAPI.freeMemory().catch(() => undefined)
        }
      }
      prev.set(j.id, j.status)
    }
    setAllJobs(fresh)

    // Batch xong hết → thả chống ngủ + giải phóng 1 lần (trừ khi đã free
    // sau mỗi ảnh rồi).
    const batch = activeBatchRef.current
    if (batch) {
      const batchJobs = fresh.filter((j) => batch.ids.includes(j.id))
      if (
        batchJobs.length > 0 &&
        batchJobs.every(
          (j) =>
            j.status === 'done' ||
            j.status === 'failed' ||
            j.status === 'cancelled'
        )
      ) {
        activeBatchRef.current = null
        setActiveBatch(null)
        window.electronAPI.allowSleep().catch(() => undefined)
        if (!settingsRef.current?.freeAfterEachImage) {
          window.electronAPI
            .freeMemory()
            .catch(() => undefined)
            .then(() => onRefreshStatus())
        }
        showToast('Batch xong')
      }
    }

    detectCompare(fresh)
  }, [detectCompare, onRefreshStatus, showToast])

  // Nạp lần đầu: settings + node + jobs (kèm popup compare còn dở từ lần
  // trước — job tạo lại xong mà app tắt thì mở app lại popup mở lại).
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const s = await window.electronAPI.getSettings()
        if (cancelled) return
        setSettings(s)
        settingsRef.current = s
        setAspect(s.aspectRatio || '')
        // defaultSize cũ là chuỗi 'full'/'draft' — quy ra số MP.
        const ds = s.defaultSize as unknown
        setSizeMp(
          typeof ds === 'number' && Number.isFinite(ds)
            ? Math.round(ds)
            : ds === 'draft'
              ? 1
              : 16
        )
        setRealismEnabled(s.realismEnabled !== false)
        setRealismStrength(
          typeof s.realismStrength === 'number' &&
            Number.isFinite(s.realismStrength)
            ? Math.max(0, Math.min(1, s.realismStrength))
            : 0.6
        )
      } catch {
        // dùng mặc định
      }
      try {
        const d = await window.electronAPI.detectNodes()
        if (!cancelled) setDetected(d)
      } catch {
        // ComfyUI offline — tỉ lệ dùng danh sách dự phòng.
      }
      try {
        const js = await window.electronAPI.getJobs()
        if (cancelled) return
        setAllJobs(js)
        prevJobsRef.current = new Map(js.map((j) => [j.id, j.status]))
        detectCompare(js)
      } catch {
        // ignore
      }
    })()
    return () => {
      cancelled = true
    }
  }, [detectCompare])

  // Tỉ lệ đang chọn không có trong workflow thì về "(Theo workflow)"
  // (v0.1.36): vd settings cũ lưu '4:3 (Landscape Standard)' trong khi
  // workflow chỉ có '4:3 (Standard)' — để nguyên thì submit gửi tỉ lệ
  // sai, ComfyUI loại SaveImage, không ra ảnh (Hung gặp 02:24 01/12).
  useEffect(() => {
    const opts = detected?.aspectOptions
    if (!opts || opts.length === 0) return
    setAspect((cur) => (cur !== '' && !opts.includes(cur) ? '' : cur))
  }, [detected])

  useEffect(() => {
    const t = window.setInterval(() => void pollJobs(), 2000)
    return () => window.clearInterval(t)
  }, [pollJobs])

  // Đổi trang mà batch đang chạy: thả chống ngủ để không kẹt khóa.
  useEffect(() => {
    return () => {
      if (activeBatchRef.current) {
        void window.electronAPI.allowSleep().catch(() => undefined)
      }
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    }
  }, [])

  // --- Submit ---
  const parseSeed = (): number | null => {
    const t = seedText.trim()
    if (!t) return null
    const n = Number(t)
    return Number.isFinite(n) ? Math.floor(n) : null
  }

  /** Prompt cuối trước khi gắn style: chỉ lấy ô prompt tay. */
  const buildBasePrompt = (): string | null => {
    const manual = prompt.trim()
    return manual || null
  }

  const submitRaw = async (req: {
    prompt: string
    seed: number | null
    quantity: number
    regenerateOf?: string
  }): Promise<JobRecord[]> => {
    const res = await window.electronAPI.submit({
      prompt: req.prompt,
      seed: req.seed,
      aspect,
      quantity: req.quantity,
      style,
      topic,
      size: sizeMp,
      realism: { enabled: realismEnabled, strength: realismStrength },
      // Ảnh tham chiếu (tính năng 9): ảnh thứ k trong danh sách -> slot
      // Picture k (1..10), lấp đầy từ 1 trở lên, không lỗ trống.
      pictures: refImages.map((img, i) => ({
        slot: i + 1,
        filename: img.filename,
        dataBase64: img.dataBase64,
      })),
      ...(req.regenerateOf ? { regenerateOf: req.regenerateOf } : {}),
    })
    setAllJobs((prev) => [...res.jobs, ...prev])
    return res.jobs
  }

  const submitSingle = async () => {
    if (!status?.online) {
      showToast(tr('ComfyUI chưa chạy — kiểm tra lại ở Cài đặt'))
      return
    }
    // Batch prompt đã nạp (tính năng 5): nhấn Tạo ảnh là đưa cả batch vào
    // hàng đợi — không submit ngay lúc nạp prompt. Nạp xong xóa danh
    // sách đã nạp để lần nhấn sau lại tạo ảnh đơn như thường.
    if (batchLines.length > 0) {
      const lines = batchLines
      setBatchLines([])
      setSubmitting(true)
      try {
        await startBatch(lines, 'lines')
        if (fullbodyNeeds16) showToast(FULLBODY_16MP_NOTICE)
      } finally {
        setSubmitting(false)
      }
      return
    }
    const base = buildBasePrompt()
    if (!base) {
      showToast(tr('Nhập prompt hoặc ý tưởng trước đã'))
      return
    }
    setSubmitting(true)
    try {
      await submitRaw({
        prompt: applyStyle(base, style, presets),
        seed: parseSeed(),
        quantity: 1,
      })
      showToast(fullbodyNeeds16 ? FULLBODY_16MP_NOTICE : tr('Đã đưa vào hàng đợi'))
      // Seed dùng 1 lần rồi xóa: ô seed giữ số cũ thì lần submit sau
      // gửi lại cùng seed + cùng prompt + cùng tên file → ComfyUI lấy
      // cả graph từ cache, xong trong vài chục ms, không có ảnh mới.
      setSeedText('')
    } catch (e) {
      showToast(tf('Tạo ảnh thất bại: {0}', errText(e)))
    } finally {
      setSubmitting(false)
    }
  }

  const startBatch = async (
    prompts: string[],
    batchMode: 'theme' | 'lines'
  ) => {
    if (!status?.online) {
      showToast(tr('ComfyUI chưa chạy — kiểm tra lại ở Cài đặt'))
      return
    }
    if (prompts.length === 0) return
    // Giải phóng VRAM trước khi batch bắt đầu (tính năng 1).
    try {
      await window.electronAPI.freeMemory()
    } catch {
      // ComfyUI có thể chưa sẵn sàng — vẫn submit, báo lỗi sau nếu có.
    }
    try {
      await window.electronAPI.preventSleep()
    } catch {
      // không chặn được thì vẫn chạy batch
    }
    const baseSeed = parseSeed()
    const batchId = crypto.randomUUID()
    const ids: string[] = []
    try {
      for (let i = 0; i < prompts.length; i++) {
        const res = await window.electronAPI.submit({
          prompt: applyStyle(prompts[i], style, presets),
          seed: baseSeed == null ? null : baseSeed + i,
          aspect,
          quantity: 1,
          batchId,
          batchIndex: i + 1,
          batchSize: prompts.length,
          style,
          topic,
          size: sizeMp,
          realism: { enabled: realismEnabled, strength: realismStrength },
          pictures: refImages.map((img, j) => ({
            slot: j + 1,
            filename: img.filename,
            dataBase64: img.dataBase64,
          })),
        })
        ids.push(...res.jobs.map((j) => j.id))
        setAllJobs((prev) => [...res.jobs, ...prev])
      }
      setActiveBatch({ ids })
      showToast(
        batchMode === 'theme'
          ? tf('Đã đưa batch {0} ảnh vào hàng đợi', prompts.length)
          : tf('Đã đưa {0} prompt vào hàng đợi', prompts.length)
      )
      // Như submit đơn: seed dùng 1 lần rồi xóa để lần sau random mới,
      // tránh gửi lại cùng seed → ComfyUI lấy cả graph từ cache.
      setSeedText('')
    } catch (e) {
      // Đã submit được 1 phần thì vẫn theo dõi phần đó.
      if (ids.length > 0) setActiveBatch({ ids })
      else {
        window.electronAPI.allowSleep().catch(() => undefined)
      }
      showToast(tf('Batch thất bại: {0}', errText(e)))
    }
  }

  const submitBatchPrompts = () => {
    const lines = parseNumberedPrompts(batchPromptText)
    if (lines.length === 0) {
      showToast(tr('Chưa có prompt nào — đánh số 1. 2. 3... trước mỗi prompt'))
      return
    }
    // Chỉ NẠP prompt vào form, không đưa vào hàng đợi: người dùng quay ra
    // kiểm tra thông số (style/chủ đề/tỉ lệ/kích thước/seed) rồi nhấn Tạo
    // ảnh — submitSingle mới đưa cả batch vào hàng đợi.
    setBatchLines(lines)
    setBatchPromptOpen(false)
    showToast(tf('Đã nạp {0} prompt — kiểm tra thông số rồi nhấn Tạo ảnh', lines.length))
  }

  const regenerate = async (job: JobRecord) => {
    if (!status?.online) {
      showToast(tr('ComfyUI chưa chạy — kiểm tra lại ở Cài đặt'))
      return
    }
    setViewerJobId(null)
    try {
      // Tạo lại dùng lại đúng danh sách ảnh tham chiếu của job gốc
      // (chỉ gửi tên file — file đã có sẵn trên ComfyUI input/, không
      // upload lại). Job cũ (trước tính năng 9) chỉ có picture1 thì
      // coi như slot 1.
      const regenPictures = (
        job.pictures?.length
          ? job.pictures
          : job.picture1
            ? [{ slot: 1, filename: job.picture1 }]
            : []
      ).map((p) => ({ slot: p.slot, filename: p.filename }))
      await window.electronAPI.submit({
        prompt: job.prompt,
        seed: null, // seed random mới
        aspect: job.aspect,
        quantity: 1,
        style: job.style ?? DEFAULT_STYLE,
        topic: job.topic ?? topic,
        size: job.size ?? sizeMp,
        // Tạo lại giữ đúng Realism của job gốc.
        realism: {
          enabled: (job.realismStrength ?? 0) > 0,
          strength: job.realismStrength ?? realismStrength,
        },
        pictures: regenPictures,
        regenerateOf: job.id,
      })
      showToast(tr('Đang tạo lại với seed mới…'))
    } catch (e) {
      showToast(tf('Tạo lại thất bại: {0}', errText(e)))
    }
  }

  // --- Compare (tính năng 2) ---
  const compareBase = compare
    ? jobs.find((j) => j.id === compare.baseId) ?? null
    : null
  const compareNew = compare
    ? jobs.find((j) => j.id === compare.newId) ?? null
    : null

  const trashOutputFile = async (f: OutputFileInfo) => {
    try {
      await window.electronAPI.trashOutput({
        filename: f.filename,
        subfolder: f.subfolder,
      })
    } catch {
      // Chưa đặt thư mục output hoặc file không còn — bỏ qua.
    }
  }

  const closeCompare = () => {
    compareRef.current = null
    setCompare(null)
  }

  const compareKeepNew = async () => {
    if (!compareBase || !compareNew || compareBusy) return
    setCompareBusy(true)
    const oldFile = compareBase.outputs[0]
    try {
      const fresh = await window.electronAPI.updateJobOutputs({
        id: compareBase.id,
        outputs: compareNew.outputs,
        seed: compareNew.seed,
      })
      const after = await window.electronAPI.removeJob(compareNew.id)
      // removeJob trả jobs mới nhất; updateJobOutputs đã xong trước đó.
      setAllJobs(after.length >= fresh.length ? after : fresh)
      closeCompare()
      showToast(tr('Đã lưu ảnh mới (ghi đè)'))
      if (oldFile) void trashOutputFile(oldFile)
    } catch (e) {
      showToast(tf('Lưu thất bại: {0}', errText(e)))
    } finally {
      setCompareBusy(false)
    }
  }

  const compareDiscard = async () => {
    if (!compareBase || !compareNew || compareBusy) return
    setCompareBusy(true)
    const newFile = compareNew.outputs[0]
    try {
      const after = await window.electronAPI.removeJob(compareNew.id)
      setAllJobs(after)
      closeCompare()
      showToast(tr('Đã giữ ảnh cũ'))
      if (newFile) void trashOutputFile(newFile)
    } catch (e) {
      showToast(tf('Hủy thất bại: {0}', errText(e)))
    } finally {
      setCompareBusy(false)
    }
  }

  const compareAgain = async () => {
    if (!compareBase || !compareNew || compareBusy) return
    setCompareBusy(true)
    const newFile = compareNew.outputs[0]
    const base = compareBase
    try {
      await window.electronAPI.removeJob(compareNew.id)
      closeCompare()
      if (newFile) void trashOutputFile(newFile)
      await regenerate(base)
    } catch (e) {
      showToast(tf('Tạo lại thất bại: {0}', errText(e)))
    } finally {
      setCompareBusy(false)
    }
  }

  // --- Gallery ---
  const doneJobs = jobs
    .filter((j) => j.status === 'done' && j.outputs.length > 0)
    .sort((a, b) => (b.doneAt ?? b.createdAt) - (a.doneAt ?? a.createdAt))
  const stylesInJobs = [...new Set(doneJobs.map((j) => j.style || DEFAULT_STYLE))]
  const chips = [
    tr('Tất cả'),
    ...presets.map((p) => p.name),
    ...stylesInJobs.filter((s) => !presets.some((p) => p.name === s)),
  ]
  const visibleJobs = doneJobs.filter(
    (j) =>
      (filterStyle === 'Tất cả' ||
        (j.style || DEFAULT_STYLE) === filterStyle) &&
      (!selectedJobId || j.id === selectedJobId)
  )
  // Phân trang 30 ảnh/trang để nhẹ RAM (chỉ render trang hiện tại).
  const [galleryPage, setGalleryPage] = useState(1)
  useEffect(() => {
    setGalleryPage(1)
  }, [filterStyle, selectedJobId])
  const galleryTotalPages = Math.max(1, Math.ceil(visibleJobs.length / PAGE_SIZE))
  const galleryCurPage = Math.min(galleryPage, galleryTotalPages)
  const pagedJobs = visibleJobs.slice(
    (galleryCurPage - 1) * PAGE_SIZE,
    galleryCurPage * PAGE_SIZE
  )

  const aspectOptions =
    detected?.aspectOptions && detected.aspectOptions.length > 0
      ? detected.aspectOptions
      : FALLBACK_ASPECTS

  const viewerJob = viewerJobId
    ? jobs.find((j) => j.id === viewerJobId) ?? null
    : null
  const viewerFile = viewerJob?.outputs[0] ?? null

  // Viewer mở → tải data URL file local (dùng cache gallery nếu có sẵn).
  useEffect(() => {
    if (!viewerFile) {
      setViewerSrc(null)
      return
    }
    const key = `${viewerFile.subfolder || ''}/${viewerFile.filename}`
    const cached = galleryDataUrlCache.get(key)
    if (cached) {
      setViewerSrc(cached)
      return
    }
    let cancelled = false
    window.electronAPI
      .getImageDataUrl({
        filename: viewerFile.filename,
        subfolder: viewerFile.subfolder,
      })
      .then((r) => {
        if (cancelled) return
        if (r.ok && r.dataUrl) {
          galleryDataUrlCache.set(key, r.dataUrl)
          setViewerSrc(r.dataUrl)
        } else {
          setViewerSrc(viewerFile.url)
        }
      })
      .catch(() => {
        if (!cancelled) setViewerSrc(viewerFile.url)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewerFile?.filename, viewerFile?.subfolder])

  // Zoom kính lúp bằng lăn chuột / chụm 2 ngón trackpad (trình duyệt đưa
  // pinch thành sự kiện wheel kèm ctrlKey) khi bật Kính lúp. Dùng listener
  // native non-passive để preventDefault chặn cuộn khung viewer. Mức zoom
  // kẹp trong 1x–5x; 1 nấc lăn chuột ≈ ±15%.
  useEffect(() => {
    if (!lensOn || !viewerFile) return
    const img = viewerImgRef.current
    if (!img) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      setZoom((z) =>
        Math.min(5, Math.max(1, z * Math.exp(-e.deltaY * 0.0015)))
      )
    }
    img.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      img.removeEventListener('wheel', onWheel)
    }
  }, [lensOn, viewerFile?.filename, viewerFile?.subfolder])

  const reveal = async (f: OutputFileInfo) => {
    try {
      const r = await window.electronAPI.revealOutput({
        filename: f.filename,
        subfolder: f.subfolder,
      })
      if (!r.ok) showToast(r.error ?? tr('Không mở được thư mục'))
    } catch (e) {
      showToast(tf('Không mở được thư mục: {0}', errText(e)))
    }
  }

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      showToast(tr('Đã copy prompt'))
    } catch {
      showToast(tr('Copy thất bại'))
    }
  }

  // --- Ảnh tham chiếu (tính năng 9) ---
  const mimeForFile = (filename: string): string => {
    const ext = filename.split('.').pop()?.toLowerCase()
    if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg'
    if (ext === 'webp') return 'image/webp'
    return 'image/png'
  }

  const toPreviewUrl = (filename: string, dataBase64: string): string => {
    const bytes = Uint8Array.from(atob(dataBase64), (c) => c.charCodeAt(0))
    return URL.createObjectURL(
      new Blob([bytes], { type: mimeForFile(filename) })
    )
  }

  /** Chọn/thay ảnh ở slot (1-based). Slot vượt quá số ảnh hiện có thì
   *  thêm vào cuối — ảnh lấp đầy từ Picture 1 trở lên, không lỗ trống. */
  const pickReference = async (slot: number) => {
    try {
      const img = await window.electronAPI.selectImage(slot)
      if (!img) return
      const previewUrl = toPreviewUrl(img.filename, img.dataBase64)
      setRefImages((prev) => {
        const next = [...prev]
        const idx = slot - 1
        if (idx < next.length) {
          URL.revokeObjectURL(next[idx].previewUrl)
          next[idx] = { ...img, previewUrl }
        } else {
          next.push({ ...img, previewUrl })
        }
        return next.slice(0, 10)
      })
    } catch (e) {
      showToast(tf('Chọn ảnh thất bại: {0}', errText(e)))
    }
  }

  /** Xóa ảnh ở một slot — các ảnh sau dồn lên 1 slot (không lỗ trống). */
  const clearReference = (slot: number) => {
    setRefImages((prev) => {
      const next = [...prev]
      const [removed] = next.splice(slot - 1, 1)
      if (removed) URL.revokeObjectURL(removed.previewUrl)
      return next
    })
  }

  const clearAllReferences = () => {
    setRefImages((prev) => {
      for (const img of prev) URL.revokeObjectURL(img.previewUrl)
      return []
    })
  }

  // "Sử dụng AI soạn prompt ✨" dưới ô Prompt: lấy ý tưởng thô trong ô
  // Prompt, nhờ agent soạn thành prompt đầy đủ rồi điền trực tiếp vào ô
  // để người dùng xem lại trước khi nhấn Tạo ảnh (không tự submit).
  // "Sử dụng AI soạn prompt ✨" dưới ô Prompt: gọi Gemini thật (v0.1.33)
  // bằng key/model của agent đang chọn để viết prompt theo dạng chuẩn
  // Hung chốt ("a <chủ đề> image in <phong cách> style, <nội dung>").
  // Gemini viết luôn hậu tố chi tiết vào cuối prompt nên app không gắn
  // thêm. Đổi Style/Chủ đề rồi bấm lại thì soạn lại theo Style/Chủ đề mới.
  const onStarClick = async () => {
    if (agent === 'off') {
      showToast(tr('Chọn agent ở header để dùng AI soạn prompt'))
      return
    }
    const rough = stripAgentForm(prompt)
    if (!rough) {
      showToast(tr('Nhập ý tưởng vào ô Prompt trước đã'))
      return
    }
    setStarLoading(true)
    try {
      const r = await window.electronAPI.composePrompt({
        agentId: agent,
        topic,
        style,
        idea: rough,
        count: 1,
      })
      if (!r.ok || !r.text) {
        showToast(tf('Soạn prompt thất bại: {0}', r.error ?? tr('không rõ nguyên nhân')))
        return
      }
      setPrompt(r.text.trim())
      showToast(tr('Đã soạn prompt — xem lại rồi nhấn Tạo ảnh'))
    } catch (e) {
      showToast(tf('Soạn prompt thất bại: {0}', errText(e)))
    } finally {
      setStarLoading(false)
    }
  }

  // "Sử dụng AI soạn prompt ✨" trong popup batch: gọi Gemini thật
  // (v0.1.33) để viết batch 10 prompt rồi điền vào ô nhập để người dùng
  // xem lại trước khi nhấn Nạp prompt. Người dùng phải nhập ý tưởng cơ
  // bản vào ô Ý tưởng trước (v0.1.34, giống ô Prompt của tạo ảnh đơn) —
  // agent dịch ý tưởng sang tiếng Anh (nếu nhập tiếng Việt) rồi căn cứ
  // Style/Chủ đề để viết 10 biến thể từ ý tưởng đó. Mỗi prompt theo dạng
  // chuẩn Hung chốt ("a <chủ đề> image in <phong cách> style, <nội dung>"),
  // Gemini viết luôn hậu tố chi tiết vào cuối mỗi prompt.
  const onBatchStarClick = async () => {
    if (agent === 'off') {
      showToast(tr('Chọn agent ở header để dùng AI soạn prompt'))
      return
    }
    const idea = batchIdea.trim()
    if (!idea) {
      showToast(tr('Nhập ý tưởng vào ô Ý tưởng trước đã'))
      return
    }
    setBatchStarLoading(true)
    try {
      const r = await window.electronAPI.composePrompt({
        agentId: agent,
        topic,
        style,
        idea,
        count: 10,
      })
      if (!r.ok || !r.text) {
        showToast(tf('Soạn batch thất bại: {0}', r.error ?? tr('không rõ nguyên nhân')))
        return
      }
      setBatchPromptText(r.text.trim())
      showToast(tr('Đã soạn batch 10 prompt — xem lại rồi nhấn Nạp prompt'))
    } catch (e) {
      showToast(tf('Soạn batch thất bại: {0}', errText(e)))
    } finally {
      setBatchStarLoading(false)
    }
  }

  const batchPromptLines = parseNumberedPrompts(batchPromptText)

  // Cảnh báo 16MP (Hung chốt 02/12/2026): prompt full body của người
  // (tự nhập hoặc agent soạn, đơn hoặc batch) mà kích thước dưới 16MP
  // thì nhắc ngay dưới ô Kích thước + toast lúc nhấn Tạo ảnh.
  const fullbodyNeeds16 =
    sizeMp < 16 &&
    (isHumanFullBody(prompt, topic) ||
      batchLines.some((l) => isHumanFullBody(l, topic)) ||
      batchPromptLines.some((l) => isHumanFullBody(l, topic)))

  const inputCls =
    'w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none'
  const labelCls = 'mb-1 block text-xs font-medium text-slate-400'
  const btnPrimary =
    'w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50'

  return (
    <div className="flex h-full min-h-0 gap-3 p-3">
      {/* ===== Cột trái: Danh sách Task ===== */}
      <section className="flex w-60 shrink-0 flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
          <h2 className="text-sm font-semibold">{tr('Danh sách Task')}</h2>
          <button
            onClick={() => {
              void window.electronAPI
                .clearFinishedJobs()
                .then(setAllJobs)
                .catch(() => undefined)
            }}
            title={tr('Xóa các task đã xong/lỗi/hủy')}
            className="rounded px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            {tr('Dọn xong')}
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {jobs.length === 0 ? (
            <p className="px-3 py-4 text-xs leading-relaxed text-slate-500">
              {tr('Chưa có task nào. Nhập prompt rồi bấm Tạo ảnh.')}
            </p>
          ) : (
            jobs.map((job) => {
              const meta = STATUS_META[job.status]
              const selected = selectedJobId === job.id
              return (
                <div
                  key={job.id}
                  onClick={() =>
                    setSelectedJobId(selected ? null : job.id)
                  }
                  title={tr('Bấm để lọc gallery theo task này')}
                  className={`cursor-pointer border-b border-slate-800/60 px-3 py-2 ${
                    selected ? 'bg-slate-800' : 'hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium">
                      {jobLabel(job)}
                    </span>
                    <span
                      className={`shrink-0 text-[11px] font-medium ${meta.cls}`}
                    >
                      {tr(meta.label)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] text-slate-500">
                      Seed {job.seed}
                      {job.error ? ` • ${job.error}` : ''}
                    </span>
                    {job.status === 'queued' || job.status === 'running' ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          void window.electronAPI
                            .cancelJob(job.id)
                            .then(setAllJobs)
                            .catch(() => undefined)
                        }}
                        title={tr('Hủy task đang chạy')}
                        className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-red-400 hover:bg-slate-800"
                      >
                        <Ban size={12} /> {tr('Hủy')}
                      </button>
                    ) : (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          void window.electronAPI
                            .removeJob(job.id)
                            .then(setAllJobs)
                            .catch(() => undefined)
                        }}
                        title={tr('Xóa task')}
                        className="shrink-0 rounded px-1.5 py-0.5 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
        {activeBatch ? (
          <div className="border-t border-slate-800 px-3 py-2 text-xs text-amber-400">
            {tr('Batch đang chạy — máy sẽ không ngủ tới khi xong.')}
          </div>
        ) : null}
      </section>

      {/* ===== Cột giữa: Form tạo ảnh ===== */}
      <section className="flex w-[340px] shrink-0 flex-col overflow-y-auto rounded-xl border border-slate-800 bg-slate-900 p-3">
        <div className="mb-3">
          <label className={labelCls} htmlFor="style">
            Style
          </label>
          <select
            id="style"
            value={style}
            onChange={(e) => setStyle(e.target.value)}
            className={inputCls}
          >
            {presets.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-slate-500">{tr('Chọn phong cách')}</p>
        </div>

        <div className="mb-3">
          <label className={labelCls} htmlFor="topic">
            {tr('Chủ đề ảnh')}
          </label>
          <select
            id="topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className={inputCls}
          >
            {topics.map((t) => (
              <option key={t.name} value={t.name}>
                {tr(t.name)}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-slate-500">{tr('Chọn chủ đề')}</p>
        </div>

        <div className="mb-3">
          <label className={labelCls} htmlFor="realism-toggle">
            Realism
          </label>
          <div className="flex items-center gap-3">
            <button
              id="realism-toggle"
              onClick={() => {
                const next = !realismEnabled
                setRealismEnabled(next)
                void window.electronAPI
                  .updateSettings({ realismEnabled: next })
                  .catch(() => undefined)
              }}
              className={`rounded-lg border px-3 py-2 text-sm ${
                realismEnabled
                  ? 'border-emerald-600 bg-emerald-900/40 text-emerald-200'
                  : 'border-slate-700 text-slate-400 hover:bg-slate-800'
              }`}
            >
              {realismEnabled ? tr('Bật') : tr('Tắt')}
            </button>
            <input
              id="realism-strength"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={realismStrength}
              disabled={!realismEnabled}
              onChange={(e) => setRealismStrength(Number(e.target.value))}
              onMouseUp={() =>
                void window.electronAPI
                  .updateSettings({ realismStrength })
                  .catch(() => undefined)
              }
              onTouchEnd={() =>
                void window.electronAPI
                  .updateSettings({ realismStrength })
                  .catch(() => undefined)
              }
              className="flex-1 accent-emerald-500 disabled:opacity-40"
            />
            <span className="w-10 text-right text-sm text-slate-200">
              {realismStrength.toFixed(2)}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {tr('Da mặt thật hơn')}
          </p>
        </div>

        <div className="mb-3">
          <label className={labelCls} htmlFor="aspect">
            {tr('Tỉ lệ ảnh')}
          </label>
          <select
            id="aspect"
            value={aspect}
            onChange={(e) => setAspect(e.target.value)}
            className={inputCls}
          >
            <option value="">{tr('(Theo workflow)')}</option>
            {aspectOptions.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </div>

        <div className="mb-3">
          <label className={labelCls} htmlFor="sizeChoice">
            {tr('Kích thước ảnh')}
          </label>
          <select
            id="sizeChoice"
            value={sizeMp}
            onChange={(e) => setSizeMp(Number(e.target.value))}
            className={inputCls}
          >
            {sizeOptions(detected?.sizeDraftMp, detected?.sizeFullMp).map(
              (mp) => (
                <option key={mp} value={mp}>
                  {sizeOptionLabel(
                    mp,
                    detected?.sizeDraftMp,
                    detected?.sizeFullMp
                  )}
                </option>
              )
            )}
          </select>
          <p className="mt-1 text-xs text-neutral-500">
            {sizeDescription(
              sizeMp,
              detected?.sizeDraftMp,
              detected?.sizeFullMp,
              aspect || detected?.aspectCurrent || aspectOptions[0]
            )}
            {detected?.sizeFullMp != null &&
            detected?.sizeDraftMp != null &&
            detected.sizeFullMp < detected.sizeDraftMp
              ? tr('Lưu ý: với workflow này Full nhỏ hơn Draft.')
              : ''}
          </p>
          {fullbodyNeeds16 ? (
            <div className="mt-2 flex items-center gap-2 rounded-lg border border-amber-600/60 bg-amber-900/30 px-3 py-2">
              <p className="flex-1 text-xs leading-snug text-amber-200">
                {FULLBODY_16MP_NOTICE}
              </p>
              <button
                onClick={() => setSizeMp(16)}
                className="shrink-0 rounded-lg border border-amber-500 px-2.5 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-800/50"
              >
                {tr('Đặt 16MP')}
              </button>
            </div>
          ) : null}
        </div>

        <div className="mb-3">
          <label className={labelCls} htmlFor="prompt">
            {tr('Prompt (Sử dụng tiếng Anh khi tắt AI)')}
          </label>
          <textarea
            id="prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            placeholder={tr('Nhập prompt đầy đủ (hoặc dán prompt từ ảnh đã tạo)...')}
            className={`${inputCls} resize-y`}
          />
          <div className="mt-1 flex justify-end">
            <button
              onClick={() => void onStarClick()}
              disabled={agent === 'off' || starLoading}
              title={
                agent === 'off'
                  ? tr('Chọn agent ở header để bật')
                  : tr('Nhờ agent soạn prompt đầy đủ từ ý tưởng trong ô rồi điền vào ô này')
              }
              className="flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-amber-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {starLoading ? tr('Đang soạn…') : tr('Sử dụng AI soạn prompt ✨')}
            </button>
          </div>
        </div>

        <button
          onClick={() => setBatchPromptOpen(true)}
          className="mb-3 w-full rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800"
        >
          {tr('+ Tạo hàng loạt (Batch)')}
        </button>

        {/* Ảnh tham chiếu (tính năng 9, sửa 19:27 + 19:28): nút mở khung upload —
            lúc đầu chỉ hiện 1 ô trống (Picture 1); đã upload ít nhất 1 ảnh
            thì hiện nút "+" để thêm ảnh tham chiếu khác (tối đa 10 ô).
            Ảnh xếp theo thứ tự từ Picture 1 trở lên; xóa ảnh thì các ảnh
            sau dồn lên. */}
        <div className="mb-1">
          <button
            id="ref-toggle"
            onClick={() => setRefOpen((o) => !o)}
            className="flex w-full items-center justify-between rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800"
          >
            <span className="flex items-center gap-2">
              <ImagePlus size={15} /> {tr('Ảnh tham chiếu')}
            </span>
            <span className="flex items-center gap-2 text-xs text-slate-400">
              <span id="ref-count">{refImages.length}/10</span>
              <span>{refOpen ? '▴' : '▾'}</span>
            </span>
          </button>
        </div>
        {refOpen ? (
          <div className="mb-2 rounded-lg border border-slate-800 bg-slate-900/40 p-2">
            <div className="mb-2 flex items-start justify-between gap-2">
              <p className="text-[11px] leading-snug text-slate-400">
                Đã chọn {refImages.length}/10
              </p>
              {refImages.length > 0 ? (
                <button
                  onClick={clearAllReferences}
                  className="shrink-0 text-[11px] text-red-400 hover:text-red-300"
                >
                  {tr('Xóa tất cả')}
                </button>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {refImages.map((img, i) => {
                const slot = i + 1
                const label =
                  slot === 1
                    ? tr('Picture 1 — ảnh để edit (nhận diện)')
                    : tf('Picture {0} — ảnh tham chiếu thêm', slot)
                return (
                  <div
                    key={slot}
                    className="rounded-lg border border-slate-800 p-1.5"
                  >
                    <p
                      className="mb-1 truncate text-[10px] font-medium text-slate-400"
                      title={label}
                    >
                      {label}
                    </p>
                    <div className="relative">
                      <button
                        id={`ref-slot-${slot}`}
                        onClick={() => void pickReference(slot)}
                        title={tr('Bấm để thay ảnh khác')}
                        className="block w-full overflow-hidden rounded-md"
                      >
                        <img
                          src={img.previewUrl}
                          alt={img.filename}
                          className="h-20 w-full object-cover"
                        />
                      </button>
                      <button
                        onClick={() => clearReference(slot)}
                        title={tr('Xóa ảnh khỏi slot (các ảnh sau dồn lên)')}
                        className="absolute right-1 top-1 rounded-full bg-black/70 p-0.5 text-slate-200 hover:text-white"
                      >
                        <X size={12} />
                      </button>
                      <p
                        className="mt-1 truncate text-[10px] text-slate-400"
                        title={img.filename}
                      >
                        {img.filename}
                      </p>
                    </div>
                  </div>
                )
              })}
              {refImages.length === 0 ? (
                <div className="rounded-lg border border-slate-800 p-1.5">
                  <p
                    className="mb-1 truncate text-[10px] font-medium text-slate-400"
                    title={tr('Picture 1 — ảnh để edit (nhận diện)')}
                  >
                    {tr('Picture 1 — ảnh để edit (nhận diện)')}
                  </p>
                  <button
                    id="ref-slot-1"
                    onClick={() => void pickReference(1)}
                    title={tr('Bấm để thêm ảnh vào slot này')}
                    className="flex h-20 w-full flex-col items-center justify-center gap-1 rounded-md border border-dashed border-slate-600 text-xs text-slate-300 hover:bg-slate-800"
                  >
                    <Plus size={14} />
                    {tr('Thêm ảnh')}
                  </button>
                </div>
              ) : refImages.length < 10 ? (
                <button
                  id="ref-add-more"
                  onClick={() => void pickReference(refImages.length + 1)}
                  title={tr('Thêm ảnh tham chiếu khác')}
                  className="flex min-h-[104px] w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-600 text-xs text-slate-300 hover:bg-slate-800"
                >
                  <Plus size={16} />
                  {tr('Thêm ảnh tham chiếu')}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        <button
          disabled
          title={tr('Sắp có (v0.2) — phác thảo bố cục rồi đưa vào ControlNet')}
          className="mb-3 w-full cursor-not-allowed rounded-lg border border-slate-800 px-3 py-2 text-sm text-slate-600"
        >
          {tr('✎ Vẽ phác thảo bố cục (sắp có)')}
        </button>

        <div className="mb-3">
          <label className={labelCls} htmlFor="seed">
            Seed
          </label>
          <div className="flex gap-2">
            <input
              id="seed"
              value={seedText}
              onChange={(e) => setSeedText(e.target.value)}
              placeholder={tr('Trống = ngẫu nhiên')}
              inputMode="numeric"
              className={inputCls}
            />
            <button
              onClick={() =>
                setSeedText(String(Math.floor(Math.random() * 2 ** 48)))
              }
              className="shrink-0 rounded-lg border border-slate-700 px-3 text-sm hover:bg-slate-800"
            >
              {tr('Ngẫu nhiên')}
            </button>
          </div>
        </div>

        {/* Batch prompt đã nạp (tính năng 5): hiện để biết Tạo ảnh sẽ chạy batch. */}
        {batchLines.length > 0 ? (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-indigo-700 bg-indigo-950/50 px-3 py-2 text-sm">
            <span>
              Đã nạp {batchLines.length} prompt batch — kiểm tra thông số
              rồi nhấn Tạo ảnh để đưa vào hàng đợi.
            </span>
            <button
              onClick={() => setBatchLines([])}
              className="shrink-0 rounded px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
            >
              {tr('Hủy')}
            </button>
          </div>
        ) : null}

        <button
          onClick={() => void submitSingle()}
          disabled={submitting}
          className={btnPrimary}
        >
          {submitting
            ? tr('Đang đưa vào hàng đợi…')
            : batchLines.length > 0
              ? tf('Tạo {0} ảnh (batch)', batchLines.length)
              : tr('Tạo ảnh')}
        </button>
      </section>

      {/* ===== Cột phải: Gallery ===== */}
      <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 px-3 py-2">
          {chips.map((c) => (
            <button
              key={c}
              onClick={() => setFilterStyle(c)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                filterStyle === c
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {tr(c)}
            </button>
          ))}
          <button
            onClick={() => setShowAllPrompts((v) => !v)}
            className="ml-auto rounded-lg border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
          >
            {showAllPrompts ? tr('Ẩn prompt') : tr('Hiện tất cả prompt')}
          </button>
          {selectedJobId ? (
            <button
              onClick={() => setSelectedJobId(null)}
              className="rounded-lg border border-slate-700 px-2 py-1 text-xs text-amber-300 hover:bg-slate-800"
            >
              {tr('Bỏ lọc theo task ✕')}
            </button>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {visibleJobs.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              {doneJobs.length === 0
                ? tr('Chưa có ảnh nào. Tạo ảnh xong sẽ hiện ở đây.')
                : tr('Không có ảnh nào khớp bộ lọc.')}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
              {pagedJobs.map((job, idx) => {
                const file = job.outputs[0]
                const showPrompt =
                  showAllPrompts || openPromptId === job.id
                // Dòng tổng thời gian batch (v0.3.5): hiện 1 lần ở đầu
                // mỗi nhóm job cùng batchId trong gallery (đầu trang
                // cũng hiện lại nếu batch kéo dài sang trang này).
                const globalIdx = (galleryCurPage - 1) * PAGE_SIZE + idx
                const showBatchHeader =
                  !!job.batchId &&
                  (job.batchSize ?? 1) > 1 &&
                  (idx === 0 ||
                    globalIdx === 0 ||
                    visibleJobs[globalIdx - 1].batchId !== job.batchId)
                return (
                  <Fragment key={job.id}>
                    {showBatchHeader ? (
                      <div className="col-span-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-[11px] font-medium text-slate-300">
                        {batchSummary(jobs.filter((j) => j.batchId === job.batchId))}
                      </div>
                    ) : null}
                  <article
                    className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950"
                  >
                    <div className="relative">
                      {brokenImageJobIds.has(job.id) ? (
                        <div
                          className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 bg-red-950/60 p-3 text-center"
                          title={file.url}
                        >
                          <span className="text-xs font-semibold text-red-300">
                            {tr('Không tải được ảnh')}
                          </span>
                          <span className="break-all text-[11px] text-red-200/80">
                            {file.subfolder ? `${file.subfolder}/` : ''}
                            {file.filename}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {tr('Kiểm tra file có trong thư mục output không, rồi xem log (Cài đặt → Nhật ký) dòng "Job xong".')}
                          </span>
                          <button
                            className="mt-1 rounded-md border border-red-400/50 px-2 py-0.5 text-[11px] text-red-200 hover:bg-red-900/50"
                            onClick={() => {
                              setBrokenImageJobIds((prev) => {
                                const next = new Set(prev)
                                next.delete(job.id)
                                return next
                              })
                            }}
                          >
                            {tr('Thử tải lại')}
                          </button>
                        </div>
                      ) : (
                        <GalleryImage
                          file={file}
                          onOpenViewer={() => setViewerJobId(job.id)}
                          onError={() => {
                            setBrokenImageJobIds((prev) => {
                              if (prev.has(job.id)) return prev
                              const next = new Set(prev)
                              next.add(job.id)
                              return next
                            })
                          }}
                        />
                      )}
                      <span className="absolute left-2 top-2 rounded-md bg-indigo-600/90 px-2 py-0.5 text-[11px] font-semibold text-white">
                        {job.style || DEFAULT_STYLE}
                      </span>
                    </div>
                    <div className="p-2">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>
                          {job.topic || DEFAULT_TOPIC} • {job.aspect || '—'}{' '}
                          • Seed {job.seed}
                          {job.realismStrength
                            ? ` • Realism ${job.realismStrength.toFixed(2)}`
                            : ''}
                          {job.autoReference ? tr('• Ref tự động') : ''}
                          {job.batchSize && job.batchSize > 1
                            ? ` • #${job.batchIndex ?? '?'}/${job.batchSize}`
                            : ''}
                        </span>
                        <span>{jobDuration(job)}</span>
                      </div>
                      {showPrompt ? (
                        <p className="mt-1 max-h-24 overflow-y-auto whitespace-pre-wrap break-words rounded bg-slate-900 p-2 text-[11px] leading-snug text-slate-300">
                          {job.prompt}
                        </p>
                      ) : null}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button
                          onClick={() =>
                            setOpenPromptId(
                              openPromptId === job.id ? null : job.id
                            )
                          }
                          className="flex items-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-800"
                        >
                          <Eye size={12} /> {tr('Hiện prompt')}
                        </button>
                        <button
                          onClick={() => void copyText(job.prompt)}
                          className="flex items-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-800"
                        >
                          <Copy size={12} /> Copy
                        </button>
                        <button
                          onClick={() => void regenerate(job)}
                          className="flex items-center gap-1 rounded-md border border-indigo-600 px-2 py-1 text-[11px] text-indigo-300 hover:bg-indigo-600/20"
                        >
                          <RefreshCw size={12} /> {tr('Tạo lại')}
                        </button>
                      </div>
                      <div className="mt-1.5 flex gap-1.5">
                        <button
                          onClick={() => void reveal(file)}
                          title={tr('Mở thư mục chứa ảnh')}
                          className="flex items-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-800"
                        >
                          <FolderOpen size={12} /> {tr('Thư mục')}
                        </button>
                        <button
                          onClick={() => {
                            void window.electronAPI
                              .removeJob(job.id)
                              .then(setAllJobs)
                              .catch(() => undefined)
                          }}
                          title={tr('Xóa task này (chỉ xóa trong app, file gốc vẫn nằm ở thư mục output)')}
                          className="flex items-center gap-1 rounded-md border border-red-900 px-2 py-1 text-[11px] text-red-400 hover:bg-red-950"
                        >
                          <Trash2 size={12} /> {tr('Xóa')}
                        </button>
                      </div>
                    </div>
                  </article>
                  </Fragment>
                )
              })}
              <div className="col-span-full">
                <Pagination page={galleryCurPage} totalItems={visibleJobs.length} onPage={setGalleryPage} />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ===== Popup tạo batch prompt (tính năng 5) ===== */}
      {batchPromptOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-4">
            <h3 className="mb-1 text-base font-semibold">
              {tr('Tạo hàng loạt (Batch)')}
            </h3>
            <p className="mb-2 text-xs leading-relaxed text-slate-400">
              {tr('Đánh số thứ tự 1. 2. 3... trước mỗi prompt khác nhau để phân biệt.')}
            </p>
            <div className="mb-2">
              <label className={labelCls} htmlFor="batchIdea">
                {tr('Ý tưởng (cho AI soạn batch)')}
              </label>
              <input
                id="batchIdea"
                value={batchIdea}
                onChange={(e) => setBatchIdea(e.target.value)}
                placeholder={tr('Nhập ý tưởng — vd: cô gái mặc áo dài trắng (tiếng Việt cũng được)')}
                className={inputCls}
              />
            </div>
            <textarea
              value={batchPromptText}
              onChange={(e) => setBatchPromptText(e.target.value)}
              rows={10}
              placeholder={tr('1. cô gái đi dạo trên phố cổ Hà Nội lúc bình minh, áo dài trắng, nắng sớm xuyên qua tán cây 2. cô gái ngồi ở bến xe bus, trời đang mưa ...')}
              className={`${inputCls} resize-y font-mono`}
            />
            <div className="mt-1 flex items-center justify-between gap-2">
              <p className="text-xs text-slate-400">
                {batchPromptLines.length} prompt sẽ nạp
                {batchPromptLines.length > 0
                  ? tf('• khoảng {0} phút trở lên (mỗi ảnh ~2 phút)', Math.round(batchPromptLines.length * 2))
                  : ''}
              </p>
              <button
                onClick={() => void onBatchStarClick()}
                disabled={agent === 'off' || batchStarLoading}
                title={
                  agent === 'off'
                    ? tr('Chọn agent ở header để bật')
                    : tr('Nhờ agent dịch ý tưởng sang tiếng Anh rồi soạn batch 10 prompt theo Style và Chủ đề')
                }
                className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs text-amber-300 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {batchStarLoading ? tr('Đang soạn…') : tr('Sử dụng AI soạn prompt ✨')}
              </button>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button
                onClick={() => setBatchPromptOpen(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
              >
                {tr('Hủy')}
              </button>
              <button
                onClick={submitBatchPrompts}
                disabled={batchPromptLines.length === 0}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {tr('Nạp prompt')}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ===== Viewer (lightbox) ===== */}
      {viewerJob && viewerFile ? (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4"
          onClick={() => setViewerJobId(null)}
        >
          <div
            className="max-h-full w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-700 bg-slate-950 p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative mx-auto w-fit max-w-full">
              <img
                ref={viewerImgRef}
                src={viewerSrc ?? viewerFile.url}
                alt=""
                onMouseMove={(e) => {
                  if (!lensOn) return
                  const r = e.currentTarget.getBoundingClientRect()
                  setLens({
                    x: e.clientX - r.left,
                    y: e.clientY - r.top,
                    w: r.width,
                  })
                }}
                onMouseLeave={() => setLens(null)}
                onTouchStart={(e) => {
                  if (!lensOn) return
                  if (e.touches.length === 2) {
                    // Chụm 2 ngón cảm ứng: ghi khoảng cách + mức zoom lúc bắt đầu.
                    const [a, b] = [e.touches[0], e.touches[1]]
                    const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
                    pinchRef.current = { startDist: dist, startZoom: zoom }
                  } else if (e.touches.length === 1) {
                    // 1 ngón: di chuyển kính lúp tới điểm chạm.
                    const r = e.currentTarget.getBoundingClientRect()
                    const t = e.touches[0]
                    setLens({
                      x: t.clientX - r.left,
                      y: t.clientY - r.top,
                      w: r.width,
                    })
                  }
                }}
                onTouchMove={(e) => {
                  if (!lensOn) return
                  if (e.touches.length === 2 && pinchRef.current) {
                    // Chụm 2 ngón: zoom theo tỉ lệ khoảng cách, kẹp 1x–5x.
                    const [a, b] = [e.touches[0], e.touches[1]]
                    const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
                    if (dist > 0 && pinchRef.current.startDist > 0) {
                      const ratio = dist / pinchRef.current.startDist
                      setZoom(
                        Math.min(
                          5,
                          Math.max(1, pinchRef.current.startZoom * ratio)
                        )
                      )
                    }
                  } else if (e.touches.length === 1) {
                    const r = e.currentTarget.getBoundingClientRect()
                    const t = e.touches[0]
                    setLens({
                      x: t.clientX - r.left,
                      y: t.clientY - r.top,
                      w: r.width,
                    })
                  }
                }}
                onTouchEnd={() => {
                  pinchRef.current = null
                }}
                className="max-h-[68vh] max-w-full cursor-crosshair rounded-lg"
              />
              {lensOn && lens ? (
                <div
                  className="pointer-events-none absolute rounded-full border-2 border-white/80 shadow-2xl"
                  style={{
                    width: 180,
                    height: 180,
                    left: lens.x - 90,
                    top: lens.y - 90,
                    backgroundImage: `url(${viewerSrc ?? viewerFile.url})`,
                    backgroundRepeat: 'no-repeat',
                    backgroundSize: `${lens.w * zoom}px auto`,
                    backgroundPosition: `-${lens.x * zoom - 90}px -${lens.y * zoom - 90}px`,
                  }}
                />
              ) : null}
            </div>
            <p className="mt-2 text-center text-xs text-slate-400">
              Style: {viewerJob.style || DEFAULT_STYLE} • Chủ đề:{' '}
              {viewerJob.topic || DEFAULT_TOPIC} •{' '}
              {viewerJob.aspect || '—'} • Seed: {viewerJob.seed}
              {viewerJob.realismStrength
                ? ` • Realism ${viewerJob.realismStrength.toFixed(2)}`
                : ''}{' '}
              •{' '}
              {new Date(viewerJob.doneAt ?? viewerJob.createdAt).toLocaleString(
                'vi-VN'
              )}
              {' • '}
              {formatTime(viewerJob.doneAt ?? viewerJob.createdAt)}
            </p>
            {viewerJob.pictures && viewerJob.pictures.length > 0 ? (
              <p className="mt-1 text-center text-xs text-slate-400">
                Ảnh tham chiếu:{' '}
                {viewerJob.pictures
                  .map((p) => `Picture ${p.slot}: ${p.filename}`)
                  .join(' • ')}
              </p>
            ) : null}
            <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
              <button
                onClick={() => setLensOn((v) => !v)}
                className={`rounded-md border px-2.5 py-1.5 text-xs ${
                  lensOn
                    ? 'border-indigo-600 text-indigo-300'
                    : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                Kính lúp {lensOn ? '✓' : ''}
              </button>
              <span
                title={tr('Lăn chuột / chụm 2 ngón để đổi mức phóng đại (1x–5x)')}
                className="rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300"
              >
                {zoom.toFixed(1)}x
              </span>
              <button
                onClick={() => void regenerate(viewerJob)}
                className="rounded-md border border-indigo-600 px-2.5 py-1.5 text-xs text-indigo-300 hover:bg-indigo-600/20"
              >
                {tr('Tạo lại')}
              </button>
              <button
                onClick={() =>
                  showToast(tr('Chuyển ảnh sang video H3 — sắp có'))
                }
                className="rounded-md border border-emerald-700 bg-emerald-900/40 px-2.5 py-1.5 text-xs text-emerald-300 hover:bg-emerald-900/70"
              >
                {tr('Đã gửi H3!')}
              </button>
              <button
                onClick={() => void reveal(viewerFile)}
                className="rounded-md border border-slate-700 px-2.5 py-1.5 text-xs hover:bg-slate-800"
              >
                {tr('Thư mục')}
              </button>
              <button
                onClick={() => {
                  void window.electronAPI
                    .removeJob(viewerJob.id)
                    .then(setAllJobs)
                    .catch(() => undefined)
                  setViewerJobId(null)
                }}
                className="rounded-md border border-red-900 px-2.5 py-1.5 text-xs text-red-400 hover:bg-red-950"
              >
                {tr('Xóa')}
              </button>
              <select
                value={viewerJob.style || DEFAULT_STYLE}
                onChange={(e) => {
                  void window.electronAPI
                    .updateJobStyle({
                      id: viewerJob.id,
                      style: e.target.value,
                    })
                    .then(setAllJobs)
                    .catch(() => undefined)
                }}
                title={tr('Đổi style (tag + preset prompt của ảnh)')}
                className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs"
              >
                {presets.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                onClick={() => setViewerJobId(null)}
                className="rounded-md bg-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-600"
              >
                {tr('Đóng')}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ===== Popup compare (tính năng 2) ===== */}
      {compare && compareBase && compareNew ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-4xl rounded-xl border border-slate-700 bg-slate-900 p-4">
            <h3 className="mb-1 text-base font-semibold">
              {tr('So sánh ảnh tạo lại')}
            </h3>
            <p className="mb-3 text-xs text-slate-400">
              {tr('Ảnh mới chạy với seed khác — chọn 1 trong 3:')}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: tr('Ảnh cũ'), job: compareBase },
                { label: tr('Ảnh mới'), job: compareNew },
              ].map(({ label, job }) => (
                <figure key={label}>
                  <img
                    src={job.outputs[0].url}
                    alt={label}
                    className="aspect-[4/3] w-full rounded-lg object-cover"
                  />
                  <figcaption className="mt-1 text-center text-xs text-slate-400">
                    {label} • Seed {job.seed}
                    {job.doneAt
                      ? ` • ${jobDuration(job)}`
                      : ''}
                  </figcaption>
                </figure>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                onClick={() => void compareKeepNew()}
                disabled={compareBusy}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {tr('Lưu ảnh mới (ghi đè)')}
              </button>
              <button
                onClick={() => void compareDiscard()}
                disabled={compareBusy}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800 disabled:opacity-50"
              >
                {tr('Hủy (giữ ảnh cũ)')}
              </button>
              <button
                onClick={() => void compareAgain()}
                disabled={compareBusy}
                className="rounded-lg border border-indigo-600 px-4 py-2 text-sm font-semibold text-indigo-300 hover:bg-indigo-600/20 disabled:opacity-50"
              >
                {tr('Tạo lại (thay seed)')}
              </button>
            </div>
            <p className="mt-2 text-center text-[11px] text-slate-500">
              {tr('File ảnh bị loại sẽ đưa vào Recycle Bin (cần đặt thư mục output trong Cài đặt).')}
            </p>
          </div>
        </div>
      ) : null}

      {/* ===== Toast ===== */}
      {toast ? (
        <div className="fixed bottom-4 left-1/2 z-[60] -translate-x-1/2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm text-slate-100 shadow-xl">
          {toast}
        </div>
      ) : null}
    </div>
  )
}
