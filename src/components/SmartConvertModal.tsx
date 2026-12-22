import { useState, useMemo, useEffect } from 'react'
import type { FC } from 'react'
import {
  X,
  ArrowLeftRight,
  Smartphone,
  LayoutGrid,
  Check,
  Sparkles,
  Layers,
  CopyPlus,
  RefreshCw,
} from 'lucide-react'
import type { Flyer, Theme } from '../types'

interface SmartConvertModalProps {
  isOpen: boolean
  onClose: () => void
  flyersList: Flyer[]
  themes: Theme[]
  currentTheme?: Theme
  onConfirmConvert: (options: {
    targetFormat: 'POST_1080x1350' | 'STORY_1080x1920'
    targetTheme: Theme | null
    keepCurrentBackground: boolean
    newTitle: string
    createAsNew: boolean
    cardsTopOffset: number
    cardHeight: number
    productTitleFontSize: number
    adjustFloatingTexts: boolean
  }) => void
}

function normalizeName(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(post|story|stories|feed|semanal|encarte|capa|fundo|copia|cópia)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function suggestBestPairedTheme(
  themes: Theme[],
  currentTheme: Theme | undefined,
  targetFormat: 'POST_1080x1350' | 'STORY_1080x1920'
): Theme | null {
  const wantStory = targetFormat === 'STORY_1080x1920'
  const candidates = themes.filter((t) => {
    const lower = (t.name || '').toLowerCase()
    const isStoryName = lower.includes('story') || lower.includes('storie')
    return wantStory ? isStoryName : !isStoryName
  })

  if (candidates.length === 0) return null
  if (!currentTheme) return candidates[0]

  const baseTokens = normalizeName(currentTheme.name || '')
    .split(' ')
    .filter((t) => t.length >= 2)

  let best = candidates[0]
  let bestScore = -1

  for (const cand of candidates) {
    const candNorm = normalizeName(cand.name || '')
    const candTokens = candNorm.split(' ').filter((t) => t.length >= 2)
    let score = 0
    for (const bt of baseTokens) {
      if (candTokens.includes(bt)) score += 2
      else if (candNorm.includes(bt)) score += 1
    }
    if (cand.primaryColor && currentTheme.primaryColor && cand.primaryColor === currentTheme.primaryColor) {
      score += 0.5
    }
    if (score > bestScore) {
      bestScore = score
      best = cand
    }
  }

  return best
}

function suggestConvertedTitle(
  currentTitle: string,
  targetFormat: 'POST_1080x1350' | 'STORY_1080x1920'
): string {
  const wantStory = targetFormat === 'STORY_1080x1920'
  const base = (currentTitle || 'Ofertas da Semana')
    .replace(/\s*\((?:story|post|cópia|copia)\)\s*/gi, ' ')
    .replace(/\s*[-–—]?\s*\b(?:story|post|dtory)\b\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return `${base || 'Ofertas da Semana'} - ${wantStory ? 'Story' : 'Post'}`
}

export const SmartConvertModal: FC<SmartConvertModalProps> = ({
  isOpen,
  onClose,
  flyersList,
  themes,
  currentTheme,
  onConfirmConvert,
}) => {
  const currentFormat = flyersList[0]?.format || 'POST_1080x1350'
  const targetFormat: 'POST_1080x1350' | 'STORY_1080x1920' =
    currentFormat === 'STORY_1080x1920' ? 'POST_1080x1350' : 'STORY_1080x1920'
  const toStory = targetFormat === 'STORY_1080x1920'

  const bestPairedTheme = useMemo(
    () => suggestBestPairedTheme(themes, currentTheme, targetFormat),
    [themes, currentTheme, targetFormat]
  )

  const [selectedThemeId, setSelectedThemeId] = useState<number | 'keep'>(
    bestPairedTheme?.id ?? 'keep'
  )
  const [createAsNew, setCreateAsNew] = useState(true)
  const [newTitle, setNewTitle] = useState('')
  const [cardsTopOffset, setCardsTopOffset] = useState(toStory ? 550 : 480)
  const [cardHeight, setCardHeight] = useState(toStory ? 290 : 230)
  const [productTitleFontSize, setProductTitleFontSize] = useState(toStory ? 28 : 20)
  const [adjustFloatingTexts, setAdjustFloatingTexts] = useState(true)

  useEffect(() => {
    if (!isOpen) return
    setSelectedThemeId(bestPairedTheme?.id ?? 'keep')
    setCreateAsNew(true)
    setNewTitle(suggestConvertedTitle(flyersList[0]?.title || '', targetFormat))
    setCardsTopOffset(toStory ? 550 : 480)
    setCardHeight(toStory ? 290 : 230)
    setProductTitleFontSize(toStory ? 28 : 20)
    setAdjustFloatingTexts(true)
  }, [isOpen, bestPairedTheme?.id, targetFormat, toStory, flyersList])

  if (!isOpen) return null

  const totalProducts = flyersList.reduce((acc, f) => acc + (f.items?.length || 0), 0)

  const handleSubmit = () => {
    const chosenTheme =
      selectedThemeId === 'keep'
        ? null
        : themes.find((t) => t.id === selectedThemeId) || null

    onConfirmConvert({
      targetFormat,
      targetTheme: chosenTheme,
      keepCurrentBackground: selectedThemeId === 'keep',
      newTitle: newTitle.trim() || suggestConvertedTitle(flyersList[0]?.title || '', targetFormat),
      createAsNew,
      cardsTopOffset,
      cardHeight,
      productTitleFontSize,
      adjustFloatingTexts,
    })
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-slate-900 border border-slate-700/90 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-4 h-4 text-orange-400" />
            </div>
            <div>
              <h2 className="text-sm font-black text-white flex items-center gap-1.5">
                <span>Conversão Inteligente</span>
                <span className="px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 text-[10px] font-black">
                  {toStory ? 'Post → Story' : 'Story → Post'}
                </span>
              </h2>
              <p className="text-[11px] text-slate-400">
                Converte todas as {flyersList.length} {flyersList.length === 1 ? 'camada' : 'camadas'} ({totalProducts} produtos) mantendo textos e preços.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Resumo visual de conversão */}
          <div className="flex items-center justify-center gap-3 p-3 rounded-xl bg-slate-950/70 border border-slate-800">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-bold text-slate-300">
              {toStory ? <LayoutGrid className="w-4 h-4 text-slate-400" /> : <Smartphone className="w-4 h-4 text-slate-400" />}
              <div>
                <div>{toStory ? 'Post Feed' : 'Story'}</div>
                <div className="text-[10px] font-mono text-slate-500">{toStory ? '1080×1350' : '1080×1920'}</div>
              </div>
            </div>

            <ArrowLeftRight className="w-4 h-4 text-orange-400 shrink-0" />

            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-orange-500/15 border border-orange-500/40 text-xs font-black text-orange-200">
              {toStory ? <Smartphone className="w-4 h-4 text-orange-400" /> : <LayoutGrid className="w-4 h-4 text-orange-400" />}
              <div>
                <div>{toStory ? 'Story' : 'Post Feed'}</div>
                <div className="text-[10px] font-mono text-orange-300/80">{toStory ? '1080×1920' : '1080×1350'}</div>
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-300 font-semibold">
              <Layers className="w-3.5 h-3.5 text-amber-400" />
              {flyersList.length} {flyersList.length === 1 ? 'camada' : 'camadas'}
            </div>
          </div>

          {/* Modo de conversão + Nome */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-300 block">Ação ao converter</label>
              <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-950 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setCreateAsNew(true)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center justify-center gap-1 ${
                    createAsNew
                      ? 'bg-orange-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <CopyPlus className="w-3.5 h-3.5" />
                  Nova versão
                </button>
                <button
                  type="button"
                  onClick={() => setCreateAsNew(false)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center justify-center gap-1 ${
                    !createAsNew
                      ? 'bg-orange-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Neste encarte
                </button>
              </div>
              <p className="text-[10.5px] text-slate-500">
                {createAsNew
                  ? 'Preserva o encarte original salvo e gera uma nova campanha pronta para salvar.'
                  : 'Altera este encarte diretamente (você pode desfazer com Ctrl+Z).'}
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-300 block">
                Nome da campanha convertida
              </label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Ex: Natal - Faros - Story"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 text-xs font-semibold text-white outline-none"
              />
            </div>
          </div>

          {/* Capa / Tema de destino */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-slate-300">
                Capa / Fundo para {toStory ? 'Story' : 'Post'}
              </label>
              {bestPairedTheme && (
                <span className="text-[10.5px] text-emerald-400 font-bold flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  Sugestão automática: {bestPairedTheme.name}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
              <button
                type="button"
                onClick={() => setSelectedThemeId('keep')}
                className={`p-2 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between min-h-[68px] ${
                  selectedThemeId === 'keep'
                    ? 'bg-orange-500/15 border-orange-500 text-white'
                    : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                <span className="text-[11px] font-bold">Manter capa atual</span>
                <span className="text-[10px] text-slate-500">Sem trocar o fundo</span>
              </button>

              {themes.map((t) => {
                const isSelected = selectedThemeId === t.id
                const isSuggested = bestPairedTheme?.id === t.id
                const preview = t.backgroundImage || t.headerImage

                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedThemeId(t.id)}
                    className={`relative p-1.5 rounded-xl border text-left transition cursor-pointer flex items-center gap-2 ${
                      isSelected
                        ? 'bg-orange-500/15 border-orange-500 text-white ring-1 ring-orange-500/40'
                        : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div
                      className="w-10 h-12 rounded-lg overflow-hidden shrink-0 border border-slate-700/80 flex items-center justify-center"
                      style={{ backgroundColor: t.primaryColor || '#ea580c' }}
                    >
                      {preview && (
                        <img src={preview} alt={t.name} className="w-full h-full object-cover" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-bold truncate leading-tight">{t.name}</div>
                      {isSuggested && (
                        <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-black">
                          Ideal
                        </span>
                      )}
                    </div>
                    {isSelected && (
                      <span className="w-4 h-4 rounded-full bg-orange-500 text-white flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Ajustes automáticos de layout */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 space-y-3">
            <div className="text-[11px] font-bold text-slate-300">
              Ajustes automáticos do layout ({toStory ? 'Story' : 'Post'})
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-[10px] text-slate-400 font-semibold block mb-1">
                  Margem Topo (px)
                </label>
                <input
                  type="number"
                  min={0}
                  max={900}
                  value={cardsTopOffset}
                  onChange={(e) => setCardsTopOffset(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 focus:border-orange-500 text-xs font-mono font-bold text-amber-300 outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] text-slate-400 font-semibold block mb-1">
                  Altura do Card (px)
                </label>
                <input
                  type="number"
                  min={140}
                  max={450}
                  value={cardHeight}
                  onChange={(e) => setCardHeight(Number(e.target.value) || 230)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 focus:border-orange-500 text-xs font-mono font-bold text-amber-300 outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] text-slate-400 font-semibold block mb-1">
                  Fonte Produto (px)
                </label>
                <input
                  type="number"
                  min={14}
                  max={40}
                  value={productTitleFontSize}
                  onChange={(e) => setProductTitleFontSize(Number(e.target.value) || 22)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 focus:border-orange-500 text-xs font-mono font-bold text-amber-300 outline-none"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={adjustFloatingTexts}
                onChange={(e) => setAdjustFloatingTexts(e.target.checked)}
                className="accent-orange-500 w-3.5 h-3.5 cursor-pointer"
              />
              <span>Reajustar posição vertical dos textos flutuantes proporcionalmente</span>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-800 bg-slate-950/70 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="px-4 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-black flex items-center gap-1.5 transition cursor-pointer shadow"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Converter {flyersList.length > 1 ? `todas as ${flyersList.length} camadas` : 'agora'}
          </button>
        </div>
      </div>
    </div>
  )
}
