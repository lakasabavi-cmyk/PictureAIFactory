// Gọi Gemini cho tab Sửa ảnh (Mô tả ảnh, soạn prompt H3, tìm watermark).
// Tái dùng cấu hình agent trong Cài đặt; trả kèm token đã dùng để cộng vào
// settings.apiTokensUsed. Fallback model 404/503/timeout như agent compose.
import fs from 'node:fs'
import path from 'node:path'
import { loadSettings, updateSettings, DEFAULT_AGENT_MODEL, FALLBACK_AGENT_MODEL } from '../settings'
import { log } from '../logger'
import type { AgentConfig } from '../../../src/types/ipc'
import { tr, tf } from '../i18n'

type GeminiPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } }

export type GeminiCallResult = {
  ok: boolean
  text?: string
  error?: string
  tokensUsed: number
}

function selectedAgent(): AgentConfig {
  const settings = loadSettings()
  const agent = settings.agents.find((a) => a.id === settings.agent)
  if (settings.agent === 'off' || !agent) {
    throw new Error(
      tr('Chưa bật agent — chọn agent Gemini ở thanh trên cùng (công cụ này dùng API, tốn token)')
    )
  }
  if (!agent.apiKey.trim()) {
    throw new Error(tf('Agent "{0}" chưa nhập API Key (Cài đặt → API)', agent.name))
  }
  if (!agent.apiUrl.trim()) {
    throw new Error(tf('Agent "{0}" chưa nhập URL API (Cài đặt → API)', agent.name))
  }
  return agent
}

function imagePart(filePath: string): GeminiPart {
  const ext = path.extname(filePath).toLowerCase()
  const mimeType =
    ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg'
  return {
    inlineData: {
      mimeType,
      data: fs.readFileSync(filePath).toString('base64'),
    },
  }
}

async function callModel(
  agent: AgentConfig,
  model: string,
  parts: GeminiPart[]
): Promise<GeminiCallResult & { status?: number; timedOut?: boolean }> {
  const base = agent.apiUrl.trim().replace(/\/+$/, '')
  const key = agent.apiKey.trim()
  try {
    const res = await fetch(
      `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { temperature: 0.7, maxOutputTokens: 2048 },
        }),
        signal: AbortSignal.timeout(120000),
      }
    )
    if (!res.ok) {
      let msg = `HTTP ${res.status}`
      try {
        const body = (await res.json()) as { error?: { message?: string } }
        if (body?.error?.message) msg = body.error.message
      } catch {
        // giữ HTTP status
      }
      return { ok: false, error: msg, tokensUsed: 0, status: res.status }
    }
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[]
      usageMetadata?: { totalTokenCount?: number }
    }
    const text =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim() ?? ''
    const tokensUsed = data.usageMetadata?.totalTokenCount ?? 0
    if (!text) return { ok: false, error: tr('Gemini trả về nội dung trống'), tokensUsed }
    return { ok: true, text, tokensUsed }
  } catch (e) {
    const timedOut =
      (e instanceof Error && e.name === 'TimeoutError') ||
      (e instanceof Error && /timed out|aborted/i.test(e.message))
    return {
      ok: false,
      error: timedOut
        ? tr('Gemini phản hồi quá chậm (timeout)')
        : e instanceof Error
          ? e.message
          : String(e),
      tokensUsed: 0,
      timedOut,
    }
  }
}

/** Gọi Gemini với parts (text + ảnh tùy chọn), cộng token vào Cài đặt. */
export async function geminiCall(parts: GeminiPart[]): Promise<GeminiCallResult> {
  const agent = selectedAgent()
  const model = (agent.model || '').trim() || DEFAULT_AGENT_MODEL
  let result = await callModel(agent, model, parts)
  if (
    !result.ok &&
    (result.status === 404 || result.status === 503 || result.timedOut) &&
    model !== FALLBACK_AGENT_MODEL
  ) {
    log('warn', tf('[edit-api] model {0} lỗi, thử lại bằng {1}', model, FALLBACK_AGENT_MODEL))
    result = await callModel(agent, FALLBACK_AGENT_MODEL, parts)
  }
  if (result.tokensUsed > 0) {
    const s = loadSettings()
    updateSettings({ apiTokensUsed: (s.apiTokensUsed ?? 0) + result.tokensUsed })
  }
  if (!result.ok) throw new Error(result.error ?? tr('Gemini lỗi không rõ'))
  return result
}

/** Mô tả ảnh (tiếng Việt) + gợi ý sửa. */
export async function describeImage(
  filePath: string
): Promise<{ text: string; tokensUsed: number }> {
  const result = await geminiCall([
    imagePart(filePath),
    {
      text: tr('Mô tả ảnh này bằng tiếng Việt, ngắn gọn nhưng đủ chi tiết: chủ thể, bối cảnh, ánh sáng, màu sắc, bố cục. Cuối cùng thêm 1-2 gợi ý sửa ảnh nếu thấy điểm chưa đẹp. Chỉ trả nội dung mô tả, không mở đầu xã giao.'),
    },
  ])
  return { text: result.text ?? '', tokensUsed: result.tokensUsed }
}

/** Tìm hộp watermark bằng Gemini vision (tọa độ chuẩn hóa 0–1). */
export async function detectWatermarkBox(
  filePath: string
): Promise<{
  box: { x: number; y: number; w: number; h: number } | null
  tokensUsed: number
}> {
  const result = await geminiCall([
    imagePart(filePath),
    {
      text: 'Look at this image and find any watermark, logo overlay or stamped text that is NOT part of the real scene. Reply with ONLY a JSON object {"x":0.0,"y":0.0,"w":0.0,"h":0.0} giving the bounding box in normalized 0-1 coordinates (x,y = top-left). If there is no watermark, reply {"x":0,"y":0,"w":0,"h":0}. No explanation.',
    },
  ])
  const text = result.text ?? ''
  const m = text.match(/\{[^}]*\}/)
  if (!m) return { box: null, tokensUsed: result.tokensUsed }
  try {
    const parsed = JSON.parse(m[0]) as {
      x?: number
      y?: number
      w?: number
      h?: number
    }
    const box = {
      x: Number(parsed.x ?? 0),
      y: Number(parsed.y ?? 0),
      w: Number(parsed.w ?? 0),
      h: Number(parsed.h ?? 0),
    }
    if (box.w <= 0.005 || box.h <= 0.005) {
      return { box: null, tokensUsed: result.tokensUsed }
    }
    return { box, tokensUsed: result.tokensUsed }
  } catch {
    return { box: null, tokensUsed: result.tokensUsed }
  }
}
