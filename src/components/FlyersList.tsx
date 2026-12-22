import { useState, useEffect, useRef } from 'react'
import type { FC } from 'react'
import {
  LayoutGrid,
  Table as TableIcon,
  Copy,
  Trash2,
  Edit3,
  Calendar,
  Plus,
  Sparkles,
  Layers,
  Clock,
  ArrowUpDown,
  Search,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { flyerService } from '../services/api'
import type { Flyer, FlyerSummary, PaginationMeta } from '../types'
import { useToast } from '../context/ToastContext'
import { CustomSelect } from './CustomSelect'
import { PaginationBar } from './PaginationBar'

interface FlyersListProps {
  onEditFlyer: (flyer: Flyer) => void
  onNewFlyer: () => void
  onViewPublish: (flyer: Flyer) => void
}

function normalizeFlyerSummary(raw: any): FlyerSummary {
  const itemsCount =
    typeof raw.itemsCount === 'number'
      ? raw.itemsCount
      : Array.isArray(raw.items)
      ? raw.items.length
      : typeof raw.items === 'string'
      ? (() => {
          try {
            const parsed = JSON.parse(raw.items)
            return Array.isArray(parsed) ? parsed.length : 0
          } catch {
            return 0
          }
        })()
      : 0

  let isGroup = Boolean(raw.isGroup)
  let totalSlides = typeof raw.totalSlides === 'number' ? raw.totalSlides : 1
  let hasFeaturedCard = Boolean(raw.hasFeaturedCard)
  let featuredCardSize = raw.featuredCardSize

  if (typeof raw.serviceBadge === 'string' && raw.serviceBadge.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw.serviceBadge)
      if (parsed.isGroup || parsed.isCarousel) isGroup = true
      if (typeof parsed.totalSlides === 'number') totalSlides = parsed.totalSlides
      else if (Array.isArray(parsed.slides)) totalSlides = parsed.slides.length
      if (parsed.hasFeaturedCard) hasFeaturedCard = true
      if (parsed.featuredCardSize) featuredCardSize = parsed.featuredCardSize
    } catch {}
  }

  return {
    id: raw.id,
    title: raw.title,
    format: raw.format,
    themeId: raw.themeId,
    marketName: raw.marketName,
    validityText: raw.validityText,
    itemsCount,
    isGroup,
    totalSlides,
    hasFeaturedCard,
    featuredCardSize,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  }
}

