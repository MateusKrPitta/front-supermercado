import { useState, useRef, useEffect } from 'react'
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
  Crop,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { removeBackgroundAI, removeSolidBackground, loadImage } from '../services/backgroundRemovalService'
import { ImageCropModal } from './ImageCropModal'
import type { CropResult } from './ImageCropModal'
import { uploadService, resolveAssetUrl } from '../services/api'
import { useToast } from '../context/ToastContext'
import { useAuth } from '../context/AuthContext'
import { getPlanConfig } from '../constants/plans'

export interface ImageLayer {
  id: string
  name: string
  src: string
  x: number // centro da imagem no canvas 900x900
  y: number
  width: number
  height: number
  rotation: number // graus
  flipH: boolean
  flipV: boolean
  opacity: number
  zIndex: number
  aspectRatio: number
  visible?: boolean
}

interface ProductImageStudioModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (finalImageUrl: string, updatedProductName?: string) => void
  initialImage?: string
  productName?: string
}

const CANVAS_SIZE = 900 // Resolução quadrada de alta qualidade (900x900px)

// Garante que os zIndex sejam sempre sequenciais (1..N) sem colisões
const normalizeZIndices = (list: ImageLayer[]): ImageLayer[] => {
  const sorted = [...list].sort((a, b) => a.zIndex - b.zIndex)
  const zMap = new Map<string, number>()
  sorted.forEach((item, index) => {
    zMap.set(item.id, index + 1)
  })
  return list.map((item) => ({ ...item, zIndex: zMap.get(item.id) ?? 1 }))
}

