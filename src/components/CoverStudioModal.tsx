import { useState, useRef, useEffect, useCallback } from 'react'
import type { FC, ChangeEvent } from 'react'
import {
  X,
  Upload,
  Sparkles,
  Zap,
  Trash2,
  Copy,
  RotateCw,
  FlipHorizontal,
  FlipVertical,
  ArrowUp,
  ArrowDown,
  ArrowUpToLine,
  ArrowDownToLine,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  Check,
  ZoomIn,
  ZoomOut,
  Sliders,
  Layers,
  Image as ImageIcon,
  Loader2,
  HelpCircle,
  Eye,
  EyeOff,
  Undo2,
  Crosshair,
  Move,
  GripVertical,
  Download,
  Type,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Maximize2,
  Minimize2,
  Smartphone,
  LayoutGrid,
  Palette,
  RotateCcw,
  Shapes,
  Crop,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  removeBackgroundAI,
  removeSolidBackground,
  loadImage,
} from '../services/backgroundRemovalService'
import { ImageCropModal } from './ImageCropModal'
import type { CropResult } from './ImageCropModal'
import { themeService, uploadService } from '../services/api'
import type { Theme } from '../types'
import { useToast } from '../context/ToastContext'
import { GOOGLE_FONTS, formatFontFamilyCss } from '../constants/googleFonts'
import {
  COVER_SHAPES,
  COVER_TEXT_PRESETS,
  getShapeSvgPointsString,
  traceShapeOnCanvas,
} from '../constants/coverShapes'
import type { ShapeKind, TextPresetDefinition } from '../constants/coverShapes'

export type CoverFormat = 'POST' | 'STORY'
type BgMode = 'solid' | 'gradient' | 'transparent'
type GradientDirection = 'to-bottom' | 'to-right' | 'to-br' | 'to-tr'

interface BaseCoverLayer {
  id: string
  name: string
  x: number
  y: number
  width: number
  rotation: number
  opacity: number
  zIndex: number
  visible?: boolean
}

export interface CoverImageLayer extends BaseCoverLayer {
  type: 'image'
  src: string
  height: number
  flipH: boolean
  flipV: boolean
  aspectRatio: number
}

export interface CoverTextLayer extends BaseCoverLayer {
  type: 'text'
  text: string
  fontFamily: string
  fontSize: number
  color: string
  fontWeight: '500' | '700' | '900'
  fontStyle: 'normal' | 'italic'
  textAlign: 'left' | 'center' | 'right'
  uppercase: boolean
  lineHeight: number
  letterSpacing: number
  strokeEnabled: boolean
  strokeColor: string
  strokeWidth: number
  shadowEnabled: boolean
  bgEnabled: boolean
  bgColor: string
  bgPaddingX: number
  bgPaddingY: number
  bgRadius: number
}

export interface CoverShapeLayer extends BaseCoverLayer {
  type: 'shape'
  shapeKind: ShapeKind
  height: number
  fillColor: string
  fillEnabled: boolean
  strokeEnabled: boolean
  strokeColor: string
  strokeWidth: number
  borderRadius: number
  shadowEnabled: boolean
}

export type CoverLayer = CoverImageLayer | CoverTextLayer | CoverShapeLayer

function ShapeSvgGraphic({
  kind,
  fill,
  stroke,
  strokeWidth = 0,
  borderRadius = 0,
  width = 100,
  height = 100,
  shadow = false,
  className = 'w-full h-full',
}: {
  kind: ShapeKind
  fill: string
  stroke?: string
  strokeWidth?: number
  borderRadius?: number
  width?: number
  height?: number
  shadow?: boolean
  className?: string
}) {
  const safeStroke = stroke && strokeWidth > 0 ? stroke : 'none'
  const safeStrokeW = stroke && strokeWidth > 0 ? strokeWidth : 0
  const svgStyle: React.CSSProperties | undefined = shadow
    ? { filter: 'drop-shadow(0 8px 16px rgba(0,0,0,0.38))' }
    : undefined

  if (kind === 'circle') {
    const pad = safeStrokeW / 2
    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        shapeRendering="geometricPrecision"
        style={svgStyle}
        className={`${className} overflow-visible`}
      >
        <ellipse
          cx={width / 2}
          cy={height / 2}
          rx={Math.max(1, width / 2 - pad)}
          ry={Math.max(1, height / 2 - pad)}
          fill={fill}
          stroke={safeStroke}
          strokeWidth={safeStrokeW}
        />
      </svg>
    )
  }

  if (kind === 'rect' || kind === 'line') {
    const pad = safeStrokeW / 2
    const rx = Math.min(borderRadius, width / 2, height / 2)
    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        shapeRendering="geometricPrecision"
        style={svgStyle}
        className={`${className} overflow-visible`}
      >
        <rect
          x={pad}
          y={pad}
          width={Math.max(1, width - safeStrokeW)}
          height={Math.max(1, height - safeStrokeW)}
          rx={rx}
          ry={rx}
          fill={fill}
          stroke={safeStroke}
          strokeWidth={safeStrokeW}
        />
      </svg>
    )
  }

  const pts = getShapeSvgPointsString(kind)
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      shapeRendering="geometricPrecision"
      style={svgStyle}
      className={`${className} overflow-visible`}
    >
      <polygon
        points={pts}
        fill={fill}
        stroke={safeStroke}
        strokeWidth={safeStrokeW}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export interface CoverStudioDraft {
  theme?: Theme | null
  format?: CoverFormat
}

interface CoverStudioModalProps {
  isOpen: boolean
  onClose: () => void
  onSaved: (theme: Theme) => void
  initialDraft?: CoverStudioDraft | null
}

const FORMAT_DEFAULTS: Record<CoverFormat, { width: number; height: number; label: string; desc: string }> = {
  POST: {
    width: 1080,
    height: 1350,
    label: 'Post',
    desc: 'Feed 4:5 (1080×1350)',
  },
  STORY: {
    width: 1080,
    height: 1920,
    label: 'Story',
    desc: 'Vertical 9:16 (1080×1920)',
  },
}

const QUICK_PALETTES = [
  { name: 'Laranja Promo', c1: '#ea580c', c2: '#9a3412', price: '#142c67' },
  { name: 'Vermelho Oferta', c1: '#dc2626', c2: '#7f1d1d', price: '#facc15' },
  { name: 'Azul Royal', c1: '#1d4ed8', c2: '#0f172a', price: '#ea580c' },
  { name: 'Verde Hortifruti', c1: '#16a34a', c2: '#14532d', price: '#ea580c' },
  { name: 'Amarelo Ouro', c1: '#facc15', c2: '#ca8a04', price: '#dc2626' },
  { name: 'Black Friday', c1: '#18181b', c2: '#020617', price: '#f97316' },
]

const TEXT_SWATCHES = ['#ffffff', '#facc15', '#f97316', '#ef4444', '#142c67', '#16a34a', '#0f172a']

const normalizeZIndices = (list: CoverLayer[]): CoverLayer[] => {
  const sorted = [...list].sort((a, b) => a.zIndex - b.zIndex)
  const zMap = new Map<string, number>()
  sorted.forEach((item, index) => {
    zMap.set(item.id, index + 1)
  })
  return list.map((item) => ({ ...item, zIndex: zMap.get(item.id) ?? 1 }))
}

const clampDimension = (value: number) => Math.max(400, Math.min(2160, Math.round(value || 1080)))

const getGradientCss = (dir: GradientDirection, c1: string, c2: string) => {
  const map: Record<GradientDirection, string> = {
    'to-bottom': 'to bottom',
    'to-right': 'to right',
    'to-br': 'to bottom right',
    'to-tr': 'to top right',
  }
  return `linear-gradient(${map[dir]}, ${c1}, ${c2})`
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number
): string[] {
  const paragraphs = rawText.split('\n')
  const lines: string[] = []

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('')
      continue
    }
    const words = para.split(/\s+/)
    let current = ''

    for (const word of words) {
      const test = current ? `${current} ${word}` : word
      if (ctx.measureText(test).width <= maxWidth || !current) {
        current = test
      } else {
        lines.push(current)
        current = word
      }
    }
    if (current) lines.push(current)
  }

  return lines.length > 0 ? lines : ['']
}

