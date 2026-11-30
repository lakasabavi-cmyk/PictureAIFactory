import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Bot,
  ChevronDown,
  Home,
  Image as ImageIcon,
  Settings as SettingsIcon,
  Zap,
} from 'lucide-react'
import Workshop from './pages/Workshop'
import Settings from './pages/Settings'
import { formatBytes } from './lib/format'
import type { AgentId, AppInfo, ComfyStatusInfo } from './types/ipc'

type Page = 'workshop' | 'settings'

const AGENT_LABELS: Record<AgentId, string> = {
  off: 'Off',
  gemini: 'Gemini',
}

export default function App() {
  const [page, setPage] = useState<Page>('workshop')
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [status, setStatus] = useState<ComfyStatusInfo | null>(null)
  const [agent, setAgent] = useState<AgentId>('off')
  const [agentOpen, setAgentOpen] = useState(false)
  const [freeMsg, setFreeMsg] = useState<string | null>(null)
  const freeTimer = useRef<number | null>(null)

  const refreshStatus = useCallback(() => {
    window.electronAPI
      .getStatus()
      .then(setStatus)
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    window.electronAPI.getAppInfo().then(setInfo).catch(() => undefined)
    window.electronAPI
      .getSettings()
      .then((s) => setAgent(s.agent ?? 'off'))
      .catch(() => undefined)
    refreshStatus()
    const t = window.setInterval(refreshStatus, 2000)
    return () => window.clearInterval(t)
  }, [refreshStatus])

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

  const freeVram = async () => {
    try {
      await window.electronAPI.freeMemory()
      setFreeMsg('Đã giải phóng VRAM')
      refreshStatus()
    } catch (e) {
      setFreeMsg(
        `Giải phóng thất bại: ${e instanceof Error ? e.message : String(e)}`
      )
    }
    if (freeTimer.current !== null) window.clearTimeout(freeTimer.current)
    freeTimer.current = window.setTimeout(() => setFreeMsg(null), 4000)
  }

  const cuda = status?.devices?.find((d) => d.type === 'cuda') ??
    status?.devices?.[0]
  const vramUsed = cuda?.vram_used
  const vramTotal = cuda?.vram_total
  const online = status?.online ?? false

  return (
    <div className="flex h-screen flex-col bg-slate-950 text-slate-100">
      {/* Header kiểu Krea 2: logo + tab + CPU/RAM/VRAM + agent + cài đặt */}
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-slate-800 bg-slate-900 px-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPage('workshop')}
            title="Trang chủ — Xưởng tạo ảnh"
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <Home size={18} />
          </button>
          <div className="text-sm font-bold leading-tight">
            Xưởng Ảnh H3
            {info ? (
              <span className="ml-1 text-xs font-normal text-slate-400">
                v{info.version}
              </span>
            ) : null}
          </div>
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
            <ImageIcon size={15} /> Xưởng tạo ảnh
          </button>
          <button
            disabled
            title="Sắp có (v0.3)"
            className="cursor-not-allowed rounded-lg px-3 py-1.5 text-sm text-slate-600"
          >
            Xưởng Edit / Chỉnh sửa
          </button>
          <button
            disabled
            title="Sắp có (v0.3)"
            className="cursor-not-allowed rounded-lg px-3 py-1.5 text-sm text-slate-600"
          >
            Xưởng Tách nền (RMBG)
          </button>
        </nav>

        <div className="ml-auto flex items-center gap-3 text-xs text-slate-300">
          <span title="CPU máy local">
            CPU{' '}
            <span className="font-semibold text-slate-100">
              {status?.cpuPercent != null ? `${status.cpuPercent}%` : '—'}
            </span>
          </span>
          <span title="RAM máy local">
            RAM{' '}
            <span className="font-semibold text-slate-100">
              {status?.ramUsed != null && status?.ramTotal
                ? `${formatBytes(status.ramUsed)}/${formatBytes(status.ramTotal)}`
                : '—'}
            </span>
          </span>
          <span title="VRAM GPU (ComfyUI)">
            VRAM{' '}
            <span className="font-semibold text-slate-100">
              {vramUsed != null && vramTotal
                ? `${formatBytes(vramUsed)}/${formatBytes(vramTotal)}`
                : '—'}
            </span>
          </span>
          <span title="Nhiệt độ GPU (nvidia-smi)">
            GPU{' '}
            <span className="font-semibold text-slate-100">
              {status?.gpuTempC != null ? `${status.gpuTempC}°C` : '—'}
            </span>
          </span>
          <button
            onClick={freeVram}
            title="Giải phóng VRAM/RAM trên ComfyUI (POST /free)"
            className="flex items-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-200 hover:bg-slate-800"
          >
            <Zap size={13} /> Giải phóng VRAM
          </button>
          {freeMsg ? (
            <span className="text-xs text-emerald-400">{freeMsg}</span>
          ) : null}

          {/* Nút chọn agent (tính năng 3) */}
          <div className="relative">
            <button
              onClick={() => setAgentOpen((o) => !o)}
              title={
                online
                  ? `ComfyUI Online — Agent: ${AGENT_LABELS[agent]}`
                  : `ComfyUI Offline — Agent: ${AGENT_LABELS[agent]}`
              }
              className="flex items-center gap-1.5 rounded-md border border-slate-700 px-2 py-1 text-xs font-medium text-slate-100 hover:bg-slate-800"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  online ? 'bg-emerald-400' : 'bg-red-500'
                }`}
              />
              <Bot size={13} />
              {AGENT_LABELS[agent]}
              <ChevronDown size={13} />
            </button>
            {agentOpen ? (
              <div className="absolute right-0 z-50 mt-1 w-44 overflow-hidden rounded-lg border border-slate-700 bg-slate-900 shadow-xl">
                {(['off', 'gemini'] as AgentId[]).map((a) => (
                  <button
                    key={a}
                    onClick={() => changeAgent(a)}
                    className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-800 ${
                      agent === a ? 'text-white' : 'text-slate-300'
                    }`}
                  >
                    <span>{AGENT_LABELS[a]}</span>
                    {agent === a ? (
                      <span className="text-emerald-400">✓</span>
                    ) : null}
                  </button>
                ))}
                <div className="border-t border-slate-800 px-3 py-2 text-[11px] leading-snug text-slate-500">
                  Danh sách agent + API key thêm sau trong Cài đặt.
                </div>
              </div>
            ) : null}
          </div>

          <button
            onClick={() => setPage('settings')}
            title="Cài đặt"
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium ${
              page === 'settings'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <SettingsIcon size={15} /> Cài đặt
          </button>
        </div>
      </header>

      <main className="min-w-0 min-h-0 flex-1">
        {/* Giữ cả 2 trang mounted (chỉ ẩn) để Workshop không mất trạng
            thái poll/batch/popup compare khi sang Cài đặt rồi quay lại. */}
        <div className={`h-full ${page === 'workshop' ? '' : 'hidden'}`}>
          <Workshop agent={agent} status={status} onRefreshStatus={refreshStatus} />
        </div>
        <div className={`h-full ${page === 'settings' ? '' : 'hidden'}`}>
          <Settings agent={agent} active={page === 'settings'} />
        </div>
      </main>
    </div>
  )
}