export const ProductImageStudioModal: FC<ProductImageStudioModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialImage,
  productName,
}) => {
  const { toast } = useToast()
  const { company, isAdmin } = useAuth()
  const plan = getPlanConfig(company?.planName)
  const canUseAiBg = isAdmin || plan.features.allowAiBgRemoval

  const [layers, setLayers] = useState<ImageLayer[]>([])
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null)
  const [editableProductName, setEditableProductName] = useState<string>(productName || '')
  const [draggedLayerId, setDraggedLayerId] = useState<string | null>(null)
  const [dragOverLayerId, setDragOverLayerId] = useState<string | null>(null)
  const [isProcessingAI, setIsProcessingAI] = useState(false)
  const [aiStep, setAiStep] = useState<string>('')
  const [aiProgress, setAiProgress] = useState<number>(0)
  const [isProcessingFast, setIsProcessingFast] = useState(false)
  const [fastTolerance, setFastTolerance] = useState<number>(28)
  const [isSaving, setIsSaving] = useState(false)
  const [zoom, setZoom] = useState<number>(1)
  const [croppingLayerId, setCroppingLayerId] = useState<string | null>(null)

  const canvasRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Histórico simples para Desfazer
  const [history, setHistory] = useState<ImageLayer[][]>([])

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

  // Inicializar com imagem inicial e nome do produto se fornecidos
  useEffect(() => {
    if (isOpen) {
      setEditableProductName(productName || '')

      if (initialImage) {
        // Carregar dimensões reais da imagem inicial
        loadImage(initialImage)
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
              name: productName?.trim() || 'Foto Principal',
              src: initialImage,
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
          })
      } else {
        setLayers([])
        setSelectedLayerId(null)
        setHistory([])
      }
    }
  }, [isOpen, initialImage, productName])

  // Ajustar zoom inicial baseado no tamanho da janela (considerando barras laterais esquerda e direita)
  useEffect(() => {
    if (isOpen) {
      const handleResize = () => {
        const availableHeight = window.innerHeight - 190
        const sidebarsWidth = window.innerWidth >= 1024 ? 610 : 340
        const availableWidth = window.innerWidth - sidebarsWidth
        const minDim = Math.min(availableHeight, availableWidth)
        if (minDim < CANVAS_SIZE) {
          setZoom(Math.max(0.35, Number((minDim / CANVAS_SIZE).toFixed(2))))
        } else {
          setZoom(0.7) // Bom tamanho padrão para visualização
        }
      }
      handleResize()
      window.addEventListener('resize', handleResize)
      return () => window.removeEventListener('resize', handleResize)
    }
  }, [isOpen])

  // Camada selecionada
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

  // Atualizar camada selecionada ou por ID
  const updateLayerById = (id: string, updates: Partial<ImageLayer>) => {
    setLayers((prev) =>
      prev.map((layer) => (layer.id === id ? { ...layer, ...updates } : layer))
    )
  }

  const updateSelectedLayer = (updates: Partial<ImageLayer>) => {
    if (!selectedLayerId) return
    updateLayerById(selectedLayerId, updates)
  }

  // Adicionar uma nova imagem como camada
  const addImageToCanvas = async (src: string, name?: string) => {
    try {
      const img = await loadImage(src)
      const aspect = img.naturalWidth / img.naturalHeight

      // Ajustar tamanho inicial para caber confortavelmente no canvas
      let w = 450
      let h = w / aspect
      if (h > 500) {
        h = 500
        w = h * aspect
      }

      // Pequeno offset aleatório para não cobrir perfeitamente se adicionar várias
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

  // Upload de arquivos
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

  // Suporte a Paste (Ctrl+V) no modal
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
  }, [isOpen, layers])

  // Atalhos de teclado: Delete, Ctrl+Z, Ctrl+D (Duplicar), Setas (Posição), [ / ] (Camadas)
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignorar se estiver digitando em input, textarea ou select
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
        const step = e.shiftKey ? 15 : 2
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
  }, [isOpen, selectedLayerId, layers, history])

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

  // Reordenar camada por Drag & Drop na lista de camadas (lista é exibida do topo para o fundo)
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

  // Alinhamento rápido da camada selecionada no quadro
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

  // ========================================================
  // REMOÇÃO DE FUNDO COM IA
  // ========================================================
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

      // Atualiza a camada com a nova imagem sem fundo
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

  // ========================================================
  // REMOÇÃO INSTANTÂNEA DE FUNDO CLARO/SÓLIDO
  // ========================================================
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

  // ========================================================
  // INTERAÇÃO NO CANVAS ESTILO CANVA (Drag, Resize, Rotate)
  // ========================================================
  const dragInteraction = useRef<{
    type: 'move' | 'resize' | 'rotate'
    layerId: string
    handle?: 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e'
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
    handle?: 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e',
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

        // Cantos mantém aspect ratio por padrão
        const isCorner = ['nw', 'ne', 'sw', 'se'].includes(inter.handle)

        if (inter.handle === 'se') {
          newWidth = Math.max(40, inter.layerStartWidth + dx)
          newHeight = isCorner ? newWidth / inter.aspectRatio : Math.max(40, inter.layerStartHeight + dy)
          newX = inter.layerStartX + (newWidth - inter.layerStartWidth) / 2
          newY = inter.layerStartY + (newHeight - inter.layerStartHeight) / 2
        } else if (inter.handle === 'sw') {
          newWidth = Math.max(40, inter.layerStartWidth - dx)
          newHeight = isCorner ? newWidth / inter.aspectRatio : Math.max(40, inter.layerStartHeight + dy)
          newX = inter.layerStartX - (newWidth - inter.layerStartWidth) / 2
          newY = inter.layerStartY + (newHeight - inter.layerStartHeight) / 2
        } else if (inter.handle === 'ne') {
          newWidth = Math.max(40, inter.layerStartWidth + dx)
          newHeight = isCorner ? newWidth / inter.aspectRatio : Math.max(40, inter.layerStartHeight - dy)
          newX = inter.layerStartX + (newWidth - inter.layerStartWidth) / 2
          newY = inter.layerStartY - (newHeight - inter.layerStartHeight) / 2
        } else if (inter.handle === 'nw') {
          newWidth = Math.max(40, inter.layerStartWidth - dx)
          newHeight = isCorner ? newWidth / inter.aspectRatio : Math.max(40, inter.layerStartHeight - dy)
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
        // Calcular ângulo relativo ao centro do canvas da camada
        const rect = canvasRef.current.getBoundingClientRect()
        const layerScreenX = rect.left + inter.layerStartX * zoom
        const layerScreenY = rect.top + inter.layerStartY * zoom

        const rad = Math.atan2(moveEvent.clientY - layerScreenY, moveEvent.clientX - layerScreenX)
        let deg = Math.round((rad * 180) / Math.PI) + 90
        if (deg < 0) deg += 360
        if (deg >= 360) deg -= 360

        // Snap a cada 45 graus se segurar Shift ou próximo de 0/90/180/270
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

  // ========================================================
  // RENDERIZAÇÃO FINAL E EXPORTAÇÃO
  // ========================================================
  const handleExportAndSave = async () => {
    const visibleLayers = layers.filter((l) => l.visible !== false)
    if (visibleLayers.length === 0) {
      toast.warning('Adicione ou deixe visível ao menos uma foto antes de salvar!')
      return
    }

    try {
      setIsSaving(true)

      // Criar canvas em alta resolução
      const exportCanvas = document.createElement('canvas')
      exportCanvas.width = CANVAS_SIZE
      exportCanvas.height = CANVAS_SIZE
      const ctx = exportCanvas.getContext('2d')

      if (!ctx) throw new Error('Não foi possível obter contexto 2D')

      // Fundo totalmente transparente (ideal para produtos)
      ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE)

      // Ordenar camadas visíveis por zIndex crescente
      const sortedLayers = [...visibleLayers].sort((a, b) => a.zIndex - b.zIndex)

      for (const layer of sortedLayers) {
        const img = await loadImage(layer.src)

        ctx.save()
        // Translação para o centro da imagem
        ctx.translate(layer.x, layer.y)

        // Rotação
        if (layer.rotation) {
          ctx.rotate((layer.rotation * Math.PI) / 180)
        }

        // Flips
        ctx.scale(layer.flipH ? -1 : 1, layer.flipV ? -1 : 1)

        // Opacidade
        ctx.globalAlpha = layer.opacity

        // Desenhar a imagem centralizada no seu ponto (x, y)
        ctx.drawImage(
          img,
          -layer.width / 2,
          -layer.height / 2,
          layer.width,
          layer.height
        )

        ctx.restore()
      }

      // Exportar como PNG com transparência
      const base64Data = exportCanvas.toDataURL('image/png')
      const cleanedName = editableProductName.trim()
      const fileSlug = cleanedName
        ? cleanedName
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '')
            .slice(0, 40)
        : 'produto'

      // Fazer upload para o backend
      try {
        // Envia base64 para a API do backend
        const res = await uploadService.uploadFile(
          dataURLtoFile(base64Data, `${fileSlug || 'produto'}-${Date.now()}.png`)
        )
        const fullUrl = resolveAssetUrl(res.url)

        onSave(fullUrl, cleanedName || undefined)
        toast.success('Imagem do produto gerada e salva com sucesso!')
        onClose()
      } catch (uploadErr) {
        console.warn('Fallback para base64 direto:', uploadErr)
        // Se a API de upload falhar, salva o próprio dataURL
        onSave(base64Data, cleanedName || undefined)
        toast.success('Foto composta com sucesso!')
        onClose()
      }
    } catch (err) {
      console.error(err)
      toast.error('Erro ao gerar a imagem final.')
    } finally {
      setIsSaving(false)
    }
  }

  // Utilitário para converter DataURL para File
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

  // Handlers para drag & drop de arquivos direto sobre o canvas
  const [isDraggingFileOver, setIsDraggingFileOver] = useState(false)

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

  if (!isOpen) return null

  const sortedLayersTopDown = [...layers].sort((a, b) => b.zIndex - a.zIndex)
  const visibleLayersCount = layers.filter((l) => l.visible !== false).length
  const selectedLayerOrderIdx = selectedLayer
    ? sortedLayersTopDown.findIndex((l) => l.id === selectedLayer.id)
    : -1

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex flex-col overflow-hidden text-white select-none"
      >
        {/* ========================================================
            BARRA DE TÍTULO SUPERIOR
            ======================================================== */}
        <header className="h-16 border-b border-slate-800 bg-slate-900/90 px-4 lg:px-6 flex items-center justify-between gap-3 shrink-0 shadow-lg z-20">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-orange-600 flex items-center justify-center shadow-lg shadow-orange-600/30 shrink-0">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm lg:text-base font-black text-white truncate">
                  Estúdio de Criação de Imagem do Produto
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-400 text-[10px] font-bold border border-orange-500/30 shrink-0">
                  Estilo Canva
                </span>
              </div>
              <p className="text-xs text-slate-400 truncate max-w-md">
                {editableProductName.trim()
                  ? `Produto: ${editableProductName.trim()}`
                  : 'Combine várias fotos, duplique em camadas, remova o fundo e ajuste posições'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Botão Desfazer */}
            <button
              type="button"
              onClick={undo}
              disabled={history.length === 0}
              className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl border border-slate-700 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              title="Desfazer (Ctrl+Z)"
            >
              <Undo2 className="w-4 h-4" />
            </button>

            {/* Botão de Duplicar Foto Selecionada */}
            <button
              type="button"
              onClick={() => {
                const targetId = selectedLayerId || sortedLayersTopDown[0]?.id
                if (targetId) duplicateLayer(targetId)
              }}
              disabled={layers.length === 0}
              className="px-3 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 hover:text-emerald-200 rounded-xl text-xs font-bold border border-emerald-500/40 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title="Duplicar a foto selecionada para posicionar em camadas (Ctrl+D)"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Duplicar Foto</span>
            </button>

            {/* Botão de Adicionar Mais Imagens */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-bold border border-slate-700 transition flex items-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-orange-400" />
              <span>Adicionar Fotos</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleFileUpload}
              className="hidden"
            />

            {/* Zoom do Canvas */}
            <div className="flex items-center gap-1 bg-slate-800/80 border border-slate-700/80 rounded-xl px-2 py-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.3, Number((z - 0.1).toFixed(1))))}
                className="p-1 hover:text-orange-400 rounded transition cursor-pointer text-slate-400"
                title="Diminuir Zoom"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-bold text-slate-300 w-10 text-center">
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

            <div className="h-6 w-px bg-slate-800" />

            {/* Cancelar */}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 text-xs font-bold text-slate-400 hover:text-white transition cursor-pointer"
            >
              Cancelar
            </button>

            {/* Salvar e Usar Foto */}
            <button
              type="button"
              onClick={handleExportAndSave}
              disabled={isSaving || visibleLayersCount === 0}
              className="px-4 lg:px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black text-xs shadow-lg shadow-orange-600/30 flex items-center gap-2 cursor-pointer transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Gerando PNG...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Salvar e Usar Foto</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* ========================================================
            CORPO PRINCIPAL (Esquerda: Nome & Camadas | Centro: Canvas | Direita: Propriedades)
            ======================================================== */}
        <div className="flex-1 flex overflow-hidden">
          {/* ========================================================
              PAINEL LATERAL ESQUERDO - NOME DO PRODUTO E CAMADAS
              ======================================================== */}
          <aside className="w-64 lg:w-72 border-r border-slate-800 bg-slate-900/95 flex flex-col shrink-0 overflow-hidden">
            {/* NOME DO PRODUTO */}
            <div className="p-4 border-b border-slate-800 bg-slate-900/80">
              <label
                htmlFor="studio-product-name"
                className="text-[11px] font-black uppercase tracking-wider text-orange-400 mb-2 flex items-center gap-1.5"
              >
                <Tag className="w-3.5 h-3.5" />
                Nome do Produto
              </label>
              <input
                id="studio-product-name"
                type="text"
                placeholder="Ex: Costela Suína 1kg"
                value={editableProductName}
                onChange={(e) => setEditableProductName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 focus:border-orange-500 rounded-xl text-xs font-semibold text-white placeholder-slate-500 focus:outline-none transition select-text"
              />
              <p className="text-[10px] text-slate-500 mt-1.5 leading-snug">
                Já preenche o nome no cadastro do produto ao salvar.
              </p>
            </div>

            {/* CABEÇALHO DE CAMADAS + AÇÕES RÁPIDAS */}
            <div className="p-4 pb-2.5 border-b border-slate-800/80">
              <div className="flex items-center justify-between mb-2.5">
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
                  className="py-2 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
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
                  className="py-2 px-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 hover:text-emerald-200 border border-emerald-500/40 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Duplicar a mesma foto para criar outra camada (Ctrl+D)"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Duplicar</span>
                </button>
              </div>
            </div>

            {/* LISTA DE CAMADAS COM REORDENAÇÃO E DUPLICAÇÃO */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {sortedLayersTopDown.length === 0 ? (
                <div className="p-4 rounded-2xl border border-dashed border-slate-800 text-center text-[11px] text-slate-500">
                  Adicione uma foto para começar a montar suas camadas.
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

                      {/* Ações diretas da camada */}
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

            {/* DICAS RÁPIDAS NO RODAPÉ ESQUERDO */}
            <div className="p-3 bg-slate-950/60 border-t border-slate-800 text-[10px] text-slate-400 space-y-1">
              <p className="font-bold text-slate-300 flex items-center gap-1 text-[11px]">
                <HelpCircle className="w-3.5 h-3.5 text-orange-400" /> Atalhos rápidos:
              </p>
              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-slate-400">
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
                  <kbd className="px-1 bg-slate-800 rounded text-slate-300 font-mono">Del</kbd> Excluir
                </span>
              </div>
            </div>
          </aside>

          {/* ÁREA CENTRAL DO CANVAS */}
          <div
            className="flex-1 overflow-auto bg-slate-950 p-6 flex flex-col items-center justify-center relative cursor-default"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setSelectedLayerId(null)
              }
            }}
            onDragOver={handleCanvasDragOver}
            onDragLeave={handleCanvasDragLeave}
            onDrop={handleCanvasDrop}
          >
            {/* Overlay de Drag and Drop de arquivos */}
            {isDraggingFileOver && (
              <div className="absolute inset-0 z-40 bg-orange-600/20 border-4 border-dashed border-orange-500 flex flex-col items-center justify-center backdrop-blur-xs pointer-events-none">
                <Upload className="w-16 h-16 text-orange-400 animate-bounce mb-3" />
                <p className="text-xl font-black text-white">Solte suas fotos para adicionar ao estúdio!</p>
              </div>
            )}

            {/* Mensagem vazia se não houver camadas */}
            {layers.length === 0 && (
              <div className="text-center p-8 max-w-md bg-slate-900/90 border border-slate-800 rounded-3xl shadow-2xl">
                <div className="w-16 h-16 rounded-2xl bg-orange-600/20 text-orange-500 flex items-center justify-center mx-auto mb-4 border border-orange-500/30">
                  <ImageIcon className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-black text-white mb-2">Nenhuma foto no estúdio</h3>
                <p className="text-xs text-slate-400 mb-5 leading-relaxed">
                  Adicione uma ou várias fotos do produto para recortar o fundo, duplicar em camadas e montar a composição ideal!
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
                    Dica: Você também pode arrastar fotos direto aqui ou dar{' '}
                    <kbd className="px-1.5 py-0.5 bg-slate-800 rounded text-slate-300 font-mono">Ctrl+V</kbd>!
                  </p>
                </div>
              </div>
            )}

            {/* O CANVAS QUADRADO (900x900px) */}
            {layers.length > 0 && (
              <>
                <div
                  style={{
                    width: CANVAS_SIZE * zoom,
                    height: CANVAS_SIZE * zoom,
                  }}
                  className="relative transition-all duration-75 shadow-2xl rounded-2xl overflow-hidden shrink-0 border border-slate-700/80"
                >
                  {/* Padrão Xadrez (Checkerboard) de Fundo Transparente */}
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

                  {/* Container de Elementos escalado */}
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
                        setSelectedLayerId(null)
                      }
                    }}
                  >
                    {/* CAMADAS RENDERIZADAS */}
                    {layers
                      .filter((l) => l.visible !== false)
                      .map((layer) => {
                        const isSelected = layer.id === selectedLayerId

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
                              isSelected ? 'ring-2 ring-orange-500 shadow-2xl shadow-orange-500/20' : ''
                            }`}
                          >
                            {/* A Imagem em si */}
                            <img
                              src={layer.src}
                              alt={layer.name}
                              draggable={false}
                              className="w-full h-full object-contain pointer-events-none"
                            />

                            {/* ========================================================
                                CONTROLES ESTILO CANVA (Handles de Redimensionar e Rotacionar)
                                ======================================================== */}
                            {isSelected && (
                              <>
                                {/* Handle de ROTAÇÃO no Topo */}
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

                                {/* Alça Canto Superior Esquerdo (NW) */}
                                <div
                                  className="absolute -top-2 -left-2 w-4 h-4 rounded-full bg-white border-2 border-orange-500 shadow cursor-nwse-resize hover:scale-125 transition-transform z-30"
                                  onPointerDown={(e) => handlePointerDown(e, 'resize', 'nw')}
                                  onClick={(e) => e.stopPropagation()}
                                />

                                {/* Alça Canto Superior Direito (NE) */}
                                <div
                                  className="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-white border-2 border-orange-500 shadow cursor-nesw-resize hover:scale-125 transition-transform z-30"
                                  onPointerDown={(e) => handlePointerDown(e, 'resize', 'ne')}
                                  onClick={(e) => e.stopPropagation()}
                                />

                                {/* Alça Canto Inferior Esquerdo (SW) */}
                                <div
                                  className="absolute -bottom-2 -left-2 w-4 h-4 rounded-full bg-white border-2 border-orange-500 shadow cursor-nesw-resize hover:scale-125 transition-transform z-30"
                                  onPointerDown={(e) => handlePointerDown(e, 'resize', 'sw')}
                                  onClick={(e) => e.stopPropagation()}
                                />

                                {/* Alça Canto Inferior Direito (SE) */}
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
                  </div>
                </div>

                {/* BARRA FLUTUANTE RÁPIDA ABAIXO DO CANVAS */}
                {selectedLayer && (
                  <div className="mt-4 flex items-center gap-1.5 bg-slate-900/95 border border-slate-700/80 rounded-2xl px-3 py-1.5 shadow-xl">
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
                )}
              </>
            )}
          </div>

          {/* ========================================================
              PAINEL LATERAL DIREITO - EDITAR CAMADA SELECIONADA
              ======================================================== */}
          <aside className="w-80 border-l border-slate-800 bg-slate-900 flex flex-col shrink-0 overflow-y-auto">
            <div className="p-4">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-orange-500" />
                {selectedLayer ? 'Editar Camada Selecionada' : 'Nenhuma Foto Selecionada'}
              </h3>

              {selectedLayer ? (
                <div className="space-y-4">
                  {/* Identificação e nome editável da camada */}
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

                  {/* ========================================================
                      SUPER DESTAQUE: REMOÇÃO DE FUNDO
                      ======================================================== */}
                  <div className="space-y-2 pt-1">
                    <label className="block text-[11px] font-bold text-orange-400 uppercase tracking-wider">
                      Removedor de Fundo
                    </label>

                    {/* Botão de Remover com IA */}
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

                    {/* Progresso da IA se estiver ativo */}
                    {isProcessingAI && aiProgress > 0 && (
                      <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="bg-orange-500 h-full transition-all duration-300"
                          style={{ width: `${aiProgress}%` }}
                        />
                      </div>
                    )}

                    {/* Botão de Fundo Claro / Sólido Instantâneo */}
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
                        title="Remove fundo branco ou uniforme instantaneamente sem gastar internet"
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

                  {/* ========================================================
                      TRANSFORMAÇÕES E ORDEM DE CAMADAS
                      ======================================================== */}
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

                    {/* Ordem das Camadas (4 níveis) */}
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

                  {/* ========================================================
                      POSIÇÃO, ALINHAMENTO E ESCALA
                      ======================================================== */}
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

                    {/* Alinhamento rápido */}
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

                    {/* Coordenadas X e Y */}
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

                    {/* Slider de Tamanho / Escala */}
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

                    {/* Slider de Rotação */}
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

                    {/* Slider de Opacidade */}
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

                    {/* Excluir Camada */}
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
      </motion.div>
    </AnimatePresence>
  )
}