export const FlyersList: FC<FlyersListProps> = ({ onEditFlyer, onNewFlyer, onViewPublish }) => {
  const [flyers, setFlyers] = useState<FlyerSummary[]>([])
  const [pagination, setPagination] = useState<PaginationMeta | null>(null)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [loading, setLoading] = useState(true)
  const [openingId, setOpeningId] = useState<number | null>(null)
  const [sortBy, setSortBy] = useState<'latest' | 'created_desc' | 'created_asc' | 'title'>('latest')
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table')
  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const abortControllerRef = useRef<AbortController | null>(null)
  const { toast, showConfirm } = useToast()

  const formatValidityText = (raw?: any) => {
    if (!raw) return 'Sem validade informada'
    if (typeof raw !== 'string') {
      if (Array.isArray(raw)) {
        const texts = raw.map((item: any) => (item?.text || '').replace(/\n/g, ' • ')).filter(Boolean)
        return texts.length > 0 ? texts.join(' | ') : 'Sem validade informada'
      }
      if (typeof raw === 'object' && raw?.text) {
        return String(raw.text).replace(/\n/g, ' • ')
      }
      return String(raw)
    }
    const trimmed = raw.trim()
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed)
        if (Array.isArray(parsed) && parsed.length > 0) {
          const texts = parsed
            .map((item: any) => (item?.text || '').replace(/\n/g, ' • '))
            .filter(Boolean)
          return texts.length > 0 ? texts.join(' | ') : 'Sem validade informada'
        }
        if (parsed?.text) return String(parsed.text).replace(/\n/g, ' • ')
      } catch {}
    }
    return trimmed
  }

  const formatDateTime = (dateStr?: string) => {
    if (!dateStr) return ''
    try {
      const d = new Date(dateStr)
      if (isNaN(d.getTime())) return ''
      return d.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      return ''
    }
  }

  // Debounce na busca (300ms)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchTerm), 300)
    return () => window.clearTimeout(timer)
  }, [searchTerm])

  const loadFlyers = async () => {
    abortControllerRef.current?.abort()
    const controller = new AbortController()
    abortControllerRef.current = controller

    try {
      setLoading(true)
      const res = await flyerService.getPaginated(
        {
          page,
          limit,
          q: debouncedSearch.trim() || undefined,
          sort: sortBy,
          summary: '1',
        },
        controller.signal
      )

      if (res && Array.isArray(res.data) && res.meta) {
        setFlyers(res.data.map(normalizeFlyerSummary))
        setPagination(res.meta)
      } else if (Array.isArray(res)) {
        // Fallback caso o backend ainda não tenha sido reiniciado
        const normalized = res.map(normalizeFlyerSummary)
        const term = debouncedSearch.trim().toLowerCase()
        const filtered = term
          ? normalized.filter(
              (f) =>
                (f.title || '').toLowerCase().includes(term) ||
                (typeof f.validityText === 'string' && f.validityText.toLowerCase().includes(term)) ||
                (f.marketName || '').toLowerCase().includes(term)
            )
          : normalized
        filtered.sort((a, b) => {
          if (sortBy === 'created_desc') {
            return (new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()) || (b.id - a.id)
          }
          if (sortBy === 'created_asc') {
            return (new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()) || (a.id - b.id)
          }
          if (sortBy === 'title') {
            return (a.title || '').localeCompare(b.title || '', 'pt-BR')
          }
          return (
            new Date(b.updatedAt || b.createdAt || 0).getTime() -
            new Date(a.updatedAt || a.createdAt || 0).getTime() ||
            b.id - a.id
          )
        })
        const total = filtered.length
        const lastPage = Math.max(1, Math.ceil(total / limit))
        const safePage = Math.min(page, lastPage)
        setFlyers(filtered.slice((safePage - 1) * limit, safePage * limit))
        setPagination({ total, perPage: limit, currentPage: safePage, lastPage })
      }
    } catch (err: any) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return
      console.error('Erro ao carregar encartes', err)
      toast.error('Não foi possível carregar os encartes.')
    } finally {
      if (abortControllerRef.current === controller) {
        setLoading(false)
      }
    }
  }

  // Carrega o payload completo sob demanda apenas quando o usuário abre para editar ou publicar
  const handleOpenFullFlyer = async (id: number, target: 'edit' | 'publish') => {
    try {
      setOpeningId(id)
      const fullFlyer = await flyerService.getById(id)
      if (target === 'edit') onEditFlyer(fullFlyer)
      else onViewPublish(fullFlyer)
    } catch (err) {
      console.error('Erro ao abrir encarte completo', err)
      toast.error('Não foi possível abrir este encarte.')
    } finally {
      setOpeningId(null)
    }
  }

  useEffect(() => {
    loadFlyers()
    return () => {
      abortControllerRef.current?.abort()
    }
  }, [page, limit, debouncedSearch, sortBy])

  const handleDuplicate = async (id?: number) => {
    if (!id) return
    try {
      await flyerService.duplicate(id)
      toast.success('Encarte duplicado com sucesso!')
      setPage(1)
      loadFlyers()
    } catch (err) {
      console.error('Erro ao duplicar', err)
      toast.error('Erro ao duplicar encarte.')
    }
  }

  const handleDelete = async (id?: number) => {
    if (!id) return
    const confirmed = await showConfirm({
      title: 'Excluir Encarte',
      message: 'Tem certeza que deseja excluir permanentemente este encarte? Esta ação não pode ser desfeita.',
      confirmText: 'Sim, Excluir',
      cancelText: 'Cancelar',
      isDestructive: true,
    })
    if (!confirmed) return

    try {
      await flyerService.delete(id)
      toast.success('Encarte excluído com sucesso!')
      if (flyers.length === 1 && page > 1) {
        setPage((prev) => prev - 1)
      } else {
        loadFlyers()
      }
    } catch (err) {
      console.error('Erro ao deletar', err)
      toast.error('Erro ao excluir encarte.')
    }
  }

  const processedFlyers = flyers

  return (
    <div className="space-y-3.5">
      {/* Top Header Card */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between bg-slate-900/90 px-4 py-3 rounded-xl border border-slate-800 backdrop-blur">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <LayoutGrid className="w-5 h-5 text-orange-500" />
            Encartes Salvos
          </h2>
          <p className="text-xs text-slate-400">
            Histórico de encartes e campanhas geradas.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center p-0.5 bg-slate-950 rounded-lg border border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2 py-1 rounded-md text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-orange-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Visualizar em Tabela"
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Tabela</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-2 py-1 rounded-md text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-orange-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Visualizar em Cards"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Cards</span>
            </button>
          </div>

          <button
            onClick={onNewFlyer}
            className="px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            Novo Encarte
          </button>
        </div>
      </div>

      {/* Barra de Controles: Busca e Ordenação */}
      <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value)
              setPage(1)
            }}
            placeholder="Buscar por nome do encarte ou validade..."
            className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-orange-500 transition"
          />
        </div>

        <div className="flex items-center gap-2.5 justify-end flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 font-semibold whitespace-nowrap">Ordem:</span>
            <CustomSelect
              value={sortBy}
              onChange={(val) => {
                setSortBy(val)
                setPage(1)
              }}
              className="w-48"
              options={[
                { value: 'latest', label: 'Últimos Editados', icon: <ArrowUpDown className="w-3.5 h-3.5" /> },
                { value: 'created_desc', label: 'Mais Novos', icon: <ArrowUpDown className="w-3.5 h-3.5" /> },
                { value: 'created_asc', label: 'Mais Antigos', icon: <ArrowUpDown className="w-3.5 h-3.5" /> },
                { value: 'title', label: 'Título (A - Z)', icon: <ArrowUpDown className="w-3.5 h-3.5" /> },
              ]}
            />
          </div>
          <span className="text-xs text-slate-400 font-semibold shrink-0">
            {pagination?.total ?? processedFlyers.length}{' '}
            {(pagination?.total ?? processedFlyers.length) === 1 ? 'encarte' : 'encartes'}
          </span>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2.5 p-6 bg-slate-900/60 rounded-2xl border border-slate-800 animate-pulse">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-12 bg-slate-800/70 rounded-xl" />
          ))}
        </div>
      ) : processedFlyers.length === 0 ? (
        <div className="bg-slate-900/50 border border-dashed border-slate-800 rounded-2xl p-10 text-center flex flex-col items-center">
          <Sparkles className="w-10 h-10 text-slate-500 mb-2" />
          <h3 className="text-base font-bold text-slate-300">
            {searchTerm ? 'Nenhum encarte encontrado para a busca' : 'Nenhum encarte salvo'}
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md">
            {searchTerm
              ? 'Tente buscar com outro termo ou limpe o campo de busca.'
              : 'Clique em Novo Encarte para montar seu primeiro encarte promocional.'}
          </p>
        </div>
      ) : viewMode === 'table' ? (
        /* VISUALIZAÇÃO EM TABELA */
        <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90 shadow-xl backdrop-blur">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-300">
              <thead className="bg-slate-950/80 text-[11px] font-black uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Encarte / Campanha</th>
                  <th className="py-3 px-4 w-44">Formato</th>
                  <th className="py-3 px-4 w-28 text-center">Produtos</th>
                  <th className="py-3 px-4 w-44">Data</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                <AnimatePresence>
                  {processedFlyers.map((flyer) => {
                    const itemCount = flyer.itemsCount ?? 0
                    const isCarouselGroup = Boolean(flyer.isGroup)
                    const slideCount = flyer.totalSlides || 1
                    const isOpening = openingId === flyer.id

                    return (
                      <motion.tr
                        key={flyer.id}
                        layout
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="hover:bg-slate-800/45 transition-colors group"
                      >
                        {/* Título + Validade */}
                        <td className="py-2.5 px-4 max-w-sm">
                          <button
                            type="button"
                            disabled={isOpening}
                            onClick={() => handleOpenFullFlyer(flyer.id, 'publish')}
                            className="font-bold text-white text-sm group-hover:text-orange-400 transition cursor-pointer text-left truncate block max-w-full disabled:opacity-50"
                            title={flyer.title}
                          >
                            {flyer.title}
                          </button>
                          <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                            <Calendar className="w-3 h-3 text-amber-400/80 shrink-0" />
                            <span className="truncate">{formatValidityText(flyer.validityText)}</span>
                          </div>
                        </td>

                        {/* Formato + Carrossel */}
                        <td className="py-2.5 px-4">
                          <div className="flex flex-col items-start gap-1">
                            <span className="px-2 py-0.5 rounded-md bg-orange-500/10 text-orange-400 border border-orange-500/20 text-[10.5px] font-black whitespace-nowrap">
                              {flyer.format === 'STORY_1080x1920' ? 'STORY 1080×1920' : 'POST 1080×1350'}
                            </span>
                            {isCarouselGroup && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-bold flex items-center gap-1 whitespace-nowrap">
                                <Layers className="w-3 h-3" />
                                {slideCount} {slideCount === 1 ? 'Camada' : 'Camadas'}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Produtos */}
                        <td className="py-2.5 px-4 text-center">
                          <span className="inline-block px-2.5 py-0.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200">
                            {itemCount}
                          </span>
                        </td>

                        {/* Data */}
                        <td className="py-2.5 px-4">
                          <div className="text-[11px] text-slate-400 flex items-center gap-1 whitespace-nowrap">
                            <Clock className="w-3 h-3 text-orange-400/80 shrink-0" />
                            <span>{formatDateTime(flyer.updatedAt || flyer.createdAt) || '—'}</span>
                          </div>
                        </td>

                        {/* Ações */}
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              disabled={isOpening}
                              onClick={() => handleOpenFullFlyer(flyer.id, 'publish')}
                              className="px-3 py-1.5 rounded-lg bg-orange-600/15 hover:bg-orange-600 text-orange-300 hover:text-white border border-orange-500/40 hover:border-orange-500 font-bold text-xs inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                              title="Conferir e Gerar Legenda IA"
                            >
                              <Sparkles className="w-3.5 h-3.5 shrink-0" />
                              <span>{isOpening ? 'Abrindo...' : 'Legenda IA'}</span>
                            </button>

                            <button
                              disabled={isOpening}
                              onClick={() => handleOpenFullFlyer(flyer.id, 'edit')}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 font-bold text-xs inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                              title="Abrir no Editor"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                              <span>Editar</span>
                            </button>

                            <button
                              onClick={() => handleDuplicate(flyer.id)}
                              className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg border border-slate-700 transition cursor-pointer shrink-0"
                              title="Duplicar Encarte"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>

                            <button
                              onClick={() => handleDelete(flyer.id)}
                              className="p-1.5 bg-slate-800 hover:bg-red-600/90 text-slate-400 hover:text-white rounded-lg border border-slate-700 hover:border-red-500 transition cursor-pointer shrink-0"
                              title="Excluir Encarte"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    )
                  })}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Visualização em Grade (3 colunas, ordenadas cronologicamente) */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <AnimatePresence>
            {processedFlyers.map((flyer) => {
              const itemCount = flyer.itemsCount ?? 0
              const isCarouselGroup = Boolean(flyer.isGroup)
              const slideCount = flyer.totalSlides || 1
              const featuredCardSize = flyer.featuredCardSize || '2x3'
              const isOpening = openingId === flyer.id

              return (
                <motion.div
                  key={flyer.id}
                  layout
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.22 }}
                  className="bg-slate-800/90 border border-slate-700 rounded-3xl p-5 flex flex-col justify-between hover:border-orange-500/50 transition-colors shadow-xl group"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-3 py-1 rounded-full bg-orange-500/10 text-orange-400 border border-orange-500/20 text-xs font-black">
                          {flyer.format === 'STORY_1080x1920' ? 'STORY 1080x1920' : 'POST 1080x1350'}
                        </span>
                        {isCarouselGroup && (
                          <span className="px-2.5 py-1 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30 text-[10px] font-black flex items-center gap-1 shadow-sm">
                            <Layers className="w-3 h-3 text-orange-400" />
                            Carrossel • {slideCount} {slideCount === 1 ? 'Camada' : 'Camadas'}
                          </span>
                        )}
                        {flyer.hasFeaturedCard && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[10px] font-black">
                            ★ {featuredCardSize === '2_cards' ? '2 Destaques' : `Destaque ${featuredCardSize}`}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-400 font-semibold">
                        {itemCount} produtos
                      </span>
                    </div>

                    <h3
                      onClick={() => handleOpenFullFlyer(flyer.id, 'publish')}
                      className="text-xl font-black text-white group-hover:text-orange-400 transition leading-snug cursor-pointer"
                      title="Clique para conferir e gerar legenda"
                    >
                      {flyer.title}
                    </h3>

                    <p
                      className="text-xs text-slate-400 mt-2 flex items-center gap-1.5 font-medium line-clamp-1"
                      title={formatValidityText(flyer.validityText)}
                    >
                      <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">{formatValidityText(flyer.validityText)}</span>
                    </p>

                    {/* Data de Criação / Edição do Encarte */}
                    {flyer.createdAt && (
                      <p className="text-[11px] text-slate-400/90 mt-1.5 flex items-center gap-1.5 font-medium">
                        <Clock className="w-3.5 h-3.5 text-orange-400/80 shrink-0" />
                        <span>Criado: {formatDateTime(flyer.createdAt)}</span>
                        {flyer.updatedAt && flyer.updatedAt !== flyer.createdAt && (
                          <span className="text-slate-500">• Editado: {formatDateTime(flyer.updatedAt)}</span>
                        )}
                      </p>
                    )}
                  </div>

                  <div className="pt-4 mt-4 border-t border-slate-700/60 space-y-2">
                    {/* Botão de Destaque: Conferir Imagens & Gerar Legenda com IA */}
                    <button
                      type="button"
                      disabled={isOpening}
                      onClick={() => handleOpenFullFlyer(flyer.id, 'publish')}
                      className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-orange-600 via-amber-500 to-orange-500 hover:from-orange-500 hover:to-amber-400 text-white font-black text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-orange-600/20 hover:scale-[1.01] disabled:opacity-50"
                    >
                      <Sparkles className="w-4 h-4 text-amber-200" />
                      {isOpening ? 'Carregando...' : 'Conferir & Gerar Legenda IA'}
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        disabled={isOpening}
                        onClick={() => handleOpenFullFlyer(flyer.id, 'edit')}
                        className="flex-1 py-2 rounded-xl bg-slate-700/80 hover:bg-slate-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow disabled:opacity-50"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-orange-400" />
                        Abrir no Editor
                      </button>

                      <button
                        onClick={() => handleDuplicate(flyer.id)}
                        className="p-2 text-slate-300 bg-slate-700 hover:bg-slate-600 rounded-xl transition cursor-pointer"
                        title="Duplicar Encarte"
                      >
                        <Copy className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => handleDelete(flyer.id)}
                        className="p-2 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition cursor-pointer"
                        title="Excluir Encarte"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Paginação */}
      {pagination && pagination.total > 0 && (
        <PaginationBar
          pagination={pagination}
          page={page}
          limit={limit}
          itemLabel="encartes"
          onPageChange={setPage}
          onLimitChange={(newLimit) => {
            setLimit(newLimit)
            setPage(1)
          }}
        />
      )}
    </div>
  )
}
