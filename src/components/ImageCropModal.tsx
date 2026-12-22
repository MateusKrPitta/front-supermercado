import { useState, useRef, useEffect, useCallback } from 'react'
import type { FC } from 'react'
import { Crop, X, Check, RotateCcw, Scissors, Loader2 } from 'lucide-react'
import { loadImage } from '../services/backgroundRemovalService'

export interface CropResult {
  dataUrl: string
  width: number
  height: number
  originalWidth: number
  originalHeight: number
}

interface ImageCropModalProps {
  isOpen: boolean
  imageSrc: string
  imageName?: string
  onClose: () => void
  onApply: (result: CropResult) => void
}

type AspectPreset = {
  id: string
  label: string
  ratio: number | null // null = livre
}

const ASPECT_PRESETS: AspectPreset[] = [
  { id: 'free', label: 'Livre', ratio: null },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '3:4', label: '3:4', ratio: 3 / 4 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
]

// Retângulo normalizado (0..1 relativo às dimensões naturais da imagem)
interface NormalizedRect {
  x: number
  y: number
  w: number
  h: number
}

const MIN_NORM = 0.04

export const ImageCropModal: FC<ImageCropModalProps> = ({
  isOpen,
  imageSrc,
  imageName,
  onClose,
  onApply,
}) => {
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null)
  const [imgError, setImgError] = useState(false)
  const [isApplying, setIsApplying] = useState(false)
  const [aspectRatio, setAspectRatio] = useState<number | null>(null)
  const [crop, setCrop] = useState<NormalizedRect>({ x: 0, y: 0, w: 1, h: 1 })

  const stageRef = useRef<HTMLDivElement>(null)

  // Carregar imagem ao abrir
  useEffect(() => {
    if (!isOpen || !imageSrc) return
    let cancelled = false
    setImgEl(null)
    setImgError(false)
    setAspectRatio(null)
    setCrop({ x: 0, y: 0, w: 1, h: 1 })

    loadImage(imageSrc)
      .then((loaded) => {
        if (!cancelled) {
          setImgEl(loaded)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setImgError(true)
        }
      })

    return () => {
      cancelled = true
    }
  }, [isOpen, imageSrc])

  // Aplicar proporção predefinida centralizada
  const handleSelectAspect = (ratio: number | null) => {
    setAspectRatio(ratio)
    if (!ratio || !imgEl) return

    const natW = imgEl.naturalWidth
    const natH = imgEl.naturalHeight
    const imgAspect = natW / natH

    // Em coordenadas normalizadas: (w * natW) / (h * natH) = ratio => w / h = ratio / imgAspect
    const normRatio = ratio / imgAspect

    let w = 0.85
    let h = w / normRatio
    if (h > 0.85) {
      h = 0.85
      w = h * normRatio
    }
    if (w > 1) {
      w = 1
      h = w / normRatio
    }
    if (h > 1) {
      h = 1
      w = h * normRatio
    }

    setCrop({
      x: (1 - w) / 2,
      y: (1 - h) / 2,
      w,
      h,
    })
  }

  // Aparar bordas transparentes automaticamente (útil após remover fundo com IA)
  const handleAutoTrimTransparent = () => {
    if (!imgEl) return
    const natW = imgEl.naturalWidth
    const natH = imgEl.naturalHeight
    const canvas = document.createElement('canvas')
    canvas.width = natW
    canvas.height = natH
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.drawImage(imgEl, 0, 0)
    try {
      const { data } = ctx.getImageData(0, 0, natW, natH)
      let minX = natW
      let minY = natH
      let maxX = -1
      let maxY = -1

      for (let y = 0; y < natH; y++) {
        for (let x = 0; x < natW; x++) {
          const alpha = data[(y * natW + x) * 4 + 3]
          if (alpha > 12) {
            if (x < minX) minX = x
            if (x > maxX) maxX = x
            if (y < minY) minY = y
            if (y > maxY) maxY = y
          }
        }
      }

      if (maxX >= minX && maxY >= minY) {
        const pad = 2
        const x0 = Math.max(0, minX - pad)
        const y0 = Math.max(0, minY - pad)
        const x1 = Math.min(natW, maxX + 1 + pad)
        const y1 = Math.min(natH, maxY + 1 + pad)
        setAspectRatio(null)
        setCrop({
          x: x0 / natW,
          y: y0 / natH,
          w: Math.max(MIN_NORM, (x1 - x0) / natW),
          h: Math.max(MIN_NORM, (y1 - y0) / natH),
        })
      }
    } catch {
      // Se o canvas estiver tainted por CORS sem headers, ignora silenciosamente
    }
  }

  const handleReset = () => {
    setAspectRatio(null)
    setCrop({ x: 0, y: 0, w: 1, h: 1 })
  }

  // Interação por ponteiro (mover ou redimensionar pelos 8 pontos)
  const handlePointerDown = (
    e: React.PointerEvent,
    mode: 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
  ) => {
    e.preventDefault()
    e.stopPropagation()
    if (!stageRef.current || !imgEl) return

    const rect = stageRef.current.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return

    const startClientX = e.clientX
    const startClientY = e.clientY
    const startCrop = { ...crop }
    const imgAspect = imgEl.naturalWidth / imgEl.naturalHeight
    const normRatio = aspectRatio ? aspectRatio / imgAspect : null

    const onPointerMove = (moveEvent: PointerEvent) => {
      const dx = (moveEvent.clientX - startClientX) / rect.width
      const dy = (moveEvent.clientY - startClientY) / rect.height

      if (mode === 'move') {
        const nx = Math.max(0, Math.min(1 - startCrop.w, startCrop.x + dx))
        const ny = Math.max(0, Math.min(1 - startCrop.h, startCrop.y + dy))
        setCrop({ x: nx, y: ny, w: startCrop.w, h: startCrop.h })
        return
      }

      let left = startCrop.x
      let top = startCrop.y
      let right = startCrop.x + startCrop.w
      let bottom = startCrop.y + startCrop.h

      if (mode.includes('w')) {
        left = Math.max(0, Math.min(right - MIN_NORM, startCrop.x + dx))
      }
      if (mode.includes('e')) {
        right = Math.min(1, Math.max(left + MIN_NORM, startCrop.x + startCrop.w + dx))
      }
      if (mode.includes('n')) {
        top = Math.max(0, Math.min(bottom - MIN_NORM, startCrop.y + dy))
      }
      if (mode.includes('s')) {
        bottom = Math.min(1, Math.max(top + MIN_NORM, startCrop.y + startCrop.h + dy))
      }

      let w = right - left
      let h = bottom - top

      // Manter proporção travada quando selecionada
      if (normRatio) {
        if (mode === 'n' || mode === 's') {
          w = h * normRatio
          const cx = startCrop.x + startCrop.w / 2
          left = cx - w / 2
          right = cx + w / 2
          if (left < 0) {
            left = 0
            w = Math.min(1, right)
            h = w / normRatio
          }
          if (right > 1) {
            right = 1
            w = right - left
            h = w / normRatio
          }
          if (mode === 'n') top = bottom - h
          else bottom = top + h
        } else {
          h = w / normRatio
          if (mode.includes('n')) {
            top = bottom - h
            if (top < 0) {
              top = 0
              h = bottom
              w = h * normRatio
              if (mode.includes('w')) left = right - w
              else right = left + w
            }
          } else {
            bottom = top + h
            if (bottom > 1) {
              bottom = 1
              h = 1 - top
              w = h * normRatio
              if (mode.includes('w')) left = right - w
              else right = left + w
            }
          }
        }
      }

      // Clamp final seguro
      left = Math.max(0, Math.min(1 - MIN_NORM, left))
      top = Math.max(0, Math.min(1 - MIN_NORM, top))
      w = Math.max(MIN_NORM, Math.min(1 - left, right - left))
      h = Math.max(MIN_NORM, Math.min(1 - top, bottom - top))

      setCrop({ x: left, y: top, w, h })
    }

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
  }

  // Gerar imagem recortada em alta resolução
  const handleConfirm = useCallback(() => {
    if (!imgEl || isApplying) return
    setIsApplying(true)
    try {
      const natW = imgEl.naturalWidth
      const natH = imgEl.naturalHeight
      const sx = Math.round(crop.x * natW)
      const sy = Math.round(crop.y * natH)
      const sw = Math.max(8, Math.round(crop.w * natW))
      const sh = Math.max(8, Math.round(crop.h * natH))

      const outCanvas = document.createElement('canvas')
      outCanvas.width = sw
      outCanvas.height = sh
      const ctx = outCanvas.getContext('2d')
      if (!ctx) throw new Error('Contexto 2D indisponível')

      ctx.clearRect(0, 0, sw, sh)
      ctx.drawImage(imgEl, sx, sy, sw, sh, 0, 0, sw, sh)

      const dataUrl = outCanvas.toDataURL('image/png')
      onApply({
        dataUrl,
        width: sw,
        height: sh,
        originalWidth: natW,
        originalHeight: natH,
      })
    } catch (err) {
      console.error('Erro ao recortar imagem:', err)
    } finally {
      setIsApplying(false)
    }
  }, [imgEl, crop, isApplying, onApply])

  // Atalhos: Escape cancela, Enter aplica (captura antes do modal pai)
  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      } else if (e.key === 'Enter' && imgEl) {
        e.preventDefault()
        e.stopPropagation()
        handleConfirm()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [isOpen, imgEl, onClose, handleConfirm])

  if (!isOpen) return null

  const outW = imgEl ? Math.max(1, Math.round(crop.w * imgEl.naturalWidth)) : 0
  const outH = imgEl ? Math.max(1, Math.round(crop.h * imgEl.naturalHeight)) : 0

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 select-none"
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] bg-slate-900 border border-slate-700/90 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-900/95">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-orange-600/20 border border-orange-500/40 text-orange-400 flex items-center justify-center shrink-0">
              <Crop className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-white truncate">
                Recortar Imagem
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                {imageName || 'Arraste as bordas ou cantos para escolher a área visível'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-red-600/90 text-slate-300 hover:text-white border border-slate-700 hover:border-red-500 transition cursor-pointer"
            title="Cancelar recorte (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Barra de proporções e ações rápidas */}
        <div className="px-5 py-2.5 border-b border-slate-800 bg-slate-950/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
              Proporção:
            </span>
            {ASPECT_PRESETS.map((preset) => {
              const active = aspectRatio === preset.ratio
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectAspect(preset.ratio)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    active
                      ? 'bg-orange-600 text-white border-orange-500 shadow'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                  }`}
                >
                  {preset.label}
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleAutoTrimTransparent}
              disabled={!imgEl}
              className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-40"
              title="Ajusta automaticamente o recorte removendo sobras transparentes"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Aparar Sobras</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              disabled={!imgEl}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition disabled:opacity-40"
              title="Restaurar área inteira da imagem"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Resetar</span>
            </button>
          </div>
        </div>

        {/* Área interativa de recorte */}
        <div className="flex-1 min-h-[300px] max-h-[62vh] bg-slate-950 p-6 flex items-center justify-center overflow-hidden">
          {imgError ? (
            <div className="text-center text-sm text-red-400">
              Não foi possível carregar a imagem para recorte.
            </div>
          ) : !imgEl ? (
            <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold">
              <Loader2 className="w-4 h-4 animate-spin text-orange-400" />
              <span>Carregando imagem...</span>
            </div>
          ) : (
            <div
              ref={stageRef}
              className="relative inline-block max-w-full max-h-[54vh] shadow-2xl rounded-lg"
              style={{
                backgroundImage: `
                  linear-gradient(45deg, #1e293b 25%, transparent 25%),
                  linear-gradient(-45deg, #1e293b 25%, transparent 25%),
                  linear-gradient(45deg, transparent 75%, #1e293b 75%),
                  linear-gradient(-45deg, transparent 75%, #1e293b 75%)
                `,
                backgroundSize: '20px 20px',
                backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                backgroundColor: '#0f172a',
              }}
            >
              <img
                src={imageSrc}
                alt={imageName || 'Recortar'}
                draggable={false}
                className="block max-w-full max-h-[54vh] w-auto h-auto object-contain pointer-events-none"
              />

              {/* Máscara escura fora da área selecionada (4 faixas ao redor) */}
              <div
                className="absolute left-0 right-0 top-0 bg-slate-950/65 pointer-events-none"
                style={{ height: `${crop.y * 100}%` }}
              />
              <div
                className="absolute left-0 right-0 bottom-0 bg-slate-950/65 pointer-events-none"
                style={{ height: `${(1 - crop.y - crop.h) * 100}%` }}
              />
              <div
                className="absolute left-0 bg-slate-950/65 pointer-events-none"
                style={{
                  top: `${crop.y * 100}%`,
                  height: `${crop.h * 100}%`,
                  width: `${crop.x * 100}%`,
                }}
              />
              <div
                className="absolute right-0 bg-slate-950/65 pointer-events-none"
                style={{
                  top: `${crop.y * 100}%`,
                  height: `${crop.h * 100}%`,
                  width: `${(1 - crop.x - crop.w) * 100}%`,
                }}
              />

              {/* Caixa de Recorte Interativa */}
              <div
                style={{
                  left: `${crop.x * 100}%`,
                  top: `${crop.y * 100}%`,
                  width: `${crop.w * 100}%`,
                  height: `${crop.h * 100}%`,
                }}
                onPointerDown={(e) => handlePointerDown(e, 'move')}
                className="absolute border-2 border-orange-400 cursor-move shadow-[0_0_0_1px_rgba(0,0,0,0.6)]"
              >
                {/* Grade Regra dos Terços */}
                <div className="absolute inset-0 pointer-events-none">
                  <div className="absolute top-1/3 left-0 right-0 h-px bg-white/30" />
                  <div className="absolute top-2/3 left-0 right-0 h-px bg-white/30" />
                  <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/30" />
                  <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/30" />
                </div>

                {/* 4 Cantos */}
                <div
                  onPointerDown={(e) => handlePointerDown(e, 'nw')}
                  className="absolute -top-2 -left-2 w-4 h-4 rounded-full bg-white border-2 border-orange-500 shadow cursor-nwse-resize hover:scale-125 transition-transform"
                />
                <div
                  onPointerDown={(e) => handlePointerDown(e, 'ne')}
                  className="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-white border-2 border-orange-500 shadow cursor-nesw-resize hover:scale-125 transition-transform"
                />
                <div
                  onPointerDown={(e) => handlePointerDown(e, 'sw')}
                  className="absolute -bottom-2 -left-2 w-4 h-4 rounded-full bg-white border-2 border-orange-500 shadow cursor-nesw-resize hover:scale-125 transition-transform"
                />
                <div
                  onPointerDown={(e) => handlePointerDown(e, 'se')}
                  className="absolute -bottom-2 -right-2 w-4 h-4 rounded-full bg-white border-2 border-orange-500 shadow cursor-nwse-resize hover:scale-125 transition-transform"
                />

                {/* 4 Laterais */}
                <div
                  onPointerDown={(e) => handlePointerDown(e, 'n')}
                  className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-8 h-3 rounded-full bg-white border-2 border-orange-500 shadow cursor-ns-resize"
                />
                <div
                  onPointerDown={(e) => handlePointerDown(e, 's')}
                  className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-8 h-3 rounded-full bg-white border-2 border-orange-500 shadow cursor-ns-resize"
                />
                <div
                  onPointerDown={(e) => handlePointerDown(e, 'w')}
                  className="absolute top-1/2 -left-1.5 -translate-y-1/2 w-3 h-8 rounded-full bg-white border-2 border-orange-500 shadow cursor-ew-resize"
                />
                <div
                  onPointerDown={(e) => handlePointerDown(e, 'e')}
                  className="absolute top-1/2 -right-1.5 -translate-y-1/2 w-3 h-8 rounded-full bg-white border-2 border-orange-500 shadow cursor-ew-resize"
                />
              </div>
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-900/95 flex items-center justify-between gap-3">
          <div className="text-[11px] text-slate-400 font-mono">
            {imgEl ? (
              <span>
                Recorte: <strong className="text-orange-300">{outW} × {outH} px</strong>{' '}
                <span className="text-slate-500">
                  (Original: {imgEl.naturalWidth} × {imgEl.naturalHeight} px)
                </span>
              </span>
            ) : (
              <span>Aguardando imagem...</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold border border-slate-700 transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={!imgEl || isApplying}
              className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-black shadow-lg shadow-orange-600/30 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              {isApplying ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>Aplicar Recorte</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
