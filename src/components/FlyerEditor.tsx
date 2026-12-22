import { useState, useRef, useEffect } from 'react'
import type { FC, ChangeEvent } from 'react'
import {
  Download,
  Save,
  ShoppingBag,
  Palette,
  ZoomIn,
  ZoomOut,
  Image as ImageIcon,
  CheckCircle2,
  Upload,
  Trash2,
  Plus,
  Type,
  RefreshCw,
  Layers,
  Copy,
  ChevronLeft,
  ChevronRight,
  Eye,
  Sparkles,
  Star,
  Bold,
  Italic,
  Sliders,
  Smartphone,
  LayoutGrid,
  Pipette,
  ArrowLeft,
  Check,
  Tag,
  FolderDown,
  Square,
  LayoutTemplate,
  AlignCenter,
  AlignLeft,
  Undo2,
  Redo2,
  FileSpreadsheet,
  ArrowLeftRight,
  RotateCcw,
  Clock,
  GripVertical,
  Pencil,
  Camera,
} from 'lucide-react'
import { toPng } from 'html-to-image'
import { motion, AnimatePresence } from 'framer-motion'
import { CustomSelect } from './CustomSelect'
import { FlyerCanvas } from './FlyerCanvas'
import { ImportOffersModal } from './ImportOffersModal'
import type { ImportApplyMode } from './ImportOffersModal'
import { SmartConvertModal } from './SmartConvertModal'
import { EditFlyerItemModal } from './EditFlyerItemModal'
import { flyerService, productService, themeService, uploadService } from '../services/api'
import type { Flyer, Product, Theme, FlyerItem, FloatingText, GridFormat, FeaturedCardSize, FeaturedPriceLayout } from '../types'
import { useToast } from '../context/ToastContext'
import { useAuth } from '../context/AuthContext'
import { GOOGLE_FONTS, formatFontFamilyCss } from '../constants/googleFonts'

interface EditorSnapshot {
  flyersList: Flyer[]
  activeFlyerIndex: number
  cardsTopOffset: number
  cardHeight: number
  selectedThemeId?: number | null
}

interface SavedDraftPayload {
  savedAt: number
  title: string
  layersCount: number
  snapshot: EditorSnapshot
}

const DRAFT_STORAGE_PREFIX = 'superofertas_editor_draft_'

function cloneEditorSnapshot(snap: EditorSnapshot): EditorSnapshot {
  return JSON.parse(JSON.stringify(snap))
}

interface HexColorControlProps {
  value: string
  defaultValue?: string
  onChange: (color: string) => void
  title?: string
}

function HexColorControl({ value, defaultValue = '#ffffff', onChange, title }: HexColorControlProps) {
  const effectiveColor = value || defaultValue
  const [textInput, setTextInput] = useState(effectiveColor)

  useEffect(() => {
    setTextInput(effectiveColor)
  }, [effectiveColor])

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value.trim()
    if (!raw.startsWith('#') && raw.length > 0) {
      raw = '#' + raw
    }
    setTextInput(raw)
    if (/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(raw)) {
      onChange(raw)
    }
  }

  const handleBlur = () => {
    if (!/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(textInput)) {
      setTextInput(effectiveColor)
    }
  }

  const hasEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window

  const handleEyeDropper = async () => {
    if (hasEyeDropper) {
      try {
        const eyeDropper = new (window as any).EyeDropper()
        const result = await eyeDropper.open()
        if (result?.sRGBHex) {
          onChange(result.sRGBHex)
          setTextInput(result.sRGBHex)
        }
      } catch {
        // Usuário cancelou ou pressionou ESC
      }
    }
  }

  return (
    <div className="flex items-center gap-1.5">
      {hasEyeDropper && (
        <button
          type="button"
          onClick={handleEyeDropper}
          className="w-7 h-7 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-amber-300 border border-slate-800 hover:border-slate-700 flex items-center justify-center transition cursor-pointer shrink-0"
          title="Capturar pixel da cor na tela (Conta-gotas)"
        >
          <Pipette className="w-3.5 h-3.5" />
        </button>
      )}
      <input
        type="text"
        value={textInput}
        onChange={handleTextChange}
        onBlur={handleBlur}
        maxLength={7}
        placeholder="#000000"
        className="w-20 px-1.5 py-1 text-center font-mono font-bold text-amber-300 text-[11px] bg-slate-900 border border-slate-800 rounded-lg focus:border-orange-500 focus:outline-none uppercase tracking-wider shrink-0"
        title="Digite ou cole o código hexadecimal da cor (#RRGGBB)"
      />
      <input
        type="color"
        value={effectiveColor.startsWith('#') && effectiveColor.length === 7 ? effectiveColor : defaultValue}
        onChange={(e) => {
          onChange(e.target.value)
          setTextInput(e.target.value)
        }}
        className="w-7 h-7 rounded-lg cursor-pointer bg-transparent border-0 p-0 shrink-0"
        title={title || 'Escolher cor na paleta'}
      />
    </div>
  )
}

interface FlyerEditorProps {
  initialFlyer?: Flyer | null
  onFlyerSaved?: () => void
}

