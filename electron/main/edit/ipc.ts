// Đăng ký IPC tab Sửa ảnh + hai runner:
// - runImmediate: công cụ ffmpeg chạy ngay, tối đa 4 luồng song song.
// - queue: công cụ H3/GPU tạo JobRecord kind 'edit', chạy tuần tự từng
//   job một qua processEditJob (h3edit.ts).
import { dialog, ipcMain } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { loadSettings, updateSettings } from '../settings'
import { log } from '../logger'
import { interrupt } from '../comfy'
import {
  imageDataUrl,
  killRunChildren,
  probeImageSize,
  runFfmpeg,
} from './ffmpeg'
import {
  LUT_PRESETS,
  lutFileFor,
  lutFilter,
  toolAutoBalance,
  toolCollage,
  toolCompress,
  toolLighting,
  toolLogo,
  toolPresetLut,
  toolStraightenCrop,
  denoiseOnly,
  type ToolContext,
} from './tools'
import { engineOf, EXPRESSIONS, initEditEngine, processEditJob, type EditDeps } from './h3edit'
import { detectFaces } from './onnx'
import { describeImage, detectWatermarkBox } from './gemini'
import { translatePromptToEn } from '../translate'
import { tr, tf } from '../i18n'
import {
  acceptResult,
  addResult,
  adoptResultFile,
  buildHistory,
  deleteResult,
  deleteSidecar,
  editModelsDir,
  editTmpDir,
  getSidecar,
  loadResults,
  loadSidecars,
  newResultId,
  publicRecord,
  saveSidecar,
  type InternalEditRecord,
} from './store'
import type {
  EditImageInfo,
  EditProgressEvent,
  EditResultRecord,
  EditRunRequest,
  EditSavedPreset,
  EditTokenEstimate,
  EditToolId,
  JobRecord,
} from '../../../src/types/ipc'

let deps: EditDeps | null = null

function D(): EditDeps {
  if (!deps) throw new Error(tr('Edit IPC chưa khởi tạo'))
  return deps
}

function emitProgress(ev: EditProgressEvent): void {
  D().send('edit:progress', ev)
}

function emitResultsChanged(): void {
  D().send('edit:results-changed', null)
}

function lutDir(): string {
  const fromApp = path.join(D().appPath, 'resources', 'luts')
  const unpacked = fromApp.replace('app.asar', 'app.asar.unpacked')
  if (fs.existsSync(unpacked)) return unpacked
  if (fs.existsSync(fromApp)) return fromApp
  const fromRes = path.join(process.resourcesPath ?? '', 'resources', 'luts')
  if (fromRes && fs.existsSync(fromRes)) return fromRes
  return fromApp
}

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp'])

async function imageInfo(filePath: string): Promise<EditImageInfo> {
  const { width, height } = await probeImageSize(filePath)
  return {
    path: filePath,
    name: path.basename(filePath),
    width,
    height,
    sizeBytes: fs.statSync(filePath).size,
  }
}

function makeResult(
  req: EditRunRequest,
  sourcePath: string,
  patch: Partial<InternalEditRecord>,
  resultFile?: string
): InternalEditRecord {
  const id = newResultId()
  // Lịch sử không phá hủy: done → chuỗi cũ + bước này; failed → giữ chuỗi cũ.
  const chain = buildHistory(req, sourcePath, {
    tokensUsed: patch.tokensUsed,
    note: patch.status === 'failed' ? undefined : patch.note,
  })
  const record: InternalEditRecord = {
    id,
    toolId: req.toolId,
    sourcePath,
    history:
      patch.status === 'failed' ? chain.history.slice(0, -1) : chain.history,
    originalPath: chain.originalPath,
    resultPath: resultFile ? adoptResultFile(id, resultFile) : '',
    status: 'done',
    createdAt: Date.now(),
    output: req.output,
    sourceRoot:
      typeof req.params.sourceRoot === 'string'
        ? req.params.sourceRoot
        : undefined,
    ...patch,
  }
  return addResult(record)
}

// --- Runner chạy ngay (ffmpeg + describe API) ---

type ImmediateRun = { cancelled: boolean }
const immediateRuns = new Map<string, ImmediateRun>()

