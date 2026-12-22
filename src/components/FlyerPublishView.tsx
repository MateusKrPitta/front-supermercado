import { useState, useRef, useEffect, useMemo } from 'react'
import type { FC } from 'react'
import {
  ArrowLeft,
  Sparkles,
  Copy,
  Check,
  Download,
  Edit3,
  Calendar,
  Layers,
  ChevronLeft,
  ChevronRight,
  Flame,
  Users,
  Beef,
  Zap,
  ShoppingBag,
  Settings,
  RefreshCw,
  Share2,
  Film,
  Image as ImageIcon,
  Eye,
  FileDown,
  QrCode,
  ExternalLink,
  Globe,
  Loader2,
  Lock,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { toPng, toJpeg } from 'html-to-image'
import { jsPDF } from 'jspdf'
import QRCode from 'qrcode'
import type { Flyer, Theme } from '../types'
import { flyerService } from '../services/api'
import { getPlanConfig } from '../constants/plans'
import { FlyerCanvas } from './FlyerCanvas'
import {
  generateFlyerCaption,
  extractAllFlyerProducts,
  extractValidityString,
  extractAllFloatingTexts,
  type CaptionTone,
  type CaptionFormat,
  type CaptionGenerationResult,
} from '../services/aiCaptionService'
import { useToast } from '../context/ToastContext'
import { useAuth } from '../context/AuthContext'

interface FlyerPublishViewProps {
  flyer: Flyer
  themes?: Theme[]
  onBack: () => void
  onEdit: (flyer: Flyer) => void
}

export const FlyerPublishView: FC<FlyerPublishViewProps> = ({
  flyer,
  themes = [],
  onBack,
  onEdit,
}) => {
  const { toast } = useToast()
  const { company, isAdmin } = useAuth()
  const plan = useMemo(() => getPlanConfig(company?.planName), [company?.planName])
  const canExportPdf = isAdmin || plan.features.allowPdfExport
  const canUsePublicLink = isAdmin || plan.features.allowPublicLink
  const canvasRef = useRef<HTMLDivElement>(null)
  const variationIndexRef = useRef(0)

  // Extrair lâminas caso seja carrossel
  const slides = useMemo<Flyer[]>(() => {
    if (typeof flyer.serviceBadge === 'string' && flyer.serviceBadge.startsWith('{')) {
      try {
        const parsed = JSON.parse(flyer.serviceBadge)
        if (Array.isArray(parsed.slides) && parsed.slides.length > 0) {
          return parsed.slides
        }
      } catch {}
    }
    return [flyer]
  }, [flyer])

  const [activeSlideIndex, setActiveSlideIndex] = useState(0)
  const [selectedTone, setSelectedTone] = useState<CaptionTone>('promocional')
  const [selectedFormat, setSelectedFormat] = useState<CaptionFormat>(() =>
    flyer.format === 'STORY_1080x1920' ? 'reels' : slides.length > 1 ? 'carrossel' : 'reels'
  )
  const [extraInstructions, setExtraInstructions] = useState('')
  const [generatedCaption, setGeneratedCaption] = useState('')
  const [lastResultMeta, setLastResultMeta] = useState<Omit<CaptionGenerationResult, 'caption'> | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [isCopied, setIsCopied] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [isExportingPdf, setIsExportingPdf] = useState(false)
  const [showApiModal, setShowApiModal] = useState(false)
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [showPublicModal, setShowPublicModal] = useState(false)
  const [isTogglingPublic, setIsTogglingPublic] = useState(false)
  const [isPublic, setIsPublic] = useState(Boolean(flyer.isPublic))
  const [publicSlug, setPublicSlug] = useState<string | null>(flyer.publicSlug || null)
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('')

  const activeFlyerSlide = slides[activeSlideIndex] || flyer
  const selectedTheme = themes.find((t) => t.id === activeFlyerSlide.themeId) || themes[0]
  const allProducts = useMemo(() => extractAllFlyerProducts(flyer), [flyer])
  const allFloatingTexts = useMemo(() => extractAllFloatingTexts(flyer), [flyer])
  const validityText = useMemo(
    () => extractValidityString(flyer.validityText, allFloatingTexts),
    [flyer.validityText, allFloatingTexts]
  )

  const isStory = activeFlyerSlide.format === 'STORY_1080x1920'
  const previewScale = isStory ? 0.33 : 0.38
  const previewWidth = Math.round(1080 * previewScale)
  const previewHeight = Math.round((isStory ? 1920 : 1350) * previewScale)

  // Carregar API Key salva no LocalStorage se houver
  useEffect(() => {
    const savedKey = localStorage.getItem('GEMINI_API_KEY') || ''
    setApiKeyInput(savedKey)
  }, [])

  /** Capturar imagem leve (JPEG base64) da arte atual para análise visual com IA */
  const captureArtworkBase64 = async (): Promise<string | null> => {
    if (!canvasRef.current) return null
    try {
      const container = (canvasRef.current.id === 'flyer-render-container'
        ? canvasRef.current
        : canvasRef.current.querySelector('#flyer-render-container')) as HTMLElement | null
      if (!container) return null

      const dataUrl = await toJpeg(container, {
        pixelRatio: 0.85,
        quality: 0.78,
        cacheBust: true,
      })
      const base64 = dataUrl.split(',')[1]
      return base64 || null
    } catch (err) {
      console.warn('Não foi possível capturar imagem da arte para visão IA:', err)
      return null
    }
  }

  // Gerar legenda automaticamente na primeira abertura (aguardando render da arte)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void handleGenerateCaption(false)
    }, 350)
    return () => window.clearTimeout(timer)
  }, [])

  const handleGenerateCaption = async (isRegenerate = true) => {
    try {
      setIsGenerating(true)
      const nextVariation = isRegenerate ? variationIndexRef.current + 1 : 0
      variationIndexRef.current = nextVariation

      const hasApiKey = Boolean(localStorage.getItem('GEMINI_API_KEY')?.trim())
      const imageBase64 = hasApiKey ? await captureArtworkBase64() : null

      const result = await generateFlyerCaption({
        flyer,
        company,
        theme: selectedTheme,
        tone: selectedTone,
        format: selectedFormat,
        extraInstructions,
        imageBase64,
        variationIndex: nextVariation,
        previousCaption: isRegenerate ? generatedCaption : undefined,
      })

      setGeneratedCaption(result.caption)
      setLastResultMeta({
        source: result.source,
        detectedContext: result.detectedContext,
        variationLabel: result.variationLabel,
      })

      if (isRegenerate) {
        toast.success(
          result.source === 'gemini-vision'
            ? `Nova legenda criada analisando a imagem! (${result.variationLabel})`
            : `Nova variação criada! (${result.variationLabel})`
        )
      }
    } catch (err) {
      console.error(err)
      toast.error('Erro ao gerar legenda.')
    } finally {
      setIsGenerating(false)
    }
  }

  const handleCopyCaption = async () => {
    if (!generatedCaption) return
    try {
      await navigator.clipboard.writeText(generatedCaption)
      setIsCopied(true)
      toast.success('Legenda copiada para a área de transferência! Pronta para colar no Instagram.')
      setTimeout(() => setIsCopied(false), 2500)
    } catch {
      toast.error('Não foi possível copiar automaticamente.')
    }
  }

  const handleSaveApiKey = () => {
    if (apiKeyInput.trim()) {
      localStorage.setItem('GEMINI_API_KEY', apiKeyInput.trim())
      toast.success('Chave Gemini salva! Analisando a imagem da arte...')
    } else {
      localStorage.removeItem('GEMINI_API_KEY')
      toast.success('Chave removida. Usando motor contextual local.')
    }
    setShowApiModal(false)
    void handleGenerateCaption(true)
  }

  const handleDownloadActiveSlide = async () => {
    if (!canvasRef.current) return
    try {
      setIsExporting(true)
      toast.info('Renderizando imagem em alta resolução...')

      const container = (canvasRef.current.id === 'flyer-render-container'
        ? canvasRef.current
        : canvasRef.current.querySelector('#flyer-render-container')) as HTMLElement
      if (!container) throw new Error('Container do encarte não encontrado')

      const dataUrl = await toPng(container, {
        pixelRatio: 2,
        quality: 1,
        cacheBust: true,
      })

      const link = document.createElement('a')
      const cleanTitle = (flyer.title || 'encarte').replace(/[^a-zA-Z0-9]/g, '_')
      link.download = `${cleanTitle}_lamina_${activeSlideIndex + 1}.png`
      link.href = dataUrl
      link.click()

      toast.success(`Lâmina #${activeSlideIndex + 1} baixada com sucesso!`)
    } catch (err) {
      console.error('Erro ao exportar imagem', err)
      toast.error('Erro ao baixar imagem do encarte.')
    } finally {
      setIsExporting(false)
    }
  }

  const publicUrl =
    publicSlug && typeof window !== 'undefined'
      ? `${window.location.origin}/encarte/${publicSlug}`
      : ''

  useEffect(() => {
    if (!publicUrl) {
      setQrCodeDataUrl('')
      return
    }
    QRCode.toDataURL(publicUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then(setQrCodeDataUrl)
      .catch(() => setQrCodeDataUrl(''))
  }, [publicUrl])

  const handleOpenPublicModal = async () => {
    if (!canUsePublicLink) {
      toast.warning(
        `Link Público e QR Code estão disponíveis a partir do plano Profissional. Seu plano atual é ${plan.name}.`
      )
      return
    }
    setShowPublicModal(true)
    if (!flyer.id) return
    if (!isPublic || !publicSlug) {
      await handleTogglePublicLink(true)
    }
  }

  const handleTogglePublicLink = async (nextState: boolean) => {
    if (!flyer.id) {
      toast.warning('Salve o encarte primeiro para gerar o link público.')
      return
    }
    try {
      setIsTogglingPublic(true)
      const res = await flyerService.publishPublic(flyer.id, nextState)
      setIsPublic(res.isPublic)
      setPublicSlug(res.publicSlug)
      toast.success(
        res.isPublic
          ? 'Link público e QR Code ativados!'
          : 'Link público desativado.'
      )
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao atualizar link público.')
    } finally {
      setIsTogglingPublic(false)
    }
  }

  const handleExportPdf = async () => {
    if (!canExportPdf) {
      toast.warning(
        `Exportação em PDF (A4) está disponível a partir do plano Profissional. Seu plano atual é ${plan.name}.`
      )
      return
    }
    if (!canvasRef.current) return
    try {
      setIsExportingPdf(true)
      toast.info('Gerando PDF A4 para impressão...')

      const container = (canvasRef.current.id === 'flyer-render-container'
        ? canvasRef.current
        : canvasRef.current.querySelector('#flyer-render-container')) as HTMLElement
      if (!container) throw new Error('Container do encarte não encontrado')

      const dataUrl = await toPng(container, {
        pixelRatio: 2,
        quality: 1,
        cacheBust: true,
      })

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      })
      const pageW = pdf.internal.pageSize.getWidth()
      const pageH = pdf.internal.pageSize.getHeight()
      const margin = 6
      const maxW = pageW - margin * 2
      const maxH = pageH - margin * 2

      const imgAspect = isStory ? 1080 / 1920 : 1080 / 1350
      let drawW = maxW
      let drawH = drawW / imgAspect
      if (drawH > maxH) {
        drawH = maxH
        drawW = drawH * imgAspect
      }
      const x = (pageW - drawW) / 2
      const y = (pageH - drawH) / 2

      pdf.addImage(dataUrl, 'PNG', x, y, drawW, drawH, undefined, 'FAST')
      const cleanTitle = (flyer.title || 'encarte').replace(/[^a-zA-Z0-9]/g, '_')
      pdf.save(`${cleanTitle}_lamina_${activeSlideIndex + 1}_A4.pdf`)
      toast.success('PDF A4 gerado com sucesso!')
    } catch (err) {
      console.error('Erro ao gerar PDF:', err)
      toast.error('Erro ao gerar o PDF para impressão.')
    } finally {
      setIsExportingPdf(false)
    }
  }

  const toneOptions: { id: CaptionTone; label: string; icon: any; desc: string }[] = [
    {
      id: 'promocional',
      label: '🔥 Urgência & Ofertas',
      icon: Flame,
      desc: 'Foco em preço baixo, descontos agressivos e escassez.',
    },
    {
      id: 'familia',
      label: '🛒 Economia da Família',
      icon: Users,
      desc: 'Tom caloroso, qualidade e compras do mês sem pesar no bolso.',
    },
    {
      id: 'fim_de_semana',
      label: '🥩 Fim de Semana & Churrasco',
      icon: Beef,
      desc: 'Perfeito para celebrar, reunir amigos e aproveitar o descanso.',
    },
    {
      id: 'direto',
      label: '⚡ Direto & Rápido',
      icon: Zap,
      desc: 'Objetivo, direto ao ponto para clientes que querem ver os preços.',
    },
  ]

  return (
    <div className="space-y-6 max-w-[1720px] mx-auto pb-12">
      {/* ========================================================
          CABEÇALHO DA TELA DE PUBLICAÇÃO
          ======================================================== */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900/90 p-5 rounded-3xl border border-slate-800 shadow-xl backdrop-blur">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            type="button"
            className="w-10 h-10 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer border border-slate-700"
            title="Voltar para a lista de encartes"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30 text-[10px] font-black uppercase">
                {flyer.format === 'STORY_1080x1920' ? 'STORY' : 'POST'}
              </span>
              {slides.length > 1 && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-black flex items-center gap-1">
                  <Layers className="w-3 h-3" />
                  Carrossel • {slides.length} Lâminas
                </span>
              )}
              <span className="text-xs text-slate-400 font-bold">
                {allProducts.length} produtos no total
              </span>
            </div>
            <h1 className="text-xl font-black text-white mt-0.5">{flyer.title}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => onEdit(flyer)}
            type="button"
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 flex items-center gap-1.5 transition cursor-pointer"
          >
            <Edit3 className="w-4 h-4 text-orange-400" />
            Editar Encarte
          </button>

          <button
            onClick={handleDownloadActiveSlide}
            disabled={isExporting}
            type="button"
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-amber-400" />
            Baixar Imagem Atual
          </button>

          <button
            onClick={handleExportPdf}
            disabled={isExportingPdf}
            type="button"
            className={`px-4 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
              canExportPdf
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-amber-500/40'
            }`}
            title={
              canExportPdf
                ? 'Gerar arquivo PDF em formato A4 pronto para impressão'
                : 'Recurso disponível a partir do plano Profissional'
            }
          >
            {isExportingPdf ? (
              <Loader2 className="w-4 h-4 animate-spin text-orange-400" />
            ) : canExportPdf ? (
              <FileDown className="w-4 h-4 text-emerald-400" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-amber-400" />
            )}
            Exportar PDF (A4)
          </button>

          {flyer.id && (
            <button
              onClick={handleOpenPublicModal}
              type="button"
              className={`px-4 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition cursor-pointer ${
                canUsePublicLink
                  ? 'bg-orange-600/20 hover:bg-orange-600/35 text-orange-300 border-orange-500/40'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-amber-500/40'
              }`}
              title={
                canUsePublicLink
                  ? 'Gerar link público do encarte e QR Code para clientes'
                  : 'Recurso disponível a partir do plano Profissional'
              }
            >
              {canUsePublicLink ? (
                <QrCode className="w-4 h-4" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-amber-400" />
              )}
              Link &amp; QR Code
            </button>
          )}

          <button
            onClick={() => setShowApiModal(true)}
            type="button"
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer border border-slate-700"
            title="Configurar Chave de IA (Opcional)"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ========================================================
          CONTEÚDO PRINCIPAL (GRID 2 COLUNAS)
          ======================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* COLUNA ESQUERDA: CONFERÊNCIA DAS IMAGENS / CANVAS (5 COLUNAS) */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="bg-slate-900/90 rounded-3xl border border-slate-800 p-5 shadow-xl flex flex-col items-center">
            <div className="w-full flex items-center justify-between mb-3">
              <span className="text-xs font-black text-white flex items-center gap-1.5">
                <Share2 className="w-4 h-4 text-orange-500" />
                Conferência da Arte ({activeSlideIndex + 1}/{slides.length})
              </span>
              <span className="text-[11px] text-slate-400 font-medium">
                {flyer.format === 'STORY_1080x1920' ? '1080 x 1920 px' : '1080 x 1350 px'}
              </span>
            </div>

            {/* Trilho de Lâminas se for Carrossel */}
            {slides.length > 1 && (
              <div className="w-full flex items-center justify-center gap-2 mb-4 bg-slate-950 p-2 rounded-2xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveSlideIndex((prev) => Math.max(0, prev - 1))}
                  disabled={activeSlideIndex === 0}
                  className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-1.5 overflow-x-auto py-1 px-1">
                  {slides.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveSlideIndex(idx)}
                      className={`px-3 py-1 rounded-xl text-xs font-black transition cursor-pointer ${
                        activeSlideIndex === idx
                          ? 'bg-orange-600 text-white shadow'
                          : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      Lâmina {idx + 1}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSlideIndex((prev) => Math.min(slides.length - 1, prev + 1))}
                  disabled={activeSlideIndex === slides.length - 1}
                  className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Canvas Renderizado com Escala Adaptada e Enquadrado */}
            <div
              className="relative overflow-hidden rounded-2xl border border-slate-800 shadow-2xl flex justify-center items-start bg-black/60 mx-auto"
              style={{
                width: `${previewWidth}px`,
                height: `${previewHeight}px`,
              }}
            >
              <FlyerCanvas
                ref={canvasRef}
                flyer={activeFlyerSlide}
                theme={selectedTheme}
                scale={previewScale}
                floatingTexts={activeFlyerSlide.floatingTexts || []}
              />
            </div>

            <div className="w-full mt-4 flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1 text-[11px]">
                <Calendar className="w-3.5 h-3.5 text-amber-400" />
                {validityText}
              </span>
              <button
                type="button"
                onClick={handleDownloadActiveSlide}
                disabled={isExporting}
                className="text-orange-400 hover:text-orange-300 font-bold flex items-center gap-1 text-[11px] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Baixar Lâmina #{activeSlideIndex + 1}
              </button>
            </div>
          </div>

          {/* Card com os Produtos Detectados no Encarte */}
          <div className="bg-slate-900/90 rounded-3xl border border-slate-800 p-5 shadow-xl">
            <h3 className="text-xs font-black text-white flex items-center gap-1.5 mb-3">
              <ShoppingBag className="w-4 h-4 text-orange-500" />
              Ofertas Interpretadas ({allProducts.length} itens)
            </h3>
            <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
              {allProducts.map((p, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-2 rounded-xl bg-slate-950/70 border border-slate-800/80 text-xs"
                >
                  <span className="font-semibold text-slate-300 truncate max-w-[220px]">
                    {p.name}
                  </span>
                  <span className="font-mono font-bold text-amber-300 shrink-0">
                    R$ {p.price || '0,00'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* COLUNA DIREITA: GERADOR DE LEGENDA COM IA PARA O INSTAGRAM (7 COLUNAS) */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          <div className="bg-slate-900/90 rounded-3xl border border-slate-800 p-6 shadow-xl space-y-5">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div>
                <h2 className="text-lg font-black text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-400" />
                  Gerador de Legenda com IA para Instagram
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Texto persuasivo no padrão estratégico de marketing digital (AIDA) com todas as ofertas e CTAs.
                </p>
              </div>

              <button
                type="button"
                onClick={() => void handleGenerateCaption(true)}
                disabled={isGenerating}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-orange-600 via-amber-500 to-orange-500 hover:from-orange-500 hover:to-amber-400 text-white font-black text-xs flex items-center gap-1.5 transition cursor-pointer shadow-lg shadow-orange-600/30 shrink-0 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
                {isGenerating ? 'Analisando Arte...' : 'Regenerar Legenda'}
              </button>
            </div>

            {/* Indicador de Interpretação da Arte & Motor Ativo */}
            {lastResultMeta && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-slate-950/80 border border-slate-800/90 text-[11px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold ${
                      lastResultMeta.source === 'gemini-vision'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    {lastResultMeta.source === 'gemini-vision'
                      ? 'IA Visão leu a imagem'
                      : 'Interpretação Contextual'}
                  </span>
                  <span className="text-slate-300 font-semibold">
                    {lastResultMeta.detectedContext.seasonLabel}
                  </span>
                  <span className="text-slate-500">•</span>
                  <span className="text-slate-400">
                    Estilo: <strong className="text-slate-200">{lastResultMeta.variationLabel}</strong>
                  </span>
                </div>

                {lastResultMeta.source !== 'gemini-vision' && (
                  <button
                    type="button"
                    onClick={() => setShowApiModal(true)}
                    className="text-orange-400 hover:text-orange-300 font-bold underline underline-offset-2 cursor-pointer"
                  >
                    Ativar leitura visual (Gemini)
                  </button>
                )}
              </div>
            )}

            {/* Seleção do Formato da Publicação (Reels / Carrossel / Post) */}
            <div>
              <label className="text-xs font-black text-slate-300 block mb-2">
                Formato da Publicação:
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'reels', label: 'Reels / Vídeo', icon: Film },
                    { id: 'carrossel', label: 'Carrossel', icon: Layers },
                    { id: 'post', label: 'Post Feed', icon: ImageIcon },
                  ] as const
                ).map((fmt) => {
                  const Icon = fmt.icon
                  const isSelected = selectedFormat === fmt.id
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => setSelectedFormat(fmt.id)}
                      className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        isSelected
                          ? 'bg-orange-500/15 border-orange-500 text-white ring-1 ring-orange-500/40'
                          : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {fmt.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Seleção do Tom da Legenda */}
            <div>
              <label className="text-xs font-black text-slate-300 block mb-2">
                1. Escolha o Tom Estratégico do Post:
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {toneOptions.map((t) => {
                  const isSelected = selectedTone === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTone(t.id)}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? 'bg-orange-500/15 border-orange-500 ring-1 ring-orange-500/40 text-white'
                          : 'bg-slate-950/70 border-slate-800 hover:border-slate-700 text-slate-300'
                      }`}
                    >
                      <span className="text-xs font-bold leading-tight flex items-center gap-1.5 mb-1">
                        {t.label}
                      </span>
                      <span className="text-[10px] text-slate-400 leading-tight">{t.desc}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Campo de Instruções Opcionais */}
            <div>
              <label className="text-xs font-black text-slate-300 block mb-1.5">
                2. Instrução Adicional (Opcional):
              </label>
              <input
                type="text"
                value={extraInstructions}
                onChange={(e) => setExtraInstructions(e.target.value)}
                placeholder="Ex: Enfatizar entrega grátis acima de R$ 100, ou mencionar que aceitamos vale alimentação..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none transition"
              />
            </div>

            {/* Caixa da Legenda Gerada */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-slate-300 flex items-center gap-1.5">
                  <span>3. Legenda Pronta para Publicar:</span>
                  <span className="text-[10px] text-slate-500 font-normal">
                    (Você pode editar o texto abaixo livremente)
                  </span>
                </label>
                <span className="text-[11px] font-mono text-slate-400">
                  {generatedCaption.length} caracteres
                </span>
              </div>

              <div className="relative">
                <textarea
                  rows={13}
                  value={generatedCaption}
                  onChange={(e) => setGeneratedCaption(e.target.value)}
                  placeholder="Clique em 'Gerar Legenda' acima para criar a copy perfeita..."
                  className="w-full p-4 rounded-2xl bg-slate-950 border border-slate-800 focus:border-orange-500 text-xs text-slate-100 font-sans leading-relaxed resize-y focus:outline-none focus:ring-1 focus:ring-orange-500/40 selection:bg-orange-500"
                />
              </div>

              {/* Botão de Copiar Grande e Destacado */}
              <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleCopyCaption}
                  className={`flex-1 w-full py-3.5 px-6 rounded-2xl font-black text-sm flex items-center justify-center gap-2.5 shadow-xl transition-all cursor-pointer ${
                    isCopied
                      ? 'bg-emerald-600 text-white ring-2 ring-emerald-400'
                      : 'bg-orange-600 hover:bg-orange-500 text-white shadow-orange-600/30 hover:scale-[1.01]'
                  }`}
                >
                  {isCopied ? (
                    <>
                      <Check className="w-5 h-5 stroke-[3]" />
                      Copiado com Sucesso! Cole no Instagram
                    </>
                  ) : (
                    <>
                      <Copy className="w-5 h-5" />
                      Copiar Legenda para o Instagram
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================
          MODAL DE CONFIGURAÇÃO DA CHAVE DO GOOGLE GEMINI (OPCIONAL)
          ======================================================== */}
      <AnimatePresence>
        {showApiModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  Conectar Chave Google Gemini
                </h3>
                <button
                  type="button"
                  onClick={() => setShowApiModal(false)}
                  className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                O sistema já inclui um <strong>motor estratégico contextual</strong> que interpreta tema,
                datas, categorias e varia a legenda a cada clique. Conectando sua chave gratuita do{' '}
                <strong>Google Gemini</strong>, a IA passa a <strong>ler visualmente a imagem da arte</strong>{' '}
                (logo, tema natalino/sazonal, selos de entrega e produtos) para criar legendas ainda mais precisas:
              </p>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  Chave da API (Gemini API Key):
                </label>
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="AIzaSy..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 text-xs text-white placeholder:text-slate-600 focus:outline-none"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  A chave fica salva apenas no seu navegador local com total segurança.
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowApiModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSaveApiKey}
                  className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-black transition cursor-pointer shadow-md"
                >
                  Salvar Chave
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* Modal Link Público & QR Code */}
        {showPublicModal && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowPublicModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-3xl p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Globe className="w-5 h-5 text-orange-400" />
                  <h3 className="text-sm font-black text-white">Link Público &amp; QR Code</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPublicModal(false)}
                  className="text-slate-400 hover:text-white cursor-pointer text-sm font-bold"
                >
                  ✕
                </button>
              </div>

              <div className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3">
                <div>
                  <p className="text-xs font-bold text-white">Página pública das ofertas</p>
                  <p className="text-[11px] text-slate-400">
                    {isPublic ? 'Ativa para qualquer cliente com o link' : 'Desativada'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isTogglingPublic}
                  onClick={() => handleTogglePublicLink(!isPublic)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer disabled:opacity-50 ${
                    isPublic
                      ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40 hover:bg-red-600/20 hover:text-red-300'
                      : 'bg-orange-600 text-white hover:bg-orange-500'
                  }`}
                >
                  {isTogglingPublic ? '...' : isPublic ? 'Ativo' : 'Ativar'}
                </button>
              </div>

              {isPublic && publicUrl && (
                <>
                  {qrCodeDataUrl && (
                    <div className="flex flex-col items-center gap-2 bg-white rounded-2xl p-4">
                      <img src={qrCodeDataUrl} alt="QR Code do Encarte" className="w-44 h-44" />
                      <a
                        href={qrCodeDataUrl}
                        download={`qrcode-${publicSlug}.png`}
                        className="text-xs font-black text-orange-600 hover:text-orange-700 inline-flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Baixar QR Code (PNG)
                      </a>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={publicUrl}
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(publicUrl)
                        toast.success('Link público copiado!')
                      }}
                      className="px-3 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-black cursor-pointer"
                    >
                      Copiar
                    </button>
                  </div>

                  <a
                    href={publicUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold border border-slate-700 flex items-center justify-center gap-1.5 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-orange-400" />
                    Abrir Página Pública em Nova Aba
                  </a>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
