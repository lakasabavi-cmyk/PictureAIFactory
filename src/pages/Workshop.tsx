import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Ban,
  Copy,
  Eye,
  FolderOpen,
  ImagePlus,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import {
  DEFAULT_STYLE,
  STYLE_PRESETS,
  agentStyleBrief,
  applyStyle,
  slugifyFolder,
  styleFolder,
  type StylePreset,
} from '../lib/styles'
import { DEFAULT_TOPIC, TOPICS, type Topic } from '../lib/topics'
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
  '16:9 (Widescreen)',
  '9:16 (Portrait Widescreen)',
  '1:1 (Square)',
  '3:4 (Portrait Standard)',
  '4:3 (Landscape Standard)',
]

// Mẫu cố định ghép ý tưởng khi tick "Nhờ AI viết prompt" (KE-HOACH §0b-9:
// v0.1 chưa gọi AI thật). Khi nào nối Gemini thì thay bằng prompt AI viết.
const IDEA_TEMPLATE_SUFFIX = 'highly detailed, natural lighting, sharp focus'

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

function jobDuration(job: JobRecord): string {
  if (!job.doneAt) return ''
  const s = (job.doneAt - job.createdAt) / 1000
  return `${s.toFixed(1)}s`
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
  const [jobs, setJobs] = useState<JobRecord[]>([])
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
  const [useAI, setUseAI] = useState(false)
  const [idea, setIdea] = useState('')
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

  // --- Batch theo chủ đề ---
  const [batchOpen, setBatchOpen] = useState(true)
  const [batchTheme, setBatchTheme] = useState('')
  const [batchQty, setBatchQty] = useState(1)

  // --- Batch prompt (tính năng 5) ---
  const [batchPromptOpen, setBatchPromptOpen] = useState(false)
  const [batchPromptText, setBatchPromptText] = useState('')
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
  const [zoom, setZoom] = useState<1.5 | 2.5>(1.5)
  const [lens, setLens] = useState<{ x: number; y: number; w: number } | null>(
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
    setJobs(fresh)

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
        setBatchQty(Math.max(1, Math.min(40, s.defaultQuantity || 1)))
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
        setJobs(js)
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

  /** Prompt cuối trước khi gắn style: ô prompt tay ưu tiên, không có thì
   *  dùng ý tưởng (kèm mẫu cố định khi tick AI). */
  const buildBasePrompt = (): string | null => {
    const manual = prompt.trim()
    if (manual) return manual
    const ideaText = idea.trim()
    if (useAI && ideaText) return `${ideaText}, ${IDEA_TEMPLATE_SUFFIX}`
    if (ideaText) return ideaText
    return null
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
      // Ảnh tham chiếu (tính năng 9): ảnh thứ k trong danh sách -> slot
      // Picture k (1..10), lấp đầy từ 1 trở lên, không lỗ trống.
      pictures: refImages.map((img, i) => ({
        slot: i + 1,
        filename: img.filename,
        dataBase64: img.dataBase64,
      })),
      ...(req.regenerateOf ? { regenerateOf: req.regenerateOf } : {}),
    })
    setJobs((prev) => [...res.jobs, ...prev])
    return res.jobs
  }

  const submitSingle = async () => {
    if (!status?.online) {
      showToast('ComfyUI chưa chạy — kiểm tra lại ở Cài đặt')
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
      } finally {
        setSubmitting(false)
      }
      return
    }
    const base = buildBasePrompt()
    if (!base) {
      showToast('Nhập prompt hoặc ý tưởng trước đã')
      return
    }
    setSubmitting(true)
    try {
      await submitRaw({
        prompt: applyStyle(base, style, presets),
        seed: parseSeed(),
        quantity: 1,
      })
      showToast('Đã đưa vào hàng đợi')
      // Seed dùng 1 lần rồi xóa: ô seed giữ số cũ thì lần submit sau
      // gửi lại cùng seed + cùng prompt + cùng tên file → ComfyUI lấy
      // cả graph từ cache, xong trong vài chục ms, không có ảnh mới.
      setSeedText('')
    } catch (e) {
      showToast(`Tạo ảnh thất bại: ${errText(e)}`)
    } finally {
      setSubmitting(false)
    }
  }

  const startBatch = async (prompts: string[], mode: 'theme' | 'lines') => {
    if (!status?.online) {
      showToast('ComfyUI chưa chạy — kiểm tra lại ở Cài đặt')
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
    const ids: string[] = []
    try {
      for (let i = 0; i < prompts.length; i++) {
        const res = await window.electronAPI.submit({
          prompt: applyStyle(prompts[i], style, presets),
          seed: baseSeed == null ? null : baseSeed + i,
          aspect,
          quantity: 1,
          style,
          topic,
          size: sizeMp,
          pictures: refImages.map((img, j) => ({
            slot: j + 1,
            filename: img.filename,
            dataBase64: img.dataBase64,
          })),
        })
        ids.push(...res.jobs.map((j) => j.id))
        setJobs((prev) => [...res.jobs, ...prev])
      }
      setActiveBatch({ ids })
      showToast(
        mode === 'theme'
          ? `Đã đưa batch ${prompts.length} ảnh vào hàng đợi`
          : `Đã đưa ${prompts.length} prompt vào hàng đợi`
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
      showToast(`Batch thất bại: ${errText(e)}`)
    }
  }

  const submitBatchTheme = () => {
    const theme = batchTheme.trim()
    if (!theme) {
      showToast('Nhập chủ đề chung trước đã')
      return
    }
    const qty = Math.max(1, Math.min(40, batchQty || 1))
    void startBatch(Array.from({ length: qty }, () => theme), 'theme')
  }

  const submitBatchPrompts = () => {
    const lines = batchPromptText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
    if (lines.length === 0) {
      showToast('Chưa có dòng prompt nào')
      return
    }
    // Chỉ NẠP prompt vào form, không đưa vào hàng đợi: người dùng quay ra
    // kiểm tra thông số (style/chủ đề/tỉ lệ/kích thước/seed) rồi nhấn Tạo
    // ảnh — submitSingle mới đưa cả batch vào hàng đợi.
    setBatchLines(lines)
    setBatchPromptOpen(false)
    showToast(`Đã nạp ${lines.length} prompt — kiểm tra thông số rồi nhấn Tạo ảnh`)
  }

  const regenerate = async (job: JobRecord) => {
    if (!status?.online) {
      showToast('ComfyUI chưa chạy — kiểm tra lại ở Cài đặt')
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
        pictures: regenPictures,
        regenerateOf: job.id,
      })
      showToast('Đang tạo lại với seed mới…')
    } catch (e) {
      showToast(`Tạo lại thất bại: ${errText(e)}`)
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
      setJobs(after.length >= fresh.length ? after : fresh)
      closeCompare()
      showToast('Đã lưu ảnh mới (ghi đè)')
      if (oldFile) void trashOutputFile(oldFile)
    } catch (e) {
      showToast(`Lưu thất bại: ${errText(e)}`)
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
      setJobs(after)
      closeCompare()
      showToast('Đã giữ ảnh cũ')
      if (newFile) void trashOutputFile(newFile)
    } catch (e) {
      showToast(`Hủy thất bại: ${errText(e)}`)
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
      showToast(`Tạo lại thất bại: ${errText(e)}`)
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
    'Tất cả',
    ...presets.map((p) => p.name),
    ...stylesInJobs.filter((s) => !presets.some((p) => p.name === s)),
  ]
  const visibleJobs = doneJobs.filter(
    (j) =>
      (filterStyle === 'Tất cả' ||
        (j.style || DEFAULT_STYLE) === filterStyle) &&
      (!selectedJobId || j.id === selectedJobId)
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

  const reveal = async (f: OutputFileInfo) => {
    try {
      const r = await window.electronAPI.revealOutput({
        filename: f.filename,
        subfolder: f.subfolder,
      })
      if (!r.ok) showToast(r.error ?? 'Không mở được thư mục')
    } catch (e) {
      showToast(`Không mở được thư mục: ${errText(e)}`)
    }
  }

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      showToast('Đã copy prompt')
    } catch {
      showToast('Copy thất bại')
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
      showToast(`Chọn ảnh thất bại: ${errText(e)}`)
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

  const onStarClick = () => {
    if (!idea.trim()) {
      showToast('Nhập ý tưởng trước đã')
      return
    }
    // Hướng dẫn gửi cho agent là agentStyleBrief(style, idea, presets,
    // topic, topics) — tên style + mô tả style + hậu tố prompt + tên/mô tả
    // chủ đề (xem khung preview dưới ô ý tưởng). v0.1 chưa có API key nên
    // chưa gọi AI thật — báo rõ, không bịa prompt.
    showToast('Chưa nhập API key — vào Cài đặt để nhập (v0.1 chưa gọi AI thật)')
  }

  const batchPromptLines = batchPromptText
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)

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
          <h2 className="text-sm font-semibold">Danh sách Task</h2>
          <button
            onClick={() => {
              void window.electronAPI
                .clearFinishedJobs()
                .then(setJobs)
                .catch(() => undefined)
            }}
            title="Xóa các task đã xong/lỗi/hủy"
            className="rounded px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            Dọn xong
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {jobs.length === 0 ? (
            <p className="px-3 py-4 text-xs leading-relaxed text-slate-500">
              Chưa có task nào. Nhập prompt rồi bấm Tạo ảnh.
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
                  title="Bấm để lọc gallery theo task này"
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
                      {meta.label}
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
                            .then(setJobs)
                            .catch(() => undefined)
                        }}
                        title="Hủy task đang chạy"
                        className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-red-400 hover:bg-slate-800"
                      >
                        <Ban size={12} /> Hủy
                      </button>
                    ) : (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          void window.electronAPI
                            .removeJob(job.id)
                            .then(setJobs)
                            .catch(() => undefined)
                        }}
                        title="Xóa task"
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
            Batch đang chạy — máy sẽ không ngủ tới khi xong.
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
          <p className="mt-1 text-[11px] text-slate-500">
            Style là preset prompt gắn vào cuối prompt + tag lọc gallery. Ảnh
            sẽ lưu vào thư mục h3_image/{styleFolder(style, presets)}/
            (tên file {styleFolder(style, presets)}_
            {slugifyFolder(topic || DEFAULT_TOPIC) || 'chan-dung'}_00001_.png…).
          </p>
        </div>

        <div className="mb-3">
          <label className={labelCls} htmlFor="topic">
            Chủ đề ảnh
          </label>
          <select
            id="topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className={inputCls}
          >
            {topics.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-slate-500">
            Thể loại của bức ảnh — agent đọc mô tả chủ đề để viết prompt đúng
            loại. Khác với &ldquo;Chủ đề chung&rdquo; của batch bên dưới (text
            tự do). Chủ đề không đổi thư mục lưu hay hậu tố prompt.
          </p>
        </div>

        <div className="mb-3">
          <label className={labelCls} htmlFor="aspect">
            Tỉ lệ ảnh
          </label>
          <select
            id="aspect"
            value={aspect}
            onChange={(e) => setAspect(e.target.value)}
            className={inputCls}
          >
            <option value="">(Theo workflow)</option>
            {aspectOptions.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </div>

        <div className="mb-3">
          <label className={labelCls} htmlFor="sizeChoice">
            Kích thước ảnh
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
              aspect
            )}
            {detected?.sizeFullMp != null &&
            detected?.sizeDraftMp != null &&
            detected.sizeFullMp < detected.sizeDraftMp
              ? ' Lưu ý: với workflow này Full nhỏ hơn Draft.'
              : ''}
          </p>
        </div>

        <div className="mb-1 flex items-center gap-2">
          <input
            id="useAI"
            type="checkbox"
            checked={useAI}
            disabled={agent === 'off'}
            onChange={(e) => setUseAI(e.target.checked)}
            className="h-4 w-4 accent-indigo-600 disabled:opacity-40"
          />
          <label
            htmlFor="useAI"
            className={`text-sm ${agent === 'off' ? 'text-slate-600' : ''}`}
            title={
              agent === 'off'
                ? 'Chọn agent Gemini ở header để bật'
                : undefined
            }
          >
            Nhờ AI viết prompt từ ý tưởng
          </label>
        </div>
        {agent === 'gemini' ? (
          <p className="mb-2 text-[11px] text-amber-400/90">
            v0.1 chưa có API key — tạm ghép ý tưởng theo mẫu cố định.
          </p>
        ) : null}

        <div className="mb-1">
          <label className={labelCls} htmlFor="idea">
            Ý tưởng cho AI (dùng khi bật công tắc trên)
          </label>
          <textarea
            id="idea"
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            rows={3}
            placeholder="cô gái ngồi ở bến xe bus, một con bướm đang đậu trên tay, trời đang mưa."
            className={`${inputCls} resize-y`}
          />
        </div>
        {agent !== 'off' ? (
          <button
            onClick={onStarClick}
            title="sử dụng AI"
            className="mb-2 flex w-fit items-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-xs text-amber-300 hover:bg-slate-800"
          >
            <Sparkles size={13} /> Gợi ý prompt bằng AI
          </button>
        ) : null}
        {agent !== 'off' && idea.trim() ? (
          <div className="mb-2 rounded-lg border border-slate-800 bg-slate-900/60 p-2">
            <p className="mb-1 text-[11px] font-medium text-slate-400">
              Hướng dẫn sẽ gửi cho agent:
            </p>
            <pre className="whitespace-pre-wrap text-[11px] leading-relaxed text-slate-300">
              {agentStyleBrief(style, idea, presets, topic, topics)}
            </pre>
          </div>
        ) : null}

        <div className="mb-3">
          <label className={labelCls} htmlFor="prompt">
            Prompt tự viết / Prompt bổ sung (tiếng Anh, dùng khi tắt AI)
          </label>
          <textarea
            id="prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            placeholder="Nhập prompt đầy đủ (hoặc dán prompt từ ảnh đã tạo)..."
            className={`${inputCls} resize-y`}
          />
        </div>

        <button
          onClick={() => setBatchPromptOpen(true)}
          className="mb-3 w-full rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800"
        >
          + Tạo batch prompt (chạy nhiều prompt)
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
              <ImagePlus size={15} /> Ảnh tham chiếu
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
                Đã chọn {refImages.length}/10 — đã có ít nhất 1 ảnh thì
                bấm + để thêm ảnh tham chiếu khác (tối đa 10). Ảnh xếp vào
                slot theo thứ tự từ Picture 1 trở lên, xóa ảnh thì các ảnh
                sau dồn lên. Upload N ảnh thì N slot chạy, 10−N slot còn
                lại bypass.
              </p>
              {refImages.length > 0 ? (
                <button
                  onClick={clearAllReferences}
                  className="shrink-0 text-[11px] text-red-400 hover:text-red-300"
                >
                  Xóa tất cả
                </button>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {refImages.map((img, i) => {
                const slot = i + 1
                const label =
                  slot === 1
                    ? 'Picture 1 — ảnh để edit (nhận diện)'
                    : `Picture ${slot} — ảnh tham chiếu thêm`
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
                        title="Bấm để thay ảnh khác"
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
                        title="Xóa ảnh khỏi slot (các ảnh sau dồn lên)"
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
                    title="Picture 1 — ảnh để edit (nhận diện)"
                  >
                    Picture 1 — ảnh để edit (nhận diện)
                  </p>
                  <button
                    id="ref-slot-1"
                    onClick={() => void pickReference(1)}
                    title="Bấm để thêm ảnh vào slot này"
                    className="flex h-20 w-full flex-col items-center justify-center gap-1 rounded-md border border-dashed border-slate-600 text-xs text-slate-300 hover:bg-slate-800"
                  >
                    <Plus size={14} />
                    Thêm ảnh
                  </button>
                </div>
              ) : refImages.length < 10 ? (
                <button
                  id="ref-add-more"
                  onClick={() => void pickReference(refImages.length + 1)}
                  title="Thêm ảnh tham chiếu khác"
                  className="flex min-h-[104px] w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-600 text-xs text-slate-300 hover:bg-slate-800"
                >
                  <Plus size={16} />
                  Thêm ảnh tham chiếu
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
        <p className="mb-3 text-[11px] leading-snug text-slate-500">
          Chỉ dùng ảnh của đúng nhân vật làm Picture 1.
        </p>

        <button
          disabled
          title="Sắp có (v0.2) — phác thảo bố cục rồi đưa vào ControlNet"
          className="mb-3 w-full cursor-not-allowed rounded-lg border border-slate-800 px-3 py-2 text-sm text-slate-600"
        >
          ✎ Vẽ phác thảo bố cục (sắp có)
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
              placeholder="Trống = ngẫu nhiên"
              inputMode="numeric"
              className={inputCls}
            />
            <button
              onClick={() =>
                setSeedText(String(Math.floor(Math.random() * 2 ** 48)))
              }
              className="shrink-0 rounded-lg border border-slate-700 px-3 text-sm hover:bg-slate-800"
            >
              Ngẫu nhiên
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
              Hủy
            </button>
          </div>
        ) : null}

        <button
          onClick={() => void submitSingle()}
          disabled={submitting}
          className={btnPrimary}
        >
          {submitting
            ? 'Đang đưa vào hàng đợi…'
            : batchLines.length > 0
              ? `Tạo ${batchLines.length} ảnh (batch)`
              : 'Tạo ảnh'}
        </button>

        {/* Batch theo chủ đề */}
        <div className="mt-4 border-t border-slate-800 pt-3">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">⚡ Tạo hàng loạt (Batch)</h3>
            <button
              onClick={() => setBatchOpen((o) => !o)}
              className="rounded px-2 py-1 text-xs text-slate-400 hover:bg-slate-800"
            >
              {batchOpen ? 'Rút gọn' : 'Mở rộng'}
            </button>
          </div>
          {batchOpen ? (
            <>
              <div className="mb-2">
                <label className={labelCls} htmlFor="batchMode">
                  Chế độ
                </label>
                <select id="batchMode" disabled className={`${inputCls} opacity-60`}>
                  <option>Theo chủ đề</option>
                </select>
              </div>
              <div className="mb-2">
                <label className={labelCls} htmlFor="batchTheme">
                  Chủ đề chung — text tự do cho cả batch (khác dropdown
                  &ldquo;Chủ đề ảnh&rdquo; ở trên)
                </label>
                <input
                  id="batchTheme"
                  value={batchTheme}
                  onChange={(e) => setBatchTheme(e.target.value)}
                  placeholder="Nhập chủ đề chung..."
                  className={inputCls}
                />
              </div>
              <div className="mb-2">
                <label className={labelCls} htmlFor="batchQty">
                  Số lượng (1–40)
                </label>
                <input
                  id="batchQty"
                  type="number"
                  min={1}
                  max={40}
                  value={batchQty}
                  onChange={(e) =>
                    setBatchQty(
                      Math.max(1, Math.min(40, Number(e.target.value) || 1))
                    )
                  }
                  className={inputCls}
                />
              </div>
              <button
                onClick={submitBatchTheme}
                disabled={submitting}
                className="w-full rounded-lg border border-indigo-600 px-4 py-2.5 text-sm font-semibold text-indigo-300 hover:bg-indigo-600/20 disabled:opacity-50"
              >
                Tạo hàng loạt
              </button>
              <p className="mt-2 text-[11px] leading-snug text-slate-500">
                Batch chạy tuần tự qua đêm; app tự giải phóng VRAM trước và
                sau batch, máy không ngủ trong lúc chạy.
              </p>
            </>
          ) : null}
        </div>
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
              {c}
            </button>
          ))}
          <button
            onClick={() => setShowAllPrompts((v) => !v)}
            className="ml-auto rounded-lg border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
          >
            {showAllPrompts ? 'Ẩn tất cả prompt' : 'Hiện tất cả prompt'}
          </button>
          {selectedJobId ? (
            <button
              onClick={() => setSelectedJobId(null)}
              className="rounded-lg border border-slate-700 px-2 py-1 text-xs text-amber-300 hover:bg-slate-800"
            >
              Bỏ lọc theo task ✕
            </button>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {visibleJobs.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              {doneJobs.length === 0
                ? 'Chưa có ảnh nào. Tạo ảnh xong sẽ hiện ở đây.'
                : 'Không có ảnh nào khớp bộ lọc.'}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
              {visibleJobs.map((job) => {
                const file = job.outputs[0]
                const showPrompt =
                  showAllPrompts || openPromptId === job.id
                return (
                  <article
                    key={job.id}
                    className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950"
                  >
                    <div className="relative">
                      {brokenImageJobIds.has(job.id) ? (
                        <div
                          className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 bg-red-950/60 p-3 text-center"
                          title={file.url}
                        >
                          <span className="text-xs font-semibold text-red-300">
                            Không tải được ảnh
                          </span>
                          <span className="break-all text-[11px] text-red-200/80">
                            {file.subfolder ? `${file.subfolder}/` : ''}
                            {file.filename}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            Kiểm tra file có trong thư mục output không, rồi
                            xem log (Cài đặt → Nhật ký) dòng "Job xong".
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
                            Thử tải lại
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
                          <Eye size={12} /> Hiện prompt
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
                          <RefreshCw size={12} /> Tạo lại
                        </button>
                      </div>
                      <div className="mt-1.5 flex gap-1.5">
                        <button
                          onClick={() => void reveal(file)}
                          title="Mở thư mục chứa ảnh"
                          className="flex items-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-800"
                        >
                          <FolderOpen size={12} /> Thư mục
                        </button>
                        <button
                          onClick={() => {
                            void window.electronAPI
                              .removeJob(job.id)
                              .then(setJobs)
                              .catch(() => undefined)
                          }}
                          title="Xóa task này (chỉ xóa trong app, file gốc vẫn nằm ở thư mục output)"
                          className="flex items-center gap-1 rounded-md border border-red-900 px-2 py-1 text-[11px] text-red-400 hover:bg-red-950"
                        >
                          <Trash2 size={12} /> Xóa
                        </button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </section>

      {/* ===== Popup tạo batch prompt (tính năng 5) ===== */}
      {batchPromptOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-4">
            <h3 className="mb-1 text-base font-semibold">
              Tạo batch prompt
            </h3>
            <p className="mb-2 text-xs leading-relaxed text-slate-400">
              Mỗi dòng là 1 prompt riêng, mỗi dòng chạy thành 1 tác vụ riêng
              trong hàng đợi. Dòng trống sẽ được bỏ qua. Nút Nạp prompt chỉ
              điền prompt vào form — quay ra kiểm tra thông số rồi nhấn Tạo
              ảnh mới đưa batch vào hàng đợi.
            </p>
            <textarea
              value={batchPromptText}
              onChange={(e) => setBatchPromptText(e.target.value)}
              rows={10}
              placeholder={'cô gái đi dạo trên phố cổ Hà Nội lúc bình minh\ncô gái ngồi ở bến xe bus, trời đang mưa\n...'}
              className={`${inputCls} resize-y font-mono`}
            />
            <p className="mt-1 text-xs text-slate-400">
              {batchPromptLines.length} prompt sẽ nạp
              {batchPromptLines.length > 0
                ? ` • khoảng ${Math.round(batchPromptLines.length * 2)} phút trở lên (mỗi ảnh ~2 phút)`
                : ''}
            </p>
            <div className="mt-3 flex justify-end gap-2">
              <button
                onClick={() => setBatchPromptOpen(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
              >
                Hủy
              </button>
              <button
                onClick={submitBatchPrompts}
                disabled={batchPromptLines.length === 0}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                Nạp prompt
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
              {viewerJob.aspect || '—'} • Seed: {viewerJob.seed} •{' '}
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
                Soi ảnh {lensOn ? '✓' : ''}
              </button>
              <button
                onClick={() => setZoom((z) => (z === 1.5 ? 2.5 : 1.5))}
                title="Đổi mức phóng đại kính lúp"
                className="rounded-md border border-slate-700 px-2.5 py-1.5 text-xs hover:bg-slate-800"
              >
                {zoom}x
              </button>
              <button
                onClick={() => void regenerate(viewerJob)}
                className="rounded-md border border-indigo-600 px-2.5 py-1.5 text-xs text-indigo-300 hover:bg-indigo-600/20"
              >
                Tạo lại
              </button>
              <button
                onClick={() =>
                  showToast('Chuyển ảnh sang video H3 — sang v0.2')
                }
                className="rounded-md border border-emerald-700 bg-emerald-900/40 px-2.5 py-1.5 text-xs text-emerald-300 hover:bg-emerald-900/70"
              >
                Đã gửi H3!
              </button>
              <button
                onClick={() => void reveal(viewerFile)}
                className="rounded-md border border-slate-700 px-2.5 py-1.5 text-xs hover:bg-slate-800"
              >
                Thư mục
              </button>
              <button
                onClick={() => {
                  void window.electronAPI
                    .removeJob(viewerJob.id)
                    .then(setJobs)
                    .catch(() => undefined)
                  setViewerJobId(null)
                }}
                className="rounded-md border border-red-900 px-2.5 py-1.5 text-xs text-red-400 hover:bg-red-950"
              >
                Xóa
              </button>
              <select
                value={viewerJob.style || DEFAULT_STYLE}
                onChange={(e) => {
                  void window.electronAPI
                    .updateJobStyle({
                      id: viewerJob.id,
                      style: e.target.value,
                    })
                    .then(setJobs)
                    .catch(() => undefined)
                }}
                title="Đổi style (tag + preset prompt của ảnh)"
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
                Đóng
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
              So sánh ảnh tạo lại
            </h3>
            <p className="mb-3 text-xs text-slate-400">
              Ảnh mới chạy với seed khác — chọn 1 trong 3:
            </p>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Ảnh cũ', job: compareBase },
                { label: 'Ảnh mới', job: compareNew },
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
                Lưu ảnh mới (ghi đè)
              </button>
              <button
                onClick={() => void compareDiscard()}
                disabled={compareBusy}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800 disabled:opacity-50"
              >
                Hủy (giữ ảnh cũ)
              </button>
              <button
                onClick={() => void compareAgain()}
                disabled={compareBusy}
                className="rounded-lg border border-indigo-600 px-4 py-2 text-sm font-semibold text-indigo-300 hover:bg-indigo-600/20 disabled:opacity-50"
              >
                Tạo lại (thay seed)
              </button>
            </div>
            <p className="mt-2 text-center text-[11px] text-slate-500">
              File ảnh bị loại sẽ đưa vào Recycle Bin (cần đặt thư mục output
              trong Cài đặt).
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