async function runImmediateTool(
  req: EditRunRequest,
  source: string,
  runId: string
): Promise<InternalEditRecord> {
  const startedAt = Date.now()
  const ctx: ToolContext = {
    source,
    params: req.params,
    tmpDir: editTmpDir(),
    runId,
    lutDir: lutDir(),
  }
  try {
    let outcome: { outputPath: string; note?: string }
    switch (req.toolId) {
      case 'auto-balance':
        outcome = await toolAutoBalance(ctx)
        break
      case 'preset-lut':
        outcome = await toolPresetLut(ctx)
        break
      case 'lighting':
        outcome = await toolLighting(ctx)
        break
      case 'straighten-crop':
        outcome = await toolStraightenCrop(ctx)
        break
      case 'logo':
        outcome = await toolLogo(ctx)
        break
      case 'compress':
        outcome = await toolCompress(ctx)
        break
      case 'denoise-upscale': {
        const out = path.join(
          editTmpDir(),
          `dn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}.png`
        )
        const { noise } = await denoiseOnly(
          source,
          out,
          typeof req.params.denoise === 'number' ? req.params.denoise : undefined,
          runId
        )
        outcome = {
          outputPath: out,
          note: tf('Đã khử nhiễu (mức nhiễu {0})', noise.toFixed(1)),
        }
        break
      }
      case 'describe': {
        const { text, tokensUsed } = await describeImage(source)
        return makeResult(req, source, {
          status: 'done',
          resultPath: '',
          note: text,
          tokensUsed,
          durationMs: Date.now() - startedAt,
        })
      }
      default:
        throw new Error(tf('Công cụ {0} không chạy ngay được', req.toolId))
    }
    return makeResult(
      req,
      source,
      {
        status: 'done',
        note: outcome.note,
        durationMs: Date.now() - startedAt,
      },
      outcome.outputPath
    )
  } catch (e) {
    return makeResult(req, source, {
      status: 'failed',
      note: e instanceof Error ? e.message : String(e),
      durationMs: Date.now() - startedAt,
    })
  }
}

async function runImmediateBatch(req: EditRunRequest, runId: string): Promise<void> {
  const run: ImmediateRun = { cancelled: false }
  immediateRuns.set(runId, run)
  const total = req.toolId === 'collage' ? 1 : req.sources.length
  let done = 0
  try {
    if (req.toolId === 'collage') {
      const startedAt = Date.now()
      try {
        const outcome = await toolCollage(
          req.sources,
          req.params,
          editTmpDir(),
          runId
        )
        const record = makeResult(
          req,
          req.sources[0],
          {
            status: 'done',
            note: outcome.note,
            durationMs: Date.now() - startedAt,
          },
          outcome.outputPath
        )
        emitProgress({
          runId,
          toolId: req.toolId,
          done: 1,
          total: 1,
          result: publicRecord(record),
          finished: true,
        })
      } catch (e) {
        const record = makeResult(req, req.sources[0], {
          status: 'failed',
          note: e instanceof Error ? e.message : String(e),
          durationMs: Date.now() - startedAt,
        })
        emitProgress({
          runId,
          toolId: req.toolId,
          done: 1,
          total: 1,
          result: publicRecord(record),
          finished: true,
        })
      }
      emitResultsChanged()
      return
    }
    // Tối đa 4 luồng ffmpeg song song.
    const queue = [...req.sources]
    const workers = Array.from({ length: Math.min(4, queue.length) }, async () => {
      for (;;) {
        if (run.cancelled) return
        const source = queue.shift()
        if (!source) return
        emitProgress({
          runId,
          toolId: req.toolId,
          done,
          total,
          current: path.basename(source),
        })
        const record = await runImmediateTool(req, source, runId)
        done++
        emitProgress({
          runId,
          toolId: req.toolId,
          done,
          total,
          current: path.basename(source),
          result: publicRecord(record),
          finished: done >= total,
        })
        emitResultsChanged()
      }
    })
    await Promise.all(workers)
    if (run.cancelled) {
      emitProgress({
        runId,
        toolId: req.toolId,
        done,
        total,
        finished: true,
        error: tr('Đã dừng'),
      })
    }
  } finally {
    immediateRuns.delete(runId)
  }
}

// --- Runner hàng đợi (H3/GPU), chạy tuần tự từng job ---

let queueRunnerActive = false
/** Job đang chạy trong tiến trình này — runner không nhặt lại job
 *  'running' của chính mình (job 'running' từ phiên trước vẫn được
 *  nhặt vì tập này trống lúc khởi động). */
const activeEditJobs = new Set<string>()

