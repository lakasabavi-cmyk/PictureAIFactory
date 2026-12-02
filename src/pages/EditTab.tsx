import { tf, tr } from '../lib/i18n'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Ban,
  Brush,
  Check,
  Eraser,
  FolderOpen,
  ImagePlus,
  Loader2,
  Play,
  Square,
  Trash2,
  X,
  Zap,
} from 'lucide-react'
import type {
  AgentId,
  AppSettings,
  ComfyStatusInfo,
  EditImageInfo,
  EditOutputOptions,
  EditProgressEvent,
  EditResultRecord,
  EditRunRequest,
  EditTokenEstimate,
  EditToolId,
  JobRecord,
  JobStatus,
} from '../types/ipc'
import {
  EDIT_TOOLS,
  defaultEditParams,
  editToolName,
  engineOf,
  h3TemplateFor,
  isApiTool,
  runUsesApi,
} from '../lib/editTools'
import {
  baseName,
  dirName,
  editApi,
  editDataUrl,
  errText,
  fmtTokens,
} from '../components/edit/api'
import CompareSlider from '../components/edit/CompareSlider'
import MaskCanvas, {
  type MaskTool,
  type NormBox,
} from '../components/edit/MaskCanvas'
import ResultCard from '../components/edit/ResultCard'
import Pagination, { PAGE_SIZE } from '../components/Pagination'
import ToolParams from '../components/edit/ToolParams'
import {
  Field,
  Slider,
  Toggle,
  inputCls,
  labelCls,
  smallBtnCls,
} from '../components/edit/ui'

const JOB_STATUS_META: Record<JobStatus, { label: string; cls: string }> = {
  queued: { label: 'Chờ', cls: 'text-amber-400' },
  running: { label: 'Đang sửa', cls: 'text-sky-400' },
  done: { label: 'Xong', cls: 'text-emerald-400' },
  failed: { label: 'Lỗi', cls: 'text-red-400' },
  cancelled: { label: 'Đã hủy', cls: 'text-slate-500' },
}

type Props = {
  agent: AgentId
  status: ComfyStatusInfo | null
  onRefreshStatus: () => void
}

type BatchLock = {
  toolId: EditToolId
  runId?: string
  jobIds?: string[]
  startedAt: number
}

