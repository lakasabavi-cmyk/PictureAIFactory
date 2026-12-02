import { useEffect, useRef, useState } from 'react'
import { FolderOpen, Loader2, ScanFace, Sparkles } from 'lucide-react'
import type { EditToolId } from '../../types/ipc'
import { CROP_RATIOS, EDIT_STYLES, EXPRESSION_LABELS } from '../../lib/editTools'
import {
  AUTO_LAYOUT_ID,
  COLLAGE_ASPECTS_LANDSCAPE,
  COLLAGE_ASPECTS_PORTRAIT,
  collageLayoutById,
  collageLayoutsFor,
  type CollageLayout,
  type CollageOrientation,
} from '../../lib/collageLayouts'
import { editApi, editDataUrl, errText, baseName } from './api'
import { tf, tr } from '../../lib/i18n'
import {
  ChoiceRow,
  Field,
  Slider,
  Toggle,
  boolParam,
  inputCls,
  numParam,
  smallBtnCls,
  strParam,
} from './ui'

type Props = {
  toolId: EditToolId
  params: Record<string, unknown>
  setParam: (key: string, value: unknown) => void
  mode: 'single' | 'batch'
  /** Ảnh để xem trước (ảnh đơn đang chọn / ảnh đầu danh sách batch). */
  previewPath: string | null
  /** Số ảnh nguồn của lượt chạy (Ghép ảnh chọn bố cục theo số này). */
  sourceCount: number
  /** Watermark: đổi cách xác định vùng (đồng bộ công cụ canvas). */
  onRegionModeChange: (mode: 'box' | 'mask' | 'auto') => void
  onAutoDetectWatermark: () => void
  autoDetectBusy: boolean
  /** Hậu kỳ chân dung: xem hộp mặt trên ảnh nguồn. */
  onDetectFaces: () => void
  detectFacesBusy: boolean
  showToast: (msg: string) => void
}

const strengthFmt = (v: number) => v.toFixed(2)

