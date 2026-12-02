import { tf, tr } from '../lib/i18n'
import { useEffect, useState } from 'react'
import {
  Eye,
  EyeOff,
  Image,
  Info,
  KeyRound,
  ScrollText,
  SlidersHorizontal,
  Wand2,
} from 'lucide-react'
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
import type {
  AgentConfig,
  AgentId,
  AppSettings,
  DetectedNodesInfo,
} from '../types/ipc'

type Props = {
  agent: AgentId
  /** Trang Cài đặt đang hiển thị (App giữ cả 2 trang mounted) — mở lại thì làm mới khung log. */
  active?: boolean
}

export default function Settings({ agent, active }: Props) {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [detected, setDetected] = useState<DetectedNodesInfo | null>(null)
  // Danh sách file LoRA ComfyUI có (dropdown Realism ở Output setting).
  const [loraOptions, setLoraOptions] = useState<string[]>([])
  const refreshLoras = async () => {
    try {
      setLoraOptions(await window.electronAPI.listLoras())
    } catch {
      setLoraOptions([])
    }
  }
  useEffect(() => {
    void refreshLoras()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Kho ảnh close-up: thư mục + số ảnh (mục Output setting).
  const [poolInfo, setPoolInfo] = useState<{
    dir: string
    files: string[]
  } | null>(null)
  const refreshPool = async () => {
    try {
      setPoolInfo(await window.electronAPI.closeupPoolInfo())
    } catch {
      setPoolInfo(null)
    }
  }
  useEffect(() => {
    void refreshPool()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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

  // --- Cài đặt 2 cột (v0.1.28): menu trái + nội dung phải ---
  type SettingsSection =
    | 'api'
    | 'general'
    | 'output'
    | 'edit'
    | 'log'
    | 'about'
  const [section, setSection] = useState<SettingsSection>('api')
  // Vào mục Output setting thì đọc lại kho close-up (thư mục/số ảnh có
  // thể vừa đổi ở nơi khác).
  useEffect(() => {
    if (section === 'output') void refreshPool()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section])
  // Phiên bản app (mục About).
  const [appVersion, setAppVersion] = useState<string>('')
  useEffect(() => {
    window.electronAPI
      .getAppInfo()
      .then((i) => setAppVersion(i.version))
      .catch(() => undefined)
  }, [])

  // --- Quản lý Agent (mục API, v0.1.30): form nhập Agent name + URL API +
  // API Key; danh sách agent đã nhập key; nút Kiểm tra API. Thêm/sửa/xóa
  // lưu ngay vào settings (không chờ nút "Lưu cài đặt" ở chân trang).
  // URL API mặc định khi thêm agent mới (Gemini).
  const DEFAULT_AGENT_API_URL =
    'https://generativelanguage.googleapis.com/v1beta'
  // Model text mặc định để soạn prompt (v0.1.33) — phải khớp với
  // DEFAULT_AGENT_MODEL bên main (electron/main/settings.ts); main dùng
  // model trong agent, trống thì về mặc định này.
  const DEFAULT_AGENT_MODEL = 'gemini-3.8-flash'
  const [agentsDraft, setAgentsDraft] = useState<AgentConfig[] | null>(null)
  const [agentForm, setAgentForm] = useState<{
    id: string | null
    name: string
    apiUrl: string
    apiKey: string
    model: string
  }>({ id: null, name: '', apiUrl: DEFAULT_AGENT_API_URL, apiKey: '', model: DEFAULT_AGENT_MODEL })
  const [agentFormError, setAgentFormError] = useState<string | null>(null)
  const [agentFormMsg, setAgentFormMsg] = useState<string | null>(null)
  const [showAgentKey, setShowAgentKey] = useState(false)
  // Kiểm tra API: id agent đang gọi + kết quả (hiện ngay dưới agent đó).
  const [testingAgentId, setTestingAgentId] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<{
    id: string
    ok: boolean
    text: string
  } | null>(null)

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

  // Nạp bản nháp danh sách agent 1 lần khi settings về.
  useEffect(() => {
    if (settings && agentsDraft === null) setAgentsDraft(settings.agents ?? [])
  }, [settings, agentsDraft])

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
      if (!r.ok) setLogMsg(tf('Mở file log thất bại: {0}', r.error ?? ''))
    } catch (e) {
      setLogMsg(
        tf('Mở file log thất bại: {0}', e instanceof Error ? e.message : String(e))
      )
    }
  }
  const clearLogView = async () => {
    try {
      await window.electronAPI.clearLog()
      setLogText('')
      setLogMsg(tr('Đã xóa log'))
      window.setTimeout(() => setLogMsg(null), 3000)
    } catch (e) {
      setLogMsg(
        tf('Xóa log thất bại: {0}', e instanceof Error ? e.message : String(e))
      )
    }
  }

  if (!settings) {
    return (
      <div className="p-6 text-sm text-slate-400">{tr('Đang tải cài đặt…')}</div>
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
      setSavedMsg(tr('Đã lưu cài đặt'))
      window.setTimeout(() => setSavedMsg(null), 3000)
    } catch (e) {
      setSavedMsg(
        tf('Lưu thất bại: {0}', e instanceof Error ? e.message : String(e))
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
        setStylesError(tf('Style #{0}: chưa nhập tên', i + 1))
        return
      }
      if (!isValidFolderSlug(p.folder)) {
        setStylesError(
          tf('Style "{0}": thư mục phải là slug [a-z0-9-], không dấu/khoảng trắng (vd realistic)', p.name)
        )
        return
      }
      if (seen.has(p.folder)) {
        setStylesError(tf('Thư mục "{0}" bị trùng — mỗi style 1 thư mục riêng', p.folder))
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
    setStylesSavedMsg(tr('Đã lưu danh sách style'))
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
        setTopicsError(tf('Chủ đề #{0}: chưa nhập tên', i + 1))
        return
      }
      if (seen.has(t.name.trim())) {
        setTopicsError(tf('Chủ đề "{0}" bị trùng tên', t.name.trim()))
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
    setTopicsSavedMsg(tr('Đã lưu danh sách chủ đề'))
    window.setTimeout(() => setTopicsSavedMsg(null), 3000)
  }

  // --- Quản lý Agent (mục API, v0.1.30) ---
  const resetAgentForm = () => {
    setAgentForm({
      id: null,
      name: '',
      apiUrl: DEFAULT_AGENT_API_URL,
      apiKey: '',
      model: DEFAULT_AGENT_MODEL,
    })
    setAgentFormError(null)
  }

  const saveAgent = async () => {
    const name = agentForm.name.trim()
    if (!name) {
      setAgentFormError(tr('Chưa nhập tên agent'))
      return
    }
    if (!agentForm.apiKey.trim()) {
      setAgentFormError(tr('Chưa nhập API Key'))
      return
    }
    const list = agentsDraft ?? []
    if (
      list.some(
        (a) =>
          a.name.trim().toLowerCase() === name.toLowerCase() &&
          a.id !== agentForm.id
      )
    ) {
      setAgentFormError(tf('Agent "{0}" đã có — mỗi agent 1 tên riêng', name))
      return
    }
    const entry: AgentConfig = {
      id:
        agentForm.id ??
        `agent-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      name,
      apiUrl: agentForm.apiUrl.trim(),
      apiKey: agentForm.apiKey.trim(),
      model: agentForm.model.trim() || DEFAULT_AGENT_MODEL,
    }
    const next = agentForm.id
      ? list.map((a) => (a.id === agentForm.id ? entry : a))
      : [...list, entry]
    setAgentFormError(null)
    await save({ ...settings, agents: next })
    setAgentsDraft(next)
    setAgentFormMsg(
      agentForm.id ? tr('Đã lưu agent') : tr('Đã thêm agent — chọn ở menu agent trên header')
    )
    window.setTimeout(() => setAgentFormMsg(null), 4000)
    resetAgentForm()
  }

  const startEditAgent = (a: AgentConfig) => {
    setAgentForm({
      id: a.id,
      name: a.name,
      apiUrl: a.apiUrl,
      apiKey: a.apiKey,
      model: a.model ?? DEFAULT_AGENT_MODEL,
    })
    setAgentFormError(null)
    setTestResult(null)
  }

  const deleteAgent = async (id: string) => {
    const next = (agentsDraft ?? []).filter((a) => a.id !== id)
    const patch: Partial<AppSettings> = { agents: next }
    // Agent đang chọn bị xóa thì về Off.
    if (settings.agent === id) patch.agent = 'off'
    await save({ ...settings, ...patch })
    setAgentsDraft(next)
    if (agentForm.id === id) resetAgentForm()
    setTestResult((prev) => (prev?.id === id ? null : prev))
  }

  const testAgent = async (a: AgentConfig) => {
    setTestingAgentId(a.id)
    setTestResult(null)
    try {
      const r = await window.electronAPI.testApi({
        apiUrl: a.apiUrl,
        apiKey: a.apiKey,
      })
      setTestResult({
        id: a.id,
        ok: r.ok,
        text: r.ok
          ? tf('API đúng — tìm thấy {0} model', r.models ?? 0)
          : tf('API lỗi: {0}', r.error ?? tr('không rõ nguyên nhân')),
      })
    } catch (e) {
      setTestResult({
        id: a.id,
        ok: false,
        text: tf('Kiểm tra thất bại: {0}', e instanceof Error ? e.message : String(e)),
      })
    } finally {
      setTestingAgentId(null)
    }
  }

  // Tên agent đang chọn (hiện trong mục API).
  const selectedAgentName =
    agent === 'off'
      ? 'Off'
      : (agentsDraft ?? []).find((a) => a.id === agent)?.name ?? agent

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

  // Menu Cài đặt (v0.1.28): 2 cột — menu trái, nội dung phải.
  const menuItems: { id: SettingsSection; label: string; icon: typeof KeyRound }[] = [
    { id: 'api', label: 'API', icon: KeyRound },
    { id: 'general', label: 'General', icon: SlidersHorizontal },
    { id: 'output', label: 'Output setting', icon: Image },
    { id: 'edit', label: tr('Sửa ảnh'), icon: Wand2 },
    { id: 'log', label: tr('Nhật ký (log)'), icon: ScrollText },
    { id: 'about', label: 'About', icon: Info },
  ]

  // Token còn lại = giới hạn - đã dùng (giới hạn 0 = chưa đặt giới hạn).
  const apiTokensRemaining =
    settings.apiTokensLimit > 0
      ? Math.max(0, settings.apiTokensLimit - settings.apiTokensUsed)
      : null

  // Mở link https:// bằng trình duyệt ngoài (nút Nâng cấp / Lấy API key).
  const openUpgrade = (url: string) => {
    void window.electronAPI.openExternal(url).catch(() => undefined)
  }

  return (
    <div className="flex h-full">
      {/* Menu trái */}
      <nav className="w-48 shrink-0 border-r border-slate-800 p-3">
        <h1 className="mb-3 px-2 text-base font-bold">{tr('Cài đặt')}</h1>
        {menuItems.map((m) => {
          const Icon = m.icon
          const isActive = section === m.id
          return (
            <button
              key={m.id}
              onClick={() => setSection(m.id)}
              className={`mb-1 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm ${
                isActive
                  ? 'bg-slate-800 font-semibold text-slate-100'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              <Icon size={15} />
              {m.label}
            </button>
          )
        })}
      </nav>

      {/* Nội dung phải */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto p-6">
          {/* --- Mục API --- */}
          {section === 'api' && (
            <div className="mx-auto max-w-2xl">
              <h2 className="mb-4 text-lg font-bold">API</h2>

              <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
                <h3 className="mb-1 text-sm font-semibold">Status</h3>
                <p className="mb-3 text-xs leading-relaxed text-slate-400">
                  {tr('Số token API đã dùng / còn lại. App chưa gọi API nên chưa có số liệu — số liệu sẽ hiện sau khi agent dùng API key ở dưới.')}
                </p>
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-400">{tr('Token đã dùng')}</dt>
                    <dd>{settings.apiTokensUsed.toLocaleString()}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-400">{tr('Token còn lại')}</dt>
                    <dd>
                      {apiTokensRemaining != null
                        ? apiTokensRemaining.toLocaleString()
                        : '—'}
                    </dd>
                  </div>
                </dl>
                <div className="mt-3">
                  <label className={labelCls} htmlFor="apiTokensLimit">
                    {tr('Giới hạn token (0 = không đặt giới hạn)')}
                  </label>
                  <input
                    id="apiTokensLimit"
                    type="number"
                    min={0}
                    value={settings.apiTokensLimit}
                    onChange={(e) =>
                      set(
                        'apiTokensLimit',
                        Math.max(0, Number(e.target.value) || 0)
                      )
                    }
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
                <h3 className="mb-1 text-sm font-semibold">API Key</h3>
                <p className="mb-3 text-xs leading-relaxed text-slate-400">
                  {tr('Agent đang chọn:')}{' '}
                  <strong>{selectedAgentName}</strong> {tr('(đổi ở menu agent trên header — menu chỉ liệt kê agent đã nhập key). Nhập tên, URL và API key của agent để agent soạn prompt bằng AI thật thay cho mẫu cố định. Key chỉ lưu trên máy này (file settings.json).')}
                </p>

                {/* Danh sách agent đã nhập key */}
                {(agentsDraft ?? []).length === 0 ? (
                  <p className="mb-3 text-xs text-slate-500">
                    {tr('Chưa có agent nào — nhập tên, URL và API key ở dưới để thêm.')}
                  </p>
                ) : (
                  (agentsDraft ?? []).map((a) => (
                    <div
                      key={a.id}
                      className="mb-2 rounded-lg border border-slate-800 bg-slate-950 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">
                          {a.name}
                          {agent === a.id ? (
                            <span className="ml-2 text-xs text-emerald-400">
                              {tr('đang chọn')}
                            </span>
                          ) : null}
                        </span>
                        <span className="text-xs text-slate-500">
                          key: ••••••••
                        </span>
                      </div>
                      <p className="mt-1 break-all text-[11px] text-slate-500">
                        {a.apiUrl || tr('(chưa nhập URL)')}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => void testAgent(a)}
                          disabled={testingAgentId === a.id}
                          className="rounded-lg border border-slate-700 px-3 py-1 text-xs hover:bg-slate-800 disabled:opacity-50"
                        >
                          {testingAgentId === a.id
                            ? tr('Đang kiểm tra…')
                            : tr('Kiểm tra API')}
                        </button>
                        <button
                          onClick={() => startEditAgent(a)}
                          className="rounded-lg border border-slate-700 px-3 py-1 text-xs hover:bg-slate-800"
                        >
                          {tr('Sửa')}
                        </button>
                        <button
                          onClick={() => void deleteAgent(a.id)}
                          className="rounded-lg border border-slate-700 px-3 py-1 text-xs text-red-300 hover:bg-slate-800"
                        >
                          {tr('Xóa')}
                        </button>
                      </div>
                      {testResult?.id === a.id ? (
                        <p
                          className={`mt-2 text-xs ${
                            testResult.ok
                              ? 'text-emerald-400'
                              : 'text-red-400'
                          }`}
                        >
                          {testResult.text}
                        </p>
                      ) : null}
                    </div>
                  ))
                )}

                {/* Form nhập Agent name + URL API + API Key */}
                <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <p className="mb-2 text-xs font-semibold text-slate-300">
                    {agentForm.id ? tr('Sửa agent') : tr('Thêm agent mới')}
                  </p>
                  <div className="mb-2">
                    <label className={labelCls} htmlFor="agentName">
                      Agent name
                    </label>
                    <input
                      id="agentName"
                      value={agentForm.name}
                      onChange={(e) =>
                        setAgentForm((f) => ({ ...f, name: e.target.value }))
                      }
                      placeholder={tr('Vd: Gemini')}
                      className={inputCls}
                    />
                  </div>
                  <div className="mb-2">
                    <label className={labelCls} htmlFor="agentApiUrl">
                      URL API
                    </label>
                    <input
                      id="agentApiUrl"
                      value={agentForm.apiUrl}
                      onChange={(e) =>
                        setAgentForm((f) => ({ ...f, apiUrl: e.target.value }))
                      }
                      placeholder="https://generativelanguage.googleapis.com/v1beta"
                      className={inputCls}
                    />
                  </div>
                  <div className="mb-2">
                    <label className={labelCls} htmlFor="agentModel">
                      Model
                    </label>
                    <input
                      id="agentModel"
                      value={agentForm.model}
                      onChange={(e) =>
                        setAgentForm((f) => ({ ...f, model: e.target.value }))
                      }
                      placeholder="gemini-3.8-flash"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="agentApiKey">
                      API Key
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="agentApiKey"
                        type={showAgentKey ? 'text' : 'password'}
                        value={agentForm.apiKey}
                        onChange={(e) =>
                          setAgentForm((f) => ({
                            ...f,
                            apiKey: e.target.value,
                          }))
                        }
                        placeholder={tr('Dán API key vào đây')}
                        className={inputCls}
                      />
                      <button
                        onClick={() => setShowAgentKey((v) => !v)}
                        title={showAgentKey ? tr('Ẩn API key') : tr('Hiện API key')}
                        className="shrink-0 rounded-lg border border-slate-700 px-3 hover:bg-slate-800"
                      >
                        {showAgentKey ? (
                          <EyeOff size={16} />
                        ) : (
                          <Eye size={16} />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => void saveAgent()}
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-500"
                    >
                      {agentForm.id ? tr('Lưu agent') : tr('+ Thêm agent')}
                    </button>
                    {agentForm.id ? (
                      <button
                        onClick={resetAgentForm}
                        className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800"
                      >
                        {tr('Hủy')}
                      </button>
                    ) : null}
                    {agentFormMsg ? (
                      <span className="text-sm text-emerald-400">
                        {agentFormMsg}
                      </span>
                    ) : null}
                  </div>
                  {agentFormError ? (
                    <p className="mt-2 text-xs text-red-400">
                      {agentFormError}
                    </p>
                  ) : null}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    onClick={() =>
                      openUpgrade('https://aistudio.google.com/apikey')
                    }
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800"
                  >
                    {tr('Lấy API key')}
                  </button>
                  <button
                    onClick={() =>
                      openUpgrade(
                        'https://ai.google.dev/gemini-api/docs/billing'
                      )
                    }
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-500"
                  >
                    Upgrade
                  </button>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-400">
                  Nút tr('Kiểm tra API') gọi thử {`{URL}/models?key=...`} (Gemini)
                  để biết key/URL đã đúng chưa — đúng thì báo số model tìm
                  thấy, sai thì báo lỗi của Google. Nút AI soạn prompt (✨) gọi
                  Gemini thật bằng key và model của agent đang chọn (mặc định
                  gemini-2.5-flash) để viết prompt — cần chọn agent ở header.
                  Về sau agent còn có thể render ảnh qua API thay cho local
                  (cần model tạo ảnh) khi không tiện PC.
                </p>
              </div>
            </div>
          )}

          {/* --- Mục General --- */}
          {section === 'general' && (
            <div className="mx-auto max-w-2xl">
              <h2 className="mb-4 text-lg font-bold">General</h2>

              <h3 className="mb-2 text-sm font-semibold text-slate-300">
                System
              </h3>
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
                  {tr('App nối ComfyUI đang chạy trên máy này. ComfyUI chưa chạy thì nút Tạo ảnh sẽ báo rõ.')}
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
                    placeholder={tr('Trống = dùng workflow v8 đi kèm app')}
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
                    {tr('Chọn file…')}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {tr('Mặc định: workflows/minimax_h3_image_8gb_vram_original.json đi kèm app (39 node, single-pass, không facepass).')}
                </p>
              </div>

              <div className="mb-4">
                <label className={labelCls} htmlFor="outputDir">
                  {tr('Thư mục output của ComfyUI')}
                </label>
                <div className="flex gap-2">
                  <input
                    id="outputDir"
                    value={settings.outputDir}
                    onChange={(e) => set('outputDir', e.target.value)}
                    placeholder={tr('Vd: C:\\ComfyUI\\output — để mở thư mục / đưa file loại vào Recycle Bin')}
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
                    {tr('Chọn thư mục…')}
                  </button>
                </div>
              </div>

              <div className="mb-4 flex items-center gap-2">
                <input
                  id="freeAfterEach"
                  type="checkbox"
                  checked={settings.freeAfterEachImage}
                  onChange={(e) =>
                    set('freeAfterEachImage', e.target.checked)
                  }
                  className="h-4 w-4 accent-indigo-600"
                />
                <label htmlFor="freeAfterEach" className="text-sm">
                  {tr('Giải phóng VRAM sau mỗi ảnh')}
                </label>
              </div>
              <p className="-mt-2 mb-4 text-[11px] text-slate-500">
                {tr('Mặc định app chỉ giải phóng VRAM trước và sau mỗi batch. Chỉ bật mục này khi VRAM căng — vì mỗi lần giải phóng là lần sau model phải load lại từ đầu (chậm hơn).')}
              </p>

              <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
                <h3 className="mb-1 text-sm font-semibold">
                  {tr('Kiểm tra workflow')}
                </h3>
                <p className="mb-2 text-xs text-slate-400">
                  {tr('Đọc file workflow + hỏi ComfyUI để biết app tìm thấy các node Prompt / Seed / Picture 1 / Tỉ lệ chưa.')}
                </p>
                <button
                  onClick={() => void detect()}
                  disabled={detecting}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {detecting ? tr('Đang kiểm tra…') : tr('Kiểm tra node')}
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
                      <dt className="text-slate-400">{tr('Số node')}</dt>
                      <dd>{detected.nodeCount}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">Node Prompt</dt>
                      <dd>
                        {detected.promptNodeId != null
                          ? `id ${detected.promptNodeId}`
                          : tr('không tìm thấy')}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">Node Seed</dt>
                      <dd>
                        {detected.seedNodeId != null
                          ? `id ${detected.seedNodeId}`
                          : tr('không tìm thấy')}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">Node Picture 1</dt>
                      <dd>
                        {detected.picture1NodeId != null
                          ? `id ${detected.picture1NodeId}`
                          : tr('không tìm thấy')}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">Slot Picture 1–10</dt>
                      <dd className="text-right text-xs">
                        {detected.pictureSlots &&
                        detected.pictureSlots.length > 0
                          ? detected.pictureSlots
                              .map((s) => `#${s.slot}: id ${s.nodeId}`)
                              .join(', ')
                          : tr('không tìm thấy')}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">{tr('Node Tỉ lệ')}</dt>
                      <dd>
                        {detected.aspectNodeId != null
                          ? `id ${detected.aspectNodeId}`
                          : tr('không tìm thấy')}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">
                        {tr('Node Kích thước (16 MP)')}
                      </dt>
                      <dd>
                        {detected.sizeNodeId != null
                          ? `id ${detected.sizeNodeId}`
                          : tr('không tìm thấy')}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">
                        Node SaveImage (prefix)
                      </dt>
                      <dd>
                        {detected.saveImageNodeId != null
                          ? `id ${detected.saveImageNodeId}`
                          : tr('không tìm thấy')}
                      </dd>
                    </div>
                    {detected.aspectOptions ? (
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-400">{tr('Tỉ lệ có sẵn')}</dt>
                        <dd className="text-right text-xs">
                          {detected.aspectOptions.join(', ')}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                ) : null}
              </div>

              <h3 className="mb-2 text-sm font-semibold text-slate-300">
                Language
              </h3>
              <div className="mb-4">
                <label className={labelCls} htmlFor="language">
                  {tr('Ngôn ngữ giao diện')}
                </label>
                <select
                  id="language"
                  value={settings.language}
                  onChange={(e) =>
                    set('language', e.target.value as 'vi' | 'en')
                  }
                  className={inputCls}
                >
                  <option value="vi">{tr('Tiếng Việt')}</option>
                  <option value="en">{tr('Tiếng Anh')}</option>
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  {settings.language === 'en'
                    ? 'Interface language applies immediately after saving. Some detailed messages may still show in Vietnamese.'
                    : tr('Ngôn ngữ áp dụng ngay sau khi lưu. Một số thông báo chi tiết vẫn có thể hiển thị tiếng Việt.')}
                </p>
              </div>

              <h3 className="mb-2 text-sm font-semibold text-slate-300">
                Appearance
              </h3>
              <div className="mb-4">
                <label className={labelCls} htmlFor="appearance">
                  {tr('Màu giao diện')}
                </label>
                <select
                  id="appearance"
                  value={settings.appearance}
                  onChange={(e) =>
                    set('appearance', e.target.value as 'dark' | 'light')
                  }
                  className={inputCls}
                >
                  <option value="dark">{tr('Tối')}</option>
                  <option value="light">{tr('Sáng')}</option>
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  {tr('Giao diện sáng sẽ áp dụng ở bản sau — hiện app dùng giao diện tối.')}
                </p>
              </div>
            </div>
          )}

          {/* --- Mục Output setting --- */}
          {section === 'output' && (
            <div className="mx-auto max-w-2xl">
              <h2 className="mb-4 text-lg font-bold">Output setting</h2>

              <div className="mb-4 grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls} htmlFor="aspectRatio">
                    {tr('Tỉ lệ mặc định')}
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
                    {tr('Số lượng mặc định (batch)')}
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
                    {tr('Kích thước mặc định')}
                  </label>
                  <select
                    id="defaultSize"
                    value={defaultSizeMp}
                    onChange={(e) =>
                      set('defaultSize', Number(e.target.value))
                    }
                    className={inputCls}
                  >
                    {sizeOptions(
                      detected?.sizeDraftMp,
                      detected?.sizeFullMp
                    ).map((mp) => (
                      <option key={mp} value={mp}>
                        {sizeOptionLabel(
                          mp,
                          detected?.sizeDraftMp,
                          detected?.sizeFullMp
                        )}
                      </option>
                    ))}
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

              <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
                <h3 className="mb-1 text-sm font-semibold">Realism</h3>
                <p className="text-xs leading-relaxed text-slate-400">
                  {tr('LoRA da mặt thật. Bật thì mỗi ảnh tự gắn LoRA + trigger "Facial Realism: ". Chỉnh nhanh ở form Xưởng tạo ảnh.')}
                </p>
                <div className="mt-3 flex items-center gap-3">
                  <button
                    id="realism-toggle"
                    onClick={() =>
                      set('realismEnabled', !settings.realismEnabled)
                    }
                    className={`rounded-lg border px-3 py-2 text-sm ${
                      settings.realismEnabled
                        ? 'border-emerald-600 bg-emerald-900/40 text-emerald-200'
                        : 'border-slate-700 text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    {settings.realismEnabled ? tr('Bật') : tr('Tắt')}
                  </button>
                  <input
                    id="realism-strength"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.realismStrength}
                    disabled={!settings.realismEnabled}
                    onChange={(e) =>
                      set('realismStrength', Number(e.target.value))
                    }
                    className="flex-1 accent-emerald-500 disabled:opacity-40"
                  />
                  <span className="w-10 text-right text-sm text-slate-200">
                    {settings.realismStrength.toFixed(2)}
                  </span>
                </div>
                <div className="mt-3 flex items-end gap-2">
                  <div className="flex-1">
                    <label className={labelCls} htmlFor="realismLora">
                      File LoRA
                    </label>
                    <select
                      id="realismLora"
                      value={settings.realismLora}
                      onChange={(e) => set('realismLora', e.target.value)}
                      className={inputCls}
                    >
                      <option value="">{tr('(Tự chọn file Realism)')}</option>
                      {loraOptions.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    onClick={() => void refreshLoras()}
                    className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800"
                  >
                    {tr('Làm mới')}
                  </button>
                </div>
                {loraOptions.length === 0 ? (
                  <p className="mt-1 text-[11px] text-slate-500">
                    {tr('Chưa thấy file LoRA — kiểm tra ComfyUI đang chạy và thư mục models/loras.')}
                  </p>
                ) : null}
              </div>

              <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
                <h3 className="mb-1 text-sm font-semibold">
                  {tr('Kho ảnh close-up')}
                </h3>
                <p className="text-xs leading-relaxed text-slate-400">
                  {tr('Prompt full body của người mà không chọn ảnh tham chiếu thì app tự chuẩn bị 1 ảnh close-up làm Picture 1 — ảnh toàn thân có tham chiếu chân dung thì da sạch. Nguồn close-up chọn ở dưới: tạo mới từ prompt hoặc bốc từ kho. Prompt động vật không bị gắn.')}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <input
                    id="autoCloseupRef"
                    type="checkbox"
                    checked={settings.autoCloseupRef}
                    onChange={(e) =>
                      set('autoCloseupRef', e.target.checked)
                    }
                    className="h-4 w-4 accent-emerald-500"
                  />
                  <label htmlFor="autoCloseupRef" className="text-sm">
                    {tr('Tự gắn ảnh close-up khi prompt full body')}
                  </label>
                </div>
                                <div className="mt-3">
                  <label className={labelCls} htmlFor="closeupPoolDir">
                    {tr('Thư mục kho')}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="closeupPoolDir"
                      value={settings.closeupPoolDir}
                      onChange={(e) =>
                        set('closeupPoolDir', e.target.value)
                      }
                      placeholder={
                        poolInfo
                          ? poolInfo.dir
                          : tr('Để trống = thư mục mặc định')
                      }
                      className={inputCls}
                    />
                    <button
                      onClick={() => {
                        void window.electronAPI
                          .selectFolder()
                          .then((p) => {
                            if (p) set('closeupPoolDir', p)
                          })
                          .catch(() => undefined)
                      }}
                      className="shrink-0 rounded-lg border border-slate-700 px-3 text-sm hover:bg-slate-800"
                    >
                      {tr('Chọn thư mục…')}
                    </button>
                    <button
                      onClick={() => {
                        const dir =
                          settings.closeupPoolDir || poolInfo?.dir || ''
                        if (dir)
                          void window.electronAPI
                            .openPath(dir)
                            .catch(() => undefined)
                      }}
                      className="shrink-0 rounded-lg border border-slate-700 px-3 text-sm hover:bg-slate-800"
                    >
                      {tr('Mở thư mục')}
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {poolInfo
                      ? tf('Kho hiện có {0} ảnh', poolInfo.files.length)
                      : tr('Chưa đọc được kho')}
                    {' — '}
                    <button
                      onClick={() => void refreshPool()}
                      className="text-slate-300 underline hover:text-slate-100"
                    >
                      {tr('Làm mới')}
                    </button>
                  </p>
                </div>
              </div>

              <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
                <h3 className="mb-1 text-sm font-semibold">
                  {tr('Style — preset prompt + thư mục lưu ảnh')}
                </h3>
                <p className="text-xs leading-relaxed text-slate-400">
                  {tr('Mỗi style có tên hiển thị, thư mục (slug), hậu tố prompt và mô tả bằng tiếng Việt (agent đọc mô tả để viết prompt đúng chất style). Ảnh submit mới lưu vào h3_image/&lt;thư-mục&gt;/&lt;thư-mục&gt;_&lt;chủ-đề&gt;_00001_.png (thư mục style tạo khi submit lần đầu, đã có thì lưu vào đấy). Ảnh đã tạo trước đó vẫn nằm thư mục cũ, không dời theo; đổi style trong viewer chỉ đổi tag, không dời file.')}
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
                      placeholder={tr('Tên style (vd Realistic)')}
                      className={inputCls}
                    />
                    <input
                      value={p.folder}
                      onChange={(e) =>
                        updateDraft(i, { folder: e.target.value })
                      }
                      placeholder={tr('thư mục (vd realistic)')}
                      className={inputCls}
                    />
                    <input
                      value={p.suffix}
                      onChange={(e) =>
                        updateDraft(i, { suffix: e.target.value })
                      }
                      placeholder={tr('Hậu tố prompt (để trống = không gắn gì)')}
                      className={`${inputCls} col-span-2`}
                    />
                    <textarea
                      value={p.description}
                      onChange={(e) =>
                        updateDraft(i, { description: e.target.value })
                      }
                      rows={2}
                      placeholder={tr('Mô tả style bằng tiếng Việt — agent đọc để viết prompt đúng chất style')}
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
                    {tr('+ Thêm style')}
                  </button>
                  <button
                    onClick={() => void saveStyles()}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-500"
                  >
                    {tr('Lưu danh sách style')}
                  </button>
                  {stylesSavedMsg ? (
                    <span className="text-sm text-emerald-400">
                      {stylesSavedMsg}
                    </span>
                  ) : null}
                </div>
                {stylesError ? (
                  <p className="mt-2 text-xs text-red-400">{stylesError}</p>
                ) : null}
              </div>

              <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
                <h3 className="mb-1 text-sm font-semibold">
                  {tr('Chủ đề — thể loại ảnh cho agent')}
                </h3>
                <p className="text-xs leading-relaxed text-slate-400">
                  {tr('Mỗi chủ đề có tên và mô tả bằng tiếng Việt (agent đọc mô tả chủ đề cùng với mô tả style để viết prompt đúng loại ảnh). Chủ đề không đổi thư mục lưu ảnh và không gắn hậu tố prompt. Khác với ô &ldquo;Chủ đề chung&rdquo; của batch (text tự do).')}
                </p>
                {topicsDraft?.map((t, i) => (
                  <div
                    key={i}
                    className="mt-3 grid grid-cols-1 gap-2 rounded-lg border border-slate-800 bg-slate-950 p-3"
                  >
                    <input
                      value={t.name}
                      onChange={(e) =>
                        updateTopicDraft(i, { name: e.target.value })
                      }
                      placeholder={tr('Tên chủ đề (vd Chân dung)')}
                      className={inputCls}
                    />
                    <textarea
                      value={t.description}
                      onChange={(e) =>
                        updateTopicDraft(i, { description: e.target.value })
                      }
                      rows={2}
                      placeholder={tr('Mô tả chủ đề bằng tiếng Việt — agent đọc để viết prompt đúng loại ảnh')}
                      className={`${inputCls} resize-y`}
                    />
                  </div>
                ))}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    onClick={addTopic}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800"
                  >
                    {tr('+ Thêm chủ đề')}
                  </button>
                  <button
                    onClick={() => void saveTopics()}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-500"
                  >
                    {tr('Lưu danh sách chủ đề')}
                  </button>
                  {topicsSavedMsg ? (
                    <span className="text-sm text-emerald-400">
                      {topicsSavedMsg}
                    </span>
                  ) : null}
                </div>
                {topicsError ? (
                  <p className="mt-2 text-xs text-red-400">{topicsError}</p>
                ) : null}
              </div>
            </div>
          )}

          {/* --- Mục Nhật ký (log) --- */}
          {/* --- Mục Sửa ảnh (tab Xưởng Edit, v2) --- */}
          {section === 'edit' && (
            <div className="mx-auto max-w-2xl">
              <h2 className="mb-4 text-lg font-bold">{tr('Sửa ảnh')}</h2>

              <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
                <h3 className="mb-1 text-sm font-semibold">
                  {tr('Nâng nét ảnh (ESRGAN)')}
                </h3>
                <p className="mb-3 text-xs leading-relaxed text-slate-400">
                  Đường dẫn file chạy Real-ESRGAN dùng cho công cụ Khử nhiễu
                  &amp; Nâng nét. Để trống thì app tự tìm ở{' '}
                  <code className="text-slate-300">
                    C:\tools\realesrgan\realesrgan-ncnn-vulkan.exe
                  </code>
                  .
                </p>
                <label className={labelCls}>{tr('Đường dẫn ESRGAN')}</label>
                <div className="flex gap-2">
                  <input
                    value={settings.esrganPath ?? ''}
                    onChange={(e) => set('esrganPath', e.target.value)}
                    placeholder="C:\tools\realesrgan\realesrgan-ncnn-vulkan.exe"
                    className={inputCls}
                  />
                  <button
                    type="button"
                    className="shrink-0 rounded-lg border border-slate-700 px-3 text-sm text-slate-200 hover:bg-slate-800"
                    onClick={async () => {
                      const api = (
                        window as unknown as {
                          api?: { edit?: { pickEsrgan?: () => Promise<string | null> } }
                        }
                      ).api?.edit
                      const picked = await api?.pickEsrgan?.()
                      if (picked) set('esrganPath', picked)
                    }}
                  >
                    {tr('Chọn file…')}
                  </button>
                </div>
                <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-slate-200">
                  <input
                    type="checkbox"
                    checked={settings.lightModel !== false}
                    onChange={(e) => set('lightModel', e.target.checked)}
                    className="accent-indigo-500"
                  />
                  {tr('Ưu tiên model nhẹ (chạy nhanh hơn trên máy 8GB)')}
                </label>
              </div>

              <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
                <h3 className="mb-1 text-sm font-semibold">
                  {tr('Công cụ dùng API')}
                </h3>
                <p className="mb-3 text-xs leading-relaxed text-slate-400">
                  {tr('Trước khi chạy công cụ gắn dấu API, app ước tính số token sẽ tốn. Nếu ước tính vượt ngưỡng dưới đây, app sẽ hỏi lại trước khi chạy. Đặt 0 để không hỏi.')}
                </p>
                <label className={labelCls}>
                  {tr('Ngưỡng hỏi API (token, 0 = không hỏi)')}
                </label>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={settings.apiConfirmThreshold ?? 0}
                  onChange={(e) =>
                    set(
                      'apiConfirmThreshold',
                      Math.max(0, Number(e.target.value) || 0)
                    )
                  }
                  className={`${inputCls} max-w-48`}
                />
              </div>
            </div>
          )}

          {section === 'log' && (
            <div className="mx-auto max-w-2xl">
              <h2 className="mb-4 text-lg font-bold">{tr('Nhật ký (log)')}</h2>
              <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
                <p className="mb-2 text-xs leading-relaxed text-slate-400">
                  {tr('App ghi lại quá trình chạy (khởi động, submit, job xong/lỗi, giải phóng VRAM, lỗi ComfyUI đầy đủ) vào file log — để xem lại khi lỗi toast ẩn quá nhanh.')}
                </p>
                <p className="mb-2 break-all text-xs text-slate-400">
                  {logPath || tr('Đang tải…')}
                </p>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => void openLog()}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800"
                  >
                    {tr('Mở file log')}
                  </button>
                  <button
                    onClick={() => void refreshLog()}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800"
                  >
                    {tr('Làm mới')}
                  </button>
                  <button
                    onClick={() => void clearLogView()}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800"
                  >
                    {tr('Xóa log')}
                  </button>
                  {logMsg ? (
                    <span className="text-sm text-emerald-400">{logMsg}</span>
                  ) : null}
                </div>
                <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-300">
                  {logText || tr('Chưa có log.')}
                </pre>
              </div>
            </div>
          )}

          {/* --- Mục About --- */}
          {section === 'about' && (
            <div className="mx-auto max-w-2xl">
              <h2 className="mb-4 text-lg font-bold">About</h2>
              <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
                <h3 className="mb-1 text-sm font-semibold">
                  LAFDEV AI IMAGES TOOL{appVersion ? ` (V${appVersion.replace(/-beta$/i, ' Beta')})` : ''}
                </h3>
                <p className="text-xs leading-relaxed text-slate-400">
                  Local app use ComfyUI, MiniMax H3, Qwen-Image, Gemini API, BiRefNet, YuNet, Real-ESRGAN, FFmpeg, ONNX Runtime, Electron + React + Vite + Tailwind + TypeScript.
                </p>
                <dl className="mt-3 space-y-1 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-400">{tr('Phiên bản')}</dt>
                    <dd>{appVersion || '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-400">{tr('Workflow mặc định')}</dt>
                    <dd className="text-right text-xs">
                      minimax_h3_image_8gb_vram_original.json
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-400">ComfyUI</dt>
                    <dd className="text-right text-xs">
                      {settings.comfyUrl || '—'}
                    </dd>
                  </div>
                </dl>
                <div className="mt-3">
                  <button
                    onClick={() =>
                      openUpgrade(
                        'https://github.com/lakasabavi-cmyk/PictureAIFactory'
                      )
                    }
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800"
                  >
                    GitHub — PictureAIFactory
                  </button>
                </div>
                <p className="mt-3 text-right text-xs text-slate-500">
                  LAFDev @ Lakasa 2026
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Chân trang: nút Lưu luôn hiện */}
        <div className="shrink-0 border-t border-slate-800 px-6 py-3">
          <button
            onClick={() => void save()}
            className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            {tr('Lưu cài đặt')}
          </button>
          {savedMsg ? (
            <span className="ml-3 text-sm text-emerald-400">{savedMsg}</span>
          ) : null}
        </div>
      </div>
    </div>
  )
}