export const CoverStudioModal: FC<CoverStudioModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  initialDraft,
}) => {
  const { toast } = useToast()

  // Metadados da Capa
  const [editingThemeId, setEditingThemeId] = useState<number | null>(null)
  const [coverName, setCoverName] = useState('')
  const [format, setFormat] = useState<CoverFormat>('POST')
  const [canvasWidth, setCanvasWidth] = useState<number>(FORMAT_DEFAULTS.POST.width)
  const [canvasHeight, setCanvasHeight] = useState<number>(FORMAT_DEFAULTS.POST.height)

  // Fundo base da capa (inicia sempre em branco)
  const [bgMode, setBgMode] = useState<BgMode>('solid')
  const [bgColor1, setBgColor1] = useState('#ffffff')
  const [bgColor2, setBgColor2] = useState('#f1f5f9')
  const [gradientDir, setGradientDir] = useState<GradientDirection>('to-bottom')
  const [coverBorderWidth, setCoverBorderWidth] = useState<number>(0)
  const [coverBorderColor, setCoverBorderColor] = useState<string>('#ea580c')
  const [priceColor, setPriceColor] = useState('#142c67')
  const [badgeColor, setBadgeColor] = useState('#f97316')

  // Camadas (Imagens + Textos)
  const [layers, setLayers] = useState<CoverLayer[]>([])
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null)
  const [draggedLayerId, setDraggedLayerId] = useState<string | null>(null)
  const [dragOverLayerId, setDragOverLayerId] = useState<string | null>(null)
  const [history, setHistory] = useState<CoverLayer[][]>([])

  // Estados de processamento e UI
  const [activeLeftPanel, setActiveLeftPanel] = useState<
    'capa' | 'fundo' | 'elementos' | 'texto' | 'camadas' | null
  >('capa')
  const [isProcessingAI, setIsProcessingAI] = useState(false)
  const [aiStep, setAiStep] = useState('')
  const [aiProgress, setAiProgress] = useState(0)
  const [isProcessingFast, setIsProcessingFast] = useState(false)
  const [fastTolerance, setFastTolerance] = useState(28)
  const [isSaving, setIsSaving] = useState(false)
  const [zoom, setZoom] = useState(0.4)
  const [isDraggingFileOver, setIsDraggingFileOver] = useState(false)
  const [croppingLayerId, setCroppingLayerId] = useState<string | null>(null)

  const canvasRef = useRef<HTMLDivElement>(null)
  const canvasAreaRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const coverNameInputRef = useRef<HTMLInputElement>(null)
  const textEditorRef = useRef<HTMLTextAreaElement>(null)

  const pushHistory = useCallback(
    (newLayers: CoverLayer[]) => {
      setHistory((prev) => [...prev.slice(-19), layers])
      setLayers(normalizeZIndices(newLayers))
    },
    [layers]
  )

  const undo = useCallback(() => {
    if (history.length === 0) return
    const prev = history[history.length - 1]
    setHistory((h) => h.slice(0, -1))
    setLayers(prev)
  }, [history])

  // Inicializar ao abrir modal
  useEffect(() => {
    if (!isOpen) return

    const draftTheme = initialDraft?.theme ?? null
    const inferredFormat: CoverFormat =
      initialDraft?.format ||
      (draftTheme?.name?.toLowerCase().includes('story') ? 'STORY' : 'POST')

    const dims = FORMAT_DEFAULTS[inferredFormat]
    setFormat(inferredFormat)
    setCanvasWidth(dims.width)
    setCanvasHeight(dims.height)
    setEditingThemeId(draftTheme?.id ?? null)
    setCoverName(draftTheme?.name ?? '')
    setBgColor1(draftTheme?.primaryColor || '#ffffff')
    setBgColor2('#f1f5f9')
    setBgMode('solid')
    setGradientDir('to-bottom')
    setCoverBorderWidth(0)
    setCoverBorderColor('#ea580c')
    setPriceColor(draftTheme?.secondaryColor || '#142c67')
    setBadgeColor(draftTheme?.badgeColor || '#f97316')
    setHistory([])

    if (draftTheme?.backgroundImage) {
      loadImage(draftTheme.backgroundImage)
        .then((img) => {
          const naturalW = img.naturalWidth || dims.width
          const naturalH = img.naturalHeight || dims.height
          const aspect = naturalW / naturalH
          // Se imagem existente for mais alta (9:16), ajustar formato para STORY automaticamente
          let targetW = dims.width
          let targetH = dims.height
          if (!initialDraft?.format && naturalH / naturalW > 1.55) {
            setFormat('STORY')
            targetW = FORMAT_DEFAULTS.STORY.width
            targetH = FORMAT_DEFAULTS.STORY.height
            setCanvasWidth(targetW)
            setCanvasHeight(targetH)
          }

          // Preencher canvas (cover)
          const canvasAspect = targetW / targetH
          let drawW = targetW
          let drawH = targetH
          if (aspect > canvasAspect) {
            drawH = targetH
            drawW = Math.round(drawH * aspect)
          } else {
            drawW = targetW
            drawH = Math.round(drawW / aspect)
          }

          const baseLayer: CoverImageLayer = {
            id: 'layer-' + Date.now(),
            type: 'image',
            name: 'Fundo Original',
            src: draftTheme.backgroundImage!,
            x: Math.round(targetW / 2),
            y: Math.round(targetH / 2),
            width: drawW,
            height: drawH,
            rotation: 0,
            flipH: false,
            flipV: false,
            opacity: 1,
            zIndex: 1,
            aspectRatio: aspect,
            visible: true,
          }
          setLayers([baseLayer])
          setSelectedLayerId(baseLayer.id)
        })
        .catch(() => {
          setLayers([])
          setSelectedLayerId(null)
        })
    } else {
      setLayers([])
      setSelectedLayerId(null)
    }
  }, [isOpen, initialDraft])

  // Calcular zoom ideal baseado no espaço disponível e dimensões Post/Story
  const fitZoomToViewport = useCallback(() => {
    const container = canvasAreaRef.current
    const availW = container ? container.clientWidth - 64 : window.innerWidth - 680
    const availH = container ? container.clientHeight - 110 : window.innerHeight - 230
    if (availW > 120 && availH > 120) {
      const scaleW = availW / canvasWidth
      const scaleH = availH / canvasHeight
      const best = Math.min(scaleW, scaleH)
      setZoom(Math.min(0.85, Math.max(0.2, Number(best.toFixed(2)))))
    }
  }, [canvasWidth, canvasHeight])

  useEffect(() => {
    if (!isOpen) return
    fitZoomToViewport()
    const raf = requestAnimationFrame(fitZoomToViewport)
    const observer =
      typeof ResizeObserver !== 'undefined' && canvasAreaRef.current
        ? new ResizeObserver(fitZoomToViewport)
        : null
    if (observer && canvasAreaRef.current) {
      observer.observe(canvasAreaRef.current)
    }
    window.addEventListener('resize', fitZoomToViewport)
    return () => {
      cancelAnimationFrame(raf)
      observer?.disconnect()
      window.removeEventListener('resize', fitZoomToViewport)
    }
  }, [isOpen, fitZoomToViewport])

  // Trocar formato (SOMENTE Post ou Story)
  const handleChangeFormat = (nextFormat: CoverFormat) => {
    if (nextFormat === format) return
    const nextDims = FORMAT_DEFAULTS[nextFormat]
    const prevW = canvasWidth
    const prevH = canvasHeight
    setFormat(nextFormat)
    setCanvasWidth(nextDims.width)
    setCanvasHeight(nextDims.height)

    // Reposicionar camadas proporcionalmente para não ficarem fora da tela
    setLayers((prev) =>
      prev.map((layer) => ({
        ...layer,
        x: Math.round((layer.x / prevW) * nextDims.width),
        y: Math.round((layer.y / prevH) * nextDims.height),
      }))
    )
  }

  const handleResetFormatDimensions = () => {
    const defaults = FORMAT_DEFAULTS[format]
    setCanvasWidth(defaults.width)
    setCanvasHeight(defaults.height)
  }

  const selectedLayer = layers.find((l) => l.id === selectedLayerId) || null

  const updateLayerById = (
    id: string,
    updates: Partial<CoverImageLayer> | Partial<CoverTextLayer> | Partial<CoverShapeLayer>
  ) => {
    setLayers((prev) =>
      prev.map((layer) => (layer.id === id ? ({ ...layer, ...updates } as CoverLayer) : layer))
    )
  }

  const updateSelectedLayer = (
    updates: Partial<CoverImageLayer> | Partial<CoverTextLayer> | Partial<CoverShapeLayer>
  ) => {
    if (!selectedLayerId) return
    updateLayerById(selectedLayerId, updates)
  }

  // Adicionar imagem ao canvas da capa
  const addImageToCanvas = useCallback(
    async (src: string, name?: string) => {
      try {
        const img = await loadImage(src)
        const aspect = (img.naturalWidth || 1) / (img.naturalHeight || 1)

        // Se for a primeira imagem e tiver proporção parecida com a capa, encaixa bem; senão tamanho confortável
        let w = Math.min(canvasWidth * 0.72, img.naturalWidth || canvasWidth * 0.72)
        let h = w / aspect
        if (h > canvasHeight * 0.72) {
          h = canvasHeight * 0.72
          w = h * aspect
        }
        if (w < 260) {
          w = 320
          h = w / aspect
        }

        const offset = (layers.length % 5) * 24
        const maxZ = Math.max(...layers.map((l) => l.zIndex), 0)

        const newLayer: CoverImageLayer = {
          id: 'img-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          type: 'image',
          name: name || `Imagem ${layers.length + 1}`,
          src,
          x: Math.round(canvasWidth / 2 + offset),
          y: Math.round(canvasHeight / 2 + offset),
          width: Math.round(w),
          height: Math.round(h),
          rotation: 0,
          flipH: false,
          flipV: false,
          opacity: 1,
          zIndex: maxZ + 1,
          aspectRatio: aspect,
          visible: true,
        }

        pushHistory([...layers, newLayer])
        setSelectedLayerId(newLayer.id)
        toast.success(`Imagem "${newLayer.name}" adicionada à capa!`)
      } catch (err) {
        console.error(err)
        toast.error('Erro ao carregar a imagem.')
      }
    },
    [canvasWidth, canvasHeight, layers, pushHistory, toast]
  )

  // Adicionar camada de Texto (livre ou modelo pronto)
  const handleAddTextLayer = (preset?: TextPresetDefinition) => {
    const maxZ = Math.max(...layers.map((l) => l.zIndex), 0)
    const textCount = layers.filter((l) => l.type === 'text').length + 1

    const newText: CoverTextLayer = {
      id: 'txt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      type: 'text',
      name: preset ? preset.label : `Texto ${textCount}`,
      text: preset ? preset.text : textCount === 1 ? 'SUPER OFERTAS' : 'NOVO TEXTO',
      fontFamily: preset?.fontFamily || 'Poppins',
      x: Math.round(canvasWidth / 2),
      y: Math.round(canvasHeight * 0.22 + ((textCount - 1) % 4) * 70),
      width: Math.round(canvasWidth * 0.82),
      fontSize: preset?.fontSize || 96,
      color: preset?.color || '#ffffff',
      fontWeight: '900',
      fontStyle: 'normal',
      textAlign: 'center',
      uppercase: preset ? preset.uppercase : true,
      lineHeight: 1.08,
      letterSpacing: 0,
      strokeEnabled: preset ? preset.strokeEnabled : true,
      strokeColor: preset?.strokeColor || '#142c67',
      strokeWidth: preset ? preset.strokeWidth : 4,
      shadowEnabled: true,
      bgEnabled: preset ? preset.bgEnabled : false,
      bgColor: preset?.bgColor || '#dc2626',
      bgPaddingX: 32,
      bgPaddingY: 16,
      bgRadius: 20,
      rotation: 0,
      opacity: 1,
      zIndex: maxZ + 1,
      visible: true,
    }

    pushHistory([...layers, newText])
    setSelectedLayerId(newText.id)
    setTimeout(() => textEditorRef.current?.focus(), 60)
    toast.success(`Texto "${newText.name}" adicionado!`)
  }

  // Adicionar camada de Forma / Elemento
  const handleAddShapeLayer = (kind: ShapeKind) => {
    const def = COVER_SHAPES.find((s) => s.kind === kind) || COVER_SHAPES[0]
    const maxZ = Math.max(...layers.map((l) => l.zIndex), 0)
    const offset = (layers.length % 5) * 20

    const newShape: CoverShapeLayer = {
      id: 'shp-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      type: 'shape',
      shapeKind: def.kind,
      name: def.label,
      x: Math.round(canvasWidth / 2 + offset),
      y: Math.round(canvasHeight / 2 + offset),
      width: def.defaultWidth,
      height: def.defaultHeight,
      fillColor: '#ffffff',
      fillEnabled: true,
      strokeEnabled: true,
      strokeColor: '#0f172a',
      strokeWidth: 4,
      borderRadius: def.defaultBorderRadius ?? 0,
      shadowEnabled: false,
      rotation: 0,
      opacity: 1,
      zIndex: maxZ + 1,
      visible: true,
    }

    pushHistory([...layers, newShape])
    setSelectedLayerId(newShape.id)
    toast.success(`Forma "${def.label}" adicionada à capa!`)
  }

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      if (!file.type.startsWith('image/')) continue

      const reader = new FileReader()
      reader.onload = (event) => {
        if (event.target?.result) {
          addImageToCanvas(event.target.result as string, file.name.replace(/\.[^/.]+$/, ''))
        }
      }
      reader.readAsDataURL(file)
    }
    e.target.value = ''
  }

  // Colar imagem com Ctrl+V
  useEffect(() => {
    if (!isOpen) return

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return

      for (let i = 0; i < items.length; i++) {
        const item = items[i]
        if (item.type.indexOf('image') !== -1) {
          const file = item.getAsFile()
          if (file) {
            e.preventDefault()
            const reader = new FileReader()
            reader.onload = (event) => {
              if (event.target?.result) {
                addImageToCanvas(event.target.result as string, 'Imagem Colada')
              }
            }
            reader.readAsDataURL(file)
            break
          }
        }
      }
    }

    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [isOpen, addImageToCanvas])

  // Ações nas camadas
  const deleteLayer = useCallback(
    (id: string) => {
      const remaining = layers.filter((l) => l.id !== id)
      pushHistory(remaining)
      if (selectedLayerId === id) {
        const nextTop = [...remaining].sort((a, b) => b.zIndex - a.zIndex)[0]
        setSelectedLayerId(nextTop ? nextTop.id : null)
      }
    },
    [layers, pushHistory, selectedLayerId]
  )

  const duplicateLayer = useCallback(
    (id: string) => {
      const layer = layers.find((l) => l.id === id)
      if (!layer) return

      const baseName = layer.name.replace(/\s*\(Cópia(?:\s+\d+)?\)$/i, '')
      const copyCount =
        layers.filter(
          (l) => l.name === baseName || l.name.startsWith(`${baseName} (Cópia`)
        ).length + 1

      const maxZ = Math.max(...layers.map((l) => l.zIndex), 0)
      const nextX = layer.x + 35 > canvasWidth - 80 ? Math.max(80, layer.x - 35) : layer.x + 35
      const nextY = layer.y + 30 > canvasHeight - 80 ? Math.max(80, layer.y - 30) : layer.y + 30

      const newLayer: CoverLayer = {
        ...layer,
        id: `${layer.type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${baseName} (Cópia ${copyCount})`,
        x: Math.round(nextX),
        y: Math.round(nextY),
        zIndex: maxZ + 1,
        visible: true,
      }

      pushHistory([...layers, newLayer])
      setSelectedLayerId(newLayer.id)
      toast.success(`Camada duplicada como "${newLayer.name}"!`)
    },
    [layers, canvasWidth, canvasHeight, pushHistory, toast]
  )

  const toggleLayerVisibility = (id: string) => {
    setLayers((prev) =>
      prev.map((l) => (l.id === id ? { ...l, visible: l.visible === false ? true : false } : l))
    )
  }

  const bringToFront = (id?: string) => {
    const targetId = id || selectedLayerId
    if (!targetId) return
    const sorted = [...layers].sort((a, b) => a.zIndex - b.zIndex)
    const target = sorted.find((l) => l.id === targetId)
    if (!target) return
    const reordered = [...sorted.filter((l) => l.id !== targetId), target].map((l, idx) => ({
      ...l,
      zIndex: idx + 1,
    }))
    pushHistory(reordered)
  }

  const sendToBack = (id?: string) => {
    const targetId = id || selectedLayerId
    if (!targetId) return
    const sorted = [...layers].sort((a, b) => a.zIndex - b.zIndex)
    const target = sorted.find((l) => l.id === targetId)
    if (!target) return
    const reordered = [target, ...sorted.filter((l) => l.id !== targetId)].map((l, idx) => ({
      ...l,
      zIndex: idx + 1,
    }))
    pushHistory(reordered)
  }

  const moveLayerUp = useCallback(
    (id?: string) => {
      const targetId = id || selectedLayerId
      if (!targetId) return
      const sorted = [...layers].sort((a, b) => a.zIndex - b.zIndex)
      const idx = sorted.findIndex((l) => l.id === targetId)
      if (idx === -1 || idx >= sorted.length - 1) return
      ;[sorted[idx], sorted[idx + 1]] = [sorted[idx + 1], sorted[idx]]
      pushHistory(sorted.map((l, i) => ({ ...l, zIndex: i + 1 })))
    },
    [layers, pushHistory, selectedLayerId]
  )

  const moveLayerDown = useCallback(
    (id?: string) => {
      const targetId = id || selectedLayerId
      if (!targetId) return
      const sorted = [...layers].sort((a, b) => a.zIndex - b.zIndex)
      const idx = sorted.findIndex((l) => l.id === targetId)
      if (idx <= 0) return
      ;[sorted[idx], sorted[idx - 1]] = [sorted[idx - 1], sorted[idx]]
      pushHistory(sorted.map((l, i) => ({ ...l, zIndex: i + 1 })))
    },
    [layers, pushHistory, selectedLayerId]
  )

  const reorderLayerByDrop = (fromId: string, toId: string) => {
    if (fromId === toId) return
    const topDown = [...layers].sort((a, b) => b.zIndex - a.zIndex)
    const fromIdx = topDown.findIndex((l) => l.id === fromId)
    const toIdx = topDown.findIndex((l) => l.id === toId)
    if (fromIdx === -1 || toIdx === -1) return
    const [moved] = topDown.splice(fromIdx, 1)
    topDown.splice(toIdx, 0, moved)
    const total = topDown.length
    pushHistory(topDown.map((l, i) => ({ ...l, zIndex: total - i })))
  }

  const croppingLayer = (() => {
    const found = layers.find((l) => l.id === croppingLayerId)
    return found && found.type === 'image' ? found : null
  })()

  const handleApplyCrop = (result: CropResult) => {
    if (!croppingLayer) return
    const newAspect = result.width / result.height
    const widthRatio = result.width / Math.max(1, result.originalWidth)
    const newWidth = Math.max(40, Math.round(croppingLayer.width * widthRatio))
    const newHeight = Math.max(40, Math.round(newWidth / newAspect))

    pushHistory(
      layers.map((l) =>
        l.id === croppingLayer.id && l.type === 'image'
          ? {
              ...l,
              src: result.dataUrl,
              width: newWidth,
              height: newHeight,
              aspectRatio: newAspect,
            }
          : l
      )
    )
    setCroppingLayerId(null)
    toast.success('Imagem recortada com sucesso!')
  }

  // Ajustar imagem selecionada para preencher (cover) ou caber inteira (contain) no canvas
  const fitImageToCanvas = (mode: 'cover' | 'contain') => {
    if (!selectedLayer || selectedLayer.type !== 'image') return
    const canvasAspect = canvasWidth / canvasHeight
    let w = canvasWidth
    let h = canvasHeight

    if (mode === 'cover') {
      if (selectedLayer.aspectRatio > canvasAspect) {
        h = canvasHeight
        w = Math.round(h * selectedLayer.aspectRatio)
      } else {
        w = canvasWidth
        h = Math.round(w / selectedLayer.aspectRatio)
      }
    } else {
      if (selectedLayer.aspectRatio > canvasAspect) {
        w = canvasWidth
        h = Math.round(w / selectedLayer.aspectRatio)
      } else {
        h = canvasHeight
        w = Math.round(h * selectedLayer.aspectRatio)
      }
    }

    pushHistory(
      layers.map((l) =>
        l.id === selectedLayer.id
          ? {
              ...l,
              x: Math.round(canvasWidth / 2),
              y: Math.round(canvasHeight / 2),
              width: w,
              height: h,
              rotation: 0,
            }
          : l
      )
    )
  }

  const alignSelectedLayer = (
    alignment: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom' | 'center'
  ) => {
    if (!selectedLayer) return
    const margin = 30
    const halfW = selectedLayer.width / 2
    const approxHalfH =
      selectedLayer.type === 'image' || selectedLayer.type === 'shape'
        ? selectedLayer.height / 2
        : selectedLayer.fontSize * 0.75
    let updates: Partial<CoverLayer> = {}

    if (alignment === 'left') updates = { x: Math.round(halfW + margin) }
    else if (alignment === 'centerX') updates = { x: Math.round(canvasWidth / 2) }
    else if (alignment === 'right') updates = { x: Math.round(canvasWidth - halfW - margin) }
    else if (alignment === 'top') updates = { y: Math.round(approxHalfH + margin) }
    else if (alignment === 'centerY') updates = { y: Math.round(canvasHeight / 2) }
    else if (alignment === 'bottom') updates = { y: Math.round(canvasHeight - approxHalfH - margin) }
    else if (alignment === 'center')
      updates = { x: Math.round(canvasWidth / 2), y: Math.round(canvasHeight / 2) }

    pushHistory(
      layers.map((l) => (l.id === selectedLayer.id ? ({ ...l, ...updates } as CoverLayer) : l))
    )
  }

  // Atalhos de teclado
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
        if (e.key === 'Escape') {
          ;(e.target as HTMLElement).blur()
        }
        return
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedLayerId) {
          e.preventDefault()
          deleteLayer(selectedLayerId)
        }
      } else if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        undo()
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        const targetId = selectedLayerId || [...layers].sort((a, b) => b.zIndex - a.zIndex)[0]?.id
        if (targetId) duplicateLayer(targetId)
      } else if (
        selectedLayerId &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      ) {
        e.preventDefault()
        const step = e.shiftKey ? 20 : 3
        const current = layers.find((l) => l.id === selectedLayerId)
        if (!current) return
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
        updateLayerById(selectedLayerId, {
          x: Math.round(current.x + dx),
          y: Math.round(current.y + dy),
        })
      } else if (selectedLayerId && e.key === ']') {
        e.preventDefault()
        moveLayerUp(selectedLayerId)
      } else if (selectedLayerId && e.key === '[') {
        e.preventDefault()
        moveLayerDown(selectedLayerId)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, selectedLayerId, layers, deleteLayer, duplicateLayer, moveLayerUp, moveLayerDown, undo, onClose])

  // Remoção de fundo com IA (para camada de imagem)
  const handleRemoveBackgroundAI = async () => {
    if (!selectedLayer || selectedLayer.type !== 'image') {
      toast.warning('Selecione uma camada de imagem para remover o fundo.')
      return
    }

    try {
      setIsProcessingAI(true)
      setAiStep('Carregando modelo de IA...')
      setAiProgress(10)

      const transparentDataUrl = await removeBackgroundAI(selectedLayer.src, (step, progress) => {
        setAiStep(
          step === 'fetch'
            ? 'Baixando modelo...'
            : step === 'compute'
            ? 'Recortando imagem...'
            : 'Finalizando recorte...'
        )
        setAiProgress(progress)
      })

      pushHistory(
        layers.map((l) =>
          l.id === selectedLayer.id && l.type === 'image'
            ? { ...l, src: transparentDataUrl, name: `${l.name} (Sem Fundo)` }
            : l
        )
      )

      toast.success('Fundo removido com sucesso via IA!')
    } catch (err) {
      console.error(err)
      toast.error('Não foi possível remover o fundo com IA. Tente o modo Fundo Claro.')
    } finally {
      setIsProcessingAI(false)
      setAiProgress(0)
      setAiStep('')
    }
  }

  // Remoção instantânea de fundo sólido/claro
  const handleRemoveFastBackground = async () => {
    if (!selectedLayer || selectedLayer.type !== 'image') {
      toast.warning('Selecione uma camada de imagem para remover o fundo.')
      return
    }

    try {
      setIsProcessingFast(true)
      const transparentDataUrl = await removeSolidBackground(selectedLayer.src, {
        tolerance: fastTolerance,
      })

      pushHistory(
        layers.map((l) =>
          l.id === selectedLayer.id && l.type === 'image'
            ? { ...l, src: transparentDataUrl, name: `${l.name} (Recortada)` }
            : l
        )
      )

      toast.success('Fundo claro removido instantaneamente!')
    } catch (err) {
      console.error(err)
      toast.error('Erro ao remover fundo claro.')
    } finally {
      setIsProcessingFast(false)
    }
  }

  // Interação no Canvas: Mover, Redimensionar, Rotacionar
  const dragInteraction = useRef<{
    type: 'move' | 'resize' | 'rotate'
    layerId: string
    layerType: 'image' | 'text' | 'shape'
    handle?: 'nw' | 'ne' | 'sw' | 'se' | 'e' | 'w' | 'n' | 's'
    startX: number
    startY: number
    layerStartX: number
    layerStartY: number
    layerStartWidth: number
    layerStartHeight: number
    layerStartFontSize: number
    layerStartRotation: number
    aspectRatio: number
  } | null>(null)

  const handlePointerDown = (
    e: React.PointerEvent,
    action: 'move' | 'resize' | 'rotate',
    handle?: 'nw' | 'ne' | 'sw' | 'se' | 'e' | 'w' | 'n' | 's',
    layerId?: string
  ) => {
    e.stopPropagation()
    e.preventDefault()

    const targetLayerId = layerId || selectedLayerId
    if (!targetLayerId) return

    setSelectedLayerId(targetLayerId)
    const layer = layers.find((l) => l.id === targetLayerId)
    if (!layer) return

    dragInteraction.current = {
      type: action,
      layerId: targetLayerId,
      layerType: layer.type,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      layerStartX: layer.x,
      layerStartY: layer.y,
      layerStartWidth: layer.width,
      layerStartHeight: layer.type === 'image' || layer.type === 'shape' ? layer.height : 100,
      layerStartFontSize: layer.type === 'text' ? layer.fontSize : 60,
      layerStartRotation: layer.rotation,
      aspectRatio:
        layer.type === 'image'
          ? layer.aspectRatio
          : layer.type === 'shape'
          ? layer.width / Math.max(1, layer.height)
          : 1,
    }

    const snapshotBeforeDrag = layers
    let didChange = false

    const onPointerMove = (moveEvent: PointerEvent) => {
      if (!dragInteraction.current || !canvasRef.current) return
      const inter = dragInteraction.current
      const dx = (moveEvent.clientX - inter.startX) / zoom
      const dy = (moveEvent.clientY - inter.startY) / zoom
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        didChange = true
      }

      if (inter.type === 'move') {
        updateLayerById(inter.layerId, {
          x: Math.round(inter.layerStartX + dx),
          y: Math.round(inter.layerStartY + dy),
        })
      } else if (inter.type === 'resize' && inter.handle) {
        if (inter.layerType === 'image') {
          let newWidth = inter.layerStartWidth
          let newHeight = inter.layerStartHeight
          let newX = inter.layerStartX
          let newY = inter.layerStartY

          if (inter.handle === 'se') {
            newWidth = Math.max(40, inter.layerStartWidth + dx)
            newHeight = newWidth / inter.aspectRatio
            newX = inter.layerStartX + (newWidth - inter.layerStartWidth) / 2
            newY = inter.layerStartY + (newHeight - inter.layerStartHeight) / 2
          } else if (inter.handle === 'sw') {
            newWidth = Math.max(40, inter.layerStartWidth - dx)
            newHeight = newWidth / inter.aspectRatio
            newX = inter.layerStartX - (newWidth - inter.layerStartWidth) / 2
            newY = inter.layerStartY + (newHeight - inter.layerStartHeight) / 2
          } else if (inter.handle === 'ne') {
            newWidth = Math.max(40, inter.layerStartWidth + dx)
            newHeight = newWidth / inter.aspectRatio
            newX = inter.layerStartX + (newWidth - inter.layerStartWidth) / 2
            newY = inter.layerStartY - (newHeight - inter.layerStartHeight) / 2
          } else if (inter.handle === 'nw') {
            newWidth = Math.max(40, inter.layerStartWidth - dx)
            newHeight = newWidth / inter.aspectRatio
            newX = inter.layerStartX - (newWidth - inter.layerStartWidth) / 2
            newY = inter.layerStartY - (newHeight - inter.layerStartHeight) / 2
          }

          updateLayerById(inter.layerId, {
            width: Math.round(newWidth),
            height: Math.round(newHeight),
            x: Math.round(newX),
            y: Math.round(newY),
          })
        } else if (inter.layerType === 'shape') {
          let newWidth = inter.layerStartWidth
          let newHeight = inter.layerStartHeight
          let newX = inter.layerStartX
          let newY = inter.layerStartY

          if (inter.handle === 'e') {
            newWidth = Math.max(16, inter.layerStartWidth + dx)
            newX = inter.layerStartX + (newWidth - inter.layerStartWidth) / 2
          } else if (inter.handle === 'w') {
            newWidth = Math.max(16, inter.layerStartWidth - dx)
            newX = inter.layerStartX - (newWidth - inter.layerStartWidth) / 2
          } else if (inter.handle === 's') {
            newHeight = Math.max(8, inter.layerStartHeight + dy)
            newY = inter.layerStartY + (newHeight - inter.layerStartHeight) / 2
          } else if (inter.handle === 'n') {
            newHeight = Math.max(8, inter.layerStartHeight - dy)
            newY = inter.layerStartY - (newHeight - inter.layerStartHeight) / 2
          } else if (inter.handle === 'se') {
            newWidth = Math.max(20, inter.layerStartWidth + dx)
            newHeight = Math.max(8, inter.layerStartHeight + dy)
            newX = inter.layerStartX + (newWidth - inter.layerStartWidth) / 2
            newY = inter.layerStartY + (newHeight - inter.layerStartHeight) / 2
          } else if (inter.handle === 'sw') {
            newWidth = Math.max(20, inter.layerStartWidth - dx)
            newHeight = Math.max(8, inter.layerStartHeight + dy)
            newX = inter.layerStartX - (newWidth - inter.layerStartWidth) / 2
            newY = inter.layerStartY + (newHeight - inter.layerStartHeight) / 2
          } else if (inter.handle === 'ne') {
            newWidth = Math.max(20, inter.layerStartWidth + dx)
            newHeight = Math.max(8, inter.layerStartHeight - dy)
            newX = inter.layerStartX + (newWidth - inter.layerStartWidth) / 2
            newY = inter.layerStartY - (newHeight - inter.layerStartHeight) / 2
          } else if (inter.handle === 'nw') {
            newWidth = Math.max(20, inter.layerStartWidth - dx)
            newHeight = Math.max(8, inter.layerStartHeight - dy)
            newX = inter.layerStartX - (newWidth - inter.layerStartWidth) / 2
            newY = inter.layerStartY - (newHeight - inter.layerStartHeight) / 2
          }

          updateLayerById(inter.layerId, {
            width: Math.round(newWidth),
            height: Math.round(newHeight),
            x: Math.round(newX),
            y: Math.round(newY),
          })
        } else {
          // Texto: laterais ajustam largura da caixa; cantos escalam fonte + largura juntos
          if (inter.handle === 'e' || inter.handle === 'w') {
            const delta = inter.handle === 'e' ? dx * 2 : -dx * 2
            const newWidth = Math.max(120, Math.min(canvasWidth * 1.4, inter.layerStartWidth + delta))
            updateLayerById(inter.layerId, { width: Math.round(newWidth) })
          } else {
            const sign = inter.handle === 'se' || inter.handle === 'ne' ? 1 : -1
            const scaleFactor = Math.max(0.25, (inter.layerStartWidth + sign * dx * 1.5) / inter.layerStartWidth)
            const newFontSize = Math.max(18, Math.min(240, Math.round(inter.layerStartFontSize * scaleFactor)))
            const newWidth = Math.max(140, Math.min(canvasWidth * 1.4, Math.round(inter.layerStartWidth * scaleFactor)))
            updateLayerById(inter.layerId, {
              fontSize: newFontSize,
              width: newWidth,
            })
          }
        }
      } else if (inter.type === 'rotate') {
        const rect = canvasRef.current.getBoundingClientRect()
        const layerScreenX = rect.left + inter.layerStartX * zoom
        const layerScreenY = rect.top + inter.layerStartY * zoom

        const rad = Math.atan2(moveEvent.clientY - layerScreenY, moveEvent.clientX - layerScreenX)
        let deg = Math.round((rad * 180) / Math.PI) + 90
        if (deg < 0) deg += 360
        if (deg >= 360) deg -= 360

        if (Math.abs(deg - 0) < 4 || Math.abs(deg - 360) < 4) deg = 0
        else if (Math.abs(deg - 90) < 4) deg = 90
        else if (Math.abs(deg - 180) < 4) deg = 180
        else if (Math.abs(deg - 270) < 4) deg = 270

        updateLayerById(inter.layerId, { rotation: deg })
      }
    }

    const onPointerUp = () => {
      if (didChange) {
        setHistory((prev) => [...prev.slice(-19), snapshotBeforeDrag])
      }
      dragInteraction.current = null
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
  }

  // Renderizar Capa Final em Alta Resolução (Post ou Story)
  const renderCoverDataUrl = async (): Promise<string> => {
    if (typeof document !== 'undefined' && 'fonts' in document) {
      const textLayers = layers.filter(
        (l): l is CoverTextLayer => l.type === 'text' && l.visible !== false
      )
      await Promise.all(
        textLayers.map((tl) =>
          document.fonts
            .load(`${tl.fontStyle} ${tl.fontWeight} ${tl.fontSize}px "${tl.fontFamily || 'Poppins'}"`)
            .catch(() => {})
        )
      )
      await document.fonts.ready
    }

    const exportCanvas = document.createElement('canvas')
    exportCanvas.width = canvasWidth
    exportCanvas.height = canvasHeight
    const ctx = exportCanvas.getContext('2d')
    if (!ctx) throw new Error('Não foi possível obter contexto 2D do Canvas')

    // 1. Desenhar Fundo Base
    if (bgMode === 'solid') {
      ctx.fillStyle = bgColor1
      ctx.fillRect(0, 0, canvasWidth, canvasHeight)
    } else if (bgMode === 'gradient') {
      let grad: CanvasGradient
      if (gradientDir === 'to-right') {
        grad = ctx.createLinearGradient(0, 0, canvasWidth, 0)
      } else if (gradientDir === 'to-br') {
        grad = ctx.createLinearGradient(0, 0, canvasWidth, canvasHeight)
      } else if (gradientDir === 'to-tr') {
        grad = ctx.createLinearGradient(0, canvasHeight, canvasWidth, 0)
      } else {
        grad = ctx.createLinearGradient(0, 0, 0, canvasHeight)
      }
      grad.addColorStop(0, bgColor1)
      grad.addColorStop(1, bgColor2)
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, canvasWidth, canvasHeight)
    } else {
      ctx.clearRect(0, 0, canvasWidth, canvasHeight)
    }

    // 2. Desenhar Camadas Visíveis por zIndex crescente
    const visibleLayers = layers
      .filter((l) => l.visible !== false)
      .sort((a, b) => a.zIndex - b.zIndex)

    for (const layer of visibleLayers) {
      if (layer.type === 'image') {
        const img = await loadImage(layer.src)
        ctx.save()
        ctx.translate(layer.x, layer.y)
        if (layer.rotation) {
          ctx.rotate((layer.rotation * Math.PI) / 180)
        }
        ctx.scale(layer.flipH ? -1 : 1, layer.flipV ? -1 : 1)
        ctx.globalAlpha = layer.opacity
        ctx.drawImage(img, -layer.width / 2, -layer.height / 2, layer.width, layer.height)
        ctx.restore()
      } else if (layer.type === 'shape') {
        ctx.save()
        ctx.translate(layer.x, layer.y)
        if (layer.rotation) {
          ctx.rotate((layer.rotation * Math.PI) / 180)
        }
        ctx.globalAlpha = layer.opacity

        if (layer.shadowEnabled) {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.42)'
          ctx.shadowBlur = 18
          ctx.shadowOffsetX = 0
          ctx.shadowOffsetY = 8
        }

        traceShapeOnCanvas(ctx, layer.shapeKind, layer.width, layer.height, layer.borderRadius)

        if (layer.fillEnabled) {
          ctx.fillStyle = layer.fillColor
          ctx.fill()
        }

        if (layer.strokeEnabled && layer.strokeWidth > 0) {
          ctx.shadowColor = 'transparent'
          ctx.shadowBlur = 0
          ctx.lineJoin = 'round'
          ctx.strokeStyle = layer.strokeColor
          ctx.lineWidth = layer.strokeWidth
          ctx.stroke()
        }

        ctx.restore()
      } else {
        ctx.save()
        ctx.translate(layer.x, layer.y)
        if (layer.rotation) {
          ctx.rotate((layer.rotation * Math.PI) / 180)
        }
        ctx.globalAlpha = layer.opacity

        const displayText = layer.uppercase ? layer.text.toUpperCase() : layer.text
        ctx.font = `${layer.fontStyle} ${layer.fontWeight} ${layer.fontSize}px "${layer.fontFamily || 'Poppins'}", Poppins, sans-serif`
        ctx.textBaseline = 'middle'
        ctx.textAlign = layer.textAlign

        if ('letterSpacing' in ctx) {
          ;(ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${layer.letterSpacing}px`
        }

        const innerMaxWidth = Math.max(60, layer.width - (layer.bgEnabled ? layer.bgPaddingX * 2 : 0))
        const lines = wrapCanvasText(ctx, displayText, innerMaxWidth)
        const lineHeightPx = layer.fontSize * layer.lineHeight
        const totalTextHeight = lines.length * lineHeightPx

        // Fundo/Faixa opcional atrás do texto
        if (layer.bgEnabled) {
          const boxW = layer.width
          const boxH = totalTextHeight + layer.bgPaddingY * 2
          ctx.fillStyle = layer.bgColor
          if (layer.shadowEnabled) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'
            ctx.shadowBlur = 18
            ctx.shadowOffsetX = 0
            ctx.shadowOffsetY = 8
          }
          drawRoundedRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, layer.bgRadius)
          ctx.fill()
          // Resetar sombra para texto dentro da caixa
          ctx.shadowColor = 'transparent'
          ctx.shadowBlur = 0
          ctx.shadowOffsetX = 0
          ctx.shadowOffsetY = 0
        }

        const startY = -totalTextHeight / 2 + lineHeightPx / 2
        const alignOffsetX =
          layer.textAlign === 'left'
            ? -innerMaxWidth / 2
            : layer.textAlign === 'right'
            ? innerMaxWidth / 2
            : 0

        lines.forEach((line, idx) => {
          const ly = startY + idx * lineHeightPx

          if (layer.shadowEnabled) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
            ctx.shadowBlur = 12
            ctx.shadowOffsetX = 0
            ctx.shadowOffsetY = 5
          }

          if (layer.strokeEnabled && layer.strokeWidth > 0) {
            ctx.lineJoin = 'round'
            ctx.miterLimit = 2
            ctx.strokeStyle = layer.strokeColor
            ctx.lineWidth = layer.strokeWidth * 2
            ctx.strokeText(line, alignOffsetX, ly)
          }

          ctx.fillStyle = layer.color
          ctx.fillText(line, alignOffsetX, ly)
        })

        ctx.restore()
      }
    }

    // 3. Borda Externa da Capa (se ativa)
    if (coverBorderWidth > 0) {
      ctx.save()
      ctx.strokeStyle = coverBorderColor
      ctx.lineWidth = coverBorderWidth
      ctx.strokeRect(
        coverBorderWidth / 2,
        coverBorderWidth / 2,
        canvasWidth - coverBorderWidth,
        canvasHeight - coverBorderWidth
      )
      ctx.restore()
    }

    return exportCanvas.toDataURL('image/png')
  }

  const getSlug = (name: string) =>
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 40) || 'capa'

  const dataURLtoFile = (dataurl: string, filename: string): File => {
    const arr = dataurl.split(',')
    const mime = arr[0].match(/:(.*?);/)?.[1] || 'image/png'
    const bstr = atob(arr[1])
    let n = bstr.length
    const u8arr = new Uint8Array(n)
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n)
    }
    return new File([u8arr], filename, { type: mime })
  }

  // Baixar PNG da Capa
  const handleDownloadPng = async () => {
    try {
      const dataUrl = await renderCoverDataUrl()
      const link = document.createElement('a')
      link.href = dataUrl
      link.download = `${getSlug(coverName.trim() || 'capa')}-${format.toLowerCase()}-${canvasWidth}x${canvasHeight}.png`
      link.click()
      toast.success('Capa PNG baixada com sucesso!')
    } catch (err) {
      console.error(err)
      toast.error('Erro ao gerar PNG da capa.')
    }
  }

  // Criar ou Atualizar Capa em Capas & Fundos
  const handleSaveCover = async () => {
    const cleanedName = coverName.trim()
    if (!cleanedName) {
      toast.warning('Informe o Nome da Capa antes de criar!')
      setActiveLeftPanel('capa')
      setTimeout(() => coverNameInputRef.current?.focus(), 60)
      return
    }

    try {
      setIsSaving(true)
      const dataUrl = await renderCoverDataUrl()

      let finalBgUrl = dataUrl
      try {
        const res = await uploadService.uploadFile(
          dataURLtoFile(dataUrl, `${getSlug(cleanedName)}-${format.toLowerCase()}-${Date.now()}.png`)
        )
        finalBgUrl = res.url.startsWith('http')
          ? res.url
          : `http://localhost:3333${res.url}`
      } catch (uploadErr) {
        console.warn('Falha no upload, usando base64 direto:', uploadErr)
      }

      const payload: Partial<Theme> = {
        name: cleanedName,
        backgroundImage: finalBgUrl,
        primaryColor: bgColor1,
        secondaryColor: priceColor,
        badgeColor,
      }

      let savedTheme: Theme
      if (editingThemeId) {
        savedTheme = await themeService.update(editingThemeId, payload)
        toast.success(`Capa "${cleanedName}" atualizada com sucesso!`)
      } else {
        savedTheme = await themeService.create({ ...payload, isDefault: false })
        toast.success(`Capa "${cleanedName}" criada em Capas & Fundos!`)
      }

      onSaved(savedTheme)
      onClose()
    } catch (err) {
      console.error('Erro ao salvar capa:', err)
      toast.error('Erro ao salvar capa na API. Verifique se o backend está online.')
    } finally {
      setIsSaving(false)
    }
  }

  // Drag & Drop de arquivos de imagem no canvas
  const handleCanvasDragOver = (e: React.DragEvent) => {
    if (draggedLayerId) return
    if (e.dataTransfer.types && !e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    e.stopPropagation()
    e.dataTransfer.dropEffect = 'copy'
    setIsDraggingFileOver(true)
  }

  const handleCanvasDragLeave = (e: React.DragEvent) => {
    if (draggedLayerId) return
    e.preventDefault()
    e.stopPropagation()
    setIsDraggingFileOver(false)
  }

  const handleCanvasDrop = (e: React.DragEvent) => {
    if (draggedLayerId) return
    e.preventDefault()
    e.stopPropagation()
    setIsDraggingFileOver(false)

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      for (let i = 0; i < e.dataTransfer.files.length; i++) {
        const file = e.dataTransfer.files[i]
        if (!file.type.startsWith('image/')) continue
        const reader = new FileReader()
        reader.onload = (event) => {
          if (event.target?.result) {
            addImageToCanvas(event.target.result as string, file.name.replace(/\.[^/.]+$/, ''))
          }
        }
        reader.readAsDataURL(file)
      }
    }
  }

  const sortedLayersTopDown = [...layers].sort((a, b) => b.zIndex - a.zIndex)
  const selectedLayerOrderIdx = selectedLayer
    ? sortedLayersTopDown.findIndex((l) => l.id === selectedLayer.id)
    : -1

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4"
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 12 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="w-[96vw] max-w-[1640px] h-[94vh] bg-slate-900 border border-slate-700/80 rounded-3xl flex flex-col overflow-hidden text-white shadow-2xl select-none"
          >
            {/* ========================================================
                BARRA SUPERIOR DO ESTÚDIO DE CAPAS
                ======================================================== */}
            <header className="h-16 border-b border-slate-800 bg-slate-900/95 px-4 lg:px-5 flex items-center justify-between gap-3 shrink-0 z-20">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-orange-600 via-amber-500 to-orange-400 flex items-center justify-center shadow-lg shadow-orange-600/30 shrink-0">
                  <Palette className="w-4 h-4 text-white" />
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-sm lg:text-base font-black text-white truncate">
                      Estúdio de Capas & Fundos
                    </h2>
                    <span className="px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300 text-[10px] font-black border border-orange-500/30 shrink-0">
                      {format} • {canvasWidth}×{canvasHeight}px
                    </span>
                    {editingThemeId ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold border border-amber-500/30 shrink-0">
                        Editando #{editingThemeId}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-500/30 shrink-0">
                        Nova Capa
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 truncate max-w-md">
                    {coverName.trim()
                      ? coverName.trim()
                      : 'Adicione imagens, remova fundo, monte camadas e adicione textos para Post ou Story'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Desfazer */}
                <button
                  type="button"
                  onClick={undo}
                  disabled={history.length === 0}
                  className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl border border-slate-700 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                  title="Desfazer (Ctrl+Z)"
                >
                  <Undo2 className="w-4 h-4" />
                </button>

                {/* Adicionar Imagem */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-bold border border-slate-700 transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-orange-400" />
                  <span className="hidden md:inline">+ Imagem</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                />

                {/* Adicionar Texto */}
                <button
                  type="button"
                  onClick={() => handleAddTextLayer()}
                  className="px-3 py-2 bg-indigo-600/20 hover:bg-indigo-600/35 text-indigo-300 hover:text-white rounded-xl text-xs font-bold border border-indigo-500/40 transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Type className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">+ Texto</span>
                </button>

                {/* Duplicar Camada */}
                <button
                  type="button"
                  onClick={() => {
                    const targetId = selectedLayerId || sortedLayersTopDown[0]?.id
                    if (targetId) duplicateLayer(targetId)
                  }}
                  disabled={layers.length === 0}
                  className="px-3 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 hover:text-emerald-200 rounded-xl text-xs font-bold border border-emerald-500/40 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Duplicar camada selecionada (Ctrl+D)"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Duplicar</span>
                </button>

                {/* Zoom */}
                <div className="flex items-center gap-1 bg-slate-800/80 border border-slate-700/80 rounded-xl px-1.5 py-1">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.18, Number((z - 0.08).toFixed(2))))}
                    className="p-1 hover:text-orange-400 rounded transition cursor-pointer text-slate-400"
                    title="Diminuir Zoom"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={fitZoomToViewport}
                    className="text-[11px] font-bold text-slate-300 hover:text-orange-400 w-10 text-center cursor-pointer"
                    title="Ajustar zoom à tela"
                  >
                    {Math.round(zoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(1.2, Number((z + 0.08).toFixed(2))))}
                    className="p-1 hover:text-orange-400 rounded transition cursor-pointer text-slate-400"
                    title="Aumentar Zoom"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Baixar PNG */}
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl border border-slate-700 transition cursor-pointer"
                  title="Baixar capa em PNG"
                >
                  <Download className="w-4 h-4" />
                </button>

                <div className="h-6 w-px bg-slate-800" />

                {/* Salvar / Criar Capa */}
                <button
                  type="button"
                  onClick={handleSaveCover}
                  disabled={isSaving}
                  className="px-4 lg:px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black text-xs shadow-lg shadow-orange-600/30 flex items-center gap-2 cursor-pointer transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Salvando...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>{editingThemeId ? 'Salvar Capa' : 'Criar Capa'}</span>
                    </>
                  )}
                </button>

                {/* Fechar Modal */}
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-red-600/90 text-slate-300 hover:text-white border border-slate-700 hover:border-red-500 transition cursor-pointer shrink-0"
                  title="Fechar Estúdio de Capas (Esc)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* ========================================================
                CORPO PRINCIPAL: ESQUERDA (CONFIG + CAMADAS) | CENTRO (CANVAS) | DIREITA (PROPRIEDADES)
                ======================================================== */}
            <div className="flex-1 flex overflow-hidden">
              {/* BARRA LATERAL VERTICAL (ESTILO CANVA) + PAINEL EXPANSÍVEL AO LADO */}
              <div className="flex shrink-0 overflow-hidden z-10">
                {/* Trilho Vertical de Abas */}
                <nav className="w-[70px] bg-slate-950 border-r border-slate-800 flex flex-col items-center py-2.5 px-1.5 gap-1.5 shrink-0">
                  {(
                    [
                      { id: 'capa', label: 'Capa', icon: LayoutGrid },
                      { id: 'fundo', label: 'Fundo', icon: Palette },
                      { id: 'elementos', label: 'Elementos', icon: Shapes },
                      { id: 'texto', label: 'Texto', icon: Type },
                      { id: 'camadas', label: 'Camadas', icon: Layers, count: layers.length },
                    ] as const
                  ).map((item) => {
                    const isActive = activeLeftPanel === item.id
                    const Icon = item.icon
                    const count = 'count' in item ? item.count : undefined

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          setActiveLeftPanel((prev) => (prev === item.id ? null : item.id))
                        }
                        title={
                          isActive
                            ? `Recolher ${item.label}`
                            : `Abrir ${item.label}`
                        }
                        className={`relative w-full py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                          isActive
                            ? 'text-white'
                            : 'text-slate-400 hover:text-white hover:bg-slate-900'
                        }`}
                      >
                        {isActive && (
                          <motion.div
                            layoutId="activeCoverStudioVerticalTab"
                            transition={{ type: 'spring', damping: 26, stiffness: 380 }}
                            className="absolute inset-0 bg-orange-600 rounded-xl shadow-md shadow-orange-600/25 z-0"
                          />
                        )}
                        <div className="relative z-10">
                          <Icon className="w-4 h-4" />
                          {count !== undefined && count > 0 && (
                            <span
                              className={`absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full text-[9px] font-black flex items-center justify-center ${
                                isActive
                                  ? 'bg-slate-950 text-orange-400'
                                  : 'bg-orange-600 text-white'
                              }`}
                            >
                              {count}
                            </span>
                          )}
                        </div>
                        <span className="relative z-10 text-[9.5px] font-bold leading-none">
                          {item.label}
                        </span>
                      </button>
                    )
                  })}
                </nav>

                {/* Painel Expansível ao Lado */}
                <AnimatePresence initial={false}>
                  {activeLeftPanel && (
                    <motion.aside
                      key="cover-studio-left-drawer"
                      initial={{ width: 0, opacity: 0 }}
                      animate={{ width: 280, opacity: 1 }}
                      exit={{ width: 0, opacity: 0 }}
                      transition={{ duration: 0.18, ease: 'easeOut' }}
                      className="border-r border-slate-800 bg-slate-900/95 flex flex-col shrink-0 overflow-hidden"
                    >
                      <div className="w-[280px] h-full flex flex-col overflow-hidden">
                        {/* Cabeçalho do Painel Aberto com Botão Recolher */}
                        <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between shrink-0">
                          <span className="text-xs font-black uppercase tracking-wider text-white">
                            {activeLeftPanel === 'capa'
                              ? 'Configurar Capa'
                              : activeLeftPanel === 'fundo'
                              ? 'Fundo & Cores'
                              : activeLeftPanel === 'elementos'
                              ? 'Elementos & Formas'
                              : activeLeftPanel === 'texto'
                              ? 'Textos'
                              : `Camadas (${layers.length})`}
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveLeftPanel(null)}
                            className="p-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
                            title="Recolher painel lateral"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* ABA 1: CAPA (NOME, FORMATO POST/STORY E TAMANHO) */}
                        {activeLeftPanel === 'capa' && (
                          <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
                            {/* NOME DA CAPA */}
                            <div>
                              <label
                                htmlFor="cover-studio-name"
                                className="text-[11px] font-black uppercase tracking-wider text-orange-400 flex items-center gap-1.5 mb-1.5"
                              >
                                <Palette className="w-3.5 h-3.5" />
                                Nome da Capa
                              </label>
                              <input
                                ref={coverNameInputRef}
                                id="cover-studio-name"
                                type="text"
                                placeholder="Ex: Fim de Semana - Post"
                                value={coverName}
                                onChange={(e) => setCoverName(e.target.value)}
                                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 focus:border-orange-500 rounded-xl text-xs font-semibold text-white placeholder-slate-500 focus:outline-none transition select-text"
                              />
                            </div>

                            {/* FORMATO: SOMENTE POST E STORY */}
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-black uppercase tracking-wider text-slate-300">
                                  Formato (Post ou Story)
                                </span>
                                <button
                                  type="button"
                                  onClick={handleResetFormatDimensions}
                                  className="text-[10px] font-bold text-slate-400 hover:text-orange-400 flex items-center gap-1 cursor-pointer transition"
                                  title="Restaurar tamanho padrão do formato selecionado"
                                >
                                  <RotateCcw className="w-2.5 h-2.5" />
                                  Padrão
                                </button>
                              </div>

                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleChangeFormat('POST')}
                                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex items-center gap-2 ${
                                    format === 'POST'
                                      ? 'bg-orange-600/20 border-orange-500 text-white shadow'
                                      : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                                  }`}
                                >
                                  <LayoutGrid
                                    className={`w-4 h-4 shrink-0 ${
                                      format === 'POST' ? 'text-orange-400' : 'text-slate-500'
                                    }`}
                                  />
                                  <div className="min-w-0">
                                    <div className="text-xs font-black leading-tight">Post</div>
                                    <div className="text-[10px] text-slate-400 font-mono">1080×1350</div>
                                  </div>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleChangeFormat('STORY')}
                                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex items-center gap-2 ${
                                    format === 'STORY'
                                      ? 'bg-orange-600/20 border-orange-500 text-white shadow'
                                      : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                                  }`}
                                >
                                  <Smartphone
                                    className={`w-4 h-4 shrink-0 ${
                                      format === 'STORY' ? 'text-orange-400' : 'text-slate-500'
                                    }`}
                                  />
                                  <div className="min-w-0">
                                    <div className="text-xs font-black leading-tight">Story</div>
                                    <div className="text-[10px] text-slate-400 font-mono">1080×1920</div>
                                  </div>
                                </button>
                              </div>

                              {/* TAMANHO EM PIXELS */}
                              <div className="grid grid-cols-2 gap-2 pt-1">
                                <div className="flex items-center bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5">
                                  <span className="text-[10px] font-black text-slate-500 mr-1.5">L</span>
                                  <input
                                    type="number"
                                    min={400}
                                    max={2160}
                                    value={canvasWidth}
                                    onChange={(e) => setCanvasWidth(clampDimension(Number(e.target.value)))}
                                    className="w-full bg-transparent text-xs font-mono text-white focus:outline-none select-text"
                                    title="Largura da capa em pixels"
                                  />
                                  <span className="text-[10px] text-slate-500">px</span>
                                </div>
                                <div className="flex items-center bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5">
                                  <span className="text-[10px] font-black text-slate-500 mr-1.5">A</span>
                                  <input
                                    type="number"
                                    min={400}
                                    max={2160}
                                    value={canvasHeight}
                                    onChange={(e) => setCanvasHeight(clampDimension(Number(e.target.value)))}
                                    className="w-full bg-transparent text-xs font-mono text-white focus:outline-none select-text"
                                    title="Altura da capa em pixels"
                                  />
                                  <span className="text-[10px] text-slate-500">px</span>
                                </div>
                              </div>
                            </div>

                            {/* UPLOAD RÁPIDO DE IMAGEM */}
                            <div className="pt-3 border-t border-slate-800/80 space-y-2">
                              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 block">
                                Enviar Imagem
                              </span>
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition"
                              >
                                <Upload className="w-4 h-4 text-orange-400" />
                                <span>+ Adicionar Imagem do PC</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* ABA 2: FUNDO BASE E CORES */}
                        {activeLeftPanel === 'fundo' && (
                          <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
                            <div className="space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-black uppercase tracking-wider text-slate-300">
                                  Tipo de Fundo
                                </span>
                                <div className="flex items-center bg-slate-950 rounded-lg p-0.5 border border-slate-800 text-[10px] font-bold">
                                  {(
                                    [
                                      { id: 'solid', label: 'Cor' },
                                      { id: 'gradient', label: 'Gradiente' },
                                      { id: 'transparent', label: 'Vazio' },
                                    ] as const
                                  ).map((opt) => (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => setBgMode(opt.id)}
                                      className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                                        bgMode === opt.id
                                          ? 'bg-orange-600 text-white'
                                          : 'text-slate-400 hover:text-white'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {bgMode !== 'transparent' ? (
                                <div className="space-y-3">
                                  <div className="flex items-center gap-2">
                                    <label className="flex items-center gap-2 flex-1 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 cursor-pointer">
                                      <input
                                        type="color"
                                        value={bgColor1}
                                        onChange={(e) => setBgColor1(e.target.value)}
                                        className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                                      />
                                      <span className="text-[11px] font-mono text-slate-300 uppercase">
                                        {bgColor1}
                                      </span>
                                    </label>

                                    {bgMode === 'gradient' && (
                                      <label className="flex items-center gap-2 flex-1 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 cursor-pointer">
                                        <input
                                          type="color"
                                          value={bgColor2}
                                          onChange={(e) => setBgColor2(e.target.value)}
                                          className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                                        />
                                        <span className="text-[11px] font-mono text-slate-300 uppercase">
                                          {bgColor2}
                                        </span>
                                      </label>
                                    )}
                                  </div>

                                  {bgMode === 'gradient' && (
                                    <div className="space-y-1.5">
                                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                        Direção do Gradiente
                                      </span>
                                      <div className="grid grid-cols-4 gap-1">
                                        {(
                                          [
                                            { id: 'to-bottom', label: '↓ Vert' },
                                            { id: 'to-right', label: '→ Horiz' },
                                            { id: 'to-br', label: '↘ Diag' },
                                            { id: 'to-tr', label: '↗ Diag' },
                                          ] as const
                                        ).map((d) => (
                                          <button
                                            key={d.id}
                                            type="button"
                                            onClick={() => setGradientDir(d.id)}
                                            className={`py-1.5 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                                              gradientDir === d.id
                                                ? 'bg-orange-600/25 border-orange-500 text-orange-300'
                                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                                            }`}
                                          >
                                            {d.label}
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {/* Paletas prontas */}
                                  <div className="pt-2 border-t border-slate-800/80 space-y-2">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                      Paletas Promocionais
                                    </span>
                                    <div className="grid grid-cols-2 gap-1.5">
                                      {QUICK_PALETTES.map((pal) => (
                                        <button
                                          key={pal.name}
                                          type="button"
                                          onClick={() => {
                                            setBgColor1(pal.c1)
                                            setBgColor2(pal.c2)
                                            setPriceColor(pal.price)
                                          }}
                                          className="flex items-center gap-2 p-1.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-600 transition cursor-pointer text-left"
                                        >
                                          <span
                                            style={{
                                              background: `linear-gradient(135deg, ${pal.c1}, ${pal.c2})`,
                                            }}
                                            className="w-6 h-6 rounded-lg border border-white/25 shrink-0 shadow"
                                          />
                                          <span className="text-[10.5px] font-bold text-slate-300 truncate">
                                            {pal.name}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <div className="p-4 rounded-xl bg-slate-950/70 border border-dashed border-slate-800 text-center text-[11px] text-slate-400">
                                  Fundo transparente (PNG sem cor de fundo). Ideal para montar com imagens próprias.
                                </div>
                              )}
                            </div>

                            {/* Borda Externa da Capa */}
                            <div className="pt-3 border-t border-slate-800/80 space-y-2 bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold text-slate-200">
                                  Borda da Capa
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="color"
                                    value={coverBorderColor}
                                    onChange={(e) => setCoverBorderColor(e.target.value)}
                                    className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                                    title="Cor da borda da capa"
                                  />
                                  <span className="text-[10px] font-mono text-orange-400 font-bold w-8 text-right">
                                    {coverBorderWidth}px
                                  </span>
                                </div>
                              </div>
                              <input
                                type="range"
                                min="0"
                                max="40"
                                value={coverBorderWidth}
                                onChange={(e) => setCoverBorderWidth(Number(e.target.value))}
                                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                              />
                            </div>

                            {/* Cor padrão da etiqueta de preço */}
                            <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-2">
                              <div>
                                <span className="text-[11px] font-bold text-slate-200 block">
                                  Cor da Tag de Preço
                                </span>
                                <span className="text-[10px] text-slate-500">
                                  Aplicada ao usar esta capa no encarte
                                </span>
                              </div>
                              <input
                                type="color"
                                value={priceColor}
                                onChange={(e) => setPriceColor(e.target.value)}
                                className="w-7 h-7 rounded-lg bg-transparent border-0 cursor-pointer shrink-0"
                              />
                            </div>
                          </div>
                        )}

                        {/* ABA 3: ELEMENTOS (FORMAS + UPLOAD IMAGEM) */}
                        {activeLeftPanel === 'elementos' && (
                          <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
                            <div className="space-y-2">
                              <span className="text-[11px] font-black uppercase tracking-wider text-orange-400 block">
                                Formas Geométricas & Selos
                              </span>
                              <p className="text-[10.5px] text-slate-400 leading-snug">
                                Clique em uma forma para adicionar ao canvas. Personalize cor, borda e tamanho à direita.
                              </p>

                              <div className="grid grid-cols-3 gap-2 pt-1">
                                {COVER_SHAPES.map((shape) => (
                                  <button
                                    key={shape.kind}
                                    type="button"
                                    onClick={() => handleAddShapeLayer(shape.kind)}
                                    className="p-2.5 rounded-xl bg-slate-950/85 hover:bg-slate-800 border border-slate-800 hover:border-orange-500/70 transition cursor-pointer flex flex-col items-center justify-center gap-1.5 group"
                                    title={`Adicionar ${shape.label}`}
                                  >
                                    <div className="w-10 h-10 flex items-center justify-center group-hover:scale-110 transition-transform">
                                      <ShapeSvgGraphic
                                        kind={shape.kind}
                                        fill={shape.defaultColor}
                                        borderRadius={shape.kind === 'rect' ? 14 : shape.kind === 'line' ? 6 : 0}
                                        width={100}
                                        height={shape.kind === 'line' ? 24 : shape.kind === 'ribbon' ? 56 : 100}
                                        className={
                                          shape.kind === 'line'
                                            ? 'w-10 h-2.5'
                                            : shape.kind === 'ribbon'
                                            ? 'w-10 h-6'
                                            : 'w-9 h-9'
                                        }
                                      />
                                    </div>
                                    <span className="text-[10px] font-bold text-slate-300 group-hover:text-white truncate w-full text-center">
                                      {shape.label}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="pt-3 border-t border-slate-800/80 space-y-2">
                              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 block">
                                Suas Imagens
                              </span>
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition"
                              >
                                <Upload className="w-4 h-4 text-orange-400" />
                                <span>+ Enviar Imagem / Logo</span>
                              </button>
                              <p className="text-[10px] text-slate-500 text-center">
                                Você também pode arrastar arquivos ou colar com Ctrl+V
                              </p>
                            </div>
                          </div>
                        )}

                        {/* ABA 4: TEXTO (ADICIONAR + MODELOS PROMOCIONAIS) */}
                        {activeLeftPanel === 'texto' && (
                          <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
                            <button
                              type="button"
                              onClick={() => handleAddTextLayer()}
                              className="w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs shadow-lg shadow-indigo-600/25 flex items-center justify-center gap-2 cursor-pointer transition"
                            >
                              <Type className="w-4 h-4" />
                              <span>+ Inserir Caixa de Texto</span>
                            </button>

                            <div className="space-y-2">
                              <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-400 block">
                                Modelos Prontos (1 Clique)
                              </span>
                              <div className="space-y-2">
                                {COVER_TEXT_PRESETS.map((preset) => (
                                  <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() => handleAddTextLayer(preset)}
                                    className="w-full p-2.5 rounded-xl bg-slate-950/90 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/70 transition cursor-pointer text-left group"
                                  >
                                    <div className="flex items-center justify-between mb-1">
                                      <span className="text-[10px] font-bold text-slate-400">
                                        {preset.label}
                                      </span>
                                      <span className="text-[9.5px] font-mono text-indigo-400">
                                        {preset.fontFamily}
                                      </span>
                                    </div>
                                    <div
                                      style={{
                                        fontFamily: formatFontFamilyCss(preset.fontFamily),
                                        color: preset.color,
                                        backgroundColor: preset.bgEnabled ? preset.bgColor : 'transparent',
                                      }}
                                      className={`text-base leading-tight truncate ${
                                        preset.bgEnabled ? 'px-2 py-0.5 rounded-md inline-block' : ''
                                      } ${preset.uppercase ? 'uppercase' : ''}`}
                                    >
                                      {preset.text.replace('\n', ' ')}
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}

                        {/* ABA 5: CAMADAS */}
                        {activeLeftPanel === 'camadas' && (
                          <>
                            <div className="p-3 pb-2 border-b border-slate-800/80 shrink-0 flex items-center justify-between">
                              <span className="text-[10.5px] font-bold text-slate-400">
                                Arraste para reordenar
                              </span>
                              <span className="text-[10px] text-slate-500 font-semibold">
                                Topo = Frente
                              </span>
                            </div>

                            <div className="flex-1 overflow-y-auto p-3 space-y-2">
                              {sortedLayersTopDown.length === 0 ? (
                                <div className="p-4 rounded-2xl border border-dashed border-slate-800 text-center text-[11px] text-slate-500">
                                  Adicione imagens, formas ou textos nas abas ao lado para gerenciar camadas aqui.
                                </div>
                              ) : (
                                sortedLayersTopDown.map((layer, index) => {
                                  const isSelected = layer.id === selectedLayerId
                                  const isHidden = layer.visible === false
                                  const isTop = index === 0
                                  const isBottom = index === sortedLayersTopDown.length - 1
                                  const isDragTarget =
                                    dragOverLayerId === layer.id && draggedLayerId !== layer.id

                                  return (
                                    <div
                                      key={layer.id}
                                      draggable
                                      onDragStart={(e) => {
                                        setDraggedLayerId(layer.id)
                                        e.dataTransfer.effectAllowed = 'move'
                                      }}
                                      onDragOver={(e) => {
                                        if (!draggedLayerId) return
                                        e.preventDefault()
                                        setDragOverLayerId(layer.id)
                                      }}
                                      onDragLeave={() => {
                                        if (dragOverLayerId === layer.id) setDragOverLayerId(null)
                                      }}
                                      onDrop={(e) => {
                                        e.preventDefault()
                                        if (draggedLayerId) {
                                          reorderLayerByDrop(draggedLayerId, layer.id)
                                        }
                                        setDraggedLayerId(null)
                                        setDragOverLayerId(null)
                                      }}
                                      onDragEnd={() => {
                                        setDraggedLayerId(null)
                                        setDragOverLayerId(null)
                                      }}
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        setSelectedLayerId(layer.id)
                                      }}
                                      className={`p-2 rounded-xl border transition cursor-pointer ${
                                        isDragTarget
                                          ? 'border-orange-400 bg-orange-500/20 ring-2 ring-orange-400/50'
                                          : isSelected
                                          ? 'bg-orange-600/20 border-orange-500/80 shadow'
                                          : 'bg-slate-800/60 border-slate-800 hover:bg-slate-800'
                                      } ${isHidden ? 'opacity-50' : ''}`}
                                    >
                                      <div className="flex items-center gap-2">
                                        <span
                                          title="Arraste para reordenar camada"
                                          className="shrink-0 cursor-grab text-slate-600 hover:text-slate-400"
                                        >
                                          <GripVertical className="w-3.5 h-3.5" />
                                        </span>

                                        <div className="relative shrink-0">
                                          {layer.type === 'image' ? (
                                            <img
                                              src={layer.src}
                                              alt={layer.name}
                                              className="w-9 h-9 rounded-lg bg-slate-950 object-contain p-0.5 border border-slate-700"
                                            />
                                          ) : layer.type === 'shape' ? (
                                            <div className="w-9 h-9 rounded-lg bg-slate-950 border border-slate-700 p-1.5 flex items-center justify-center">
                                              <ShapeSvgGraphic
                                                kind={layer.shapeKind}
                                                fill={layer.fillEnabled ? layer.fillColor : 'none'}
                                                stroke={layer.strokeEnabled ? layer.strokeColor : undefined}
                                                strokeWidth={layer.strokeEnabled ? 6 : 0}
                                                borderRadius={layer.shapeKind === 'rect' ? 14 : 0}
                                                width={100}
                                                height={100}
                                              />
                                            </div>
                                          ) : (
                                            <div className="w-9 h-9 rounded-lg bg-indigo-950/90 border border-indigo-500/50 flex items-center justify-center text-indigo-300 font-black text-sm">
                                              T
                                            </div>
                                          )}
                                          <span className="absolute -top-1.5 -left-1.5 w-4 h-4 rounded-full bg-slate-900 border border-slate-600 text-[9px] font-black text-slate-300 flex items-center justify-center">
                                            {sortedLayersTopDown.length - index}
                                          </span>
                                        </div>

                                        <div className="flex-1 min-w-0">
                                          <p className="text-[11px] font-bold text-slate-100 truncate">
                                            {layer.type === 'text' ? layer.text || layer.name : layer.name}
                                          </p>
                                          <p className="text-[10px] text-slate-500 font-mono">
                                            {layer.type === 'text'
                                              ? `Texto • ${layer.fontSize}px`
                                              : layer.type === 'shape'
                                              ? `Forma • ${layer.width}×${layer.height}`
                                              : `Img • X:${layer.x} Y:${layer.y}`}
                                          </p>
                                        </div>
                                      </div>

                                      <div className="mt-2 pt-1.5 border-t border-slate-700/50 flex items-center justify-between gap-1">
                                        <div className="flex items-center gap-0.5">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation()
                                              moveLayerUp(layer.id)
                                            }}
                                            disabled={isTop}
                                            className="p-1 text-slate-400 hover:text-orange-400 hover:bg-slate-900/70 rounded-lg transition cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed"
                                            title="Subir 1 camada"
                                          >
                                            <ChevronUp className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation()
                                              moveLayerDown(layer.id)
                                            }}
                                            disabled={isBottom}
                                            className="p-1 text-slate-400 hover:text-orange-400 hover:bg-slate-900/70 rounded-lg transition cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed"
                                            title="Descer 1 camada"
                                          >
                                            <ChevronDown className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation()
                                              toggleLayerVisibility(layer.id)
                                            }}
                                            className="p-1 text-slate-400 hover:text-white hover:bg-slate-900/70 rounded-lg transition cursor-pointer"
                                            title={isHidden ? 'Mostrar camada' : 'Ocultar camada'}
                                          >
                                            {isHidden ? (
                                              <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                                            ) : (
                                              <Eye className="w-3.5 h-3.5" />
                                            )}
                                          </button>
                                        </div>

                                        <div className="flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation()
                                              duplicateLayer(layer.id)
                                            }}
                                            className="px-1.5 py-0.5 text-[10px] font-bold text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 rounded-lg flex items-center gap-1 transition cursor-pointer"
                                            title="Duplicar camada"
                                          >
                                            <Copy className="w-3 h-3" />
                                            <span>Duplicar</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation()
                                              deleteLayer(layer.id)
                                            }}
                                            className="p-1 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition cursor-pointer"
                                            title="Excluir camada"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  )
                                })
                              )}
                            </div>
                          </>
                        )}

                        {/* ATALHOS */}
                        <div className="p-2.5 bg-slate-950/60 border-t border-slate-800 text-[10px] text-slate-400 shrink-0">
                          <p className="font-bold text-slate-300 flex items-center gap-1 text-[11px] mb-1">
                            <HelpCircle className="w-3 h-3 text-orange-400" /> Atalhos:
                          </p>
                          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
                            <span>
                              <kbd className="px-1 bg-slate-800 rounded text-slate-300 font-mono">Ctrl+D</kbd> Duplicar
                            </span>
                            <span>
                              <kbd className="px-1 bg-slate-800 rounded text-slate-300 font-mono">Ctrl+Z</kbd> Desfazer
                            </span>
                            <span>
                              <kbd className="px-1 bg-slate-800 rounded text-slate-300 font-mono">Setas</kbd> Mover
                            </span>
                            <span>
                              <kbd className="px-1 bg-slate-800 rounded text-slate-300 font-mono">Ctrl+V</kbd> Colar img
                            </span>
                          </div>
                        </div>
                      </div>
                    </motion.aside>
                  )}
                </AnimatePresence>
              </div>

              {/* ÁREA CENTRAL DO CANVAS */}
              <div
                ref={canvasAreaRef}
                className="flex-1 overflow-auto bg-slate-950 p-5 flex flex-col items-center justify-center relative cursor-default"
                onClick={(e) => {
                  if (e.target === e.currentTarget) {
                    setSelectedLayerId(null)
                  }
                }}
                onDragOver={handleCanvasDragOver}
                onDragLeave={handleCanvasDragLeave}
                onDrop={handleCanvasDrop}
              >
                {isDraggingFileOver && (
                  <div className="absolute inset-0 z-40 bg-orange-600/20 border-4 border-dashed border-orange-500 flex flex-col items-center justify-center backdrop-blur-xs pointer-events-none">
                    <Upload className="w-16 h-16 text-orange-400 animate-bounce mb-3" />
                    <p className="text-xl font-black text-white">
                      Solte suas imagens para adicionar à capa!
                    </p>
                  </div>
                )}

                {/* QUADRO DO CANVAS (POST OU STORY) */}
                <div
                  style={{
                    width: canvasWidth * zoom,
                    height: canvasHeight * zoom,
                  }}
                  className="relative transition-all duration-100 shadow-2xl rounded-2xl overflow-hidden shrink-0 border-2 border-slate-700/90"
                >
                  {/* Checkerboard para transparência */}
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      backgroundImage: `
                        linear-gradient(45deg, #1e293b 25%, transparent 25%),
                        linear-gradient(-45deg, #1e293b 25%, transparent 25%),
                        linear-gradient(45deg, transparent 75%, #1e293b 75%),
                        linear-gradient(-45deg, transparent 75%, #1e293b 75%)
                      `,
                      backgroundSize: '24px 24px',
                      backgroundPosition: '0 0, 0 12px, 12px -12px, -12px 0px',
                      backgroundColor: '#0f172a',
                    }}
                  />

                  <div
                    ref={canvasRef}
                    style={{
                      width: canvasWidth,
                      height: canvasHeight,
                      transform: `scale(${zoom})`,
                      transformOrigin: 'top left',
                      backgroundColor: bgMode === 'solid' ? bgColor1 : 'transparent',
                      backgroundImage:
                        bgMode === 'gradient'
                          ? getGradientCss(gradientDir, bgColor1, bgColor2)
                          : undefined,
                    }}
                    className="absolute inset-0 select-none overflow-hidden"
                    onClick={(e) => {
                      if (e.target === e.currentTarget) {
                        setSelectedLayerId(null)
                      }
                    }}
                  >
                    {/* Dica sutil quando canvas está sem camadas */}
                    {layers.length === 0 && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none p-16 text-center">
                        <div className="bg-slate-900/80 backdrop-blur-md border border-slate-700/80 rounded-3xl p-10 max-w-2xl shadow-xl">
                          <ImageIcon className="w-16 h-16 text-orange-400 mx-auto mb-4" />
                          <p className="text-4xl font-black text-white tracking-tight">
                            {format === 'POST' ? 'CAPA POST (1080×1350)' : 'CAPA STORY (1080×1920)'}
                          </p>
                          <p className="text-2xl text-slate-200 font-semibold mt-3">
                            Adicione imagens, formas ou textos nas abas à esquerda (ou cole com Ctrl+V)
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Borda Externa da Capa */}
                    {coverBorderWidth > 0 && (
                      <div
                        className="absolute inset-0 pointer-events-none z-[999]"
                        style={{
                          boxShadow: `inset 0 0 0 ${coverBorderWidth}px ${coverBorderColor}`,
                        }}
                      />
                    )}

                    {/* CAMADAS RENDERIZADAS */}
                    {layers
                      .filter((l) => l.visible !== false)
                      .map((layer) => {
                        const isSelected = layer.id === selectedLayerId

                        if (layer.type === 'image') {
                          return (
                            <div
                              key={layer.id}
                              style={{
                                position: 'absolute',
                                left: layer.x,
                                top: layer.y,
                                width: layer.width,
                                height: layer.height,
                                transform: `translate(-50%, -50%) rotate(${layer.rotation}deg) scaleX(${
                                  layer.flipH ? -1 : 1
                                }) scaleY(${layer.flipV ? -1 : 1})`,
                                opacity: layer.opacity,
                                zIndex: layer.zIndex,
                                cursor: isSelected ? 'move' : 'pointer',
                              }}
                              onPointerDown={(e) => handlePointerDown(e, 'move', undefined, layer.id)}
                              onClick={(e) => {
                                e.stopPropagation()
                                setSelectedLayerId(layer.id)
                              }}
                              className={`group relative ${
                                isSelected ? 'ring-4 ring-orange-500 shadow-2xl' : ''
                              }`}
                            >
                              <img
                                src={layer.src}
                                alt={layer.name}
                                draggable={false}
                                className="w-full h-full object-contain pointer-events-none"
                              />

                              {isSelected && (
                                <>
                                  {/* Handle Rotação */}
                                  <div
                                    style={{
                                      transform: `translate(-50%, -100%) scaleX(${
                                        layer.flipH ? -1 : 1
                                      }) scaleY(${layer.flipV ? -1 : 1})`,
                                    }}
                                    className="absolute -top-8 left-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing z-30"
                                    onPointerDown={(e) => handlePointerDown(e, 'rotate')}
                                    onClick={(e) => e.stopPropagation()}
                                    title="Arraste para rotacionar"
                                  >
                                    <div className="w-9 h-9 rounded-full bg-orange-500 text-white flex items-center justify-center shadow-lg border-2 border-white">
                                      <RotateCw className="w-4 h-4" />
                                    </div>
                                    <div className="w-1 h-5 bg-orange-500" />
                                  </div>

                                  {/* Cantos de Resize */}
                                  <div
                                    className="absolute -top-3.5 -left-3.5 w-7 h-7 rounded-full bg-white border-4 border-orange-500 shadow cursor-nwse-resize z-30"
                                    onPointerDown={(e) => handlePointerDown(e, 'resize', 'nw')}
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                  <div
                                    className="absolute -top-3.5 -right-3.5 w-7 h-7 rounded-full bg-white border-4 border-orange-500 shadow cursor-nesw-resize z-30"
                                    onPointerDown={(e) => handlePointerDown(e, 'resize', 'ne')}
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                  <div
                                    className="absolute -bottom-3.5 -left-3.5 w-7 h-7 rounded-full bg-white border-4 border-orange-500 shadow cursor-nesw-resize z-30"
                                    onPointerDown={(e) => handlePointerDown(e, 'resize', 'sw')}
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                  <div
                                    className="absolute -bottom-3.5 -right-3.5 w-7 h-7 rounded-full bg-white border-4 border-orange-500 shadow cursor-nwse-resize z-30"
                                    onPointerDown={(e) => handlePointerDown(e, 'resize', 'se')}
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                </>
                              )}
                            </div>
                          )
                        }

                        // Camada de Forma / Elemento
                        if (layer.type === 'shape') {
                          return (
                            <div
                              key={layer.id}
                              style={{
                                position: 'absolute',
                                left: layer.x,
                                top: layer.y,
                                width: layer.width,
                                height: layer.height,
                                transform: `translate(-50%, -50%) rotate(${layer.rotation}deg)`,
                                opacity: layer.opacity,
                                zIndex: layer.zIndex,
                                cursor: isSelected ? 'move' : 'pointer',
                                outline: isSelected ? '2px solid #f97316' : undefined,
                                outlineOffset: isSelected ? '2px' : undefined,
                              }}
                              onPointerDown={(e) => handlePointerDown(e, 'move', undefined, layer.id)}
                              onClick={(e) => {
                                e.stopPropagation()
                                setSelectedLayerId(layer.id)
                              }}
                              className="relative"
                            >
                              <ShapeSvgGraphic
                                kind={layer.shapeKind}
                                fill={layer.fillEnabled ? layer.fillColor : 'none'}
                                stroke={layer.strokeEnabled ? layer.strokeColor : undefined}
                                strokeWidth={layer.strokeEnabled ? layer.strokeWidth : 0}
                                borderRadius={layer.borderRadius}
                                width={layer.width}
                                height={layer.height}
                                shadow={layer.shadowEnabled}
                                className="w-full h-full pointer-events-none"
                              />

                              {isSelected && (
                                <>
                                  {/* Handle Rotação */}
                                  <div
                                    style={{ transform: 'translate(-50%, -100%)' }}
                                    className="absolute -top-8 left-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing z-30"
                                    onPointerDown={(e) => handlePointerDown(e, 'rotate')}
                                    onClick={(e) => e.stopPropagation()}
                                    title="Arraste para rotacionar"
                                  >
                                    <div className="w-9 h-9 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow-lg border-2 border-white">
                                      <RotateCw className="w-4 h-4" />
                                    </div>
                                    <div className="w-1 h-5 bg-amber-500" />
                                  </div>

                                  {/* Laterais: Largura e Altura */}
                                  <div
                                    className="absolute top-1/2 -left-3 -translate-y-1/2 w-5 h-10 rounded-full bg-white border-4 border-amber-500 shadow cursor-ew-resize z-30"
                                    onPointerDown={(e) => handlePointerDown(e, 'resize', 'w')}
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                  <div
                                    className="absolute top-1/2 -right-3 -translate-y-1/2 w-5 h-10 rounded-full bg-white border-4 border-amber-500 shadow cursor-ew-resize z-30"
                                    onPointerDown={(e) => handlePointerDown(e, 'resize', 'e')}
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                  <div
                                    className="absolute -top-3 left-1/2 -translate-x-1/2 w-10 h-5 rounded-full bg-white border-4 border-amber-500 shadow cursor-ns-resize z-30"
                                    onPointerDown={(e) => handlePointerDown(e, 'resize', 'n')}
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                  <div
                                    className="absolute -bottom-3 left-1/2 -translate-x-1/2 w-10 h-5 rounded-full bg-white border-4 border-amber-500 shadow cursor-ns-resize z-30"
                                    onPointerDown={(e) => handlePointerDown(e, 'resize', 's')}
                                    onClick={(e) => e.stopPropagation()}
                                  />

                                  {/* Cantos */}
                                  <div
                                    className="absolute -top-3.5 -left-3.5 w-7 h-7 rounded-full bg-white border-4 border-amber-500 shadow cursor-nwse-resize z-30"
                                    onPointerDown={(e) => handlePointerDown(e, 'resize', 'nw')}
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                  <div
                                    className="absolute -top-3.5 -right-3.5 w-7 h-7 rounded-full bg-white border-4 border-amber-500 shadow cursor-nesw-resize z-30"
                                    onPointerDown={(e) => handlePointerDown(e, 'resize', 'ne')}
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                  <div
                                    className="absolute -bottom-3.5 -left-3.5 w-7 h-7 rounded-full bg-white border-4 border-amber-500 shadow cursor-nesw-resize z-30"
                                    onPointerDown={(e) => handlePointerDown(e, 'resize', 'sw')}
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                  <div
                                    className="absolute -bottom-3.5 -right-3.5 w-7 h-7 rounded-full bg-white border-4 border-amber-500 shadow cursor-nwse-resize z-30"
                                    onPointerDown={(e) => handlePointerDown(e, 'resize', 'se')}
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                </>
                              )}
                            </div>
                          )
                        }

                        // Camada de Texto
                        return (
                          <div
                            key={layer.id}
                            style={{
                              position: 'absolute',
                              left: layer.x,
                              top: layer.y,
                              width: layer.width,
                              transform: `translate(-50%, -50%) rotate(${layer.rotation}deg)`,
                              opacity: layer.opacity,
                              zIndex: layer.zIndex,
                              cursor: isSelected ? 'move' : 'pointer',
                            }}
                            onPointerDown={(e) => handlePointerDown(e, 'move', undefined, layer.id)}
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedLayerId(layer.id)
                            }}
                            onDoubleClick={(e) => {
                              e.stopPropagation()
                              setSelectedLayerId(layer.id)
                              textEditorRef.current?.focus()
                              textEditorRef.current?.select()
                            }}
                            className={`relative ${
                              isSelected ? 'ring-4 ring-indigo-400 rounded-xl' : ''
                            }`}
                          >
                            <div
                              style={{
                                fontFamily: formatFontFamilyCss(layer.fontFamily),
                                fontSize: `${layer.fontSize}px`,
                                color: layer.color,
                                fontWeight: Number(layer.fontWeight),
                                fontStyle: layer.fontStyle,
                                textAlign: layer.textAlign,
                                textTransform: layer.uppercase ? 'uppercase' : 'none',
                                lineHeight: layer.lineHeight,
                                letterSpacing: `${layer.letterSpacing}px`,
                                whiteSpace: 'pre-wrap',
                                wordBreak: 'break-word',
                                WebkitTextStroke:
                                  layer.strokeEnabled && layer.strokeWidth > 0
                                    ? `${layer.strokeWidth * 2}px ${layer.strokeColor}`
                                    : undefined,
                                paintOrder: 'stroke fill',
                                textShadow: layer.shadowEnabled
                                  ? '0 5px 12px rgba(0,0,0,0.55)'
                                  : undefined,
                                backgroundColor: layer.bgEnabled ? layer.bgColor : 'transparent',
                                padding: layer.bgEnabled
                                  ? `${layer.bgPaddingY}px ${layer.bgPaddingX}px`
                                  : '4px 8px',
                                borderRadius: layer.bgEnabled ? `${layer.bgRadius}px` : undefined,
                                boxShadow:
                                  layer.bgEnabled && layer.shadowEnabled
                                    ? '0 8px 18px rgba(0,0,0,0.35)'
                                    : undefined,
                              }}
                              className="pointer-events-none select-none"
                            >
                              {layer.text || 'Digite seu texto...'}
                            </div>

                            {isSelected && (
                              <>
                                {/* Handle Rotação */}
                                <div
                                  style={{ transform: 'translate(-50%, -100%)' }}
                                  className="absolute -top-8 left-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing z-30"
                                  onPointerDown={(e) => handlePointerDown(e, 'rotate')}
                                  onClick={(e) => e.stopPropagation()}
                                  title="Arraste para rotacionar"
                                >
                                  <div className="w-9 h-9 rounded-full bg-indigo-500 text-white flex items-center justify-center shadow-lg border-2 border-white">
                                    <RotateCw className="w-4 h-4" />
                                  </div>
                                  <div className="w-1 h-5 bg-indigo-500" />
                                </div>

                                {/* Laterais: Largura da Caixa */}
                                <div
                                  className="absolute top-1/2 -left-3 -translate-y-1/2 w-5 h-12 rounded-full bg-white border-4 border-indigo-500 shadow cursor-ew-resize z-30"
                                  onPointerDown={(e) => handlePointerDown(e, 'resize', 'w')}
                                  onClick={(e) => e.stopPropagation()}
                                  title="Ajustar largura da caixa de texto"
                                />
                                <div
                                  className="absolute top-1/2 -right-3 -translate-y-1/2 w-5 h-12 rounded-full bg-white border-4 border-indigo-500 shadow cursor-ew-resize z-30"
                                  onPointerDown={(e) => handlePointerDown(e, 'resize', 'e')}
                                  onClick={(e) => e.stopPropagation()}
                                  title="Ajustar largura da caixa de texto"
                                />

                                {/* Cantos: Escalar tamanho do texto */}
                                <div
                                  className="absolute -top-3.5 -left-3.5 w-7 h-7 rounded-full bg-white border-4 border-indigo-500 shadow cursor-nwse-resize z-30"
                                  onPointerDown={(e) => handlePointerDown(e, 'resize', 'nw')}
                                  onClick={(e) => e.stopPropagation()}
                                />
                                <div
                                  className="absolute -top-3.5 -right-3.5 w-7 h-7 rounded-full bg-white border-4 border-indigo-500 shadow cursor-nesw-resize z-30"
                                  onPointerDown={(e) => handlePointerDown(e, 'resize', 'ne')}
                                  onClick={(e) => e.stopPropagation()}
                                />
                                <div
                                  className="absolute -bottom-3.5 -left-3.5 w-7 h-7 rounded-full bg-white border-4 border-indigo-500 shadow cursor-nesw-resize z-30"
                                  onPointerDown={(e) => handlePointerDown(e, 'resize', 'sw')}
                                  onClick={(e) => e.stopPropagation()}
                                />
                                <div
                                  className="absolute -bottom-3.5 -right-3.5 w-7 h-7 rounded-full bg-white border-4 border-indigo-500 shadow cursor-nwse-resize z-30"
                                  onPointerDown={(e) => handlePointerDown(e, 'resize', 'se')}
                                  onClick={(e) => e.stopPropagation()}
                                />
                              </>
                            )}
                          </div>
                        )
                      })}
                  </div>
                </div>

                {/* BARRA RÁPIDA ABAIXO DO CANVAS */}
                {selectedLayer && (
                  <div className="mt-3 flex items-center gap-1.5 bg-slate-900/95 border border-slate-700/80 rounded-2xl px-3 py-1.5 shadow-xl flex-wrap justify-center">
                    {selectedLayer.type === 'image' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setCroppingLayerId(selectedLayer.id)}
                          className="px-2.5 py-1.5 rounded-xl bg-orange-600/20 hover:bg-orange-600/35 text-orange-300 border border-orange-500/40 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
                          title="Recortar área desta imagem"
                        >
                          <Crop className="w-3.5 h-3.5" />
                          <span>Recortar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => fitImageToCanvas('cover')}
                          className="px-2.5 py-1.5 rounded-xl bg-orange-600/20 hover:bg-orange-600/35 text-orange-300 border border-orange-500/40 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
                          title="Preencher toda a capa com esta imagem"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>Preencher Capa</span>
                        </button>
                        <div className="h-5 w-px bg-slate-800 mx-0.5" />
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => duplicateLayer(selectedLayer.id)}
                      className="px-2.5 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Duplicar</span>
                    </button>
                    <div className="h-5 w-px bg-slate-800 mx-0.5" />
                    <button
                      type="button"
                      onClick={() => moveLayerUp(selectedLayer.id)}
                      disabled={selectedLayerOrderIdx <= 0}
                      className="px-2 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition disabled:opacity-35 disabled:cursor-not-allowed"
                    >
                      <ArrowUp className="w-3.5 h-3.5 text-orange-400" />
                      <span>Subir</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => moveLayerDown(selectedLayer.id)}
                      disabled={
                        selectedLayerOrderIdx === -1 ||
                        selectedLayerOrderIdx >= sortedLayersTopDown.length - 1
                      }
                      className="px-2 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition disabled:opacity-35 disabled:cursor-not-allowed"
                    >
                      <ArrowDown className="w-3.5 h-3.5 text-orange-400" />
                      <span>Descer</span>
                    </button>
                    <div className="h-5 w-px bg-slate-800 mx-0.5" />
                    <button
                      type="button"
                      onClick={() => alignSelectedLayer('center')}
                      className="px-2 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                    >
                      <Crosshair className="w-3.5 h-3.5 text-orange-400" />
                      <span>Centralizar</span>
                    </button>
                  </div>
                )}
              </div>

              {/* PAINEL DIREITO: PROPRIEDADES DA CAMADA SELECIONADA (IMAGEM OU TEXTO) */}
              <aside className="w-80 border-l border-slate-800 bg-slate-900 flex flex-col shrink-0 overflow-y-auto">
                <div className="p-4">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-orange-500" />
                    {selectedLayer
                      ? selectedLayer.type === 'image'
                        ? 'Editar Imagem'
                        : selectedLayer.type === 'shape'
                        ? 'Editar Forma'
                        : 'Editar Texto'
                      : 'Nenhuma Camada Selecionada'}
                  </h3>

                  {selectedLayer ? (
                    <div className="space-y-4">
                      {/* CABEÇALHO DA CAMADA */}
                      {selectedLayer.type === 'image' ? (
                        <>
                          <div className="flex items-center gap-2.5 p-2 bg-slate-800/80 rounded-xl border border-slate-700/80">
                            <img
                              src={selectedLayer.src}
                              alt={selectedLayer.name}
                              className="w-10 h-10 object-contain rounded-lg bg-slate-950 p-1 border border-slate-700 shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <input
                                type="text"
                                value={selectedLayer.name}
                                onChange={(e) => updateSelectedLayer({ name: e.target.value })}
                                className="w-full bg-transparent text-xs font-bold text-white focus:outline-none focus:bg-slate-900/80 rounded px-1 -ml-1 select-text"
                              />
                              <p className="text-[10px] text-slate-400 mt-0.5">
                                {selectedLayer.width} × {selectedLayer.height} px • Camada{' '}
                                {sortedLayersTopDown.length - selectedLayerOrderIdx}/
                                {sortedLayersTopDown.length}
                              </p>
                            </div>
                          </div>

                          {/* REMOVEDOR DE FUNDO */}
                          <div className="space-y-2 pt-1">
                            <label className="block text-[11px] font-bold text-orange-400 uppercase tracking-wider">
                              Removedor de Fundo
                            </label>

                            <button
                              type="button"
                              onClick={handleRemoveBackgroundAI}
                              disabled={isProcessingAI || isProcessingFast}
                              className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-orange-600 via-amber-600 to-orange-500 hover:from-orange-500 hover:to-amber-500 text-white font-black text-xs shadow-lg shadow-orange-600/30 flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                            >
                              {isProcessingAI ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                                  <span>{aiStep || 'Recortando com IA...'}</span>
                                </>
                              ) : (
                                <>
                                  <Sparkles className="w-4 h-4 text-yellow-200" />
                                  <span>Remover Fundo com IA</span>
                                </>
                              )}
                            </button>

                            {isProcessingAI && aiProgress > 0 && (
                              <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-orange-500 h-full transition-all duration-300"
                                  style={{ width: `${aiProgress}%` }}
                                />
                              </div>
                            )}

                            <div className="pt-2 border-t border-slate-800/80">
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1">
                                  <Zap className="w-3 h-3 text-amber-400" /> Fundo Branco / Claro
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono">
                                  Tolerância {fastTolerance}%
                                </span>
                              </div>
                              <input
                                type="range"
                                min="5"
                                max="60"
                                value={fastTolerance}
                                onChange={(e) => setFastTolerance(Number(e.target.value))}
                                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                              />
                              <button
                                type="button"
                                onClick={handleRemoveFastBackground}
                                disabled={isProcessingAI || isProcessingFast}
                                className="mt-1.5 w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-bold text-xs border border-slate-700 flex items-center justify-center gap-1.5 transition cursor-pointer"
                              >
                                {isProcessingFast ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-400" />
                                ) : (
                                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                                )}
                                <span>Recortar Fundo Claro (Instantâneo)</span>
                              </button>
                            </div>
                          </div>

                          {/* AJUSTE DE IMAGEM NA CAPA */}
                          <div className="space-y-1.5 pt-2 border-t border-slate-800">
                            <button
                              type="button"
                              onClick={() => setCroppingLayerId(selectedLayer.id)}
                              className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-orange-600/20 text-slate-100 hover:text-orange-200 border border-slate-700 hover:border-orange-500/50 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                              title="Recortar bordas ou enquadrar apenas uma parte desta imagem"
                            >
                              <Crop className="w-4 h-4 text-orange-400" />
                              <span>Recortar Imagem</span>
                            </button>
                            <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => fitImageToCanvas('cover')}
                              className="py-2 px-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-[10px] font-bold border border-slate-700 flex items-center justify-center gap-1 cursor-pointer transition"
                              title="Preencher toda a área da capa"
                            >
                              <Maximize2 className="w-3.5 h-3.5 text-orange-400" />
                              <span>Preencher Capa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => fitImageToCanvas('contain')}
                              className="py-2 px-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-[10px] font-bold border border-slate-700 flex items-center justify-center gap-1 cursor-pointer transition"
                              title="Encaixar imagem inteira dentro da capa"
                            >
                              <Minimize2 className="w-3.5 h-3.5 text-orange-400" />
                              <span>Ajustar Inteira</span>
                            </button>
                            </div>
                          </div>

                          {/* TRANSFORMAR IMAGEM */}
                          <div className="grid grid-cols-4 gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedLayer({
                                  rotation: (selectedLayer.rotation + 90) % 360,
                                })
                              }
                              className="p-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-slate-300 hover:text-white flex flex-col items-center gap-1 text-[10px] font-bold border border-slate-700/80 cursor-pointer"
                            >
                              <RotateCw className="w-4 h-4 text-orange-400" />
                              <span>Girar</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => updateSelectedLayer({ flipH: !selectedLayer.flipH })}
                              className={`p-2 rounded-xl flex flex-col items-center gap-1 text-[10px] font-bold border cursor-pointer ${
                                selectedLayer.flipH
                                  ? 'bg-orange-600/30 border-orange-500 text-orange-400'
                                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700/80 text-slate-300 hover:text-white'
                              }`}
                            >
                              <FlipHorizontal className="w-4 h-4" />
                              <span>Inverter H</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => updateSelectedLayer({ flipV: !selectedLayer.flipV })}
                              className={`p-2 rounded-xl flex flex-col items-center gap-1 text-[10px] font-bold border cursor-pointer ${
                                selectedLayer.flipV
                                  ? 'bg-orange-600/30 border-orange-500 text-orange-400'
                                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700/80 text-slate-300 hover:text-white'
                              }`}
                            >
                              <FlipVertical className="w-4 h-4" />
                              <span>Inverter V</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => duplicateLayer(selectedLayer.id)}
                              className="p-2 bg-emerald-600/15 hover:bg-emerald-600/25 rounded-xl text-emerald-300 hover:text-emerald-200 flex flex-col items-center gap-1 text-[10px] font-bold border border-emerald-500/40 cursor-pointer"
                            >
                              <Copy className="w-4 h-4 text-emerald-400" />
                              <span>Duplicar</span>
                            </button>
                          </div>
                        </>
                      ) : selectedLayer.type === 'shape' ? (
                        /* ========================================================
                           CONTROLES DE CAMADA DE FORMA / ELEMENTO
                           ======================================================== */
                        <div className="space-y-3.5">
                          <div className="flex items-center gap-2.5 p-2 bg-slate-800/80 rounded-xl border border-slate-700/80">
                            <div className="w-10 h-10 rounded-lg bg-slate-950 p-1.5 border border-slate-700 shrink-0 flex items-center justify-center">
                              <ShapeSvgGraphic
                                kind={selectedLayer.shapeKind}
                                fill={selectedLayer.fillEnabled ? selectedLayer.fillColor : 'none'}
                                stroke={selectedLayer.strokeEnabled ? selectedLayer.strokeColor : undefined}
                                strokeWidth={selectedLayer.strokeEnabled ? 6 : 0}
                                borderRadius={selectedLayer.shapeKind === 'rect' ? 14 : 0}
                                width={100}
                                height={100}
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <input
                                type="text"
                                value={selectedLayer.name}
                                onChange={(e) => updateSelectedLayer({ name: e.target.value })}
                                className="w-full bg-transparent text-xs font-bold text-white focus:outline-none focus:bg-slate-900/80 rounded px-1 -ml-1 select-text"
                              />
                              <p className="text-[10px] text-slate-400 mt-0.5">
                                {selectedLayer.width} × {selectedLayer.height} px • Forma
                              </p>
                            </div>
                          </div>

                          {/* Preenchimento */}
                          <div className="p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl space-y-2">
                            <div className="flex items-center justify-between">
                              <label className="flex items-center gap-2 text-[11px] font-bold text-slate-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={selectedLayer.fillEnabled}
                                  onChange={(e) =>
                                    updateSelectedLayer({ fillEnabled: e.target.checked })
                                  }
                                  className="accent-orange-500 cursor-pointer"
                                />
                                Cor de Preenchimento
                              </label>
                              {selectedLayer.fillEnabled && (
                                <input
                                  type="color"
                                  value={selectedLayer.fillColor}
                                  onChange={(e) =>
                                    updateSelectedLayer({ fillColor: e.target.value })
                                  }
                                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                                />
                              )}
                            </div>

                            {selectedLayer.fillEnabled && (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {TEXT_SWATCHES.map((hex) => (
                                  <button
                                    key={hex}
                                    type="button"
                                    onClick={() => updateSelectedLayer({ fillColor: hex })}
                                    style={{ backgroundColor: hex }}
                                    className={`w-6 h-6 rounded-full border-2 cursor-pointer transition hover:scale-110 ${
                                      selectedLayer.fillColor.toLowerCase() === hex
                                        ? 'border-orange-400 ring-2 ring-orange-400/50'
                                        : 'border-slate-600'
                                    }`}
                                  />
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Borda / Contorno & Espessura (sempre visível) */}
                          <div className="p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-slate-200">
                                Borda / Espessura
                              </span>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="color"
                                  value={selectedLayer.strokeColor}
                                  onChange={(e) =>
                                    updateSelectedLayer({
                                      strokeColor: e.target.value,
                                      strokeEnabled: selectedLayer.strokeWidth > 0,
                                    })
                                  }
                                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                                  title="Cor da borda"
                                />
                                <div className="flex items-center bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-0.5 w-14">
                                  <input
                                    type="number"
                                    min={0}
                                    max={40}
                                    value={selectedLayer.strokeEnabled ? selectedLayer.strokeWidth : 0}
                                    onChange={(e) => {
                                      const val = Math.max(0, Math.min(40, Number(e.target.value) || 0))
                                      updateSelectedLayer({
                                        strokeWidth: val,
                                        strokeEnabled: val > 0,
                                      })
                                    }}
                                    className="w-full bg-transparent text-[11px] font-mono text-white text-right focus:outline-none select-text"
                                  />
                                  <span className="text-[9px] text-slate-500 ml-0.5">px</span>
                                </div>
                              </div>
                            </div>

                            <input
                              type="range"
                              min="0"
                              max="40"
                              value={selectedLayer.strokeEnabled ? selectedLayer.strokeWidth : 0}
                              onChange={(e) => {
                                const val = Number(e.target.value)
                                updateSelectedLayer({
                                  strokeWidth: val,
                                  strokeEnabled: val > 0,
                                })
                              }}
                              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                            />

                            {(selectedLayer.shapeKind === 'rect' || selectedLayer.shapeKind === 'line') && (
                              <div className="pt-1 border-t border-slate-800/80">
                                <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                                  <span>Arredondamento</span>
                                  <span className="font-mono">{selectedLayer.borderRadius}px</span>
                                </div>
                                <input
                                  type="range"
                                  min="0"
                                  max="120"
                                  value={selectedLayer.borderRadius}
                                  onChange={(e) =>
                                    updateSelectedLayer({ borderRadius: Number(e.target.value) })
                                  }
                                  className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                                />
                              </div>
                            )}

                            <label className="flex items-center gap-2 text-[11px] font-bold text-slate-200 cursor-pointer pt-1 border-t border-slate-800/80">
                              <input
                                type="checkbox"
                                checked={selectedLayer.shadowEnabled}
                                onChange={(e) =>
                                  updateSelectedLayer({ shadowEnabled: e.target.checked })
                                }
                                className="accent-orange-500 cursor-pointer"
                              />
                              Sombra Projetada
                            </label>
                          </div>
                        </div>
                      ) : (
                        /* ========================================================
                           CONTROLES DE CAMADA DE TEXTO
                           ======================================================== */
                        <div className="space-y-3.5">
                          <div>
                            <label className="block text-[11px] font-bold text-indigo-400 uppercase tracking-wider mb-1">
                              Conteúdo do Texto
                            </label>
                            <textarea
                              ref={textEditorRef}
                              rows={3}
                              value={selectedLayer.text}
                              onChange={(e) =>
                                updateSelectedLayer({
                                  text: e.target.value,
                                  name: e.target.value.split('\n')[0].slice(0, 24) || 'Texto',
                                })
                              }
                              placeholder="Digite o texto da capa..."
                              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl text-xs font-bold text-white placeholder-slate-500 focus:outline-none select-text resize-none"
                            />
                          </div>

                          {/* Fonte (Google Fonts) */}
                          <div>
                            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 mb-1">
                              <span>Fonte (Google Fonts)</span>
                              <span className="text-[10px] text-indigo-300 font-bold">
                                {selectedLayer.fontFamily || 'Poppins'}
                              </span>
                            </div>
                            <select
                              value={selectedLayer.fontFamily || 'Poppins'}
                              onChange={(e) =>
                                updateSelectedLayer({ fontFamily: e.target.value })
                              }
                              style={{ fontFamily: formatFontFamilyCss(selectedLayer.fontFamily) }}
                              className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl text-xs font-bold text-white focus:outline-none cursor-pointer mb-1.5"
                            >
                              {GOOGLE_FONTS.map((font) => (
                                <option
                                  key={font.family}
                                  value={font.family}
                                  style={{ fontFamily: formatFontFamilyCss(font.family) }}
                                  className="bg-slate-900 text-white"
                                >
                                  {font.name} — {font.category}
                                </option>
                              ))}
                            </select>

                            {/* Prévia visual rápida das fontes populares */}
                            <div className="grid grid-cols-3 gap-1 max-h-28 overflow-y-auto pr-0.5 scrollbar-thin">
                              {GOOGLE_FONTS.map((font) => {
                                const isCurrent = (selectedLayer.fontFamily || 'Poppins') === font.family
                                return (
                                  <button
                                    key={font.family}
                                    type="button"
                                    onClick={() => updateSelectedLayer({ fontFamily: font.family })}
                                    style={{ fontFamily: formatFontFamilyCss(font.family) }}
                                    title={`${font.name} (${font.category})`}
                                    className={`px-1.5 py-1 rounded-lg border text-[11px] truncate transition cursor-pointer ${
                                      isCurrent
                                        ? 'bg-indigo-600/30 border-indigo-400 text-white shadow-sm'
                                        : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                                    }`}
                                  >
                                    {font.name}
                                  </button>
                                )
                              })}
                            </div>
                          </div>

                          {/* Tamanho da Fonte */}
                          <div>
                            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 mb-1">
                              <span>Tamanho da Fonte</span>
                              <span className="font-mono text-indigo-300">
                                {selectedLayer.fontSize}px
                              </span>
                            </div>
                            <input
                              type="range"
                              min="18"
                              max="220"
                              value={selectedLayer.fontSize}
                              onChange={(e) =>
                                updateSelectedLayer({ fontSize: Number(e.target.value) })
                              }
                              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                            />
                          </div>

                          {/* Cor do Texto */}
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">
                              Cor do Texto
                            </label>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <input
                                type="color"
                                value={selectedLayer.color}
                                onChange={(e) => updateSelectedLayer({ color: e.target.value })}
                                className="w-7 h-7 rounded-lg bg-transparent border-0 cursor-pointer shrink-0"
                              />
                              {TEXT_SWATCHES.map((hex) => (
                                <button
                                  key={hex}
                                  type="button"
                                  onClick={() => updateSelectedLayer({ color: hex })}
                                  style={{ backgroundColor: hex }}
                                  className={`w-6 h-6 rounded-full border-2 cursor-pointer transition hover:scale-110 ${
                                    selectedLayer.color.toLowerCase() === hex
                                      ? 'border-orange-400 ring-2 ring-orange-400/50'
                                      : 'border-slate-600'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>

                          {/* Estilo e Alinhamento */}
                          <div className="grid grid-cols-6 gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedLayer({
                                  fontWeight: selectedLayer.fontWeight === '900' ? '500' : '900',
                                })
                              }
                              className={`p-2 rounded-xl border flex items-center justify-center cursor-pointer transition ${
                                selectedLayer.fontWeight === '900'
                                  ? 'bg-indigo-600/30 border-indigo-500 text-indigo-300'
                                  : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                              }`}
                              title="Negrito Extra"
                            >
                              <Bold className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedLayer({
                                  fontStyle:
                                    selectedLayer.fontStyle === 'italic' ? 'normal' : 'italic',
                                })
                              }
                              className={`p-2 rounded-xl border flex items-center justify-center cursor-pointer transition ${
                                selectedLayer.fontStyle === 'italic'
                                  ? 'bg-indigo-600/30 border-indigo-500 text-indigo-300'
                                  : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                              }`}
                              title="Itálico"
                            >
                              <Italic className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedLayer({ uppercase: !selectedLayer.uppercase })
                              }
                              className={`p-2 rounded-xl border flex items-center justify-center text-[10px] font-black cursor-pointer transition ${
                                selectedLayer.uppercase
                                  ? 'bg-indigo-600/30 border-indigo-500 text-indigo-300'
                                  : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                              }`}
                              title="MAIÚSCULAS"
                            >
                              AA
                            </button>
                            <button
                              type="button"
                              onClick={() => updateSelectedLayer({ textAlign: 'left' })}
                              className={`p-2 rounded-xl border flex items-center justify-center cursor-pointer transition ${
                                selectedLayer.textAlign === 'left'
                                  ? 'bg-indigo-600/30 border-indigo-500 text-indigo-300'
                                  : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                              }`}
                              title="Alinhar à Esquerda"
                            >
                              <AlignLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => updateSelectedLayer({ textAlign: 'center' })}
                              className={`p-2 rounded-xl border flex items-center justify-center cursor-pointer transition ${
                                selectedLayer.textAlign === 'center'
                                  ? 'bg-indigo-600/30 border-indigo-500 text-indigo-300'
                                  : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                              }`}
                              title="Centralizar Texto"
                            >
                              <AlignCenter className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => updateSelectedLayer({ textAlign: 'right' })}
                              className={`p-2 rounded-xl border flex items-center justify-center cursor-pointer transition ${
                                selectedLayer.textAlign === 'right'
                                  ? 'bg-indigo-600/30 border-indigo-500 text-indigo-300'
                                  : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                              }`}
                              title="Alinhar à Direita"
                            >
                              <AlignRight className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Contorno / Borda e Sombra */}
                          <div className="p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl space-y-2">
                            <div className="flex items-center justify-between">
                              <label className="flex items-center gap-2 text-[11px] font-bold text-slate-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={selectedLayer.strokeEnabled}
                                  onChange={(e) =>
                                    updateSelectedLayer({ strokeEnabled: e.target.checked })
                                  }
                                  className="accent-orange-500 cursor-pointer"
                                />
                                Contorno / Borda
                              </label>
                              {selectedLayer.strokeEnabled && (
                                <input
                                  type="color"
                                  value={selectedLayer.strokeColor}
                                  onChange={(e) =>
                                    updateSelectedLayer({ strokeColor: e.target.value })
                                  }
                                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                                />
                              )}
                            </div>

                            {selectedLayer.strokeEnabled && (
                              <div>
                                <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                                  <span>Espessura da Borda</span>
                                  <span className="font-mono">{selectedLayer.strokeWidth}px</span>
                                </div>
                                <input
                                  type="range"
                                  min="1"
                                  max="14"
                                  value={selectedLayer.strokeWidth}
                                  onChange={(e) =>
                                    updateSelectedLayer({ strokeWidth: Number(e.target.value) })
                                  }
                                  className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                                />
                              </div>
                            )}

                            <label className="flex items-center gap-2 text-[11px] font-bold text-slate-200 cursor-pointer pt-1 border-t border-slate-800/80">
                              <input
                                type="checkbox"
                                checked={selectedLayer.shadowEnabled}
                                onChange={(e) =>
                                  updateSelectedLayer({ shadowEnabled: e.target.checked })
                                }
                                className="accent-orange-500 cursor-pointer"
                              />
                              Sombra Projetada
                            </label>
                          </div>

                          {/* Faixa / Fundo atrás do Texto */}
                          <div className="p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl space-y-2">
                            <div className="flex items-center justify-between">
                              <label className="flex items-center gap-2 text-[11px] font-bold text-slate-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={selectedLayer.bgEnabled}
                                  onChange={(e) =>
                                    updateSelectedLayer({ bgEnabled: e.target.checked })
                                  }
                                  className="accent-orange-500 cursor-pointer"
                                />
                                Fundo / Faixa no Texto
                              </label>
                              {selectedLayer.bgEnabled && (
                                <input
                                  type="color"
                                  value={selectedLayer.bgColor}
                                  onChange={(e) => updateSelectedLayer({ bgColor: e.target.value })}
                                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                                />
                              )}
                            </div>

                            {selectedLayer.bgEnabled && (
                              <div>
                                <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                                  <span>Arredondamento</span>
                                  <span className="font-mono">{selectedLayer.bgRadius}px</span>
                                </div>
                                <input
                                  type="range"
                                  min="0"
                                  max="60"
                                  value={selectedLayer.bgRadius}
                                  onChange={(e) =>
                                    updateSelectedLayer({ bgRadius: Number(e.target.value) })
                                  }
                                  className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* ORDEM DE CAMADAS */}
                      <div className="space-y-2 pt-3 border-t border-slate-800">
                        <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                          Ordem da Camada
                        </label>
                        <div className="grid grid-cols-4 gap-1.5">
                          <button
                            type="button"
                            onClick={() => bringToFront(selectedLayer.id)}
                            disabled={selectedLayerOrderIdx <= 0}
                            className="py-1.5 px-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-[10px] font-bold border border-slate-700 flex flex-col items-center gap-0.5 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                          >
                            <ArrowUpToLine className="w-3.5 h-3.5 text-orange-400" />
                            <span>Frente</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => moveLayerUp(selectedLayer.id)}
                            disabled={selectedLayerOrderIdx <= 0}
                            className="py-1.5 px-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-[10px] font-bold border border-slate-700 flex flex-col items-center gap-0.5 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                          >
                            <ArrowUp className="w-3.5 h-3.5 text-orange-400" />
                            <span>Subir</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => moveLayerDown(selectedLayer.id)}
                            disabled={
                              selectedLayerOrderIdx === -1 ||
                              selectedLayerOrderIdx >= sortedLayersTopDown.length - 1
                            }
                            className="py-1.5 px-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-[10px] font-bold border border-slate-700 flex flex-col items-center gap-0.5 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                          >
                            <ArrowDown className="w-3.5 h-3.5 text-orange-400" />
                            <span>Descer</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => sendToBack(selectedLayer.id)}
                            disabled={
                              selectedLayerOrderIdx === -1 ||
                              selectedLayerOrderIdx >= sortedLayersTopDown.length - 1
                            }
                            className="py-1.5 px-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-[10px] font-bold border border-slate-700 flex flex-col items-center gap-0.5 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                          >
                            <ArrowDownToLine className="w-3.5 h-3.5 text-orange-400" />
                            <span>Trás</span>
                          </button>
                        </div>
                      </div>

                      {/* POSIÇÃO, ALINHAMENTO, ESCALA, ROTAÇÃO & OPACIDADE */}
                      <div className="space-y-2.5 pt-3 border-t border-slate-800">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                            <Move className="w-3.5 h-3.5 text-orange-400" />
                            Posição & Ajustes
                          </label>
                          <button
                            type="button"
                            onClick={() => alignSelectedLayer('center')}
                            className="text-[10px] font-bold text-orange-400 hover:text-orange-300 cursor-pointer"
                          >
                            Centralizar
                          </button>
                        </div>

                        <div className="grid grid-cols-6 gap-1">
                          {(
                            [
                              { key: 'left', label: 'Esq' },
                              { key: 'centerX', label: 'C.H' },
                              { key: 'right', label: 'Dir' },
                              { key: 'top', label: 'Topo' },
                              { key: 'centerY', label: 'C.V' },
                              { key: 'bottom', label: 'Base' },
                            ] as const
                          ).map((btn) => (
                            <button
                              key={btn.key}
                              type="button"
                              onClick={() => alignSelectedLayer(btn.key)}
                              className="py-1 px-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-[10px] font-bold border border-slate-700/80 cursor-pointer transition"
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex items-center bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5">
                            <span className="text-[10px] font-black text-slate-500 mr-2">X</span>
                            <input
                              type="number"
                              value={selectedLayer.x}
                              onChange={(e) =>
                                updateSelectedLayer({ x: Number(e.target.value) || 0 })
                              }
                              className="w-full bg-transparent text-xs font-mono text-white focus:outline-none select-text"
                            />
                            <span className="text-[10px] text-slate-500">px</span>
                          </div>
                          <div className="flex items-center bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5">
                            <span className="text-[10px] font-black text-slate-500 mr-2">Y</span>
                            <input
                              type="number"
                              value={selectedLayer.y}
                              onChange={(e) =>
                                updateSelectedLayer({ y: Number(e.target.value) || 0 })
                              }
                              className="w-full bg-transparent text-xs font-mono text-white focus:outline-none select-text"
                            />
                            <span className="text-[10px] text-slate-500">px</span>
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 mb-1">
                            <span>
                              {selectedLayer.type === 'text' ? 'Largura da Caixa' : 'Largura'}
                            </span>
                            <span className="font-mono text-slate-400">
                              {selectedLayer.width}px
                            </span>
                          </div>
                          <input
                            type="range"
                            min="24"
                            max={Math.round(Math.max(canvasWidth, canvasHeight) * 1.4)}
                            value={Math.min(
                              Math.round(Math.max(canvasWidth, canvasHeight) * 1.4),
                              Math.max(24, selectedLayer.width)
                            )}
                            onChange={(e) => {
                              const w = Number(e.target.value)
                              if (selectedLayer.type === 'image') {
                                updateSelectedLayer({
                                  width: w,
                                  height: Math.round(w / selectedLayer.aspectRatio),
                                })
                              } else {
                                updateSelectedLayer({ width: w })
                              }
                            }}
                            className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                          />
                        </div>

                        {selectedLayer.type === 'shape' && (
                          <div>
                            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 mb-1">
                              <span>Altura</span>
                              <span className="font-mono text-slate-400">
                                {selectedLayer.height}px
                              </span>
                            </div>
                            <input
                              type="range"
                              min="8"
                              max={Math.round(Math.max(canvasWidth, canvasHeight) * 1.4)}
                              value={Math.min(
                                Math.round(Math.max(canvasWidth, canvasHeight) * 1.4),
                                Math.max(8, selectedLayer.height)
                              )}
                              onChange={(e) =>
                                updateSelectedLayer({ height: Number(e.target.value) })
                              }
                              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                            />
                          </div>
                        )}

                        <div>
                          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 mb-1">
                            <span>Rotação Livre</span>
                            <span className="font-mono text-slate-400">
                              {selectedLayer.rotation}°
                            </span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="360"
                            value={selectedLayer.rotation}
                            onChange={(e) =>
                              updateSelectedLayer({ rotation: Number(e.target.value) })
                            }
                            className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 mb-1">
                            <span>Opacidade</span>
                            <span className="font-mono text-slate-400">
                              {Math.round(selectedLayer.opacity * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min="10"
                            max="100"
                            value={Math.round(selectedLayer.opacity * 100)}
                            onChange={(e) =>
                              updateSelectedLayer({ opacity: Number(e.target.value) / 100 })
                            }
                            className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                          />
                        </div>

                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={() => deleteLayer(selectedLayer.id)}
                            className="w-full py-2 px-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>
                              Excluir{' '}
                              {selectedLayer.type === 'image'
                                ? 'Imagem'
                                : selectedLayer.type === 'shape'
                                ? 'Forma'
                                : 'Texto'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="p-4 bg-slate-800/40 border border-dashed border-slate-700/80 rounded-2xl text-center">
                        <p className="text-xs text-slate-400 leading-relaxed">
                          Clique em uma camada no canvas ou à esquerda para editar posição, remover fundo ou formatar texto.
                        </p>
                      </div>
                      <div className="grid grid-cols-1 gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-bold text-xs border border-slate-700 flex items-center justify-center gap-2 cursor-pointer transition"
                        >
                          <Upload className="w-4 h-4 text-orange-400" />
                          <span>Adicionar Imagem</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddTextLayer()}
                          className="w-full py-2.5 px-3 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/35 text-indigo-300 hover:text-white font-bold text-xs border border-indigo-500/40 flex items-center justify-center gap-2 cursor-pointer transition"
                        >
                          <Type className="w-4 h-4" />
                          <span>Adicionar Texto</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveLeftPanel('elementos')}
                          className="w-full py-2.5 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 hover:text-white font-bold text-xs border border-amber-500/40 flex items-center justify-center gap-2 cursor-pointer transition"
                        >
                          <Shapes className="w-4 h-4" />
                          <span>Adicionar Forma</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </aside>
            </div>

            <ImageCropModal
              isOpen={Boolean(croppingLayer)}
              imageSrc={croppingLayer?.src || ''}
              imageName={croppingLayer?.name}
              onClose={() => setCroppingLayerId(null)}
              onApply={handleApplyCrop}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