/** Panel thông số theo công cụ (params đúng hợp đồng v2). */
export default function ToolParams(props: Props) {
  const { toolId, params, setParam, mode } = props
  const num = (k: string, fb: number) => numParam(params, k, fb)
  const str = (k: string, fb = '') => strParam(params, k, fb)
  const bool = (k: string, fb = false) => boolParam(params, k, fb)

  const strengthSlider = (
    <Slider
      label={tr('Mức sửa (giữ ảnh gốc ↔ đổi mạnh)')}
      value={num('strength', 0.65)}
      min={0.1}
      max={1}
      step={0.05}
      format={strengthFmt}
      onChange={(v) => setParam('strength', v)}
    />
  )

  switch (toolId) {
    case 'restore-old':
      return (
        <div className="space-y-3">
          <Field label={tr('Engine phục hồi')}>
            <select
              value={str('engine', 'qwen')}
              onChange={(e) => setParam('engine', e.target.value)}
              className={inputCls}
            >
              <option value="qwen">{tr('Qwen (mặt nhỏ rõ hơn)')}</option>
              <option value="h3">H3</option>
            </select>
          </Field>
          <Toggle
            label={tr('Xóa xước & vết bẩn')}
            value={bool('fixScratches', true)}
            onChange={(v) => setParam('fixScratches', v)}
            hint={tr('xước, nứt, bụi, ố mốc, nếp gấp')}
          />
          <Toggle
            label={tr('Khử ố & mờ màu')}
            value={bool('fixColor', true)}
            onChange={(v) => setParam('fixColor', v)}
            hint={tr('màu phai, ngả vàng, bạc màu')}
          />
          <Toggle
            label={tr('Làm nét chi tiết')}
            value={bool('sharpen', true)}
            onChange={(v) => setParam('sharpen', v)}
          />
          <Toggle
            label={tr('Tô màu ảnh đen trắng')}
            value={bool('colorize')}
            onChange={(v) => setParam('colorize', v)}
            hint={tr('màu tự nhiên đúng thời kỳ')}
          />
          <Toggle
            label={tr('Làm rõ khuôn mặt')}
            value={bool('faceEnhance')}
            onChange={(v) => setParam('faceEnhance', v)}
            hint={tr('phục hồi riêng vùng mặt, giữ nhận diện')}
          />
          <Toggle
            label={tr('Làm sạch sơ bộ')}
            value={bool('preClean', true)}
            onChange={(v) => setParam('preClean', v)}
            hint={tr('khử ố + khử nhiễu nhẹ trước khi phục hồi')}
          />
          <Slider
            label={tr('Cường độ phục hồi')}
            value={num('strength', 0.7)}
            min={0}
            max={1}
            step={0.05}
            format={strengthFmt}
            onChange={(v) => setParam('strength', v)}
          />
          <p className="text-[11px] leading-relaxed text-slate-500">
            {mode === 'single'
              ? tr('Ảnh rách/mất góc: vẽ mask lên vùng hư hỏng để phục hồi đúng chỗ đó.')
              : tr('Ảnh rách/mất góc: chuyển sang Ảnh đơn để vẽ mask vùng hư hỏng.')}
          </p>
        </div>
      )

    case 'prompt-edit':
      return (
        <div className="space-y-3">
          {strengthSlider}
          <Field label={tr('Kích thước đầu ra')}>
            <select
              value={str('size', 'keep')}
              onChange={(e) => setParam('size', e.target.value)}
              className={inputCls}
            >
              <option value="keep">{tr('Giữ nguyên gốc')}</option>
              <option value="4mp">4MP (nhanh)</option>
              <option value="16mp">{tr('16MP (rõ nét)')}</option>
            </select>
          </Field>
        </div>
      )

    case 'remove-object':
    case 'replace-region':
      return <div className="space-y-3">{strengthSlider}</div>

    case 'expand':
      return (
        <div className="space-y-3">
          <p className="text-[11px] leading-relaxed text-slate-500">
            {tr('Số px nới thêm mỗi phía. AI vẽ tiếp cảnh vào phần mới.')}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['left', tr('Trái')],
                ['right', tr('Phải')],
                ['top', tr('Trên')],
                ['bottom', tr('Dưới')],
              ] as const
            ).map(([key, label]) => (
              <Field key={key} label={`${label} (px)`}>
                <input
                  type="number"
                  min={0}
                  max={2048}
                  step={64}
                  value={num(key, 0)}
                  onChange={(e) =>
                    setParam(
                      key,
                      Math.max(0, Math.min(2048, Number(e.target.value) || 0))
                    )
                  }
                  className={inputCls}
                />
              </Field>
            ))}
          </div>
          <div className="flex gap-1.5">
            <button
              className={smallBtnCls}
              onClick={() => {
                setParam('left', 256)
                setParam('right', 256)
                setParam('top', 0)
                setParam('bottom', 0)
              }}
            >
              Ngang 256
            </button>
            <button
              className={smallBtnCls}
              onClick={() => {
                setParam('left', 0)
                setParam('right', 0)
                setParam('top', 256)
                setParam('bottom', 256)
              }}
            >
              {tr('Dọc 256')}
            </button>
            <button
              className={smallBtnCls}
              onClick={() => {
                setParam('left', 256)
                setParam('right', 256)
                setParam('top', 256)
                setParam('bottom', 256)
              }}
            >
              {tr('Đều 256')}
            </button>
          </div>
        </div>
      )

    case 'upscale':
      return (
        <div className="space-y-3">
          <Field label="Model">
            <select
              value={str('model', 'x4plus')}
              onChange={(e) => setParam('model', e.target.value)}
              className={inputCls}
            >
              <option value="lanczos">{tr('Lanczos — nhanh nhất')}</option>
              <option value="anime-2x">ESRGAN Anime 2x</option>
              <option value="anime-3x">ESRGAN Anime 3x</option>
              <option value="anime-4x">ESRGAN Anime 4x</option>
              <option value="x4plus">{tr('ESRGAN x4plus — ảnh thật')}</option>
            </select>
          </Field>
          <Field label={tr('Kích thước đích')}>
            <select
              value={str('size', '2x')}
              onChange={(e) => setParam('size', e.target.value)}
              className={inputCls}
            >
              <option value="2x">2x</option>
              <option value="3x">3x</option>
              <option value="4x">4x</option>
              <option value="4mp">4MP</option>
              <option value="8mp">8MP</option>
              <option value="16mp">16MP</option>
            </select>
          </Field>
          <Field label={tr('Nâng nét sau upscale')}>
            <select
              value={str('sharpen', 'none')}
              onChange={(e) => setParam('sharpen', e.target.value)}
              className={inputCls}
            >
              <option value="none">{tr('Không')}</option>
              <option value="light">{tr('Nhẹ')}</option>
              <option value="medium">{tr('Vừa')}</option>
              <option value="strong">{tr('Mạnh')}</option>
            </select>
          </Field>
          <p className="text-[11px] leading-relaxed text-slate-500">
            {tr('Anime hợp ảnh vẽ/tranh, x4plus hợp ảnh thật. Đích cần hơn hệ số của model thì app chạy thêm lượt ESRGAN.')}
          </p>
        </div>
      )

    case 'denoise-upscale': {
      const denoiseVal = params.denoise
      const denoiseAuto = denoiseVal === 'auto' || denoiseVal == null
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label={tr('Chế độ')}>
              <select
                value={str('mode', 'auto')}
                onChange={(e) => setParam('mode', e.target.value)}
                className={inputCls}
              >
                <option value="auto">{tr('Tự động')}</option>
                <option value="denoise">{tr('Chỉ khử nhiễu')}</option>
                <option value="upscale">{tr('Chỉ nâng nét')}</option>
                <option value="both">{tr('Cả hai')}</option>
              </select>
            </Field>
            <Field label={tr('Model nâng nét')}>
              <select
                value={str('model', 'light')}
                onChange={(e) => setParam('model', e.target.value)}
                className={inputCls}
              >
                <option value="light">{tr('Nhẹ — nhanh')}</option>
                <option value="standard">{tr('Chuẩn — đẹp')}</option>
              </select>
            </Field>
          </div>
          <Field label={tr('Hệ số nâng nét')}>
            <ChoiceRow
              options={[
                { value: '2', label: '2x' },
                { value: '3', label: '3x' },
                { value: '4', label: '4x' },
                { value: '3000', label: tr('Cạnh dài 3000px') },
              ]}
              value={
                typeof params.targetLongEdge === 'number'
                  ? '3000'
                  : String(num('scale', 2))
              }
              onChange={(v) => {
                if (v === '3000') {
                  setParam('targetLongEdge', 3000)
                } else {
                  setParam('targetLongEdge', undefined)
                  setParam('scale', Number(v))
                }
              }}
            />
          </Field>
          <Toggle
            label={tr('Khử nhiễu tự động')}
            value={denoiseAuto}
            onChange={(v) => setParam('denoise', v ? 'auto' : 50)}
            hint={denoiseAuto ? tr('app tự đo mức nhiễu') : undefined}
          />
          {!denoiseAuto ? (
            <Slider
              label={tr('Mức khử nhiễu')}
              value={num('denoise', 50)}
              min={0}
              max={100}
              onChange={(v) => setParam('denoise', v)}
            />
          ) : null}
          <p className="text-[11px] leading-relaxed text-slate-500">
            {tr('Tự động: ảnh đêm nhiễu hạt thì khử nhiễu, ảnh nhỏ/crop sâu thì nâng 2–4x. Khử nhiễu chạy trước nâng nét.')}
          </p>
        </div>
      )
    }

    case 'portrait-retouch':
      return (
        <div className="space-y-3">
          <Slider
            label={tr('Mịn da giữ vân (xóa mụn, thâm, bọng mắt)')}
            value={num('skin', 40)}
            min={0}
            max={100}
            onChange={(v) => setParam('skin', v)}
          />
          <Slider
            label={tr('Trắng răng')}
            value={num('teeth', 50)}
            min={0}
            max={100}
            onChange={(v) => setParam('teeth', v)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Slider
              label={tr('Sáng mắt')}
              value={num('eyes', 40)}
              min={0}
              max={100}
              onChange={(v) => setParam('eyes', v)}
            />
            <Slider
              label={tr('Giảm bóng dầu')}
              value={num('oil', 60)}
              min={0}
              max={100}
              onChange={(v) => setParam('oil', v)}
            />
          </div>
          {mode === 'single' ? (
            <button
              className={smallBtnCls}
              disabled={!props.previewPath || props.detectFacesBusy}
              onClick={props.onDetectFaces}
            >
              {props.detectFacesBusy ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <ScanFace size={12} />
              )}
              Xem mặt
            </button>
          ) : null}
          <p className="text-[11px] leading-relaxed text-slate-500">
            {tr('Giữ nguyên lỗ chân lông và nhận diện. Ảnh không có mặt sẽ bỏ qua.')}
          </p>
        </div>
      )

    case 'remove-bg':
      return (
        <div className="space-y-3">
          <Field label={tr('Đầu ra')}>
            <select
              value={str('output', 'transparent')}
              onChange={(e) => setParam('output', e.target.value)}
              className={inputCls}
            >
              <option value="transparent">{tr('PNG trong suốt')}</option>
              <option value="color">{tr('Nền màu')}</option>
              <option value="image">{tr('Nền ảnh khác')}</option>
            </select>
          </Field>
          {str('output', 'transparent') === 'color' ? (
            <Field label={tr('Màu nền')}>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={str('bgColor', '#ffffff')}
                  onChange={(e) => setParam('bgColor', e.target.value)}
                  className="h-9 w-12 cursor-pointer rounded border border-slate-700 bg-slate-900"
                />
                <input
                  value={str('bgColor', '#ffffff')}
                  onChange={(e) => setParam('bgColor', e.target.value)}
                  className={inputCls}
                />
              </div>
            </Field>
          ) : null}
          {str('output', 'transparent') === 'image' ? (
            <BgImagePicker
              value={str('bgImagePath')}
              onChange={(p) => setParam('bgImagePath', p)}
              showToast={props.showToast}
            />
          ) : null}
          <Slider
            label={tr('Làm mịn viền')}
            value={num('feather', 3)}
            min={0}
            max={20}
            format={(v) => `${v}px`}
            onChange={(v) => setParam('feather', v)}
          />
        </div>
      )

    case 'change-bg':
      return (
        <div className="space-y-3">
          <BgImagePicker
            value={str('bgImagePath')}
            onChange={(p) => setParam('bgImagePath', p)}
            showToast={props.showToast}
          />
          <p className="text-[11px] leading-relaxed text-slate-500">
            {tr('Không chọn ảnh nền thì nhập prompt ở ô PROMPT H3 bên dưới — AI tạo nền từ prompt rồi ghép chủ thể lên.')}
          </p>
          <Slider
            label={tr('Làm mịn viền')}
            value={num('feather', 3)}
            min={0}
            max={20}
            format={(v) => `${v}px`}
            onChange={(v) => setParam('feather', v)}
          />
          <Toggle
            label={tr('Hòa sáng với nền mới bằng AI')}
            value={bool('blendEdges', true)}
            onChange={(v) => setParam('blendEdges', v)}
            hint={tr('đổ bóng + khớp màu nhiệt')}
          />
        </div>
      )

    case 'auto-balance':
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label={tr('Chế độ cân bằng')}>
              <select
                value={str('mode', 'auto')}
                onChange={(e) => setParam('mode', e.target.value)}
                className={inputCls}
              >
                <option value="auto">{tr('Tự động chuẩn')}</option>
                <option value="reference">{tr('Theo ảnh mẫu')}</option>
              </select>
            </Field>
            <Field label={tr('Cường độ')}>
              <select
                value={String(num('strength', 80))}
                onChange={(e) => setParam('strength', Number(e.target.value))}
                className={inputCls}
              >
                <option value="60">60%</option>
                <option value="80">80%</option>
                <option value="100">100%</option>
              </select>
            </Field>
          </div>
          {str('mode', 'auto') === 'reference' ? (
            <BgImagePicker
              label={tr('Ảnh mẫu (mọi ảnh khớp theo ảnh này)')}
              value={str('referencePath')}
              onChange={(p) => setParam('referencePath', p)}
              showToast={props.showToast}
            />
          ) : null}
          <Slider
            label={tr('Nhiệt độ màu (Temp)')}
            value={num('temp', 0)}
            min={-100}
            max={100}
            format={(v) => (v === 0 ? tr('Tự động') : v > 0 ? `+${v}` : `${v}`)}
            onChange={(v) => setParam('temp', v)}
          />
          <Slider
            label="Tint"
            value={num('tint', 0)}
            min={-100}
            max={100}
            format={(v) => (v === 0 ? tr('Tự động') : v > 0 ? `+${v}` : `${v}`)}
            onChange={(v) => setParam('tint', v)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Slider
              label={tr('Độ sáng')}
              value={num('brightness', 0)}
              min={-100}
              max={100}
              format={(v) => (v === 0 ? tr('Tự động') : v > 0 ? `+${v}` : `${v}`)}
              onChange={(v) => setParam('brightness', v)}
            />
            <Slider
              label={tr('Tương phản')}
              value={num('contrast', 0)}
              min={-100}
              max={100}
              format={(v) => (v === 0 ? tr('Tự động') : v > 0 ? `+${v}` : `${v}`)}
              onChange={(v) => setParam('contrast', v)}
            />
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500">
            {tr('AI tự tính từng ảnh và đưa về mức chuẩn đồng đều; kéo thanh để chỉnh tay thêm.')}
          </p>
        </div>
      )

    case 'preset-lut':
      return (
        <LutParams
          params={params}
          setParam={setParam}
          previewPath={props.previewPath}
          showToast={props.showToast}
        />
      )

    case 'lighting': {
      const ai = bool('aiRelight')
      return (
        <div className="space-y-3">
          <Slider
            label={tr('Độ sáng')}
            value={num('brightness', 0)}
            min={-100}
            max={100}
            format={(v) => (v > 0 ? `+${v}` : `${v}`)}
            onChange={(v) => setParam('brightness', v)}
          />
          <Slider
            label={tr('Tương phản')}
            value={num('contrast', 0)}
            min={-100}
            max={100}
            format={(v) => (v > 0 ? `+${v}` : `${v}`)}
            onChange={(v) => setParam('contrast', v)}
          />
          <Slider
            label={tr('Độ bão hòa')}
            value={num('saturation', 0)}
            min={-100}
            max={100}
            format={(v) => (v > 0 ? `+${v}` : `${v}`)}
            onChange={(v) => setParam('saturation', v)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Slider
              label="Temp"
              value={num('temp', 0)}
              min={-100}
              max={100}
              format={(v) => (v > 0 ? `+${v}` : `${v}`)}
              onChange={(v) => setParam('temp', v)}
            />
            <Slider
              label="Tint"
              value={num('tint', 0)}
              min={-100}
              max={100}
              format={(v) => (v > 0 ? `+${v}` : `${v}`)}
              onChange={(v) => setParam('tint', v)}
            />
          </div>
          {mode === 'single' ? (
            <>
              <Toggle
                label={tr('Đổi sáng thật bằng AI')}
                value={ai}
                onChange={(v) => setParam('aiRelight', v)}
                hint={tr('chạy trong hàng đợi')}
              />
              {ai ? (
                <Field label={tr('Ánh sáng mới')}>
                  <input
                    value={str('relightRequest')}
                    onChange={(e) =>
                      setParam('relightRequest', e.target.value)
                    }
                    placeholder={tr('vd: nắng hoàng hôn ấm từ bên trái')}
                    className={inputCls}
                  />
                </Field>
              ) : null}
            </>
          ) : (
            <p className="text-[11px] leading-relaxed text-slate-500">
              {tr('Hàng loạt chỉ chạy phần chỉnh sáng nhanh. Đổi sáng thật bằng AI nằm ở Ảnh đơn.')}
            </p>
          )}
        </div>
      )
    }

    case 'variant':
      return (
        <ExpressionParams params={params} setParam={setParam} />
      )

    case 'style':
      return (
        <div className="space-y-3">
          <Field label={tr('Phong cách')}>
            <ChoiceRow
              options={EDIT_STYLES.map((s) => ({
                value: s.name,
                label: s.name,
              }))}
              value={str('styleName', tr('Điện ảnh'))}
              onChange={(v) => setParam('styleName', v)}
            />
          </Field>
          {strengthSlider}
        </div>
      )

    case 'straighten-crop': {
      const auto = bool('autoStraighten', true)
      return (
        <div className="space-y-3">
          <Toggle
            label={tr('Tự động căn thẳng chân trời')}
            value={auto}
            onChange={(v) => setParam('autoStraighten', v)}
          />
          {!auto ? (
            <Slider
              label={tr('Góc xoay tay')}
              value={num('manualAngle', 0)}
              min={-30}
              max={30}
              step={0.5}
              format={(v) => `${v}°`}
              onChange={(v) => setParam('manualAngle', v)}
            />
          ) : null}
          <Field label={tr('Tỷ lệ cắt')}>
            <ChoiceRow
              options={CROP_RATIOS}
              value={str('ratio', '4:5')}
              onChange={(v) => setParam('ratio', v)}
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={tr('Vị trí cắt')}>
              <select
                value={str('position', 'center')}
                onChange={(e) => setParam('position', e.target.value)}
                className={inputCls}
              >
                <option value="center">{tr('Giữa')}</option>
                <option value="top">{tr('Trên')}</option>
                <option value="bottom">{tr('Dưới')}</option>
                <option value="left">{tr('Trái')}</option>
                <option value="right">{tr('Phải')}</option>
              </select>
            </Field>
            <Field label={tr('Góc xoay tối đa')}>
              <select
                value={String(num('maxAngle', 15))}
                onChange={(e) => setParam('maxAngle', Number(e.target.value))}
                className={inputCls}
              >
                <option value="10">±10°</option>
                <option value="15">±15°</option>
                <option value="30">±30°</option>
              </select>
            </Field>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500">
            {tr('Ảnh không rõ chân trời sẽ giữ nguyên góc và ghi chú trong kết quả.')}
          </p>
        </div>
      )
    }

    case 'remove-watermark': {
      const regionMode = str('regionMode', 'box') as 'box' | 'mask' | 'auto'
      return (
        <div className="space-y-3">
          <Field label={tr('Vùng watermark')}>
            <ChoiceRow
              options={[
                { value: 'box', label: tr('Khung chữ nhật') },
                { value: 'mask', label: tr('Vẽ mask') },
                { value: 'auto', label: tr('Tự động tìm'), badge: 'API' },
              ]}
              value={regionMode}
              onChange={(v) => {
                setParam('regionMode', v)
                props.onRegionModeChange(v)
              }}
            />
          </Field>
          {regionMode === 'auto' && mode === 'single' ? (
            <button
              className={smallBtnCls}
              disabled={!props.previewPath || props.autoDetectBusy}
              onClick={props.onAutoDetectWatermark}
            >
              {props.autoDetectBusy ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <Sparkles size={12} />
              )}
              Tìm watermark ngay
            </button>
          ) : null}
          {mode === 'batch' ? (
            <Toggle
              label={tr('1 mask dùng chung cho cả batch')}
              value={bool('sharedMask', true)}
              onChange={(v) => setParam('sharedMask', v)}
              hint={tr('watermark cùng vị trí')}
            />
          ) : null}
          <Slider
            label={tr('Mức sửa')}
            value={num('strength', 0.7)}
            min={0.1}
            max={1}
            step={0.05}
            format={strengthFmt}
            onChange={(v) => setParam('strength', v)}
          />
          <p className="text-[11px] leading-relaxed text-slate-500">
            {tr('AI lấp vùng watermark theo bối cảnh xung quanh; ngoài vùng mask giữ nguyên 100%.')}
          </p>
        </div>
      )
    }

    case 'logo':
      return (
        <div className="space-y-3">
          <Field label={tr('File logo (PNG nền trong suốt)')}>
            <div className="flex gap-2">
              <input
                value={str('logoPath')}
                onChange={(e) => setParam('logoPath', e.target.value)}
                placeholder={tr('Chưa chọn logo')}
                className={inputCls}
              />
              <button
                className={`${smallBtnCls} shrink-0`}
                onClick={() => {
                  void editApi()
                    .pickLogo()
                    .then((p) => {
                      if (p) setParam('logoPath', p)
                    })
                    .catch((e) =>
                      props.showToast(tf('Chọn logo thất bại: {0}', errText(e)))
                    )
                }}
              >
                <FolderOpen size={12} /> {tr('Chọn…')}
              </button>
            </div>
          </Field>
          <Field label={tr('Vị trí')}>
            <ChoiceRow
              options={[
                { value: 'tl', label: tr('Trên trái') },
                { value: 'tr', label: tr('Trên phải') },
                { value: 'bl', label: tr('Dưới trái') },
                { value: 'br', label: tr('Dưới phải') },
                { value: 'center', label: tr('Giữa') },
              ]}
              value={str('position', 'br')}
              onChange={(v) => setParam('position', v)}
            />
          </Field>
          <Slider
            label={tr('Kích thước (% chiều rộng ảnh)')}
            value={num('scalePct', 15)}
            min={3}
            max={60}
            format={(v) => `${v}%`}
            onChange={(v) => setParam('scalePct', v)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Slider
              label={tr('Độ rõ')}
              value={num('opacity', 90)}
              min={5}
              max={100}
              format={(v) => `${v}%`}
              onChange={(v) => setParam('opacity', v)}
            />
            <Slider
              label={tr('Lề')}
              value={num('marginPx', 24)}
              min={0}
              max={200}
              format={(v) => `${v}px`}
              onChange={(v) => setParam('marginPx', v)}
            />
          </div>
        </div>
      )

    case 'compress': {
      const fmt = str('format', 'jpg')
      return (
        <div className="space-y-3">
          <Field label={tr('Định dạng ra')}>
            <ChoiceRow
              options={[
                { value: 'jpg', label: 'JPG' },
                { value: 'png', label: 'PNG' },
                { value: 'webp', label: 'WebP' },
              ]}
              value={fmt}
              onChange={(v) => setParam('format', v)}
            />
          </Field>
          {fmt !== 'png' ? (
            <Slider
              label={tr('Chất lượng')}
              value={num('quality', 85)}
              min={30}
              max={100}
              onChange={(v) => setParam('quality', v)}
            />
          ) : null}
          <Field label={tr('Cạnh dài tối đa (px, trống = giữ nguyên)')}>
            <input
              type="number"
              min={0}
              step={100}
              value={
                typeof params.maxLongEdge === 'number'
                  ? params.maxLongEdge
                  : ''
              }
              onChange={(e) => {
                const v = Number(e.target.value)
                setParam(
                  'maxLongEdge',
                  e.target.value === '' || !Number.isFinite(v) || v <= 0
                    ? undefined
                    : v
                )
              }}
              placeholder="vd 2048"
              className={inputCls}
            />
          </Field>
        </div>
      )
    }

    case 'collage':
      return (
        <CollageParams
          params={params}
          setParam={setParam}
          sourceCount={props.sourceCount}
          mode={mode}
        />
      )

    case 'face-swap':
      return (
        <div className="space-y-3">
          <BgImagePicker
            label={tr('Ảnh mặt nguồn (khuôn mặt muốn ghép vào)')}
            value={str('faceSourcePath')}
            onChange={(p) => setParam('faceSourcePath', p)}
            showToast={props.showToast}
          />
          <Toggle
            label={tr('Ghép mọi khuôn mặt trong ảnh (tắt = chỉ mặt lớn nhất)')}
            value={bool('swapAllFaces', false)}
            onChange={(v) => setParam('swapAllFaces', v)}
          />
          <p className="text-[11px] leading-relaxed text-slate-500">
            {tr('Ảnh mặt nguồn nên rõ mặt, nhìn thẳng, đủ sáng. Lần đầu chạy app tải model ghép mặt (~730 MB) rồi dùng offline. Muốn mặt nét hơn sau khi ghép, chạy tiếp Hậu kỳ chân dung hoặc Upscale.')}
          </p>
        </div>
      )

    case 'outfit-change':
      return (
        <div className="space-y-3">
          <BgImagePicker
            label={tr('Ảnh trang phục (mẫu mặc sẵn hoặc ảnh sản phẩm)')}
            value={str('outfitImagePath')}
            onChange={(p) => setParam('outfitImagePath', p)}
            showToast={props.showToast}
          />
          {str('outfitImagePath') ? (
            <Toggle
              label={tr('Tách trang phục sạch từ ảnh đính kèm trước khi mặc')}
              value={bool('extractOutfit', true)}
              onChange={(v) => setParam('extractOutfit', v)}
            />
          ) : null}
          <Field label={tr('Mô tả trang phục (khi không có ảnh, hoặc bổ sung)')}>
            <input
              value={str('outfitText')}
              onChange={(e) => setParam('outfitText', e.target.value)}
              placeholder={tr('vd: áo dài trắng thêu hoa sen, váy dạ hội đỏ xẻ tà…')}
              className={inputCls}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[
                tr('áo dài trắng thêu hoa sen'),
                tr('váy dạ hội đỏ xẻ tà'),
                tr('vest đen lịch lãm'),
                tr('áo thun trắng và quần jean'),
                tr('váy hoa mùa hè'),
                tr('áo khoác phao ấm'),
                tr('đầm cưới trắng ren'),
                tr('đồ thể thao năng động'),
              ].map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setParam('outfitText', ex)}
                  className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300 transition hover:bg-slate-700"
                >
                  {ex}
                </button>
              ))}
            </div>
          </Field>
          <Slider
            label={tr('Mức thay trang phục')}
            value={num('strength', 0.85)}
            min={0.3}
            max={1}
            step={0.05}
            format={strengthFmt}
            onChange={(v) => setParam('strength', v)}
          />
          <p className="text-[11px] leading-relaxed text-slate-500">
            {tr('Có ảnh trang phục thì người trong ảnh nguồn sẽ mặc đúng bộ đó; chỉ gõ mô tả thì H3 tự tạo trang phục theo mô tả. Mô tả tiếng Việt được Agent dịch sang tiếng Anh giàu chi tiết. Giữ nguyên mặt, tư thế và bối cảnh.')}
          </p>
        </div>
      )

    case 'describe':
      return (
        <p className="text-[11px] leading-relaxed text-slate-500">
          {tr('AI đọc ảnh và viết mô tả tiếng Việt kèm gợi ý sửa. Kết quả hiện trên card, bấm Sao chép để lấy text làm prompt.')}
        </p>
      )

    default:
      return null
  }
}

