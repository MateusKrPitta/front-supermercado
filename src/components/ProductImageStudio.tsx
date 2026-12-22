import { useState, useRef, useEffect } from 'react'
import type { FC, ChangeEvent } from 'react'
import {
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
  Tag,
  Move,
  GripVertical,
  Download,
  Plus,
  ArrowLeft,
  X,
  Maximize2,
  CheckSquare,
  Crop,
} from 'lucide-react'
import {
  removeBackgroundAI,
  removeSolidBackground,
  loadImage,
} from '../services/backgroundRemovalService'
import { ImageCropModal } from './ImageCropModal'
import type { CropResult } from './ImageCropModal'
import { productService, uploadService, resolveAssetUrl } from '../services/api'
import type { Product } from '../types'
import { useToast } from '../context/ToastContext'
import { useAuth } from '../context/AuthContext'
import { getPlanConfig } from '../constants/plans'

export interface ImageLayer {
  id: string
  name: string
  src: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  flipH: boolean
  flipV: boolean
  opacity: number
  zIndex: number
  aspectRatio: number
  visible?: boolean
}

export interface StudioProductDraft {
  id?: number
  name: string
  category: string
  unit: string
  imageUrl?: string
}

interface ProductImageStudioProps {
  initialDraft?: StudioProductDraft | null
  onBackToCatalog: () => void
  onProductSaved?: (saved: Product) => void
  onClearDraft?: () => void
  isModal?: boolean
}

const CANVAS_SIZE = 900

const PRODUCT_CATEGORIES = [
  'Mercearia',
  'Bebidas',
  'Carnes',
  'Hortifruti',
  'Laticínios',
  'Congelados',
  'Limpeza',
  'Higiene',
]

const normalizeZIndices = (list: ImageLayer[]): ImageLayer[] => {
  const sorted = [...list].sort((a, b) => a.zIndex - b.zIndex)
  const zMap = new Map<string, number>()
  sorted.forEach((item, index) => {
    zMap.set(item.id, index + 1)
  })
  return list.map((item) => ({ ...item, zIndex: zMap.get(item.id) ?? 1 }))
}

