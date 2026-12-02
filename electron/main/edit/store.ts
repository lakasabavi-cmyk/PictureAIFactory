// Lưu kết quả sửa ảnh: file tạm trong userData/edit-results + sổ JSON
// userData/edit-results.json (kèm output options nội bộ để Chấp nhận copy
// ra đích). Sidecar userData/edit-jobs.json giữ payload của job hàng đợi
// (params/mask/stage) để chạy tiếp sau khi app khởi động lại.
import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID, createHash } from 'node:crypto'
import { convertImage, probeImageSize } from './ffmpeg'
import { tr } from '../i18n'
import type {
  EditOperation,
  EditOutputOptions,
  EditResultRecord,
  EditRunRequest,
} from '../../../src/types/ipc'

export type InternalEditRecord = EditResultRecord & {
  output: EditOutputOptions
  /** Thư mục gốc của batch (để giữ thư mục con khi Chấp nhận). */
  sourceRoot?: string
  /** Ảnh gốc đầu chuỗi lịch sử (không bao giờ bị ghi đè). */
  originalPath?: string
}

export type EditJobSidecar = {
  runId: string
  req: EditRunRequest
  /** File mask đã ghi ra đĩa (nếu có). */
  maskFile?: string
  /** Giai đoạn pipeline: 'prep' chưa submit H3, 'h3' đã submit (job.promptId có giá trị). */
  stage: 'prep' | 'h3'
  /** File tạm trung gian cần dọn khi xong. */
  tmpFiles: string[]
  /** Token API đã tiêu trong pipeline này (vd soạn prompt, tìm watermark). */
  tokensUsed: number
  /** Ghi chú cộng dồn cho card kết quả. */
  notes: string[]
}

function userData(): string {
  return app.getPath('userData')
}

