import { useEffect, useState } from 'react'
import {
  isValidFolderSlug,
  slugifyFolder,
  type StylePreset,
} from '../lib/styles'
import type { Topic } from '../lib/topics'
import {
  sizeDescription,
  sizeOptionLabel,
  sizeOptions,
} from '../lib/sizes'
import type { AgentId, AppSettings, DetectedNodesInfo } from '../types/ipc'

type Props = {
  agent: AgentId
  /** Trang Cài đặt đang hiển thị (App giữ cả 2 trang mounted) — mở lại thì làm mới khung log. */
  active?: boolean
}

export default function Settings({ agent, active }: Props) {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [detected, setDetected] = useState<DetectedNodesInfo | null>(null)
  const [detectError, setDetectError] = useState<string | null>(null)
  const [detecting, setDetecting] = useState(false)
  const [savedMsg, setSavedMsg] = useState<string | null>(null)
  // Bản nháp danh sách style (tính năng 7) — sửa ở đây, bấm Lưu mới ghi.
  const [stylesDraft, setStylesDraft] = useState<StylePreset[] | null>(null)
  const [stylesError, setStylesError] = useState<string | null>(null)
  const [stylesSavedMsg, setStylesSavedMsg] = useState<string | null>(null)
  // Bản nháp danh sách chủ đề (tính năng 8) — cùng cách làm với style.
  const [topicsDraft, setTopicsDraft] = useState<Topic[] | null>(null)
  const [topicsError, setTopicsError] = useState<string | null>(null)
  const [topicsSavedMsg, setTopicsSavedMsg] = useState<string | null>(null)

  useEffect(() => {
    window.electronAPI
      .getSettings()
      .then(setSettings)
      .catch(() => undefined)
  }, [])

  // Nạp bản nháp style 1 lần khi settings về (không reset khi đang sửa).
  useEffect(() => {
    if (settings && stylesDraft === null) setStylesDraft(settings.styles)
  }, [settings, stylesDraft])

  // Nạp bản nháp chủ đề 1 lần khi settings về.
  useEffect(() => {
    if (settings && topicsDraft === null) setTopicsDraft(settings.topics)
  }, [settings, topicsDraft])

  // --- Nhật ký bền vững (v0.1.2): file log xem lại từ Cài đặt ---
  const [logPath, setLogPath] = useState<string>('')
  const [logText, setLogText] = useState<string>('')
  const [logMsg, setLogMsg] = useState<string | null>(null)
  const refreshLog = async () => {
    try {
      const [p, t] = await Promise.all([
        window.electronAPI.getLogPath(),
        window.electronAPI.readLog(100),
      ])
      setLogPath(p)
      setLogText(t)
    } catch {
      // ignore
    }
  }
  useEffect(() => {
    void refreshLog()
  }, [])
  // Trang giữ mounted khi ẩn — mở lại Cài đặt thì làm mới khung log.
  useEffect(() => {
    if (active) void refreshLog()
  }, [active])

  const openLog = async () => {
    try {
      const r = await window.electronAPI.openLog()
      if (!r.ok) setLogMsg(`Mở file log thất bại: ${r.error ?? ''}`)
    } catch (e) {
      setLogMsg(
        `Mở file log thất bại: ${e instanceof Error ? e.message : String(e)}`
      )
    }
  }
  const clearLogView = async () => {
    try {
      await window.electronAPI.clearLog()
      setLogText('')
      setLogMsg('Đã xóa log')
      window.setTimeout(() => setLogMsg(null), 3000)
    } catch (e) {
      setLogMsg(
        `Xóa log thất bại: ${e instanceof Error ? e.message : String(e)}`
      )
    }
  }

  if (!settings) {
    return (
      <div className="p-6 text-sm text-slate-400">Đang tải cài đặt…</div>
    )
  }

  const set = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) =>
    setSettings((prev) => (prev ? { ...prev, [key]: value } : prev))

  // Kích thước mặc định (tính năng 6, sửa 30/11 tối): số MP 1–16.
  // defaultSize cũ là chuỗi 'full'/'draft' — quy ra số MP để hiển thị.
  const defaultSizeMp = (() => {
    const ds = settings.defaultSize as unknown
    return typeof ds === 'number' && Number.isFinite(ds)
      ? Math.round(ds)
      : ds === 'draft'
        ? 1
        : 16
  })()

  const save = async (override?: AppSettings) => {
    const toSave = override ?? settings
    if (!toSave) return
    try {
      const next = await window.electronAPI.updateSettings(toSave)
      setSettings(next)
      setSavedMsg('Đã lưu cài đặt')
      window.setTimeout(() => setSavedMsg(null), 3000)
    } catch (e) {
      setSavedMsg(
        `Lưu thất bại: ${e instanceof Error ? e.message : String(e)}`
      )
    }
  }

  // --- Quản lý Style (tính năng 7) ---
  const updateDraft = (index: number, patch: Partial<StylePreset>) => {
    setStylesDraft((prev) =>
      prev
        ? prev.map((p, i) => (i === index ? { ...p, ...patch } : p))
        : prev
    )
  }

  const addStyle = () => {
    setStylesDraft((prev) => [
      ...(prev ?? []),
      { name: '', folder: '', suffix: '', description: '' },
    ])
  }

  const saveStyles = async () => {
    const draft = stylesDraft ?? []
    const seen = new Set<string>()
    for (let i = 0; i < draft.length; i++) {
      const p = draft[i]
      if (!p.name.trim()) {
        setStylesError(`Style #${i + 1}: chưa nhập tên`)
        return
      }
      if (!isValidFolderSlug(p.folder)) {
        setStylesError(
          `Style "${p.name}": thư mục phải là slug [a-z0-9-], không dấu/khoảng trắng (vd realistic)`
        )
        return
      }
      if (seen.has(p.folder)) {
        setStylesError(`Thư mục "${p.folder}" bị trùng — mỗi style 1 thư mục riêng`)
        return
      }
      seen.add(p.folder)
    }
    setStylesError(null)
    const cleaned = draft.map((p) => ({
      name: p.name.trim(),
      folder: p.folder.trim(),
      suffix: p.suffix.trim(),
      description: p.description.trim(),
    }))
    await save({ ...settings, styles: cleaned })
    setStylesDraft(cleaned)
    setStylesSavedMsg('Đã lưu danh sách style')
    window.setTimeout(() => setStylesSavedMsg(null), 3000)
  }

  // --- Quản lý Chủ đề (tính năng 8) ---
  const updateTopicDraft = (index: number, patch: Partial<Topic>) => {
    setTopicsDraft((prev) =>
      prev ? prev.map((t, i) => (i === index ? { ...t, ...patch } : t)) : prev
    )
  }

  const addTopic = () => {
    setTopicsDraft((prev) => [...(prev ?? []), { name: '', description: '' }])
  }

  const saveTopics = async () => {
    const draft = topicsDraft ?? []
    const seen = new Set<string>()
    for (let i = 0; i < draft.length; i++) {
      const t = draft[i]
      if (!t.name.trim()) {
        setTopicsError(`Chủ đề #${i + 1}: chưa nhập tên`)
        return
      }
      if (seen.has(t.name.trim())) {
        setTopicsError(`Chủ đề "${t.name.trim()}" bị trùng tên`)
        return
      }
      seen.add(t.name.trim())
    }
    setTopicsError(null)
    const cleaned = draft.map((t) => ({
      name: t.name.trim(),
      description: t.description.trim(),
    }))
    await save({ ...settings, topics: cleaned })
    setTopicsDraft(cleaned)
    setTopicsSavedMsg('Đã lưu danh sách chủ đề')
    window.setTimeout(() => setTopicsSavedMsg(null), 3000)
  }

  const detect = async () => {
    setDetecting(true)
    setDetectError(null)
    setDetected(null)
    try {
      const d = await window.electronAPI.detectNodes()
      setDetected(d)
    } catch (e) {
      setDetectError(e instanceof Error ? e.message : String(e))
    } finally {
      setDetecting(false)
    }
  }

  const inputCls =
    'w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none'
  const labelCls = 'mb-1 block text-xs font-medium text-slate-400'

  return (
    <div className="mx-auto max-w-2xl overflow-y-auto p-6">
      <h1 className="mb-4 text-lg font-bold">Cài đặt</h1>

      <div className="mb-4">
        <label className={labelCls} htmlFor="comfyUrl">
          ComfyUI URL
        </label>
        <input
          id="comfyUrl"
          value={settings.comfyUrl}
          onChange={(e) => set('comfyUrl', e.target.value)}
          placeholder="http://127.0.0.1:8188"
          className={inputCls}
        />
        <p className="mt-1 text-[11px] text-slate-500">
          App nối ComfyUI đang chạy trên máy này. ComfyUI chưa chạy thì nút
          Tạo ảnh sẽ báo rõ.
        </p>
      </div>

      <div className="mb-4">
        <label className={labelCls} htmlFor="workflowPath">
          File workflow (.json)
        </label>
        <div className="flex gap-2">
          <input
            id="workflowPath"
            value={settings.workflowPath}
            onChange={(e) => set('workflowPath', e.target.value)}
            placeholder="Trống = dùng workflow v8 đi kèm app"
            className={inputCls}
          />
          <button
            onClick={() => {
              void window.electronAPI
                .selectWorkflow()
                .then((p) => {
                  if (p) set('workflowPath', p)
                })
                .catch(() => undefined)
            }}
            className="shrink-0 rounded-lg border border-slate-700 px-3 text-sm hover:bg-slate-800"
          >
            Chọn file…
          </button>
        </div>
        <p className="mt-1 text-[11px] text-slate-500">
          Mặc định: workflows/minimax_h3_image_8gb_vram_original.json đi kèm
          app (39 node, single-pass, không facepass).
        </p>
      </div>

      <div className="mb-4">
        <label className={labelCls} htmlFor="outputDir">
          Thư mục output của ComfyUI
        </label>
        <div className="flex gap-2">
          <input
            id="outputDir"
            value={settings.outputDir}
            onChange={(e) => set('outputDir', e.target.value)}
            placeholder="Vd: C:\ComfyUI\output — để mở thư mục / đưa file loại vào Recycle Bin"
            className={inputCls}
          />
          <button
            onClick={() => {
              void window.electronAPI
                .selectFolder()
                .then((p) => {
                  if (p) set('outputDir', p)
                })
                .catch(() => undefined)
            }}
            className="shrink-0 rounded-lg border border-slate-700 px-3 text-sm hover:bg-slate-800"
          >
            Chọn thư mục…
          </button>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls} htmlFor="aspectRatio">
            Tỉ lệ mặc định
          </label>
          <select
            id="aspectRatio"
            value={settings.aspectRatio}
            onChange={(e) => set('aspectRatio', e.target.value)}
            className={inputCls}
          >
            <option value="">(Theo workflow)</option>
            {[
              '16:9 (Widescreen)',
              '9:16 (Portrait Widescreen)',
              '1:1 (Square)',
              '3:4 (Portrait Standard)',
              '4:3 (Landscape Standard)',
            ].map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="defaultQuantity">
            Số lượng mặc định (batch)
          </label>
          <input
            id="defaultQuantity"
            type="number"
            min={1}
            max={40}
            value={settings.defaultQuantity}
            onChange={(e) =>
              set(
                'defaultQuantity',
                Math.max(1, Math.min(40, Number(e.target.value) || 1))
              )
            }
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls} htmlFor="defaultSize">
            Kích thước mặc định
          </label>
          <select
            id="defaultSize"
            value={defaultSizeMp}
            onChange={(e) => set('defaultSize', Number(e.target.value))}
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
              defaultSizeMp,
              detected?.sizeDraftMp,
              detected?.sizeFullMp,
              settings.aspectRatio
            )}
          </p>
        </div>
      </div>

      <div className="mb-4 flex items-center gap-2">
        <input
          id="freeAfterEach"
          type="checkbox"
          checked={settings.freeAfterEachImage}
          onChange={(e) => set('freeAfterEachImage', e.target.checked)}
          className="h-4 w-4 accent-indigo-600"
        />
        <label htmlFor="freeAfterEach" className="text-sm">
          Giải phóng VRAM sau mỗi ảnh
        </label>
      </div>
      <p className="-mt-2 mb-4 text-[11px] text-slate-500">
        Mặc định app chỉ giải phóng VRAM trước và sau mỗi batch. Chỉ bật mục
        này khi VRAM căng — vì mỗi lần giải phóng là lần sau model phải load
        lại từ đầu (chậm hơn).
      </p>

      <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
        <h2 className="mb-1 text-sm font-semibold">Kiểm tra workflow</h2>
        <p className="mb-2 text-xs text-slate-400">
          Đọc file workflow + hỏi ComfyUI để biết app tìm thấy các node
          Prompt / Seed / Picture 1 / Tỉ lệ chưa.
        </p>
        <button
          onClick={() => void detect()}
          disabled={detecting}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {detecting ? 'Đang kiểm tra…' : 'Kiểm tra node'}
        </button>
        {detectError ? (
          <p className="mt-2 text-xs text-red-400">{detectError}</p>
        ) : null}
        {detected ? (
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">File workflow</dt>
              <dd>{detected.workflowTitle}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Số node</dt>
              <dd>{detected.nodeCount}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Node Prompt</dt>
              <dd>
                {detected.promptNodeId != null
                  ? `id ${detected.promptNodeId}`
                  : 'không tìm thấy'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Node Seed</dt>
              <dd>
                {detected.seedNodeId != null
                  ? `id ${detected.seedNodeId}`
                  : 'không tìm thấy'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Node Picture 1</dt>
              <dd>
                {detected.picture1NodeId != null
                  ? `id ${detected.picture1NodeId}`
                  : 'không tìm thấy'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Slot Picture 1–10</dt>
              <dd className="text-right text-xs">
                {detected.pictureSlots && detected.pictureSlots.length > 0
                  ? detected.pictureSlots
                      .map((s) => `#${s.slot}: id ${s.nodeId}`)
                      .join(', ')
                  : 'không tìm thấy'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Node Tỉ lệ</dt>
              <dd>
                {detected.aspectNodeId != null
                  ? `id ${detected.aspectNodeId}`
                  : 'không tìm thấy'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Node Kích thước (16 MP)</dt>
              <dd>
                {detected.sizeNodeId != null
                  ? `id ${detected.sizeNodeId}`
                  : 'không tìm thấy'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Node SaveImage (prefix)</dt>
              <dd>
                {detected.saveImageNodeId != null
                  ? `id ${detected.saveImageNodeId}`
                  : 'không tìm thấy'}
              </dd>
            </div>
            {detected.aspectOptions ? (
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Tỉ lệ có sẵn</dt>
                <dd className="text-right text-xs">
                  {detected.aspectOptions.join(', ')}
                </dd>
              </div>
            ) : null}
          </dl>
        ) : null}
      </div>

      <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
        <h2 className="mb-1 text-sm font-semibold">Agent</h2>
        <p className="text-sm text-slate-300">
          Agent đang chọn: <strong>{agent === 'gemini' ? 'Gemini' : 'Off'}</strong>
          {' '}(đổi ở nút trên header)
        </p>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          v0.1 chỉ có Off / Gemini. Danh sách agent + nhập API key + thêm
          agent mới sẽ làm sau ở đây. Khi chưa có API key, checkbox AI và nút
          sao chỉ ghép prompt theo mẫu cố định / báo rõ chưa có key — không
          gọi AI thật. Về sau agent còn có thể render ảnh qua API thay cho
          local (cần model tạo ảnh) khi không tiện PC.
        </p>
      </div>

      <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
        <h2 className="mb-1 text-sm font-semibold">
          Style — preset prompt + thư mục lưu ảnh
        </h2>
        <p className="text-xs leading-relaxed text-slate-400">
          Mỗi style có tên hiển thị, thư mục (slug), hậu tố prompt và mô tả
          bằng tiếng Việt (agent đọc mô tả để viết prompt đúng chất style).
          Ảnh submit mới lưu vào h3_image/&lt;thư-mục&gt;/&lt;thư-mục&gt;_
          &lt;chủ-đề&gt;_00001_.png (thư mục style tạo khi submit lần đầu, đã
          có thì lưu vào đấy). Ảnh đã tạo trước đó vẫn nằm thư mục cũ, không
          dời theo; đổi style trong viewer chỉ đổi tag, không dời file.
        </p>
        {stylesDraft?.map((p, i) => (
          <div
            key={i}
            className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-slate-800 bg-slate-950 p-3"
          >
            <input
              value={p.name}
              onChange={(e) => {
                const v = e.target.value
                updateDraft(i, {
                  name: v,
                  // Gợi ý slug từ tên khi thư mục còn trống.
                  folder:
                    p.folder === '' ? slugifyFolder(v) : p.folder,
                })
              }}
              placeholder="Tên style (vd Realistic)"
              className={inputCls}
            />
            <input
              value={p.folder}
              onChange={(e) => updateDraft(i, { folder: e.target.value })}
              placeholder="thư mục (vd realistic)"
              className={inputCls}
            />
            <input
              value={p.suffix}
              onChange={(e) => updateDraft(i, { suffix: e.target.value })}
              placeholder="Hậu tố prompt (để trống = không gắn gì)"
              className={`${inputCls} col-span-2`}
            />
            <textarea
              value={p.description}
              onChange={(e) =>
                updateDraft(i, { description: e.target.value })
              }
              rows={2}
              placeholder="Mô tả style bằng tiếng Việt — agent đọc để viết prompt đúng chất style"
              className={`${inputCls} col-span-2 resize-y`}
            />
            <p className="col-span-2 text-[11px] text-slate-500">
              Ảnh style này sẽ lưu vào h3_image/{p.folder || '…'}/
              (tên file {p.folder || '…'}
              _&lt;chủ-đề&gt;_00001_.png…)
            </p>
          </div>
        ))}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            onClick={addStyle}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800"
          >
            + Thêm style
          </button>
          <button
            onClick={() => void saveStyles()}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Lưu danh sách style
          </button>
          {stylesSavedMsg ? (
            <span className="text-sm text-emerald-400">{stylesSavedMsg}</span>
          ) : null}
        </div>
        {stylesError ? (
          <p className="mt-2 text-xs text-red-400">{stylesError}</p>
        ) : null}
      </div>

      <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
        <h2 className="mb-1 text-sm font-semibold">
          Chủ đề — thể loại ảnh cho agent
        </h2>
        <p className="text-xs leading-relaxed text-slate-400">
          Mỗi chủ đề có tên và mô tả bằng tiếng Việt (agent đọc mô tả chủ đề
          cùng với mô tả style để viết prompt đúng loại ảnh). Chủ đề không đổi
          thư mục lưu ảnh và không gắn hậu tố prompt. Khác với ô &ldquo;Chủ đề
          chung&rdquo; của batch (text tự do).
        </p>
        {topicsDraft?.map((t, i) => (
          <div
            key={i}
            className="mt-3 grid grid-cols-1 gap-2 rounded-lg border border-slate-800 bg-slate-950 p-3"
          >
            <input
              value={t.name}
              onChange={(e) => updateTopicDraft(i, { name: e.target.value })}
              placeholder="Tên chủ đề (vd Chân dung)"
              className={inputCls}
            />
            <textarea
              value={t.description}
              onChange={(e) =>
                updateTopicDraft(i, { description: e.target.value })
              }
              rows={2}
              placeholder="Mô tả chủ đề bằng tiếng Việt — agent đọc để viết prompt đúng loại ảnh"
              className={`${inputCls} resize-y`}
            />
          </div>
        ))}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            onClick={addTopic}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800"
          >
            + Thêm chủ đề
          </button>
          <button
            onClick={() => void saveTopics()}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Lưu danh sách chủ đề
          </button>
          {topicsSavedMsg ? (
            <span className="text-sm text-emerald-400">{topicsSavedMsg}</span>
          ) : null}
        </div>
        {topicsError ? (
          <p className="mt-2 text-xs text-red-400">{topicsError}</p>
        ) : null}
      </div>

      <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
        <h2 className="mb-1 text-sm font-semibold">Nhật ký (log)</h2>
        <p className="mb-2 text-xs leading-relaxed text-slate-400">
          App ghi lại quá trình chạy (khởi động, submit, job xong/lỗi, giải
          phóng VRAM, lỗi ComfyUI đầy đủ) vào file log — để xem lại khi lỗi
          toast ẩn quá nhanh.
        </p>
        <p className="mb-2 break-all text-xs text-slate-400">
          {logPath || 'Đang tải…'}
        </p>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <button
            onClick={() => void openLog()}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800"
          >
            Mở file log
          </button>
          <button
            onClick={() => void refreshLog()}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800"
          >
            Làm mới
          </button>
          <button
            onClick={() => void clearLogView()}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800"
          >
            Xóa log
          </button>
          {logMsg ? (
            <span className="text-sm text-emerald-400">{logMsg}</span>
          ) : null}
        </div>
        <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-300">
          {logText || 'Chưa có log.'}
        </pre>
      </div>

      <button
        onClick={() => void save()}
        className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
      >
        Lưu cài đặt
      </button>
      {savedMsg ? (
        <span className="ml-3 text-sm text-emerald-400">{savedMsg}</span>
      ) : null}
    </div>
  )
}