/** Biểu cảm: bấm chip để chọn/bỏ chọn biểu cảm mẫu, thêm biểu cảm
 *  khác bằng text. Số ảnh ra = tổng biểu cảm đã chọn. */
function ExpressionParams({
  params,
  setParam,
}: {
  params: Record<string, unknown>
  setParam: (key: string, value: unknown) => void
}) {
  const num = (k: string, fb: number) => numParam(params, k, fb)
  const [draft, setDraft] = useState('')
  const selected: number[] = Array.isArray(params.selectedExpressions)
    ? (params.selectedExpressions as number[])
    : [0, 1, 2, 3]
  const customs: string[] = Array.isArray(params.customExpressions)
    ? (params.customExpressions as string[])
    : []
  const total = selected.length + customs.length
  const toggle = (i: number) => {
    setParam(
      'selectedExpressions',
      selected.includes(i)
        ? selected.filter((x) => x !== i)
        : [...selected, i].sort((a, b) => a - b)
    )
  }
  const addCustom = () => {
    const t = draft.trim()
    if (!t) return
    setParam('customExpressions', [...customs, t])
    setDraft('')
  }
  return (
    <div className="space-y-3">
      <Field label={tf('Biểu cảm mẫu — đã chọn {0}', total)}>
        <div className="flex flex-wrap gap-1.5">
          {EXPRESSION_LABELS.map((label, i) => {
            const on = selected.includes(i)
            return (
              <button
                key={label}
                type="button"
                onClick={() => toggle(i)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  on
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
                }`}
              >
                {on ? '✓ ' : ''}
                {label}
              </button>
            )
          })}
        </div>
      </Field>
      <Field label={tr('Thêm biểu cảm khác')}>
        <div className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addCustom()
            }}
            placeholder={tr('vd: khóc rơm rớm nước mắt, lè lưỡi tinh nghịch')}
            className={inputCls}
          />
          <button type="button" onClick={addCustom} className={smallBtnCls}>
            {tr('Thêm')}
          </button>
        </div>
        {customs.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {customs.map((c, i) => (
              <span
                key={`${c}-${i}`}
                className="inline-flex items-center gap-1 rounded-full bg-emerald-600/80 px-2.5 py-1 text-[11px] font-medium text-white"
              >
                {c}
                <button
                  type="button"
                  aria-label={tr('Bỏ biểu cảm này')}
                  onClick={() =>
                    setParam(
                      'customExpressions',
                      customs.filter((_, j) => j !== i)
                    )
                  }
                  className="text-white/80 hover:text-white"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        ) : null}
      </Field>
      <Slider
        label={tr('Mức biểu cảm')}
        value={num('strength', 0.5)}
        min={0.1}
        max={1}
        step={0.05}
        format={strengthFmt}
        onChange={(v) => setParam('strength', v)}
      />
      <p className="text-[11px] leading-relaxed text-slate-500">
        {total === 0
          ? tr('Chưa chọn biểu cảm nào — bấm vào biểu cảm mẫu để chọn.')
          : tf('Sẽ tạo {0} ảnh, mỗi ảnh một biểu cảm — giữ nguyên người, tư thế, trang phục và bối cảnh, chỉ đổi nét mặt.', total)}{' '}
        Biểu cảm tự thêm gõ tiếng Việt cũng được — app tự dịch sang mô
        tả tiếng Anh cho H3.
      </p>
    </div>
  )
}

/** Ghép ảnh: chọn số ảnh trước (2–9), rồi chọn mẫu bố cục khung
 *  dọc/ngang (5 mẫu mỗi hướng), tỉ lệ khung theo hướng mẫu. */
function CollageParams({
  params,
  setParam,
  sourceCount,
  mode,
}: {
  params: Record<string, unknown>
  setParam: (key: string, value: unknown) => void
  sourceCount: number
  mode: 'single' | 'batch'
}) {
  const num = (k: string, fb: number) => numParam(params, k, fb)
  const str = (k: string, fb = '') => strParam(params, k, fb)
  const clampCount = (n: number) => Math.max(2, Math.min(9, n))
  const count =
    typeof params.collageCount === 'number'
      ? clampCount(params.collageCount)
      : clampCount(sourceCount || 2)
  const portrait = collageLayoutsFor(count, 'portrait')
  const landscape = collageLayoutsFor(count, 'landscape')
  const layoutId = str('layoutId', portrait[0]?.id ?? AUTO_LAYOUT_ID)
  const selected = collageLayoutById(layoutId)
  const valid =
    layoutId === AUTO_LAYOUT_ID || (selected && selected.count === count)
  const orientation: CollageOrientation =
    selected && selected.count === count ? selected.orientation : 'portrait'
  const aspects =
    orientation === 'portrait'
      ? COLLAGE_ASPECTS_PORTRAIT
      : COLLAGE_ASPECTS_LANDSCAPE
  const aspect = str('aspect', orientation === 'portrait' ? '3:4' : '4:3')
  // Bố cục/tỉ lệ hết khớp khi đổi số ảnh -> tự chỉnh về mẫu hợp lệ.
  useEffect(() => {
    if (!valid && portrait[0]) setParam('layoutId', portrait[0].id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valid, count])
  useEffect(() => {
    if (!aspects.some((a) => a.value === aspect)) {
      setParam('aspect', orientation === 'portrait' ? '3:4' : '4:3')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orientation, aspect])
  const pickLayout = (l: CollageLayout) => setParam('layoutId', l.id)
  const group = (
    label: string,
    list: CollageLayout[],
    ratio: string
  ) => (
    <Field label={label}>
      <div className="grid grid-cols-6 gap-1.5">
        {list.map((l) => (
          <button
            key={l.id}
            type="button"
            title={tr(l.name)}
            onClick={() => pickLayout(l)}
            className={`rounded-md border p-1 transition ${
              layoutId === l.id
                ? 'border-indigo-500 bg-indigo-500/15'
                : 'border-slate-800 bg-slate-900 hover:border-slate-600'
            }`}
          >
            <LayoutThumb layout={l} ratio={ratio} />
            <span className="mt-0.5 block truncate text-center text-[8px] leading-tight text-slate-400">
              {tr(l.name)}
            </span>
          </button>
        ))}
      </div>
    </Field>
  )
  return (
    <div className="space-y-3">
      <Field label={tr('Số ảnh ghép')}>
        <ChoiceRow
          options={[2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({
            value: String(n),
            label: String(n),
          }))}
          value={String(count)}
          onChange={(v) => {
                const n = Number(v)
                setParam('collageCount', n)
                setParam('layoutId', `p${n}-1`)
                setParam('aspect', '3:4')
              }}
        />
        <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
          {sourceCount < count
            ? tf('Đang có {0} ảnh nguồn — cần thêm {1} ảnh nữa.', sourceCount, count - sourceCount)
            : sourceCount > count
              ? tf('Đang có {0} ảnh nguồn — sẽ dùng {1} ảnh đầu.', sourceCount, count)
              : mode === 'single'
                ? tr('Thêm ảnh ở phần Ảnh nguồn, số trong ô là thứ tự ảnh.')
                : tr('Số trong ô là thứ tự ảnh.')}
        </p>
      </Field>
      {group(tr('Mẫu khung dọc'), portrait, '3 / 4')}
      {group(tr('Mẫu khung ngang'), landscape, '4 / 3')}
      <button
        type="button"
        onClick={() => setParam('layoutId', AUTO_LAYOUT_ID)}
        className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
          layoutId === AUTO_LAYOUT_ID
            ? 'bg-indigo-600 text-white'
            : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
        }`}
      >
        {tr('Lưới tự động')}
      </button>
      <Field label={tr('Tỉ lệ khung hình')}>
        <ChoiceRow
          options={aspects}
          value={aspect}
          onChange={(v) => setParam('aspect', v)}
        />
      </Field>
      <Field label={tr('Kích thước ra (cạnh dài)')}>
        <ChoiceRow
          options={[
            { value: '1024', label: '1024' },
            { value: '2048', label: '2048' },
            { value: '3072', label: '3072' },
            { value: '4096', label: '4096' },
          ]}
          value={String(num('outputLongEdge', 2048))}
          onChange={(v) => setParam('outputLongEdge', Number(v))}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Slider
          label={tr('Khoảng cách')}
          value={num('gap', 8)}
          min={0}
          max={64}
          format={(v) => `${v}px`}
          onChange={(v) => setParam('gap', v)}
        />
        <Field label={tr('Màu nền')}>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={str('bgColor', '#111827')}
              onChange={(e) => setParam('bgColor', e.target.value)}
              className="h-9 w-12 cursor-pointer rounded border border-slate-700 bg-slate-900"
            />
            <span className="text-xs text-slate-400">
              {str('bgColor', '#111827')}
            </span>
          </div>
        </Field>
      </div>
    </div>
  )
}

/** Hình thu nhỏ bố cục: các ô đánh số theo thứ tự ảnh. */
function LayoutThumb({ layout, ratio }: { layout: CollageLayout; ratio: string }) {
  return (
    <div
      className="relative w-full overflow-hidden rounded-[3px] bg-slate-950"
      style={{ aspectRatio: ratio }}
    >
      {layout.rects.map((r, i) => (
        <div
          key={i}
          className="absolute flex items-center justify-center rounded-[1px] bg-indigo-400/70 text-[7px] font-bold text-white"
          style={{
            left: `calc(${r[0] * 100}% + 0.5px)`,
            top: `calc(${r[1] * 100}% + 0.5px)`,
            width: `calc(${r[2] * 100}% - 1px)`,
            height: `calc(${r[3] * 100}% - 1px)`,
          }}
        >
          {i + 1}
        </div>
      ))}
    </div>
  )
}

/** Chọn ảnh nền/mẫu: ô đường dẫn + nút chọn + thumbnail. */
function BgImagePicker({
  label = tr('Ảnh nền'),
  value,
  onChange,
  showToast,
}: {
  label?: string
  value: string
  onChange: (path: string) => void
  showToast: (msg: string) => void
}) {
  const [thumb, setThumb] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    if (!value) {
      setThumb(null)
      return
    }
    editDataUrl(value, 240)
      .then((u) => {
        if (!cancelled) setThumb(u)
      })
      .catch(() => {
        if (!cancelled) setThumb(null)
      })
    return () => {
      cancelled = true
    }
  }, [value])
  return (
    <Field label={label}>
      <div className="flex items-start gap-2">
        {thumb ? (
          <img
            src={thumb}
            alt=""
            className="h-10 w-14 shrink-0 rounded border border-slate-700 object-cover"
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="flex gap-2">
            <input
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder={tr('Chưa chọn ảnh')}
              className={inputCls}
            />
            <button
              className={`${smallBtnCls} shrink-0`}
              onClick={() => {
                void editApi()
                  .pickImage()
                  .then((p) => {
                    if (p) onChange(p)
                  })
                  .catch((e) =>
                    showToast(tf('Chọn ảnh thất bại: {0}', errText(e)))
                  )
              }}
            >
              <FolderOpen size={12} /> {tr('Chọn…')}
            </button>
          </div>
          {value ? (
            <p className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
              <span className="truncate">{baseName(value)}</span>
              <button
                className="shrink-0 text-red-400 hover:text-red-300"
                onClick={() => onChange('')}
              >
                {tr('Xóa ảnh nền')}
              </button>
            </p>
          ) : null}
        </div>
      </div>
    </Field>
  )
}

/** Preset / LUT: lưới xem trước trên ảnh đầu + chọn file .cube. */
function LutParams({
  params,
  setParam,
  previewPath,
  showToast,
}: {
  params: Record<string, unknown>
  setParam: (key: string, value: unknown) => void
  previewPath: string | null
  showToast: (msg: string) => void
}) {
  const [presets, setPresets] = useState<{ id: string; name: string }[]>([])
  const [previews, setPreviews] = useState<Record<string, string>>({})
  const [original, setOriginal] = useState<string | null>(null)
  const strength = numParam(params, 'strength', 70)
  const presetId = strParam(params, 'presetId')
  const cubePath = strParam(params, 'cubePath')
  const debounceRef = useRef<number | null>(null)

  useEffect(() => {
    let cancelled = false
    editApi()
      .lutPresets()
      .then((list) => {
        if (!cancelled) setPresets(list)
      })
      .catch(() => {
        if (!cancelled) setPresets([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Xem trước: ảnh gốc + từng preset áp lên ảnh đầu danh sách.
  useEffect(() => {
    if (!previewPath) {
      setOriginal(null)
      setPreviews({})
      return
    }
    let cancelled = false
    editDataUrl(previewPath, 320)
      .then((u) => {
        if (!cancelled) setOriginal(u)
      })
      .catch(() => undefined)
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current)
    }
    debounceRef.current = window.setTimeout(() => {
      void (async () => {
        const next: Record<string, string> = {}
        for (const p of presets) {
          if (cancelled) return
          try {
            next[p.id] = await editApi().previewLut(
              previewPath,
              p.id,
              '',
              strength
            )
          } catch {
            // preset lỗi thì bỏ qua ô xem trước đó
          }
        }
        if (cubePath && !cancelled) {
          try {
            next.__cube = await editApi().previewLut(
              previewPath,
              '',
              cubePath,
              strength
            )
          } catch {
            // ignore
          }
        }
        if (!cancelled) setPreviews(next)
      })()
    }, 250)
    return () => {
      cancelled = true
    }
  }, [previewPath, presets, strength, cubePath])

  const tileCls = (active: boolean) =>
    `overflow-hidden rounded-lg border text-left ${
      active
        ? 'border-indigo-500 ring-1 ring-indigo-500'
        : 'border-slate-700 hover:border-slate-500'
    }`

  return (
    <div className="space-y-3">
      <Field label={tr('Preset màu (xem trước trên ảnh đầu danh sách)')}>
        <div className="grid grid-cols-3 gap-2">
          <button
            className={tileCls(!presetId && !cubePath)}
            onClick={() => {
              setParam('presetId', '')
              setParam('cubePath', '')
            }}
          >
            {original ? (
              <img
                src={original}
                alt=""
                className="h-11 w-full object-cover"
              />
            ) : (
              <div className="h-11 w-full bg-slate-800" />
            )}
            <span className="block px-1.5 py-1 text-[10px] text-slate-300">
              {tr('Gốc')}
            </span>
          </button>
          {presets.map((p) => (
            <button
              key={p.id}
              className={tileCls(presetId === p.id && !cubePath)}
              onClick={() => {
                setParam('presetId', p.id)
                setParam('cubePath', '')
              }}
            >
              {previews[p.id] ? (
                <img
                  src={previews[p.id]}
                  alt=""
                  className="h-11 w-full object-cover"
                />
              ) : (
                <div className="flex h-11 w-full items-center justify-center bg-slate-800 text-[10px] text-slate-500">
                  {previewPath ? '…' : tr('Chưa có ảnh')}
                </div>
              )}
              <span
                className={`block px-1.5 py-1 text-[10px] ${
                  presetId === p.id && !cubePath
                    ? 'font-semibold text-indigo-200'
                    : 'text-slate-300'
                }`}
              >
                {p.name}
                {presetId === p.id && !cubePath ? ' ✓' : ''}
              </span>
            </button>
          ))}
          {cubePath ? (
            <button
              className={tileCls(true)}
              onClick={() => setParam('presetId', '')}
            >
              {previews.__cube ? (
                <img
                  src={previews.__cube}
                  alt=""
                  className="h-11 w-full object-cover"
                />
              ) : (
                <div className="h-11 w-full bg-slate-800" />
              )}
              <span className="block truncate px-1.5 py-1 text-[10px] font-semibold text-indigo-200">
                {baseName(cubePath)} ✓
              </span>
            </button>
          ) : null}
        </div>
      </Field>
      <div className="flex gap-2">
        <input
          value={cubePath}
          onChange={(e) => setParam('cubePath', e.target.value)}
          placeholder={tr('File .cube của bạn (để trống = dùng preset)')}
          className={inputCls}
        />
        <button
          className={`${smallBtnCls} shrink-0`}
          onClick={() => {
            void editApi()
              .pickCube()
              .then((p) => {
                if (p) {
                  setParam('cubePath', p)
                  setParam('presetId', '')
                }
              })
              .catch((e) =>
                showToast(tf('Chọn file .cube thất bại: {0}', errText(e)))
              )
          }}
        >
          <FolderOpen size={12} /> {tr('Chọn .cube…')}
        </button>
      </div>
      <Slider
        label={tr('Cường độ')}
        value={strength}
        min={0}
        max={100}
        format={(v) => `${v}%`}
        onChange={(v) => setParam('strength', v)}
      />
      <p className="text-[11px] leading-relaxed text-slate-500">
        {tr('Bấm chạy là áp preset lên toàn bộ danh sách.')}
      </p>
    </div>
  )
}
