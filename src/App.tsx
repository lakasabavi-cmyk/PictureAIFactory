import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Bot,
  ChevronDown,
  Home,
  Image as ImageIcon,
  Settings as SettingsIcon,
  Wand2,
  Zap,
} from 'lucide-react'
import Workshop from './pages/Workshop'
import EditTab from './pages/EditTab'
import Settings from './pages/Settings'
import { setLang, tf, tr, type Lang } from './lib/i18n'
import { formatBytes } from './lib/format'
import type {
  AgentConfig,
  AgentId,
  AppInfo,
  ComfyStatusInfo,
} from './types/ipc'

type Page = 'workshop' | 'edit' | 'settings'

/** "1.0.0-beta" -> "1.0.0 Beta" cho tiêu đề/header. */
export function formatVersion(v: string): string {
  return v.replace(/-beta$/i, ' Beta').replace(/-alpha$/i, ' Alpha')
}

export default function App() {
  const [page, setPage] = useState<Page>('workshop')
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [status, setStatus] = useState<ComfyStatusInfo | null>(null)
  const [agent, setAgent] = useState<AgentId>('off')
  const [agentOpen, setAgentOpen] = useState(false)
  // Danh sách agent đã nhập key (menu agent trên header chỉ liệt kê agent
  // đã nhập key — v0.1.30). Nạp lại khi quay về Xưởng tạo ảnh để menu
  // khớp với danh sách vừa sửa trong Cài đặt → API.
  const [agents, setAgents] = useState<AgentConfig[]>([])
  const [lang, setLangState] = useState<Lang>('vi')
  const [freeMsg, setFreeMsg] = useState<string | null>(null)
  const freeTimer = useRef<number | null>(null)

  const refreshStatus = useCallback(() => {
    window.electronAPI
      .getStatus()
      .then(setStatus)
      .catch(() => undefined)
  }, [])

  const refreshAgents = useCallback(() => {
    window.electronAPI
      .getSettings()
      .then((s) => {
        setAgents(s.agents ?? [])
        setAgent(s.agent ?? 'off')
        const l: Lang = s.language === 'en' ? 'en' : 'vi'
        setLang(l)
        setLangState(l)
      })
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    window.electronAPI.getAppInfo().then(setInfo).catch(() => undefined)
    refreshAgents()
    refreshStatus()
    const t = window.setInterval(refreshStatus, 2000)
    return () => window.clearInterval(t)
  }, [refreshStatus, refreshAgents])

  // Quay về Xưởng tạo ảnh / Sửa ảnh sau khi sửa agent trong Cài đặt
  // → menu khớp.
  useEffect(() => {
    if (page === 'workshop' || page === 'edit') refreshAgents()
  }, [page, refreshAgents])

  useEffect(() => {
    return () => {
      if (freeTimer.current !== null) window.clearTimeout(freeTimer.current)
    }
  }, [])

  const changeAgent = (next: AgentId) => {
    setAgent(next)
    setAgentOpen(false)
    window.electronAPI
      .updateSettings({ agent: next })
      .catch(() => undefined)
  }

  // Agent đã nhập key mới lên menu; agent chưa nhập key thì ẩn.
  const agentsWithKey = agents.filter((a) => a.apiKey.trim() !== '')
  // Tên agent đang chọn hiển thị trên nút header.
  const agentLabel =
    agent === 'off'
      ? 'Off'
      : (agents.find((a) => a.id === agent)?.name ?? agent)

  const freeVram = async () => {
    try {
      await window.electronAPI.freeMemory()
      setFreeMsg(tr('Đã giải phóng VRAM'))
      refreshStatus()
    } catch (e) {
      setFreeMsg(
        tf('Giải phóng thất bại: {0}', e instanceof Error ? e.message : String(e))
      )
    }
    if (freeTimer.current !== null) window.clearTimeout(freeTimer.current)
    freeTimer.current = window.setTimeout(() => setFreeMsg(null), 4000)
  }

  useEffect(() => {
    document.title = info
      ? `LAFDEV AI IMAGES TOOL (V${formatVersion(info.version)})`
      : 'LAFDEV AI IMAGES TOOL'
  }, [info])

  const cuda = status?.devices?.find((d) => d.type === 'cuda') ??
    status?.devices?.[0]
  // VRAM ưu tiên số nvidia-smi (driver, sống theo card); số ComfyUI
  // chỉ là dự phòng khi máy không có nvidia-smi.
  const vramUsed = status?.gpuVramUsed ?? cuda?.vram_used
  const vramTotal = status?.gpuVramTotal ?? cuda?.vram_total
  const online = status?.online ?? false

  return (
    <div key={lang} className="flex h-screen flex-col bg-slate-950 text-slate-100">
      {/* Header kiểu Krea 2: logo + tab + CPU/RAM/VRAM + agent + cài đặt */}
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-slate-800 bg-slate-900 px-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPage('workshop')}
            title={tr('Trang chủ — Xưởng tạo ảnh')}
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <Home size={18} />
          </button>
        </div>

        <nav className="flex items-center gap-1">
          <button
            onClick={() => setPage('workshop')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${
              page === 'workshop'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <ImageIcon size={15} /> {tr('Xưởng tạo ảnh')}
          </button>
          <button
            onClick={() => setPage('edit')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${
              page === 'edit'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Wand2 size={15} /> {tr('Xưởng sửa ảnh')}
          </button>
        </nav>

        <div className="ml-auto flex items-center gap-3 text-xs text-slate-300">
          <span title={tr('CPU máy')}>
            CPU{' '}
            <span className="font-semibold text-slate-100">
              {status?.cpuPercent != null ? `${status.cpuPercent}%` : '—'}
            </span>
          </span>
          <span title={tr('RAM máy')}>
            RAM{' '}
            <span className="font-semibold text-slate-100">
              {status?.ramUsed != null && status?.ramTotal
                ? `${formatBytes(status.ramUsed)}/${formatBytes(status.ramTotal)}`
                : '—'}
            </span>
          </span>
          <span title="VRAM GPU (nvidia-smi)">
            VRAM{' '}
            <span className="font-semibold text-slate-100">
              {vramUsed != null && vramTotal
                ? `${formatBytes(vramUsed)}/${formatBytes(vramTotal)}`
                : '—'}
            </span>
          </span>
          <span title={tr('Tải GPU và nhiệt độ (nvidia-smi)')}>
            GPU{' '}
            <span className="font-semibold text-slate-100">
              {status?.gpuUtilPercent != null
                ? `${status.gpuUtilPercent}%`
                : '—'}
              {status?.gpuTempC != null ? ` · ${status.gpuTempC}°C` : ''}
            </span>
          </span>
          <button
            onClick={freeVram}
            title={tr('Giải phóng VRAM/RAM trên ComfyUI (POST /free)')}
            className="flex items-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-200 hover:bg-slate-800"
          >
            <Zap size={13} /> {tr('Giải phóng VRAM')}
          </button>
          {freeMsg ? (
            <span className="text-xs text-emerald-400">{freeMsg}</span>
          ) : null}

          {/* Nút chọn agent (tính năng 3, v0.1.30: menu liệt kê agent đã nhập key) */}
          <div className="relative">
            <button
              onClick={() => setAgentOpen((o) => !o)}
              title={
                online
                  ? `ComfyUI Online — Agent: ${agentLabel}`
                  : `ComfyUI Offline — Agent: ${agentLabel}`
              }
              className="flex items-center gap-1.5 rounded-md border border-slate-700 px-2 py-1 text-xs font-medium text-slate-100 hover:bg-slate-800"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  online ? 'bg-emerald-400' : 'bg-red-500'
                }`}
              />
              <Bot size={13} />
              {agentLabel}
              <ChevronDown size={13} />
            </button>
            {agentOpen ? (
              <div className="absolute right-0 z-50 mt-1 w-44 overflow-hidden rounded-lg border border-slate-700 bg-slate-900 shadow-xl">
                <button
                  onClick={() => changeAgent('off')}
                  className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-800 ${
                    agent === 'off' ? 'text-white' : 'text-slate-300'
                  }`}
                >
                  <span>Off</span>
                  {agent === 'off' ? (
                    <span className="text-emerald-400">✓</span>
                  ) : null}
                </button>
                {agentsWithKey.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => changeAgent(a.id)}
                    className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-800 ${
                      agent === a.id ? 'text-white' : 'text-slate-300'
                    }`}
                  >
                    <span>{a.name}</span>
                    {agent === a.id ? (
                      <span className="text-emerald-400">✓</span>
                    ) : null}
                  </button>
                ))}
                {agentsWithKey.length === 0 ? (
                  <div className="border-t border-slate-800 px-3 py-2 text-[11px] leading-snug text-slate-500">
                    {tr('Chưa có API Key nào nhập key — thêm trong Cài đặt → API.')}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <button
            onClick={() => setPage('settings')}
            title={tr('Cài đặt')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium ${
              page === 'settings'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <SettingsIcon size={15} /> {tr('Cài đặt')}
          </button>
        </div>
      </header>

      <main className="min-w-0 min-h-0 flex-1">
        {/* Giữ mọi trang mounted (chỉ ẩn) để không mất trạng thái
            poll/batch/popup compare khi chuyển tab qua lại. */}
        <div className={`h-full ${page === 'workshop' ? '' : 'hidden'}`}>
          <Workshop agent={agent} status={status} onRefreshStatus={refreshStatus} />
        </div>
        <div className={`h-full ${page === 'edit' ? '' : 'hidden'}`}>
          <EditTab agent={agent} status={status} onRefreshStatus={refreshStatus} />
        </div>
        <div className={`h-full ${page === 'settings' ? '' : 'hidden'}`}>
          <Settings agent={agent} active={page === 'settings'} />
        </div>
      </main>
    </div>
  )
}