export default function EditTab({ agent, status }: Props) {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [jobs, setJobs] = useState<JobRecord[]>([])
  const [results, setResults] = useState<EditResultRecord[]>([])
  const [localResults, setLocalResults] = useState<EditResultRecord[]>([])
  const [mode, setMode] = useState<'single' | 'batch'>('single')
  const [singleToolId, setSingleToolId] = useState<EditToolId>('prompt-edit')
  const [batchToolId, setBatchToolId] = useState<EditToolId>('remove-watermark')
  const [paramsByTool, setParamsByTool] = useState<
    Record<EditToolId, Record<string, unknown>>
  >(() => {
    const init = {} as Record<EditToolId, Record<string, unknown>>
    for (const t of EDIT_TOOLS) init[t.id] = defaultEditParams(t.id)
    return init
  })

  // --- Ảnh đơn ---
  const [sourcePath, setSourcePath] = useState<string>('')
  const [sourceInfo, setSourceInfo] = useState<EditImageInfo | null>(null)
  const [sourceDataUrl, setSourceDataUrl] = useState<string | null>(null)
  const [maskTool, setMaskTool] = useState<MaskTool>('brush')
  const [brushSize, setBrushSize] = useState(48)
  const [maskBase64, setMaskBase64] = useState<string | null>(null)
  const [maskResetKey, setMaskResetKey] = useState(0)
  const [wmBox, setWmBox] = useState<NormBox | null>(null)
  const [faceBoxes, setFaceBoxes] = useState<
    { x: number; y: number; w: number; h: number }[] | null
  >(null)
  const [detectFacesBusy, setDetectFacesBusy] = useState(false)
  const [autoDetectBusy, setAutoDetectBusy] = useState(false)
  const [requestText, setRequestText] = useState('')
  const [h3Prompt, setH3Prompt] = useState('')
  // Người dùng đã sửa tay hộp prompt H3 (tắt tự điền mẫu cho tới khi
  // bấm "Điền lại mẫu" hoặc đổi công cụ).
  const [h3Edited, setH3Edited] = useState(false)
  const [collageSources, setCollageSources] = useState<string[]>([])

  // --- Hàng loạt ---
  const [batchDir, setBatchDir] = useState<string>('')
  const [batchImages, setBatchImages] = useState<EditImageInfo[]>([])
  const [selected, setSelected] = useState<Record<string, boolean>>({})
  const [batchMaskBase64, setBatchMaskBase64] = useState<string | null>(null)
  const [batchBox, setBatchBox] = useState<NormBox | null>(null)
  const [batchMaskResetKey, setBatchMaskResetKey] = useState(0)
  const [batchFirstDataUrl, setBatchFirstDataUrl] = useState<string | null>(
    null
  )

  // --- Đầu ra + chạy ---
  const [output, setOutput] = useState<EditOutputOptions>({
    dir: '',
    prefix: 'edit_',
    format: 'png',
    skipExisting: true,
    keepSubfolders: false,
  })
  const [presetName, setPresetName] = useState('')
  const [immediateRuns, setImmediateRuns] = useState<
    Record<string, EditProgressEvent>
  >({})
  const [batchLock, setBatchLock] = useState<BatchLock | null>(null)
  const [lastBatchSources, setLastBatchSources] = useState<string[]>([])
  const [tokenEstimate, setTokenEstimate] =
    useState<EditTokenEstimate | null>(null)
  const [filter, setFilter] = useState<'all' | 'done' | 'failed' | 'skipped'>(
    'all'
  )
  const [compareResult, setCompareResult] =
    useState<EditResultRecord | null>(null)
  const [compareSrcs, setCompareSrcs] = useState<{
    before: string
    after: string
  } | null>(null)
  // Esc đóng popup so sánh.
  useEffect(() => {
    if (!compareResult) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCompareResult(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [compareResult])
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({})
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number | null>(null)

  const runReqByRunIdRef = useRef(new Map<string, EditRunRequest>())
  const runReqByJobIdRef = useRef(new Map<string, EditRunRequest>())
  const runInfoByResultRef = useRef(new Map<string, EditRunRequest>())
  const lastReqByToolSourceRef = useRef(new Map<string, EditRunRequest>())
  const batchResultIdsRef = useRef(new Set<string>())
  const prevJobStatusRef = useRef(new Map<string, JobStatus>())

  const toolId = mode === 'single' ? singleToolId : batchToolId
  const params = paramsByTool[toolId]
  const engine = engineOf(toolId, params)
  const lightModel = settings?.lightModel !== false
  const agentOn = agent !== 'off'

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 4500)
  }, [])

  const setParam = useCallback(
    (key: string, value: unknown) => {
      setParamsByTool((prev) => ({
        ...prev,
        [toolId]: { ...prev[toolId], [key]: value },
      }))
    },
    [toolId]
  )

  const selectedPaths = useMemo(
    () => batchImages.filter((i) => selected[i.path]).map((i) => i.path),
    [batchImages, selected]
  )
  const batchFirstInfo = useMemo(
    () => batchImages.find((i) => selected[i.path]) ?? null,
    [batchImages, selected]
  )

  const runSources = useMemo<string[]>(() => {
    if (mode === 'batch') return selectedPaths
    if (toolId === 'collage') return collageSources
    return sourcePath ? [sourcePath] : []
  }, [mode, toolId, selectedPaths, collageSources, sourcePath])

  const allResults = useMemo(() => {
    const seen = new Set<string>()
    const merged: EditResultRecord[] = []
    for (const r of [...localResults, ...results]) {
      if (seen.has(r.id)) continue
      seen.add(r.id)
      merged.push(r)
    }
    return merged.sort((a, b) => b.createdAt - a.createdAt)
  }, [localResults, results])

  const filteredResults = useMemo(
    () =>
      filter === 'all'
        ? allResults
        : allResults.filter((r) => r.status === filter),
    [allResults, filter]
  )

  // Phân trang 30 ảnh/trang để nhẹ RAM (chỉ render trang hiện tại).
  const [resultsPage, setResultsPage] = useState(1)
  useEffect(() => {
    setResultsPage(1)
  }, [filter])
  const resultsTotalPages = Math.max(
    1,
    Math.ceil(filteredResults.length / PAGE_SIZE)
  )
  const resultsCurPage = Math.min(resultsPage, resultsTotalPages)
  const pagedResults = filteredResults.slice(
    (resultsCurPage - 1) * PAGE_SIZE,
    resultsCurPage * PAGE_SIZE
  )

  const editJobs = useMemo(
    () => jobs.filter((j) => j.kind === 'edit'),
    [jobs]
  )

  const batchProgress = useMemo(() => {
    if (!batchLock) return null
    if (batchLock.runId) {
      const run = immediateRuns[batchLock.runId]
      return run
        ? { done: run.done, total: run.total, current: run.current ?? '' }
        : { done: 0, total: selectedPaths.length, current: '' }
    }
    const ids = batchLock.jobIds ?? []
    const batchJobs = jobs.filter((j) => ids.includes(j.id))
    const done = batchJobs.filter(
      (j) =>
        j.status === 'done' ||
        j.status === 'failed' ||
        j.status === 'cancelled'
    ).length
    const running = batchJobs.find((j) => j.status === 'running')
    return {
      done,
      total: ids.length,
      current: running?.editSourcePath
        ? baseName(running.editSourcePath)
        : '',
    }
  }, [batchLock, immediateRuns, jobs, selectedPaths.length])

  const batchRunning = batchLock !== null

  // --- Nạp dữ liệu ---
  const refreshResults = useCallback(async () => {
    try {
      setResults(await editApi().results())
    } catch {
      // main chưa sẵn sàng — giữ danh sách cũ
    }
  }, [])

  const refreshJobs = useCallback(async () => {
    try {
      const fresh = await window.electronAPI.refreshJobs()
      setJobs(fresh)
      // Job edit vừa xong → nạp lại kết quả + ghi thông tin chạy cho Tạo lại.
      let needResults = false
      for (const j of fresh) {
        if (j.kind !== 'edit') continue
        const prev = prevJobStatusRef.current.get(j.id)
        if (
          prev !== j.status &&
          (j.status === 'done' || j.status === 'failed')
        ) {
          needResults = true
          const req = runReqByJobIdRef.current.get(j.id)
          if (req && j.editResultId) {
            runInfoByResultRef.current.set(j.editResultId, req)
            batchResultIdsRef.current.add(j.editResultId)
          }
        }
        prevJobStatusRef.current.set(j.id, j.status)
      }
      if (needResults) void refreshResults()
    } catch {
      // ComfyUI offline — giữ trạng thái cũ
    }
  }, [refreshResults])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const s = await window.electronAPI.getSettings()
        if (cancelled) return
        setSettings(s)
        setParamsByTool((prev) => {
          const next = { ...prev }
          for (const t of EDIT_TOOLS) {
            next[t.id] = {
              ...defaultEditParams(t.id),
              ...(s.editLastParams?.[t.id] ?? {}),
            }
          }
          return next
        })
      } catch {
        // dùng mặc định
      }
      try {
        const js = await window.electronAPI.getJobs()
        if (!cancelled) {
          setJobs(js)
          prevJobStatusRef.current = new Map(js.map((j) => [j.id, j.status]))
        }
      } catch {
        // ignore
      }
      void refreshResults()
    })()
    const t = window.setInterval(() => void refreshJobs(), 2000)
    return () => {
      cancelled = true
      window.clearInterval(t)
    }
  }, [refreshJobs, refreshResults])

  // Kết thúc batch (immediate xong hoặc mọi job của batch đã kết thúc).
  const finishBatch = useCallback(
    (lock: BatchLock) => {
      setBatchLock(null)
      void refreshResults().then(() => {
        const ids = batchResultIdsRef.current
        setResults((cur) => {
          const paths = cur
            .filter((r) => ids.has(r.id) && r.status === 'done' && r.resultPath)
            .map((r) => r.resultPath)
          if (paths.length > 0) setLastBatchSources(paths)
          return cur
        })
      })
      showToast(tr('Batch xong — chọn công cụ tiếp theo hoặc dùng kết quả làm nguồn'))
      void lock
    },
    [refreshResults, showToast]
  )

  // Event tiến trình từ main.
  useEffect(() => {
    let offProgress: unknown
    let offChanged: unknown
    try {
      const api = editApi()
      offProgress = api.onEditProgress((e) => {
        setImmediateRuns((prev) => ({ ...prev, [e.runId]: e }))
        const req = runReqByRunIdRef.current.get(e.runId)
        if (e.result) {
          const result = e.result
          if (req) {
            runInfoByResultRef.current.set(result.id, req)
            lastReqByToolSourceRef.current.set(
              `${req.toolId}|${result.sourcePath}`,
              req
            )
          }
          batchResultIdsRef.current.add(result.id)
          setResults((prev) => {
            const rest = prev.filter((r) => r.id !== result.id)
            return [result, ...rest]
          })
        }
        if (e.error) showToast(tf('Sửa ảnh lỗi: {0}', e.error))
        if (e.finished) {
          setBatchLock((lock) => {
            if (lock && lock.runId === e.runId) {
              window.setTimeout(() => finishBatch(lock), 0)
              return lock
            }
            return lock
          })
          if (e.toolId) {
            showToast(
              tf('Xong {0}: {1}/{2} ảnh', editToolName(e.toolId), e.done, e.total)
            )
          }
        }
      })
      offChanged = api.onEditResultsChanged(() => void refreshResults())
    } catch {
      // main chưa đăng ký kênh edit — bỏ qua, poll jobs vẫn chạy
    }
    return () => {
      if (typeof offProgress === 'function') {
        ;(offProgress as () => void)()
      }
      if (typeof offChanged === 'function') {
        ;(offChanged as () => void)()
      }
    }
  }, [finishBatch, refreshResults, showToast])

  // Batch qua hàng đợi: mọi job kết thúc → mở khóa.
  useEffect(() => {
    if (!batchLock || !batchLock.jobIds || batchLock.jobIds.length === 0) {
      return
    }
    const batchJobs = jobs.filter((j) => batchLock.jobIds?.includes(j.id))
    if (
      batchJobs.length === batchLock.jobIds.length &&
      batchJobs.every(
        (j) =>
          j.status === 'done' ||
          j.status === 'failed' ||
          j.status === 'cancelled'
      )
    ) {
      finishBatch(batchLock)
    }
  }, [batchLock, jobs, finishBatch])

  // Ước tính token cho lượt chạy hiện tại.
  const buildRequestPreview = useCallback((): EditRunRequest | null => {
    if (runSources.length === 0) return null
    return {
      toolId,
      mode,
      sources: runSources,
      params: { ...params },
      requestText: requestText || undefined,
      h3Prompt: h3Prompt.trim() ? h3Prompt : undefined,
      output,
    }
  }, [runSources, toolId, mode, params, requestText, h3Prompt, output])

  useEffect(() => {
    const needs = runUsesApi(toolId, params)
    if (!needs || runSources.length === 0) {
      setTokenEstimate(null)
      return
    }
    const req = buildRequestPreview()
    if (!req) return
    const t = window.setTimeout(() => {
      editApi()
        .estimateTokens(req)
        .then(setTokenEstimate)
        .catch(() => setTokenEstimate(null))
    }, 350)
    return () => window.clearTimeout(t)
  }, [
    toolId,
    params,
    h3Prompt,
    agentOn,
    runSources,
    buildRequestPreview,
  ])

  // Hộp prompt H3 tự điền từ mẫu cứng theo công cụ + yêu cầu người
  // dùng gõ (hợp đồng 4b). Sửa tay trong hộp thì tắt tự điền; đổi
  // công cụ thì điền lại mẫu của công cụ mới.
  const h3Template =
    mode === 'single' ? h3TemplateFor(toolId, params, requestText) : null
  useEffect(() => {
    if (!h3Edited) setH3Prompt(h3Template ?? '')
  }, [h3Template, h3Edited])
  useEffect(() => {
    setH3Edited(false)
  }, [toolId])

  // Ảnh xem trước cho mask batch (ảnh đầu danh sách).
  useEffect(() => {
    let cancelled = false
    if (!batchFirstInfo) {
      setBatchFirstDataUrl(null)
      return
    }
    editDataUrl(batchFirstInfo.path, 1200)
      .then((u) => {
        if (!cancelled) setBatchFirstDataUrl(u)
      })
      .catch(() => {
        if (!cancelled) setBatchFirstDataUrl(null)
      })
    return () => {
      cancelled = true
    }
  }, [batchFirstInfo])

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    }
  }, [])

  // --- Ảnh nguồn (đơn) ---
  const setSource = useCallback(
    async (path: string) => {
      try {
        const [info, url] = await Promise.all([
          editApi().imageInfo(path),
          editDataUrl(path, 1400),
        ])
        setSourcePath(path)
        setSourceInfo(info)
        setSourceDataUrl(url)
        setMaskBase64(null)
        setMaskResetKey((k) => k + 1)
        setWmBox(null)
        setFaceBoxes(null)
      } catch (e) {
        showToast(tf('Đọc ảnh thất bại: {0}', errText(e)))
      }
    },
    [showToast]
  )

  const pickSource = useCallback(async () => {
    try {
      const p = await editApi().pickImage()
      if (p) await setSource(p)
    } catch (e) {
      showToast(tf('Chọn ảnh thất bại: {0}', errText(e)))
    }
  }, [setSource, showToast])

  const filePathOf = (f: File): string =>
    (f as unknown as { path?: string }).path ?? ''

  const onDropSingle = (e: React.DragEvent) => {
    e.preventDefault()
    const files = Array.from(e.dataTransfer.files).filter((f) =>
      f.type.startsWith('image/')
    )
    if (files.length === 0) return
    if (toolId === 'collage') {
      const paths = files.map(filePathOf).filter(Boolean)
      if (paths.length > 0) {
        setCollageSources((prev) => [...prev, ...paths])
        return
      }
    }
    const p = filePathOf(files[0])
    if (p) void setSource(p)
    else showToast(tr('Không lấy được đường dẫn file — dùng nút Chọn ảnh'))
  }

  const onDropBatch = (e: React.DragEvent) => {
    e.preventDefault()
    const files = Array.from(e.dataTransfer.files).filter((f) =>
      f.type.startsWith('image/')
    )
    const paths = files.map(filePathOf).filter(Boolean)
    if (paths.length === 0) {
      showToast(tr('Không lấy được đường dẫn file — dùng nút Chọn thư mục'))
      return
    }
    if (paths.length === 1) {
      void loadBatchFolder(dirName(paths[0]))
      return
    }
    void (async () => {
      try {
        const infos = await Promise.all(
          paths.map((p) => editApi().imageInfo(p))
        )
        setBatchDir('')
        setBatchImages(infos)
        setSelected(Object.fromEntries(infos.map((i) => [i.path, true])))
        setBatchMaskBase64(null)
        setBatchBox(null)
        setBatchMaskResetKey((k) => k + 1)
      } catch (err) {
        showToast(tf('Đọc ảnh thất bại: {0}', errText(err)))
      }
    })()
  }

  const loadBatchFolder = useCallback(
    async (dir: string) => {
      try {
        const images = await editApi().listFolder(dir)
        setBatchDir(dir)
        setBatchImages(images)
        setSelected(Object.fromEntries(images.map((i) => [i.path, true])))
        setBatchMaskBase64(null)
        setBatchBox(null)
        setBatchMaskResetKey((k) => k + 1)
        if (images.length === 0) {
          showToast(tr('Thư mục không có ảnh PNG/JPG/WebP nào'))
        }
      } catch (e) {
        showToast(tf('Quét thư mục thất bại: {0}', errText(e)))
      }
    },
    [showToast]
  )

  const pickBatchFolder = useCallback(async () => {
    try {
      const dir = await window.electronAPI.selectFolder()
      if (dir) await loadBatchFolder(dir)
    } catch (e) {
      showToast(tf('Chọn thư mục thất bại: {0}', errText(e)))
    }
  }, [loadBatchFolder, showToast])

  // --- Soạn prompt H3 bằng agent (API) ---
  const confirmApiSpend = useCallback(
    async (est: EditTokenEstimate | null, req: EditRunRequest | null) => {
      let estimate = est
      if (!estimate && req) {
        try {
          estimate = await editApi().estimateTokens(req)
        } catch {
          return true
        }
      }
      const threshold = settings?.apiConfirmThreshold ?? 0
      if (estimate && threshold > 0 && estimate.total > threshold) {
        return window.confirm(
          tf('Lượt này ước tính dùng ~{0} token Gemini (ngưỡng hỏi: {1}). Tiếp tục?', fmtTokens(estimate.total), fmtTokens(threshold))
        )
      }
      return true
    },
    [settings]
  )

  const autoDetectWatermark = useCallback(async () => {
    if (!sourcePath) return
    const ok = await confirmApiSpend(null, {
      toolId: 'remove-watermark',
      mode: 'single',
      sources: [sourcePath],
      params: { regionMode: 'auto' },
      output,
    })
    if (!ok) return
    setAutoDetectBusy(true)
    try {
      const r = await editApi().detectWatermark(sourcePath)
      if (r.box) {
        setWmBox(r.box)
        showToast(
          tf('Đã khoanh vùng watermark ({0} token) — kéo lại khung nếu chưa đúng', fmtTokens(r.tokensUsed))
        )
      } else {
        showToast(tr('Không thấy watermark rõ — khoanh tay bằng khung chữ nhật'))
      }
    } catch (e) {
      showToast(tf('Tìm watermark thất bại: {0}', errText(e)))
    } finally {
      setAutoDetectBusy(false)
    }
  }, [sourcePath, confirmApiSpend, output, showToast])

  const detectFaces = useCallback(async () => {
    if (!sourcePath) return
    setDetectFacesBusy(true)
    try {
      const boxes = await editApi().detectFaces(sourcePath)
      setFaceBoxes(boxes)
      showToast(
        boxes.length > 0
          ? tf('Thấy {0} khuôn mặt', boxes.length)
          : tr('Không thấy mặt trong ảnh này')
      )
    } catch (e) {
      showToast(tf('Nhận diện mặt thất bại: {0}', errText(e)))
    } finally {
      setDetectFacesBusy(false)
    }
  }, [sourcePath, showToast])

  // --- Dựng yêu cầu chạy + kiểm tra ---
  const buildRequest = useCallback((): EditRunRequest | null => {
    const sources = runSources
    if (sources.length === 0) {
      showToast(
        mode === 'batch'
          ? tr('Chọn thư mục và tick ít nhất 1 ảnh')
          : tr('Chọn ảnh nguồn trước đã')
      )
      return null
    }
    const p: Record<string, unknown> = { ...params }
    let mask: string | undefined
    if (mode === 'single') {
      mask = maskBase64 ?? undefined
    } else if (toolId === 'remove-watermark') {
      mask = batchMaskBase64 ?? undefined
    }
    if (toolId === 'remove-watermark') {
      const box = mode === 'single' ? wmBox : batchBox
      if (box) p.box = box
      if (p.regionMode === 'box' && !box) {
        showToast(tr('Kéo khung quanh vùng watermark trước đã'))
        return null
      }
      if (p.regionMode === 'mask' && !mask) {
        showToast(tr('Vẽ mask vùng watermark trước đã'))
        return null
      }
    }
    if (
      (toolId === 'remove-object' || toolId === 'replace-region') &&
      !mask
    ) {
      showToast(tr('Vẽ mask vùng cần sửa trước đã'))
      return null
    }
    if (
      (toolId === 'prompt-edit' || toolId === 'replace-region') &&
      !requestText.trim() &&
      !(h3Edited && h3Prompt.trim())
    ) {
      showToast(tr('Nhập yêu cầu sửa trước đã'))
      return null
    }
    if (toolId === 'change-bg' && !String(p.bgImagePath ?? '').trim()) {
      showToast(tr('Chọn ảnh nền mới trước đã'))
      return null
    }
    if (
      toolId === 'remove-bg' &&
      p.output === 'image' &&
      !String(p.bgImagePath ?? '').trim()
    ) {
      showToast(tr('Chọn ảnh nền trước đã'))
      return null
    }
    if (toolId === 'logo' && !String(p.logoPath ?? '').trim()) {
      showToast(tr('Chọn file logo trước đã'))
      return null
    }
    if (
      toolId === 'preset-lut' &&
      !String(p.presetId ?? '').trim() &&
      !String(p.cubePath ?? '').trim()
    ) {
      showToast(tr('Chọn preset màu hoặc file .cube trước đã'))
      return null
    }
    if (
      toolId === 'auto-balance' &&
      p.mode === 'reference' &&
      !String(p.referencePath ?? '').trim()
    ) {
      showToast(tr('Chọn ảnh mẫu trước đã'))
      return null
    }
    if (
      toolId === 'lighting' &&
      p.aiRelight === true &&
      !String(p.relightRequest ?? '').trim()
    ) {
      showToast(tr('Mô tả ánh sáng mới trước đã'))
      return null
    }
    if (toolId === 'collage' && sources.length < 2) {
      showToast(tr('Ghép ảnh cần ít nhất 2 ảnh'))
      return null
    }
    if (toolId === 'expand') {
      const total =
        Number(p.left ?? 0) +
        Number(p.right ?? 0) +
        Number(p.top ?? 0) +
        Number(p.bottom ?? 0)
      if (total <= 0) {
        showToast(tr('Nhập số px mở rộng ít nhất 1 phía'))
        return null
      }
    }
    return {
      toolId,
      mode,
      sources,
      params: p,
      maskPngBase64: mask,
      requestText: requestText.trim() ? requestText : undefined,
      // Hàng loạt không dùng prompt (mẫu cứng phía main); chỉ ảnh đơn
      // mới gửi nội dung hộp prompt H3.
      h3Prompt:
        mode === 'single' && h3Prompt.trim() ? h3Prompt : undefined,
      output,
    }
  }, [
    runSources,
    mode,
    params,
    maskBase64,
    batchMaskBase64,
    toolId,
    wmBox,
    batchBox,
    requestText,
    h3Prompt,
    h3Edited,
    output,
    showToast,
  ])

  const rememberRequest = useCallback(
    (req: EditRunRequest, runId?: string, jobIds?: string[]) => {
      if (runId) runReqByRunIdRef.current.set(runId, req)
      for (const id of jobIds ?? []) runReqByJobIdRef.current.set(id, req)
      for (const s of req.sources) {
        lastReqByToolSourceRef.current.set(`${req.toolId}|${s}`, req)
      }
    },
    []
  )

  /** Mô tả ảnh: ưu tiên hàng đợi (main tạo card kết quả); hàng đợi
   *  không nhận thì gọi trực tiếp từng ảnh, hiện card tại chỗ. */
  const runDescribe = useCallback(
    async (req: EditRunRequest) => {
      try {
        const { jobIds } = await editApi().queue(req)
        rememberRequest(req, undefined, jobIds)
        if (mode === 'batch') {
          batchResultIdsRef.current = new Set()
          setBatchLock({ toolId: req.toolId, jobIds, startedAt: Date.now() })
        }
        showToast(tf('Đã đưa vào hàng đợi ({0} ảnh)', jobIds.length))
        void refreshJobs()
        return
      } catch {
        // Hàng đợi không nhận công cụ API — chạy trực tiếp bên dưới.
      }
      const runId = `local-${Date.now()}`
      setImmediateRuns((prev) => ({
        ...prev,
        [runId]: {
          runId,
          toolId: req.toolId,
          done: 0,
          total: req.sources.length,
        },
      }))
      if (mode === 'batch') {
        batchResultIdsRef.current = new Set()
        setBatchLock({ toolId: req.toolId, runId, startedAt: Date.now() })
      }
      let done = 0
      for (const src of req.sources) {
        const started = Date.now()
        try {
          const r = await editApi().describe(src)
          const record: EditResultRecord = {
            id: `local-${started}-${done}`,
            toolId: 'describe',
            sourcePath: src,
            resultPath: '',
            status: 'done',
            note: r.text,
            tokensUsed: r.tokensUsed,
            createdAt: Date.now(),
            durationMs: Date.now() - started,
          }
          setLocalResults((prev) => [record, ...prev])
          batchResultIdsRef.current.add(record.id)
        } catch (e) {
          const record: EditResultRecord = {
            id: `local-${started}-${done}`,
            toolId: 'describe',
            sourcePath: src,
            resultPath: '',
            status: 'failed',
            note: errText(e),
            createdAt: Date.now(),
            durationMs: Date.now() - started,
          }
          setLocalResults((prev) => [record, ...prev])
        }
        done += 1
        setImmediateRuns((prev) => ({
          ...prev,
          [runId]: {
            runId,
            toolId: req.toolId,
            done,
            total: req.sources.length,
            current: baseName(src),
          },
        }))
      }
      setImmediateRuns((prev) => ({
        ...prev,
        [runId]: {
          runId,
          toolId: req.toolId,
          done,
          total: req.sources.length,
          finished: true,
        },
      }))
      if (mode === 'batch') {
        setBatchLock((lock) => {
          if (lock && lock.runId === runId) {
            window.setTimeout(() => finishBatch(lock), 0)
          }
          return lock
        })
      }
      showToast(tf('Mô tả xong {0}/{1} ảnh', done, req.sources.length))
    },
    [mode, rememberRequest, refreshJobs, showToast, finishBatch]
  )

  const run = useCallback(async () => {
    const req = buildRequest()
    if (!req) return
    if (runUsesApi(req.toolId, req.params)) {
      if (!agentOn) {
        showToast(tr('Chọn agent ở header (cần API key) để chạy công cụ này'))
        return
      }
      const ok = await confirmApiSpend(tokenEstimate, req)
      if (!ok) return
    }
    try {
      await editApi()
        .saveParams(req.toolId, req.params)
        .catch(() => undefined)
      if (req.toolId === 'describe') {
        await runDescribe(req)
        return
      }
      const eng = engineOf(req.toolId, req.params)
      if (eng === 'ffmpeg') {
        const { runId } = await editApi().runImmediate(req)
        rememberRequest(req, runId)
        setImmediateRuns((prev) => ({
          ...prev,
          [runId]: {
            runId,
            toolId: req.toolId,
            done: 0,
            total: req.sources.length,
          },
        }))
        if (mode === 'batch') {
          batchResultIdsRef.current = new Set()
          setBatchLock({ toolId: req.toolId, runId, startedAt: Date.now() })
        }
        showToast(tr('Đang chạy…'))
      } else {
        const { jobIds } = await editApi().queue(req)
        rememberRequest(req, undefined, jobIds)
        if (mode === 'batch') {
          batchResultIdsRef.current = new Set()
          setBatchLock({ toolId: req.toolId, jobIds, startedAt: Date.now() })
        }
        showToast(tf('Đã đưa vào hàng đợi ({0} ảnh)', jobIds.length))
        void refreshJobs()
      }
    } catch (e) {
      showToast(tf('Chạy thất bại: {0}', errText(e)))
    }
  }, [
    buildRequest,
    agentOn,
    confirmApiSpend,
    tokenEstimate,
    runDescribe,
    rememberRequest,
    mode,
    refreshJobs,
    showToast,
  ])

  const cancelBatch = useCallback(async () => {
    if (!batchLock) return
    try {
      if (batchLock.runId) {
        await editApi().cancelRun(batchLock.runId)
      }
      for (const id of batchLock.jobIds ?? []) {
        await window.electronAPI.cancelJob(id).catch(() => undefined)
      }
      showToast(tr('Đã dừng batch'))
      void refreshJobs()
    } catch (e) {
      showToast(tf('Dừng batch thất bại: {0}', errText(e)))
    }
  }, [batchLock, refreshJobs, showToast])

  const useResultsAsSource = useCallback(async () => {
    if (lastBatchSources.length === 0) return
    try {
      const infos = await Promise.all(
        lastBatchSources.map((p) => editApi().imageInfo(p))
      )
      setBatchDir('')
      setBatchImages(infos)
      setSelected(Object.fromEntries(infos.map((i) => [i.path, true])))
      setBatchMaskBase64(null)
      setBatchBox(null)
      setBatchMaskResetKey((k) => k + 1)
      setLastBatchSources([])
      showToast(tf('Đã lấy {0} kết quả làm nguồn cho lượt sau', infos.length))
    } catch (e) {
      showToast(tf('Lấy kết quả làm nguồn thất bại: {0}', errText(e)))
    }
  }, [lastBatchSources, showToast])

  // --- Thao tác trên card kết quả ---
  const openCompare = useCallback(
    async (r: EditResultRecord) => {
      try {
        const [before, after] = await Promise.all([
          editDataUrl(r.sourcePath, 1600),
          editDataUrl(r.resultPath, 1600),
        ])
        setCompareSrcs({ before, after })
        setCompareResult(r)
      } catch (e) {
        showToast(tf('Mở so sánh thất bại: {0}', errText(e)))
      }
    },
    [showToast]
  )

  const editNext = useCallback(
    (r: EditResultRecord) => {
      const path = r.savedPath || r.resultPath
      if (!path) return
      setMode('single')
      setCompareResult(null)
      void setSource(path)
      showToast(tr('Đã lấy kết quả làm ảnh nguồn — chọn công cụ sửa tiếp'))
    },
    [setSource, showToast]
  )

  const rerunResult = useCallback(
    async (r: EditResultRecord) => {
      const stored =
        runInfoByResultRef.current.get(r.id) ??
        lastReqByToolSourceRef.current.get(`${r.toolId}|${r.sourcePath}`)
      const req: EditRunRequest = stored
        ? { ...stored, sources: [r.sourcePath], mode: 'single' }
        : {
            toolId: r.toolId,
            mode: 'single',
            sources: [r.sourcePath],
            params: { ...defaultEditParams(r.toolId) },
            output,
          }
      if (runUsesApi(req.toolId, req.params)) {
        const ok = await confirmApiSpend(null, req)
        if (!ok) return
      }
      setBusyIds((prev) => ({ ...prev, [r.id]: true }))
      try {
        if (req.toolId === 'describe') {
          await runDescribe(req)
          return
        }
        const eng = engineOf(req.toolId, req.params)
        if (eng === 'ffmpeg') {
          const { runId } = await editApi().runImmediate(req)
          rememberRequest(req, runId)
          showToast(tr('Đang chạy lại…'))
        } else {
          const { jobIds } = await editApi().queue(req)
          rememberRequest(req, undefined, jobIds)
          showToast(tr('Đã đưa vào hàng đợi'))
          void refreshJobs()
        }
      } catch (e) {
        showToast(tf('Chạy lại thất bại: {0}', errText(e)))
      } finally {
        setBusyIds((prev) => ({ ...prev, [r.id]: false }))
      }
    },
    [output, agentOn, confirmApiSpend, runDescribe, rememberRequest, refreshJobs, showToast]
  )

  const acceptResult = useCallback(
    async (r: EditResultRecord) => {
      setBusyIds((prev) => ({ ...prev, [r.id]: true }))
      try {
        const updated = await editApi().acceptResult(r.id)
        setResults((prev) =>
          prev.map((x) => (x.id === updated.id ? updated : x))
        )
        setCompareResult((cur) => (cur?.id === updated.id ? updated : cur))
        showToast(
          updated.savedPath
            ? tf('Đã lưu: {0}', baseName(updated.savedPath))
            : tr('Đã chấp nhận kết quả')
        )
      } catch (e) {
        showToast(tf('Chấp nhận thất bại: {0}', errText(e)))
      } finally {
        setBusyIds((prev) => ({ ...prev, [r.id]: false }))
      }
    },
    [showToast]
  )

  const acceptAll = useCallback(async () => {
    const targets = allResults.filter(
      (r) => r.status === 'done' && r.resultPath && !r.accepted && !r.id.startsWith('local-')
    )
    if (targets.length === 0) return
    let okCount = 0
    for (const r of targets) {
      try {
        const updated = await editApi().acceptResult(r.id)
        setResults((prev) =>
          prev.map((x) => (x.id === updated.id ? updated : x))
        )
        okCount += 1
      } catch {
        // đếm số thành công ở cuối
      }
    }
    showToast(tf('Đã lưu {0}/{1} kết quả', okCount, targets.length))
  }, [allResults, showToast])

  const deleteResult = useCallback(
    async (r: EditResultRecord) => {
      if (r.id.startsWith('local-')) {
        setLocalResults((prev) => prev.filter((x) => x.id !== r.id))
        return
      }
      setBusyIds((prev) => ({ ...prev, [r.id]: true }))
      try {
        await editApi().deleteResult(r.id)
        setResults((prev) => prev.filter((x) => x.id !== r.id))
      } catch (e) {
        showToast(tf('Xóa kết quả thất bại: {0}', errText(e)))
      } finally {
        setBusyIds((prev) => ({ ...prev, [r.id]: false }))
      }
    },
    [showToast]
  )

  const copyNote = useCallback(
    async (r: EditResultRecord) => {
      try {
        await navigator.clipboard.writeText(r.note ?? '')
        showToast(tr('Đã sao chép mô tả'))
      } catch {
        showToast(tr('Sao chép thất bại'))
      }
    },
    [showToast]
  )

  const openSaved = useCallback(
    (r: EditResultRecord) => {
      if (!r.savedPath) return
      void window.electronAPI.openPath(r.savedPath).catch(() => undefined)
    },
    []
  )

  // --- Thông số đã lưu ---
  const toolPresets = useMemo(
    () =>
      (settings?.editSavedPresets ?? []).filter((p) => p.toolId === toolId),
    [settings, toolId]
  )

  const refreshSettings = useCallback(async () => {
    try {
      setSettings(await window.electronAPI.getSettings())
    } catch {
      // ignore
    }
  }, [])

  const savePreset = useCallback(async () => {
    const name = presetName.trim()
    if (!name) {
      showToast(tr('Nhập tên thông số trước đã'))
      return
    }
    try {
      await editApi().savePreset({
        id: `preset-${Date.now()}`,
        toolId,
        name,
        params: { ...params },
      })
      setPresetName('')
      await refreshSettings()
      showToast(tf('Đã lưu thông số "{0}"', name))
    } catch (e) {
      showToast(tf('Lưu thông số thất bại: {0}', errText(e)))
    }
  }, [presetName, toolId, params, refreshSettings, showToast])

  const applyPreset = useCallback(
    (presetId: string) => {
      const preset = toolPresets.find((p) => p.id === presetId)
      if (!preset) return
      setParamsByTool((prev) => ({
        ...prev,
        [toolId]: { ...defaultEditParams(toolId), ...preset.params },
      }))
      showToast(tf('Đã áp thông số "{0}"', preset.name))
    },
    [toolPresets, toolId, showToast]
  )

  const deletePreset = useCallback(
    async (presetId: string) => {
      try {
        await editApi().deletePreset(presetId)
        await refreshSettings()
      } catch (e) {
        showToast(tf('Xóa thông số thất bại: {0}', errText(e)))
      }
    },
    [refreshSettings, showToast]
  )

  const updateSettingField = useCallback(
    async (partial: Partial<AppSettings>) => {
      try {
        const next = await window.electronAPI.updateSettings(partial)
        setSettings(next)
      } catch {
        // ignore
      }
    },
    []
  )

  const onRegionModeChange = useCallback(
    (regionMode: 'box' | 'mask' | 'auto') => {
      setMaskTool(regionMode === 'mask' ? 'brush' : 'box')
    },
    []
  )

  const runButtonLabel = (() => {
    if (batchRunning) return tr('Đang chạy…')
    const n = runSources.length
    if (engine === 'api') {
      return mode === 'batch'
        ? tf('Chạy mô tả (API • tốn token) ({0} ảnh)', n)
        : tr('Chạy mô tả (API • tốn token)')
    }
    if (engine === 'ffmpeg') {
      return mode === 'batch'
        ? tf('⚡ Thực thi ngay ({0} ảnh)', n)
        : tr('⚡ Thực thi ngay')
    }
    return mode === 'batch' ? tf('Đưa vào hàng đợi ({0} ảnh)', n) : tr('Đưa vào hàng đợi')
  })()

  const runDisabled = batchRunning || runSources.length === 0

  const unacceptedCount = allResults.filter(
    (r) => r.status === 'done' && r.resultPath && !r.accepted && !r.id.startsWith('local-')
  ).length

  const filterCounts = useMemo(
    () => ({
      all: allResults.length,
      done: allResults.filter((r) => r.status === 'done').length,
      failed: allResults.filter((r) => r.status === 'failed').length,
      skipped: allResults.filter((r) => r.status === 'skipped').length,
    }),
    [allResults]
  )

  const toolsForMode =
    mode === 'batch' ? EDIT_TOOLS.filter((t) => t.batchAllowed) : EDIT_TOOLS

  const previewPath =
    mode === 'single' ? sourcePath || null : (batchFirstInfo?.path ?? null)

  const [selectedPresetId, setSelectedPresetId] = useState('')

  const onMaskToolChange = (t: MaskTool) => {
    setMaskTool(t)
    if (toolId === 'remove-watermark') {
      if (t === 'box') setParam('regionMode', 'box')
      if (t === 'brush') setParam('regionMode', 'mask')
    }
  }

  const renderMaskToolbar = (
    current: MaskTool,
    onChange: (t: MaskTool) => void,
    onClear: () => void
  ) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        className={`${smallBtnCls} ${current === 'brush' ? 'border-indigo-500 bg-indigo-600 text-white' : ''}`}
        onClick={() => onChange('brush')}
      >
        <Brush size={12} /> {tr('Bút vẽ mask')}
      </button>
      <button
        className={`${smallBtnCls} ${current === 'eraser' ? 'border-indigo-500 bg-indigo-600 text-white' : ''}`}
        onClick={() => onChange('eraser')}
      >
        <Eraser size={12} /> {tr('Tẩy')}
      </button>
      <button
        className={`${smallBtnCls} ${current === 'box' ? 'border-indigo-500 bg-indigo-600 text-white' : ''}`}
        onClick={() => onChange('box')}
      >
        <Square size={12} /> Khung
      </button>
      <button className={smallBtnCls} onClick={onClear}>
        <Trash2 size={12} /> {tr('Xóa mask')}
      </button>
      <span className="ml-1 flex items-center gap-2 text-[11px] text-slate-400">
        {tr('Cỡ bút')}
        <input
          type="range"
          min={4}
          max={120}
          value={brushSize}
          onChange={(e) => setBrushSize(Number(e.target.value))}
          className="w-24 accent-indigo-500"
        />
        {brushSize}
      </span>
    </div>
  )

  const renderToolGrid = () => (
    <div className="grid grid-cols-4 gap-1.5">
      {toolsForMode.map((t) => {
        const Icon = t.icon
        const active = t.id === toolId
        const locked = batchRunning && mode === 'batch' && !active
        return (
          <button
            key={t.id}
            title={tr(t.desc)}
            disabled={locked}
            onClick={() => {
              if (mode === 'single') setSingleToolId(t.id)
              else setBatchToolId(t.id)
              setSelectedPresetId('')
              if (t.id !== 'portrait-retouch') setFaceBoxes(null)
            }}
            className={`flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-center ${
              active
                ? 'border-indigo-500 bg-indigo-600/25 text-white'
                : 'border-slate-800 bg-slate-950/40 text-slate-300 hover:bg-slate-800'
            } ${locked ? 'cursor-not-allowed opacity-40' : ''}`}
          >
            <Icon size={16} />
            <span className="text-[10px] font-medium leading-tight">
              {tr(t.name)}
            </span>
            {isApiTool(t.id) ? (
              <span className="text-[9px] font-bold tracking-wide text-amber-300">
                API
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )

  const renderOutputBlock = () => (
    <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-200">{tr('Đầu ra')}</span>
        <span className="text-[11px] text-sky-400">
          {runSources.length} ảnh sẽ sửa
        </span>
      </div>
      <div className="flex gap-2">
        <input
          value={output.dir}
          onChange={(e) => setOutput({ ...output, dir: e.target.value })}
          placeholder={tr('Thư mục đích (trống = cạnh ảnh nguồn)')}
          className={inputCls}
        />
        <button
          className={`${smallBtnCls} shrink-0`}
          onClick={() => {
            void window.electronAPI
              .selectFolder()
              .then((dir) => {
                if (dir) setOutput((o) => ({ ...o, dir }))
              })
              .catch(() => undefined)
          }}
        >
          <FolderOpen size={12} /> {tr('Đích…')}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <select
          value={output.format}
          onChange={(e) =>
            setOutput({
              ...output,
              format: e.target.value as EditOutputOptions['format'],
            })
          }
          className={inputCls}
        >
          <option value="keep">{tr('Định dạng: Giữ gốc')}</option>
          <option value="png">{tr('Định dạng: PNG')}</option>
          <option value="jpg">{tr('Định dạng: JPG')}</option>
          <option value="webp">{tr('Định dạng: WebP')}</option>
        </select>
        <input
          value={output.prefix}
          onChange={(e) => setOutput({ ...output, prefix: e.target.value })}
          placeholder={tr('Tiền tố tên file')}
          className={inputCls}
        />
      </div>
      <div className="flex flex-wrap gap-4 text-[11px] text-slate-300">
        <label className="flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={output.skipExisting}
            onChange={(e) =>
              setOutput({ ...output, skipExisting: e.target.checked })
            }
            className="accent-indigo-500"
          />
          {tr('Bỏ qua ảnh đã có')}
        </label>
        {mode === 'batch' ? (
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={output.keepSubfolders}
              onChange={(e) =>
                setOutput({ ...output, keepSubfolders: e.target.checked })
              }
              className="accent-indigo-500"
            />
            {tr('Giữ thư mục con')}
          </label>
        ) : null}
      </div>
    </div>
  )

  const renderPresetsBlock = () => (
    <Field label={tr('Thông số đã lưu')}>
      <div className="flex gap-2">
        <select
          value={selectedPresetId}
          onChange={(e) => {
            setSelectedPresetId(e.target.value)
            if (e.target.value) applyPreset(e.target.value)
          }}
          className={inputCls}
        >
          <option value="">{tr('(Chọn thông số đã lưu)')}</option>
          {toolPresets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        {selectedPresetId ? (
          <button
            className={`${smallBtnCls} shrink-0`}
            title={tr('Xóa thông số đã lưu này')}
            onClick={() => {
              void deletePreset(selectedPresetId)
              setSelectedPresetId('')
            }}
          >
            <Trash2 size={12} />
          </button>
        ) : null}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          value={presetName}
          onChange={(e) => setPresetName(e.target.value)}
          placeholder={tr('Tên thông số…')}
          className={inputCls}
        />
        <button
          className={`${smallBtnCls} shrink-0`}
          onClick={() => void savePreset()}
        >
          {tr('Lưu thông số')}
        </button>
      </div>
    </Field>
  )

  const activeImmediateRun = Object.values(immediateRuns).find(
    (r) => !r.finished
  )

  const runNote =
    engine === 'api'
      ? tr('Công cụ này dùng API — tốn token Gemini.')
      : engine === 'ffmpeg'
        ? tr('Bấm là chạy ngay, kết quả hiện tức thì.')
        : tr('Chạy trong Danh sách Task, xong sẽ hiện kết quả ở cột phải.')

  return (
    <div className="flex h-full min-h-0 gap-3 p-3">
      {/* ===== Cột trái: Danh sách Task ===== */}
      <section className="flex w-60 shrink-0 flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
          <h2 className="text-sm font-semibold">{tr('Danh sách Task')}</h2>
          <span className="text-[11px] text-slate-500">
            {tf(
              '{0} đang chạy',
              editJobs.filter((j) => j.status === 'running' || j.status === 'queued').length +
                Object.values(immediateRuns).filter((r) => !r.finished).length
            )}
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {Object.values(immediateRuns)
            .filter((r) => !r.finished)
            .map((r) => (
              <div
                key={r.runId}
                className="border-b border-slate-800/60 px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium">
                    {editToolName(r.toolId)}
                    {r.current ? ` • ${r.current}` : ''}
                  </span>
                  <span className="shrink-0 text-[11px] font-medium text-sky-400">
                    {tr('Đang sửa')}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded bg-slate-800">
                    <div
                      className="h-full bg-sky-500 transition-all"
                      style={{
                        width: `${r.total > 0 ? (r.done / r.total) * 100 : 0}%`,
                      }}
                    />
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {r.done}/{r.total}
                  </span>
                  <button
                    className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-red-400 hover:bg-slate-800"
                    onClick={() => {
                      void editApi()
                        .cancelRun(r.runId)
                        .catch(() => undefined)
                    }}
                  >
                    <Ban size={12} /> {tr('Hủy')}
                  </button>
                </div>
              </div>
            ))}
          {editJobs.length === 0 &&
          Object.values(immediateRuns).every((r) => r.finished) ? (
            <p className="px-3 py-4 text-xs leading-relaxed text-slate-500">
              {tr('Chưa có task sửa ảnh nào. Chọn ảnh rồi bấm chạy.')}
            </p>
          ) : (
            editJobs.map((job) => {
              const meta = JOB_STATUS_META[job.status]
              const active =
                job.status === 'queued' || job.status === 'running'
              return (
                <div
                  key={job.id}
                  className="border-b border-slate-800/60 px-3 py-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium">
                      {job.editToolId
                        ? editToolName(job.editToolId)
                        : tr('Sửa ảnh')}
                      {job.editSourcePath
                        ? ` • ${baseName(job.editSourcePath)}`
                        : ''}
                    </span>
                    <span
                      className={`shrink-0 text-[11px] font-medium ${meta.cls}`}
                    >
                      {tr(meta.label)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] text-slate-500">
                      {job.error
                        ? job.error
                        : job.doneAt
                          ? `${((job.doneAt - job.createdAt) / 1000).toFixed(1)}s`
                          : ''}
                    </span>
                    {active ? (
                      <button
                        className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-red-400 hover:bg-slate-800"
                        onClick={() => {
                          void window.electronAPI
                            .cancelJob(job.id)
                            .then(setJobs)
                            .catch(() => undefined)
                        }}
                      >
                        <Ban size={12} /> {tr('Hủy')}
                      </button>
                    ) : (
                      <button
                        className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-slate-500 hover:bg-slate-800 hover:text-slate-300"
                        title={tr('Xóa task khỏi danh sách')}
                        onClick={() => {
                          void window.electronAPI
                            .removeJob(job.id)
                            .then(setJobs)
                            .catch(() => undefined)
                        }}
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                  {job.status === 'running' ? (
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded bg-slate-800">
                      <div className="h-full w-1/2 animate-pulse bg-sky-500" />
                    </div>
                  ) : null}
                </div>
              )
            })
          )}
        </div>
      </section>

      {/* ===== Cột giữa: form sửa ===== */}
      <section className="flex w-[380px] shrink-0 flex-col overflow-y-auto rounded-xl border border-slate-800 bg-slate-900 p-3">
        <label className={labelCls}>{tr('Chế độ sửa')}</label>
        <div className="mb-3 flex rounded-lg border border-slate-700 bg-slate-950 p-1">
          <button
            onClick={() => setMode('single')}
            className={`flex-1 rounded-md py-1.5 text-sm font-medium ${
              mode === 'single'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            {tr('Ảnh đơn')}
          </button>
          <button
            onClick={() => setMode('batch')}
            className={`flex-1 rounded-md py-1.5 text-sm font-medium ${
              mode === 'batch'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            {tr('Hàng loạt')}
          </button>
        </div>

        {mode === 'single' ? (
          <>
            <label className={labelCls}>{tr('Ảnh nguồn')}</label>
            {toolId === 'collage' ? (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={onDropSingle}
                className="rounded-lg border border-dashed border-slate-700 p-2"
              >
                <div className="grid grid-cols-4 gap-1.5">
                  {collageSources.map((p) => (
                    <CollageThumb
                      key={p}
                      path={p}
                      onRemove={() =>
                        setCollageSources((prev) =>
                          prev.filter((x) => x !== p)
                        )
                      }
                    />
                  ))}
                  <button
                    onClick={() => {
                      void editApi()
                        .pickImage()
                        .then((p) => {
                          if (p) {
                            setCollageSources((prev) => [...prev, p])
                          }
                        })
                        .catch((e) =>
                          showToast(tf('Chọn ảnh thất bại: {0}', errText(e)))
                        )
                    }}
                    className="flex aspect-square flex-col items-center justify-center gap-1 rounded-md border border-dashed border-slate-600 text-[11px] text-slate-300 hover:bg-slate-800"
                  >
                    <ImagePlus size={16} /> {tr('Thêm ảnh')}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Kéo thả nhiều ảnh vào đây cũng được. Đã chọn{' '}
                  {collageSources.length} ảnh.
                </p>
              </div>
            ) : sourcePath && sourceDataUrl && sourceInfo ? (
              <div className="space-y-2">
                <MaskCanvas
                  src={sourceDataUrl}
                  imageW={sourceInfo.width}
                  imageH={sourceInfo.height}
                  tool={maskTool}
                  brushSize={brushSize}
                  box={wmBox}
                  boxLabel={
                    toolId === 'remove-watermark' ? 'WATERMARK' : undefined
                  }
                  faceBoxes={faceBoxes ?? undefined}
                  maskResetKey={maskResetKey}
                  onMaskChange={setMaskBase64}
                  onBoxChange={setWmBox}
                />
                {renderMaskToolbar(maskTool, onMaskToolChange, () => {
                  setMaskResetKey((k) => k + 1)
                  setWmBox(null)
                })}
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="truncate">
                    {sourceInfo.name} • {sourceInfo.width}×{sourceInfo.height}
                  </span>
                  <button
                    className="shrink-0 text-sky-400 hover:underline"
                    onClick={() => void pickSource()}
                  >
                    {tr('Chọn ảnh khác…')}
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => void pickSource()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={onDropSingle}
                className="flex h-28 w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-600 text-xs text-slate-300 hover:bg-slate-800"
              >
                <ImagePlus size={20} />
                {tr('Bấm để chọn ảnh, hoặc kéo thả ảnh vào đây')}
              </button>
            )}

            <label className={`${labelCls} mt-3`}>{tr('Công cụ sửa')}</label>
            {renderToolGrid()}
          </>
        ) : (
          <>
            <div className="mb-1 flex items-center justify-between">
              <label className={labelCls}>{tr('Ảnh hàng loạt')}</label>
              <span className="text-[11px] font-medium text-sky-400">
                {batchImages.length} ảnh • đã chọn {selectedPaths.length}
              </span>
            </div>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={onDropBatch}
              className="space-y-2"
            >
              <div className="flex gap-2">
                <input
                  value={batchDir}
                  onChange={(e) => setBatchDir(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && batchDir.trim()) {
                      void loadBatchFolder(batchDir.trim())
                    }
                  }}
                  placeholder={tr('Thư mục chứa ảnh…')}
                  className={inputCls}
                />
                <button
                  className={`${smallBtnCls} shrink-0`}
                  onClick={() => void pickBatchFolder()}
                >
                  <FolderOpen size={12} /> {tr('Chọn thư mục…')}
                </button>
              </div>
              {batchImages.length > 0 ? (
                <>
                  <div className="grid max-h-44 grid-cols-6 gap-1.5 overflow-y-auto pr-1">
                    {batchImages.map((img) => (
                      <BatchThumb
                        key={img.path}
                        info={img}
                        selected={Boolean(selected[img.path])}
                        onToggle={() =>
                          setSelected((prev) => ({
                            ...prev,
                            [img.path]: !prev[img.path],
                          }))
                        }
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>{tr('Bấm vào ảnh để chọn/bỏ chọn')}</span>
                    <span className="flex gap-2">
                      <button
                        className="text-sky-400 hover:underline"
                        onClick={() =>
                          setSelected(
                            Object.fromEntries(
                              batchImages.map((i) => [i.path, true])
                            )
                          )
                        }
                      >
                        {tr('Chọn tất cả')}
                      </button>
                      <button
                        className="text-sky-400 hover:underline"
                        onClick={() => setSelected({})}
                      >
                        {tr('Bỏ chọn')}
                      </button>
                    </span>
                  </div>
                </>
              ) : (
                <p className="rounded-lg border border-dashed border-slate-700 px-3 py-4 text-center text-[11px] text-slate-500">
                  {tr('Chọn thư mục hoặc kéo thả ảnh vào đây')}
                </p>
              )}
            </div>

            <label className={`${labelCls} mt-3`}>{tr('Công cụ hàng loạt')}</label>
            {renderToolGrid()}
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
              {tr('Chạy từng công cụ một: chạy xong mới chọn được công cụ tiếp theo, kết quả tự thành nguồn cho lượt sau.')}
            </p>
          </>
        )}

        {/* Thông số theo công cụ */}
        <div className="mt-3">
          {mode === 'batch' ? (
            <label className={labelCls}>{tr('Thông số áp cho tất cả')}</label>
          ) : null}
          <ToolParams
            toolId={toolId}
            params={params}
            setParam={setParam}
            mode={mode}
            previewPath={previewPath}
            sourceCount={runSources.length}
            onRegionModeChange={onRegionModeChange}
            onAutoDetectWatermark={() => void autoDetectWatermark()}
            autoDetectBusy={autoDetectBusy}
            onDetectFaces={() => void detectFaces()}
            detectFacesBusy={detectFacesBusy}
            showToast={showToast}
          />
        </div>

        {/* Mask dùng chung cho batch watermark */}
        {mode === 'batch' &&
        toolId === 'remove-watermark' &&
        batchFirstInfo &&
        batchFirstDataUrl ? (
          <div className="mt-3 space-y-2">
            <label className={labelCls}>
              {tr('Vùng watermark (vẽ trên ảnh đầu danh sách)')}
            </label>
            <MaskCanvas
              src={batchFirstDataUrl}
              imageW={batchFirstInfo.width}
              imageH={batchFirstInfo.height}
              tool={maskTool}
              brushSize={brushSize}
              box={batchBox}
              boxLabel="WATERMARK"
              maskResetKey={batchMaskResetKey}
              onMaskChange={setBatchMaskBase64}
              onBoxChange={setBatchBox}
            />
            {renderMaskToolbar(maskTool, onMaskToolChange, () => {
              setBatchMaskResetKey((k) => k + 1)
              setBatchBox(null)
            })}
          </div>
        ) : null}

        {/* Yêu cầu sửa (Sửa prompt/Thay vùng) + hộp prompt H3 mẫu cứng
            (ảnh đơn, công cụ có mẫu H3) */}
        {mode === 'single' &&
        (toolId === 'prompt-edit' || toolId === 'replace-region') ? (
          <div className="mt-3 space-y-2">
            <label className={labelCls}>{tr('Yêu cầu sửa')}</label>
            <textarea
              value={requestText}
              onChange={(e) => setRequestText(e.target.value)}
              rows={2}
              placeholder={tr('vd: Xóa người đàn ông phía sau, giữ nguyên cô gái và bối cảnh')}
              className={`${inputCls} resize-y`}
            />
          </div>
        ) : null}
        {mode === 'single' && h3Template ? (
          <div className="mt-3 rounded-lg border border-indigo-800 bg-indigo-950/50 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold tracking-wide text-indigo-300">
                {tr('PROMPT H3 — SỬA TRÊN ẢNH THAM CHIẾU (Picture 1)')}
              </p>
              {h3Edited ? (
                <button
                  className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium text-indigo-300 hover:bg-indigo-900"
                  onClick={() => setH3Edited(false)}
                >
                  {tr('Điền lại mẫu')}
                </button>
              ) : null}
            </div>
            <textarea
              value={h3Prompt}
              onChange={(e) => {
                setH3Prompt(e.target.value)
                setH3Edited(true)
              }}
              rows={4}
              placeholder={tr('Prompt H3 gửi kèm khi chạy…')}
              className="mt-1.5 w-full resize-y rounded-md border border-indigo-900 bg-slate-950/60 px-2 py-1.5 text-xs leading-relaxed text-indigo-100 placeholder:text-indigo-300/40 focus:border-indigo-500 focus:outline-none"
            />
            <p className="mt-1 text-[10px] text-indigo-300/60">
              {tr('Tự điền theo mẫu của công cụ — sửa tay được trước khi chạy.')}
            </p>
          </div>
        ) : null}

        {/* Model nhẹ + Realism */}
        <div className="mt-3 space-y-2">
          <Toggle
            label={tr('Model nhẹ')}
            value={lightModel}
            onChange={(v) => void updateSettingField({ lightModel: v })}
            hint={tr('chạy nhanh hơn trên máy 8GB')}
          />
          {mode === 'single' ? (
            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-slate-400">
                Realism
              </span>
              <button
                onClick={() =>
                  void updateSettingField({
                    realismEnabled: !(settings?.realismEnabled !== false),
                  })
                }
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  settings?.realismEnabled !== false
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-700 text-slate-400 hover:bg-slate-800'
                }`}
              >
                {settings?.realismEnabled !== false ? tr('Bật') : tr('Tắt')}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings?.realismStrength ?? 0.6}
                disabled={settings?.realismEnabled === false}
                onChange={(e) =>
                  setSettings((prev) =>
                    prev
                      ? { ...prev, realismStrength: Number(e.target.value) }
                      : prev
                  )
                }
                onPointerUp={(e) =>
                  void updateSettingField({
                    realismStrength: Number(
                      (e.target as HTMLInputElement).value
                    ),
                  })
                }
                className="flex-1 accent-indigo-500 disabled:opacity-40"
              />
              <span className="w-10 text-right text-xs text-slate-200">
                {(settings?.realismStrength ?? 0.6).toFixed(2)}
              </span>
            </div>
          ) : null}
        </div>

        {/* Công cụ đang chạy (batch) */}
        {mode === 'batch' && batchRunning && batchProgress ? (
          <div className="mt-3 rounded-xl border border-sky-900 bg-sky-950/40 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-100">
                Công cụ đang chạy: {editToolName(batchLock?.toolId ?? toolId)}
              </span>
              <span className="text-sky-400">
                {batchProgress.done}/{batchProgress.total} ảnh
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded bg-slate-800">
              <div
                className="h-full bg-sky-500 transition-all"
                style={{
                  width: `${
                    batchProgress.total > 0
                      ? (batchProgress.done / batchProgress.total) * 100
                      : 0
                  }%`,
                }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="truncate text-[11px] text-slate-400">
                {batchProgress.current
                  ? tf('Đang chạy: {0}', batchProgress.current)
                  : tr('Đang chờ…')}
              </span>
              <button
                className="flex shrink-0 items-center gap-1 rounded-md border border-red-900 px-2 py-1 text-[11px] text-red-400 hover:bg-red-950"
                onClick={() => void cancelBatch()}
              >
                <Ban size={11} /> {tr('Dừng batch')}
              </button>
            </div>
          </div>
        ) : null}

        {mode === 'batch' && !batchRunning && lastBatchSources.length > 0 ? (
          <button
            className="mt-3 w-full rounded-lg border border-emerald-700 bg-emerald-950/40 px-3 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-900/40"
            onClick={() => void useResultsAsSource()}
          >
            Dùng kết quả làm nguồn ({lastBatchSources.length} ảnh)
          </button>
        ) : null}

        <div className="mt-3">{renderOutputBlock()}</div>
        <div className="mt-3">{renderPresetsBlock()}</div>

        {/* Nút chạy — dính đáy cột để luôn thấy, không phải cuộn xuống */}
        <div className="sticky bottom-0 z-10 -mx-3 -mb-3 mt-3 border-t border-slate-800 bg-slate-900 px-3 pb-3 pt-2">
        <button
          onClick={() => void run()}
          disabled={runDisabled}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {engine === 'ffmpeg' ? <Zap size={15} /> : <Play size={15} />}
          {runButtonLabel}
        </button>
        <p className="mt-1.5 text-center text-[11px] leading-relaxed text-slate-500">
          {runNote}
          {tokenEstimate ? (
            <span className="block text-amber-300">
              Ước tính: ~{fmtTokens(tokenEstimate.total)} token
              {tokenEstimate.note ? ` (${tokenEstimate.note})` : ''}
            </span>
          ) : null}
          {engine !== 'ffmpeg' && status && !status.online ? (
            <span className="block text-red-400">
              {tr('ComfyUI chưa chạy — mở ComfyUI rồi chạy lại.')}
            </span>
          ) : null}
        </p>
        {mode === 'single' && activeImmediateRun ? (
          <div className="mt-2">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>
                {editToolName(activeImmediateRun.toolId)}:{' '}
                {activeImmediateRun.done}/{activeImmediateRun.total}
              </span>
              <button
                className="text-red-400 hover:underline"
                onClick={() => {
                  void editApi()
                    .cancelRun(activeImmediateRun.runId)
                    .catch(() => undefined)
                }}
              >
                {tr('Dừng')}
              </button>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded bg-slate-800">
              <div
                className="h-full bg-sky-500 transition-all"
                style={{
                  width: `${
                    activeImmediateRun.total > 0
                      ? (activeImmediateRun.done / activeImmediateRun.total) * 100
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        ) : null}
        </div>
      </section>

      {/* ===== Cột phải: kết quả ===== */}
      <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 px-3 py-2">
          {(
            [
              ['all', `${tr('Tất cả')} (${filterCounts.all})`],
              ['done', tf('Xong ({0})', filterCounts.done)],
              ['failed', tf('Lỗi ({0})', filterCounts.failed)],
              ['skipped', tf('Bỏ qua ({0})', filterCounts.skipped)],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setFilter(value)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                filter === value
                  ? 'border-indigo-500 bg-indigo-600 text-white'
                  : 'border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
          {unacceptedCount > 0 ? (
            <button
              className="ml-auto flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
              onClick={() => void acceptAll()}
            >
              <Check size={12} /> {tr('Chấp nhận tất cả')} ({unacceptedCount})
            </button>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {filteredResults.length === 0 && !batchRunning ? (
            <p className="px-2 py-6 text-center text-xs leading-relaxed text-slate-500">
              {tr('Chưa có kết quả nào. Chọn ảnh, chọn công cụ rồi bấm chạy.')}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {batchRunning && batchProgress ? (
                <>
                  <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
                    <div className="flex aspect-[4/3] flex-col items-center justify-center gap-1 bg-slate-950 px-3 text-center">
                      <Loader2 size={20} className="animate-spin text-sky-400" />
                      <span className="text-xs font-medium text-slate-200">
                        Đang sửa
                        {batchProgress.current
                          ? `: ${batchProgress.current}`
                          : ''}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {editToolName(batchLock?.toolId ?? toolId)}
                      </span>
                    </div>
                    <div className="p-2.5 text-[11px] text-slate-400">
                      Tiến trình: {batchProgress.done}/{batchProgress.total}{' '}
                      ảnh
                    </div>
                  </div>
                  {batchProgress.total - batchProgress.done > 1 ? (
                    <div className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-xl border border-slate-800 bg-slate-900 px-3 text-center">
                      <span className="text-xl font-bold text-slate-100">
                        {batchProgress.total - batchProgress.done - 1} ảnh chờ
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {tr('xếp hàng sau ảnh đang sửa')}
                      </span>
                    </div>
                  ) : null}
                </>
              ) : null}
              {pagedResults.map((r) => (
                <ResultCard
                  key={r.id}
                  result={r}
                  busy={Boolean(busyIds[r.id])}
                  onCompare={(x) => void openCompare(x)}
                  onEditNext={editNext}
                  onRerun={(x) => void rerunResult(x)}
                  onAccept={(x) => void acceptResult(x)}
                  onDelete={(x) => void deleteResult(x)}
                  onCopyNote={(x) => void copyNote(x)}
                  onOpenSaved={openSaved}
                />
              ))}
              <div className="col-span-full">
                <Pagination page={resultsCurPage} totalItems={filteredResults.length} onPage={setResultsPage} />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ===== Popup so sánh kéo-thả ===== */}
      {compareResult && compareSrcs ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setCompareResult(null)}
        >
          <div
            className="w-full max-w-4xl rounded-xl border border-slate-700 bg-slate-950 p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="truncate text-sm font-semibold">
                {baseName(compareResult.sourcePath)} •{' '}
                {editToolName(compareResult.toolId)}
              </h3>
              <button
                className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                onClick={() => setCompareResult(null)}
                title={tr('Đóng')}
              >
                <X size={16} />
              </button>
            </div>
            <CompareSlider
              beforeSrc={compareSrcs.before}
              afterSrc={compareSrcs.after}
              heightCls="h-[68vh]"
              className="rounded-lg"
            />
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <button
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
                onClick={() => editNext(compareResult)}
              >
                {tr('Sửa tiếp từ kết quả')}
              </button>
              {!compareResult.accepted ? (
                <button
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                  disabled={Boolean(busyIds[compareResult.id])}
                  onClick={() => void acceptResult(compareResult)}
                >
                  <Check size={14} /> {tr('Chấp nhận')}
                </button>
              ) : (
                <span className="flex items-center gap-1.5 rounded-lg border border-emerald-700 px-4 py-2 text-sm text-emerald-300">
                  <Check size={14} /> {tr('Đã lưu')}
                </span>
              )}
              <button
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
                onClick={() => setCompareResult(null)}
              >
                {tr('Đóng')}
              </button>
            </div>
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

/** Thumbnail 1 ảnh trong lưới hàng loạt (tick chọn). */
function BatchThumb({
  info,
  selected,
  onToggle,
}: {
  info: EditImageInfo
  selected: boolean
  onToggle: () => void
}) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    editDataUrl(info.path, 160)
      .then((u) => {
        if (!cancelled) setSrc(u)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [info.path])
  return (
    <button
      onClick={onToggle}
      title={`${info.name} • ${info.width}×${info.height}`}
      className="relative overflow-hidden rounded-md"
    >
      {src ? (
        <img
          src={src}
          alt=""
          className={`h-12 w-full object-cover ${selected ? '' : 'opacity-45'}`}
        />
      ) : (
        <div className="h-12 w-full bg-slate-800" />
      )}
      {selected ? (
        <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded bg-indigo-600 text-white">
          <Check size={11} />
        </span>
      ) : null}
    </button>
  )
}

/** Thumbnail 1 ảnh trong danh sách ghép ảnh. */
function CollageThumb({
  path,
  onRemove,
}: {
  path: string
  onRemove: () => void
}) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    editDataUrl(path, 160)
      .then((u) => {
        if (!cancelled) setSrc(u)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [path])
  return (
    <div className="relative overflow-hidden rounded-md" title={baseName(path)}>
      {src ? (
        <img src={src} alt="" className="aspect-square w-full object-cover" />
      ) : (
        <div className="aspect-square w-full bg-slate-800" />
      )}
      <button
        onClick={onRemove}
        title={tr('Bỏ ảnh này')}
        className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded bg-black/70 text-white hover:bg-red-600"
      >
        <X size={11} />
      </button>
    </div>
  )
}
