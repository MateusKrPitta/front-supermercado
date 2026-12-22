import { useState, useEffect, useRef } from 'react'
import type { FC, ChangeEvent, FormEvent } from 'react'
import {
  Plus,
  Search,
  Trash2,
  Upload,
  ShoppingBag,
  RefreshCw,
  AlertCircle,
  Edit3,
  ChevronLeft,
  ChevronRight,
  Table as TableIcon,
  LayoutGrid,
  X,
  Image as ImageIcon,
  Check,
  Sparkles,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { CustomSelect } from './CustomSelect'
import { ProductImageStudio } from './ProductImageStudio'
import type { StudioProductDraft } from './ProductImageStudio'
import { productService, uploadService, resolveAssetUrl } from '../services/api'
import type { Product, PaginationMeta } from '../types'
import { useToast } from '../context/ToastContext'
import { useAuth } from '../context/AuthContext'

export const ProductsManager: FC = () => {
  const { toast, showConfirm } = useToast()
  const { isAdmin } = useAuth()
  const [products, setProducts] = useState<Product[]>([])
  const [pagination, setPagination] = useState<PaginationMeta | null>(null)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('Todos')
  const [scopeFilter, setScopeFilter] = useState<'all' | 'global' | 'mine'>('all')
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table')
  const abortControllerRef = useRef<AbortController | null>(null)

  // Modal de Cadastro / Edição
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [uploading, setUploading] = useState(false)

  // Modal Grande do Estúdio de Fotos
  const [isStudioModalOpen, setIsStudioModalOpen] = useState(false)
  const [studioDraft, setStudioDraft] = useState<StudioProductDraft | null>(null)

  // Formulário do produto
  const [formData, setFormData] = useState({
    name: '',
    category: 'Mercearia',
    unit: 'un',
    imageUrl: '',
  })

  const categories = [
    'Todos',
    'Mercearia',
    'Bebidas',
    'Carnes',
    'Hortifruti',
    'Laticínios',
    'Congelados',
    'Limpeza',
    'Higiene',
  ]

  // Debounce na busca (300ms) para evitar disparos a cada tecla digitada
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])

  // Carregar produtos com paginação e cancelamento de requisições antigas (AbortController)
  const loadProducts = async () => {
    abortControllerRef.current?.abort()
    const controller = new AbortController()
    abortControllerRef.current = controller

    try {
      setLoading(true)
      const res = await productService.getPaginated(
        {
          page,
          limit,
          q: debouncedSearch.trim() || undefined,
          category: selectedCategory !== 'Todos' ? selectedCategory : undefined,
          scope: !isAdmin ? scopeFilter : undefined,
        },
        controller.signal
      )

      if (res && res.data && res.meta) {
        setProducts(res.data)
        setPagination(res.meta)
      } else if (Array.isArray(res)) {
        // Fallback caso venha array puro
        setProducts(res)
        setPagination(null)
      }
    } catch (err: any) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
        return
      }
      console.error('Erro ao carregar produtos paginados da API', err)
    } finally {
      if (abortControllerRef.current === controller) {
        setLoading(false)
      }
    }
  }

  // Recarregar quando página, limite, busca (debounced), categoria ou escopo mudarem
  useEffect(() => {
    loadProducts()
    return () => {
      abortControllerRef.current?.abort()
    }
  }, [page, limit, debouncedSearch, selectedCategory, scopeFilter])

  // Resetar para página 1 ao buscar ou trocar categoria
  const handleSearchChange = (value: string) => {
    setSearch(value)
    setPage(1)
  }

  const handleCategoryChange = (cat: string) => {
    setSelectedCategory(cat)
    setPage(1)
  }

  // Abrir modal em modo criação
  const handleOpenCreateModal = () => {
    setEditingProduct(null)
    setFormData({
      name: '',
      category: selectedCategory !== 'Todos' ? selectedCategory : 'Mercearia',
      unit: 'un',
      imageUrl: '',
    })
    setIsModalOpen(true)
  }

  // Abrir modal em modo edição
  const handleOpenEditModal = (prod: Product) => {
    setEditingProduct(prod)
    setFormData({
      name: prod.name,
      category: prod.category || 'Mercearia',
      unit: prod.unit || 'un',
      imageUrl: prod.imageUrl || '',
    })
    setIsModalOpen(true)
  }

  // Abrir Estúdio de Fotos limpo (novo produto) na modal grande
  const handleOpenEmptyStudio = () => {
    setStudioDraft(null)
    setIsStudioModalOpen(true)
  }

  // Abrir produto existente direto na modal grande do Estúdio de Fotos
  const handleOpenProductInStudio = (prod: Product) => {
    setStudioDraft({
      id: prod.id,
      name: prod.name,
      category: prod.category || 'Mercearia',
      unit: prod.unit || 'un',
      imageUrl: prod.imageUrl || undefined,
    })
    setIsStudioModalOpen(true)
  }

  // Transferir rascunho atual do modal de produto para a modal grande do Estúdio de Fotos
  const handleOpenModalDraftInStudio = () => {
    setIsModalOpen(false)
    setStudioDraft({
      id: editingProduct?.id,
      name: formData.name,
      category: formData.category,
      unit: formData.unit,
      imageUrl: formData.imageUrl || undefined,
    })
    setIsStudioModalOpen(true)
  }

  // Estado para drag and drop na zona de upload do modal
  const [isDraggingOverDropzone, setIsDraggingOverDropzone] = useState(false)
  const dropzoneDragCounter = useRef(0)

  // Estado para drag and drop direto sobre os produtos da lista/grid
  const [dragOverProductId, setDragOverProductId] = useState<number | null>(null)

  // Processar arquivo de imagem (usado por input, drop e paste)
  const processFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.warning('Por favor, selecione apenas arquivos de imagem (PNG, JPG, WebP, etc.).')
      return
    }

    try {
      setUploading(true)
      const result = await uploadService.uploadFile(file)
      const fullUrl = resolveAssetUrl(result.url)
      setFormData((prev) => ({ ...prev, imageUrl: fullUrl }))
      toast.success('Imagem carregada com sucesso!')
    } catch (err) {
      console.error('Erro no upload da imagem', err)
      const reader = new FileReader()
      reader.onload = () => {
        setFormData((prev) => ({ ...prev, imageUrl: reader.result as string }))
        toast.info('Imagem carregada localmente.')
      }
      reader.readAsDataURL(file)
    } finally {
      setUploading(false)
    }
  }

  // Upload convencional via <input type="file" />
  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    await processFile(file)
    e.target.value = ''
  }

  // Handlers de Drag & Drop no Modal
  const handleModalDragEnter = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    dropzoneDragCounter.current += 1
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDraggingOverDropzone(true)
    }
  }

  const handleModalDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    dropzoneDragCounter.current -= 1
    if (dropzoneDragCounter.current <= 0) {
      dropzoneDragCounter.current = 0
      setIsDraggingOverDropzone(false)
    }
  }

  const handleModalDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    e.dataTransfer.dropEffect = 'copy'
  }

  const handleModalDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDraggingOverDropzone(false)
    dropzoneDragCounter.current = 0

    // 1. Arquivos locais do computador
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0]
      await processFile(file)
      return
    }

    // 2. Links ou imagens arrastadas da internet/outra aba
    const uriList = e.dataTransfer.getData('text/uri-list')
    const plainText = e.dataTransfer.getData('text/plain')
    const droppedUrl = (uriList || plainText || '').trim()

    if (
      droppedUrl &&
      (droppedUrl.startsWith('http://') ||
        droppedUrl.startsWith('https://') ||
        droppedUrl.startsWith('data:image/'))
    ) {
      setFormData((prev) => ({ ...prev, imageUrl: droppedUrl }))
      toast.success('Imagem arrastada com sucesso!')
    }
  }

  // Suporte a colar imagem com Ctrl+V quando o modal estiver aberto
  useEffect(() => {
    if (!isModalOpen) return

    const handlePaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return

      for (let i = 0; i < items.length; i++) {
        const item = items[i]
        if (item.type.indexOf('image') !== -1) {
          const file = item.getAsFile()
          if (file) {
            e.preventDefault()
            await processFile(file)
            break
          }
        }
      }
    }

    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [isModalOpen])

  // Drag & drop rápido direto sobre produtos da lista/grid
  const handleDirectProductDrop = async (e: React.DragEvent, prod: Product) => {
    e.preventDefault()
    e.stopPropagation()
    setDragOverProductId(null)

    // Arquivo local
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0]
      if (!file.type.startsWith('image/')) {
        toast.warning('Apenas arquivos de imagem são aceitos!')
        return
      }

      try {
        toast.info(`Atualizando foto de "${prod.name}"...`)
        const result = await uploadService.uploadFile(file)
        const fullUrl = resolveAssetUrl(result.url)

        await productService.update(prod.id, {
          name: prod.name,
          category: prod.category,
          unit: prod.unit,
          imageUrl: fullUrl,
        })

        setProducts((prev) =>
          prev.map((p) => (p.id === prod.id ? { ...p, imageUrl: fullUrl } : p))
        )
        toast.success(`Foto de "${prod.name}" atualizada com sucesso!`)
      } catch (err) {
        console.error('Erro ao atualizar foto arrastada:', err)
        toast.error('Erro ao enviar imagem do produto.')
      }
      return
    }

    // Link/URL arrastado da internet
    const uriList = e.dataTransfer.getData('text/uri-list')
    const plainText = e.dataTransfer.getData('text/plain')
    const droppedUrl = (uriList || plainText || '').trim()

    if (
      droppedUrl &&
      (droppedUrl.startsWith('http://') ||
        droppedUrl.startsWith('https://') ||
        droppedUrl.startsWith('data:image/'))
    ) {
      try {
        await productService.update(prod.id, {
          name: prod.name,
          category: prod.category,
          unit: prod.unit,
          imageUrl: droppedUrl,
        })
        setProducts((prev) =>
          prev.map((p) => (p.id === prod.id ? { ...p, imageUrl: droppedUrl } : p))
        )
        toast.success(`Foto de "${prod.name}" atualizada com sucesso!`)
      } catch (err) {
        console.error('Erro ao atualizar foto:', err)
        toast.error('Erro ao atualizar imagem do produto.')
      }
    }
  }

  // Salvar (Criar ou Atualizar)
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!formData.name.trim() || !formData.imageUrl) {
      toast.warning('Preencha o nome do produto e adicione a imagem!')
      return
    }

    try {
      if (editingProduct) {
        await productService.update(editingProduct.id, formData)
        toast.success('Produto atualizado com sucesso!')
      } else {
        await productService.create(formData)
        toast.success('Produto cadastrado com sucesso!')
      }

      setIsModalOpen(false)
      setEditingProduct(null)
      setFormData({ name: '', category: 'Mercearia', unit: 'un', imageUrl: '' })
      loadProducts()
    } catch (err) {
      console.error('Erro ao salvar produto', err)
      toast.error('Erro ao salvar produto na API.')
    }
  }

  // Excluir produto
  const handleDelete = async (id: number, name: string) => {
    const confirmed = await showConfirm({
      title: 'Excluir Produto',
      message: `Deseja realmente excluir o produto "${name}"? Esta ação removerá o produto do catálogo.`,
      confirmText: 'Excluir',
      cancelText: 'Cancelar',
      isDestructive: true,
    })
    if (!confirmed) return

    try {
      await productService.delete(id)
      toast.success('Produto excluído com sucesso!')

      // Se for o último item da página atual e não for a primeira página, volta uma
      if (products.length === 1 && page > 1) {
        setPage((prev) => prev - 1)
      } else {
        loadProducts()
      }
    } catch (err) {
      console.error('Erro ao excluir produto', err)
      toast.error('Erro ao excluir produto.')
    }
  }

  // Badge de cor por categoria
  const getCategoryBadgeClass = (category: string) => {
    switch (category) {
      case 'Mercearia':
        return 'bg-blue-950/80 text-blue-400 border-blue-800/60'
      case 'Bebidas':
        return 'bg-purple-950/80 text-purple-400 border-purple-800/60'
      case 'Carnes':
        return 'bg-red-950/80 text-red-400 border-red-800/60'
      case 'Hortifruti':
        return 'bg-emerald-950/80 text-emerald-400 border-emerald-800/60'
      case 'Laticínios':
        return 'bg-amber-950/80 text-amber-400 border-amber-800/60'
      case 'Congelados':
        return 'bg-cyan-950/80 text-cyan-400 border-cyan-800/60'
      case 'Limpeza':
        return 'bg-teal-950/80 text-teal-400 border-teal-800/60'
      case 'Higiene':
        return 'bg-pink-950/80 text-pink-400 border-pink-800/60'
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700'
    }
  }

  return (
    <div className="space-y-3.5">
      {/* Topo com Ações e Título */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between bg-slate-900/90 px-4 py-3 rounded-xl border border-slate-800 backdrop-blur">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-orange-500" />
            Produtos
          </h2>
          <p className="text-xs text-slate-400">
            Gerencie o catálogo, fotos e abra o Estúdio de Fotos.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
          {/* Alternar Visualização: Tabela vs Cards */}
          <div className="flex items-center p-0.5 bg-slate-950 rounded-lg border border-slate-800">
            <button
              onClick={() => setViewMode('table')}
              className={`px-2 py-1 rounded-md text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-orange-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Exibir em formato de Tabela"
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Tabela</span>
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`px-2 py-1 rounded-md text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-orange-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Exibir em formato de Cards"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Cards</span>
            </button>
          </div>

          <button
            onClick={loadProducts}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700/80 flex items-center gap-1.5 transition cursor-pointer"
            title="Recarregar produtos diretamente da API"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-orange-400 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Atualizar</span>
          </button>

          <button
            onClick={handleOpenEmptyStudio}
            className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white font-bold text-xs flex items-center gap-1.5 shadow transition cursor-pointer"
            title="Abrir Estúdio de Fotos em tela cheia (camadas, remover fundo com IA e montar kits)"
          >
            <Sparkles className="w-3.5 h-3.5 text-yellow-100" />
            <span>Estúdio de Fotos</span>
          </button>

          <button
            onClick={handleOpenCreateModal}
            className="px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Produto</span>
          </button>
        </div>
      </div>



      {/* Barra de Filtros e Busca */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
          <div className="relative w-full md:w-80">
            <Search className="w-5 h-5 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por nome do produto..."
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-slate-400 focus:outline-none focus:border-orange-500 transition"
            />
          </div>

          {!isAdmin && (
            <div className="flex items-center p-1 bg-slate-900 border border-slate-800 rounded-xl shrink-0">
              {[
                { id: 'all', label: 'Todos' },
                { id: 'global', label: 'Catálogo Global' },
                { id: 'mine', label: 'Meus Produtos' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setScopeFilter(opt.id as 'all' | 'global' | 'mine')
                    setPage(1)
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    scopeFilter === opt.id
                      ? 'bg-orange-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Categorias Pills */}
        <div className="flex items-center gap-2 overflow-x-auto w-full pb-2 md:pb-0 scrollbar-none">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => handleCategoryChange(cat)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-orange-500 text-white shadow-md'
                  : 'bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* CONTEÚDO: TABELA OU GRID */}
      {loading ? (
        <div className="space-y-3 p-8 bg-slate-900/60 rounded-3xl border border-slate-800 text-center animate-pulse">
          <div className="h-10 bg-slate-800 rounded-xl" />
          <div className="h-14 bg-slate-800/60 rounded-xl" />
          <div className="h-14 bg-slate-800/60 rounded-xl" />
          <div className="h-14 bg-slate-800/60 rounded-xl" />
          <div className="h-14 bg-slate-800/60 rounded-xl" />
        </div>
      ) : products.length === 0 ? (
        <div className="bg-slate-800/40 border border-dashed border-slate-700 rounded-2xl p-12 text-center flex flex-col items-center">
          <AlertCircle className="w-12 h-12 text-slate-500 mb-3" />
          <h3 className="text-lg font-bold text-slate-300">Nenhum produto encontrado</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-md">
            {search
              ? `Nenhum resultado para "${search}". Tente buscar por outro termo.`
              : 'Clique em "Novo Produto" para cadastrar seu primeiro item na API.'}
          </p>
        </div>
      ) : viewMode === 'table' ? (
        /* ========================================================
           VISUALIZAÇÃO EM FORMATO DE TABELA
           ======================================================== */
        <div className="overflow-hidden rounded-3xl border border-slate-700/80 bg-slate-900/90 shadow-2xl backdrop-blur">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-300">
              <thead className="bg-slate-800/90 text-xs font-black uppercase tracking-wider text-slate-400 border-b border-slate-700/80">
                <tr>
                  <th className="py-4 px-5 w-24 text-center">Foto</th>
                  <th className="py-4 px-5">Nome do Produto</th>
                  <th className="py-4 px-5 w-40">Categoria</th>
                  <th className="py-4 px-5 w-28 text-center">Unidade</th>
                  <th className="py-4 px-5 w-56 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                <AnimatePresence>
                  {products.map((prod) => (
                    <motion.tr
                      key={prod.id}
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onDragOver={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        setDragOverProductId(prod.id)
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                          setDragOverProductId(null)
                        }
                      }}
                      onDrop={(e) => handleDirectProductDrop(e, prod)}
                      className={`transition-all group ${
                        dragOverProductId === prod.id
                          ? 'bg-orange-500/20 ring-2 ring-orange-500 shadow-lg'
                          : 'hover:bg-slate-800/50'
                      }`}
                    >
                      {/* Foto */}
                      <td className="py-3 px-5 text-center">
                        <div className={`w-14 h-14 mx-auto rounded-xl bg-slate-950/80 border p-1 flex items-center justify-center overflow-hidden transition relative ${
                          dragOverProductId === prod.id
                            ? 'border-orange-500 ring-2 ring-orange-400 bg-orange-500/10'
                            : 'border-slate-700/60 group-hover:border-orange-500/50'
                        }`}>
                          {dragOverProductId === prod.id ? (
                            <div className="flex flex-col items-center justify-center text-orange-400">
                              <Upload className="w-5 h-5 animate-bounce" />
                              <span className="text-[9px] font-black leading-tight">Solte</span>
                            </div>
                          ) : prod.imageUrl ? (
                            <img
                              src={prod.imageUrl}
                              alt={prod.name}
                              className="max-h-full max-w-full object-contain filter drop-shadow group-hover:scale-110 transition-transform"
                            />
                          ) : (
                            <ImageIcon className="w-6 h-6 text-slate-600" />
                          )}
                        </div>
                      </td>

                      {/* Nome */}
                      <td className="py-3 px-5">
                        <span className="font-extrabold text-white text-base block group-hover:text-orange-400 transition">
                          {prod.name}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono">
                          ID #{prod.id}
                        </span>
                      </td>

                      {/* Categoria */}
                      <td className="py-3 px-5">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-xs font-bold border ${getCategoryBadgeClass(
                            prod.category
                          )}`}
                        >
                          {prod.category}
                        </span>
                      </td>

                      {/* Unidade */}
                      <td className="py-3 px-5 text-center">
                        <span className="text-xs font-bold text-slate-300 bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-700">
                          {prod.unit || 'un'}
                        </span>
                      </td>

                      {/* Ações (Estúdio, Editar & Excluir) */}
                      <td className="py-3 px-5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleOpenProductInStudio(prod)}
                            className="p-2 bg-orange-600/15 hover:bg-orange-600 text-orange-300 hover:text-white rounded-xl border border-orange-500/40 hover:border-orange-500 transition cursor-pointer shadow flex items-center gap-1.5 text-xs font-bold"
                            title="Abrir foto deste produto no Estúdio de Fotos (camadas / remover fundo)"
                          >
                            <Sparkles className="w-4 h-4" />
                            <span className="hidden lg:inline">Estúdio</span>
                          </button>

                          <button
                            onClick={() => handleOpenEditModal(prod)}
                            className="p-2 bg-slate-800 hover:bg-orange-600 text-slate-300 hover:text-white rounded-xl border border-slate-700 hover:border-orange-500 transition cursor-pointer shadow flex items-center gap-1.5 text-xs font-bold"
                            title="Editar nome, foto e dados do produto"
                          >
                            <Edit3 className="w-4 h-4 text-orange-400 group-hover:text-white" />
                            <span className="hidden lg:inline">Editar</span>
                          </button>

                          <button
                            onClick={() => handleDelete(prod.id, prod.name)}
                            className="p-2 bg-slate-800 hover:bg-red-600/90 text-slate-400 hover:text-white rounded-xl border border-slate-700 hover:border-red-500 transition cursor-pointer shadow"
                            title="Excluir este produto da API"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ========================================================
           VISUALIZAÇÃO EM FORMATO DE CARDS / GRID
           ======================================================== */
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          <AnimatePresence>
            {products.map((prod) => (
              <motion.div
                key={prod.id}
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                transition={{ duration: 0.2 }}
                onDragOver={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  setDragOverProductId(prod.id)
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDragOverProductId(null)
                  }
                }}
                onDrop={(e) => handleDirectProductDrop(e, prod)}
                className={`border rounded-2xl p-4 flex flex-col justify-between transition-all group shadow-md relative ${
                  dragOverProductId === prod.id
                    ? 'bg-orange-500/20 border-orange-500 ring-2 ring-orange-400 scale-[1.02]'
                    : 'bg-slate-800/90 border-slate-700/80 hover:border-orange-500/50'
                }`}
              >
                <div className={`relative aspect-square w-full rounded-xl flex items-center justify-center p-3 mb-3 overflow-hidden border transition ${
                  dragOverProductId === prod.id
                    ? 'bg-orange-500/30 border-orange-400'
                    : 'bg-slate-900/80 border-slate-700/40'
                }`}>
                  {dragOverProductId === prod.id ? (
                    <div className="flex flex-col items-center justify-center text-orange-300">
                      <Upload className="w-8 h-8 animate-bounce mb-1" />
                      <span className="text-xs font-black">Solte para atualizar!</span>
                    </div>
                  ) : (
                    <>
                      <img
                        src={prod.imageUrl}
                        alt={prod.name}
                        className="max-h-full max-w-full object-contain filter drop-shadow transition-transform group-hover:scale-105"
                      />
                      <span
                        className={`absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-bold border ${getCategoryBadgeClass(
                          prod.category
                        )}`}
                      >
                        {prod.category}
                      </span>
                    </>
                  )}
                </div>

                <div>
                  <h4 className="font-extrabold text-white text-base leading-snug line-clamp-2">
                    {prod.name}
                  </h4>
                  <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-700/60">
                    <span className="text-xs text-slate-400 font-semibold">{prod.unit}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleOpenProductInStudio(prod)}
                        className="p-1.5 text-orange-400 hover:text-white hover:bg-orange-600 rounded-lg transition cursor-pointer"
                        title="Abrir no Estúdio de Fotos"
                      >
                        <Sparkles className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleOpenEditModal(prod)}
                        className="p-1.5 text-slate-300 hover:text-orange-400 hover:bg-slate-700 rounded-lg transition cursor-pointer"
                        title="Editar produto"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(prod.id, prod.name)}
                        className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition cursor-pointer"
                        title="Excluir produto"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* ========================================================
          BARRA DE PAGINAÇÃO COMPLETA
          ======================================================== */}
      {pagination && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
          {/* Informações da Paginação */}
          <div className="flex items-center gap-4 text-xs text-slate-400">
            <span>
              Mostrando{' '}
              <b className="text-white">
                {pagination.total === 0 ? 0 : (page - 1) * limit + 1}
              </b>{' '}
              a{' '}
              <b className="text-white">
                {Math.min(page * limit, pagination.total)}
              </b>{' '}
              de <b className="text-orange-400">{pagination.total}</b> produtos
            </span>

            {/* Seletor de Itens por Página */}
            <div className="flex items-center gap-1.5 pl-3 border-l border-slate-700">
              <span>Por página:</span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value))
                  setPage(1)
                }}
                className="bg-slate-800 border border-slate-700 text-white rounded-lg px-2 py-1 text-xs font-bold focus:outline-none focus:border-orange-500 cursor-pointer"
              >
                <option value={8}>8</option>
                <option value={10}>10</option>
                <option value={15}>15</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>

          {/* Botões de Navegação */}
          <div className="flex items-center gap-1.5">
            {/* Página Anterior */}
            <button
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              disabled={page <= 1}
              className={`p-2 rounded-xl text-xs font-bold transition flex items-center gap-1 ${
                page <= 1
                  ? 'bg-slate-900 text-slate-600 cursor-not-allowed border border-slate-800'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer'
              }`}
              title="Página Anterior"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden md:inline">Anterior</span>
            </button>

            {/* Números das Páginas */}
            <div className="flex items-center gap-1 px-1">
              {Array.from({ length: pagination.lastPage }, (_, i) => i + 1)
                .filter((p) => {
                  // Mostrar primeira, última, e páginas ao redor da atual
                  if (pagination.lastPage <= 7) return true
                  if (p === 1 || p === pagination.lastPage) return true
                  return Math.abs(p - page) <= 1
                })
                .map((p, idx, arr) => {
                  const prevPage = arr[idx - 1]
                  const hasGap = prevPage && p - prevPage > 1

                  return (
                    <div key={p} className="flex items-center">
                      {hasGap && (
                        <span className="px-1 text-slate-600 text-xs font-bold select-none">
                          ...
                        </span>
                      )}
                      <button
                        onClick={() => setPage(p)}
                        className={`w-8 h-8 rounded-xl text-xs font-black transition cursor-pointer flex items-center justify-center ${
                          page === p
                            ? 'bg-orange-600 text-white shadow-md shadow-orange-600/30'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                        }`}
                      >
                        {p}
                      </button>
                    </div>
                  )
                })}
            </div>

            {/* Próxima Página */}
            <button
              onClick={() => setPage((prev) => Math.min(pagination.lastPage, prev + 1))}
              disabled={page >= pagination.lastPage}
              className={`p-2 rounded-xl text-xs font-bold transition flex items-center gap-1 ${
                page >= pagination.lastPage
                  ? 'bg-slate-900 text-slate-600 cursor-not-allowed border border-slate-800'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer'
              }`}
              title="Próxima Página"
            >
              <span className="hidden md:inline">Próxima</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL DE CADASTRO / EDIÇÃO DE PRODUTO
          ======================================================== */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsModalOpen(false)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 15 }}
              transition={{ type: 'spring', damping: 25, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-slate-700 w-full max-w-lg rounded-3xl p-6 shadow-2xl relative"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-black text-white flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-orange-500" />
                  {editingProduct
                    ? `Editar Produto #${editingProduct.id}`
                    : 'Cadastrar Novo Produto'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Nome do Produto */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Nome do Produto com Gramatura
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Maionese Hellmann's Sachê 200g"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-orange-500 text-sm font-semibold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {/* Categoria */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Categoria
                    </label>
                    <CustomSelect
                      value={formData.category}
                      onChange={(cat) => setFormData({ ...formData, category: String(cat) })}
                      options={categories
                        .filter((c) => c !== 'Todos')
                        .map((c) => ({
                          value: c,
                          label: c,
                        }))}
                      placeholder="Selecione a categoria"
                    />
                  </div>

                  {/* Unidade */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Unidade / Peso
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: un, 500g, 1kg, 2L"
                      value={formData.unit}
                      onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                      className="w-full px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white focus:outline-none focus:border-orange-500 text-sm font-semibold"
                    />
                  </div>
                </div>

                {/* Foto do Produto: Upload com Drag & Drop ou URL */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">
                      Foto do Produto (PNG sem fundo recomendado)
                    </label>
                    <div className="flex items-center gap-3">
                      {formData.imageUrl && (
                        <span className="text-emerald-400 text-[11px] font-bold flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Foto Carregada
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleOpenModalDraftInStudio}
                        className="text-[11px] font-bold text-orange-400 hover:text-orange-300 flex items-center gap-1 cursor-pointer transition"
                        title="Abrir o Estúdio de Fotos para montar camadas ou remover fundo"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Abrir no Estúdio</span>
                      </button>
                    </div>
                  </div>

                  {/* Dropzone Interativa */}
                  <div
                    onDragEnter={handleModalDragEnter}
                    onDragLeave={handleModalDragLeave}
                    onDragOver={handleModalDragOver}
                    onDrop={handleModalDrop}
                    className={`relative rounded-2xl transition-all duration-200 overflow-hidden ${
                      isDraggingOverDropzone
                        ? 'border-2 border-dashed border-orange-500 bg-orange-500/15 ring-4 ring-orange-500/20 scale-[1.01]'
                        : 'border-2 border-dashed border-slate-700 hover:border-slate-500 bg-slate-900/60 hover:bg-slate-900/80'
                    }`}
                  >
                    {/* Se estiver arrastando arquivo sobre o dropzone */}
                    {isDraggingOverDropzone ? (
                      <div className="py-8 px-4 flex flex-col items-center justify-center text-center">
                        <div className="w-14 h-14 rounded-2xl bg-orange-500 text-white flex items-center justify-center shadow-lg shadow-orange-500/30 animate-bounce mb-2">
                          <Upload className="w-7 h-7" />
                        </div>
                        <p className="text-sm font-black text-orange-400">
                          Solte a imagem aqui para enviar!
                        </p>
                        <p className="text-xs text-orange-300/80 mt-0.5">
                          Upload automático instantâneo
                        </p>
                      </div>
                    ) : uploading ? (
                      /* Estado de Upload em Andamento */
                      <div className="py-8 px-4 flex flex-col items-center justify-center text-center">
                        <RefreshCw className="w-8 h-8 text-orange-500 animate-spin mb-2" />
                        <p className="text-sm font-bold text-white">Enviando e processando imagem...</p>
                        <p className="text-xs text-slate-400 mt-0.5">Aguarde um instante</p>
                      </div>
                    ) : formData.imageUrl ? (
                      /* Preview da Imagem Carregada */
                      <div className="p-4 flex items-center gap-4">
                        <div className="w-20 h-20 rounded-xl bg-slate-950 border border-slate-700/80 p-1.5 flex items-center justify-center overflow-hidden shrink-0 shadow-inner relative group">
                          <img
                            src={formData.imageUrl}
                            alt="Foto do produto"
                            className="max-h-full max-w-full object-contain filter drop-shadow"
                          />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-white truncate block">
                              {formData.name || 'Foto do produto'}
                            </span>
                            <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 rounded-md text-[10px] font-bold shrink-0">
                              Pronta
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {formData.imageUrl}
                          </p>
                          <div className="flex items-center gap-2 mt-2 flex-wrap">
                            <button
                              type="button"
                              onClick={handleOpenModalDraftInStudio}
                              className="text-xs font-bold text-orange-400 hover:text-orange-300 flex items-center gap-1 cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3 text-yellow-300" />
                              <span>Editar no Estúdio</span>
                            </button>
                            <span className="text-slate-600">•</span>
                            <label className="text-xs font-bold text-slate-300 hover:text-white underline cursor-pointer inline-flex items-center gap-1">
                              <Upload className="w-3 h-3 text-orange-400" />
                              <span>Trocar Foto</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleFileUpload}
                                className="hidden"
                              />
                            </label>
                            <span className="text-slate-600">•</span>
                            <button
                              type="button"
                              onClick={() => setFormData((prev) => ({ ...prev, imageUrl: '' }))}
                              className="text-xs font-bold text-red-400 hover:text-red-300 flex items-center gap-1 cursor-pointer"
                            >
                              <X className="w-3 h-3" /> Remover
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* Área de Arrastar e Soltar Vazia */
                      <label className="py-7 px-4 flex flex-col items-center justify-center text-center cursor-pointer group">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                        <div className="w-12 h-12 rounded-2xl bg-slate-800 group-hover:bg-orange-500/20 text-slate-400 group-hover:text-orange-400 flex items-center justify-center transition-colors mb-2.5">
                          <Upload className="w-6 h-6 group-hover:scale-110 transition-transform" />
                        </div>
                        <p className="text-sm font-black text-slate-200 group-hover:text-white">
                          Arraste e solte a imagem aqui
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          ou <span className="text-orange-400 underline font-bold">clique para selecionar do computador</span>
                        </p>
                        <div className="mt-3 flex items-center gap-2 flex-wrap justify-center">
                          <span className="px-2 py-0.5 rounded-full bg-slate-800/80 border border-slate-700 text-[10px] text-slate-400 font-semibold">
                            PNG sem fundo
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-800/80 border border-slate-700 text-[10px] text-slate-400 font-semibold">
                            JPG / WebP
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-orange-500/10 border border-orange-500/30 text-[10px] text-orange-400 font-semibold">
                            Aceita Ctrl+V
                          </span>
                        </div>
                      </label>
                    )}
                  </div>

                  {/* Input alternativo para URL externa */}
                  <div className="mt-2.5">
                    <input
                      type="url"
                      placeholder="Ou cole a URL direta da imagem (ex: https://...)"
                      value={formData.imageUrl}
                      onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-800/90 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-orange-500 transition"
                    />
                  </div>
                </div>

                {/* Botões do Rodapé */}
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
                    className="px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-sm shadow-lg shadow-orange-600/30 cursor-pointer transition"
                  >
                    {editingProduct ? 'Salvar Alterações' : 'Cadastrar Produto'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ========================================================
          MODAL GRANDE DO ESTÚDIO DE FOTOS
          ======================================================== */}
      <AnimatePresence>
        {isStudioModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsStudioModalOpen(false)}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 12 }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="w-[96vw] max-w-[1640px] h-[94vh] rounded-3xl overflow-hidden shadow-2xl"
            >
              <ProductImageStudio
                isModal
                initialDraft={studioDraft}
                onBackToCatalog={() => setIsStudioModalOpen(false)}
                onClearDraft={() => setStudioDraft(null)}
                onProductSaved={() => {
                  loadProducts()
                }}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