export function editResultsDir(): string {
  const dir = path.join(userData(), 'edit-results')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

export function editTmpDir(): string {
  const dir = path.join(userData(), 'edit-tmp')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

export function editModelsDir(): string {
  const dir = path.join(userData(), 'models')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

function resultsPath(): string {
  return path.join(userData(), 'edit-results.json')
}

function sidecarPath(): string {
  return path.join(userData(), 'edit-jobs.json')
}

export function loadResults(): InternalEditRecord[] {
  try {
    const parsed = JSON.parse(
      fs.readFileSync(resultsPath(), 'utf8')
    ) as InternalEditRecord[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

const MAX_RESULTS = 200

export function saveResults(records: InternalEditRecord[]): void {
  try {
    fs.mkdirSync(userData(), { recursive: true })
    const kept = records.slice(0, MAX_RESULTS)
    // Dọn file tạm của record bị cắt khỏi sổ.
    for (const dropped of records.slice(MAX_RESULTS)) {
      if (dropped.resultPath) {
        try {
          fs.rmSync(dropped.resultPath, { force: true })
        } catch {
          // bỏ qua
        }
      }
    }
    fs.writeFileSync(resultsPath(), JSON.stringify(kept, null, 2))
  } catch {
    // best-effort như jobs store
  }
}

export function addResult(record: InternalEditRecord): InternalEditRecord {
  const all = [record, ...loadResults().filter((r) => r.id !== record.id)]
  saveResults(all)
  return record
}

export function getResult(id: string): InternalEditRecord | undefined {
  return loadResults().find((r) => r.id === id)
}

export function updateResult(
  id: string,
  patch: Partial<InternalEditRecord>
): InternalEditRecord | undefined {
  const all = loadResults()
  const idx = all.findIndex((r) => r.id === id)
  if (idx < 0) return undefined
  all[idx] = { ...all[idx], ...patch }
  saveResults(all)
  return all[idx]
}

export function deleteResult(id: string): void {
  const all = loadResults()
  const rec = all.find((r) => r.id === id)
  if (rec?.resultPath) {
    try {
      fs.rmSync(rec.resultPath, { force: true })
    } catch {
      // bỏ qua
    }
  }
  saveResults(all.filter((r) => r.id !== id))
}

/** Bỏ trường nội bộ trước khi trả cho renderer. */
export function publicRecord(rec: InternalEditRecord): EditResultRecord {
  const {
    output: _output,
    sourceRoot: _root,
    originalPath: _original,
    ...pub
  } = rec
  return pub
}

// --- Lịch sử không phá hủy (sidecar JSON cạnh ảnh) ---

export type EditHistorySidecar = {
  version: 1
  original: { path: string; name: string; width: number; height: number }
  operations: EditOperation[]
  current: string
  updatedAt: number
}

/** Đường dẫn sidecar lịch sử cạnh một file ảnh: `<stem>.edit.json`. */
export function historySidecarPathFor(filePath: string): string {
  const dir = path.dirname(filePath)
  const stem = path.basename(filePath, path.extname(filePath))
  return path.join(dir, `${stem}.edit.json`)
}

/** Đọc sidecar lịch sử cạnh file ảnh (null nếu không có/hỏng). */
export function readHistorySidecar(filePath: string): EditHistorySidecar | null {
  try {
    const raw = fs.readFileSync(historySidecarPathFor(filePath), 'utf8')
    const parsed = JSON.parse(raw) as Partial<EditHistorySidecar>
    if (!parsed || !Array.isArray(parsed.operations)) return null
    return parsed as EditHistorySidecar
  } catch {
    return null
  }
}

/**
 * Chuỗi lịch sử của một ảnh nguồn: ưu tiên record trong store
 * (resultPath/savedPath trùng nguồn), không có thì đọc sidecar cạnh nguồn.
 * Trả thêm originalPath — ảnh gốc đầu chuỗi.
 */
export function resolveChain(sourcePath: string): {
  history: EditOperation[]
  originalPath: string
} {
  const resolved = path.resolve(sourcePath)
  const match = loadResults().find(
    (r) =>
      (r.resultPath && path.resolve(r.resultPath) === resolved) ||
      (r.savedPath && path.resolve(r.savedPath) === resolved)
  )
  if (match) {
    return {
      history: [...(match.history ?? [])],
      originalPath: match.originalPath ?? match.sourcePath,
    }
  }
  const sidecar = readHistorySidecar(sourcePath)
  if (sidecar) {
    return {
      history: [...sidecar.operations],
      originalPath: sidecar.original?.path ?? sourcePath,
    }
  }
  return { history: [], originalPath: sourcePath }
}

/** Lịch sử của kết quả mới = lịch sử cũ của nguồn + operation hiện tại. */
export function buildHistory(
  req: EditRunRequest,
  sourcePath: string,
  extra?: { tokensUsed?: number; note?: string }
): { history: EditOperation[]; originalPath: string } {
  const chain = resolveChain(sourcePath)
  const op: EditOperation = {
    toolId: req.toolId,
    params: req.params,
    timestamp: Date.now(),
  }
  if (req.requestText) op.requestText = req.requestText
  if (req.h3Prompt) op.h3Prompt = req.h3Prompt
  if (extra?.tokensUsed) op.tokensUsed = extra.tokensUsed
  if (extra?.note) op.note = extra.note
  return { history: [...chain.history, op], originalPath: chain.originalPath }
}

function fileHash(filePath: string): string {
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex')
}

/** Hai file có cùng nội dung không (kích thước trước, hash khi cần). */
function sameContent(a: string, b: string): boolean {
  try {
    if (fs.statSync(a).size !== fs.statSync(b).size) return false
    return fileHash(a) === fileHash(b)
  } catch {
    return false
  }
}

/** Ghi sidecar lịch sử cạnh file kết quả đã lưu. */
async function writeHistorySidecar(
  savedPath: string,
  rec: InternalEditRecord
): Promise<void> {
  const originalPath = rec.originalPath ?? rec.sourcePath
  let width = 0
  let height = 0
  try {
    const dims = await probeImageSize(
      fs.existsSync(originalPath) ? originalPath : rec.sourcePath
    )
    width = dims.width
    height = dims.height
  } catch {
    // Ảnh gốc không còn đọc được — sidecar vẫn ghi với kích thước 0.
  }
  const sidecar: EditHistorySidecar = {
    version: 1,
    original: {
      path: originalPath,
      name: path.basename(originalPath),
      width,
      height,
    },
    operations: rec.history ?? [],
    current: path.basename(savedPath),
    updatedAt: Date.now(),
  }
  fs.writeFileSync(
    historySidecarPathFor(savedPath),
    JSON.stringify(sidecar, null, 2)
  )
}

export function newResultId(): string {
  return randomUUID()
}

/** Chuyển file kết quả tạm vào thư mục edit-results với tên theo id. */
export function adoptResultFile(id: string, tmpFile: string): string {
  const ext = path.extname(tmpFile).toLowerCase() || '.png'
  const dest = path.join(editResultsDir(), `${id}${ext}`)
  fs.copyFileSync(tmpFile, dest)
  return dest
}

function targetDirFor(rec: InternalEditRecord): string {
  const out = rec.output
  let dir = out.dir
  if (!dir) {
    dir = path.join(path.dirname(rec.sourcePath), 'edit-output')
  }
  if (out.keepSubfolders && rec.sourceRoot) {
    const rel = path.relative(rec.sourceRoot, path.dirname(rec.sourcePath))
    if (rel && !rel.startsWith('..')) dir = path.join(dir, rel)
  }
  return dir
}

/**
 * Chấp nhận kết quả: copy ra thư mục đích theo output options đã lưu
 * (tiền tố + tên gốc, đổi định dạng nếu cần), ghi savedPath + accepted,
 * và ghi sidecar lịch sử `<stem>.edit.json` cạnh file đã lưu.
 *
 * Không phá hủy: ảnh gốc và mọi file đã có khác nội dung KHÔNG BAO GIỜ bị
 * ghi đè — đường đích trùng thì tự thêm hậu tố _edit, _edit2... File đích
 * đã có cùng nội dung với kết quả thì dùng luôn file đó.
 */
export async function acceptResult(id: string): Promise<EditResultRecord> {
  const rec = getResult(id)
  if (!rec) throw new Error(tr('Không tìm thấy kết quả sửa ảnh'))
  if (rec.status !== 'done' || !rec.resultPath) {
    throw new Error(tr('Kết quả này chưa sẵn sàng để lưu'))
  }
  if (!fs.existsSync(rec.resultPath)) {
    throw new Error(tr('File kết quả tạm không còn — chạy lại công cụ này'))
  }
  const out = rec.output
  const stem = path.basename(
    rec.sourcePath,
    path.extname(rec.sourcePath)
  )
  const srcExt = path.extname(rec.resultPath).toLowerCase() || '.png'
  const ext =
    out.format === 'keep' ? srcExt : `.${out.format === 'jpg' ? 'jpg' : out.format}`
  const dir = targetDirFor(rec)
  fs.mkdirSync(dir, { recursive: true })
  const baseName = `${out.prefix ?? ''}${stem}`
  const firstDest = path.join(dir, `${baseName}${ext}`)
  if (fs.existsSync(firstDest) && out.skipExisting) {
    const updated = updateResult(id, {
      accepted: true,
      savedPath: firstDest,
      note: [rec.note, tr('File đích đã có — bỏ qua ghi đè')].filter(Boolean).join(' • '),
    })
    return publicRecord(updated ?? rec)
  }
  // Chuẩn bị nội dung sẽ lưu (đổi định dạng vào file tạm nếu cần) để so
  // nội dung với file đích đã có trước khi quyết định ghi.
  let payloadPath = rec.resultPath
  let payloadTmp: string | null = null
  if (ext !== srcExt) {
    payloadTmp = path.join(
      editTmpDir(),
      `accept_${id}${ext}`
    )
    await convertImage(rec.resultPath, payloadTmp, { quality: 92 })
    payloadPath = payloadTmp
  }
  try {
    const sourceResolved = path.resolve(rec.sourcePath)
    let dest = ''
    let reused = false
    for (let n = 0; ; n++) {
      const suffix = n === 0 ? '' : n === 1 ? '_edit' : `_edit${n}`
      const candidate = path.join(dir, `${baseName}${suffix}${ext}`)
      if (path.resolve(candidate) === sourceResolved) continue
      if (!fs.existsSync(candidate)) {
        dest = candidate
        break
      }
      if (sameContent(candidate, payloadPath)) {
        dest = candidate
        reused = true
        break
      }
    }
    if (!reused) {
      fs.copyFileSync(payloadPath, dest)
    }
    const updated = updateResult(id, { accepted: true, savedPath: dest })
    const finalRec = updated ?? rec
    await writeHistorySidecar(dest, finalRec)
    return publicRecord(finalRec)
  } finally {
    if (payloadTmp) {
      try {
        fs.rmSync(payloadTmp, { force: true })
      } catch {
        // bỏ qua
      }
    }
  }
}

// --- Sidecar payload cho job hàng đợi ---

export function loadSidecars(): Record<string, EditJobSidecar> {
  try {
    const parsed = JSON.parse(fs.readFileSync(sidecarPath(), 'utf8')) as Record<
      string,
      EditJobSidecar
    >
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function saveSidecar(jobId: string, sidecar: EditJobSidecar): void {
  try {
    const all = loadSidecars()
    all[jobId] = sidecar
    fs.mkdirSync(userData(), { recursive: true })
    fs.writeFileSync(sidecarPath(), JSON.stringify(all, null, 2))
  } catch {
    // best-effort
  }
}

export function getSidecar(jobId: string): EditJobSidecar | undefined {
  return loadSidecars()[jobId]
}

export function deleteSidecar(jobId: string): void {
  try {
    const all = loadSidecars()
    const sc = all[jobId]
    if (sc) {
      for (const f of sc.tmpFiles) {
        try {
          fs.rmSync(f, { force: true })
        } catch {
          // bỏ qua
        }
      }
      if (sc.maskFile) {
        try {
          fs.rmSync(sc.maskFile, { force: true })
        } catch {
          // bỏ qua
        }
      }
    }
    delete all[jobId]
    fs.writeFileSync(sidecarPath(), JSON.stringify(all, null, 2))
  } catch {
    // best-effort
  }
}