export function kickEditQueue(): void {
  if (queueRunnerActive) return
  queueRunnerActive = true
  void (async () => {
    try {
      // Dọn sidecar của job đã hủy/xong/mất (vd hủy lúc đang chờ).
      const sidecars = loadSidecars()
      const jobById = new Map(D().loadJobs().map((j) => [j.id, j]))
      for (const jobId of Object.keys(sidecars)) {
        const j = jobById.get(jobId)
        if (!j || j.status === 'cancelled' || j.status === 'done' || j.status === 'failed') {
          deleteSidecar(jobId)
        }
      }
      for (;;) {
        const jobs = D().loadJobs()
        const next = jobs
          .filter(
            (j) =>
              j.kind === 'edit' &&
              (j.status === 'queued' || j.status === 'running') &&
              !activeEditJobs.has(j.id)
          )
          .sort((a, b) => a.createdAt - b.createdAt)[0]
        if (!next) break
        activeEditJobs.add(next.id)
        try {
          await processEditJob(next.id)
        } finally {
          activeEditJobs.delete(next.id)
        }
      }
    } catch (e) {
      log('error', tr('[edit] Runner hàng đợi lỗi'), {
        error: e instanceof Error ? e.message : String(e),
      })
    } finally {
      queueRunnerActive = false
    }
  })()
}

function estimateTokens(req: EditRunRequest): EditTokenEstimate {
  const n = Math.max(1, req.sources.length)
  if (req.toolId === 'describe') {
    return {
      perImage: 300,
      total: 300 * n,
      note: tf('Mô tả ảnh dùng Gemini: ~300 token/ảnh × {0} ảnh', n),
    }
  }
  if (
    req.toolId === 'remove-watermark' &&
    req.params.regionMode === 'auto'
  ) {
    return {
      perImage: 300,
      total: 300 * n,
      note: tf('Tự động tìm watermark dùng Gemini: ~300 token/ảnh × {0} ảnh', n),
    }
  }
  return { perImage: 0, total: 0, note: tr('Công cụ này chạy local, không tốn token') }
}