export const FlyerEditor: FC<FlyerEditorProps> = ({ initialFlyer, onFlyerSaved }) => {
  const canvasRef = useRef<HTMLDivElement>(null)
  const carouselRef = useRef<HTMLDivElement>(null)
  const { toast, showConfirm } = useToast()

  // Navegação suave no Carrossel de Encartes (apenas o container interno do carrossel desliza)
  const handleScrollCarousel = (index: number) => {
    setActiveFlyerIndex(index)
    if (carouselRef.current) {
      const container = carouselRef.current
      const slideEl = container.children[index] as HTMLElement | undefined
      if (slideEl) {
        const slideLeft = slideEl.offsetLeft
        const slideWidth = slideEl.offsetWidth
        const containerWidth = container.clientWidth
        const targetScrollLeft = slideLeft - containerWidth / 2 + slideWidth / 2
        container.scrollTo({ left: Math.max(0, targetScrollLeft), behavior: 'smooth' })
      }
    }
  }

  const handleCarouselPrev = () => {
    const prevIdx = activeFlyerIndex > 0 ? activeFlyerIndex - 1 : flyersList.length - 1
    handleScrollCarousel(prevIdx)
  }

  const handleCarouselNext = () => {
    const nextIdx = activeFlyerIndex < flyersList.length - 1 ? activeFlyerIndex + 1 : 0
    handleScrollCarousel(nextIdx)
  }

  const { company } = useAuth()

  // Lista de encartes (lâminas da mesma campanha ou múltiplos encartes na tela)
  const [flyersList, setFlyersList] = useState<Flyer[]>([
    {
      title: 'Ofertas da Semana - Encarte 1',
      format: 'POST_1080x1350',
      marketName: company?.name || '',
      validityText: '',
      serviceBadge: company?.serviceBadge || '',
      whatsapp: company?.whatsapp || '',
      businessHours: company?.businessHours || '',
      address: company?.address || '',
      items: [],
      floatingTexts: [],
    },
  ])

  // Índice do encarte atualmente selecionado para edição
  const [activeFlyerIndex, setActiveFlyerIndex] = useState(0)

  // ID do encarte aberto no banco de dados para evitar sobrescrita de outros encartes
  const [_currentFlyerId, _setCurrentFlyerId] = useState<number | null>(initialFlyer?.id ?? null)

  // Modo de visualização no canvas: 'single' (foco no ativo) ou 'all' (ver todos lado a lado)
  const [canvasViewMode, setCanvasViewMode] = useState<'single' | 'all'>('single')

  // Encarte ativo atual
  const flyer: Flyer = flyersList[activeFlyerIndex] || flyersList[0] || {
    title: 'Novo Encarte',
    format: 'POST_1080x1350',
    marketName: '',
    validityText: '',
    serviceBadge: '',
    whatsapp: '',
    businessHours: '',
    address: '',
    items: [],
    floatingTexts: [],
  }

  // Atualizador do encarte ativo na lista
  const setFlyer = (updater: Flyer | ((prev: Flyer) => Flyer)) => {
    setFlyersList((prev) => {
      const next = [...prev]
      const current = next[activeFlyerIndex] || next[0]
      const updated = typeof updater === 'function' ? updater(current) : updater
      next[activeFlyerIndex] = updated
      return next
    })
  }

  const [themes, setThemes] = useState<Theme[]>([])
  const [selectedTheme, setSelectedTheme] = useState<Theme | undefined>()
  const [allProducts, setAllProducts] = useState<Product[]>([])

  // Modal de seleção de produto
  const [activeSlotIndex, setActiveSlotIndex] = useState<number | null>(null)
  const [editingItemIndex, setEditingItemIndex] = useState<number | null>(null)
  const [isAddingProduct, setIsAddingProduct] = useState(false)
  const [productSearch, setProductSearch] = useState('')
  const [isLoadingApi, setIsLoadingApi] = useState(true)
  const [selectedProductForPrice, setSelectedProductForPrice] = useState<Product | null>(null)
  const [priceInput, setPriceInput] = useState<string>('')

  // Máscara monetária padrão brasileiro (R$ 0,00)
  const formatCurrencyInput = (value: string): string => {
    const digits = value.replace(/\D/g, '')
    if (!digits) return ''
    const num = parseInt(digits.slice(0, 8), 10) / 100
    return num.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  }

  // UI States
  const [canvasScale, setCanvasScale] = useState(0.48)
  const [cardsTopOffset, setCardsTopOffset] = useState(480)
  const [cardHeight, setCardHeight] = useState(230)
  const [isExporting, setIsExporting] = useState(false)
  const [exportQuality, setExportQuality] = useState<'2x' | '3x' | '1x'>('2x')
  const [isSaving, setIsSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [activeTab, setActiveTab] = useState<'items' | 'cover' | 'texts' | 'theme'>('items')

  // Modais de Produtividade: Importar Lista & Conversão Inteligente
  const [isImportModalOpen, setIsImportModalOpen] = useState(false)
  const [isSmartConvertOpen, setIsSmartConvertOpen] = useState(false)

  // Desfazer / Refazer (Ctrl+Z / Ctrl+Y) e Auto-save de Rascunho
  const historyPastRef = useRef<EditorSnapshot[]>([])
  const historyFutureRef = useRef<EditorSnapshot[]>([])
  const lastCommittedSnapshotRef = useRef<EditorSnapshot | null>(null)
  const lastCommittedJsonRef = useRef<string>('')
  const isRestoringHistoryRef = useRef(false)
  const isInitialLoadCompleteRef = useRef(false)
  const draftStorageKeyRef = useRef<string>(`${DRAFT_STORAGE_PREFIX}new`)
  const [historyCounts, setHistoryCounts] = useState({ past: 0, future: 0 })
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null)
  const [pendingDraft, setPendingDraft] = useState<SavedDraftPayload | null>(null)

  // Textos flutuantes do encarte ativo
  const floatingTexts: FloatingText[] = flyer.floatingTexts || []
  const [activeFloatingTextId, setActiveFloatingTextId] = useState<string | null>(null)

  // Recarregar produtos da API sob demanda
  const reloadProducts = async () => {
    try {
      const loaded = await productService.getAll()
      setAllProducts(loaded)
    } catch (err) {
      console.error('Erro ao recarregar produtos da API', err)
    }
  }

  // Função para parsear textos flutuantes
  const parseFloatingTexts = (f: Flyer): FloatingText[] => {
    if (f.validityText) {
      try {
        const parsed = JSON.parse(f.validityText)
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed
        }
      } catch {
        return [
          {
            id: `text-validity-${f.id || 'api'}`,
            text: f.validityText,
            x: 540,
            y: f.format === 'STORY_1080x1920' ? 440 : 360,
            fontSize: f.format === 'STORY_1080x1920' ? 52 : 42,
            color: '#ffffff',
            curvature: 0,
            hasShadow: false,
          },
        ]
      }
    }
    return []
  }

  // Garantir IDs únicos para os cards
  const ensureItemIds = (rawItems: FlyerItem[]): FlyerItem[] => {
    return rawItems.map((item, i) => ({
      ...item,
      id: item.id || `item-${i}-${item.productId || ''}-${(item.name || '').replace(/\s+/g, '_')}`,
    }))
  }

  // Função para parsear encarte completo com suporte a layout em destaque
  const parseFlyerData = (f: Flyer): Flyer => {
    let hasFeaturedCard = Boolean(f.hasFeaturedCard)
    let featuredCardSize: FeaturedCardSize = f.featuredCardSize || '2x3'
    let featuredPosition: 'left' | 'right' = f.featuredPosition || 'left'
    let featuredTemplateType: 'template_3d' | 'custom' = f.featuredTemplateType || 'template_3d'
    let featuredTemplateImage: string = f.featuredTemplateImage || '/templates/card-imperdivel.png'
    let featuredBannerText = f.featuredBannerText || 'IMPERDÍVEL'
    let featuredBgColor = f.featuredBgColor || '#fec226'
    let featuredProductScale = f.featuredProductScale || 1.48
    let featuredDuplicateImage = Boolean(f.featuredDuplicateImage)
    let regularProductScale = f.regularProductScale || 1.25
    let featuredPriceLayout: FeaturedPriceLayout = f.featuredPriceLayout || 'side'
    let featuredPriceScale = typeof f.featuredPriceScale === 'number' && f.featuredPriceScale > 0 ? f.featuredPriceScale : 1
    let parsedCardHeight = typeof f.cardHeight === 'number' && f.cardHeight > 0 ? f.cardHeight : (f.format === 'STORY_1080x1920' ? 315 : 230)
    let parsedCardsTopOffset = typeof f.cardsTopOffset === 'number' && f.cardsTopOffset > 0 ? f.cardsTopOffset : (f.format === 'STORY_1080x1920' ? 550 : 480)
    let gridFormat: GridFormat = f.gridFormat || 'auto'
    let gridCols = f.gridCols
    let gridRows = f.gridRows
    let gridAlignment: 'center' | 'left' = f.gridAlignment || 'center'
    let productCardStyle: 'card' | 'none' = f.productCardStyle || 'card'
    let cardBgColor = f.cardBgColor || '#ffffff'
    let bgType: 'image' | 'color' = f.bgType || (f.customBackground ? 'image' : 'color')
    let canvasBgColor = f.canvasBgColor || '#ffffff'
    let canvasBorderColor = f.canvasBorderColor && f.canvasBorderColor !== '#b91c1c' && f.canvasBorderColor !== '#c91818' ? f.canvasBorderColor : 'transparent'
    let canvasBorderWidth = typeof f.canvasBorderWidth === 'number' && f.canvasBorderColor && f.canvasBorderColor !== '#b91c1c' && f.canvasBorderColor !== '#c91818' ? f.canvasBorderWidth : 0
    let priceTagBgColor = f.priceTagBgColor || undefined
    let priceTagTextColor = f.priceTagTextColor || '#ffffff'
    let productTitleColor = f.productTitleColor || '#020617'
    let productTitleFontSize = typeof f.productTitleFontSize === 'number' && f.productTitleFontSize > 0 ? f.productTitleFontSize : undefined
    let featuredTitleFontSize = typeof f.featuredTitleFontSize === 'number' && f.featuredTitleFontSize > 0 ? f.featuredTitleFontSize : undefined

    let parsedServiceBadge: Record<string, any> | null = null
    if (f.serviceBadge) {
      if (typeof f.serviceBadge === 'object') {
        parsedServiceBadge = f.serviceBadge as any
      } else if (typeof f.serviceBadge === 'string' && f.serviceBadge.startsWith('{')) {
        try {
          parsedServiceBadge = JSON.parse(f.serviceBadge)
        } catch {}
      }
    }

    if (parsedServiceBadge) {
      const parsed = parsedServiceBadge
      if (parsed.hasFeaturedCard !== undefined) hasFeaturedCard = parsed.hasFeaturedCard
      if (parsed.featuredCardSize) featuredCardSize = parsed.featuredCardSize
      if (parsed.featuredPosition) featuredPosition = parsed.featuredPosition
      if (parsed.featuredTemplateType) featuredTemplateType = parsed.featuredTemplateType
      if (parsed.featuredTemplateImage) featuredTemplateImage = parsed.featuredTemplateImage
      if (parsed.featuredBannerText) featuredBannerText = parsed.featuredBannerText
      if (parsed.featuredBgColor) featuredBgColor = parsed.featuredBgColor
      if (parsed.featuredProductScale !== undefined) featuredProductScale = parsed.featuredProductScale
      if (parsed.featuredDuplicateImage !== undefined) featuredDuplicateImage = Boolean(parsed.featuredDuplicateImage)
      if (parsed.regularProductScale !== undefined) regularProductScale = parsed.regularProductScale
      if (parsed.featuredPriceLayout) featuredPriceLayout = parsed.featuredPriceLayout
      if (parsed.featuredPriceScale !== undefined && Number(parsed.featuredPriceScale) > 0) featuredPriceScale = Number(parsed.featuredPriceScale)
      if (parsed.featuredTitleFontSize) featuredTitleFontSize = Number(parsed.featuredTitleFontSize)
      if (parsed.cardHeight !== undefined && Number(parsed.cardHeight) > 0) parsedCardHeight = Number(parsed.cardHeight)
      if (parsed.cardsTopOffset !== undefined && Number(parsed.cardsTopOffset) > 0) parsedCardsTopOffset = Number(parsed.cardsTopOffset)
      if (parsed.gridFormat) gridFormat = parsed.gridFormat
      if (parsed.gridCols) gridCols = Number(parsed.gridCols)
      if (parsed.gridRows) gridRows = Number(parsed.gridRows)
      if (parsed.gridAlignment) gridAlignment = parsed.gridAlignment
      if (parsed.productCardStyle) productCardStyle = parsed.productCardStyle
      if (parsed.cardBgColor) cardBgColor = parsed.cardBgColor
      if (parsed.bgType) bgType = parsed.bgType
      if (parsed.canvasBgColor) canvasBgColor = parsed.canvasBgColor
      if (parsed.canvasBorderColor && parsed.canvasBorderColor !== '#b91c1c' && parsed.canvasBorderColor !== '#c91818') canvasBorderColor = parsed.canvasBorderColor
      if (parsed.canvasBorderWidth !== undefined && parsed.canvasBorderColor && parsed.canvasBorderColor !== '#b91c1c' && parsed.canvasBorderColor !== '#c91818') canvasBorderWidth = Number(parsed.canvasBorderWidth)
      else canvasBorderWidth = 0
      if (parsed.priceTagBgColor) priceTagBgColor = parsed.priceTagBgColor
      if (parsed.priceTagTextColor) priceTagTextColor = parsed.priceTagTextColor
      if (parsed.productTitleColor) productTitleColor = parsed.productTitleColor
      if (parsed.productTitleFontSize) productTitleFontSize = Number(parsed.productTitleFontSize)
    }

    let rawItems: FlyerItem[] = []
    if (Array.isArray(f.items)) {
      rawItems = f.items
    } else if (typeof f.items === 'string') {
      try {
        const parsed = JSON.parse(f.items)
        if (Array.isArray(parsed)) rawItems = parsed
      } catch {}
    }
    const items = ensureItemIds(rawItems)

    if (items.some((it) => it.isFeatured)) {
      hasFeaturedCard = true
    }

    return {
      ...f,
      hasFeaturedCard,
      featuredCardSize,
      featuredPosition,
      featuredTemplateType,
      featuredTemplateImage,
      featuredBannerText,
      featuredBgColor,
      featuredProductScale,
      featuredDuplicateImage,
      regularProductScale,
      featuredPriceLayout,
      featuredPriceScale,
      featuredTitleFontSize,
      gridFormat,
      gridCols,
      gridRows,
      gridAlignment,
      cardHeight: parsedCardHeight,
      cardsTopOffset: parsedCardsTopOffset,
      productCardStyle,
      cardBgColor,
      bgType,
      canvasBgColor,
      canvasBorderColor,
      canvasBorderWidth,
      priceTagBgColor,
      priceTagTextColor,
      productTitleColor,
      productTitleFontSize,
      items,
      floatingTexts: parseFloatingTexts(f),
    }
  }

  // Carregar dados iniciais estritamente da API
  useEffect(() => {
    const fetchData = async () => {
      try {
        setIsLoadingApi(true)
        const [loadedThemes, loadedProducts, latestFlyer] = await Promise.all([
          themeService.getAll(),
          productService.getAll(),
          initialFlyer === undefined ? flyerService.getLatest() : Promise.resolve(null),
        ])
        setThemes(loadedThemes)
        setAllProducts(loadedProducts)
        const loadedFlyers = latestFlyer ? [latestFlyer] : []

        // Se veio flyer passado por prop (ex: clicou em editar encarte)
        if (initialFlyer) {
          let slidesToLoad: Flyer[] = []
          if (
            initialFlyer.serviceBadge &&
            typeof initialFlyer.serviceBadge === 'string' &&
            initialFlyer.serviceBadge.startsWith('{')
          ) {
            try {
              const parsedBadge = JSON.parse(initialFlyer.serviceBadge)
              if (Array.isArray(parsedBadge.slides) && parsedBadge.slides.length > 0) {
                slidesToLoad = parsedBadge.slides.map(parseFlyerData)
              }
            } catch {}
          }

          if (slidesToLoad.length > 0) {
            setFlyersList(slidesToLoad)
            setActiveFlyerIndex(0)
            const first = slidesToLoad[0]
            if (first.cardHeight) setCardHeight(first.cardHeight)
            if (first.cardsTopOffset) setCardsTopOffset(first.cardsTopOffset)
            const theme = loadedThemes.find((t) => t.id === first.themeId)
            setSelectedTheme(theme || loadedThemes[0])
          } else {
            const parsed = parseFlyerData(initialFlyer)
            setFlyersList([parsed])
            setActiveFlyerIndex(0)

            if (parsed.cardHeight) setCardHeight(parsed.cardHeight)
            else setCardHeight(initialFlyer.format === 'STORY_1080x1920' ? 315 : 230)

            if (parsed.cardsTopOffset) setCardsTopOffset(parsed.cardsTopOffset)
            else setCardsTopOffset(initialFlyer.format === 'STORY_1080x1920' ? 550 : 480)

            if (initialFlyer.format === 'STORY_1080x1920') {
              setCanvasScale(0.42)
            }

            const theme = loadedThemes.find((t) => t.id === initialFlyer.themeId)
            setSelectedTheme(theme || loadedThemes[0])
          }
        } else if (initialFlyer === undefined && loadedFlyers.length > 0) {
          const firstRaw = loadedFlyers[0]
          let slidesToLoad: Flyer[] = []
          if (
            firstRaw.serviceBadge &&
            typeof firstRaw.serviceBadge === 'string' &&
            firstRaw.serviceBadge.startsWith('{')
          ) {
            try {
              const parsedBadge = JSON.parse(firstRaw.serviceBadge)
              if (Array.isArray(parsedBadge.slides) && parsedBadge.slides.length > 0) {
                slidesToLoad = parsedBadge.slides.map(parseFlyerData)
              }
            } catch {}
          }

          if (slidesToLoad.length > 0) {
            setFlyersList(slidesToLoad)
            setActiveFlyerIndex(0)
            const first = slidesToLoad[0]
            if (first.cardHeight) setCardHeight(first.cardHeight)
            if (first.cardsTopOffset) setCardsTopOffset(first.cardsTopOffset)
            const theme = loadedThemes.find((t) => t.id === first.themeId)
            setSelectedTheme(theme || loadedThemes[0])
          } else {
            // Inicialização padrão: carrega os encartes salvos da API
            const parsedList: Flyer[] = loadedFlyers.map(parseFlyerData)
            setFlyersList(parsedList)
            setActiveFlyerIndex(0)

            const first = parsedList[0]
            if (first.cardHeight) setCardHeight(first.cardHeight)
            else setCardHeight(first.format === 'STORY_1080x1920' ? 315 : 230)

            if (first.cardsTopOffset) setCardsTopOffset(first.cardsTopOffset)
            else setCardsTopOffset(first.format === 'STORY_1080x1920' ? 550 : 480)

            if (first.format === 'STORY_1080x1920') {
              setCanvasScale(0.38)
            }

            const theme = loadedThemes.find((t) => t.id === first.themeId)
            setSelectedTheme(theme || loadedThemes[0])
          }
        } else {
          // Novo encarte em branco conectado ao tema padrão
          const defaultTheme = loadedThemes.find((t) => t.isDefault) || loadedThemes[0]
          setSelectedTheme(defaultTheme)
          setFlyersList([
            {
              title: 'Ofertas da Semana - Encarte 1',
              format: 'POST_1080x1350',
              themeId: defaultTheme?.id || null,
              marketName: defaultTheme?.name || '',
              validityText: '',
              serviceBadge: '',
              hasFeaturedCard: false,
              featuredPosition: 'left',
              featuredBannerText: 'IMPERDÍVEL',
              featuredBgColor: '#fec226',
              whatsapp: '',
              businessHours: '',
              address: '',
              customBackground: defaultTheme?.backgroundImage || defaultTheme?.headerImage || '',
              items: [],
              floatingTexts: [],
            },
          ])
          setActiveFlyerIndex(0)
        }
        const loadedRecord =
          initialFlyer || (initialFlyer === undefined && loadedFlyers.length > 0 ? loadedFlyers[0] : null)
        const draftKey = `${DRAFT_STORAGE_PREFIX}${loadedRecord?.id ?? 'new'}`
        draftStorageKeyRef.current = draftKey

        try {
          const rawDraft = localStorage.getItem(draftKey)
          if (rawDraft) {
            const parsedDraft = JSON.parse(rawDraft) as SavedDraftPayload
            if (
              parsedDraft &&
              parsedDraft.snapshot &&
              Array.isArray(parsedDraft.snapshot.flyersList) &&
              parsedDraft.snapshot.flyersList.length > 0
            ) {
              const recordUpdatedMs = loadedRecord?.updatedAt
                ? new Date(loadedRecord.updatedAt).getTime()
                : 0
              if (!recordUpdatedMs || parsedDraft.savedAt > recordUpdatedMs + 2000) {
                setPendingDraft(parsedDraft)
              } else {
                localStorage.removeItem(draftKey)
              }
            }
          }
        } catch {
          // Ignora rascunho corrompido
        }
      } catch (err) {
        console.error('Erro ao inicializar editor a partir da API', err)
      } finally {
        isInitialLoadCompleteRef.current = false
        historyPastRef.current = []
        historyFutureRef.current = []
        lastCommittedSnapshotRef.current = null
        lastCommittedJsonRef.current = ''
        setHistoryCounts({ past: 0, future: 0 })
        setDraftSavedAt(null)
        setIsLoadingApi(false)
      }
    }
    fetchData()
  }, [initialFlyer])

  // Captura histórico para Desfazer/Refazer e Auto-save de rascunho local
  useEffect(() => {
    if (isLoadingApi) return

    const currentSnapshot: EditorSnapshot = {
      flyersList,
      activeFlyerIndex,
      cardsTopOffset,
      cardHeight,
      selectedThemeId: selectedTheme?.id ?? null,
    }

    const serialized = JSON.stringify({
      flyersList: currentSnapshot.flyersList,
      cardsTopOffset: currentSnapshot.cardsTopOffset,
      cardHeight: currentSnapshot.cardHeight,
      selectedThemeId: currentSnapshot.selectedThemeId,
    })

    if (!isInitialLoadCompleteRef.current) {
      isInitialLoadCompleteRef.current = true
      lastCommittedSnapshotRef.current = cloneEditorSnapshot(currentSnapshot)
      lastCommittedJsonRef.current = serialized
      return
    }

    if (isRestoringHistoryRef.current) {
      isRestoringHistoryRef.current = false
      lastCommittedSnapshotRef.current = cloneEditorSnapshot(currentSnapshot)
      lastCommittedJsonRef.current = serialized
      return
    }

    if (serialized === lastCommittedJsonRef.current) return

    const historyTimer = window.setTimeout(() => {
      if (lastCommittedSnapshotRef.current) {
        historyPastRef.current = [...historyPastRef.current.slice(-39), lastCommittedSnapshotRef.current]
        historyFutureRef.current = []
      }
      lastCommittedSnapshotRef.current = cloneEditorSnapshot(currentSnapshot)
      lastCommittedJsonRef.current = serialized
      setHistoryCounts({
        past: historyPastRef.current.length,
        future: historyFutureRef.current.length,
      })
    }, 400)

    const draftTimer = window.setTimeout(() => {
      try {
        const draftPayload: SavedDraftPayload = {
          savedAt: Date.now(),
          title: currentSnapshot.flyersList[0]?.title || 'Rascunho sem título',
          layersCount: currentSnapshot.flyersList.length,
          snapshot: cloneEditorSnapshot(currentSnapshot),
        }
        localStorage.setItem(draftStorageKeyRef.current, JSON.stringify(draftPayload))
        setDraftSavedAt(draftPayload.savedAt)
      } catch {
        // Quota cheia no localStorage: falha silenciosa sem travar edição
      }
    }, 1100)

    return () => {
      window.clearTimeout(historyTimer)
      window.clearTimeout(draftTimer)
    }
  }, [flyersList, activeFlyerIndex, cardsTopOffset, cardHeight, selectedTheme?.id, isLoadingApi])

  const applyEditorSnapshot = (snap: EditorSnapshot) => {
    isRestoringHistoryRef.current = true
    const cloned = cloneEditorSnapshot(snap)
    setFlyersList(cloned.flyersList)
    setActiveFlyerIndex(Math.min(cloned.activeFlyerIndex, Math.max(0, cloned.flyersList.length - 1)))
    setCardsTopOffset(cloned.cardsTopOffset)
    setCardHeight(cloned.cardHeight)
    if (cloned.selectedThemeId) {
      const found = themes.find((t) => t.id === cloned.selectedThemeId)
      if (found) setSelectedTheme(found)
    }
    const targetFormat = cloned.flyersList[0]?.format
    if (targetFormat) {
      setCanvasScale(targetFormat === 'STORY_1080x1920' ? 0.38 : 0.48)
    }
  }

  const handleUndo = () => {
    if (historyPastRef.current.length === 0) return
    const currentSnapshot: EditorSnapshot = cloneEditorSnapshot({
      flyersList,
      activeFlyerIndex,
      cardsTopOffset,
      cardHeight,
      selectedThemeId: selectedTheme?.id ?? null,
    })
    const previous = historyPastRef.current[historyPastRef.current.length - 1]
    historyPastRef.current = historyPastRef.current.slice(0, -1)
    historyFutureRef.current = [...historyFutureRef.current.slice(-39), currentSnapshot]
    setHistoryCounts({
      past: historyPastRef.current.length,
      future: historyFutureRef.current.length,
    })
    applyEditorSnapshot(previous)
  }

  const handleRedo = () => {
    if (historyFutureRef.current.length === 0) return
    const currentSnapshot: EditorSnapshot = cloneEditorSnapshot({
      flyersList,
      activeFlyerIndex,
      cardsTopOffset,
      cardHeight,
      selectedThemeId: selectedTheme?.id ?? null,
    })
    const nextSnap = historyFutureRef.current[historyFutureRef.current.length - 1]
    historyFutureRef.current = historyFutureRef.current.slice(0, -1)
    historyPastRef.current = [...historyPastRef.current.slice(-39), currentSnapshot]
    setHistoryCounts({
      past: historyPastRef.current.length,
      future: historyFutureRef.current.length,
    })
    applyEditorSnapshot(nextSnap)
  }

  const handleRestoreDraft = () => {
    if (!pendingDraft) return
    applyEditorSnapshot(pendingDraft.snapshot)
    setDraftSavedAt(pendingDraft.savedAt)
    setPendingDraft(null)
    toast.success('Rascunho restaurado com sucesso!')
  }

  const handleDiscardDraft = () => {
    try {
      localStorage.removeItem(draftStorageKeyRef.current)
    } catch {}
    setPendingDraft(null)
    setDraftSavedAt(null)
  }

  // Atalhos de teclado: Ctrl+Z (Desfazer), Ctrl+Y / Ctrl+Shift+Z (Refazer), Ctrl+S (Salvar)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isImportModalOpen || isSmartConvertOpen || editingItemIndex !== null) return
      const mod = e.ctrlKey || e.metaKey
      if (!mod) return

      const key = e.key.toLowerCase()
      if (key === 's') {
        e.preventDefault()
        if (!isSaving) void handleSave()
        return
      }

      const target = e.target as HTMLElement | null
      const isTextInput =
        target &&
        ((target.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'range' && (target as HTMLInputElement).type !== 'checkbox') ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      if (isTextInput) return

      if (key === 'z' && !e.shiftKey) {
        e.preventDefault()
        handleUndo()
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault()
        handleRedo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  // Importação em lote via Colar Lista / CSV
  const handleApplyOffersImport = (
    importedItems: FlyerItem[],
    options: { mode: ImportApplyMode; itemsPerLayer: number }
  ) => {
    const baseTemplate = flyersList[activeFlyerIndex] || flyersList[0]
    if (!baseTemplate) return

    // Modo 1: Aplicar SOMENTE na imagem ativa (sem sobrescrever as outras imagens do carrossel)
    if (options.mode === 'current_slide') {
      const targetIndex = Math.max(0, Math.min(activeFlyerIndex, flyersList.length - 1))
      setFlyersList((prev) =>
        prev.map((slide, idx) =>
          idx === targetIndex ? { ...slide, items: importedItems } : slide
        )
      )
      setActiveFlyerIndex(targetIndex)
      toast.success(
        `${importedItems.length} ${importedItems.length === 1 ? 'produto aplicado' : 'produtos aplicados'} na Imagem #${targetIndex + 1}!`
      )
      return
    }

    // Modo 2: Criar uma NOVA imagem separada no carrossel, preservando todas as anteriores intactas
    if (options.mode === 'new_slide') {
      const newNumber = flyersList.length + 1
      const baseTitle = (flyersList[0]?.title || baseTemplate.title || 'Ofertas da Semana')
        .replace(/\s*-\s*(Encarte|Camada)\s*\d+/i, '')
        .trim()
      const newSlide: Flyer = {
        ...baseTemplate,
        id: undefined,
        title: `${baseTitle} - Encarte ${newNumber}`,
        items: importedItems,
        floatingTexts: baseTemplate.floatingTexts
          ? JSON.parse(JSON.stringify(baseTemplate.floatingTexts))
          : [],
      }
      setFlyersList((prev) => [...prev, newSlide])
      setActiveFlyerIndex(flyersList.length)
      toast.success(
        `Imagem #${newNumber} criada com ${importedItems.length} ${importedItems.length === 1 ? 'produto' : 'produtos'}!`
      )
      return
    }

    // Modo 3: Substituir tudo e dividir automaticamente em camadas
    const chunkSize = Math.max(1, options.itemsPerLayer || 9)
    const chunks: FlyerItem[][] = []
    for (let i = 0; i < importedItems.length; i += chunkSize) {
      chunks.push(importedItems.slice(i, i + chunkSize))
    }
    if (chunks.length === 0) chunks.push([])

    const baseTitle = (flyersList[0]?.title || baseTemplate.title || 'Ofertas da Semana')
      .replace(/\s*-\s*(Encarte|Camada)\s*\d+/i, '')
      .trim()

    const nextSlides: Flyer[] = chunks.map((chunk, idx) => {
      const existingSlide = flyersList[idx]
      const source = existingSlide || baseTemplate
      return {
        ...source,
        id: idx === 0 ? flyersList[0]?.id : existingSlide?.id,
        title:
          idx === 0
            ? flyersList[0]?.title || source.title
            : existingSlide?.title || `${baseTitle} - Encarte ${idx + 1}`,
        items: chunk,
        floatingTexts: source.floatingTexts ? JSON.parse(JSON.stringify(source.floatingTexts)) : [],
      }
    })

    setFlyersList(nextSlides)
    setActiveFlyerIndex(0)
    toast.success(
      `${importedItems.length} ${importedItems.length === 1 ? 'produto importado' : 'produtos importados'} em ${nextSlides.length} ${nextSlides.length === 1 ? 'imagem' : 'imagens'}!`
    )
  }

  // Conversão Inteligente Post ↔ Story de todas as camadas da campanha
  const handleConfirmSmartConvert = (options: {
    targetFormat: 'POST_1080x1350' | 'STORY_1080x1920'
    targetTheme: Theme | null
    keepCurrentBackground: boolean
    newTitle: string
    createAsNew: boolean
    cardsTopOffset: number
    cardHeight: number
    productTitleFontSize: number
    adjustFloatingTexts: boolean
  }) => {
    const toStory = options.targetFormat === 'STORY_1080x1920'
    const nextBg = options.keepCurrentBackground
      ? undefined
      : options.targetTheme?.backgroundImage || options.targetTheme?.headerImage || ''

    const convertedSlides: Flyer[] = flyersList.map((slide, idx) => {
      const adjustedTexts = (slide.floatingTexts || []).map((ft) => {
        if (!options.adjustFloatingTexts) return { ...ft }
        const curY = typeof ft.y === 'number' ? ft.y : 360
        let nextY = curY
        if (toStory) {
          nextY = curY < 520 ? curY + 45 : Math.round(curY * (1920 / 1350))
          nextY = Math.max(40, Math.min(1840, nextY))
        } else {
          nextY = curY < 600 ? Math.max(40, curY - 45) : Math.round(curY * (1350 / 1920))
          nextY = Math.max(40, Math.min(1280, nextY))
        }
        return { ...ft, y: nextY }
      })

      return {
        ...slide,
        id: options.createAsNew ? undefined : slide.id,
        title:
          idx === 0
            ? options.newTitle
            : `${options.newTitle} - Camada ${idx + 1}`,
        format: options.targetFormat,
        themeId: options.targetTheme?.id ?? slide.themeId,
        marketName: options.targetTheme?.name || slide.marketName,
        customBackground:
          options.keepCurrentBackground ? slide.customBackground : nextBg || slide.customBackground,
        cardsTopOffset: options.cardsTopOffset,
        cardHeight: options.cardHeight,
        productTitleFontSize: options.productTitleFontSize,
        floatingTexts: adjustedTexts,
      }
    })

    if (options.targetTheme) {
      setSelectedTheme(options.targetTheme)
    }
    if (options.createAsNew) {
      draftStorageKeyRef.current = `${DRAFT_STORAGE_PREFIX}new`
    }

    setFlyersList(convertedSlides)
    setCardsTopOffset(options.cardsTopOffset)
    setCardHeight(options.cardHeight)
    setCanvasScale(toStory ? 0.38 : 0.48)
    toast.success(
      options.createAsNew
        ? `Nova versão ${toStory ? 'Story' : 'Post'} criada (${convertedSlides.length} ${convertedSlides.length === 1 ? 'camada' : 'camadas'}). Clique em Salvar para gravar!`
        : `Campanha convertida para ${toStory ? 'Story' : 'Post'} (${convertedSlides.length} ${convertedSlides.length === 1 ? 'camada' : 'camadas'})!`
    )
  }

  // Sincroniza sliders de Altura e Offset Topo quando o encarte ativo mudar
  useEffect(() => {
    const curFlyer = flyersList[activeFlyerIndex]
    if (curFlyer) {
      if (typeof curFlyer.cardHeight === 'number' && curFlyer.cardHeight > 0) {
        setCardHeight(curFlyer.cardHeight)
      } else {
        setCardHeight(curFlyer.format === 'STORY_1080x1920' ? 315 : (curFlyer.gridFormat === '2x2' ? 310 : 230))
      }
      if (typeof curFlyer.cardsTopOffset === 'number' && curFlyer.cardsTopOffset > 0) {
        setCardsTopOffset(curFlyer.cardsTopOffset)
      } else {
        setCardsTopOffset(curFlyer.format === 'STORY_1080x1920' ? 550 : 480)
      }
    }
  }, [activeFlyerIndex])

  const isStory = flyer.format === 'STORY_1080x1920'
  const items: FlyerItem[] = Array.isArray(flyer.items)
    ? flyer.items
    : typeof flyer.items === 'string'
    ? (() => {
        try {
          const p = JSON.parse(flyer.items)
          return Array.isArray(p) ? p : []
        } catch {
          return []
        }
      })()
    : []
  const hasFeatured = Boolean(flyer.hasFeaturedCard || items.some((it) => it.isFeatured))

  // Calcular capacidade máxima baseada na configuração de grid
  const getGridCapacity = (fl: Flyer) => {
    const isFlStory = fl.format === 'STORY_1080x1920'
    const flHasFeatured = Boolean(fl.hasFeaturedCard || (Array.isArray(fl.items) && fl.items.some((it) => it.isFeatured)))
    if (flHasFeatured) {
      const featSize = fl.featuredCardSize || '2x3'
      if (featSize === '2_cards') return 2
      if (isFlStory) {
        if (featSize === '1x1') return 8
        if (featSize === '1x2') return 7
        if (featSize === '1x3') return 5 // 1 destaque cobrindo toda a coluna + 4 laterais = 5
        if (featSize === '2x1') return 7 // 1 destaque largo + 6 normais = 7
        if (featSize === '2x2') return 5
        return 5 // 2x3 no story
      } else {
        if (featSize === '1x1') return 9
        if (featSize === '1x2') return 8 // 1 destaque + 7 normais = 8
        if (featSize === '1x3') return 7 // 1 destaque cobrindo toda a coluna + 6 normais (3 em cada uma das outras 2 colunas) = 7
        if (featSize === '2x1') return 8 // 1 destaque largo (2 cols x 1 lin) + 7 normais = 8
        if (featSize === '2x2') return 6 // 1 destaque + 5 normais = 6
        return 4 // 2x3: 1 destaque + 3 normais = 4
      }
    }

    const fmt = fl.gridFormat || 'auto'
    if (fmt === '3_2_2') return 7
    if (fmt === '2x1') return 2
    if (fmt === '2x1_center') return 3
    if (fmt === '2x2') return 4
    if (fmt === '2x3' || fmt === '3x2') return 6
    if (fmt === '3x3') return 9
    if (fmt === '2x4') return 8
    if (fmt === '4x3') return 12
    if (fmt === 'custom' && fl.gridCols && fl.gridRows) return fl.gridCols * fl.gridRows
    if (fl.gridCols && fl.gridRows) return fl.gridCols * fl.gridRows
    return isFlStory ? 8 : 9
  }

  const maxItems = getGridCapacity(flyer)

  // Alternar estilo dos produtos (Com Cards vs Sem Cards / Direto no Fundo)
  const handleToggleProductCardStyle = (style: 'card' | 'none') => {
    setFlyer((prev) => {
      const isSwitchingToNone = style === 'none'
      const nextOffset = isSwitchingToNone && (prev.cardsTopOffset || cardsTopOffset) > 200 ? 75 : (prev.cardsTopOffset || cardsTopOffset)
      if (isSwitchingToNone && nextOffset !== cardsTopOffset) {
        setCardsTopOffset(nextOffset)
      }
      return {
        ...prev,
        productCardStyle: style,
        cardsTopOffset: nextOffset,
        bgType: isSwitchingToNone && !prev.customBackground ? 'color' : (prev.bgType || 'image'),
        canvasBgColor: prev.canvasBgColor || '#ffffff',
        canvasBorderColor: prev.canvasBorderColor || 'transparent',
        canvasBorderWidth: 0,
        priceTagBgColor: prev.priceTagBgColor || '#800000',
        priceTagTextColor: prev.priceTagTextColor || '#fde047',
        productTitleColor: prev.productTitleColor || '#000000',
      }
    })
  }

  // Atualizar configurações visuais do card e fundo do encarte
  const handleUpdateFlyerCardSettings = (updates: Partial<Flyer>) => {
    setFlyer((prev) => ({
      ...prev,
      ...updates,
    }))
  }

  // Aplicar cores atuais a todas as lâminas do carrossel
  const handleApplyColorsToAllSlides = () => {
    const activeColors: Partial<Flyer> = {
      canvasBgColor: flyer.canvasBgColor || '#ffffff',
      bgType: flyer.bgType || 'image',
      priceTagBgColor: flyer.priceTagBgColor || selectedTheme?.secondaryColor || '#d51100',
      priceTagTextColor: flyer.priceTagTextColor || '#ffffff',
      productTitleColor: flyer.productTitleColor || '#020617',
      cardBgColor: flyer.cardBgColor || '#ffffff',
    }
    setFlyersList((prev) =>
      prev.map((slide) => ({
        ...slide,
        ...activeColors,
      }))
    )
    toast.success(`Cores aplicadas a todas as ${flyersList.length} lâminas do carrossel!`)
  }

  // Alterar formato de grid dos cards
  const handleSelectGridFormat = (formatKey: GridFormat) => {
    let cols = 3
    let rows = 3
    let newHeight = cardHeight

    if (formatKey === '3_2_2') {
      cols = 3
      rows = 3
      newHeight = isStory ? 350 : 270
      setCardHeight(newHeight)
    } else if (formatKey === '2x1') {
      cols = 2
      rows = 1
      newHeight = isStory ? 450 : 380
      setCardHeight(newHeight)
    } else if (formatKey === '2x1_center') {
      cols = 2
      rows = 2
      newHeight = isStory ? 340 : 270
      setCardHeight(newHeight)
    } else if (formatKey === '2x2') {
      cols = 2
      rows = 2
      if (cardHeight <= 250) {
        newHeight = 310
        setCardHeight(310)
      }
    } else if (formatKey === '2x3') {
      cols = 2
      rows = 3
      if (cardHeight > 270) {
        newHeight = 240
        setCardHeight(240)
      }
    } else if (formatKey === '3x2') {
      cols = 3
      rows = 2
      if (cardHeight < 240) {
        newHeight = 260
        setCardHeight(260)
      }
    } else if (formatKey === '3x3') {
      cols = 3
      rows = 3
      if (cardHeight > 260) {
        newHeight = 230
        setCardHeight(230)
      }
    } else if (formatKey === '2x4') {
      cols = 2
      rows = 4
      newHeight = isStory ? 315 : 220
      setCardHeight(newHeight)
    } else if (formatKey === '4x3') {
      cols = 4
      rows = 3
      newHeight = isStory ? 310 : 250
      setCardHeight(newHeight)
    } else if (formatKey === 'auto') {
      cols = isStory ? 2 : 3
      rows = isStory ? 4 : 3
      newHeight = isStory ? 315 : 230
      setCardHeight(newHeight)
    }

    setFlyer((prev) => ({
      ...prev,
      gridFormat: formatKey,
      gridCols: formatKey === 'auto' ? undefined : cols,
      gridRows: formatKey === 'auto' ? undefined : rows,
      cardHeight: newHeight,
    }))
  }

  const handleCustomColsChange = (delta: number) => {
    const curCols = flyer.gridCols || (isStory ? 2 : 3)
    const nextCols = Math.max(1, Math.min(4, curCols + delta))
    const curRows = flyer.gridRows || (isStory ? 4 : 3)
    setFlyer((prev) => ({
      ...prev,
      gridFormat: 'custom',
      gridCols: nextCols,
      gridRows: curRows,
    }))
  }

  const handleCustomRowsChange = (delta: number) => {
    const curCols = flyer.gridCols || (isStory ? 2 : 3)
    const curRows = flyer.gridRows || (isStory ? 4 : 3)
    const nextRows = Math.max(1, Math.min(5, curRows + delta))
    setFlyer((prev) => ({
      ...prev,
      gridFormat: 'custom',
      gridCols: curCols,
      gridRows: nextRows,
    }))
  }

  // Adicionar um novo encarte / lâmina na mesma tela
  const handleAddNewFlyer = () => {
    const newNumber = flyersList.length + 1
    const baseTitle = (flyer.title || 'Ofertas da Semana').replace(/\s*-\s*Encarte\s*\d+/i, '').trim()
    const newFlyer: Flyer = {
      title: `${baseTitle} - Encarte ${newNumber}`,
      format: flyer.format,
      marketName: flyer.marketName,
      validityText: flyer.validityText,
      serviceBadge: flyer.serviceBadge,
      hasFeaturedCard: flyer.hasFeaturedCard,
      featuredPosition: flyer.featuredPosition || 'left',
      featuredPriceLayout: flyer.featuredPriceLayout || 'side',
      featuredTemplateType: flyer.featuredTemplateType || 'template_3d',
      featuredTemplateImage: flyer.featuredTemplateImage || '/templates/card-imperdivel.png',
      featuredBannerText: flyer.featuredBannerText || 'IMPERDÍVEL',
      featuredBgColor: flyer.featuredBgColor || '#fec226',
      gridFormat: flyer.gridFormat,
      gridCols: flyer.gridCols,
      gridRows: flyer.gridRows,
      cardHeight: flyer.cardHeight,
      cardsTopOffset: flyer.cardsTopOffset,
      whatsapp: flyer.whatsapp,
      businessHours: flyer.businessHours,
      address: flyer.address,
      themeId: selectedTheme?.id || flyer.themeId || null,
      customBackground: flyer.customBackground || selectedTheme?.backgroundImage || '',
      productCardStyle: flyer.productCardStyle,
      cardBgColor: flyer.cardBgColor,
      canvasBgColor: flyer.canvasBgColor,
      canvasBorderColor: flyer.canvasBorderColor,
      canvasBorderWidth: flyer.canvasBorderWidth,
      priceTagBgColor: flyer.priceTagBgColor,
      priceTagTextColor: flyer.priceTagTextColor,
      productTitleColor: flyer.productTitleColor,
      productTitleFontSize: flyer.productTitleFontSize,
      featuredTitleFontSize: flyer.featuredTitleFontSize,
      featuredPriceScale: flyer.featuredPriceScale,
      bgType: flyer.bgType,
      items: [],
      floatingTexts: flyer.floatingTexts ? [...flyer.floatingTexts] : [],
    }
    setFlyersList((prev) => [...prev, newFlyer])
    setActiveFlyerIndex(flyersList.length)
    setCanvasViewMode('single')
  }

  // Duplicar encarte por índice (ou ativo)
  const handleDuplicateFlyerAtIndex = (indexToDuplicate: number) => {
    const source = flyersList[indexToDuplicate] || flyer
    const newNumber = flyersList.length + 1
    const baseTitle = (source.title || 'Ofertas da Semana').replace(/\s*-\s*Encarte\s*\d+/i, '').trim()
    const duplicate: Flyer = {
      ...source,
      id: undefined,
      title: `${baseTitle} - Encarte ${newNumber} (Cópia)`,
      gridFormat: source.gridFormat,
      gridCols: source.gridCols,
      gridRows: source.gridRows,
      cardHeight: source.cardHeight,
      cardsTopOffset: source.cardsTopOffset,
      items: [...(source.items || [])],
      floatingTexts: source.floatingTexts ? [...source.floatingTexts] : [],
    }
    setFlyersList((prev) => [...prev, duplicate])
    setActiveFlyerIndex(flyersList.length)
    setCanvasViewMode('single')
    toast.success(`Imagem #${indexToDuplicate + 1} duplicada como #${newNumber}!`)
  }

  // Duplicar encarte ativo
  const handleDuplicateCurrentFlyer = () => {
    handleDuplicateFlyerAtIndex(activeFlyerIndex)
  }

  // Remover um encarte (ou limpar se for a única imagem)
  const handleRemoveFlyer = async (indexToRemove: number) => {
    if (flyersList.length <= 1) {
      const target = flyersList[0]
      const hasContent = (target?.items?.length || 0) > 0 || (target?.floatingTexts?.length || 0) > 0
      if (!hasContent) {
        toast.info('Esta é a única imagem do encarte e já está vazia.')
        return
      }
      const confirmed = await showConfirm({
        title: 'Limpar Encarte #1',
        message: 'Esta é a única imagem ativa. Deseja remover todos os produtos e textos dela?',
        confirmText: 'Limpar',
        cancelText: 'Cancelar',
        isDestructive: true,
      })
      if (!confirmed) return
      setFlyer((prev) => ({ ...prev, items: [], floatingTexts: [] }))
      toast.info('Produtos e textos do Encarte #1 removidos.')
      return
    }
    const confirmed = await showConfirm({
      title: 'Excluir Imagem',
      message: `Deseja realmente excluir o Encarte #${indexToRemove + 1}? Esta página será removida do lote.`,
      confirmText: 'Excluir',
      cancelText: 'Cancelar',
      isDestructive: true,
    })
    if (!confirmed) return
    setFlyersList((prev) => prev.filter((_, i) => i !== indexToRemove))
    setActiveFlyerIndex((prev) => Math.max(0, prev >= indexToRemove ? prev - 1 : prev))
    toast.info(`Encarte #${indexToRemove + 1} excluído.`)
  }

  // Atualizar preço do item
  const handlePriceChange = (index: number, newPrice: string) => {
    setFlyer((prev) => {
      const updated = [...(prev.items || [])]
      if (updated[index]) {
        updated[index] = { ...updated[index], price: newPrice }
      }
      return { ...prev, items: updated }
    })
  }

  // Salvar edição de nome, imagem e preço de um produto já na lista
  const handleSaveEditedItem = async (payload: {
    name: string
    imageUrl: string
    price: string
    updateCatalog: boolean
  }) => {
    if (editingItemIndex === null) return
    const targetIndex = editingItemIndex
    const currentItem = items[targetIndex]
    if (!currentItem) return

    let finalImageUrl = payload.imageUrl
    let linkedProductId = currentItem.productId

    if (payload.updateCatalog) {
      if (currentItem.productId) {
        const updatedProduct = await productService.update(currentItem.productId, {
          name: payload.name,
          imageUrl: payload.imageUrl,
        })
        finalImageUrl = updatedProduct.imageUrl || payload.imageUrl
        setAllProducts((prev) =>
          prev.map((p) => (p.id === updatedProduct.id ? updatedProduct : p))
        )
        toast.success('Produto atualizado neste encarte e no catálogo!')
      } else {
        const createdProduct = await productService.create({
          name: payload.name,
          imageUrl: payload.imageUrl,
          category: 'Geral',
          unit: 'un',
        })
        linkedProductId = createdProduct.id
        finalImageUrl = createdProduct.imageUrl || payload.imageUrl
        setAllProducts((prev) => [createdProduct, ...prev])
        toast.success('Produto atualizado e salvo no catálogo!')
      }
    } else {
      toast.success('Produto atualizado neste encarte!')
    }

    setFlyer((prev) => {
      const updated = [...(prev.items || [])]
      if (updated[targetIndex]) {
        updated[targetIndex] = {
          ...updated[targetIndex],
          productId: linkedProductId,
          name: payload.name,
          imageUrl: finalImageUrl,
          price: payload.price,
        }
      }
      return { ...prev, items: updated }
    })
  }

  // Alternar modo de card em destaque
  const handleToggleFeaturedCard = () => {
    setFlyer((prev) => {
      const nextVal = !prev.hasFeaturedCard
      const currentItems = [...(prev.items || [])]
      const updatedItems = currentItems.map((it, idx) => ({
        ...it,
        isFeatured: nextVal ? idx === 0 : false,
      }))
      return {
        ...prev,
        hasFeaturedCard: nextVal,
        featuredCardSize: prev.featuredCardSize || '2x3',
        featuredPosition: prev.featuredPosition || 'left',
        featuredBannerText: prev.featuredBannerText || 'IMPERDÍVEL',
        featuredBgColor: prev.featuredBgColor || '#fec226',
        featuredDuplicateImage: prev.featuredDuplicateImage || false,
        items: updatedItems,
      }
    })
  }

  // Estado de Drag-and-Drop para reordenar produtos no encarte
  const [draggedItemIdx, setDraggedItemIdx] = useState<number | null>(null)
  const [dragOverItemIdx, setDragOverItemIdx] = useState<number | null>(null)

  const handleReorderItems = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return
    setFlyer((prev) => {
      const currentItems = [...(prev.items || [])]
      if (
        fromIndex < 0 ||
        fromIndex >= currentItems.length ||
        toIndex < 0 ||
        toIndex >= currentItems.length
      ) {
        return prev
      }
      const [moved] = currentItems.splice(fromIndex, 1)
      currentItems.splice(toIndex, 0, moved)
      return { ...prev, items: currentItems }
    })
  }

  // Definir um produto específico da lista como o Card em Destaque
  const handleSetItemAsFeatured = (indexToFeature: number) => {
    setFlyer((prev) => {
      const currentItems = [...(prev.items || [])]
      if (indexToFeature < 0 || indexToFeature >= currentItems.length) return prev

      const [chosen] = currentItems.splice(indexToFeature, 1)
      chosen.isFeatured = true

      const updated = [
        chosen,
        ...currentItems.map((it) => ({ ...it, isFeatured: false })),
      ]

      return {
        ...prev,
        hasFeaturedCard: true,
        items: updated,
      }
    })
  }

  // Atualizar configurações do Destaque (Template, tamanho, texto da faixa, cor, posição, escala, layout, tamanho da fonte)
  const handleUpdateFeaturedSettings = (updates: {
    featuredBannerText?: string
    featuredBgColor?: string
    featuredPosition?: 'left' | 'right'
    featuredTemplateType?: 'template_3d' | 'custom'
    featuredTemplateImage?: string
    featuredProductScale?: number
    featuredPriceLayout?: FeaturedPriceLayout
    featuredPriceScale?: number
    featuredCardSize?: FeaturedCardSize
    featuredTitleFontSize?: number
    featuredDuplicateImage?: boolean
  }) => {
    setFlyer((prev) => ({
      ...prev,
      ...updates,
    }))
  }

  // Abrir etapa de definição de preço para o produto selecionado
  const handleSelectProductForSlot = (prod: Product) => {
    setSelectedProductForPrice(prod)
    if (activeSlotIndex !== null && items[activeSlotIndex]?.price) {
      setPriceInput(items[activeSlotIndex].price)
    } else {
      setPriceInput('')
    }
  }

  // Fechar modal de produto e limpar estados
  const handleCloseProductModal = () => {
    setActiveSlotIndex(null)
    setIsAddingProduct(false)
    setSelectedProductForPrice(null)
    setPriceInput('')
  }

  // Confirmar inclusão do produto com o preço digitado
  const handleConfirmProductWithPrice = () => {
    if (!selectedProductForPrice) return
    const prod = selectedProductForPrice
    const finalPrice = priceInput.trim() ? priceInput.trim() : '0,00'

    if (activeSlotIndex !== null) {
      // Substituindo produto existente no card do encarte ativo
      setFlyer((prev) => {
        const updated = [...(prev.items || [])]
        if (updated[activeSlotIndex]) {
          updated[activeSlotIndex] = {
            ...updated[activeSlotIndex],
            productId: prod.id,
            name: prod.name,
            imageUrl: prod.imageUrl,
            price: finalPrice,
          }
        }
        return { ...prev, items: updated }
      })
      toast.success(`Card atualizado: "${prod.name}" por R$ ${finalPrice}!`)
      handleCloseProductModal()
      return
    }

    // Adicionando novo produto no encarte ativo se houver vaga
    if (items.length < maxItems) {
      setFlyer((prev) => ({
        ...prev,
        items: [
          ...(prev.items || []),
          {
            id: `item-${Date.now()}-${prod.id}`,
            productId: prod.id,
            name: prod.name,
            imageUrl: prod.imageUrl,
            price: finalPrice,
          },
        ],
      }))
      toast.success(`"${prod.name}" adicionado por R$ ${finalPrice}!`)
      handleCloseProductModal()
    } else {
      // Encarte atual cheio: cria novo encarte automaticamente e adiciona o produto lá!
      const newIndex = flyersList.length
      const baseTitle = (flyer.title || 'Ofertas da Semana').replace(/\s*-\s*Encarte\s*\d+/i, '').trim()
      const newFlyer: Flyer = {
        title: `${baseTitle} - Encarte ${newIndex + 1}`,
        format: flyer.format,
        marketName: flyer.marketName,
        validityText: flyer.validityText,
        serviceBadge: flyer.serviceBadge,
        whatsapp: flyer.whatsapp,
        businessHours: flyer.businessHours,
        address: flyer.address,
        themeId: selectedTheme?.id || flyer.themeId || null,
        customBackground: flyer.customBackground || selectedTheme?.backgroundImage || '',
        productCardStyle: flyer.productCardStyle,
        cardBgColor: flyer.cardBgColor,
        canvasBgColor: flyer.canvasBgColor,
        canvasBorderColor: flyer.canvasBorderColor,
        canvasBorderWidth: flyer.canvasBorderWidth,
        priceTagBgColor: flyer.priceTagBgColor,
        priceTagTextColor: flyer.priceTagTextColor,
        productTitleColor: flyer.productTitleColor,
        productTitleFontSize: flyer.productTitleFontSize,
        bgType: flyer.bgType,
        items: [
          {
            id: `item-${Date.now()}-${prod.id}`,
            productId: prod.id,
            name: prod.name,
            imageUrl: prod.imageUrl,
            price: finalPrice,
          },
        ],
        floatingTexts: flyer.floatingTexts ? [...flyer.floatingTexts] : [],
      }
      setFlyersList((prev) => [...prev, newFlyer])
      setActiveFlyerIndex(newIndex)
      handleCloseProductModal()
      toast.success(`"${prod.name}" adicionado ao novo Encarte #${newIndex + 1}!`)
    }
  }

  // Remover produto do encarte
  const handleRemoveItem = (index: number) => {
    setFlyer((prev) => ({
      ...prev,
      items: (prev.items || []).filter((_, i) => i !== index),
    }))
  }

  // Troca de Formato (Post Feed vs Story)
  const handleToggleFormat = (newFormat: 'POST_1080x1350' | 'STORY_1080x1920') => {
    if (flyer.format === newFormat) return
    const switchingToStory = newFormat === 'STORY_1080x1920'

    let nextTheme = selectedTheme
    let nextBackground = flyer.customBackground

    if (switchingToStory) {
      const storyTheme = themes.find((t) => t.name.toLowerCase().includes('story'))
      if (storyTheme && (!flyer.customBackground || flyer.customBackground === selectedTheme?.backgroundImage)) {
        nextTheme = storyTheme
        nextBackground = storyTheme.backgroundImage || storyTheme.headerImage || ''
      }
    } else {
      const postTheme = themes.find((t) => !t.name.toLowerCase().includes('story'))
      if (postTheme && (!flyer.customBackground || flyer.customBackground === selectedTheme?.backgroundImage)) {
        nextTheme = postTheme
        nextBackground = postTheme.backgroundImage || postTheme.headerImage || ''
      }
    }

    if (nextTheme && nextTheme !== selectedTheme) {
      setSelectedTheme(nextTheme)
    }

    setFlyer((prev) => ({
      ...prev,
      format: newFormat,
      themeId: nextTheme?.id || prev.themeId,
      customBackground: nextBackground,
      cardHeight: switchingToStory ? 315 : 230,
      cardsTopOffset: switchingToStory ? 550 : 480,
    }))

    if (switchingToStory) {
      setCardsTopOffset(550)
      setCardHeight(315)
      setCanvasScale(0.38)
    } else {
      setCardsTopOffset(480)
      setCardHeight(230)
      setCanvasScale(0.48)
    }
  }

  // Adicionar produto ao encarte (abre modal com produtos reais da API)
  const handleAddItem = () => {
    setIsAddingProduct(true)
    setActiveSlotIndex(null)
    setProductSearch('')
  }

  // Adicionar texto flutuante livre instantaneamente na tela
  const handleAddFloatingText = (presetText?: string, withShadow: boolean = false) => {
    const isStoryFormat = flyer.format === 'STORY_1080x1920'
    const newText: FloatingText = {
      id: `text-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      text: presetText || (flyer.validityText ? flyer.validityText : 'Ofertas da Semana'),
      x: 540,
      y: isStoryFormat ? 440 : 360,
      fontSize: isStoryFormat ? 52 : 42,
      color: '#ffffff',
      curvature: 0,
      hasShadow: withShadow,
    }
    setFlyer((prev) => ({
      ...prev,
      floatingTexts: [...(prev.floatingTexts || []), newText],
    }))
    setActiveFloatingTextId(newText.id)
    setActiveTab('texts')
  }

  // Atualizar propriedades do texto flutuante
  const handleUpdateFloatingText = (id: string, updates: Partial<FloatingText>) => {
    setFlyer((prev) => ({
      ...prev,
      floatingTexts: (prev.floatingTexts || []).map((t) => (t.id === id ? { ...t, ...updates } : t)),
    }))
  }

  // Remover texto flutuante
  const handleRemoveFloatingText = (id: string) => {
    setFlyer((prev) => ({
      ...prev,
      floatingTexts: (prev.floatingTexts || []).filter((t) => t.id !== id),
    }))
    if (activeFloatingTextId === id) setActiveFloatingTextId(null)
  }

  // Salvar a campanha/carrossel como um grupo único no backend AdonisJS
  const handleSave = async () => {
    try {
      setIsSaving(true)
      const primarySlide = flyersList[0] || flyer
      const finalTitle = (flyer.title || primarySlide.title || 'Ofertas da Semana').trim()

      const currentFlyerData = {
        ...flyer,
        title: finalTitle,
        cardHeight,
        cardsTopOffset,
      }

      // 1. Sincroniza todas as lâminas do carrossel garantindo dados atuais da lâmina ativa
      const defaultPriceTagColor =
        flyer.priceTagBgColor ||
        primarySlide.priceTagBgColor ||
        selectedTheme?.secondaryColor ||
        '#d51100'

      const defaultPriceTagTextColor =
        flyer.priceTagTextColor ||
        primarySlide.priceTagTextColor ||
        '#ffffff'

      const defaultProductTitleColor =
        flyer.productTitleColor ||
        primarySlide.productTitleColor ||
        '#020617'

      const defaultCardBgColor =
        flyer.cardBgColor ||
        primarySlide.cardBgColor ||
        '#ffffff'

      const defaultCanvasBgColor =
        flyer.canvasBgColor ||
        primarySlide.canvasBgColor ||
        '#ffffff'

      const preparedSlides: Flyer[] = flyersList.map((f, idx) => {
        const source = idx === activeFlyerIndex ? { ...f, ...currentFlyerData } : f

        const fHeight =
          idx === activeFlyerIndex
            ? cardHeight
            : typeof source.cardHeight === 'number' && source.cardHeight > 0
            ? source.cardHeight
            : source.format === 'STORY_1080x1920'
            ? 315
            : 230

        const fOffset =
          idx === activeFlyerIndex
            ? cardsTopOffset
            : typeof source.cardsTopOffset === 'number' && source.cardsTopOffset > 0
            ? source.cardsTopOffset
            : source.format === 'STORY_1080x1920'
            ? 550
            : 480

        const fSerializedValidity =
          source.floatingTexts && source.floatingTexts.length > 0
            ? JSON.stringify(source.floatingTexts)
            : source.validityText || ''

        const fPriceTagBg = source.priceTagBgColor || defaultPriceTagColor
        const fPriceTagText = source.priceTagTextColor || defaultPriceTagTextColor
        const fProductTitle = source.productTitleColor || defaultProductTitleColor
        const fCardBg = source.cardBgColor || defaultCardBgColor
        const fCanvasBg = source.canvasBgColor || defaultCanvasBgColor

        const fBadge = JSON.stringify({
          hasFeaturedCard: Boolean(source.hasFeaturedCard || (Array.isArray(source.items) && source.items.some((it) => it.isFeatured))),
          featuredCardSize: source.featuredCardSize || '2x3',
          featuredPosition: source.featuredPosition || 'left',
          featuredTemplateType: source.featuredTemplateType || 'template_3d',
          featuredTemplateImage: source.featuredTemplateImage || '/templates/card-imperdivel.png',
          featuredProductScale: source.featuredProductScale || 1.48,
          featuredDuplicateImage: Boolean(source.featuredDuplicateImage),
          featuredPriceLayout: source.featuredPriceLayout || 'side',
          featuredPriceScale: source.featuredPriceScale || 1,
          featuredBannerText: source.featuredBannerText || 'IMPERDÍVEL',
          featuredBgColor: source.featuredBgColor || '#fec226',
          cardHeight: fHeight,
          cardsTopOffset: fOffset,
          gridFormat: source.gridFormat || 'auto',
          gridCols: source.gridCols,
          gridRows: source.gridRows,
          productCardStyle: source.productCardStyle || 'card',
          cardBgColor: fCardBg,
          bgType: source.bgType || 'image',
          canvasBgColor: fCanvasBg,
          canvasBorderColor: source.canvasBorderColor && source.canvasBorderColor !== '#b91c1c' && source.canvasBorderColor !== '#c91818' ? source.canvasBorderColor : 'transparent',
          canvasBorderWidth: typeof source.canvasBorderWidth === 'number' && source.canvasBorderColor && source.canvasBorderColor !== '#b91c1c' && source.canvasBorderColor !== '#c91818' ? source.canvasBorderWidth : 0,
          priceTagBgColor: fPriceTagBg,
          priceTagTextColor: fPriceTagText,
          productTitleColor: fProductTitle,
          productTitleFontSize: source.productTitleFontSize,
          featuredTitleFontSize: source.featuredTitleFontSize,
          regularProductScale: source.regularProductScale || 1.25,
        })

        return {
          ...source,
          title: idx === 0 ? finalTitle : (source.title || `${finalTitle} - Lâmina ${idx + 1}`),
          cardHeight: fHeight,
          cardsTopOffset: fOffset,
          cardBgColor: fCardBg,
          canvasBgColor: fCanvasBg,
          priceTagBgColor: fPriceTagBg,
          priceTagTextColor: fPriceTagText,
          productTitleColor: fProductTitle,
          featuredTitleFontSize: source.featuredTitleFontSize,
          featuredPriceScale: source.featuredPriceScale || 1,
          serviceBadge: fBadge,
          validityText: fSerializedValidity,
        }
      })

      const primary = preparedSlides[0] || flyer
      const isMultiSlide = preparedSlides.length > 1

      // Coleta todos os itens de todas as lâminas
      const allCombinedItems: FlyerItem[] = []
      preparedSlides.forEach((slide) => {
        if (Array.isArray(slide.items)) {
          allCombinedItems.push(...slide.items)
        }
      })

      // Badge unificado com todos os dados do grupo/carrossel
      const groupBadge = JSON.stringify({
        isGroup: isMultiSlide,
        isCarousel: isMultiSlide,
        totalSlides: preparedSlides.length,
        slides: preparedSlides,
        hasFeaturedCard: Boolean(primary.hasFeaturedCard || (Array.isArray(primary.items) && primary.items.some((it) => it.isFeatured))),
        featuredCardSize: primary.featuredCardSize || '2x3',
        featuredPosition: primary.featuredPosition || 'left',
        featuredTemplateType: primary.featuredTemplateType || 'template_3d',
        featuredTemplateImage: primary.featuredTemplateImage || '/templates/card-imperdivel.png',
        featuredProductScale: primary.featuredProductScale || 1.48,
        featuredDuplicateImage: Boolean(primary.featuredDuplicateImage),
        featuredPriceLayout: primary.featuredPriceLayout || 'side',
        featuredPriceScale: primary.featuredPriceScale || 1,
        featuredBannerText: primary.featuredBannerText || 'IMPERDÍVEL',
        featuredBgColor: primary.featuredBgColor || '#fec226',
        cardHeight: primary.cardHeight || cardHeight,
        cardsTopOffset: primary.cardsTopOffset || cardsTopOffset,
        gridFormat: primary.gridFormat || 'auto',
        gridCols: primary.gridCols,
        gridRows: primary.gridRows,
        gridAlignment: primary.gridAlignment || 'center',
        productCardStyle: primary.productCardStyle || 'card',
        cardBgColor: primary.cardBgColor || defaultCardBgColor,
        bgType: primary.bgType || 'image',
        canvasBgColor: primary.canvasBgColor || defaultCanvasBgColor,
        canvasBorderColor: primary.canvasBorderColor && primary.canvasBorderColor !== '#b91c1c' && primary.canvasBorderColor !== '#c91818' ? primary.canvasBorderColor : 'transparent',
        canvasBorderWidth: typeof primary.canvasBorderWidth === 'number' && primary.canvasBorderColor && primary.canvasBorderColor !== '#b91c1c' && primary.canvasBorderColor !== '#c91818' ? primary.canvasBorderWidth : 0,
        priceTagBgColor: primary.priceTagBgColor || defaultPriceTagColor,
        priceTagTextColor: primary.priceTagTextColor || defaultPriceTagTextColor,
        productTitleColor: primary.productTitleColor || defaultProductTitleColor,
        productTitleFontSize: primary.productTitleFontSize,
        featuredTitleFontSize: primary.featuredTitleFontSize,
        regularProductScale: primary.regularProductScale || 1.25,
      })

      const payload: Partial<Flyer> = {
        title: finalTitle,
        format: flyer.format || primary.format,
        themeId: selectedTheme?.id || flyer.themeId || primary.themeId || null,
        marketName: flyer.marketName || primary.marketName,
        validityText: flyer.validityText || primary.validityText,
        customBackground: flyer.customBackground || primary.customBackground,
        customHeaderImage: flyer.customHeaderImage || primary.customHeaderImage,
        whatsapp: flyer.whatsapp || primary.whatsapp,
        businessHours: flyer.businessHours || primary.businessHours,
        address: flyer.address || primary.address,
        items: allCombinedItems,
        serviceBadge: groupBadge,
      }

      let savedRecord: Flyer
      const existingId = primary.id || flyersList.find((f) => typeof f.id === 'number')?.id

      if (existingId && typeof existingId === 'number') {
        savedRecord = await flyerService.update(existingId, payload)
      } else {
        savedRecord = await flyerService.create(payload)
      }

      // Propaga o ID gerado para a lâmina principal e preserva o título
      const updatedSlides = preparedSlides.map((s, idx) => ({
        ...s,
        id: idx === 0 ? savedRecord.id : s.id,
        title: idx === 0 ? finalTitle : s.title,
      }))

      setFlyersList(updatedSlides)
      try {
        localStorage.removeItem(draftStorageKeyRef.current)
        localStorage.removeItem(`${DRAFT_STORAGE_PREFIX}new`)
      } catch {}
      if (savedRecord?.id) {
        draftStorageKeyRef.current = `${DRAFT_STORAGE_PREFIX}${savedRecord.id}`
      }
      setDraftSavedAt(null)
      setPendingDraft(null)
      setSaveSuccess(true)
      setTimeout(() => setSaveSuccess(false), 3000)
      toast.success(
        isMultiSlide
          ? `Carrossel "${finalTitle}" salvo com sucesso (${preparedSlides.length} lâminas)!`
          : `Encarte "${finalTitle}" salvo com sucesso!`
      )
      if (onFlyerSaved) onFlyerSaved()
    } catch (err) {
      console.error('Erro ao salvar encartes na API', err)
      toast.error('Erro ao salvar encartes no banco de dados.')
    } finally {
      setIsSaving(false)
    }
  }

  // Exportar Imagem do Encarte Ativo em Altíssima Resolução (Super-Sampling 2x / 3x)
  const handleExportPng = async (forcedScale?: number) => {
    if (!canvasRef.current) return

    try {
      setIsExporting(true)

      // 1. Aguarda todas as fontes web carregarem completamente para evitar fallback
      if (document.fonts) {
        await document.fonts.ready
      }

      // 2. Aguarda decodificação de todas as imagens presentes no elemento para evitar desfoque
      const imgElements = canvasRef.current.querySelectorAll('img')
      await Promise.all(
        Array.from(imgElements).map((img) => {
          if (img.complete) return Promise.resolve()
          return img.decode().catch(() => Promise.resolve())
        })
      )

      const scaleFactor =
        forcedScale || (exportQuality === '3x' ? 3 : exportQuality === '1x' ? 1 : 2)
      const baseWidth = 1080
      const baseHeight = isStory ? 1920 : 1350
      const finalWidth = baseWidth * scaleFactor
      const finalHeight = baseHeight * scaleFactor

      const dataUrl = await toPng(canvasRef.current, {
        pixelRatio: scaleFactor,
        width: baseWidth,
        height: baseHeight,
        style: {
          transform: 'none',
          transformOrigin: 'top left',
          margin: '0',
        },
        cacheBust: true,
        quality: 1,
        skipAutoScale: true,
        filter: (node) => !(node instanceof HTMLElement && node.classList.contains('no-export')),
      })

      const link = document.createElement('a')
      const safeTitle = (flyer.title || `encarte_${activeFlyerIndex + 1}`)
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .toLowerCase()
      const qualityTag = scaleFactor === 3 ? '4K_MAX' : scaleFactor === 2 ? 'ULTRA_HD' : 'HD'
      link.download = `${safeTitle}_${finalWidth}x${finalHeight}_${qualityTag}.png`
      link.href = dataUrl
      link.click()
      toast.success('Imagem exportada com sucesso!')
    } catch (err) {
      console.error('Erro na exportação de alta resolução', err)
      toast.error('Ocorreu um erro ao exportar a imagem. Tente novamente.')
    } finally {
      setIsExporting(false)
    }
  }

  // Exportar todos os encartes sequencialmente em Alta Resolução
  const handleExportAllFlyers = async () => {
    if (flyersList.length <= 1) {
      await handleExportPng()
      return
    }

    try {
      setIsExporting(true)
      const originalIndex = activeFlyerIndex
      const originalMode = canvasViewMode

      setCanvasViewMode('single')

      for (let i = 0; i < flyersList.length; i++) {
        setActiveFlyerIndex(i)
        // Pausa para renderização do React
        await new Promise((r) => setTimeout(r, 450))

        if (canvasRef.current) {
          if (document.fonts) await document.fonts.ready
          const imgElements = canvasRef.current.querySelectorAll('img')
          await Promise.all(
            Array.from(imgElements).map((img) => (img.complete ? Promise.resolve() : img.decode().catch(() => Promise.resolve())))
          )

          const scaleFactor = exportQuality === '3x' ? 3 : exportQuality === '1x' ? 1 : 2
          const currentFlyer = flyersList[i]
          const isCurrentStory = currentFlyer.format === 'STORY_1080x1920'
          const baseWidth = 1080
          const baseHeight = isCurrentStory ? 1920 : 1350
          const finalWidth = baseWidth * scaleFactor
          const finalHeight = baseHeight * scaleFactor

          const dataUrl = await toPng(canvasRef.current, {
            pixelRatio: scaleFactor,
            width: baseWidth,
            height: baseHeight,
            style: {
              transform: 'none',
              transformOrigin: 'top left',
              margin: '0',
            },
            cacheBust: true,
            quality: 1,
            skipAutoScale: true,
            filter: (node) => !(node instanceof HTMLElement && node.classList.contains('no-export')),
          })

          const link = document.createElement('a')
          const safeTitle = (currentFlyer.title || `encarte_${i + 1}`)
            .replace(/[^a-zA-Z0-9_-]/g, '_')
            .toLowerCase()
          const qualityTag = scaleFactor === 3 ? '4K_MAX' : scaleFactor === 2 ? 'ULTRA_HD' : 'HD'
          link.download = `${safeTitle}_${finalWidth}x${finalHeight}_${qualityTag}.png`
          link.href = dataUrl
          link.click()

          await new Promise((r) => setTimeout(r, 350))
        }
      }

      setActiveFlyerIndex(originalIndex)
      setCanvasViewMode(originalMode)
      toast.success(`Todos os ${flyersList.length} encartes foram baixados com sucesso!`)
    } catch (err) {
      console.error('Erro ao exportar lote de encartes', err)
      toast.error('Erro ao exportar lote de encartes.')
    } finally {
      setIsExporting(false)
    }
  }

  // Troca de Capa no Select
  const handleThemeSelectChange = (themeId: number) => {
    const found = themes.find((t) => t.id === themeId)
    if (found) {
      setSelectedTheme(found)
      setFlyer((prev) => ({
        ...prev,
        themeId: found.id,
        customBackground: found.backgroundImage || found.headerImage || prev.customBackground,
      }))
    }
  }

  // Upload rápido de imagem de fundo personalizada
  // Upload rápido de imagem de fundo personalizada
  const processCustomBgFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.warning('Por favor, selecione um arquivo de imagem válido.')
      return
    }

    try {
      toast.info('Carregando imagem de capa...')
      const res = await uploadService.uploadFile(file)
      const url = res.url.startsWith('http') ? res.url : `http://localhost:3333${res.url}`
      setFlyer((prev) => ({ ...prev, customBackground: url }))
      toast.success('Capa atualizada com sucesso!')
    } catch (err) {
      const reader = new FileReader()
      reader.onload = () => {
        setFlyer((prev) => ({ ...prev, customBackground: reader.result as string }))
        toast.info('Capa carregada localmente.')
      }
      reader.readAsDataURL(file)
    }
  }

  const handleCustomBgUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    await processCustomBgFile(file)
    e.target.value = ''
  }

  if (isLoadingApi) {
    return (
      <div className="flex flex-col items-center justify-center p-20 bg-slate-900/60 rounded-3xl border border-slate-800 text-slate-400 gap-3">
        <RefreshCw className="w-8 h-8 text-orange-500 animate-spin" />
        <span className="text-sm font-bold text-slate-300">Carregando dados da API...</span>
      </div>
    )
  }

  return (
    <div className="relative">
      <div className="flex flex-col xl:flex-row gap-3 items-start relative w-full">
        {/* ========================================================
            PAINEL LATERAL ESQUERDO (MINIMALISTA & COMPACTO)
            ======================================================== */}
        <div className="w-full xl:w-[470px] 2xl:w-[510px] shrink-0 xl:sticky xl:top-16 z-30 bg-slate-900/90 border border-slate-800 rounded-2xl p-2.5 backdrop-blur space-y-2.5 max-h-[calc(100vh-84px)] overflow-y-auto scrollbar-thin">
          
          {/* Seletor das 4 Abas em Linha Única */}
          <div className="grid grid-cols-4 p-0.5 bg-slate-950 rounded-xl border border-slate-800 text-[11px] font-bold relative">
            {[
              { id: 'items', label: `Produtos (${items.length})`, icon: ShoppingBag },
              { id: 'cover', label: 'Capa', icon: ImageIcon },
              { id: 'texts', label: `Textos (${floatingTexts.length})`, icon: Type },
              { id: 'theme', label: 'Cores', icon: Palette },
            ].map((tabItem) => {
              const isActive = activeTab === tabItem.id
              const Icon = tabItem.icon

              return (
                <button
                  key={tabItem.id}
                  type="button"
                  onClick={() => setActiveTab(tabItem.id as typeof activeTab)}
                  className={`relative py-1.5 px-1 rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer z-10 whitespace-nowrap ${
                    isActive ? 'text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="activeEditorSidebarTab"
                      transition={{ type: 'spring', damping: 26, stiffness: 380 }}
                      className="absolute inset-0 bg-orange-600 rounded-lg z-0"
                    />
                  )}
                  <Icon className="w-3.5 h-3.5 relative z-10 shrink-0" />
                  <span className="text-[10.5px] relative z-10 truncate">{tabItem.label}</span>
                </button>
              )
            })}
          </div>

          {/* ========================================================
              ABA 1: PRODUTOS & PREÇOS
              ======================================================== */}
          {activeTab === 'items' && (
            <div className="space-y-2.5">
              {/* SELETOR DE ESTILO DOS PRODUTOS (COMPACTO) */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                    <LayoutTemplate className="w-3.5 h-3.5 text-orange-400" />
                    Estilo dos Produtos
                  </span>
                </div>

                {/* Alternador Com Cards vs Sem Cards */}
                <div className="grid grid-cols-2 gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleToggleProductCardStyle('card')}
                    className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      (flyer.productCardStyle || 'card') === 'card'
                        ? 'bg-orange-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Square className="w-3 h-3" />
                    <span>Com Cards</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleProductCardStyle('none')}
                    className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      flyer.productCardStyle === 'none'
                        ? 'bg-orange-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Sem Cards</span>
                  </button>
                </div>

                {/* Configurações de Cores e Fundo para Modo Sem Cards / Apenas Fundo */}
                {flyer.productCardStyle === 'none' && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="pt-2 border-t border-slate-800 space-y-3 text-xs"
                  >
                    {/* Cor do Plano de Fundo */}
                    <div className="bg-slate-950/80 rounded-xl p-2.5 border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                          <Palette className="w-3.5 h-3.5 text-orange-400" />
                          <span>Cor do Plano de Fundo</span>
                        </label>
                        <span className="font-mono text-[10px] text-amber-300 font-bold">
                          {flyer.canvasBgColor || '#ffffff'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {[
                          { color: '#ffffff', label: 'Branco Clássico' },
                          { color: '#fef08a', label: 'Amarelo Oferta' },
                          { color: '#fef9c3', label: 'Creme' },
                          { color: '#fee2e2', label: 'Vermelho Claro' },
                          { color: '#991b1b', label: 'Vermelho Intenso' },
                          { color: '#0f172a', label: 'Escuro / Black' },
                        ].map((c) => (
                          <button
                            key={c.color}
                            type="button"
                            onClick={() => handleUpdateFlyerCardSettings({ canvasBgColor: c.color, bgType: 'color' })}
                            style={{ backgroundColor: c.color }}
                            className={`w-6 h-6 rounded-lg border transition-all cursor-pointer ${
                              (flyer.canvasBgColor || '#ffffff') === c.color
                                ? 'scale-110 ring-2 ring-orange-400 ring-offset-1 ring-offset-slate-900 border-white shadow-md'
                                : 'border-white/30 hover:scale-105 opacity-80 hover:opacity-100'
                            }`}
                            title={c.label}
                          />
                        ))}
                        <div className="flex items-center gap-1 pl-1 border-l border-slate-700">
                          <input
                            type="color"
                            value={flyer.canvasBgColor || '#ffffff'}
                            onChange={(e) => handleUpdateFlyerCardSettings({ canvasBgColor: e.target.value, bgType: 'color' })}
                            className="w-6 h-6 rounded-lg cursor-pointer bg-transparent border-0 p-0"
                            title="Escolher cor personalizada"
                          />
                          <span className="text-[10px] text-slate-400">Personalizar</span>
                        </div>
                      </div>
                    </div>

                    {/* Moldura / Borda Externa do Encarte */}
                    <div className="bg-slate-950/80 rounded-xl p-2.5 border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-slate-300">
                          Moldura / Borda Externa
                        </label>
                        <span className="text-[10px] text-slate-400">
                          {(flyer.canvasBorderWidth ?? 14) > 0 ? `${flyer.canvasBorderWidth ?? 14}px` : 'Sem Borda'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleUpdateFlyerCardSettings({ canvasBorderWidth: 14, canvasBorderColor: '#c91818' })}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer flex items-center gap-1 ${
                            (flyer.canvasBorderWidth ?? 14) > 0 && (flyer.canvasBorderColor || '#c91818') === '#c91818'
                              ? 'bg-red-600/30 border-red-500 text-red-300'
                              : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                          }`}
                        >
                          <span className="w-2.5 h-2.5 rounded-full bg-[#c91818]" />
                          <span>Vermelha (Foto)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleUpdateFlyerCardSettings({ canvasBorderWidth: 14, canvasBorderColor: '#ca8a04' })}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer flex items-center gap-1 ${
                            (flyer.canvasBorderWidth ?? 14) > 0 && flyer.canvasBorderColor === '#ca8a04'
                              ? 'bg-amber-600/30 border-amber-500 text-amber-300'
                              : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                          }`}
                        >
                          <span className="w-2.5 h-2.5 rounded-full bg-[#ca8a04]" />
                          <span>Dourada</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleUpdateFlyerCardSettings({ canvasBorderWidth: 0 })}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                            (flyer.canvasBorderWidth ?? 14) === 0
                              ? 'bg-orange-500/30 border-orange-500 text-orange-300'
                              : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                          }`}
                        >
                          Sem Borda
                        </button>

                        <div className="flex items-center gap-1 pl-1 border-l border-slate-700">
                          <input
                            type="color"
                            value={flyer.canvasBorderColor || '#c91818'}
                            onChange={(e) => handleUpdateFlyerCardSettings({ canvasBorderColor: e.target.value, canvasBorderWidth: 14 })}
                            className="w-6 h-6 rounded-lg cursor-pointer bg-transparent border-0 p-0"
                            title="Cor personalizada da borda"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Cores da Etiqueta de Preço e Textos */}
                    <div className="bg-slate-950/80 rounded-xl p-2.5 border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-slate-300">
                          Etiqueta de Preço & Textos
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {/* Cor do Fundo da Etiqueta */}
                        <div className="space-y-1">
                          <span className="text-[10px] text-slate-400">Fundo da Tag</span>
                          <div className="flex items-center gap-1.5">
                            {[
                              { color: '#800000', label: 'Bordô / Vinho' },
                              { color: '#dc2626', label: 'Vermelho' },
                              { color: '#1e40af', label: 'Azul' },
                              { color: '#0f172a', label: 'Preto' },
                            ].map((c) => (
                              <button
                                key={c.color}
                                type="button"
                                onClick={() => handleUpdateFlyerCardSettings({ priceTagBgColor: c.color })}
                                style={{ backgroundColor: c.color }}
                                className={`w-5 h-5 rounded-md border transition-all cursor-pointer ${
                                  (flyer.priceTagBgColor || '#800000') === c.color
                                    ? 'scale-110 ring-2 ring-orange-400 border-white'
                                    : 'border-white/20 opacity-80'
                                }`}
                                title={c.label}
                              />
                            ))}
                            <input
                              type="color"
                              value={flyer.priceTagBgColor || '#800000'}
                              onChange={(e) => handleUpdateFlyerCardSettings({ priceTagBgColor: e.target.value })}
                              className="w-5 h-5 rounded-md cursor-pointer bg-transparent border-0 p-0"
                              title="Cor da etiqueta"
                            />
                          </div>
                        </div>

                        {/* Cor do Texto do Preço */}
                        <div className="space-y-1">
                          <span className="text-[10px] text-slate-400">Cor do Preço</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleUpdateFlyerCardSettings({ priceTagTextColor: '#fde047' })}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                (flyer.priceTagTextColor || '#fde047') === '#fde047'
                                  ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                                  : 'bg-slate-900 border-slate-700 text-slate-400'
                              }`}
                            >
                              Amarelo
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateFlyerCardSettings({ priceTagTextColor: '#ffffff' })}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                flyer.priceTagTextColor === '#ffffff'
                                  ? 'bg-white/20 border-white text-white'
                                  : 'bg-slate-900 border-slate-700 text-slate-400'
                              }`}
                            >
                              Branco
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Cor do Nome do Produto */}
                      <div className="flex items-center justify-between pt-1 border-t border-slate-800">
                        <span className="text-[10px] text-slate-400">Cor do Nome do Produto:</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleUpdateFlyerCardSettings({ productTitleColor: '#000000' })}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                              (flyer.productTitleColor || '#000000') === '#000000'
                                ? 'bg-slate-800 border-white text-white'
                                : 'bg-slate-900 border-slate-700 text-slate-400'
                            }`}
                          >
                            Preto
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateFlyerCardSettings({ productTitleColor: '#ffffff' })}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                              flyer.productTitleColor === '#ffffff'
                                ? 'bg-white/20 border-white text-white'
                                : 'bg-slate-900 border-slate-700 text-slate-400'
                            }`}
                          >
                            Branco
                          </button>
                          <input
                            type="color"
                            value={flyer.productTitleColor || '#000000'}
                            onChange={(e) => handleUpdateFlyerCardSettings({ productTitleColor: e.target.value })}
                            className="w-5 h-5 rounded-md cursor-pointer bg-transparent border-0 p-0"
                            title="Cor personalizada do título"
                          />
                        </div>
                      </div>

                      {/* Tamanho da Fonte do Nome do Produto (Preencher Espaço / 2 Linhas) */}
                      <div className="pt-2 border-t border-slate-800 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-300 font-bold flex items-center gap-1">
                            <span>Tamanho do Nome</span>
                            <span className="text-[10px] text-slate-500 font-normal">(Preenche em 2 linhas)</span>
                          </span>
                          <span className="font-mono text-amber-300 font-bold bg-slate-900 px-1.5 py-0.5 rounded text-[10px]">
                            {flyer.productTitleFontSize || 25}px
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min="18"
                            max="34"
                            value={flyer.productTitleFontSize || 25}
                            onChange={(e) =>
                              handleUpdateFlyerCardSettings({ productTitleFontSize: Number(e.target.value) })
                            }
                            className="w-full accent-orange-500 cursor-pointer h-1.5 bg-slate-900 rounded"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          {[
                            { label: 'Normal', size: 21 },
                            { label: 'Grande (2 Linhas)', size: 25 },
                            { label: 'Extra Grande', size: 28 },
                            { label: 'Gigante', size: 32 },
                          ].map((btn) => (
                            <button
                              key={btn.size}
                              type="button"
                              onClick={() => handleUpdateFlyerCardSettings({ productTitleFontSize: btn.size })}
                              className={`flex-1 py-1 rounded text-[10px] font-bold border transition cursor-pointer ${
                                (flyer.productTitleFontSize || 25) === btn.size
                                  ? 'bg-orange-500/20 border-orange-500 text-orange-300 font-black'
                                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                              }`}
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Botão de Ajuste Rápido de Espaçamento */}
                    {cardsTopOffset > 180 && (
                      <div className="p-2.5 bg-orange-500/10 border border-orange-500/30 rounded-xl flex items-center justify-between gap-2">
                        <div className="text-[11px] text-orange-200">
                          O encarte está com margem superior de <b>{cardsTopOffset}px</b>. Deseja otimizar para preencher a folha?
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setCardsTopOffset(75)
                            handleUpdateFlyerCardSettings({ cardsTopOffset: 75 })
                          }}
                          className="px-2.5 py-1 bg-orange-500 hover:bg-orange-600 text-slate-950 font-black rounded-lg text-[10px] shrink-0 cursor-pointer shadow"
                        >
                          Ajustar Margem (75px)
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* Se estiver no modo COM CARDS: Opção de Cor de Fundo dos Cards */}
                {(flyer.productCardStyle || 'card') === 'card' && (
                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <span className="text-[11px] font-semibold text-slate-400">
                      Fundo dos cards:
                    </span>
                    <div className="flex items-center gap-1.5">
                      {[
                        { color: '#ffffff', label: 'Branco' },
                        { color: '#fef9c3', label: 'Creme' },
                        { color: '#f1f5f9', label: 'Cinza Claro' },
                      ].map((c) => (
                        <button
                          key={c.color}
                          type="button"
                          onClick={() => handleUpdateFlyerCardSettings({ cardBgColor: c.color })}
                          style={{ backgroundColor: c.color }}
                          className={`w-5 h-5 rounded-md border transition-all cursor-pointer ${
                            (flyer.cardBgColor || '#ffffff') === c.color
                              ? 'scale-110 ring-2 ring-orange-400 border-white'
                              : 'border-white/20 opacity-80'
                          }`}
                          title={c.label}
                        />
                      ))}
                      <input
                        type="color"
                        value={flyer.cardBgColor || '#ffffff'}
                        onChange={(e) => handleUpdateFlyerCardSettings({ cardBgColor: e.target.value })}
                        className="w-5 h-5 rounded-md cursor-pointer bg-transparent border-0 p-0"
                        title="Cor do card"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* ========================================================
                  CONFIGURADOR DO CARD EM DESTAQUE (2x3) - OPCIONAL
                  ======================================================== */}
              <div className="bg-slate-950/70 border border-amber-500/30 rounded-xl p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
                    <div>
                      <h4 className="text-[11px] font-bold text-white flex items-center gap-1.5">
                        Card em Destaque ({flyer.featuredCardSize || '2x3'})
                      </h4>
                      <p className="text-[10px] text-slate-400">
                        {(flyer.featuredCardSize || '2x3') === '2_cards'
                          ? 'Somente 2 Cards em Destaque • 2 super ofertas'
                          : (flyer.featuredCardSize || '2x3') === '1x3'
                          ? 'Coluna Inteira (1 col. × 3 lin.) • 7 produtos no encarte'
                          : (flyer.featuredCardSize || '2x3') === '1x2'
                          ? 'Médio (1 col. × 2 lin.) • 8 produtos no encarte'
                          : (flyer.featuredCardSize || '2x3') === '2x1'
                          ? 'Largo (2 col. × 1 lin.) • 8 produtos no encarte'
                          : (flyer.featuredCardSize || '2x3') === '2x2'
                          ? 'Grande (2 col. × 2 lin.) • 6 produtos no encarte'
                          : (flyer.featuredCardSize || '2x3') === '1x1'
                          ? 'Compacto (1 col. × 1 lin.) • 9 produtos no encarte'
                          : 'Gigante (2 col. × 3 lin.) • 4 produtos no encarte'}
                      </p>
                    </div>
                  </div>

                  {/* Switch Ativar/Desativar */}
                  <button
                    type="button"
                    onClick={handleToggleFeaturedCard}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      hasFeatured ? 'bg-amber-500' : 'bg-slate-700'
                    }`}
                    title={hasFeatured ? 'Desativar layout com card em destaque' : 'Ativar layout com card em destaque'}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        hasFeatured ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Painel de Customização quando o Destaque está ativo */}
                {hasFeatured && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="pt-2.5 border-t border-amber-500/25 space-y-3 text-xs"
                  >
                    {/* Seletor Visual de Qual Produto fica no Card em Destaque */}
                    <div className="bg-slate-900/95 rounded-xl p-2.5 border border-amber-500/35 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[10px] font-bold uppercase text-amber-300 flex items-center gap-1">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          <span>Produto em Destaque</span>
                        </label>
                        <span className="text-[10px] text-slate-400">
                          Clique no item para destacar
                        </span>
                      </div>

                      {items.length === 0 ? (
                        <div className="text-[11px] text-slate-400 bg-slate-950/70 border border-dashed border-slate-700 rounded-lg p-2.5 text-center">
                          Adicione produtos abaixo para escolher qual ficará em destaque.
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-1.5 max-h-[168px] overflow-y-auto pr-0.5">
                          {items.map((it, idx) => {
                            const isCurrentFeatured =
                              it.isFeatured || (idx === 0 && !items.some((x) => x.isFeatured))
                            return (
                              <button
                                key={it.id || `feat-pick-${idx}`}
                                type="button"
                                onClick={() => handleSetItemAsFeatured(idx)}
                                className={`flex items-center gap-1.5 p-1.5 rounded-lg border text-left transition cursor-pointer ${
                                  isCurrentFeatured
                                    ? 'bg-amber-500/20 border-amber-400 ring-1 ring-amber-400/50 shadow'
                                    : 'bg-slate-950/80 border-slate-800 hover:border-amber-500/60 hover:bg-slate-800/80'
                                }`}
                                title={
                                  isCurrentFeatured
                                    ? 'Produto atual no Card em Destaque'
                                    : `Colocar "${it.name}" como Card em Destaque`
                                }
                              >
                                <div className="w-8 h-8 rounded-md bg-slate-900 border border-slate-800 flex items-center justify-center p-0.5 shrink-0 relative">
                                  {it.imageUrl ? (
                                    <img
                                      src={it.imageUrl}
                                      alt={it.name}
                                      crossOrigin="anonymous"
                                      className="max-w-full max-h-full object-contain"
                                    />
                                  ) : (
                                    <ShoppingBag className="w-3.5 h-3.5 text-slate-600" />
                                  )}
                                  {isCurrentFeatured && (
                                    <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow">
                                      <Star className="w-2 h-2 fill-slate-950" />
                                    </span>
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div
                                    className={`text-[10.5px] font-bold truncate leading-tight ${
                                      isCurrentFeatured ? 'text-amber-200' : 'text-slate-200'
                                    }`}
                                  >
                                    {it.name || `Produto #${idx + 1}`}
                                  </div>
                                  <div className="text-[9.5px] font-bold text-slate-400 flex items-center justify-between gap-1 mt-0.5">
                                    <span className="text-amber-300/90">R$ {it.price || '0,00'}</span>
                                    {isCurrentFeatured && (
                                      <span className="text-[8.5px] uppercase text-amber-300 font-black">
                                        Ativo
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    {/* Seletor de Tamanho / Formato do Card em Destaque (Aumentar / Diminuir) */}
                    <div className="bg-slate-900/95 rounded-xl p-2.5 border border-slate-700/80 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-[10px] font-bold uppercase text-slate-300">
                          Tamanho do Card em Destaque
                        </label>
                        <span className="text-[10px] font-bold text-amber-400">
                          {(flyer.featuredCardSize || '2x3') === '2_cards'
                            ? 'Somente 2 Destaques (2 produtos)'
                            : (flyer.featuredCardSize || '2x3') === '1x3'
                            ? '1×3 Coluna Inteira (7 produtos)'
                            : (flyer.featuredCardSize || '2x3') === '1x2'
                            ? '1×2 Médio (8 produtos)'
                            : (flyer.featuredCardSize || '2x3') === '2x1'
                            ? '2×1 Largo (8 produtos)'
                            : (flyer.featuredCardSize || '2x3') === '2x2'
                            ? '2×2 Grande (6 produtos)'
                            : (flyer.featuredCardSize || '2x3') === '1x1'
                            ? '1×1 Compacto (9 produtos)'
                            : '2×3 Gigante (4 produtos)'}
                        </span>
                      </div>

                      {/* Botões Rápidos de Aumentar / Diminuir */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const order: FeaturedCardSize[] = ['1x1', '1x2', '1x3', '2x1', '2x2', '2x3', '2_cards']
                            const curIdx = order.indexOf(flyer.featuredCardSize || '2x3')
                            if (curIdx > 0) {
                              handleUpdateFeaturedSettings({ featuredCardSize: order[curIdx - 1] })
                            }
                          }}
                          disabled={(flyer.featuredCardSize || '2x3') === '1x1'}
                          className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition border ${
                            (flyer.featuredCardSize || '2x3') === '1x1'
                              ? 'bg-slate-950/60 text-slate-600 border-slate-800 cursor-not-allowed'
                              : 'bg-slate-950 text-slate-300 hover:text-white hover:border-amber-500/50 border-slate-700 cursor-pointer'
                          }`}
                          title="Diminuir tamanho do card em destaque"
                        >
                          <ZoomOut className="w-3.5 h-3.5 text-amber-400" />
                          <span>Diminuir Card</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const order: FeaturedCardSize[] = ['1x1', '1x2', '1x3', '2x1', '2x2', '2x3', '2_cards']
                            const curIdx = order.indexOf(flyer.featuredCardSize || '2x3')
                            if (curIdx < order.length - 1) {
                              handleUpdateFeaturedSettings({ featuredCardSize: order[curIdx + 1] })
                            }
                          }}
                          disabled={(flyer.featuredCardSize || '2x3') === '2_cards'}
                          className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition border ${
                            (flyer.featuredCardSize || '2x3') === '2_cards'
                              ? 'bg-slate-950/60 text-slate-600 border-slate-800 cursor-not-allowed'
                              : 'bg-slate-950 text-slate-300 hover:text-white hover:border-amber-500/50 border-slate-700 cursor-pointer'
                          }`}
                          title="Aumentar tamanho do card em destaque"
                        >
                          <ZoomIn className="w-3.5 h-3.5 text-amber-400" />
                          <span>Aumentar Card</span>
                        </button>
                      </div>

                      {/* Opções em Grid com detalhes visuais */}
                      <div className="grid grid-cols-2 gap-1.5">
                        {[
                          {
                            id: '2_cards' as const,
                            label: 'Somente 2 Destaques ★',
                            desc: '2 Super Ofertas no encarte todo (Sem laterais)',
                            tooltip: 'Dois cards gigantes em destaque preenchendo a página',
                            colSpan: 'col-span-2',
                          },
                          {
                            id: '1x3' as const,
                            label: 'Coluna Inteira (1×3) ★',
                            desc: '1 Col. Inteira • 7 produtos',
                            tooltip: 'Card principal cobrindo toda a 1ª coluna, e os demais nas outras colunas',
                          },
                          {
                            id: '2x1' as const,
                            label: 'Largo (2×1) ★',
                            desc: '2 Col. × 1 Linha • 8 produtos',
                            tooltip: 'Card largo de 2 colunas e 1 linha',
                          },
                          {
                            id: '1x2' as const,
                            label: 'Médio (1×2)',
                            desc: '1 Col. × 2 Linhas • 8 produtos',
                            tooltip: 'Exemplo: Ovos da Imagem 1',
                          },
                          {
                            id: '2x3' as const,
                            label: 'Gigante (2×3)',
                            desc: '2 Col. × 3 Linhas • 4 produtos',
                            tooltip: 'Exemplo: Imagem 2',
                          },
                          {
                            id: '2x2' as const,
                            label: 'Grande (2×2)',
                            desc: '2 Col. × 2 Linhas • 6 produtos',
                            tooltip: 'Quadrado amplo',
                          },
                          {
                            id: '1x1' as const,
                            label: 'Compacto (1×1)',
                            desc: '1 Col. × 1 Linha • 9 produtos',
                            tooltip: 'Grade normal destacada',
                          },
                        ].map((opt) => {
                          const isSelected = (flyer.featuredCardSize || '2x3') === opt.id
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleUpdateFeaturedSettings({ featuredCardSize: opt.id })}
                              className={`p-2 rounded-xl text-left transition border cursor-pointer flex flex-col justify-between ${
                                opt.colSpan || ''
                              } ${
                                isSelected
                                  ? 'bg-amber-500/20 border-amber-400 text-white shadow-sm ring-1 ring-amber-400/50'
                                  : 'bg-slate-950/70 border-slate-700/80 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                              }`}
                              title={opt.tooltip}
                            >
                              <div className="flex items-center justify-between mb-0.5">
                                <span className={`text-[11px] font-black ${isSelected ? 'text-amber-300' : 'text-slate-300'}`}>
                                  {opt.label}
                                </span>
                                {isSelected && <Check className="w-3 h-3 text-amber-400" />}
                              </div>
                              <span className="text-[10px] text-slate-400 leading-tight">
                                {opt.desc}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {/* Opção Duplicar Foto do Produto no Destaque */}
                    <div className="bg-slate-900/95 rounded-xl p-2.5 border border-slate-700/80 flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <Copy className="w-3.5 h-3.5 text-amber-400" />
                          <label className="block text-[11px] font-bold text-slate-200">
                            Duplicar Foto no Destaque
                          </label>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          Exibe 2 unidades do produto lado a lado no card principal
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateFeaturedSettings({
                            featuredDuplicateImage: !flyer.featuredDuplicateImage,
                          })
                        }
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          flyer.featuredDuplicateImage ? 'bg-amber-500' : 'bg-slate-700'
                        }`}
                        title={flyer.featuredDuplicateImage ? 'Desativar foto duplicada no destaque' : 'Ativar foto duplicada no destaque'}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                            flyer.featuredDuplicateImage ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Seletor de Modelo Visual: Template 3D Oficial vs Personalizado Dinâmico */}
                    <div className="bg-slate-900/95 rounded-xl p-2.5 border border-slate-700/80 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-[10px] font-bold uppercase text-slate-300">
                          Modelo Visual do Destaque
                        </label>
                        <span className="text-[10px] font-bold text-amber-400">
                          {(flyer.featuredTemplateType || 'template_3d') === 'template_3d' ? 'Template Oficial' : 'Personalizado'}
                        </span>
                      </div>

                      <div className="flex bg-slate-950 rounded-lg p-0.5 border border-slate-700">
                        <button
                          type="button"
                          onClick={() => handleUpdateFeaturedSettings({ featuredTemplateType: 'template_3d' })}
                          className={`flex-1 py-1.5 rounded-md text-[11px] font-black transition cursor-pointer flex items-center justify-center gap-1.5 ${
                            (flyer.featuredTemplateType || 'template_3d') === 'template_3d'
                              ? 'bg-amber-500 text-slate-950 shadow-md font-black'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <Star className="w-3 h-3 fill-current" />
                          <span>Template Oficial 3D</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateFeaturedSettings({ featuredTemplateType: 'custom' })}
                          className={`flex-1 py-1.5 rounded-md text-[11px] font-black transition cursor-pointer flex items-center justify-center gap-1.5 ${
                            flyer.featuredTemplateType === 'custom'
                              ? 'bg-amber-500 text-slate-950 shadow-md font-black'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <Palette className="w-3 h-3" />
                          <span>Personalizado</span>
                        </button>
                      </div>

                      {(flyer.featuredTemplateType || 'template_3d') === 'template_3d' && (
                        <div className="flex items-center gap-2.5 pt-1 bg-amber-500/10 rounded-lg p-2 border border-amber-500/20">
                          <div className="w-10 h-10 rounded-md border border-amber-400/50 bg-gradient-to-b from-[#ffe055] via-[#fec226] to-[#f4a800] shrink-0 shadow flex flex-col overflow-hidden">
                            <div className="h-3 bg-gradient-to-r from-[#f0102e] to-[#a60018] border-b border-amber-200/80" />
                          </div>
                          <p className="text-[11px] text-amber-200/90 leading-tight">
                            Exibindo o <b>Card Amarelo Estilizado</b> com faixa <b>IMPERDÍVEL</b> limpa, foto e preço em destaque.
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Linha: Posição do Destaque (Esquerda / Direita) */}
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-300 mb-1">
                        Posição no Encarte
                      </label>
                      <div className="flex bg-slate-900 rounded-xl p-0.5 border border-slate-700">
                        <button
                          type="button"
                          onClick={() => handleUpdateFeaturedSettings({ featuredPosition: 'left' })}
                          className={`flex-1 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                            (flyer.featuredPosition || 'left') === 'left'
                              ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Esquerda (Padrão)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateFeaturedSettings({ featuredPosition: 'right' })}
                          className={`flex-1 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                            flyer.featuredPosition === 'right'
                              ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Direita
                        </button>
                      </div>
                    </div>

                    {/* Linha: Tamanho / Escala do Produto em Destaque */}
                    <div className="bg-slate-900/90 rounded-xl p-2.5 border border-slate-700/80 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-[10px] font-bold uppercase text-slate-300">
                          Tamanho do Produto (Zoom)
                        </label>
                        <span className="text-[11px] font-black text-amber-400">
                          {Math.round((flyer.featuredProductScale || 1.48) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="1.1"
                        max="2.0"
                        step="0.05"
                        value={flyer.featuredProductScale || 1.48}
                        onChange={(e) =>
                          handleUpdateFeaturedSettings({
                            featuredProductScale: parseFloat(e.target.value),
                          })
                        }
                        className="w-full h-1.5 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-amber-500"
                      />
                      <div className="flex gap-1.5 pt-0.5">
                        {[1.3, 1.4, 1.48, 1.6, 1.72].map((scaleVal) => (
                          <button
                            key={scaleVal}
                            type="button"
                            onClick={() =>
                              handleUpdateFeaturedSettings({ featuredProductScale: scaleVal })
                            }
                            className={`flex-1 py-1 rounded text-[10px] font-bold transition cursor-pointer ${
                              Math.abs((flyer.featuredProductScale || 1.48) - scaleVal) < 0.03
                                ? 'bg-amber-500 text-slate-950 font-black'
                                : 'bg-slate-950 text-slate-400 hover:text-white'
                            }`}
                          >
                            {Math.round(scaleVal * 100)}%
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Linha: Layout Interno (Posição da Foto, Nome e Preço) */}
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-300 mb-1">
                        Layout Interno (Foto, Nome e Preço)
                      </label>
                      <div className="grid grid-cols-2 gap-1 bg-slate-900 rounded-xl p-1 border border-slate-700">
                        <button
                          type="button"
                          onClick={() => handleUpdateFeaturedSettings({ featuredPriceLayout: 'side' })}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                            (flyer.featuredPriceLayout || 'side') === 'side'
                              ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                              : 'text-slate-400 hover:text-white'
                          }`}
                          title="Foto no centro e nome/preço lado a lado na base"
                        >
                          Foto Topo • Lado a Lado
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateFeaturedSettings({ featuredPriceLayout: 'center' })}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                            flyer.featuredPriceLayout === 'center'
                              ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                              : 'text-slate-400 hover:text-white'
                          }`}
                          title="Foto no centro e nome/preço centralizados abaixo"
                        >
                          Foto Topo • Empilhado
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateFeaturedSettings({ featuredPriceLayout: 'split_left' })}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                            flyer.featuredPriceLayout === 'split_left'
                              ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                              : 'text-slate-400 hover:text-white'
                          }`}
                          title="Foto na esquerda e nome + preço na direita"
                        >
                          Foto Esq. • Preço Dir.
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateFeaturedSettings({ featuredPriceLayout: 'split_right' })}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                            flyer.featuredPriceLayout === 'split_right'
                              ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                              : 'text-slate-400 hover:text-white'
                          }`}
                          title="Nome + preço na esquerda e foto na direita"
                        >
                          Preço Esq. • Foto Dir.
                        </button>
                      </div>
                    </div>

                    {/* Linha: Tamanho do Preço no Destaque */}
                    <div className="bg-slate-900/90 rounded-xl p-2.5 border border-slate-700/80 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <label className="text-[10px] font-bold uppercase text-slate-300">
                          Tamanho do Preço no Destaque
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const cur = flyer.featuredPriceScale || 1
                              handleUpdateFeaturedSettings({
                                featuredPriceScale: Math.max(0.75, Number((cur - 0.1).toFixed(2))),
                              })
                            }}
                            className="w-5 h-5 rounded bg-slate-950 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center text-xs font-bold transition hover:bg-slate-800 cursor-pointer"
                            title="Diminuir tamanho do preço"
                          >
                            -
                          </button>
                          <span className="font-mono text-amber-300 font-black bg-slate-950 px-2 py-0.5 rounded text-[11px] border border-amber-500/30">
                            {Math.round((flyer.featuredPriceScale || 1) * 100)}%
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const cur = flyer.featuredPriceScale || 1
                              handleUpdateFeaturedSettings({
                                featuredPriceScale: Math.min(1.85, Number((cur + 0.1).toFixed(2))),
                              })
                            }}
                            className="w-5 h-5 rounded bg-slate-950 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center text-xs font-bold transition hover:bg-slate-800 cursor-pointer"
                            title="Aumentar tamanho do preço"
                          >
                            +
                          </button>
                        </div>
                      </div>
                      <input
                        type="range"
                        min="0.75"
                        max="1.85"
                        step="0.05"
                        value={flyer.featuredPriceScale || 1}
                        onChange={(e) =>
                          handleUpdateFeaturedSettings({
                            featuredPriceScale: parseFloat(e.target.value),
                          })
                        }
                        className="w-full h-1.5 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-amber-500"
                      />
                      <div className="flex gap-1.5 pt-0.5">
                        {[
                          { label: '85%', val: 0.85 },
                          { label: '100%', val: 1.0 },
                          { label: '120%', val: 1.2 },
                          { label: '140%', val: 1.4 },
                          { label: '165%', val: 1.65 },
                        ].map((btn) => (
                          <button
                            key={btn.val}
                            type="button"
                            onClick={() =>
                              handleUpdateFeaturedSettings({ featuredPriceScale: btn.val })
                            }
                            className={`flex-1 py-1 rounded text-[10px] font-bold transition cursor-pointer ${
                              Math.abs((flyer.featuredPriceScale || 1) - btn.val) < 0.04
                                ? 'bg-amber-500 text-slate-950 font-black'
                                : 'bg-slate-950 text-slate-400 hover:text-white'
                            }`}
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Linha: Tamanho do Nome do Produto no Destaque */}
                    <div className="pt-2 border-t border-slate-700/60 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-300 font-bold flex items-center gap-1.5">
                          <Type className="w-3.5 h-3.5 text-amber-400" />
                          <span>Tamanho do Nome no Destaque</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const cur = flyer.featuredTitleFontSize || (flyer.featuredCardSize === '2_cards' ? 28 : 34)
                              handleUpdateFeaturedSettings({ featuredTitleFontSize: Math.max(14, cur - 2) })
                            }}
                            className="w-5 h-5 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center text-xs font-bold transition hover:bg-slate-800 cursor-pointer"
                            title="Diminuir tamanho do texto"
                          >
                            -
                          </button>
                          <span className="font-mono text-amber-300 font-black bg-slate-950 px-2 py-0.5 rounded text-[11px] border border-amber-500/30">
                            {flyer.featuredTitleFontSize || (flyer.featuredCardSize === '2_cards' ? 28 : 34)}px
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const cur = flyer.featuredTitleFontSize || (flyer.featuredCardSize === '2_cards' ? 28 : 34)
                              handleUpdateFeaturedSettings({ featuredTitleFontSize: Math.min(54, cur + 2) })
                            }}
                            className="w-5 h-5 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center text-xs font-bold transition hover:bg-slate-800 cursor-pointer"
                            title="Aumentar tamanho do texto"
                          >
                            +
                          </button>
                        </div>
                      </div>
                      <input
                        type="range"
                        min="16"
                        max="52"
                        value={flyer.featuredTitleFontSize || (flyer.featuredCardSize === '2_cards' ? 28 : 34)}
                        onChange={(e) =>
                          handleUpdateFeaturedSettings({
                            featuredTitleFontSize: parseInt(e.target.value, 10),
                          })
                        }
                        className="w-full h-1.5 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-amber-500"
                      />
                      <div className="flex gap-1.5 pt-0.5">
                        {[
                          { label: 'Pequeno', size: 22 },
                          { label: 'Médio', size: 28 },
                          { label: 'Padrão', size: 34 },
                          { label: 'Grande', size: 40 },
                          { label: 'Gigante', size: 46 },
                        ].map((btn) => (
                          <button
                            key={btn.size}
                            type="button"
                            onClick={() =>
                              handleUpdateFeaturedSettings({ featuredTitleFontSize: btn.size })
                            }
                            className={`flex-1 py-1 rounded text-[10px] font-bold transition cursor-pointer ${
                              (flyer.featuredTitleFontSize || (flyer.featuredCardSize === '2_cards' ? 28 : 34)) === btn.size
                                ? 'bg-amber-500 text-slate-950 font-black'
                                : 'bg-slate-950 text-slate-400 hover:text-white'
                            }`}
                          >
                            {btn.label} ({btn.size})
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Opções Personalizadas exibidas apenas no modo 'custom' */}
                    {flyer.featuredTemplateType === 'custom' && (
                      <div className="space-y-2.5 pt-1 border-t border-slate-700">
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-300 mb-1">
                            Texto da Faixa
                          </label>
                          <input
                            type="text"
                            value={flyer.featuredBannerText || 'IMPERDÍVEL'}
                            onChange={(e) =>
                              handleUpdateFeaturedSettings({ featuredBannerText: e.target.value.toUpperCase() })
                            }
                            placeholder="IMPERDÍVEL"
                            className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs font-black uppercase text-amber-300 focus:outline-none focus:border-amber-400"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-[10px] font-bold uppercase text-slate-300">
                              Cor de Fundo do Card
                            </label>
                            <span className="text-[10px] font-mono font-bold text-amber-400">
                              {flyer.featuredBgColor || '#fec226'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            {[
                              { label: 'Amarelo Ouro (Padrão)', color: '#fec226' },
                              { label: 'Laranja Solar', color: '#f97316' },
                              { label: 'Vermelho Oferta', color: '#dc2626' },
                              { label: 'Azul Real', color: '#1e3a8a' },
                              { label: 'Branco Puro', color: '#ffffff' },
                            ].map((c) => (
                              <button
                                key={c.color}
                                type="button"
                                onClick={() => handleUpdateFeaturedSettings({ featuredBgColor: c.color })}
                                style={{ backgroundColor: c.color }}
                                className={`w-7 h-7 rounded-xl border transition-all cursor-pointer ${
                                  (flyer.featuredBgColor || '#fec226') === c.color
                                    ? 'scale-110 ring-2 ring-amber-400 ring-offset-1 ring-offset-slate-900 border-white shadow-md'
                                    : 'border-white/20 hover:scale-105 opacity-80 hover:opacity-100'
                                }`}
                                title={c.label}
                              />
                            ))}
                            <div className="flex items-center gap-1 pl-1 border-l border-slate-700">
                              <input
                                type="color"
                                value={flyer.featuredBgColor || '#fec226'}
                                onChange={(e) => handleUpdateFeaturedSettings({ featuredBgColor: e.target.value })}
                                className="w-7 h-7 rounded-xl cursor-pointer bg-transparent border-0 p-0"
                                title="Personalizar cor via seletor"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}
              </div>

              {/* Status de Vagas */}
              <div className="flex items-center justify-between text-xs text-slate-400 font-medium px-0.5">
                <span>
                  Cards no Encarte #{activeFlyerIndex + 1}: <b>{items.length} de {maxItems}</b>
                  {hasFeatured ? (
                    <span className="ml-1 text-amber-400 font-bold">
                      {flyer.featuredCardSize === '2_cards'
                        ? '(Somente 2 Cards em Destaque)'
                        : `(1 Destaque ${flyer.featuredCardSize || '2x3'} + ${maxItems - 1} Laterais)`}
                    </span>
                  ) : flyer.gridFormat === '3_2_2' ? (
                    <span className="ml-1 text-orange-400 font-bold">
                      (Grid 3-2-2 - 7 cards)
                    </span>
                  ) : flyer.gridFormat === '2x1_center' ? (
                    <span className="ml-1 text-orange-400 font-bold">
                      (Grid 2 em cima + 1 embaixo - 3 cards)
                    </span>
                  ) : flyer.gridFormat === '2x2' ? (
                    <span className="ml-1 text-orange-400 font-bold">
                      (Grid 2x2 - 4 cards)
                    </span>
                  ) : flyer.gridFormat === '2x3' ? (
                    <span className="ml-1 text-orange-400 font-bold">
                      (Grid 2x3 - 6 cards)
                    </span>
                  ) : flyer.gridFormat === '3x2' ? (
                    <span className="ml-1 text-orange-400 font-bold">
                      (Grid 3x2 - 6 cards)
                    </span>
                  ) : flyer.gridFormat === '2x4' ? (
                    <span className="ml-1 text-orange-400 font-bold">
                      (Grid 2x4 - 8 cards)
                    </span>
                  ) : flyer.gridFormat === 'custom' ? (
                    <span className="ml-1 text-orange-400 font-bold">
                      (Grid {flyer.gridCols || 3}x{flyer.gridRows || 3} - {maxItems} cards)
                    </span>
                  ) : null}
                </span>
                <span className="text-[11px] text-orange-400 font-bold">
                  {Math.max(0, maxItems - items.length)} vagas restantes
                </span>
              </div>

              {/* Lista de Cards de Produtos */}
              {items.length === 0 ? (
                <div className="p-6 bg-slate-900/60 rounded-2xl border border-dashed border-slate-700 text-center text-slate-400 text-xs space-y-2.5">
                  <ShoppingBag className="w-8 h-8 mx-auto text-slate-500 opacity-50" />
                  <div>Nenhum produto adicionado neste encarte.</div>
                  <div className="flex items-center justify-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={handleAddItem}
                      className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs transition cursor-pointer inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Adicionar Produto
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsImportModalOpen(true)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-bold text-xs transition cursor-pointer inline-flex items-center gap-1"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Colar Lista / CSV
                    </button>
                  </div>
                </div>
              ) : (
                <AnimatePresence>
                  {items.map((item, idx) => {
                    const isItemFeatured =
                      hasFeatured && (item.isFeatured || (idx === 0 && !items.some((it) => it.isFeatured)))

                    const isDraggingThis = draggedItemIdx === idx
                    const isDragTarget = dragOverItemIdx === idx && draggedItemIdx !== null && draggedItemIdx !== idx

                    return (
                      <motion.div
                        key={item.id || `sidebar-${item.name}-${idx}`}
                        layout
                        initial={{ opacity: 0, height: 0, scale: 0.95 }}
                        animate={{ opacity: 1, height: 'auto', scale: 1 }}
                        exit={{ opacity: 0, height: 0, scale: 0.92, transition: { duration: 0.16 } }}
                        transition={{ duration: 0.18 }}
                        draggable
                        onDragStart={(e) => {
                          const target = e.target as HTMLElement | null
                          if (target && target.closest('input, button, select, textarea')) {
                            e.preventDefault()
                            return
                          }
                          setDraggedItemIdx(idx)
                          setDragOverItemIdx(idx)
                        }}
                        onDragOver={(e) => {
                          if (draggedItemIdx === null) return
                          e.preventDefault()
                          if (dragOverItemIdx !== idx) {
                            setDragOverItemIdx(idx)
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault()
                          if (draggedItemIdx !== null && draggedItemIdx !== idx) {
                            handleReorderItems(draggedItemIdx, idx)
                          }
                          setDraggedItemIdx(null)
                          setDragOverItemIdx(null)
                        }}
                        onDragEnd={() => {
                          setDraggedItemIdx(null)
                          setDragOverItemIdx(null)
                        }}
                        className={`border rounded-xl px-2 py-1.5 flex flex-col gap-1.5 transition-all group overflow-hidden ${
                          isDraggingThis
                            ? 'opacity-45 scale-[0.98] border-orange-500/80 bg-slate-900'
                            : isDragTarget
                            ? 'border-orange-400 ring-2 ring-orange-500/60 bg-orange-500/10'
                            : isItemFeatured
                            ? 'bg-amber-950/30 border-amber-500/70'
                            : 'bg-slate-950/75 border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          {/* Alça de arrastar para mudar a posição do card */}
                          <div
                            className="text-slate-500 hover:text-orange-400 cursor-grab active:cursor-grabbing py-1 shrink-0 transition"
                            title="Arraste para alterar a posição deste produto no encarte"
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </div>

                          {/* Foto Preview clicável para editar imagem/nome rapidamente */}
                          <button
                            type="button"
                            onClick={() => setEditingItemIndex(idx)}
                            title="Clique para editar foto ou nome deste produto"
                            className={`relative w-10 h-10 rounded-lg flex items-center justify-center p-1 shrink-0 border cursor-pointer group/thumb transition ${
                              isItemFeatured
                                ? 'bg-amber-500/10 border-amber-500/50 hover:border-amber-400'
                                : 'bg-slate-900 border-slate-800 hover:border-orange-500/70'
                            }`}
                          >
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                crossOrigin="anonymous"
                                className="max-h-full max-w-full object-contain"
                              />
                            ) : (
                              <ShoppingBag className="w-4 h-4 text-slate-600" />
                            )}
                            <span className="absolute inset-0 rounded-lg bg-slate-950/70 opacity-0 group-hover/thumb:opacity-100 transition flex items-center justify-center text-orange-300">
                              <Camera className="w-3.5 h-3.5" />
                            </span>
                            {isItemFeatured ? (
                              <span
                                className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow"
                                title="Card em Destaque"
                              >
                                <Star className="w-2.5 h-2.5 fill-slate-950" />
                              </span>
                            ) : (
                              <span className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-slate-800 border border-slate-700 text-slate-300 text-[9px] font-black flex items-center justify-center">
                                {idx + 1}
                              </span>
                            )}
                          </button>

                          {/* Nome & Ações Compactas (2 linhas enxutas) */}
                          <div className="flex-1 min-w-0">
                            <div className="text-[11.5px] font-bold text-white truncate leading-tight" title={item.name}>
                              {item.name || 'Selecionar produto...'}
                            </div>

                            <div className="flex items-center gap-1 mt-1 flex-wrap">
                              <button
                                type="button"
                                onClick={() => setEditingItemIndex(idx)}
                                className="text-[10.5px] font-bold text-sky-400 hover:text-sky-300 hover:underline cursor-pointer whitespace-nowrap inline-flex items-center gap-0.5"
                                title="Editar nome, foto ou preço deste produto"
                              >
                                <Pencil className="w-2.5 h-2.5" />
                                <span>Editar</span>
                              </button>

                              <span className="text-slate-700 text-[10px]">•</span>

                              <button
                                type="button"
                                onClick={() => {
                                  setActiveSlotIndex(idx)
                                  setProductSearch('')
                                }}
                                className="text-[10.5px] font-bold text-orange-400 hover:text-orange-300 hover:underline cursor-pointer whitespace-nowrap"
                                title="Trocar por outro produto do catálogo"
                              >
                                Trocar
                              </button>

                              <span className="text-slate-700 text-[10px]">•</span>

                              <button
                                type="button"
                                onClick={() => {
                                  setFlyer((prev) => {
                                    const updated = [...(prev.items || [])]
                                    if (updated[idx]) {
                                      updated[idx] = { ...updated[idx], duplicateImage: !updated[idx].duplicateImage }
                                    }
                                    return { ...prev, items: updated }
                                  })
                                }}
                                className={`text-[10px] font-bold flex items-center gap-1 cursor-pointer transition px-1.5 py-0.5 rounded border whitespace-nowrap ${
                                  item.duplicateImage
                                    ? 'bg-amber-500/20 text-amber-300 border-amber-400/70'
                                    : 'text-slate-400 hover:text-slate-200 border-slate-800 hover:border-slate-600'
                                }`}
                                title="Exibir 2 unidades lado a lado no card"
                              >
                                <Copy className="w-2.5 h-2.5" />
                                <span>{item.duplicateImage ? '2x' : '2x Foto'}</span>
                              </button>

                              {!isItemFeatured && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFlyer((prev) => {
                                      const updated = [...(prev.items || [])]
                                      if (updated[idx]) {
                                        const nextLayout =
                                          updated[idx].cardLayout === 'vertical' ? 'horizontal' : 'vertical'
                                        updated[idx] = { ...updated[idx], cardLayout: nextLayout }
                                      }
                                      return { ...prev, items: updated }
                                    })
                                  }}
                                  className={`text-[9.5px] font-bold flex items-center gap-0.5 cursor-pointer transition px-1.5 py-0.5 rounded border whitespace-nowrap shrink-0 ${
                                    item.cardLayout === 'vertical'
                                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/70'
                                      : 'text-slate-400 hover:text-slate-200 border-slate-800 hover:border-slate-600'
                                  }`}
                                  title={
                                    item.cardLayout === 'vertical'
                                      ? 'Layout atual: Empilhado (Foto em cima, texto e preço embaixo). Clique para Lado a Lado.'
                                      : 'Layout atual: Lado a Lado. Clique para Empilhado (Foto em cima, texto e preço embaixo).'
                                  }
                                >
                                  <span>{item.cardLayout === 'vertical' ? '↕ Empilhado' : '↔ Lado'}</span>
                                </button>
                              )}

                              {hasFeatured && (
                                isItemFeatured ? (
                                  <span className="text-[9.5px] font-black text-amber-300 bg-amber-500/20 border border-amber-400/60 px-1.5 py-0.5 rounded inline-flex items-center gap-0.5 whitespace-nowrap shrink-0">
                                    <Star className="w-2.5 h-2.5 fill-amber-400" />
                                    Destaque
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleSetItemAsFeatured(idx)}
                                    className="text-[9.5px] font-bold text-amber-300 hover:text-slate-950 hover:bg-amber-400 border border-amber-500/40 px-1.5 py-0.5 rounded inline-flex items-center gap-0.5 cursor-pointer transition whitespace-nowrap shrink-0"
                                    title="Promover para Card em Destaque"
                                  >
                                    <Star className="w-2.5 h-2.5 fill-current" />
                                    <span>Destacar</span>
                                  </button>
                                )
                              )}
                            </div>
                          </div>

                          {/* Input de Preço Inline Compacto */}
                          <div className="flex items-center bg-slate-900 border border-slate-700/80 focus-within:border-orange-500 rounded-lg px-2 py-1 w-[88px] shrink-0 transition">
                            <span className="text-[10px] font-bold text-slate-500 mr-1 select-none">R$</span>
                            <input
                              type="text"
                              value={item.price}
                              onChange={(e) => handlePriceChange(idx, formatCurrencyInput(e.target.value))}
                              placeholder="0,00"
                              title="Preço do produto (R$)"
                              className="w-full bg-transparent text-xs font-black text-amber-300 text-right focus:outline-none"
                            />
                          </div>

                          {/* Botão de Remover Produto */}
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition cursor-pointer shrink-0"
                            title="Remover produto deste encarte"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Linhas dedicadas: Tamanho individual da foto e do texto deste produto */}
                        <div className="space-y-1 pt-1 border-t border-slate-800/80">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-bold text-slate-400 w-8 shrink-0 select-none">
                              Foto
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setFlyer((prev) => {
                                  const updated = [...(prev.items || [])]
                                  if (updated[idx]) {
                                    const cur = updated[idx].imageScale ?? 1
                                    const next = Math.max(0.6, Math.round((cur - 0.1) * 100) / 100)
                                    updated[idx] = { ...updated[idx], imageScale: next }
                                  }
                                  return { ...prev, items: updated }
                                })
                              }}
                              className="w-5 h-5 rounded bg-slate-900 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-black flex items-center justify-center cursor-pointer shrink-0 leading-none"
                              title="Diminuir tamanho da foto deste produto"
                            >
                              −
                            </button>
                            <input
                              type="range"
                              min="0.6"
                              max="2.2"
                              step="0.05"
                              value={item.imageScale ?? 1}
                              onChange={(e) => {
                                const nextScale = parseFloat(e.target.value)
                                setFlyer((prev) => {
                                  const updated = [...(prev.items || [])]
                                  if (updated[idx]) {
                                    updated[idx] = { ...updated[idx], imageScale: nextScale }
                                  }
                                  return { ...prev, items: updated }
                                })
                              }}
                              className="flex-1 accent-orange-500 cursor-pointer h-1.5 bg-slate-900 rounded min-w-0"
                              title="Arraste para ajustar o tamanho da foto somente deste produto"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setFlyer((prev) => {
                                  const updated = [...(prev.items || [])]
                                  if (updated[idx]) {
                                    const cur = updated[idx].imageScale ?? 1
                                    const next = Math.min(2.2, Math.round((cur + 0.1) * 100) / 100)
                                    updated[idx] = { ...updated[idx], imageScale: next }
                                  }
                                  return { ...prev, items: updated }
                                })
                              }}
                              className="w-5 h-5 rounded bg-slate-900 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-black flex items-center justify-center cursor-pointer shrink-0 leading-none"
                              title="Aumentar tamanho da foto deste produto"
                            >
                              +
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setFlyer((prev) => {
                                  const updated = [...(prev.items || [])]
                                  if (updated[idx]) {
                                    updated[idx] = { ...updated[idx], imageScale: 1 }
                                  }
                                  return { ...prev, items: updated }
                                })
                              }}
                              className={`w-10 text-center py-0.5 rounded text-[10px] font-mono font-bold border cursor-pointer shrink-0 transition ${
                                (item.imageScale ?? 1) !== 1
                                  ? 'bg-orange-500/20 border-orange-500/60 text-orange-300'
                                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                              }`}
                              title="Clique para resetar o tamanho da foto para 100%"
                            >
                              {Math.round((item.imageScale ?? 1) * 100)}%
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-bold text-slate-400 w-8 shrink-0 select-none">
                              Texto
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setFlyer((prev) => {
                                  const updated = [...(prev.items || [])]
                                  if (updated[idx]) {
                                    const cur = updated[idx].titleScale ?? 1
                                    const next = Math.max(0.6, Math.round((cur - 0.1) * 100) / 100)
                                    updated[idx] = { ...updated[idx], titleScale: next }
                                  }
                                  return { ...prev, items: updated }
                                })
                              }}
                              className="w-5 h-5 rounded bg-slate-900 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-black flex items-center justify-center cursor-pointer shrink-0 leading-none"
                              title="Diminuir tamanho do nome deste produto"
                            >
                              −
                            </button>
                            <input
                              type="range"
                              min="0.6"
                              max="1.8"
                              step="0.05"
                              value={item.titleScale ?? 1}
                              onChange={(e) => {
                                const nextScale = parseFloat(e.target.value)
                                setFlyer((prev) => {
                                  const updated = [...(prev.items || [])]
                                  if (updated[idx]) {
                                    updated[idx] = { ...updated[idx], titleScale: nextScale }
                                  }
                                  return { ...prev, items: updated }
                                })
                              }}
                              className="flex-1 accent-amber-400 cursor-pointer h-1.5 bg-slate-900 rounded min-w-0"
                              title="Arraste para ajustar o tamanho do nome somente deste produto"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setFlyer((prev) => {
                                  const updated = [...(prev.items || [])]
                                  if (updated[idx]) {
                                    const cur = updated[idx].titleScale ?? 1
                                    const next = Math.min(1.8, Math.round((cur + 0.1) * 100) / 100)
                                    updated[idx] = { ...updated[idx], titleScale: next }
                                  }
                                  return { ...prev, items: updated }
                                })
                              }}
                              className="w-5 h-5 rounded bg-slate-900 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-black flex items-center justify-center cursor-pointer shrink-0 leading-none"
                              title="Aumentar tamanho do nome deste produto"
                            >
                              +
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setFlyer((prev) => {
                                  const updated = [...(prev.items || [])]
                                  if (updated[idx]) {
                                    updated[idx] = { ...updated[idx], titleScale: 1 }
                                  }
                                  return { ...prev, items: updated }
                                })
                              }}
                              className={`w-10 text-center py-0.5 rounded text-[10px] font-mono font-bold border cursor-pointer shrink-0 transition ${
                                (item.titleScale ?? 1) !== 1
                                  ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                              }`}
                              title="Clique para resetar o tamanho do texto para 100%"
                            >
                              {Math.round((item.titleScale ?? 1) * 100)}%
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-bold text-slate-400 w-8 shrink-0 select-none">
                              Altura
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setFlyer((prev) => {
                                  const updated = [...(prev.items || [])]
                                  if (updated[idx]) {
                                    const cur = updated[idx].cardHeightDelta ?? 0
                                    const next = Math.max(-60, cur - 10)
                                    updated[idx] = { ...updated[idx], cardHeightDelta: next }
                                  }
                                  return { ...prev, items: updated }
                                })
                              }}
                              className="w-5 h-5 rounded bg-slate-900 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-black flex items-center justify-center cursor-pointer shrink-0 leading-none"
                              title="Diminuir altura somente deste card (-10px)"
                            >
                              −
                            </button>
                            <input
                              type="range"
                              min="-60"
                              max="140"
                              step="5"
                              value={item.cardHeightDelta ?? 0}
                              onChange={(e) => {
                                const nextDelta = parseInt(e.target.value, 10) || 0
                                setFlyer((prev) => {
                                  const updated = [...(prev.items || [])]
                                  if (updated[idx]) {
                                    updated[idx] = { ...updated[idx], cardHeightDelta: nextDelta }
                                  }
                                  return { ...prev, items: updated }
                                })
                              }}
                              className="flex-1 accent-cyan-400 cursor-pointer h-1.5 bg-slate-900 rounded min-w-0"
                              title="Arraste para ajustar a altura somente deste card (foto, texto e preço se ajustam juntos)"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setFlyer((prev) => {
                                  const updated = [...(prev.items || [])]
                                  if (updated[idx]) {
                                    const cur = updated[idx].cardHeightDelta ?? 0
                                    const next = Math.min(140, cur + 10)
                                    updated[idx] = { ...updated[idx], cardHeightDelta: next }
                                  }
                                  return { ...prev, items: updated }
                                })
                              }}
                              className="w-5 h-5 rounded bg-slate-900 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-black flex items-center justify-center cursor-pointer shrink-0 leading-none"
                              title="Aumentar altura somente deste card (+10px)"
                            >
                              +
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setFlyer((prev) => {
                                  const updated = [...(prev.items || [])]
                                  if (updated[idx]) {
                                    updated[idx] = { ...updated[idx], cardHeightDelta: 0 }
                                  }
                                  return { ...prev, items: updated }
                                })
                              }}
                              className={`w-10 text-center py-0.5 rounded text-[10px] font-mono font-bold border cursor-pointer shrink-0 transition ${
                                (item.cardHeightDelta ?? 0) !== 0
                                  ? 'bg-cyan-500/20 border-cyan-500/60 text-cyan-300'
                                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                              }`}
                              title="Clique para voltar a altura deste card ao padrão (0px)"
                            >
                              {(item.cardHeightDelta ?? 0) > 0
                                ? `+${item.cardHeightDelta}`
                                : item.cardHeightDelta ?? 0}
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )
                  })}
                </AnimatePresence>
              )}

              {/* Botões Adicionar Produto e Importar Lista / CSV */}
              {items.length < maxItems ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="py-2 px-2 border border-dashed border-slate-700 hover:border-orange-500/60 rounded-xl text-slate-300 hover:text-orange-400 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer bg-slate-950/50 hover:bg-orange-500/5"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Adicionar ({items.length}/{maxItems})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsImportModalOpen(true)}
                    className="py-2 px-2 border border-slate-800 hover:border-amber-500/50 rounded-xl text-amber-300 hover:text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer bg-slate-950/70 hover:bg-amber-500/10"
                    title="Colar lista do WhatsApp ou importar planilha CSV"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Colar Lista / CSV</span>
                  </button>
                </div>
              ) : (
                <div className="p-3 bg-amber-950/70 border border-amber-500/50 rounded-2xl text-xs text-amber-200 flex flex-col gap-2 mt-2">
                  <div className="font-bold flex items-center gap-1.5">
                    <span>
                      Capacidade máxima atingida ({maxItems}/{maxItems} cards
                      {hasFeatured ? ' no layout com Destaque' : ''}).
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-300/80">
                    A quantidade de cards é fixada por encarte. Adicione mais produtos criando uma nova camada ou importe uma nova lista:
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={handleAddNewFlyer}
                      className="py-2 px-2 bg-orange-600 hover:bg-orange-500 text-white rounded-xl font-black text-xs transition cursor-pointer flex items-center justify-center gap-1 shadow"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Camada #{flyersList.length + 1}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsImportModalOpen(true)}
                      className="py-2 px-2 bg-slate-900 hover:bg-slate-800 border border-amber-500/40 text-amber-300 rounded-xl font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Importar Lista</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========================================================
              ABA 2: CAPA DE FUNDO & CALIBRAÇÃO DO GRID
              ======================================================== */}
          {activeTab === 'cover' && (
            <div className="space-y-2.5">
              <div className="p-2.5 bg-slate-950/70 rounded-xl border border-slate-800 space-y-2">
                <label className="block text-[11px] font-bold text-slate-300 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-orange-400" /> Capa do Encarte #{activeFlyerIndex + 1}
                  </span>
                  <span className="text-[10px] text-slate-500 font-semibold">
                    {themes.length} opções
                  </span>
                </label>

                <div className="flex items-center gap-2">
                  <CustomSelect
                    value={selectedTheme?.id || (themes[0]?.id ?? 0)}
                    options={themes.map((t) => ({
                      value: t.id,
                      label: t.name,
                      image: t.backgroundImage || t.headerImage,
                      badge: t.isDefault ? 'Padrão' : undefined,
                    }))}
                    onChange={(themeId) => handleThemeSelectChange(Number(themeId))}
                    placeholder="Selecione uma capa de fundo..."
                    className="flex-1"
                  />

                  <label
                    onDragOver={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      e.dataTransfer.dropEffect = 'copy'
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      if (e.dataTransfer.files?.[0]) {
                        processCustomBgFile(e.dataTransfer.files[0])
                      }
                    }}
                    className="px-3 py-2.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow transition shrink-0"
                    title="Fazer upload de imagem de capa do computador (arraste uma imagem aqui ou clique)"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Subir Capa</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCustomBgUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* ========================================================
                  FORMATO E DISPOSIÇÃO DOS CARDS (GRID)
                  ======================================================== */}
              <div className="p-4 bg-slate-900 rounded-2xl border border-slate-700/80 shadow-md space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-orange-500/20 text-orange-400 flex items-center justify-center">
                      <LayoutGrid className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-white">Disposição dos Cards (Grid)</h4>
                      <p className="text-[10px] text-slate-400">Escolha o formato e a quantidade de produtos no encarte</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-orange-400 bg-orange-500/10 px-2 py-0.5 rounded border border-orange-500/30">
                    {flyer.gridFormat === '3_2_2'
                      ? '3 Linhas: 3 - 2 - 2 (7 Cards)'
                      : flyer.gridFormat === '2x1'
                      ? '2 Colunas × 1 Linha (2 Cards)'
                      : flyer.gridFormat === '2x1_center'
                      ? '2 em Cima + 1 em Baixo (3 Cards)'
                      : flyer.gridFormat === '2x2'
                      ? '2 Colunas × 2 Linhas'
                      : flyer.gridFormat === '2x3'
                      ? '2 Colunas × 3 Linhas'
                      : flyer.gridFormat === '3x2'
                      ? '3 Colunas × 2 Linhas'
                      : flyer.gridFormat === '3x3'
                      ? '3 Colunas × 3 Linhas'
                      : flyer.gridFormat === '2x4'
                      ? '2 Colunas × 4 Linhas'
                      : flyer.gridFormat === 'custom'
                      ? `${flyer.gridCols || (isStory ? 2 : 3)} Colunas × ${flyer.gridRows || (isStory ? 4 : 3)} Linhas`
                      : 'Padrão (Auto Proporcional)'}
                  </span>
                </div>

                {hasFeatured && (
                  <div className="p-2.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-[11px] text-amber-300 flex items-start gap-2">
                    <Star className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      O <b>Card em Destaque ({flyer.featuredCardSize || '2x3'})</b> está ativo. Para usar o formato em grade completo, desative o destaque na aba <b>Produtos</b>.
                    </span>
                  </div>
                )}

                {/* Grid de Opções de Layout */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  {[
                    {
                      id: 'auto',
                      title: 'Auto Proporcional ★',
                      desc: 'Ajusta o tamanho dos cards conforme adiciona produtos',
                      badge: 'Dinâmico',
                    },
                    {
                      id: '2x1',
                      title: '2 Colunas × 1 Linha',
                      desc: '2 cards grandes lado a lado',
                      badge: '2 Cards ★',
                    },
                    {
                      id: '3_2_2',
                      title: '3 - 2 - 2 (3 Linhas)',
                      desc: '3 em cima, 2 no meio e 2 embaixo',
                      badge: '7 Cards',
                    },
                    {
                      id: '2x1_center',
                      title: '2 em Cima + 1 em Baixo',
                      desc: '3 cards no centro (piramidal)',
                      badge: '3 Cards',
                    },
                    {
                      id: '2x2',
                      title: '2 Colunas × 2 Linhas',
                      desc: '4 cards grandes e destacados',
                      badge: '4 Cards',
                    },
                    {
                      id: '2x3',
                      title: '2 Colunas × 3 Linhas',
                      desc: '6 cards em 2 colunas',
                      badge: '6 Cards',
                    },
                    {
                      id: '3x2',
                      title: '3 Colunas × 2 Linhas',
                      desc: '6 cards em 3 colunas',
                      badge: '6 Cards',
                    },
                    {
                      id: '3x3',
                      title: '3 Colunas × 3 Linhas',
                      desc: '9 cards tradicionais',
                      badge: '9 Cards',
                    },
                    {
                      id: '4x3',
                      title: '4 Colunas × 3 Linhas',
                      desc: '12 produtos (Tabloide clássico)',
                      badge: '12 Cards',
                    },
                    {
                      id: '2x4',
                      title: '2 Colunas × 4 Linhas',
                      desc: 'Formato vertical (Story)',
                      badge: '8 Cards',
                    },
                  ].map((preset) => {
                    const isSelected = (flyer.gridFormat || 'auto') === preset.id
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectGridFormat(preset.id as GridFormat)}
                        className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                          isSelected
                            ? 'bg-orange-500/15 border-orange-500 shadow-sm ring-1 ring-orange-500/30 text-white'
                            : 'bg-slate-950/60 border-slate-800 hover:border-slate-600 text-slate-300'
                        }`}
                      >
                        <div className="w-full flex items-start justify-between gap-1.5 mb-1">
                          <span className="text-xs font-bold leading-tight flex items-center gap-1 min-w-0">
                            {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-orange-400 shrink-0" />}
                            <span className="truncate">{preset.title}</span>
                          </span>
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 whitespace-nowrap ${
                              isSelected
                                ? 'bg-orange-500/20 text-orange-300 border-orange-500/30'
                                : 'bg-slate-800 text-slate-400 border-slate-700'
                            }`}
                          >
                            {preset.badge}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 leading-tight">{preset.desc}</p>
                      </button>
                    )
                  })}
                </div>

                {/* Opção Personalizada de Colunas e Linhas */}
                <div className="pt-2 border-t border-slate-800">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                      <span>Personalizar Colunas & Linhas</span>
                    </span>
                    {(flyer.gridFormat === 'custom' || flyer.gridCols || flyer.gridRows) && (
                      <span className="text-[10px] text-orange-400 font-bold">
                        Capacidade: {(flyer.gridCols || (isStory ? 2 : 3)) * (flyer.gridRows || (isStory ? 4 : 3))} cards
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {/* Controle de Colunas */}
                    <div className="flex items-center justify-between p-2 bg-slate-950/70 rounded-xl border border-slate-800">
                      <span className="text-[11px] text-slate-400 font-medium">Colunas</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCustomColsChange(-1)}
                          disabled={(flyer.gridCols || (isStory ? 2 : 3)) <= 1}
                          className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white font-black text-xs flex items-center justify-center transition cursor-pointer"
                        >
                          -
                        </button>
                        <span className="font-mono font-black text-amber-300 text-xs w-4 text-center">
                          {flyer.gridCols || (isStory ? 2 : 3)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCustomColsChange(1)}
                          disabled={(flyer.gridCols || (isStory ? 2 : 3)) >= 4}
                          className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white font-black text-xs flex items-center justify-center transition cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {/* Controle de Linhas */}
                    <div className="flex items-center justify-between p-2 bg-slate-950/70 rounded-xl border border-slate-800">
                      <span className="text-[11px] text-slate-400 font-medium">Linhas</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCustomRowsChange(-1)}
                          disabled={(flyer.gridRows || (isStory ? 4 : 3)) <= 1}
                          className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white font-black text-xs flex items-center justify-center transition cursor-pointer"
                        >
                          -
                        </button>
                        <span className="font-mono font-black text-amber-300 text-xs w-4 text-center">
                          {flyer.gridRows || (isStory ? 4 : 3)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCustomRowsChange(1)}
                          disabled={(flyer.gridRows || (isStory ? 4 : 3)) >= 5}
                          className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white font-black text-xs flex items-center justify-center transition cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* ========================================================
                    ALINHAMENTO DAS LINHAS DO GRID (CENTRO OU ESQUERDA)
                    ======================================================== */}
                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <div>
                    <h5 className="text-xs font-black text-white flex items-center gap-1.5">
                      <AlignCenter className="w-3.5 h-3.5 text-orange-400" />
                      <span>Alinhamento das Linhas do Grid</span>
                    </h5>
                    <p className="text-[10px] text-slate-400">
                      Como posicionar os produtos quando a última linha não estiver completa
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800">
                    <button
                      type="button"
                      onClick={() => handleUpdateFlyerCardSettings({ gridAlignment: 'center' })}
                      className={`py-2 px-3 rounded-lg text-xs transition-all cursor-pointer flex items-center justify-center gap-2 text-center ${
                        (flyer.gridAlignment || 'center') === 'center'
                          ? 'bg-orange-500 text-slate-950 font-black shadow-md'
                          : 'text-slate-400 hover:text-white hover:bg-slate-900 font-bold'
                      }`}
                    >
                      <AlignCenter className="w-4 h-4" />
                      <span>Alinhar ao Centro</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleUpdateFlyerCardSettings({ gridAlignment: 'left' })}
                      className={`py-2 px-3 rounded-lg text-xs transition-all cursor-pointer flex items-center justify-center gap-2 text-center ${
                        flyer.gridAlignment === 'left'
                          ? 'bg-orange-500 text-slate-950 font-black shadow-md'
                          : 'text-slate-400 hover:text-white hover:bg-slate-900 font-bold'
                      }`}
                    >
                      <AlignLeft className="w-4 h-4" />
                      <span>Alinhar à Esquerda</span>
                    </button>
                  </div>
                </div>

                {/* ========================================================
                    ESTILO VISUAL DOS CARDS NO GRID (COM CAIXA OU SEM CAIXA / FOTO SOLTA)
                    ======================================================== */}
                <div className="pt-3 border-t border-slate-800 space-y-3">
                  <div>
                    <h5 className="text-xs font-black text-white flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-orange-400" />
                      <span>Estilo dos Produtos no Grid</span>
                    </h5>
                    <p className="text-[10px] text-slate-400">
                      Escolha entre caixa com borda ou formato tabloide (foto solta com preço na base)
                    </p>
                  </div>

                  {/* Alternador Com Cards vs Sem Cards */}
                  <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800">
                    <button
                      type="button"
                      onClick={() => handleToggleProductCardStyle('card')}
                      className={`py-2 px-3 rounded-lg text-xs font-black transition-all cursor-pointer flex flex-col items-center justify-center gap-1 text-center ${
                        (flyer.productCardStyle || 'card') === 'card'
                          ? 'bg-orange-500 text-slate-950 shadow-md font-black scale-[1.02]'
                          : 'text-slate-400 hover:text-white hover:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <Square className="w-3.5 h-3.5" />
                        <span>Com Cards</span>
                      </div>
                      <span className="text-[10px] font-medium opacity-80">Caixa com sombra</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleProductCardStyle('none')}
                      className={`py-2 px-3 rounded-lg text-xs font-black transition-all cursor-pointer flex flex-col items-center justify-center gap-1 text-center ${
                        flyer.productCardStyle === 'none'
                          ? 'bg-orange-500 text-slate-950 shadow-md font-black scale-[1.02]'
                          : 'text-slate-400 hover:text-white hover:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Sem Cards (Foto Solta)</span>
                      </div>
                      <span className="text-[10px] font-medium opacity-80">Tabloide / Preço no Pé</span>
                    </button>
                  </div>

                  {/* Configurações de Cores das Tags, Textos e Fundo */}
                  <div className="bg-slate-950/80 rounded-xl p-2.5 border border-slate-800 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      {/* Cor do Fundo da Tag de Preço */}
                      <div className="space-y-1">
                        <span className="text-[10px] text-slate-400">Fundo da Tag</span>
                        <div className="flex items-center gap-1.5">
                          {[
                            { color: '#800000', label: 'Bordô / Vinho' },
                            { color: '#dc2626', label: 'Vermelho' },
                            { color: '#1e40af', label: 'Azul' },
                            { color: '#0f172a', label: 'Preto' },
                          ].map((c) => (
                            <button
                              key={c.color}
                              type="button"
                              onClick={() => handleUpdateFlyerCardSettings({ priceTagBgColor: c.color })}
                              style={{ backgroundColor: c.color }}
                              className={`w-5 h-5 rounded-md border transition-all cursor-pointer ${
                                (flyer.priceTagBgColor || '#800000') === c.color
                                  ? 'scale-110 ring-2 ring-orange-400 border-white'
                                  : 'border-white/20 opacity-80'
                              }`}
                              title={c.label}
                            />
                          ))}
                          <input
                            type="color"
                            value={flyer.priceTagBgColor || '#800000'}
                            onChange={(e) => handleUpdateFlyerCardSettings({ priceTagBgColor: e.target.value })}
                            className="w-5 h-5 rounded-md cursor-pointer bg-transparent border-0 p-0"
                            title="Cor da etiqueta"
                          />
                        </div>
                      </div>

                      {/* Cor do Texto do Preço */}
                      <div className="space-y-1">
                        <span className="text-[10px] text-slate-400">Cor do Preço</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleUpdateFlyerCardSettings({ priceTagTextColor: '#fde047' })}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                              (flyer.priceTagTextColor || '#fde047') === '#fde047'
                                ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                                : 'bg-slate-900 border-slate-700 text-slate-400'
                            }`}
                          >
                            Amarelo
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateFlyerCardSettings({ priceTagTextColor: '#ffffff' })}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                              flyer.priceTagTextColor === '#ffffff'
                                ? 'bg-white/20 border-white text-white'
                                : 'bg-slate-900 border-slate-700 text-slate-400'
                            }`}
                          >
                            Branco
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Cor do Nome do Produto */}
                    <div className="flex items-center justify-between pt-1 border-t border-slate-800">
                      <span className="text-[10px] text-slate-400">Nome do Produto:</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleUpdateFlyerCardSettings({ productTitleColor: '#000000' })}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                            (flyer.productTitleColor || '#000000') === '#000000'
                              ? 'bg-slate-800 border-white text-white'
                              : 'bg-slate-900 border-slate-700 text-slate-400'
                          }`}
                        >
                          Preto
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateFlyerCardSettings({ productTitleColor: '#ffffff' })}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                            flyer.productTitleColor === '#ffffff'
                              ? 'bg-white/20 border-white text-white'
                              : 'bg-slate-900 border-slate-700 text-slate-400'
                          }`}
                        >
                          Branco
                        </button>
                        <input
                          type="color"
                          value={flyer.productTitleColor || '#000000'}
                          onChange={(e) => handleUpdateFlyerCardSettings({ productTitleColor: e.target.value })}
                          className="w-5 h-5 rounded-md cursor-pointer bg-transparent border-0 p-0"
                          title="Cor personalizada do título"
                        />
                      </div>
                    </div>

                    {/* Tamanho da Fonte do Nome do Produto (Preencher Espaço / 2 Linhas) */}
                    <div className="pt-2 border-t border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-300 font-bold flex items-center gap-1">
                          <span>Tamanho do Nome</span>
                          <span className="text-[10px] text-slate-500 font-normal">(Preenche em 2 linhas)</span>
                        </span>
                        <span className="font-mono text-amber-300 font-bold bg-slate-900 px-1.5 py-0.5 rounded text-[10px]">
                          {flyer.productTitleFontSize || 25}px
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min="18"
                          max="34"
                          value={flyer.productTitleFontSize || 25}
                          onChange={(e) =>
                            handleUpdateFlyerCardSettings({ productTitleFontSize: Number(e.target.value) })
                          }
                          className="w-full accent-orange-500 cursor-pointer h-1.5 bg-slate-900 rounded"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        {[
                          { label: 'Normal', size: 21 },
                          { label: 'Grande (2 Linhas)', size: 25 },
                          { label: 'Extra Grande', size: 28 },
                          { label: 'Gigante', size: 32 },
                        ].map((btn) => (
                          <button
                            key={btn.size}
                            type="button"
                            onClick={() => handleUpdateFlyerCardSettings({ productTitleFontSize: btn.size })}
                            className={`flex-1 py-1 rounded text-[10px] font-bold border transition cursor-pointer ${
                              (flyer.productTitleFontSize || 25) === btn.size
                                ? 'bg-orange-500/20 border-orange-500 text-orange-300 font-black'
                                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                            }`}
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Tamanho da Foto dos Produtos (Zoom dos Cards Normais) */}
                    <div className="pt-2 border-t border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-300 font-bold flex items-center gap-1">
                          <span>Tamanho da Foto do Produto</span>
                          <span className="text-[10px] text-slate-500 font-normal">(Cards Normais)</span>
                        </span>
                        <span className="font-mono text-orange-400 font-bold bg-slate-900 px-1.5 py-0.5 rounded text-[10px]">
                          {Math.round((flyer.regularProductScale || 1.25) * 100)}%
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min="0.8"
                          max="2.0"
                          step="0.05"
                          value={flyer.regularProductScale || 1.25}
                          onChange={(e) =>
                            handleUpdateFlyerCardSettings({ regularProductScale: parseFloat(e.target.value) })
                          }
                          className="w-full accent-orange-500 cursor-pointer h-1.5 bg-slate-900 rounded"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        {[
                          { label: 'Normal (100%)', scale: 1.0 },
                          { label: 'Grande (125%)', scale: 1.25 },
                          { label: 'Extra (150%)', scale: 1.5 },
                          { label: 'Gigante (180%)', scale: 1.8 },
                        ].map((btn) => (
                          <button
                            key={btn.scale}
                            type="button"
                            onClick={() => handleUpdateFlyerCardSettings({ regularProductScale: btn.scale })}
                            className={`flex-1 py-1 rounded text-[10px] font-bold border transition cursor-pointer ${
                              Math.abs((flyer.regularProductScale || 1.25) - btn.scale) < 0.03
                                ? 'bg-orange-500/20 border-orange-500 text-orange-300 font-black'
                                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                            }`}
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card de Calibração do Grid de Produtos */}
              <div className="p-4 bg-slate-900 rounded-2xl border border-slate-700/80 shadow-md space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-orange-500/20 text-orange-400 flex items-center justify-center">
                      <Sliders className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-white">Calibração do Grid da Capa</h4>
                      <p className="text-[10px] text-slate-400">Ajuste fino do posicionamento dos produtos</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded border border-amber-400/30">
                    Ajuste Técnico
                  </span>
                </div>

                {/* Slider Offset Topo */}
                <div className="space-y-1.5 p-3 bg-slate-950/60 rounded-xl border border-slate-800/80">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                    <span className="flex items-center gap-1">
                      <span>Offset Topo</span>
                      <span className="text-[10px] text-slate-500 font-normal">(Margem Superior)</span>
                    </span>
                    <span className="font-mono text-amber-300 bg-slate-900 px-2 py-0.5 rounded border border-slate-800 text-[11px] font-black">
                      {cardsTopOffset}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min="40"
                    max="720"
                    value={cardsTopOffset}
                    onChange={(e) => {
                      const val = Number(e.target.value)
                      setCardsTopOffset(val)
                      setFlyer((prev) => ({ ...prev, cardsTopOffset: val }))
                    }}
                    className="w-full accent-orange-500 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                    <span>40px</span>
                    <span>380px</span>
                    <span>720px</span>
                  </div>
                </div>

                {/* Slider Altura do Card */}
                <div className="space-y-1.5 p-3 bg-slate-950/60 rounded-xl border border-slate-800/80">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                    <span className="flex items-center gap-1">
                      <span>Altura dos Cards</span>
                      <span className="text-[10px] text-slate-500 font-normal">(Tamanho do Cartaz)</span>
                    </span>
                    <span className="font-mono text-amber-300 bg-slate-900 px-2 py-0.5 rounded border border-slate-800 text-[11px] font-black">
                      {cardHeight}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min="180"
                    max="360"
                    value={cardHeight}
                    onChange={(e) => {
                      const val = Number(e.target.value)
                      setCardHeight(val)
                      setFlyer((prev) => ({ ...prev, cardHeight: val }))
                    }}
                    className="w-full accent-orange-500 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                    <span>180px</span>
                    <span>270px</span>
                    <span>360px</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================
              ABA 2: TEXTOS FLUTUANTES LIVRES (POPPINS BRANCO TRANSPARENTE)
              ======================================================== */}
          {activeTab === 'texts' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold text-white block">
                    Textos Flutuantes ({floatingTexts.length})
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Poppins transparente sobre o encarte
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleAddFloatingText()}
                  className="px-3 py-1.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition shadow"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar</span>
                </button>
              </div>

              {/* Presets Rápidos */}
              <div className="p-3 bg-slate-900 rounded-2xl border border-slate-700 space-y-2">
                <span className="text-[11px] font-bold uppercase text-orange-400 block">
                  Modelos Rápidos (1 Clique)
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddFloatingText('Ofertas da Semana')}
                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600/60 rounded-lg text-xs font-bold transition cursor-pointer"
                  >
                    🔥 Ofertas da Semana
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddFloatingText('Super Ofertas\ndo Dia')}
                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600/60 rounded-lg text-xs font-bold transition cursor-pointer"
                  >
                    ⚡ Ofertas do Dia
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddFloatingText('Fim de Semana\nImperdível')}
                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600/60 rounded-lg text-xs font-bold transition cursor-pointer"
                  >
                    📅 Fim de Semana
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddFloatingText('Válido enquanto\ndurarem os estoques')}
                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600/60 rounded-lg text-xs font-bold transition cursor-pointer"
                  >
                    🛒 Até Durar Estoque
                  </button>
                </div>
              </div>

              {/* Lista de Textos */}
              {floatingTexts.length === 0 ? (
                <div className="text-center p-6 bg-slate-900/60 rounded-2xl border border-dashed border-slate-700 text-slate-400 text-xs">
                  Nenhum texto flutuante ativo no momento.
                  <button
                    type="button"
                    onClick={() => handleAddFloatingText()}
                    className="mt-2 block mx-auto text-orange-400 font-bold hover:underline cursor-pointer"
                  >
                    + Criar Primeiro Texto
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {floatingTexts.map((textItem, idx) => (
                    <div
                      key={textItem.id}
                      onClick={() => setActiveFloatingTextId(textItem.id)}
                      className={`p-3.5 rounded-2xl border transition-all space-y-2.5 ${
                        activeFloatingTextId === textItem.id
                          ? 'bg-slate-900 border-orange-500/80 shadow-lg ring-1 ring-orange-500/50'
                          : 'bg-slate-900/70 border-slate-700/80 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black uppercase text-slate-300 flex items-center gap-1.5">
                          <Type className="w-3.5 h-3.5 text-orange-400" />
                          Texto #{idx + 1}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleRemoveFloatingText(textItem.id)
                            }}
                            className="text-slate-500 hover:text-red-400 p-1 rounded transition cursor-pointer"
                            title="Excluir este texto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <textarea
                        rows={2}
                        value={textItem.text}
                        onChange={(e) => handleUpdateFloatingText(textItem.id, { text: e.target.value })}
                        className="w-full px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-xl text-xs font-bold text-white focus:outline-none focus:border-orange-500 resize-none leading-snug"
                        placeholder="Digite o texto..."
                      />

                      {/* Seletor de Fonte Google Fonts */}
                      <div onClick={(e) => e.stopPropagation()} className="space-y-1">
                        <div className="flex items-center justify-between text-[10.5px] font-semibold text-slate-400">
                          <span>Fonte (Google Fonts)</span>
                          <span className="text-orange-400 font-bold">
                            {textItem.fontFamily || 'Poppins'}
                          </span>
                        </div>
                        <select
                          value={textItem.fontFamily || 'Poppins'}
                          onChange={(e) =>
                            handleUpdateFloatingText(textItem.id, { fontFamily: e.target.value })
                          }
                          style={{ fontFamily: formatFontFamilyCss(textItem.fontFamily) }}
                          className="w-full px-2.5 py-1.5 bg-slate-800 border border-slate-700 focus:border-orange-500 rounded-xl text-xs font-bold text-white focus:outline-none cursor-pointer"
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
                      </div>

                      {/* Estilo do Texto: Negrito e Itálico */}
                      <div className="flex items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleUpdateFloatingText(textItem.id, {
                              isBold: textItem.isBold === false ? true : false,
                            })
                          }}
                          className={`flex-1 py-1.5 px-2.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center justify-center gap-1.5 border ${
                            textItem.isBold !== false
                              ? 'bg-orange-600 text-white border-orange-500 shadow-sm'
                              : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
                          }`}
                          title="Alternar Negrito"
                        >
                          <Bold className="w-3.5 h-3.5" />
                          <span>Negrito</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleUpdateFloatingText(textItem.id, {
                              isItalic: !textItem.isItalic,
                            })
                          }}
                          className={`flex-1 py-1.5 px-2.5 rounded-xl text-xs font-bold italic transition cursor-pointer flex items-center justify-center gap-1.5 border ${
                            textItem.isItalic
                              ? 'bg-orange-600 text-white border-orange-500 shadow-sm'
                              : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
                          }`}
                          title="Alternar Itálico"
                        >
                          <Italic className="w-3.5 h-3.5" />
                          <span>Itálico</span>
                        </button>
                      </div>

                      {/* Controle do Tamanho da Fonte */}
                      <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-slate-400">Tamanho da Fonte</span>
                          <span className="font-black text-orange-400">{textItem.fontSize || 42}px</span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleUpdateFloatingText(textItem.id, {
                                fontSize: Math.max(16, (textItem.fontSize || 42) - 4),
                              })
                            }}
                            className="w-7 h-7 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-black flex items-center justify-center border border-slate-700 cursor-pointer shrink-0"
                            title="Diminuir fonte (-4px)"
                          >
                            -
                          </button>

                          <input
                            type="range"
                            min="16"
                            max="120"
                            step="2"
                            value={textItem.fontSize || 42}
                            onChange={(e) => {
                              e.stopPropagation()
                              handleUpdateFloatingText(textItem.id, {
                                fontSize: parseInt(e.target.value) || 42,
                              })
                            }}
                            className="flex-1 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                          />

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleUpdateFloatingText(textItem.id, {
                                fontSize: Math.min(120, (textItem.fontSize || 42) + 4),
                              })
                            }}
                            className="w-7 h-7 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-black flex items-center justify-center border border-slate-700 cursor-pointer shrink-0"
                            title="Aumentar fonte (+4px)"
                          >
                            +
                          </button>
                        </div>

                        {/* Atalhos Rápidos de Tamanho de Fonte */}
                        <div className="flex gap-1 pt-0.5">
                          {[24, 32, 42, 54, 72].map((size) => (
                            <button
                              key={size}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleUpdateFloatingText(textItem.id, { fontSize: size })
                              }}
                              className={`flex-1 py-1 rounded text-[10px] font-bold transition cursor-pointer ${
                                Math.abs((textItem.fontSize || 42) - size) <= 2
                                  ? 'bg-orange-600 text-white font-black shadow-sm'
                                  : 'bg-slate-800 text-slate-400 hover:text-white'
                              }`}
                            >
                              {size}px
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Cor do Texto Principal */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="pt-2 border-t border-slate-800/80 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-slate-400">Cor do Texto</span>
                          <div className="flex items-center gap-1">
                            {[
                              { color: '#ffffff', label: 'Branco' },
                              { color: '#000000', label: 'Preto' },
                              { color: '#fde047', label: 'Amarelo' },
                              { color: '#dc2626', label: 'Vermelho' },
                              { color: '#142c67', label: 'Azul' },
                            ].map((c) => (
                              <button
                                key={c.color}
                                type="button"
                                onClick={() =>
                                  handleUpdateFloatingText(textItem.id, { color: c.color })
                                }
                                style={{ backgroundColor: c.color }}
                                className={`w-5 h-5 rounded-md border transition cursor-pointer ${
                                  (textItem.color || '#ffffff').toLowerCase() === c.color
                                    ? 'ring-2 ring-orange-400 border-white scale-110'
                                    : 'border-slate-600 opacity-85 hover:opacity-100'
                                }`}
                                title={c.label}
                              />
                            ))}
                          </div>
                        </div>
                        <div className="flex items-center justify-end">
                          <HexColorControl
                            value={textItem.color || '#ffffff'}
                            defaultValue="#ffffff"
                            onChange={(color) =>
                              handleUpdateFloatingText(textItem.id, { color })
                            }
                            title="Cor personalizada do texto"
                          />
                        </div>
                      </div>

                      {/* Cor de Fundo do Texto (Opcional — Estilo Faixa Arredondada por Linha) */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="pt-2 border-t border-slate-800/80 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-slate-400">Fundo do Texto</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateFloatingText(textItem.id, { backgroundColor: '' })
                              }
                              className={`px-1.5 h-5 rounded-md border text-[9.5px] font-bold transition cursor-pointer ${
                                !textItem.backgroundColor
                                  ? 'bg-orange-500/20 border-orange-400 text-orange-300'
                                  : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                              }`}
                              title="Remover fundo do texto"
                            >
                              Sem
                            </button>
                            {[
                              { color: '#161b6d', label: 'Azul Marinho' },
                              { color: '#d90429', label: 'Vermelho' },
                              { color: '#0f172a', label: 'Preto' },
                              { color: '#15803d', label: 'Verde' },
                              { color: '#facc15', label: 'Amarelo' },
                            ].map((c) => (
                              <button
                                key={c.color}
                                type="button"
                                onClick={() =>
                                  handleUpdateFloatingText(textItem.id, { backgroundColor: c.color })
                                }
                                style={{ backgroundColor: c.color }}
                                className={`w-5 h-5 rounded-md border transition cursor-pointer ${
                                  (textItem.backgroundColor || '').toLowerCase() === c.color
                                    ? 'ring-2 ring-orange-400 border-white scale-110'
                                    : 'border-slate-600 opacity-85 hover:opacity-100'
                                }`}
                                title={c.label}
                              />
                            ))}
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-slate-500">
                            {textItem.backgroundColor ? 'Cor personalizada:' : 'Escolha uma cor para ativar'}
                          </span>
                          <HexColorControl
                            value={textItem.backgroundColor || '#161b6d'}
                            defaultValue="#161b6d"
                            onChange={(backgroundColor) =>
                              handleUpdateFloatingText(textItem.id, { backgroundColor })
                            }
                            title="Cor personalizada do fundo do texto"
                          />
                        </div>
                      </div>

                      {/* Destacar Palavra ou Data (Ex: 06/12/2026 em outra cor/itálico) */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="pt-2 border-t border-slate-800/80 space-y-2 bg-slate-950/60 rounded-xl p-2.5 border border-slate-800"
                      >
                        <div className="flex items-center justify-between text-[10.5px]">
                          <span className="font-black text-orange-400 flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            Destacar Palavra / Data
                          </span>
                          <span className="text-[9.5px] text-slate-500">ou use *trecho*</span>
                        </div>

                        <input
                          type="text"
                          value={textItem.highlightText || ''}
                          onChange={(e) =>
                            handleUpdateFloatingText(textItem.id, {
                              highlightText: e.target.value,
                              highlightColor: textItem.highlightColor || '#ffffff',
                              highlightItalic:
                                textItem.highlightItalic !== undefined
                                  ? textItem.highlightItalic
                                  : true,
                              highlightScale: textItem.highlightScale || 1.1,
                            })
                          }
                          placeholder="Ex: 06/12/2026"
                          className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 focus:border-orange-500 rounded-lg text-xs font-bold text-white placeholder-slate-500 outline-none"
                        />

                        {(textItem.highlightText || /\*[^*]+\*/.test(textItem.text)) && (
                          <div className="space-y-2 pt-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10.5px] font-semibold text-slate-400">
                                Cor do Destaque
                              </span>
                              <div className="flex items-center gap-1">
                                {[
                                  { color: '#ffffff', label: 'Branco' },
                                  { color: '#fde047', label: 'Amarelo' },
                                  { color: '#000000', label: 'Preto' },
                                  { color: '#dc2626', label: 'Vermelho' },
                                ].map((c) => (
                                  <button
                                    key={c.color}
                                    type="button"
                                    onClick={() =>
                                      handleUpdateFloatingText(textItem.id, {
                                        highlightColor: c.color,
                                      })
                                    }
                                    style={{ backgroundColor: c.color }}
                                    className={`w-5 h-5 rounded-md border transition cursor-pointer ${
                                      (textItem.highlightColor || '#ffffff').toLowerCase() ===
                                      c.color
                                        ? 'ring-2 ring-orange-400 border-white scale-110'
                                        : 'border-slate-600 opacity-85'
                                    }`}
                                    title={c.label}
                                  />
                                ))}
                              </div>
                            </div>

                            <div className="flex items-center justify-end">
                              <HexColorControl
                                value={textItem.highlightColor || '#ffffff'}
                                defaultValue="#ffffff"
                                onChange={(color) =>
                                  handleUpdateFloatingText(textItem.id, { highlightColor: color })
                                }
                                title="Cor personalizada do destaque"
                              />
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateFloatingText(textItem.id, {
                                    highlightItalic: !(textItem.highlightItalic ?? true),
                                  })
                                }
                                className={`px-2 py-1 rounded-lg text-[10.5px] font-bold italic border transition cursor-pointer ${
                                  (textItem.highlightItalic ?? true)
                                    ? 'bg-orange-600 text-white border-orange-500'
                                    : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                                }`}
                              >
                                Itálico
                              </button>

                              <div className="flex-1 flex items-center gap-1">
                                {[
                                  { label: '100%', val: 1 },
                                  { label: '110%', val: 1.1 },
                                  { label: '120%', val: 1.2 },
                                  { label: '130%', val: 1.3 },
                                ].map((opt) => (
                                  <button
                                    key={opt.val}
                                    type="button"
                                    onClick={() =>
                                      handleUpdateFloatingText(textItem.id, {
                                        highlightScale: opt.val,
                                      })
                                    }
                                    className={`flex-1 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                                      Math.abs((textItem.highlightScale ?? 1.08) - opt.val) < 0.04
                                        ? 'bg-orange-500/20 border-orange-500 text-orange-300'
                                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Sombra, Contorno e Espaçamento entre Linhas */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="pt-2 border-t border-slate-800/80 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateFloatingText(textItem.id, {
                                hasShadow: !textItem.hasShadow,
                              })
                            }
                            className={`flex-1 py-1.5 px-2 rounded-lg text-[10.5px] font-bold border transition cursor-pointer ${
                              textItem.hasShadow
                                ? 'bg-orange-600 text-white border-orange-500'
                                : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
                            }`}
                          >
                            Sombra: {textItem.hasShadow ? 'ON' : 'OFF'}
                          </button>

                          <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800">
                            {[
                              { label: 'Justo', val: 0.96 },
                              { label: 'Normal', val: 1.08 },
                              { label: 'Aberto', val: 1.28 },
                            ].map((lh) => (
                              <button
                                key={lh.val}
                                type="button"
                                onClick={() =>
                                  handleUpdateFloatingText(textItem.id, { lineHeight: lh.val })
                                }
                                className={`px-1.5 py-1 rounded text-[10px] font-bold transition cursor-pointer ${
                                  Math.abs((textItem.lineHeight ?? 1.08) - lh.val) < 0.04
                                    ? 'bg-orange-600 text-white'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                                title="Espaçamento entre linhas"
                              >
                                {lh.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10.5px] font-semibold text-slate-400 shrink-0">
                            Contorno ({textItem.strokeWidth || 0}px)
                          </span>
                          <input
                            type="range"
                            min="0"
                            max="8"
                            step="1"
                            value={textItem.strokeWidth || 0}
                            onChange={(e) =>
                              handleUpdateFloatingText(textItem.id, {
                                strokeWidth: Number(e.target.value),
                                strokeColor: textItem.strokeColor || '#000000',
                              })
                            }
                            className="flex-1 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                          />
                          {(textItem.strokeWidth || 0) > 0 && (
                            <input
                              type="color"
                              value={textItem.strokeColor || '#000000'}
                              onChange={(e) =>
                                handleUpdateFloatingText(textItem.id, {
                                  strokeColor: e.target.value,
                                })
                              }
                              className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 p-0 shrink-0"
                              title="Cor do contorno"
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ABA 3: CORES & TEMA */}
          {activeTab === 'theme' && (
            <div className="space-y-2.5">
              <div className="p-2.5 bg-slate-950/70 rounded-xl border border-slate-800 space-y-2.5 text-xs text-slate-300">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-white text-[11px]">Cores do Encarte</h4>
                  <span className="text-[10px] text-orange-400 font-semibold">Personalizável</span>
                </div>
                
                {/* Cor do Fundo / Canvas */}
                <div className="flex items-center justify-between p-2.5 bg-slate-950 rounded-xl border border-slate-800">
                  <span className="text-slate-300 font-medium">Plano de Fundo (Canvas):</span>
                  <HexColorControl
                    value={flyer.canvasBgColor || '#ffffff'}
                    defaultValue="#ffffff"
                    onChange={(color) => handleUpdateFlyerCardSettings({ canvasBgColor: color, bgType: 'color' })}
                    title="Alterar cor de fundo do encarte"
                  />
                </div>

                {/* Etiqueta de Preço */}
                <div className="flex items-center justify-between p-2.5 bg-slate-950 rounded-xl border border-slate-800">
                  <span className="text-slate-300 font-medium">Etiqueta de Preço:</span>
                  <HexColorControl
                    value={flyer.priceTagBgColor || selectedTheme?.secondaryColor || '#800000'}
                    defaultValue="#800000"
                    onChange={(color) => handleUpdateFlyerCardSettings({ priceTagBgColor: color })}
                    title="Alterar cor da etiqueta de preço"
                  />
                </div>

                {/* Cor de Fundo do Card */}
                <div className="flex items-center justify-between p-2.5 bg-slate-950 rounded-xl border border-slate-800">
                  <span className="text-slate-300 font-medium">Fundo dos Cards:</span>
                  <HexColorControl
                    value={flyer.cardBgColor || '#ffffff'}
                    defaultValue="#ffffff"
                    onChange={(color) => handleUpdateFlyerCardSettings({ cardBgColor: color })}
                    title="Alterar cor do fundo do card"
                  />
                </div>

                {/* Cor do Nome do Produto (Texto) */}
                <div className="flex items-center justify-between p-2.5 bg-slate-950 rounded-xl border border-slate-800">
                  <div className="flex flex-col">
                    <span className="text-slate-300 font-medium">Nome do Produto (Texto):</span>
                    <span className="text-[10px] text-slate-500">Cor do título/descrição</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1">
                      {[
                        { color: '#020617', label: 'Preto' },
                        { color: '#ffffff', label: 'Branco' },
                        { color: '#334155', label: 'Cinza' },
                      ].map((c) => (
                        <button
                          key={c.color}
                          type="button"
                          onClick={() => handleUpdateFlyerCardSettings({ productTitleColor: c.color })}
                          style={{ backgroundColor: c.color }}
                          className={`w-4 h-4 rounded-full border transition-all cursor-pointer ${
                            (flyer.productTitleColor || '#020617') === c.color
                              ? 'scale-110 ring-2 ring-orange-400 border-white'
                              : 'border-white/20 opacity-80'
                          }`}
                          title={c.label}
                        />
                      ))}
                    </div>
                    <HexColorControl
                      value={flyer.productTitleColor || '#020617'}
                      defaultValue="#020617"
                      onChange={(color) => handleUpdateFlyerCardSettings({ productTitleColor: color })}
                      title="Alterar cor do nome do produto"
                    />
                  </div>
                </div>

                {/* Cor do Texto do Preço (R$) */}
                <div className="flex items-center justify-between p-2.5 bg-slate-950 rounded-xl border border-slate-800">
                  <div className="flex flex-col">
                    <span className="text-slate-300 font-medium">Texto do Preço (R$):</span>
                    <span className="text-[10px] text-slate-500">Cor dos números na etiqueta</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1">
                      {[
                        { color: '#ffffff', label: 'Branco' },
                        { color: '#fde047', label: 'Amarelo' },
                        { color: '#020617', label: 'Preto' },
                      ].map((c) => (
                        <button
                          key={c.color}
                          type="button"
                          onClick={() => handleUpdateFlyerCardSettings({ priceTagTextColor: c.color })}
                          style={{ backgroundColor: c.color }}
                          className={`w-4 h-4 rounded-full border transition-all cursor-pointer ${
                            (flyer.priceTagTextColor || '#ffffff') === c.color
                              ? 'scale-110 ring-2 ring-orange-400 border-white'
                              : 'border-white/20 opacity-80'
                          }`}
                          title={c.label}
                        />
                      ))}
                    </div>
                    <HexColorControl
                      value={flyer.priceTagTextColor || '#ffffff'}
                      defaultValue="#ffffff"
                      onChange={(color) => handleUpdateFlyerCardSettings({ priceTagTextColor: color })}
                      title="Alterar cor do texto do preço"
                    />
                  </div>
                </div>

                {flyersList.length > 1 && (
                  <button
                    type="button"
                    onClick={handleApplyColorsToAllSlides}
                    className="w-full py-2.5 px-3 rounded-xl bg-orange-500/10 hover:bg-orange-500/20 text-orange-400 hover:text-orange-300 font-bold text-xs border border-orange-500/30 transition flex items-center justify-center gap-2 cursor-pointer shadow-sm mt-2"
                    title="Aplica a mesma paleta de cores a todas as lâminas deste carrossel"
                  >
                    <Palette className="w-3.5 h-3.5 text-orange-400" />
                    Aplicar cores em todas as {flyersList.length} lâminas
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ========================================================
            ÁREA DIREITA: BARRA SUPERIOR DIREITA + CANVAS + SELETOR LATERAL
            ======================================================== */}
        <div className="flex-1 min-w-0 w-full flex flex-col gap-2.5">
          {/* BARRA SUPERIOR EM LINHA ÚNICA: DESFAZER, NOME, FORMATO, CONVERSÃO, RESOLUÇÃO, SALVAR E PNG */}
          <div className="w-full flex flex-nowrap items-center justify-between gap-1.5 overflow-x-auto scrollbar-none whitespace-nowrap">
            {/* Status de Rascunho + Desfazer / Refazer */}
            <div className="inline-flex items-center gap-1 shrink-0">
              <div className="inline-flex items-center p-0.5 bg-slate-900/85 border border-slate-800 rounded-xl backdrop-blur shrink-0">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={historyCounts.past === 0}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition cursor-pointer"
                  title={`Desfazer (Ctrl+Z)${historyCounts.past > 0 ? ` • ${historyCounts.past} etapas` : ''}`}
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={historyCounts.future === 0}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition cursor-pointer"
                  title="Refazer (Ctrl+Y)"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {draftSavedAt && !saveSuccess && (
                <span
                  className="hidden 2xl:inline-flex items-center gap-1 px-1.5 py-1 rounded-lg bg-slate-900/75 border border-slate-800/90 text-[10px] font-medium text-slate-400 shrink-0"
                  title={`Rascunho salvo automaticamente às ${new Date(draftSavedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  {new Date(draftSavedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>

            <div className="inline-flex flex-nowrap items-center justify-end gap-1 bg-slate-900/85 border border-slate-800 rounded-xl px-1.5 py-1 backdrop-blur shrink-0">
            {/* Nome da Campanha */}
            <div className="relative flex items-center w-[135px] 2xl:w-[175px] shrink-0">
              <Type className="w-3 h-3 text-orange-400 absolute left-2 pointer-events-none" />
              <input
                type="text"
                value={flyer.title}
                onChange={(e) => setFlyer((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="Nome da Campanha"
                className="w-full bg-slate-950/90 text-white font-semibold text-[11px] pl-6 pr-2 py-1 rounded-lg border border-slate-800 focus:border-orange-500 outline-none transition truncate"
                title="Editar nome do encarte"
              />
            </div>

            {/* Formato: Post vs Story */}
            <div className="inline-flex items-center p-0.5 bg-slate-950 rounded-lg border border-slate-800 text-[10.5px] font-bold shrink-0 relative">
              <button
                type="button"
                onClick={() => handleToggleFormat('POST_1080x1350')}
                className={`relative px-1.5 py-1 rounded-md transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap z-10 ${
                  !isStory ? 'text-white' : 'text-slate-400 hover:text-white'
                }`}
                title="Formato Feed: 1080×1350"
              >
                {!isStory && (
                  <motion.div
                    layoutId="activeFormatPill"
                    transition={{ type: 'spring', damping: 26, stiffness: 380 }}
                    className="absolute inset-0 bg-orange-600 rounded-md z-0"
                  />
                )}
                <LayoutGrid className="w-3 h-3 relative z-10" />
                <span className="relative z-10">Post</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleFormat('STORY_1080x1920')}
                className={`relative px-1.5 py-1 rounded-md transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap z-10 ${
                  isStory ? 'text-white' : 'text-slate-400 hover:text-white'
                }`}
                title="Formato Story: 1080×1920"
              >
                {isStory && (
                  <motion.div
                    layoutId="activeFormatPill"
                    transition={{ type: 'spring', damping: 26, stiffness: 380 }}
                    className="absolute inset-0 bg-orange-600 rounded-md z-0"
                  />
                )}
                <Smartphone className="w-3 h-3 relative z-10" />
                <span className="relative z-10">Story</span>
              </button>
            </div>

            {/* Conversão Inteligente Post ↔ Story */}
            <button
              type="button"
              onClick={() => setIsSmartConvertOpen(true)}
              className="px-1.5 py-1 rounded-lg bg-slate-950 hover:bg-orange-600/20 border border-orange-500/35 text-orange-300 hover:text-orange-200 font-bold text-[10.5px] flex items-center gap-1 transition cursor-pointer shrink-0 whitespace-nowrap"
              title={`Converter todas as camadas para ${isStory ? 'Post (1080×1350)' : 'Story (1080×1920)'} com capa e layout ajustados`}
            >
              <ArrowLeftRight className="w-3 h-3 shrink-0" />
              <span>{isStory ? 'Gerar Post' : 'Gerar Story'}</span>
            </button>

            {/* Resolução */}
            <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-950 rounded-lg border border-slate-800 text-[10px] font-bold shrink-0">
              <button
                type="button"
                onClick={() => setExportQuality('2x')}
                className={`px-1.5 py-0.5 rounded transition cursor-pointer ${
                  exportQuality === '2x'
                    ? 'bg-amber-500 text-slate-950 font-black'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Ultra HD 2K"
              >
                2K
              </button>
              <button
                type="button"
                onClick={() => setExportQuality('3x')}
                className={`px-1.5 py-0.5 rounded transition cursor-pointer ${
                  exportQuality === '3x'
                    ? 'bg-amber-500 text-slate-950 font-black'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Super 4K"
              >
                4K
              </button>
              <button
                type="button"
                onClick={() => setExportQuality('1x')}
                className={`px-1.5 py-0.5 rounded transition cursor-pointer ${
                  exportQuality === '1x'
                    ? 'bg-amber-500 text-slate-950 font-black'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="HD 1080px"
              >
                HD
              </button>
            </div>

            {/* Salvar */}
            <button
              onClick={handleSave}
              disabled={isSaving}
              className={`px-2 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1 transition cursor-pointer shrink-0 whitespace-nowrap ${
                saveSuccess
                  ? 'bg-emerald-600 text-white'
                  : isSaving
                  ? 'bg-slate-800 text-slate-400 cursor-wait'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/80'
              }`}
              title="Salvar campanha (Ctrl+S)"
            >
              {saveSuccess ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : isSaving ? (
                <RefreshCw className="w-3.5 h-3.5 text-orange-400 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5 text-orange-400" />
              )}
              <span>
                {saveSuccess
                  ? 'Salvo'
                  : isSaving
                  ? 'Salvando...'
                  : flyersList.length > 1
                  ? `Salvar (${flyersList.length})`
                  : 'Salvar'}
              </span>
            </button>

            {/* Baixar PNG */}
            <button
              onClick={() => handleExportPng()}
              disabled={isExporting}
              className="px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold text-[11px] flex items-center gap-1 transition cursor-pointer shrink-0 whitespace-nowrap"
              title={`Baixar PNG #${activeFlyerIndex + 1}`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>PNG #{activeFlyerIndex + 1}</span>
            </button>

            {flyersList.length > 1 && (
              <button
                onClick={handleExportAllFlyers}
                disabled={isExporting}
                className="px-2 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-amber-500/30 text-amber-300 font-bold text-[11px] flex items-center gap-1 transition cursor-pointer shrink-0 whitespace-nowrap"
                title="Baixar todas as imagens"
              >
                <FolderDown className="w-3.5 h-3.5" />
                <span>Todas</span>
              </button>
            )}
            </div>
          </div>

          {/* Banner de Restauração de Rascunho Local */}
          {pendingDraft && (
            <div className="w-full px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-amber-200 min-w-0">
                <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">
                  Rascunho automático de{' '}
                  <b>
                    {new Date(pendingDraft.savedAt).toLocaleString('pt-BR', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </b>{' '}
                  ({pendingDraft.layersCount} {pendingDraft.layersCount === 1 ? 'camada' : 'camadas'}) encontrado.
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleRestoreDraft}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] flex items-center gap-1 transition cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Restaurar
                </button>
                <button
                  type="button"
                  onClick={handleDiscardDraft}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-bold text-[11px] transition cursor-pointer"
                >
                  Descartar
                </button>
              </div>
            </div>
          )}

          {canvasViewMode === 'all' ? (
            /* ========================================================
               MODO CARROSSEL DE ENCARTES (POST & STORY CAROUSEL)
               ======================================================== */
            <div className="w-full flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 bg-slate-900/90 px-3 py-2 rounded-xl border border-slate-800 backdrop-blur">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-orange-500" />
                  <h3 className="text-xs font-black text-white">
                    Carrossel ({flyersList.length} Imagens)
                  </h3>
                  <span className="px-2 py-0.5 bg-slate-800 rounded-md text-[11px] font-bold text-amber-300">
                    #{activeFlyerIndex + 1} de {flyersList.length}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleAddNewFlyer}
                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-orange-400 text-xs font-bold rounded-lg transition cursor-pointer flex items-center gap-1 border border-slate-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Nova
                  </button>
                  <button
                    type="button"
                    onClick={() => setCanvasViewMode('single')}
                    className="px-2.5 py-1 bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold rounded-lg transition cursor-pointer flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Focar #{activeFlyerIndex + 1}
                  </button>
                </div>
              </div>

              {/* Trilho Interativo do Carrossel com Setas Flutuantes */}
              <div className="relative w-full max-w-full overflow-hidden group">
                {flyersList.length > 1 && (
                  <button
                    type="button"
                    onClick={handleCarouselPrev}
                    className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-slate-900/95 hover:bg-orange-600 border border-slate-700 text-white shadow-xl flex items-center justify-center transition-all cursor-pointer"
                    title="Imagem anterior"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                )}

                {flyersList.length > 1 && (
                  <button
                    type="button"
                    onClick={handleCarouselNext}
                    className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-slate-900/95 hover:bg-orange-600 border border-slate-700 text-white shadow-xl flex items-center justify-center transition-all cursor-pointer"
                    title="Próxima imagem"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                )}

                <div
                  ref={carouselRef}
                  className="flex gap-4 overflow-x-auto pb-4 pt-1 px-12 w-full items-center justify-start scroll-smooth snap-x snap-mandatory scrollbar-thin"
                >
                  {flyersList.map((f, idx) => {
                    const isSelected = activeFlyerIndex === idx
                    const fTheme = themes.find((t) => t.id === f.themeId) || selectedTheme
                    const fIsStory = f.format === 'STORY_1080x1920'
                    const fMax = fIsStory ? 8 : 9

                    return (
                      <div
                        key={f.id || idx}
                        onClick={() => handleScrollCarousel(idx)}
                        className={`flex flex-col items-center gap-2 shrink-0 p-2.5 rounded-2xl transition-all cursor-pointer snap-center ${
                          isSelected
                            ? 'bg-slate-900 border-2 border-orange-500 shadow-xl ring-2 ring-orange-500/20'
                            : 'bg-slate-900/60 border border-slate-800 hover:border-slate-600 opacity-85 hover:opacity-100'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full px-1 gap-2">
                          <span className="text-xs font-black text-white flex items-center gap-1.5">
                            <span
                              className={`w-2 h-2 rounded-full ${isSelected ? 'bg-orange-500' : 'bg-slate-600'}`}
                            />
                            #{idx + 1}
                            <span className="text-[10px] font-mono text-slate-400 font-semibold">
                              {(f.items || []).length}/{fMax}
                            </span>
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleDuplicateFlyerAtIndex(idx)
                              }}
                              className="p-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
                              title={`Duplicar Imagem #${idx + 1}`}
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleRemoveFlyer(idx)
                              }}
                              className="p-1 rounded-md bg-slate-800 hover:bg-red-600/80 text-slate-300 hover:text-white transition cursor-pointer"
                              title={`Excluir Imagem #${idx + 1}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div
                          className="relative overflow-hidden rounded-xl border border-slate-800 shadow-lg flex justify-center bg-slate-950 p-1.5"
                          style={{
                            width: `${1080 * 0.36 + 12}px`,
                            height: `${(fIsStory ? 1920 : 1350) * 0.36 + 12}px`,
                          }}
                        >
                          <FlyerCanvas
                            flyer={f}
                            theme={fTheme}
                            scale={0.36}
                            topOffset={f.cardsTopOffset || (fIsStory ? 550 : 480)}
                            cardWidth={f.cardWidth}
                            cardHeight={f.cardHeight || (fIsStory ? 315 : 230)}
                            floatingTexts={f.floatingTexts}
                          />
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setActiveFlyerIndex(idx)
                            setCanvasViewMode('single')
                          }}
                          className={`w-full py-1.5 rounded-lg text-xs font-bold transition cursor-pointer text-center ${
                            isSelected
                              ? 'bg-orange-600 text-white'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                          }`}
                        >
                          {isSelected ? 'Editando' : 'Editar esta imagem'}
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          ) : (
            /* ========================================================
               MODO FOCO: IMAGEM + BARRA COM DUPLICAR/EXCLUIR + SELETOR LATERAL
               ======================================================== */
            <div className="w-full flex flex-col lg:flex-row items-center lg:items-start justify-center gap-3">
              {/* Coluna da Imagem Ativa */}
              <div className="flex flex-col items-center min-w-0 max-w-full">
                {/* Barra da Imagem (Tudo em 1 Linha) */}
                <div
                  style={{ width: `${Math.max(480, 1080 * canvasScale + 12)}px`, maxWidth: '100%' }}
                  className="bg-slate-900/85 border border-slate-800 rounded-xl px-2 py-1 flex items-center justify-between gap-2 mb-2 backdrop-blur overflow-x-auto scrollbar-none whitespace-nowrap"
                >
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className="px-1.5 py-0.5 rounded-md bg-slate-950 text-slate-300 text-[10.5px] font-semibold border border-slate-800 flex items-center gap-1 shrink-0"
                      title={isStory ? 'Story 1080×1920 px' : 'Post 1080×1350 px'}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-orange-500 shrink-0" />
                      <span>
                        {flyersList.length > 1 ? `#${activeFlyerIndex + 1} ` : ''}
                        {isStory ? 'Story' : 'Post'}
                      </span>
                    </span>

                    <button
                      type="button"
                      onClick={() => handleAddFloatingText()}
                      className="px-2 py-0.5 rounded-md bg-orange-600 hover:bg-orange-500 text-white font-bold text-[10.5px] flex items-center gap-1 transition cursor-pointer shrink-0"
                      title="Adicionar texto livre"
                    >
                      <Type className="w-3 h-3 shrink-0" />
                      <span>+ Texto</span>
                    </button>

                    <div className="h-3.5 w-px bg-slate-800 mx-0.5 shrink-0" />

                    {/* Duplicar esta imagem */}
                    <button
                      type="button"
                      onClick={handleDuplicateCurrentFlyer}
                      className="px-1.5 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-semibold text-[10.5px] flex items-center gap-1 transition cursor-pointer border border-slate-700/70 shrink-0"
                      title="Duplicar esta imagem"
                    >
                      <Copy className="w-3 h-3 text-amber-400 shrink-0" />
                      <span>Duplicar</span>
                    </button>

                    {/* Excluir esta imagem */}
                    <button
                      type="button"
                      onClick={() => handleRemoveFlyer(activeFlyerIndex)}
                      className="group px-1.5 py-0.5 rounded-md bg-slate-800 hover:bg-red-600/90 text-slate-300 hover:text-white font-semibold text-[10.5px] flex items-center gap-1 transition cursor-pointer border border-slate-700/70 hover:border-red-500 shrink-0"
                      title={flyersList.length > 1 ? 'Excluir esta imagem' : 'Limpar produtos e textos desta imagem'}
                    >
                      <Trash2 className="w-3 h-3 text-red-400 group-hover:text-white shrink-0" />
                      <span>Excluir</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => setCanvasScale((prev) => Math.max(0.25, Number((prev - 0.05).toFixed(2))))}
                      className="p-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer shrink-0"
                      title="Reduzir Zoom"
                    >
                      <ZoomOut className="w-3 h-3" />
                    </button>

                    <span className="text-[10.5px] font-bold text-slate-300 w-8 text-center font-mono shrink-0">
                      {Math.round(canvasScale * 100)}%
                    </span>

                    <button
                      onClick={() => setCanvasScale((prev) => Math.min(1, Number((prev + 0.05).toFixed(2))))}
                      className="p-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer shrink-0"
                      title="Aumentar Zoom"
                    >
                      <ZoomIn className="w-3 h-3" />
                    </button>

                    <button
                      onClick={() => setCanvasScale(isStory ? 0.38 : 0.48)}
                      className="px-1.5 py-0.5 text-[10.5px] font-semibold rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer shrink-0"
                      title="Encaixar na tela"
                    >
                      Encaixar
                    </button>
                  </div>
                </div>

                {/* Viewport de Renderização */}
                <div
                  className="relative overflow-hidden rounded-2xl border border-slate-800 shadow-2xl flex justify-center bg-slate-950 p-1.5 transition-all duration-300"
                  style={{
                    width: '100%',
                    maxWidth: `${1080 * canvasScale + 12}px`,
                    height: `${(isStory ? 1920 : 1350) * canvasScale + 12}px`,
                  }}
                >
                  <FlyerCanvas
                    ref={canvasRef}
                    flyer={flyer}
                    theme={selectedTheme}
                    scale={canvasScale}
                    topOffset={cardsTopOffset}
                    cardWidth={flyer.cardWidth}
                    cardHeight={cardHeight}
                    onRemoveItem={handleRemoveItem}
                    onSetFeaturedItem={handleSetItemAsFeatured}
                    floatingTexts={floatingTexts}
                    onUpdateFloatingText={handleUpdateFloatingText}
                    onRemoveFloatingText={handleRemoveFloatingText}
                    activeFloatingTextId={activeFloatingTextId}
                    onSelectFloatingText={setActiveFloatingTextId}
                  />
                </div>
              </div>

              {/* SELETOR DE IMAGENS AO LADO DO ENCARTE */}
              <aside className="w-full lg:w-[138px] shrink-0 bg-slate-900/80 border border-slate-800 rounded-2xl p-2 flex flex-col gap-2 lg:sticky lg:top-16 lg:max-h-[calc(100vh-145px)]">
                <div className="flex items-center justify-between gap-1 px-0.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <Layers className="w-3 h-3 text-orange-400" />
                    Imagens ({flyersList.length})
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleAddNewFlyer}
                  className="w-full py-1.5 px-2 rounded-lg bg-orange-500/10 hover:bg-orange-500/20 text-orange-400 hover:text-orange-300 border border-dashed border-orange-500/40 text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer shrink-0"
                  title="Adicionar nova imagem ao encarte"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova</span>
                </button>

                {/* Lista Selecionável de Imagens */}
                <div className="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-x-hidden lg:overflow-y-auto scrollbar-thin pb-1 lg:pb-0">
                  {flyersList.map((f, idx) => {
                    const isSelected = activeFlyerIndex === idx
                    const fTheme = themes.find((t) => t.id === f.themeId) || selectedTheme
                    const fIsStory = f.format === 'STORY_1080x1920'
                    const fMax = fIsStory ? 8 : 9
                    const thumbScale = 0.1
                    const thumbW = Math.round(1080 * thumbScale)
                    const thumbH = Math.round((fIsStory ? 1920 : 1350) * thumbScale)

                    return (
                      <button
                        key={f.id || idx}
                        type="button"
                        onClick={() => setActiveFlyerIndex(idx)}
                        className={`group relative flex flex-col items-center p-1.5 rounded-xl border transition cursor-pointer shrink-0 w-[120px] lg:w-full text-left ${
                          isSelected
                            ? 'bg-orange-600/15 border-orange-500 ring-1 ring-orange-500/50 shadow'
                            : 'bg-slate-950/70 border-slate-800 hover:border-slate-600 hover:bg-slate-800/70'
                        }`}
                        title={`Selecionar Imagem #${idx + 1} para editar`}
                      >
                        {/* Miniatura Visual Real do Encarte */}
                        <div
                          className={`rounded-lg overflow-hidden border relative mb-1.5 bg-slate-950 shrink-0 ${
                            isSelected ? 'border-orange-400/70' : 'border-slate-700/80'
                          }`}
                          style={{
                            width: `${thumbW}px`,
                            height: `${thumbH}px`,
                          }}
                        >
                          <div className="pointer-events-none absolute inset-0 flex justify-center">
                            <FlyerCanvas
                              flyer={f}
                              theme={fTheme}
                              scale={thumbScale}
                              topOffset={
                                isSelected
                                  ? cardsTopOffset
                                  : f.cardsTopOffset || (fIsStory ? 550 : 480)
                              }
                              cardWidth={f.cardWidth}
                              cardHeight={
                                isSelected
                                  ? cardHeight
                                  : f.cardHeight || (fIsStory ? 315 : 230)
                              }
                              floatingTexts={f.floatingTexts}
                            />
                          </div>

                          <div className="absolute inset-x-1 bottom-1 z-10 flex items-center justify-between pointer-events-none">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-black shadow ${
                                isSelected
                                  ? 'bg-orange-600 text-white'
                                  : 'bg-slate-950/85 text-slate-200'
                              }`}
                            >
                              #{idx + 1}
                            </span>
                            <span className="px-1 py-0.5 rounded bg-black/75 text-[9px] font-mono font-bold text-white">
                              {(f.items || []).length}/{fMax}
                            </span>
                          </div>
                        </div>

                        <div className="w-full flex items-center justify-between px-0.5">
                          <span
                            className={`text-[10px] font-bold truncate ${
                              isSelected ? 'text-orange-300' : 'text-slate-400 group-hover:text-slate-200'
                            }`}
                          >
                            {fIsStory ? 'Story' : 'Post'} #{idx + 1}
                          </span>
                          {isSelected && (
                            <span className="w-1.5 h-1.5 rounded-full bg-orange-500 shrink-0" />
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>

                {flyersList.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setCanvasViewMode('all')}
                    className="w-full py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-[10.5px] font-bold flex items-center justify-center gap-1 transition cursor-pointer shrink-0"
                    title="Visualizar todas as imagens em Carrossel"
                  >
                    <Eye className="w-3 h-3 text-orange-400" />
                    <span>Carrossel</span>
                  </button>
                )}
              </aside>
            </div>
          )}
        </div>
      </div>

      {/* ========================================================
          MODAL DE SELEÇÃO RÁPIDA DE PRODUTO
          ======================================================== */}
      <AnimatePresence>
        {(activeSlotIndex !== null || isAddingProduct) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleCloseProductModal}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 15 }}
              transition={{ type: 'spring', damping: 25, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-slate-700 w-full max-w-2xl rounded-3xl p-6 shadow-2xl"
            >
              {selectedProductForPrice ? (
                /* ========================================================
                   ETAPA 2: DEFINIR O VALOR DO PRODUTO COM MÁSCARA MONETÁRIA
                   ======================================================== */
                <div>
                  <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
                    <div>
                      <h3 className="text-xl font-black text-white flex items-center gap-2">
                        <Tag className="w-5 h-5 text-orange-500" />
                        Definir Preço do Produto
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Informe o valor que aparecerá na etiqueta deste card no encarte
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCloseProductModal}
                      className="text-slate-400 hover:text-white text-sm font-bold cursor-pointer"
                    >
                      ✕ Fechar
                    </button>
                  </div>

                  {/* Detalhes do Produto Escolhido */}
                  <div className="p-4 bg-slate-950/80 rounded-2xl border border-slate-800 flex items-center gap-4 mb-5">
                    <div className="w-20 h-20 rounded-xl bg-slate-900 border border-slate-700 p-2 flex items-center justify-center overflow-hidden shrink-0">
                      {selectedProductForPrice.imageUrl ? (
                        <img
                          src={selectedProductForPrice.imageUrl}
                          alt={selectedProductForPrice.name}
                          crossOrigin="anonymous"
                          className="max-h-full max-w-full object-contain filter drop-shadow"
                        />
                      ) : (
                        <ShoppingBag className="w-8 h-8 text-slate-600" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="text-base font-extrabold text-white block truncate">
                        {selectedProductForPrice.name}
                      </span>
                      <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                        <span className="px-2.5 py-0.5 bg-orange-500/20 text-orange-400 border border-orange-500/30 rounded-md text-[10px] font-bold">
                          {selectedProductForPrice.category || 'Geral'}
                        </span>
                        <span className="text-xs text-slate-400 font-semibold">
                          Unidade: <strong className="text-slate-200">{selectedProductForPrice.unit || 'un'}</strong>
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedProductForPrice(null)}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 hover:text-white rounded-xl border border-slate-700 transition cursor-pointer flex items-center gap-1.5 shrink-0"
                      title="Escolher outro produto"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Trocar</span>
                    </button>
                  </div>

                  {/* Bloco de Digitação do Preço com Máscara */}
                  <div className="p-6 bg-slate-800/40 border border-slate-700/80 rounded-3xl flex flex-col items-center justify-center mb-6">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                      Preço da Oferta (R$)
                    </label>

                    <div className="flex items-center justify-center gap-3">
                      <span className="text-3xl font-black text-amber-400">R$</span>
                      <input
                        type="text"
                        autoFocus
                        value={priceInput}
                        onChange={(e) => setPriceInput(formatCurrencyInput(e.target.value))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleConfirmProductWithPrice()
                          if (e.key === 'Escape') setSelectedProductForPrice(null)
                        }}
                        placeholder="0,00"
                        className="w-56 px-4 py-3 bg-slate-900 border-2 border-amber-500/80 focus:border-orange-500 rounded-2xl text-4xl font-black text-amber-300 text-center tracking-wider focus:outline-none shadow-2xl transition"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-2">
                      Digite os números para aplicar a máscara (ex: 998 vira 9,98 | 1990 vira 19,90)
                    </p>

                    {/* Atalhos de Preços Rápidos */}
                    <div className="flex items-center gap-2 flex-wrap justify-center mt-4">
                      {['4,99', '6,98', '9,98', '14,90', '19,90', '29,90', '49,90'].map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setPriceInput(chip)}
                          className="px-2.5 py-1 bg-slate-900/80 hover:bg-amber-500/20 text-slate-300 hover:text-amber-300 border border-slate-700 hover:border-amber-500/50 rounded-xl text-xs font-bold transition cursor-pointer"
                        >
                          R$ {chip}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Ações do Rodapé */}
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedProductForPrice(null)}
                      className="px-4 py-2.5 text-sm font-bold text-slate-400 hover:text-white transition flex items-center gap-2 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Voltar para Lista</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleConfirmProductWithPrice}
                      className="px-6 py-3 bg-orange-600 hover:bg-orange-500 text-white rounded-2xl text-sm font-black shadow-lg shadow-orange-600/30 flex items-center gap-2 transition cursor-pointer hover:scale-102"
                    >
                      <Check className="w-4 h-4" />
                      <span>Adicionar ao Encarte (Enter)</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* ========================================================
                   ETAPA 1: LISTA E BUSCA DOS PRODUTOS DA API
                   ======================================================== */
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-xl font-black text-white flex items-center gap-2">
                        <ShoppingBag className="w-5 h-5 text-orange-500" />
                        {isAddingProduct
                          ? `Adicionar Produto ao Encarte #${activeFlyerIndex + 1}`
                          : `Vincular Produto ao Card #${(activeSlotIndex ?? 0) + 1}`}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Selecione um produto cadastrado na API para exibir no encarte
                      </p>
                    </div>
                    <button
                      onClick={handleCloseProductModal}
                      className="text-slate-400 hover:text-white text-sm font-bold cursor-pointer"
                    >
                      ✕ Fechar
                    </button>
                  </div>

                  {/* Busca Rápida e Recarregar da API */}
                  <div className="flex items-center gap-2 mb-4">
                    <input
                      type="text"
                      autoFocus
                      placeholder="Filtrar por nome do produto..."
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      className="flex-1 px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-slate-400 focus:outline-none focus:border-orange-500"
                    />
                    <button
                      type="button"
                      onClick={reloadProducts}
                      className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-750 border border-slate-700 rounded-xl text-xs font-bold text-slate-300 hover:text-white flex items-center gap-1.5 transition cursor-pointer shrink-0"
                      title="Atualizar lista de produtos da API"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-orange-400" />
                      <span>Atualizar</span>
                    </button>
                  </div>

                  {/* Lista dos Produtos da API */}
                  {allProducts.length === 0 ? (
                    <div className="p-8 text-center bg-slate-800/40 border border-dashed border-slate-700 rounded-2xl text-slate-400">
                      <ShoppingBag className="w-10 h-10 mx-auto mb-2 text-slate-500 opacity-50" />
                      <p className="text-sm font-bold text-slate-300">Nenhum produto cadastrado na API</p>
                      <p className="text-xs text-slate-500 mt-1">
                        Cadastre produtos na aba "Produtos" para usá-los nos seus encartes.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1">
                      {allProducts
                        .filter((p) => p.name.toLowerCase().includes(productSearch.toLowerCase()))
                        .map((prod) => (
                          <button
                            key={prod.id}
                            onClick={() => handleSelectProductForSlot(prod)}
                            className="p-3 bg-slate-800/90 hover:bg-slate-750 border border-slate-700 hover:border-orange-500 rounded-2xl flex flex-col items-center text-center transition group cursor-pointer"
                          >
                            <div className="w-24 h-24 rounded-xl bg-slate-900 flex items-center justify-center p-2 mb-2">
                              <img
                                src={prod.imageUrl}
                                alt={prod.name}
                                crossOrigin="anonymous"
                                className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform"
                              />
                            </div>
                            <span className="text-xs font-bold text-white line-clamp-2 leading-tight">
                              {prod.name}
                            </span>
                            <span className="text-[10px] text-slate-400 mt-1">{prod.category}</span>
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal: Colar Lista / Importar Planilha CSV */}
      <ImportOffersModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        allProducts={allProducts}
        defaultItemsPerLayer={maxItems}
        activeSlideNumber={activeFlyerIndex + 1}
        totalSlides={flyersList.length}
        activeSlideItemCount={flyer.items.length}
        onProductCreated={(created) => setAllProducts((prev) => [created, ...prev])}
        onApplyImport={handleApplyOffersImport}
      />

      {/* Modal: Conversão Inteligente Post ↔ Story */}
      <SmartConvertModal
        isOpen={isSmartConvertOpen}
        onClose={() => setIsSmartConvertOpen(false)}
        flyersList={flyersList}
        themes={themes}
        currentTheme={selectedTheme}
        onConfirmConvert={handleConfirmSmartConvert}
      />

      {/* Modal: Editar Produto do Encarte (Nome, Foto, Preço) */}
      <EditFlyerItemModal
        isOpen={editingItemIndex !== null}
        item={editingItemIndex !== null ? items[editingItemIndex] || null : null}
        itemIndex={editingItemIndex}
        onClose={() => setEditingItemIndex(null)}
        onSave={handleSaveEditedItem}
      />
    </div>
  )
}
