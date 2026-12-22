import { useState, useEffect, useRef } from 'react'
import type { FC, FormEvent } from 'react'
import {
  Palette,
  Plus,
  Trash2,
  Check,
  Upload,
  Sparkles,
  Table as TableIcon,
  LayoutGrid,
  Search,
  Image as ImageIcon,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { themeService, uploadService, resolveAssetUrl } from '../services/api'
import type { Theme, PaginationMeta } from '../types'
import { useToast } from '../context/ToastContext'
import { useAuth } from '../context/AuthContext'
import { getPlanConfig } from '../constants/plans'
import { CoverStudioModal } from './CoverStudioModal'
import type { CoverStudioDraft } from './CoverStudioModal'
import { PaginationBar } from './PaginationBar'

interface ThemesManagerProps {
  onSelectTheme?: (theme: Theme) => void
  activeThemeId?: number
}

export const ThemesManager: FC<ThemesManagerProps> = ({ onSelectTheme, activeThemeId }) => {
  const { toast, showConfirm } = useToast()
  const { company, isAdmin } = useAuth()
  const plan = getPlanConfig(company?.planName)
  const canUseCoverStudio = isAdmin || plan.features.allowCoverStudio
  const [themes, setThemes] = useState<Theme[]>([])
  const [pagination, setPagination] = useState<PaginationMeta | null>(null)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const abortControllerRef = useRef<AbortController | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isCoverStudioOpen, setIsCoverStudioOpen] = useState(false)
  const [coverStudioDraft, setCoverStudioDraft] = useState<CoverStudioDraft | null>(null)
  const [uploadingBg, setUploadingBg] = useState(false)
  const [isDraggingBg, setIsDraggingBg] = useState(false)

  const [formData, setFormData] = useState<Partial<Theme>>({
    name: '',
    primaryColor: '#ea580c',
    secondaryColor: '#142c67',
    badgeColor: '#f97316',
    backgroundImage: '',
    headerImage: '',
    isDefault: false,
  })

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const loadThemes = async () => {
    abortControllerRef.current?.abort()
    const controller = new AbortController()
    abortControllerRef.current = controller

    try {
      setLoading(true)
      const res = await themeService.getPaginated(
        {
          page,
          limit,
          q: debouncedSearch.trim() || undefined,
        },
        controller.signal
      )

      if (res && Array.isArray(res.data) && res.meta) {
        setThemes(res.data)
        setPagination(res.meta)
      } else if (Array.isArray(res)) {
        // Fallback caso o servidor ainda não tenha sido reiniciado
        const q = debouncedSearch.trim().toLowerCase()
        const filtered = q ? res.filter((t: Theme) => (t.name || '').toLowerCase().includes(q)) : res
        const total = filtered.length
        const lastPage = Math.max(1, Math.ceil(total / limit))
        const safePage = Math.min(page, lastPage)
        setThemes(filtered.slice((safePage - 1) * limit, safePage * limit))
        setPagination({ total, perPage: limit, currentPage: safePage, lastPage })
      }
    } catch (err: any) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return
      console.error('Erro ao buscar temas', err)
    } finally {
      if (abortControllerRef.current === controller) {
        setLoading(false)
      }
    }
  }

  useEffect(() => {
    loadThemes()
    return () => {
      abortControllerRef.current?.abort()
    }
  }, [page, limit, debouncedSearch])

  const filteredThemes = themes

  const handleUpload = async (type: 'bg' | 'header', file: File) => {
    try {
      if (type === 'bg') setUploadingBg(true)

      const res = await uploadService.uploadFile(file)
      const url = resolveAssetUrl(res.url)

      setFormData((prev) => ({
        ...prev,
        [type === 'bg' ? 'backgroundImage' : 'headerImage']: url,
      }))
    } catch (err) {
      console.error('Falha no upload', err)
      const reader = new FileReader()
      reader.onload = () => {
        setFormData((prev) => ({
          ...prev,
          [type === 'bg' ? 'backgroundImage' : 'headerImage']: reader.result as string,
        }))
      }
      reader.readAsDataURL(file)
    } finally {
      if (type === 'bg') setUploadingBg(false)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!formData.name?.trim()) {
      toast.warning('Informe o nome da capa/tema.')
      return
    }

    try {
      await themeService.create(formData)
      toast.success('Capa/tema criada com sucesso!')
      setIsModalOpen(false)
      setFormData({
        name: '',
        primaryColor: '#ea580c',
        secondaryColor: '#142c67',
        badgeColor: '#f97316',
        backgroundImage: '',
        headerImage: '',
        isDefault: false,
      })
      loadThemes()
    } catch (err) {
      console.error('Erro ao salvar capa/tema', err)
      toast.error('Erro ao salvar tema na API.')
    }
  }

  const handleDelete = async (id: number) => {
    const confirmed = await showConfirm({
      title: 'Excluir Tema',
      message: 'Deseja realmente excluir esta capa/tema promocional?',
      confirmText: 'Excluir',
      cancelText: 'Cancelar',
      isDestructive: true,
    })
    if (!confirmed) return

    try {
      await themeService.delete(id)
      toast.success('Tema excluído com sucesso!')
      if (themes.length === 1 && page > 1) {
        setPage((prev) => prev - 1)
      } else {
        loadThemes()
      }
    } catch (err) {
      console.error('Erro ao deletar', err)
      toast.error('Erro ao excluir tema.')
    }
  }

  return (
    <div className="space-y-3.5">
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between bg-slate-900/90 px-4 py-3 rounded-xl border border-slate-800 backdrop-blur">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Palette className="w-5 h-5 text-orange-500" />
            Capas & Fundos
          </h2>
          <p className="text-xs text-slate-400">
            Crie capas personalizadas para Post e Story ou gerencie seus temas promocionais.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Alternar Tabela / Cards */}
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
            onClick={() => {
              if (!canUseCoverStudio) {
                toast.warning(
                  `O Estúdio de Capas está disponível a partir do plano Profissional. Seu plano atual é ${plan.name}.`
                )
                return
              }
              setCoverStudioDraft(null)
              setIsCoverStudioOpen(true)
            }}
            className={`px-3.5 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 shadow transition cursor-pointer ${
              canUseCoverStudio
                ? 'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white'
                : 'bg-slate-800 text-slate-400 border border-slate-700 hover:border-amber-500/40'
            }`}
            title={
              canUseCoverStudio
                ? 'Criar capa personalizada para Post ou Story com imagens, remoção de fundo, camadas e texto'
                : 'Recurso disponível a partir do plano Profissional'
            }
          >
            <Sparkles className="w-3.5 h-3.5 text-yellow-100" />
            {canUseCoverStudio ? 'Criar Capa no Estúdio' : 'Estúdio de Capas (Pro)'}
          </button>

          <button
            onClick={() => setIsModalOpen(true)}
            className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1.5 border border-slate-700 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Upload Rápido
          </button>
        </div>
      </div>

      {/* Barra de Busca */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="Buscar capa ou tema..."
            className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-orange-500 transition"
          />
        </div>
        <span className="text-xs text-slate-400 font-semibold shrink-0">
          {pagination?.total ?? filteredThemes.length}{' '}
          {(pagination?.total ?? filteredThemes.length) === 1 ? 'capa' : 'capas'}
        </span>
      </div>

      {/* Conteúdo: Tabela ou Cards */}
      {loading ? (
        <div className="space-y-2.5 p-6 bg-slate-900/60 rounded-2xl border border-slate-800 animate-pulse">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-12 bg-slate-800/70 rounded-xl" />
          ))}
        </div>
      ) : filteredThemes.length === 0 ? (
        <div className="bg-slate-900/60 border border-dashed border-slate-800 rounded-2xl p-10 text-center text-slate-400 text-sm">
          Nenhuma capa encontrada. Clique em <b>Criar Capa no Estúdio</b> ou <b>Upload Rápido</b>.
        </div>
      ) : viewMode === 'table' ? (
        /* VISUALIZAÇÃO EM TABELA */
        <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90 shadow-xl backdrop-blur">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-300">
              <thead className="bg-slate-950/80 text-[11px] font-black uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4 w-24 text-center">Preview</th>
                  <th className="py-3 px-4">Nome da Capa / Tema</th>
                  <th className="py-3 px-4 w-56">Paleta de Cores</th>
                  <th className="py-3 px-4 w-72 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                <AnimatePresence>
                  {filteredThemes.map((t) => {
                    const isSelected = activeThemeId === t.id

                    return (
                      <motion.tr
                        key={t.id}
                        layout
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className={`transition-colors group ${
                          isSelected ? 'bg-orange-500/10' : 'hover:bg-slate-800/45'
                        }`}
                      >
                        {/* Miniatura */}
                        <td className="py-2.5 px-4 text-center">
                          <div
                            className="w-16 h-12 mx-auto rounded-lg border border-slate-700/80 overflow-hidden flex items-center justify-center shadow-inner"
                            style={{
                              backgroundColor: t.primaryColor || '#1e293b',
                              backgroundImage: t.backgroundImage ? `url(${t.backgroundImage})` : undefined,
                              backgroundSize: 'cover',
                              backgroundPosition: 'center',
                            }}
                          >
                            {!t.backgroundImage && (
                              <ImageIcon className="w-4 h-4 text-white/50" />
                            )}
                          </div>
                        </td>

                        {/* Nome */}
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white text-sm group-hover:text-orange-400 transition">
                              {t.name}
                            </span>
                            {Boolean(t.isDefault) && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[10px] font-black uppercase">
                                Padrão
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-500 font-mono">ID #{t.id}</span>
                        </td>

                        {/* Cores */}
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-3 text-xs">
                            <span className="flex items-center gap-1.5 text-slate-400">
                              <span
                                className="w-4 h-4 rounded-md border border-white/25 shadow-sm shrink-0"
                                style={{ backgroundColor: t.primaryColor }}
                              />
                              <span className="font-mono text-[11px]">{t.primaryColor}</span>
                            </span>
                            <span className="flex items-center gap-1.5 text-slate-400">
                              <span
                                className="w-4 h-4 rounded-md border border-white/25 shadow-sm shrink-0"
                                style={{ backgroundColor: t.secondaryColor }}
                              />
                              <span className="font-mono text-[11px]">{t.secondaryColor}</span>
                            </span>
                          </div>
                        </td>

                        {/* Ações */}
                        <td className="py-2.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {onSelectTheme && (
                              <button
                                onClick={() => onSelectTheme(t)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                                  isSelected
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                                }`}
                              >
                                {isSelected ? (
                                  <>
                                    <Check className="w-3.5 h-3.5" /> Em Uso
                                  </>
                                ) : (
                                  'Aplicar'
                                )}
                              </button>
                            )}

                            <button
                              onClick={() => {
                                setCoverStudioDraft({ theme: t })
                                setIsCoverStudioOpen(true)
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-orange-600/15 hover:bg-orange-600 text-orange-300 hover:text-white border border-orange-500/40 hover:border-orange-500 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                              title="Editar esta capa no Estúdio de Capas"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>Estúdio</span>
                            </button>

                            <button
                              onClick={() => handleDelete(t.id)}
                              className="p-1.5 bg-slate-800 hover:bg-red-600/90 text-slate-400 hover:text-white rounded-lg border border-slate-700 hover:border-red-500 transition cursor-pointer"
                              title="Excluir Tema"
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <AnimatePresence>
            {filteredThemes.map((t) => {
              const isSelected = activeThemeId === t.id

              return (
                <motion.div
                  key={t.id}
                  layout
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.22 }}
                  className={`relative rounded-3xl p-5 border-2 transition-colors overflow-hidden flex flex-col justify-between shadow-xl ${
                    isSelected
                      ? 'border-orange-500 bg-slate-850 ring-4 ring-orange-500/20'
                      : 'border-slate-700 bg-slate-800/90 hover:border-slate-500'
                  }`}
                >
                {/* Visual Preview do Tema */}
                <div
                  className="w-full h-36 rounded-2xl p-3 flex flex-col justify-between shadow-inner relative overflow-hidden mb-4 border border-white/20"
                  style={{
                    backgroundColor: t.primaryColor,
                    backgroundImage: t.backgroundImage ? `url(${t.backgroundImage})` : undefined,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="px-3 py-1 rounded-full bg-black/40 backdrop-blur text-white text-[10px] font-black uppercase tracking-wider">
                      Cabeçalho
                    </span>
                    {Boolean(t.isDefault) && (
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-amber-950 text-[10px] font-black uppercase">
                        Padrão
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <div
                      className="px-3 py-1 rounded-xl text-white text-xs font-black shadow"
                      style={{ backgroundColor: t.secondaryColor }}
                    >
                      R$ 0,00
                    </div>
                    <div
                      className="w-5 h-5 rounded-full border border-white shadow"
                      style={{ backgroundColor: t.primaryColor }}
                    />
                    <div
                      className="w-5 h-5 rounded-full border border-white shadow"
                      style={{ backgroundColor: t.secondaryColor }}
                    />
                  </div>
                </div>

                {/* Informações */}
                <div>
                  <h4 className="text-lg font-black text-white">{t.name}</h4>
                  <p className="text-xs text-slate-400 mt-1">
                    Cores: Fundo ({t.primaryColor}) | Preço ({t.secondaryColor})
                  </p>
                </div>

                {/* Botões de Ação */}
                <div className="flex items-center justify-between gap-2 pt-4 mt-4 border-t border-slate-700/60">
                  {onSelectTheme && (
                    <button
                      onClick={() => onSelectTheme(t)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-700 hover:bg-slate-600 text-slate-200'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Check className="w-4 h-4" /> Em Uso no Encarte
                        </>
                      ) : (
                        'Aplicar ao Encarte'
                      )}
                    </button>
                  )}

                  <div className="flex items-center gap-1.5 ml-auto">
                    <button
                      onClick={() => {
                        setCoverStudioDraft({ theme: t })
                        setIsCoverStudioOpen(true)
                      }}
                      className="px-2.5 py-2 rounded-xl bg-orange-600/15 hover:bg-orange-600 text-orange-300 hover:text-white border border-orange-500/40 hover:border-orange-500 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                      title="Editar esta capa no Estúdio de Capas"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Estúdio</span>
                    </button>

                    <button
                      onClick={() => handleDelete(t.id)}
                      className="p-2 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition cursor-pointer"
                      title="Excluir Tema"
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
          itemLabel="capas"
          onPageChange={setPage}
          onLimitChange={(newLimit) => {
            setLimit(newLimit)
            setPage(1)
          }}
        />
      )}

      {/* Modal Nova Capa */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsModalOpen(false)}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 15 }}
              transition={{ type: 'spring', damping: 25, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-slate-700 w-full max-w-lg rounded-3xl p-6 shadow-2xl"
            >
            <h3 className="text-xl font-black text-white mb-4 flex items-center gap-2">
              <Palette className="w-5 h-5 text-orange-500" />
              Criar Nova Capa / Tema de Fundo
            </h3>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Nome do Tema
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Ofertas de Fim de Semana - Azul Royal"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-orange-500"
                />
              </div>

              {/* Seletor de Cores */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Cor Primária (Fundo)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={formData.primaryColor}
                      onChange={(e) => setFormData({ ...formData, primaryColor: e.target.value })}
                      className="w-10 h-10 rounded-xl bg-transparent border-0 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={formData.primaryColor}
                      onChange={(e) => setFormData({ ...formData, primaryColor: e.target.value })}
                      className="flex-1 px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Cor da Tag de Preço
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={formData.secondaryColor}
                      onChange={(e) => setFormData({ ...formData, secondaryColor: e.target.value })}
                      className="w-10 h-10 rounded-xl bg-transparent border-0 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={formData.secondaryColor}
                      onChange={(e) => setFormData({ ...formData, secondaryColor: e.target.value })}
                      className="flex-1 px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Upload de Imagem de Fundo com Drag & Drop */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Imagem de Fundo Geral (Opcional - arraste ou clique)
                </label>
                <label
                  onDragOver={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    e.dataTransfer.dropEffect = 'copy'
                    setIsDraggingBg(true)
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setIsDraggingBg(false)
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    setIsDraggingBg(false)
                    if (e.dataTransfer.files?.[0]) {
                      handleUpload('bg', e.dataTransfer.files[0])
                    }
                  }}
                  className={`flex flex-col items-center justify-center gap-2 px-4 py-4 rounded-xl cursor-pointer text-xs font-semibold transition border-2 border-dashed ${
                    isDraggingBg
                      ? 'border-orange-500 bg-orange-500/15 text-orange-300 ring-2 ring-orange-500/30'
                      : 'border-slate-600 bg-slate-800 hover:border-orange-500 text-slate-300'
                  }`}
                >
                  <Upload className={`w-5 h-5 text-orange-400 ${isDraggingBg ? 'animate-bounce' : ''}`} />
                  <span>
                    {isDraggingBg
                      ? 'Solte a imagem aqui para enviar!'
                      : uploadingBg
                      ? 'Enviando imagem de fundo...'
                      : 'Arraste uma imagem ou clique para upload'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => e.target.files?.[0] && handleUpload('bg', e.target.files[0])}
                    className="hidden"
                  />
                </label>
                {formData.backgroundImage && (
                  <span className="text-[11px] text-emerald-400 block mt-1 font-bold">✓ Fundo carregado</span>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-400 hover:text-white font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-sm shadow-lg shadow-orange-600/30 cursor-pointer"
                >
                  Salvar Tema
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>

      {/* Modal Grande do Estúdio de Capas & Fundos */}
      <CoverStudioModal
        isOpen={isCoverStudioOpen}
        onClose={() => setIsCoverStudioOpen(false)}
        initialDraft={coverStudioDraft}
        onSaved={() => {
          loadThemes()
        }}
      />
    </div>
  )
}
