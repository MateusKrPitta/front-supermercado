import { useState, useEffect, useRef } from 'react'
import type { FC, ChangeEvent, DragEvent } from 'react'
import {
  X,
  Upload,
  Sparkles,
  Check,
  Loader2,
  Image as ImageIcon,
  Pencil,
  Database,
  FileText,
  Trash2,
  ClipboardPaste,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { uploadService } from '../services/api'
import { useToast } from '../context/ToastContext'
import { ProductImageStudioModal } from './ProductImageStudioModal'
import type { FlyerItem } from '../types'

interface EditFlyerItemModalProps {
  isOpen: boolean
  item: FlyerItem | null
  itemIndex: number | null
  onClose: () => void
  onSave: (payload: {
    name: string
    imageUrl: string
    price: string
    updateCatalog: boolean
  }) => Promise<void> | void
}

const formatCurrencyInput = (raw: string): string => {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  const num = parseInt(digits, 10)
  const padded = String(num).padStart(3, '0')
  const reais = padded.slice(0, -2)
  const centavos = padded.slice(-2)
  return `${reais},${centavos}`
}

export const EditFlyerItemModal: FC<EditFlyerItemModalProps> = ({
  isOpen,
  item,
  itemIndex,
  onClose,
  onSave,
}) => {
  const { toast } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [updateCatalog, setUpdateCatalog] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isDragOver, setIsDragOver] = useState(false)
  const [isStudioOpen, setIsStudioOpen] = useState(false)

  useEffect(() => {
    if (isOpen && item) {
      setName(item.name || '')
      setPrice(item.price || '')
      setImageUrl(item.imageUrl || '')
      setUpdateCatalog(false)
      setIsStudioOpen(false)
      setIsDragOver(false)
    }
  }, [isOpen, item])

  const uploadImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Selecione um arquivo de imagem válido (PNG, JPG, WebP).')
      return
    }
    setIsUploading(true)
    try {
      const res = await uploadService.uploadFile(file)
      setImageUrl(res.url)
      toast.success('Imagem atualizada com sucesso!')
    } catch (err) {
      console.error('Erro ao enviar imagem do produto:', err)
      toast.error('Não foi possível enviar a imagem. Tente novamente.')
    } finally {
      setIsUploading(false)
    }
  }

  // Suporte a Ctrl+V para colar imagem direto no modal
  useEffect(() => {
    if (!isOpen || isStudioOpen) return

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile()
          if (blob) {
            e.preventDefault()
            const ext = blob.type.split('/')[1] || 'png'
            const file = new File([blob], `colado-${Date.now()}.${ext}`, { type: blob.type })
            void uploadImageFile(file)
            return
          }
        }
      }
    }

    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [isOpen, isStudioOpen])

  // Fechar com Escape (quando o estúdio não estiver aberto)
  useEffect(() => {
    if (!isOpen || isStudioOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, isStudioOpen, onClose])

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      void uploadImageFile(file)
    }
    e.target.value = ''
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) {
      void uploadImageFile(file)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      toast.error('Informe o nome do produto.')
      return
    }

    setIsSaving(true)
    try {
      await onSave({
        name: trimmedName,
        imageUrl,
        price,
        updateCatalog,
      })
      onClose()
    } catch (err) {
      console.error('Erro ao salvar edição do produto:', err)
      toast.error('Erro ao salvar alterações do produto.')
    } finally {
      setIsSaving(false)
    }
  }

  const hasCatalogLink = Boolean(item?.productId)

  return (
    <>
      <AnimatePresence>
        {isOpen && item && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget && !isSaving) {
                onClose()
              }
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.18 }}
              className="w-full max-w-lg bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden"
            >
              {/* Cabeçalho */}
              <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-orange-500/15 border border-orange-500/40 flex items-center justify-center text-orange-400">
                    <Pencil className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-white leading-tight">
                      Editar Produto {itemIndex !== null ? `#${itemIndex + 1}` : ''}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Corrija o nome, preço ou troque a imagem sem sair do encarte
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSaving}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                  title="Fechar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-5 space-y-4">
                {/* Preview & Troca de Imagem */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-300 flex items-center justify-between">
                    <span>Imagem do Produto</span>
                    <span className="text-[10px] font-medium text-slate-400 inline-flex items-center gap-1">
                      <ClipboardPaste className="w-3 h-3 text-orange-400" />
                      Ctrl+V para colar imagem
                    </span>
                  </label>

                  <div
                    onDragOver={(e) => {
                      e.preventDefault()
                      setIsDragOver(true)
                    }}
                    onDragLeave={() => setIsDragOver(false)}
                    onDrop={handleDrop}
                    className={`relative rounded-xl border-2 border-dashed p-3 flex items-center gap-4 transition ${
                      isDragOver
                        ? 'border-orange-400 bg-orange-500/10'
                        : 'border-slate-700/80 bg-slate-950/60'
                    }`}
                  >
                    {/* Preview com fundo quadriculado sutil */}
                    <div
                      className="relative w-28 h-28 rounded-xl border border-slate-700/80 flex items-center justify-center p-2 shrink-0 overflow-hidden"
                      style={{
                        backgroundColor: '#0f172a',
                        backgroundImage:
                          'linear-gradient(45deg, #1e293b 25%, transparent 25%), linear-gradient(-45deg, #1e293b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1e293b 75%), linear-gradient(-45deg, transparent 75%, #1e293b 75%)',
                        backgroundSize: '14px 14px',
                        backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0px',
                      }}
                    >
                      {isUploading ? (
                        <div className="flex flex-col items-center gap-1 text-orange-400">
                          <Loader2 className="w-6 h-6 animate-spin" />
                          <span className="text-[10px] font-bold">Enviando...</span>
                        </div>
                      ) : imageUrl ? (
                        <img
                          src={imageUrl}
                          alt={name || 'Produto'}
                          crossOrigin="anonymous"
                          className="max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <div className="flex flex-col items-center text-slate-500 gap-1">
                          <ImageIcon className="w-7 h-7 opacity-60" />
                          <span className="text-[10px]">Sem foto</span>
                        </div>
                      )}
                    </div>

                    {/* Ações da Imagem */}
                    <div className="flex-1 flex flex-col gap-2 min-w-0">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        className="hidden"
                      />

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploading}
                        className="w-full px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                      >
                        <Upload className="w-3.5 h-3.5 text-orange-400" />
                        <span>Enviar nova foto</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsStudioOpen(true)}
                        disabled={isUploading}
                        className="w-full px-3 py-2 rounded-xl bg-gradient-to-r from-orange-600/20 to-amber-500/20 hover:from-orange-600/30 hover:to-amber-500/30 border border-orange-500/50 text-xs font-bold text-amber-200 flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                        <span>Estúdio (Remover Fundo / Ajustar)</span>
                      </button>

                      {imageUrl && (
                        <button
                          type="button"
                          onClick={() => setImageUrl('')}
                          disabled={isUploading}
                          className="self-start text-[11px] font-semibold text-slate-400 hover:text-red-400 inline-flex items-center gap-1 transition cursor-pointer mt-0.5"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remover imagem</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Nome e Preço */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 space-y-1.5">
                    <label className="text-xs font-bold text-slate-300 block">
                      Nome do Produto
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ex: Arroz Tipo 1 Camil 5kg"
                      autoFocus
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 focus:border-orange-500 rounded-xl text-sm font-semibold text-white placeholder-slate-500 focus:outline-none transition"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300 block">
                      Preço (R$)
                    </label>
                    <div className="flex items-center bg-slate-950 border border-slate-700 focus-within:border-orange-500 rounded-xl px-3 py-2.5 transition">
                      <span className="text-xs font-bold text-slate-500 mr-1.5 select-none">R$</span>
                      <input
                        type="text"
                        value={price}
                        onChange={(e) => setPrice(formatCurrencyInput(e.target.value))}
                        placeholder="0,00"
                        className="w-full bg-transparent text-sm font-black text-amber-300 text-right focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Escopo da alteração */}
                <div className="space-y-2 pt-1">
                  <label className="text-xs font-bold text-slate-300 block">
                    Onde aplicar esta alteração?
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setUpdateCatalog(false)}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex items-start gap-2.5 ${
                        !updateCatalog
                          ? 'bg-orange-500/15 border-orange-500 text-white'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <FileText
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          !updateCatalog ? 'text-orange-400' : 'text-slate-500'
                        }`}
                      />
                      <div>
                        <div className="text-xs font-bold leading-tight">Só neste encarte</div>
                        <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                          Mantém o produto original no catálogo.
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setUpdateCatalog(true)}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex items-start gap-2.5 ${
                        updateCatalog
                          ? 'bg-emerald-500/15 border-emerald-500 text-white'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <Database
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          updateCatalog ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      />
                      <div>
                        <div className="text-xs font-bold leading-tight">
                          {hasCatalogLink ? 'Encarte + Catálogo' : 'Encarte + Salvar no Catálogo'}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                          {hasCatalogLink
                            ? 'Atualiza o cadastro para futuros encartes.'
                            : 'Cria este produto no catálogo também.'}
                        </div>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Rodapé */}
                <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={isSaving}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 transition cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving || isUploading}
                    className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-xs font-black text-white inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Salvando...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Salvar Alterações</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Estúdio de Imagem integrado */}
      <ProductImageStudioModal
        isOpen={isStudioOpen}
        onClose={() => setIsStudioOpen(false)}
        initialImage={imageUrl || undefined}
        productName={name}
        onSave={(finalImageUrl, updatedName) => {
          setImageUrl(finalImageUrl)
          if (updatedName && updatedName.trim()) {
            setName(updatedName.trim())
          }
          setIsStudioOpen(false)
        }}
      />
    </>
  )
}