export const ProductImageStudio: FC<ProductImageStudioProps> = ({
  initialDraft,
  onBackToCatalog,
  onProductSaved,
  onClearDraft,
  isModal = false,
}) => {
  const { toast } = useToast()
  const { company, isAdmin } = useAuth()
  const plan = getPlanConfig(company?.planName)
  const canUseAiBg = isAdmin || plan.features.allowAiBgRemoval

  // Dados do produto
  const [editingProductId, setEditingProductId] = useState<number | null>(
    initialDraft?.id ?? null
  )
  const [productName, setProductName] = useState<string>(initialDraft?.name ?? '')
  const [productCategory, setProductCategory] = useState<string>(
    initialDraft?.category || 'Mercearia'
  )
  const [productUnit, setProductUnit] = useState<string>(initialDraft?.unit || 'un')

  // Estado do canvas e camadas
  const [layers, setLayers] = useState<ImageLayer[]>([])
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null)
  const [isAllSelected, setIsAllSelected] = useState(false)
  const [draggedLayerId, setDraggedLayerId] = useState<string | null>(null)
  const [dragOverLayerId, setDragOverLayerId] = useState<string | null>(null)
  const [isProcessingAI, setIsProcessingAI] = useState(false)
  const [aiStep, setAiStep] = useState<string>('')
  const [aiProgress, setAiProgress] = useState<number>(0)
  const [isProcessingFast, setIsProcessingFast] = useState(false)
  const [fastTolerance, setFastTolerance] = useState<number>(28)
  const [isSaving, setIsSaving] = useState(false)
  const [zoom, setZoom] = useState<number>(0.5)
  const [history, setHistory] = useState<ImageLayer[][]>([])
  const [isDraggingFileOver, setIsDraggingFileOver] = useState(false)
  const [croppingLayerId, setCroppingLayerId] = useState<string | null>(null)

  const canvasRef = useRef<HTMLDivElement>(null)
  const canvasAreaRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)

  const pushHistory = (newLayers: ImageLayer[]) => {
    setHistory((prev) => [...prev.slice(-19), layers])
    setLayers(normalizeZIndices(newLayers))
  }

  const undo = () => {
    if (history.length === 0) return
    const prev = history[history.length - 1]
    setHistory((h) => h.slice(0, -1))
    setLayers(prev)
  }

  // Inicializar quando receber um produto/rascunho do catálogo
  useEffect(() => {
    setEditingProductId(initialDraft?.id ?? null)
    setProductName(initialDraft?.name ?? '')
    setProductCategory(initialDraft?.category || 'Mercearia')
    setProductUnit(initialDraft?.unit || 'un')

    if (initialDraft?.imageUrl) {
      loadImage(initialDraft.imageUrl)
        .then((img) => {
          const aspect = img.naturalWidth / img.naturalHeight
          let w = Math.min(600, img.naturalWidth)
          let h = w / aspect
          if (h > 600) {
            h = 600
            w = h * aspect
          }

          const initialLayer: ImageLayer = {
            id: 'layer-' + Date.now(),
            name: initialDraft.name?.trim() || 'Foto Principal',
            src: initialDraft.imageUrl!,
            x: CANVAS_SIZE / 2,
            y: CANVAS_SIZE / 2,
            width: Math.round(w),
            height: Math.round(h),
            rotation: 0,
            flipH: false,
            flipV: false,
            opacity: 1,
            zIndex: 1,
            aspectRatio: aspect,
            visible: true,
          }
          setLayers([initialLayer])
          setSelectedLayerId(initialLayer.id)
          setHistory([])
        })
        .catch(() => {
          setLayers([])
          setSelectedLayerId(null)
          setHistory([])
        })
    } else {
      setLayers([])
      setSelectedLayerId(null)
      setHistory([])
    }
  }, [initialDraft])

  // Calcular zoom ideal de acordo com o espaço central disponível
  useEffect(() => {
    const updateZoom = () => {
      const container = canvasAreaRef.current
      if (container) {
        const availableHeight = container.clientHeight - 105
        const availableWidth = container.clientWidth - 48
        const minDim = Math.min(availableHeight, availableWidth)
        if (minDim > 180) {
          setZoom(Math.min(0.85, Math.max(0.32, Number((minDim / CANVAS_SIZE).toFixed(2)))))
          return
        }
      }
      const fallbackHeight = window.innerHeight - 250
      const fallbackWidth = window.innerWidth - 650
      const minDim = Math.min(fallbackHeight, fallbackWidth)
      setZoom(Math.min(0.75, Math.max(0.35, Number((minDim / CANVAS_SIZE).toFixed(2)))))
    }

    updateZoom()
    const raf = requestAnimationFrame(updateZoom)
    const observer =
      typeof ResizeObserver !== 'undefined' && canvasAreaRef.current
        ? new ResizeObserver(updateZoom)
        : null
    if (observer && canvasAreaRef.current) {
      observer.observe(canvasAreaRef.current)
    }
    window.addEventListener('resize', updateZoom)
    return () => {
      cancelAnimationFrame(raf)
      observer?.disconnect()
      window.removeEventListener('resize', updateZoom)
    }
  }, [])

  const selectedLayer = layers.find((l) => l.id === selectedLayerId) || null
  const croppingLayer = layers.find((l) => l.id === croppingLayerId) || null

  const handleApplyCrop = (result: CropResult) => {
    if (!croppingLayer) return
    const newAspect = result.width / result.height
    const widthRatio = result.width / Math.max(1, result.originalWidth)
    const newWidth = Math.max(40, Math.round(croppingLayer.width * widthRatio))
    const newHeight = Math.max(40, Math.round(newWidth / newAspect))

    pushHistory(
      layers.map((l) =>
        l.id === croppingLayer.id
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

  const updateLayerById = (id: string, updates: Partial<ImageLayer>) => {
    setLayers((prev) =>
      prev.map((layer) => (layer.id === id ? { ...layer, ...updates } : layer))
    )
  }

  const updateSelectedLayer = (updates: Partial<ImageLayer>) => {
    if (!selectedLayerId) return
    updateLayerById(selectedLayerId, updates)
  }

  // Reiniciar para criar um novo produto limpo
  const handleStartNewProduct = () => {
    setEditingProductId(null)
    setProductName('')
    setProductCategory('Mercearia')
    setProductUnit('un')
    setLayers([])
    setSelectedLayerId(null)
    setHistory([])
    onClearDraft?.()
    nameInputRef.current?.focus()
    toast.info('Estúdio limpo! Pronto para montar um novo produto.')
  }

  // Adicionar uma nova imagem como camada
  const addImageToCanvas = async (src: string, name?: string) => {
    try {
      const img = await loadImage(src)
      const aspect = img.naturalWidth / img.naturalHeight

      let w = 480
      let h = w / aspect
      if (h > 520) {
        h = 520
        w = h * aspect
      }

      const offset = (layers.length % 5) * 20
      const maxZ = Math.max(...layers.map((l) => l.zIndex), 0)

      const newLayer: ImageLayer = {
        id: 'layer-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        name: name || `Foto ${layers.length + 1}`,
        src,
        x: CANVAS_SIZE / 2 + offset,
        y: CANVAS_SIZE / 2 + offset,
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
      toast.success(`Foto "${newLayer.name}" adicionada ao estúdio!`)
    } catch (err) {
      console.error(err)
      toast.error('Erro ao carregar a imagem.')
    }
  }

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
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

  // Suporte a Paste (Ctrl+V) direto na tela do estúdio
  useEffect(() => {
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
  }, [layers])

  // Atalhos de teclado: Delete, Ctrl+Z, Ctrl+D (Duplicar), Setas (Posição), [ / ] (Camadas)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
        if (e.key === 'Escape') {
          ;(e.target as HTMLElement).blur()
        }
        return
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedLayerId && !isAllSelected) {
          e.preventDefault()
          deleteLayer(selectedLayerId)
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        if (layers.length >= 2) {
          e.preventDefault()
          setIsAllSelected((prev) => !prev)
        }
      } else if (e.key === 'Escape') {
        if (isAllSelected) {
          e.preventDefault()
          setIsAllSelected(false)
        } else if (isModal) {
          e.preventDefault()
          onBackToCatalog()
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        undo()
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        const targetId = selectedLayerId || [...layers].sort((a, b) => b.zIndex - a.zIndex)[0]?.id
        if (targetId) duplicateLayer(targetId)
      } else if (
        (isAllSelected || selectedLayerId) &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      ) {
        e.preventDefault()
        const step = e.shiftKey ? 15 : 2
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
        if (isAllSelected) {
          setLayers((prev) =>
            prev.map((l) =>
              l.visible !== false
                ? { ...l, x: Math.round(l.x + dx), y: Math.round(l.y + dy) }
                : l
            )
          )
        } else if (selectedLayerId) {
          const current = layers.find((l) => l.id === selectedLayerId)
          if (!current) return
          updateLayerById(selectedLayerId, {
            x: Math.round(current.x + dx),
            y: Math.round(current.y + dy),
          })
        }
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
  }, [selectedLayerId, isAllSelected, layers, history, isModal, onBackToCatalog])

  // Desativa seleção em grupo se restar menos de 2 camadas visíveis
  useEffect(() => {
    const visibleCount = layers.filter((l) => l.visible !== false).length
    if (isAllSelected && visibleCount < 2) {
      setIsAllSelected(false)
    }
  }, [layers, isAllSelected])

  // Ações nas camadas
  const deleteLayer = (id: string) => {
    const remaining = layers.filter((l) => l.id !== id)
    pushHistory(remaining)
    if (selectedLayerId === id) {
      const nextTop = [...remaining].sort((a, b) => b.zIndex - a.zIndex)[0]
      setSelectedLayerId(nextTop ? nextTop.id : null)
    }
  }

  const duplicateLayer = (id: string) => {
    const layer = layers.find((l) => l.id === id)
    if (!layer) return

    const baseName = layer.name.replace(/\s*\(Cópia(?:\s+\d+)?\)$/i, '')
    const copyCount =
      layers.filter(
        (l) => l.name === baseName || l.name.startsWith(`${baseName} (Cópia`)
      ).length + 1

    const maxZ = Math.max(...layers.map((l) => l.zIndex), 0)
    const nextX = layer.x + 35 > CANVAS_SIZE - 80 ? Math.max(80, layer.x - 35) : layer.x + 35
    const nextY = layer.y + 25 > CANVAS_SIZE - 80 ? Math.max(80, layer.y - 25) : layer.y + 25

    const newLayer: ImageLayer = {
      ...layer,
      id: 'layer-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      name: `${baseName} (Cópia ${copyCount})`,
      x: Math.round(nextX),
      y: Math.round(nextY),
      zIndex: maxZ + 1,
      visible: true,
    }

    pushHistory([...layers, newLayer])
    setIsAllSelected(false)
    setSelectedLayerId(newLayer.id)
    toast.success(`Foto duplicada como "${newLayer.name}"! Arraste para posicionar.`)
  }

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

  const moveLayerUp = (id?: string) => {
    const targetId = id || selectedLayerId
    if (!targetId) return
    const sorted = [...layers].sort((a, b) => a.zIndex - b.zIndex)
    const idx = sorted.findIndex((l) => l.id === targetId)
    if (idx === -1 || idx >= sorted.length - 1) return
    ;[sorted[idx], sorted[idx + 1]] = [sorted[idx + 1], sorted[idx]]
    pushHistory(sorted.map((l, i) => ({ ...l, zIndex: i + 1 })))
  }

  const moveLayerDown = (id?: string) => {
    const targetId = id || selectedLayerId
    if (!targetId) return
    const sorted = [...layers].sort((a, b) => a.zIndex - b.zIndex)
    const idx = sorted.findIndex((l) => l.id === targetId)
    if (idx <= 0) return
    ;[sorted[idx], sorted[idx - 1]] = [sorted[idx - 1], sorted[idx]]
    pushHistory(sorted.map((l, i) => ({ ...l, zIndex: i + 1 })))
  }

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

  const alignSelectedLayer = (
    alignment: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom' | 'center'
  ) => {
    if (!selectedLayer) return
    const margin = 20
    const halfW = selectedLayer.width / 2
    const halfH = selectedLayer.height / 2
    let updates: Partial<ImageLayer> = {}

    if (alignment === 'left') updates = { x: Math.round(halfW + margin) }
    else if (alignment === 'centerX') updates = { x: CANVAS_SIZE / 2 }
    else if (alignment === 'right') updates = { x: Math.round(CANVAS_SIZE - halfW - margin) }
    else if (alignment === 'top') updates = { y: Math.round(halfH + margin) }
    else if (alignment === 'centerY') updates = { y: CANVAS_SIZE / 2 }
    else if (alignment === 'bottom') updates = { y: Math.round(CANVAS_SIZE - halfH - margin) }
    else if (alignment === 'center') updates = { x: CANVAS_SIZE / 2, y: CANVAS_SIZE / 2 }

    pushHistory(
      layers.map((l) => (l.id === selectedLayer.id ? { ...l, ...updates } : l))
    )
  }

  // Remoção de fundo com IA
  const handleRemoveBackgroundAI = async () => {
    if (!canUseAiBg) {
      toast.warning(
        `A Remoção de Fundo com IA está disponível a partir do plano Profissional. No plano ${plan.name}, use o Recorte ou Fundo Claro Instantâneo.`
      )
      return
    }
    if (!selectedLayer) {
      toast.warning('Selecione uma imagem para remover o fundo.')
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
          l.id === selectedLayer.id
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

  // Remoção instantânea de fundo claro
  const handleRemoveFastBackground = async () => {
    if (!selectedLayer) {
      toast.warning('Selecione uma imagem para remover o fundo.')
      return
    }

    try {
      setIsProcessingFast(true)
      const transparentDataUrl = await removeSolidBackground(selectedLayer.src, {
        tolerance: fastTolerance,
      })

      pushHistory(
        layers.map((l) =>
          l.id === selectedLayer.id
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

  // Interação no canvas (Drag, Resize, Rotate)
  const dragInteraction = useRef<{
    type: 'move' | 'resize' | 'rotate'
    layerId: string
    handle?: 'nw' | 'ne' | 'sw' | 'se'
    startX: number
    startY: number
    layerStartX: number
    layerStartY: number
    layerStartWidth: number
    layerStartHeight: number
    layerStartRotation: number
    aspectRatio: number
  } | null>(null)

  const handlePointerDown = (
    e: React.PointerEvent,
    action: 'move' | 'resize' | 'rotate',
    handle?: 'nw' | 'ne' | 'sw' | 'se',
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
      handle,
      startX: e.clientX,
      startY: e.clientY,
      layerStartX: layer.x,
      layerStartY: layer.y,
      layerStartWidth: layer.width,
      layerStartHeight: layer.height,
      layerStartRotation: layer.rotation,
      aspectRatio: layer.aspectRatio,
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

  // Caixa delimitadora do grupo quando "Selecionar Todos" está ativo
  const visibleLayersList = layers.filter((l) => l.visible !== false)
  const groupBounds =
    visibleLayersList.length > 0
      ? (() => {
          const minX = Math.min(...visibleLayersList.map((l) => l.x - l.width / 2))
          const maxX = Math.max(...visibleLayersList.map((l) => l.x + l.width / 2))
          const minY = Math.min(...visibleLayersList.map((l) => l.y - l.height / 2))
          const maxY = Math.max(...visibleLayersList.map((l) => l.y + l.height / 2))
          return {
            minX,
            minY,
            maxX,
            maxY,
            width: Math.max(20, maxX - minX),
            height: Math.max(20, maxY - minY),
            cx: (minX + maxX) / 2,
            cy: (minY + maxY) / 2,
          }
        })()
      : null

  // Mover ou redimensionar TODAS as camadas visíveis juntas no canvas
  const handleGroupPointerDown = (
    e: React.PointerEvent,
    action: 'move' | 'resize',
    handle?: 'nw' | 'ne' | 'sw' | 'se'
  ) => {
    e.stopPropagation()
    e.preventDefault()
    if (!groupBounds || visibleLayersList.length === 0) return

    const startClientX = e.clientX
    const startClientY = e.clientY
    const snapshotBeforeDrag = layers
    const startBounds = { ...groupBounds }
    let didChange = false

    const onPointerMove = (moveEvent: PointerEvent) => {
      const dx = (moveEvent.clientX - startClientX) / zoom
      const dy = (moveEvent.clientY - startClientY) / zoom
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        didChange = true
      }

      if (action === 'move') {
        setLayers(
          snapshotBeforeDrag.map((l) =>
            l.visible !== false
              ? { ...l, x: Math.round(l.x + dx), y: Math.round(l.y + dy) }
              : l
          )
        )
      } else if (action === 'resize' && handle) {
        let anchorX = startBounds.minX
        let anchorY = startBounds.minY
        let targetWidth = startBounds.width

        if (handle === 'se') {
          anchorX = startBounds.minX
          anchorY = startBounds.minY
          targetWidth = Math.max(60, startBounds.width + dx)
        } else if (handle === 'sw') {
          anchorX = startBounds.maxX
          anchorY = startBounds.minY
          targetWidth = Math.max(60, startBounds.width - dx)
        } else if (handle === 'ne') {
          anchorX = startBounds.minX
          anchorY = startBounds.maxY
          targetWidth = Math.max(60, startBounds.width + dx)
        } else if (handle === 'nw') {
          anchorX = startBounds.maxX
          anchorY = startBounds.maxY
          targetWidth = Math.max(60, startBounds.width - dx)
        }

        const factor = Math.max(0.15, Math.min(4, targetWidth / startBounds.width))

        setLayers(
          snapshotBeforeDrag.map((l) => {
            if (l.visible === false) return l
            return {
              ...l,
              x: Math.round(anchorX + (l.x - anchorX) * factor),
              y: Math.round(anchorY + (l.y - anchorY) * factor),
              width: Math.max(24, Math.round(l.width * factor)),
              height: Math.max(24, Math.round(l.height * factor)),
            }
          })
        )
      }
    }

    const onPointerUp = () => {
      if (didChange) {
        setHistory((prev) => [...prev.slice(-19), snapshotBeforeDrag])
      }
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
  }

  // Escala proporcional de todas as camadas em torno do centro do grupo
  const scaleAllLayers = (factor: number) => {
    if (!groupBounds || visibleLayersList.length === 0) return
    const { cx, cy } = groupBounds
    pushHistory(
      layers.map((l) => {
        if (l.visible === false) return l
        return {
          ...l,
          x: Math.round(cx + (l.x - cx) * factor),
          y: Math.round(cy + (l.y - cy) * factor),
          width: Math.max(24, Math.round(l.width * factor)),
          height: Math.max(24, Math.round(l.height * factor)),
        }
      })
    )
  }

  // Centraliza o conjunto completo no quadro 900×900
  const centerAllLayers = () => {
    if (!groupBounds || visibleLayersList.length === 0) return
    const dx = CANVAS_SIZE / 2 - groupBounds.cx
    const dy = CANVAS_SIZE / 2 - groupBounds.cy
    pushHistory(
      layers.map((l) =>
        l.visible !== false
          ? { ...l, x: Math.round(l.x + dx), y: Math.round(l.y + dy) }
          : l
      )
    )
  }

  // Ajusta e centraliza todas as camadas para preencher ~84% do quadro
  const fitAllLayersToCanvas = () => {
    if (!groupBounds || visibleLayersList.length === 0) return
    const targetSpan = CANVAS_SIZE * 0.84
    const factor = Math.min(targetSpan / groupBounds.width, targetSpan / groupBounds.height)
    const { cx, cy } = groupBounds
    pushHistory(
      layers.map((l) => {
        if (l.visible === false) return l
        return {
          ...l,
          x: Math.round(CANVAS_SIZE / 2 + (l.x - cx) * factor),
          y: Math.round(CANVAS_SIZE / 2 + (l.y - cy) * factor),
          width: Math.max(24, Math.round(l.width * factor)),
          height: Math.max(24, Math.round(l.height * factor)),
        }
      })
    )
  }

  // Renderizar canvas para DataURL PNG transparente
  const renderComposedDataUrl = async (): Promise<string> => {
    const visibleLayers = layers.filter((l) => l.visible !== false)
    const exportCanvas = document.createElement('canvas')
    exportCanvas.width = CANVAS_SIZE
    exportCanvas.height = CANVAS_SIZE
    const ctx = exportCanvas.getContext('2d')
    if (!ctx) throw new Error('Não foi possível obter contexto 2D')

    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE)

    const sortedLayers = [...visibleLayers].sort((a, b) => a.zIndex - b.zIndex)
    for (const layer of sortedLayers) {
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
      .slice(0, 40) || 'produto'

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

  // Baixar PNG localmente
  const handleDownloadPng = async () => {
    const visibleLayers = layers.filter((l) => l.visible !== false)
    if (visibleLayers.length === 0) {
      toast.warning('Adicione ao menos uma foto visível antes de baixar.')
      return
    }
    try {
      const dataUrl = await renderComposedDataUrl()
      const link = document.createElement('a')
      link.href = dataUrl
      link.download = `${getSlug(productName.trim() || 'produto')}.png`
      link.click()
      toast.success('PNG transparente baixado!')
    } catch (err) {
      console.error(err)
      toast.error('Erro ao gerar o PNG para download.')
    }
  }

  // Salvar produto diretamente no Catálogo (cria ou atualiza na API)
  const handleSaveProductToCatalog = async () => {
    const visibleLayers = layers.filter((l) => l.visible !== false)
    if (visibleLayers.length === 0) {
      toast.warning('Adicione ou deixe visível ao menos uma foto antes de salvar!')
      return
    }

    const cleanedName = productName.trim()
    if (!cleanedName) {
      toast.warning('Informe o Nome do Produto no painel esquerdo antes de salvar!')
      nameInputRef.current?.focus()
      return
    }

    try {
      setIsSaving(true)
      const base64Data = await renderComposedDataUrl()

      let finalImageUrl = base64Data
      try {
        const res = await uploadService.uploadFile(
          dataURLtoFile(base64Data, `${getSlug(cleanedName)}-${Date.now()}.png`)
        )
        finalImageUrl = resolveAssetUrl(res.url)
      } catch (uploadErr) {
        console.warn('Upload falhou, usando base64 direto:', uploadErr)
      }

      const payload = {
        name: cleanedName,
        category: productCategory || 'Mercearia',
        unit: productUnit.trim() || 'un',
        imageUrl: finalImageUrl,
      }

      let savedProduct: Product
      if (editingProductId) {
        savedProduct = await productService.update(editingProductId, payload)
        toast.success(`Produto "${cleanedName}" atualizado no catálogo!`)
      } else {
        savedProduct = await productService.create(payload)
        setEditingProductId(savedProduct.id)
        toast.success(`Produto "${cleanedName}" cadastrado no catálogo com sucesso!`)
      }

      onProductSaved?.(savedProduct)
    } catch (err) {
      console.error('Erro ao salvar produto pelo estúdio:', err)
      toast.error('Erro ao salvar o produto na API. Verifique se o backend está online.')
    } finally {
      setIsSaving(false)
    }
  }

  // Handlers de drag & drop de arquivos no canvas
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
  const visibleLayersCount = layers.filter((l) => l.visible !== false).length
  const selectedLayerOrderIdx = selectedLayer
    ? sortedLayersTopDown.findIndex((l) => l.id === selectedLayer.id)
    : -1

  return (
    <div
      className={`${
        isModal
          ? 'h-full w-full rounded-3xl border border-slate-700/80'
          : 'h-[calc(100vh-118px)] min-h-[600px] rounded-3xl border border-slate-800'
      } bg-slate-900 flex flex-col overflow-hidden text-white shadow-2xl select-none`}
    >
      {/* ========================================================
          BARRA SUPERIOR DO ESTÚDIO
          ======================================================== */}
      <header className="h-16 border-b border-slate-800 bg-slate-900/95 px-4 lg:px-5 flex items-center justify-between gap-3 shrink-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          {!isModal && (
            <button
              type="button"
              onClick={onBackToCatalog}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition cursor-pointer shrink-0"
              title="Voltar para o Catálogo de Produtos"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}

          <div className="w-9 h-9 rounded-xl bg-orange-600 flex items-center justify-center shadow-lg shadow-orange-600/30 shrink-0">
            <Sparkles className="w-4 h-4 text-white" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm lg:text-base font-black text-white truncate">
                Estúdio de Fotos de Produto
              </h2>
              {editingProductId ? (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold border border-amber-500/30 shrink-0">
                  Editando #{editingProductId}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-500/30 shrink-0">
                  Novo Produto
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 truncate max-w-md">
              {productName.trim()
                ? `${productName.trim()} • ${productCategory} (${productUnit || 'un'})`
                : 'Monte a foto em camadas, remova o fundo e cadastre direto no catálogo'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Novo / Limpar */}
          <button
            type="button"
            onClick={handleStartNewProduct}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-bold border border-slate-700 transition flex items-center gap-1.5 cursor-pointer"
            title="Limpar estúdio e começar um novo produto"
          >
            <Plus className="w-3.5 h-3.5 text-orange-400" />
            <span className="hidden xl:inline">Novo</span>
          </button>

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

          {/* Duplicar Foto */}
          <button
            type="button"
            onClick={() => {
              const targetId = selectedLayerId || sortedLayersTopDown[0]?.id
              if (targetId) duplicateLayer(targetId)
            }}
            disabled={layers.length === 0}
            className="px-3 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 hover:text-emerald-200 rounded-xl text-xs font-bold border border-emerald-500/40 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="Duplicar foto selecionada em nova camada (Ctrl+D)"
          >
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Duplicar</span>
          </button>

          {/* Adicionar Fotos */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-bold border border-slate-700 transition flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-orange-400" />
            <span className="hidden md:inline">Adicionar Fotos</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleFileUpload}
            className="hidden"
          />

          {/* Zoom */}
          <div className="flex items-center gap-1 bg-slate-800/80 border border-slate-700/80 rounded-xl px-1.5 py-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.3, Number((z - 0.1).toFixed(1))))}
              className="p-1 hover:text-orange-400 rounded transition cursor-pointer text-slate-400"
              title="Diminuir Zoom"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-bold text-slate-300 w-9 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(1))))}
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
            disabled={visibleLayersCount === 0}
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl border border-slate-700 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="Baixar imagem PNG sem fundo"
          >
            <Download className="w-4 h-4" />
          </button>

          <div className="h-6 w-px bg-slate-800" />

          {/* Salvar / Cadastrar Produto direto no Catálogo */}
          <button
            type="button"
            onClick={handleSaveProductToCatalog}
            disabled={isSaving || visibleLayersCount === 0}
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
                <span>{editingProductId ? 'Salvar Produto' : 'Cadastrar Produto'}</span>
              </>
            )}
          </button>

          {isModal && (
            <button
              type="button"
              onClick={onBackToCatalog}
              className="p-2 rounded-xl bg-slate-800 hover:bg-red-600/90 text-slate-300 hover:text-white border border-slate-700 hover:border-red-500 transition cursor-pointer shrink-0"
              title="Fechar Estúdio de Fotos (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* ========================================================
          CORPO PRINCIPAL: ESQUERDA (DADOS + CAMADAS) | CENTRO (CANVAS) | DIREITA (EDIÇÃO)
          ======================================================== */}
      <div className="flex-1 flex overflow-hidden">
        {/* PAINEL ESQUERDO: DADOS DO PRODUTO + CAMADAS */}
        <aside className="w-72 border-r border-slate-800 bg-slate-900/95 flex flex-col shrink-0 overflow-hidden">
          {/* DADOS DO PRODUTO */}
          <div className="p-4 border-b border-slate-800 bg-slate-900/80 space-y-2.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="studio-product-name"
                className="text-[11px] font-black uppercase tracking-wider text-orange-400 flex items-center gap-1.5"
              >
                <Tag className="w-3.5 h-3.5" />
                Dados do Produto
              </label>
              {editingProductId && (
                <span className="text-[10px] font-mono text-slate-500">ID #{editingProductId}</span>
              )}
            </div>

            <div>
              <input
                ref={nameInputRef}
                id="studio-product-name"
                type="text"
                placeholder="Nome + gramatura (Ex: Costela Suína 1kg)"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 focus:border-orange-500 rounded-xl text-xs font-semibold text-white placeholder-slate-500 focus:outline-none transition select-text"
              />
            </div>

            <div className="grid grid-cols-5 gap-2">
              <div className="col-span-3">
                <select
                  value={productCategory}
                  onChange={(e) => setProductCategory(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 focus:border-orange-500 rounded-xl text-[11px] font-semibold text-slate-200 focus:outline-none cursor-pointer"
                  title="Categoria do produto"
                >
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <input
                  type="text"
                  placeholder="un / kg"
                  value={productUnit}
                  onChange={(e) => setProductUnit(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 focus:border-orange-500 rounded-xl text-[11px] font-semibold text-white placeholder-slate-500 focus:outline-none select-text"
                  title="Unidade ou peso (Ex: un, kg, 500g, 2L)"
                />
              </div>
            </div>
          </div>

          {/* CABEÇALHO DE CAMADAS */}
          <div className="p-3.5 pb-2.5 border-b border-slate-800/80">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-orange-500" />
                Camadas ({layers.length})
              </h3>
              <span className="text-[10px] text-slate-500 font-semibold">Topo = Frente</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="py-1.5 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <Upload className="w-3.5 h-3.5 text-orange-400" />
                <span>+ Foto</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = selectedLayerId || sortedLayersTopDown[0]?.id
                  if (targetId) duplicateLayer(targetId)
                }}
                disabled={layers.length === 0}
                className="py-1.5 px-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 hover:text-emerald-200 border border-emerald-500/40 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-40 disabled:cursor-not-allowed"
                title="Duplicar foto selecionada (Ctrl+D)"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplicar</span>
              </button>
            </div>

            {visibleLayersList.length >= 2 && (
              <button
                type="button"
                onClick={() => setIsAllSelected((prev) => !prev)}
                className={`mt-2 w-full py-1.5 px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition border ${
                  isAllSelected
                    ? 'bg-orange-600 text-white border-orange-500 shadow shadow-orange-600/25'
                    : 'bg-slate-800/80 hover:bg-slate-700 text-orange-300 border-orange-500/35'
                }`}
                title="Selecionar todas as camadas para redimensionar ou mover juntas (Ctrl+A)"
              >
                <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isAllSelected
                    ? `Todas Selecionadas (${visibleLayersList.length})`
                    : `Selecionar Todas (${visibleLayersList.length})`}
                </span>
              </button>
            )}
          </div>

          {/* LISTA DE CAMADAS */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {sortedLayersTopDown.length === 0 ? (
              <div className="p-4 rounded-2xl border border-dashed border-slate-800 text-center text-[11px] text-slate-500">
                Adicione ou cole (Ctrl+V) uma foto para começar a montar suas camadas.
              </div>
            ) : (
              sortedLayersTopDown.map((layer, index) => {
                const isSelected = layer.id === selectedLayerId
                const isHidden = layer.visible === false
                const isTop = index === 0
                const isBottom = index === sortedLayersTopDown.length - 1
                const isDragTarget = dragOverLayerId === layer.id && draggedLayerId !== layer.id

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
                      setIsAllSelected(false)
                      setSelectedLayerId(layer.id)
                    }}
                    className={`p-2 rounded-xl border transition cursor-pointer ${
                      isDragTarget
                        ? 'border-orange-400 bg-orange-500/20 ring-2 ring-orange-400/50'
                        : isSelected || (isAllSelected && !isHidden)
                        ? 'bg-orange-600/20 border-orange-500/80 shadow'
                        : 'bg-slate-800/60 border-slate-800 hover:bg-slate-800'
                    } ${isHidden ? 'opacity-50' : ''}`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        title="Arraste para mudar a ordem da camada"
                        className="shrink-0 cursor-grab text-slate-600 hover:text-slate-400"
                      >
                        <GripVertical className="w-3.5 h-3.5" />
                      </span>
                      <div className="relative shrink-0">
                        <img
                          src={layer.src}
                          alt={layer.name}
                          className="w-9 h-9 rounded-lg bg-slate-950 object-contain p-0.5 border border-slate-700"
                        />
                        <span className="absolute -top-1.5 -left-1.5 w-4 h-4 rounded-full bg-slate-900 border border-slate-600 text-[9px] font-black text-slate-300 flex items-center justify-center">
                          {sortedLayersTopDown.length - index}
                        </span>
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-bold text-slate-100 truncate">
                          {layer.name}
                        </p>
                        <p className="text-[10px] text-slate-500 font-mono">
                          X:{layer.x} Y:{layer.y}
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
                          title="Subir 1 camada (mais à frente)"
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
                          title="Descer 1 camada (mais atrás)"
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
                          title="Duplicar esta foto em uma nova camada"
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

          {/* ATALHOS */}
          <div className="p-3 bg-slate-950/60 border-t border-slate-800 text-[10px] text-slate-400 space-y-1">
            <p className="font-bold text-slate-300 flex items-center gap-1 text-[11px]">
              <HelpCircle className="w-3.5 h-3.5 text-orange-400" /> Atalhos rápidos:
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
                <kbd className="px-1 bg-slate-800 rounded text-slate-300 font-mono">Ctrl+V</kbd> Colar foto
              </span>
            </div>
          </div>
        </aside>

        {/* ÁREA CENTRAL DO CANVAS */}
        <div
          ref={canvasAreaRef}
          className="flex-1 overflow-auto bg-slate-950 p-5 flex flex-col items-center justify-center relative cursor-default"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsAllSelected(false)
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
              <p className="text-xl font-black text-white">Solte suas fotos para adicionar ao estúdio!</p>
            </div>
          )}

          {layers.length === 0 && (
            <div className="text-center p-8 max-w-md bg-slate-900/90 border border-slate-800 rounded-3xl shadow-2xl">
              <div className="w-16 h-16 rounded-2xl bg-orange-600/20 text-orange-500 flex items-center justify-center mx-auto mb-4 border border-orange-500/30">
                <ImageIcon className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-black text-white mb-2">
                Comece montando a foto do produto
              </h3>
              <p className="text-xs text-slate-400 mb-5 leading-relaxed">
                Envie uma ou várias fotos, remova o fundo com IA, duplique para montar kits/camadas e salve direto no Catálogo de Produtos!
              </p>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs shadow-lg shadow-orange-600/30 flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <Upload className="w-4 h-4" />
                  <span>Selecionar Fotos do Computador</span>
                </button>
                <p className="text-[11px] text-slate-500">
                  Dica: Você também pode arrastar fotos aqui ou pressionar{' '}
                  <kbd className="px-1.5 py-0.5 bg-slate-800 rounded text-slate-300 font-mono">Ctrl+V</kbd>
                </p>
              </div>
            </div>
          )}

          {layers.length > 0 && (
            <>
              <div
                style={{
                  width: CANVAS_SIZE * zoom,
                  height: CANVAS_SIZE * zoom,
                }}
                className="relative transition-all duration-75 shadow-2xl rounded-2xl overflow-hidden shrink-0 border border-slate-700/80"
              >
                {/* Checkerboard de transparência */}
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
                    width: CANVAS_SIZE,
                    height: CANVAS_SIZE,
                    transform: `scale(${zoom})`,
                    transformOrigin: 'top left',
                  }}
                  className="absolute inset-0 select-none"
                  onClick={(e) => {
                    if (e.target === e.currentTarget) {
                      setIsAllSelected(false)
                      setSelectedLayerId(null)
                    }
                  }}
                >
                  {layers
                    .filter((l) => l.visible !== false)
                    .map((layer) => {
                      const isSelected = !isAllSelected && layer.id === selectedLayerId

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
                            cursor: isAllSelected ? 'move' : isSelected ? 'move' : 'pointer',
                          }}
                          onPointerDown={(e) => {
                            if (isAllSelected) {
                              handleGroupPointerDown(e, 'move')
                            } else {
                              handlePointerDown(e, 'move', undefined, layer.id)
                            }
                          }}
                          onClick={(e) => {
                            e.stopPropagation()
                            if (!isAllSelected) {
                              setSelectedLayerId(layer.id)
                            }
                          }}
                          className={`group relative ${
                            isSelected ? 'ring-2 ring-orange-500 shadow-2xl shadow-orange-500/20' : ''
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
                              <div
                                style={{
                                  transform: `translate(-50%, -100%) scaleX(${
                                    layer.flipH ? -1 : 1
                                  }) scaleY(${layer.flipV ? -1 : 1})`,
                                }}
                                className="absolute -top-6 left-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing z-30"
                                onPointerDown={(e) => handlePointerDown(e, 'rotate')}
                                onClick={(e) => e.stopPropagation()}
                                title="Arraste para rotacionar"
                              >
                                <div className="w-5 h-5 rounded-full bg-orange-500 text-white flex items-center justify-center shadow-lg border-2 border-white hover:scale-125 transition-transform">
                                  <RotateCw className="w-2.5 h-2.5" />
                                </div>
                                <div className="w-0.5 h-4 bg-orange-500" />
                              </div>

                              <div
                                className="absolute -top-2 -left-2 w-4 h-4 rounded-full bg-white border-2 border-orange-500 shadow cursor-nwse-resize hover:scale-125 transition-transform z-30"
                                onPointerDown={(e) => handlePointerDown(e, 'resize', 'nw')}
                                onClick={(e) => e.stopPropagation()}
                              />
                              <div
                                className="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-white border-2 border-orange-500 shadow cursor-nesw-resize hover:scale-125 transition-transform z-30"
                                onPointerDown={(e) => handlePointerDown(e, 'resize', 'ne')}
                                onClick={(e) => e.stopPropagation()}
                              />
                              <div
                                className="absolute -bottom-2 -left-2 w-4 h-4 rounded-full bg-white border-2 border-orange-500 shadow cursor-nesw-resize hover:scale-125 transition-transform z-30"
                                onPointerDown={(e) => handlePointerDown(e, 'resize', 'sw')}
                                onClick={(e) => e.stopPropagation()}
                              />
                              <div
                                className="absolute -bottom-2 -right-2 w-4 h-4 rounded-full bg-white border-2 border-orange-500 shadow cursor-nwse-resize hover:scale-125 transition-transform z-30"
                                onPointerDown={(e) => handlePointerDown(e, 'resize', 'se')}
                                onClick={(e) => e.stopPropagation()}
                              />
                            </>
                          )}
                        </div>
                      )
                    })}

                  {/* Caixa de Seleção em Grupo (Todas as Camadas) */}
                  {isAllSelected && groupBounds && (
                    <div
                      style={{
                        position: 'absolute',
                        left: groupBounds.minX,
                        top: groupBounds.minY,
                        width: groupBounds.width,
                        height: groupBounds.height,
                        zIndex: 999,
                      }}
                      onPointerDown={(e) => handleGroupPointerDown(e, 'move')}
                      onClick={(e) => e.stopPropagation()}
                      className="border-2 border-dashed border-orange-400 bg-orange-500/5 cursor-move"
                    >
                      <div className="absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-orange-600 text-white text-[11px] font-black whitespace-nowrap shadow pointer-events-none">
                        Grupo ({visibleLayersList.length}) • {Math.round(groupBounds.width)}×{Math.round(groupBounds.height)}
                      </div>
                      <div
                        className="absolute -top-2.5 -left-2.5 w-5 h-5 rounded-full bg-white border-2 border-orange-500 shadow cursor-nwse-resize hover:scale-125 transition-transform"
                        onPointerDown={(e) => handleGroupPointerDown(e, 'resize', 'nw')}
                        onClick={(e) => e.stopPropagation()}
                        title="Arraste para redimensionar todas as camadas juntas"
                      />
                      <div
                        className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-white border-2 border-orange-500 shadow cursor-nesw-resize hover:scale-125 transition-transform"
                        onPointerDown={(e) => handleGroupPointerDown(e, 'resize', 'ne')}
                        onClick={(e) => e.stopPropagation()}
                        title="Arraste para redimensionar todas as camadas juntas"
                      />
                      <div
                        className="absolute -bottom-2.5 -left-2.5 w-5 h-5 rounded-full bg-white border-2 border-orange-500 shadow cursor-nesw-resize hover:scale-125 transition-transform"
                        onPointerDown={(e) => handleGroupPointerDown(e, 'resize', 'sw')}
                        onClick={(e) => e.stopPropagation()}
                        title="Arraste para redimensionar todas as camadas juntas"
                      />
                      <div
                        className="absolute -bottom-2.5 -right-2.5 w-5 h-5 rounded-full bg-white border-2 border-orange-500 shadow cursor-nwse-resize hover:scale-125 transition-transform"
                        onPointerDown={(e) => handleGroupPointerDown(e, 'resize', 'se')}
                        onClick={(e) => e.stopPropagation()}
                        title="Arraste para redimensionar todas as camadas juntas"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Barra rápida abaixo do canvas */}
              {isAllSelected && groupBounds ? (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 bg-slate-900/95 border border-orange-500/40 rounded-2xl px-3 py-1.5 shadow-xl">
                  <button
                    type="button"
                    onClick={() => scaleAllLayers(0.9)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                    title="Reduzir todas em 10%"
                  >
                    <ZoomOut className="w-3.5 h-3.5 text-orange-400" />
                    <span>-10%</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => scaleAllLayers(1.1)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                    title="Aumentar todas em 10%"
                  >
                    <ZoomIn className="w-3.5 h-3.5 text-orange-400" />
                    <span>+10%</span>
                  </button>
                  <div className="h-5 w-px bg-slate-800 mx-0.5" />
                  <button
                    type="button"
                    onClick={fitAllLayersToCanvas}
                    className="px-2.5 py-1.5 rounded-xl bg-orange-600/20 hover:bg-orange-600/30 text-orange-300 border border-orange-500/35 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                    title="Ajustar todas as camadas para preencher o quadro"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Ajustar ao Quadro</span>
                  </button>
                  <button
                    type="button"
                    onClick={centerAllLayers}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                    title="Centralizar o conjunto completo no quadro"
                  >
                    <Crosshair className="w-3.5 h-3.5 text-orange-400" />
                    <span>Centralizar</span>
                  </button>
                  <div className="h-5 w-px bg-slate-800 mx-0.5" />
                  <button
                    type="button"
                    onClick={() => setIsAllSelected(false)}
                    className="px-2 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-[11px] font-bold cursor-pointer transition"
                  >
                    Sair
                  </button>
                </div>
              ) : selectedLayer ? (
                <div className="mt-3 flex items-center gap-1.5 bg-slate-900/95 border border-slate-700/80 rounded-2xl px-3 py-1.5 shadow-xl">
                  <button
                    type="button"
                    onClick={() => setCroppingLayerId(selectedLayer.id)}
                    className="px-2.5 py-1.5 rounded-xl bg-orange-600/20 hover:bg-orange-600/35 text-orange-300 border border-orange-500/40 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
                    title="Recortar área desta foto"
                  >
                    <Crop className="w-3.5 h-3.5" />
                    <span>Recortar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateLayer(selectedLayer.id)}
                    className="px-2.5 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
                    title="Duplicar foto selecionada (Ctrl+D)"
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
                    title="Trazer 1 camada para frente (])"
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
                    title="Enviar 1 camada para trás ([)"
                  >
                    <ArrowDown className="w-3.5 h-3.5 text-orange-400" />
                    <span>Descer</span>
                  </button>
                  <div className="h-5 w-px bg-slate-800 mx-0.5" />
                  <button
                    type="button"
                    onClick={() => alignSelectedLayer('center')}
                    className="px-2 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                    title="Centralizar foto no quadro"
                  >
                    <Crosshair className="w-3.5 h-3.5 text-orange-400" />
                    <span>Centralizar</span>
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>

        {/* PAINEL DIREITO: PROPRIEDADES DA CAMADA SELECIONADA */}
        <aside className="w-80 border-l border-slate-800 bg-slate-900 flex flex-col shrink-0 overflow-y-auto">
          <div className="p-4">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-orange-500" />
              {isAllSelected
                ? `Todas as Camadas (${visibleLayersList.length})`
                : selectedLayer
                ? 'Editar Camada Selecionada'
                : 'Nenhuma Foto Selecionada'}
            </h3>

            {isAllSelected && groupBounds ? (
              <div className="space-y-4">
                <div className="p-3 rounded-xl bg-orange-500/10 border border-orange-500/35 space-y-1">
                  <div className="text-xs font-black text-orange-300 flex items-center gap-1.5">
                    <CheckSquare className="w-4 h-4" />
                    Modo Grupo Ativo ({visibleLayersList.length} camadas)
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug">
                    Arraste os cantos da caixa laranja no canvas ou use os botões abaixo para redimensionar e mover todas juntas mantendo o alinhamento.
                  </p>
                  <p className="text-[10.5px] font-mono text-amber-300 pt-1">
                    Conjunto: {Math.round(groupBounds.width)} × {Math.round(groupBounds.height)} px
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="block text-[11px] font-bold text-orange-400 uppercase tracking-wider">
                    Ajustar Tamanho de Todas
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { label: '-15%', factor: 0.85 },
                      { label: '-5%', factor: 0.95 },
                      { label: '+5%', factor: 1.05 },
                      { label: '+15%', factor: 1.15 },
                    ].map((btn) => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={() => scaleAllLayers(btn.factor)}
                        className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-black text-white transition cursor-pointer"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Enquadramento Rápido
                  </label>
                  <button
                    type="button"
                    onClick={fitAllLayersToCanvas}
                    className="w-full py-2.5 px-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer shadow"
                  >
                    <Maximize2 className="w-4 h-4" />
                    Ajustar Conjunto ao Quadro (84%)
                  </button>
                  <button
                    type="button"
                    onClick={centerAllLayers}
                    className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Crosshair className="w-3.5 h-3.5 text-orange-400" />
                    Centralizar Conjunto no Quadro
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsAllSelected(false)}
                  className="w-full py-2 px-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white text-xs font-bold transition cursor-pointer"
                >
                  Voltar para edição individual
                </button>
              </div>
            ) : selectedLayer ? (
              <div className="space-y-4">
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
                      title="Clique para renomear esta camada"
                    />
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {selectedLayer.width} × {selectedLayer.height} px • Camada{' '}
                      {sortedLayersTopDown.length - selectedLayerOrderIdx}/{sortedLayersTopDown.length}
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
                    <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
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
                      title="Remove fundo branco ou uniforme instantaneamente"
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

                {/* TRANSFORMAR & CAMADA */}
                <div className="space-y-2.5 pt-3 border-t border-slate-800">
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Transformar & Camada
                  </label>

                  <button
                    type="button"
                    onClick={() => setCroppingLayerId(selectedLayer.id)}
                    className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-orange-600/20 text-slate-100 hover:text-orange-200 border border-slate-700 hover:border-orange-500/50 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                    title="Recortar bordas ou enquadrar apenas uma parte desta foto"
                  >
                    <Crop className="w-4 h-4 text-orange-400" />
                    <span>Recortar Imagem</span>
                  </button>

                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedLayer({ rotation: (selectedLayer.rotation + 90) % 360 })
                      }
                      className="p-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-slate-300 hover:text-white flex flex-col items-center gap-1 text-[10px] font-bold border border-slate-700/80 cursor-pointer"
                      title="Girar 90 graus"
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
                      title="Espelhar Horizontalmente"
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
                      title="Espelhar Verticalmente"
                    >
                      <FlipVertical className="w-4 h-4" />
                      <span>Inverter V</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => duplicateLayer(selectedLayer.id)}
                      className="p-2 bg-emerald-600/15 hover:bg-emerald-600/25 rounded-xl text-emerald-300 hover:text-emerald-200 flex flex-col items-center gap-1 text-[10px] font-bold border border-emerald-500/40 cursor-pointer"
                      title="Duplicar esta foto em uma nova camada (Ctrl+D)"
                    >
                      <Copy className="w-4 h-4 text-emerald-400" />
                      <span>Duplicar</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => bringToFront(selectedLayer.id)}
                      disabled={selectedLayerOrderIdx <= 0}
                      className="py-1.5 px-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-[10px] font-bold border border-slate-700 flex flex-col items-center gap-0.5 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      title="Trazer para frente de todas"
                    >
                      <ArrowUpToLine className="w-3.5 h-3.5 text-orange-400" />
                      <span>Frente</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => moveLayerUp(selectedLayer.id)}
                      disabled={selectedLayerOrderIdx <= 0}
                      className="py-1.5 px-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-[10px] font-bold border border-slate-700 flex flex-col items-center gap-0.5 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      title="Subir 1 camada"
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
                      title="Descer 1 camada"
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
                      title="Enviar para trás de todas"
                    >
                      <ArrowDownToLine className="w-3.5 h-3.5 text-orange-400" />
                      <span>Trás</span>
                    </button>
                  </div>
                </div>

                {/* POSIÇÃO, ALINHAMENTO E ESCALA */}
                <div className="space-y-2.5 pt-3 border-t border-slate-800">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Move className="w-3.5 h-3.5 text-orange-400" />
                      Posição & Escala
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
                    {[
                      { key: 'left', label: 'Esq' },
                      { key: 'centerX', label: 'C.H' },
                      { key: 'right', label: 'Dir' },
                      { key: 'top', label: 'Topo' },
                      { key: 'centerY', label: 'C.V' },
                      { key: 'bottom', label: 'Base' },
                    ].map((btn) => (
                      <button
                        key={btn.key}
                        type="button"
                        onClick={() =>
                          alignSelectedLayer(
                            btn.key as
                              | 'left'
                              | 'centerX'
                              | 'right'
                              | 'top'
                              | 'centerY'
                              | 'bottom'
                          )
                        }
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

                  <div className="pt-1">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 mb-1">
                      <span>Largura</span>
                      <span className="font-mono text-slate-400">{selectedLayer.width}px</span>
                    </div>
                    <input
                      type="range"
                      min="60"
                      max="880"
                      value={Math.min(880, Math.max(60, selectedLayer.width))}
                      onChange={(e) => {
                        const w = Number(e.target.value)
                        updateSelectedLayer({
                          width: w,
                          height: Math.round(w / selectedLayer.aspectRatio),
                        })
                      }}
                      className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 mb-1">
                      <span>Rotação Livre</span>
                      <span className="font-mono text-slate-400">{selectedLayer.rotation}°</span>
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
                      <span>Excluir Foto Selecionada</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-slate-800/40 border border-dashed border-slate-700/80 rounded-2xl text-center">
                <p className="text-xs text-slate-400">
                  Clique em uma imagem no painel central ou na lista de camadas à esquerda para editar posição, tamanho ou remover o fundo.
                </p>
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
    </div>
  )
}