export function registerEditIpc(d: EditDeps): void {
  deps = d
  initEditEngine(d)

  ipcMain.handle('edit:listFolder', async (_e, dir: string): Promise<EditImageInfo[]> => {
    const names = fs
      .readdirSync(dir)
      .filter((f) => IMAGE_EXTS.has(path.extname(f).toLowerCase()))
      .sort()
    const out: EditImageInfo[] = []
    const CONCURRENCY = 8
    for (let i = 0; i < names.length; i += CONCURRENCY) {
      const chunk = names.slice(i, i + CONCURRENCY)
      const infos = await Promise.all(
        chunk.map(async (name) => {
          try {
            return await imageInfo(path.join(dir, name))
          } catch {
            return null
          }
        })
      )
      for (const info of infos) if (info) out.push(info)
    }
    return out
  })

  ipcMain.handle('edit:imageInfo', async (_e, p: string) => imageInfo(p))

  ipcMain.handle(
    'edit:readDataUrl',
    async (_e, p: string, maxDim?: number): Promise<string> =>
      imageDataUrl(p, maxDim)
  )

  ipcMain.handle(
    'edit:runImmediate',
    async (_e, req: EditRunRequest): Promise<{ runId: string }> => {
      const engine = engineOf(req.toolId, req.params)
      if (engine !== 'ffmpeg' && engine !== 'api') {
        throw new Error(tr('Công cụ này phải đưa vào hàng đợi (H3/GPU)'))
      }
      const runId = randomUUID()
      void runImmediateBatch(req, runId)
      return { runId }
    }
  )

  ipcMain.handle(
    'edit:queue',
    async (_e, req: EditRunRequest): Promise<{ jobIds: string[] }> => {
      const engine = engineOf(req.toolId, req.params)
      if (engine === 'ffmpeg' || engine === 'api') {
        throw new Error(tr('Công cụ này chạy ngay, không qua hàng đợi'))
      }
      if (req.sources.length === 0) throw new Error(tr('Chưa chọn ảnh nguồn'))
      const runId = randomUUID()
      // Mask vẽ tay: ghi ra file dùng chung cho các job của run.
      let maskFile: string | undefined
      if (req.maskPngBase64) {
        maskFile = path.join(editTmpDir(), `mask_${runId}.png`)
        fs.writeFileSync(maskFile, Buffer.from(req.maskPngBase64, 'base64'))
      }
      const jobs: JobRecord[] = []
      // Biểu cảm: danh sách job = biểu cảm mẫu đã chọn + biểu cảm tự
      // thêm bằng text (Hung chốt 02/12/2026 — chọn tự do, không theo
      // thứ tự cố định). Không có lựa chọn nào (lịch sử cũ) thì mặc
      // định 4 biểu cảm đầu.
      const exprList: { vi: string; en: string }[] = []
      if (req.toolId === 'variant') {
        const selRaw = req.params.selectedExpressions
        const sel = Array.isArray(selRaw)
          ? selRaw.filter(
              (n): n is number =>
                typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < EXPRESSIONS.length
            )
          : [0, 1, 2, 3]
        for (const i of sel) exprList.push(EXPRESSIONS[i])
        const customs = req.params.customExpressions
        if (Array.isArray(customs)) {
          for (const c of customs) {
            if (typeof c === 'string' && c.trim()) {
              // Text tiếng Việt được dịch sang mô tả tiếng Anh giàu
              // chi tiết vật lý (từ điển -> Gemini -> nguyên văn).
              exprList.push({
                vi: c.trim().slice(0, 40),
                en: (await translatePromptToEn(c.trim(), { kind: 'expression' })).text,
              })
            }
          }
        }
        if (exprList.length === 0) {
          throw new Error(tr('Chưa chọn biểu cảm nào — bấm chọn ít nhất 1 biểu cảm'))
        }
      }
      const count =
        req.toolId === 'variant' ? Math.min(16, exprList.length) : 1
      for (const source of req.sources) {
        for (let i = 0; i < count; i++) {
          const jobId = randomUUID()
          const job: JobRecord = {
            id: jobId,
            kind: 'edit',
            editToolId: req.toolId,
            editSourcePath: source,
            editResultId: newResultId(),
            promptId: '',
            prompt: req.h3Prompt ?? req.requestText ?? '',
            seed: 0,
            aspect: '',
            picture1: '',
            status: 'queued',
            createdAt: Date.now(),
            outputs: [],
          }
          jobs.push(job)
          // Biểu cảm: mỗi job trong run nhận 1 biểu cảm khác nhau theo
          // thứ tự (expressionIndex) — sidecar giữ req riêng từng job.
          const jobReq: EditRunRequest =
            req.toolId === 'variant'
              ? {
                  ...req,
                  params: {
                    ...req.params,
                    expressionIndex: i,
                    expressionEn: exprList[i].en,
                    expressionVi: exprList[i].vi,
                  },
                }
              : req
          saveSidecar(jobId, {
            runId,
            req: jobReq,
            maskFile,
            stage: 'prep',
            tmpFiles: [],
            tokensUsed: 0,
            notes: [],
          })
        }
      }
      D().saveJobs([...jobs, ...D().loadJobs()])
      log('info', tr('[edit] Đã đưa vào hàng đợi'), {
        runId,
        tool: req.toolId,
        jobs: jobs.length,
      })
      kickEditQueue()
      return { jobIds: jobs.map((j) => j.id) }
    }
  )

  ipcMain.handle('edit:cancelRun', async (_e, runId: string): Promise<void> => {
    const run = immediateRuns.get(runId)
    if (run) {
      run.cancelled = true
      killRunChildren(runId)
      return
    }
    // Run hàng đợi: hủy job chưa chạy; job đang chạy H3 thì interrupt.
    const sidecars = loadSidecars()
    const jobs = D().loadJobs()
    let changed = false
    let needInterrupt = false
    for (const job of jobs) {
      const sc = sidecars[job.id]
      if (!sc || sc.runId !== runId) continue
      if (job.status === 'queued') {
        job.status = 'cancelled'
        job.doneAt = Date.now()
        changed = true
        deleteSidecar(job.id)
      } else if (job.status === 'running') {
        job.status = 'cancelled'
        job.doneAt = Date.now()
        changed = true
        if (job.promptId) needInterrupt = true
        killRunChildren(runId)
      }
    }
    if (changed) D().saveJobs(jobs)
    if (changed) {
      const anyJob = jobs.find((j) => sidecars[j.id]?.runId === runId)
      emitProgress({
        runId,
        toolId: (anyJob?.editToolId ?? 'remove-bg') as EditToolId,
        done: 0,
        total: 0,
        finished: true,
        error: tr('Đã dừng'),
      })
      emitResultsChanged()
    }
    if (needInterrupt) {
      try {
        await interrupt(loadSettings().comfyUrl)
      } catch {
        // ComfyUI offline — job đã đánh dấu hủy ở phía app.
      }
    }
  })

  ipcMain.handle('edit:results', (): EditResultRecord[] =>
    loadResults().map(publicRecord)
  )

  ipcMain.handle(
    'edit:acceptResult',
    async (_e, id: string): Promise<EditResultRecord> => acceptResult(id)
  )

  ipcMain.handle('edit:deleteResult', (_e, id: string): void => {
    deleteResult(id)
    emitResultsChanged()
  })

  ipcMain.handle(
    'edit:estimateTokens',
    (_e, req: EditRunRequest): EditTokenEstimate => estimateTokens(req)
  )

  ipcMain.handle(
    'edit:describe',
    async (_e, p: string): Promise<{ text: string; tokensUsed: number }> =>
      describeImage(p)
  )

  ipcMain.handle(
    'edit:detectWatermark',
    async (
      _e,
      p: string
    ): Promise<{
      box: { x: number; y: number; w: number; h: number } | null
      tokensUsed: number
    }> => detectWatermarkBox(p)
  )

  ipcMain.handle('edit:detectFaces', async (_e, p: string) =>
    detectFaces({ source: p, modelsDir: editModelsDir() })
  )

  ipcMain.handle('edit:pickCube', async (): Promise<string | null> => {
    const r = await dialog.showOpenDialog({
      title: tr('Chọn file LUT .cube'),
      filters: [{ name: 'LUT .cube', extensions: ['cube'] }],
      properties: ['openFile'],
    })
    return r.canceled ? null : (r.filePaths[0] ?? null)
  })

  ipcMain.handle('edit:pickLogo', async (): Promise<string | null> => {
    const r = await dialog.showOpenDialog({
      title: tr('Chọn file logo'),
      filters: [
        { name: tr('Ảnh'), extensions: ['png', 'jpg', 'jpeg', 'webp'] },
      ],
      properties: ['openFile'],
    })
    return r.canceled ? null : (r.filePaths[0] ?? null)
  })

  ipcMain.handle('edit:pickEsrgan', async (): Promise<string | null> => {
    const r = await dialog.showOpenDialog({
      title: tr('Chọn file chạy Real-ESRGAN'),
      filters: [{ name: tr('File chạy'), extensions: ['exe'] }],
      properties: ['openFile'],
    })
    return r.canceled ? null : (r.filePaths[0] ?? null)
  })

  ipcMain.handle('edit:pickImage', async (): Promise<string | null> => {
    const r = await dialog.showOpenDialog({
      title: tr('Chọn ảnh'),
      filters: [
        { name: tr('Ảnh'), extensions: ['png', 'jpg', 'jpeg', 'webp'] },
      ],
      properties: ['openFile'],
    })
    return r.canceled ? null : (r.filePaths[0] ?? null)
  })

  ipcMain.handle(
    'edit:lutPresets',
    (): { id: string; name: string }[] => LUT_PRESETS
  )

  ipcMain.handle(
    'edit:previewLut',
    async (
      _e,
      p: string,
      presetId: string,
      cubePath: string,
      strength: number
    ): Promise<string> => {
      const cube = lutFileFor(lutDir(), presetId, cubePath)
      const { stdout } = await runFfmpeg([
        '-v', 'error',
        '-i', p,
        '-vf', `scale='if(gt(iw,ih),480,-2)':'if(gt(iw,ih),-2,480)',${lutFilter(cube, strength)}`,
        '-frames:v', '1',
        '-f', 'image2pipe',
        '-vcodec', 'mjpeg',
        '-q:v', '4',
        '-',
      ])
      return `data:image/jpeg;base64,${stdout.toString('base64')}`
    }
  )

  ipcMain.handle(
    'edit:saveParams',
    (_e, toolId: string, params: Record<string, unknown>): void => {
      const s = loadSettings()
      updateSettings({
        editLastParams: { ...s.editLastParams, [toolId]: params },
      })
    }
  )

  ipcMain.handle('edit:savePreset', (_e, preset: EditSavedPreset): void => {
    const s = loadSettings()
    const rest = s.editSavedPresets.filter((p) => p.id !== preset.id)
    updateSettings({ editSavedPresets: [preset, ...rest] })
  })

  ipcMain.handle('edit:deletePreset', (_e, id: string): void => {
    const s = loadSettings()
    updateSettings({
      editSavedPresets: s.editSavedPresets.filter((p) => p.id !== id),
    })
  })

  // Chạy tiếp các job edit còn dở từ phiên trước.
  kickEditQueue()
}
