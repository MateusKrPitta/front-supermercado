import { forwardRef, useState } from 'react'
import { ShoppingBag, X, Move, Trash2, Star } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import type { Flyer, Theme, FloatingText, FlyerItem, FeaturedPriceLayout } from '../types'
import { formatFontFamilyCss } from '../constants/googleFonts'

interface FlyerCanvasProps {
  flyer: Flyer
  theme?: Theme
  scale?: number
  topOffset?: number
  cardWidth?: number
  cardHeight?: number
  onRemoveItem?: (index: number) => void
  onSetFeaturedItem?: (index: number) => void
  floatingTexts?: FloatingText[]
  onUpdateFloatingText?: (id: string, updates: Partial<FloatingText>) => void
  onRemoveFloatingText?: (id: string) => void
  activeFloatingTextId?: string | null
  onSelectFloatingText?: (id: string | null) => void
}

/** Formatar preço separando inteiros e centavos */
function formatPrice(priceStr: string) {
  const clean = (priceStr || '0,00').replace('.', ',')
  const parts = clean.split(',')
  const integer = parts[0] || '0'
  const decimals = parts[1] ? parts[1].padEnd(2, '0').slice(0, 2) : '00'
  return { integer, decimals }
}

/** Card de Produto Regular (Modo com Card Box ou Modo Sem Card / Tabloide) */
function RegularProductCard({
  item,
  index,
  width,
  height: baseHeight,
  isStory,
  productCardStyle = 'card',
  cardBgColor = '#ffffff',
  priceTagColor = '#d90429',
  priceTagTextColor = '#ffffff',
  productTitleColor,
  productTitleFontSize,
  productScale = 1.25,
  duplicateImage,
  customStyle,
  onRemove,
  onSetFeatured,
}: {
  item: FlyerItem
  index: number
  width: number
  height: number
  isStory: boolean
  productCardStyle?: 'card' | 'none'
  cardBgColor?: string
  priceTagColor?: string
  priceTagTextColor?: string
  productTitleColor?: string
  productTitleFontSize?: number
  productScale?: number
  duplicateImage?: boolean
  customStyle?: React.CSSProperties
  onRemove?: () => void
  onSetFeatured?: () => void
}) {
  const { integer, decimals } = formatPrice(item.price)
  const height = Math.max(120, Math.round(baseHeight + (item.cardHeightDelta || 0)))
  const hasImage = Boolean(item.imageUrl)
  const isDuplicated = Boolean(duplicateImage || item.duplicateImage)
  const effectiveScale = productScale * (item.imageScale ?? 1)
  const cardKey = item.id || `slot-${item.productId || index}-${item.name}`
  const isWide = isStory || width >= 440
  const isWithoutCard = productCardStyle === 'none'
  const isVerticalCard = !isWithoutCard && item.cardLayout === 'vertical'

  // Razão de escala baseada na altura atual dos cards (referência padrão: 230px)
  const heightRatio = Math.max(0.75, Math.min(1.65, height / 230))

  // Escala dinâmica do texto do produto conforme a altura dos cards
  // Tamanho base significativamente maior para preencher os espaços vazios e quebrar em duas linhas com impacto
  const nameLen = (item.name || '').length
  let baseTitleSize = 25
  if (isWide) {
    if (nameLen > 36) baseTitleSize = 26
    else if (nameLen > 24) baseTitleSize = 29
    else baseTitleSize = 33
  } else {
    if (nameLen > 34) baseTitleSize = 22
    else if (nameLen > 20) baseTitleSize = 24
    else baseTitleSize = 26
  }
  // Aumenta proporcionalmente o tamanho da letra quando a altura do card aumenta,
  // mas limita pela maior palavra do nome para o texto NUNCA cortar nas bordas do card
  const autoTitleFontSize = Math.round(baseTitleSize * (1 + (heightRatio - 1) * 0.70))
  const desiredTitleFontSize = Math.round((productTitleFontSize || autoTitleFontSize) * (item.titleScale ?? 1))
  const titleWords = (item.name || '').trim().split(/\s+/).filter(Boolean)
  const longestWordLen = titleWords.reduce((max, w) => Math.max(max, w.length), 0)
  const usableTitleWidth = isWithoutCard || isVerticalCard
    ? Math.max(120, Math.round(width * 0.86))
    : Math.max(100, Math.round(width * (isWide ? 0.48 : 0.49) - 10))
  const maxWordFitFontSize =
    longestWordLen > 0 ? Math.max(13, Math.floor(usableTitleWidth / (longestWordLen * 0.64))) : desiredTitleFontSize
  const finalTitleFontSize = Math.min(desiredTitleFontSize, maxWordFitFontSize)

  // Escala padronizada do preço com destaque forte e margem lateral confortável em todos os cards
  const effectivePriceDigits = Math.max(2, integer.length)
  const usableTagWidth = isVerticalCard
    ? Math.max(120, Math.round(width * 0.82) - 24)
    : Math.max(100, width * (isWide ? 0.46 : 0.48) - 22)
  const maxFitPriceIntSize = Math.floor(usableTagWidth / (1.42 + effectivePriceDigits * 0.60))
  const targetPriceIntSize = Math.round(
    (isWide ? 60 : isVerticalCard ? 46 : 48) * (1 + (heightRatio - 1) * 0.20)
  )
  const dynamicPriceIntSize = Math.max(26, Math.min(targetPriceIntSize, maxFitPriceIntSize))
  const dynamicPriceDecSize = Math.round(dynamicPriceIntSize * 0.54)
  const dynamicPriceCurrencySize = Math.max(13, Math.round(dynamicPriceIntSize * 0.30))

  // Altura máxima da imagem acompanhando a altura do card com mais amplitude
  const maxImgHeight = Math.min(height - 12, isWide ? 340 : Math.round(height * 0.92))

  // ========================================================
  // MODO 1: SEM CARDS (DIRETO NO PLANO DE FUNDO / ESTILO TABLOIDE)
  // Imagem no topo/centro, Etiqueta de Preço sobreposta na base, Nome do produto embaixo
  // ========================================================
  if (isWithoutCard) {
    const titleColor = productTitleColor || '#000000'
    const tagBg = priceTagColor || '#800000'
    const tagText = priceTagTextColor || '#fde047'

    return (
      <motion.div
        key={cardKey}
        layout
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{
          opacity: 0,
          scale: 0.4,
          y: 20,
          transition: { duration: 0.28, ease: 'easeOut' },
        }}
        transition={{
          layout: { type: 'spring', damping: 24, stiffness: 280 },
          opacity: { duration: 0.2 },
          scale: { duration: 0.25 },
        }}
        style={{ width: `${width}px`, height: `${height}px`, ...customStyle }}
        className="relative bg-transparent flex flex-col items-center justify-between overflow-visible group shrink-0 select-none p-1"
      >
        {/* Botão Hover para promover produto a Card em Destaque direto pelo canvas */}
        {onSetFeatured && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onSetFeatured()
            }}
            className="no-export absolute -top-1 -left-1 px-2 py-1 rounded-full bg-amber-500/95 hover:bg-amber-400 text-slate-950 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all shadow-md cursor-pointer z-30 hover:scale-105 text-[11px] font-black"
            title="Colocar este produto como Card em Destaque"
          >
            <Star className="w-3.5 h-3.5 fill-slate-950" />
            <span>Destacar</span>
          </button>
        )}

        {/* Botão Hover para remover produto direto pelo canvas */}
        {onRemove && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onRemove()
            }}
            className="no-export absolute -top-1 -right-1 w-7 h-7 rounded-full bg-red-600/90 hover:bg-red-700 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all shadow-md cursor-pointer z-30 hover:scale-110"
            title="Remover produto do encarte"
          >
            <X className="w-4 h-4 stroke-[3]" />
          </button>
        )}

        {/* 1. TOPO & CENTRO: IMAGEM DO PRODUTO COM A ETIQUETA SOBREPOSTA NA BASE */}
        <div className="relative flex-1 w-full flex flex-col items-center justify-center overflow-visible">
          <div className="relative w-full flex-1 flex items-center justify-center min-h-0">
            {hasImage ? (
              isDuplicated ? (
                <div className="relative w-full h-full flex items-center justify-center overflow-visible">
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    crossOrigin="anonymous"
                    style={{
                      imageRendering: '-webkit-optimize-contrast',
                      maxHeight: `${Math.min(height - 55, Math.round(height * 0.76))}px`,
                      transform: `scale(${effectiveScale * 0.85}) translate(-13%, -2%)`,
                    }}
                    className="max-w-[70%] object-contain filter drop-shadow-[0_6px_12px_rgba(0,0,0,0.24)] absolute transition-transform pointer-events-none z-10"
                  />
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    crossOrigin="anonymous"
                    style={{
                      imageRendering: '-webkit-optimize-contrast',
                      maxHeight: `${Math.min(height - 55, Math.round(height * 0.76))}px`,
                      transform: `scale(${effectiveScale * 0.85}) translate(13%, 2%)`,
                    }}
                    className="max-w-[70%] object-contain filter drop-shadow-[0_8px_16px_rgba(0,0,0,0.30)] absolute transition-transform pointer-events-none z-20"
                  />
                </div>
              ) : (
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  crossOrigin="anonymous"
                  style={{
                    imageRendering: '-webkit-optimize-contrast',
                    maxHeight: `${Math.min(height - 55, Math.round(height * 0.76))}px`,
                    transform: `scale(${effectiveScale})`,
                  }}
                  className="max-w-[96%] object-contain filter drop-shadow-[0_8px_16px_rgba(0,0,0,0.28)] transition-transform group-hover:scale-110"
                />
              )
            ) : (
              <div className="w-3/4 h-[80%] bg-slate-200/50 rounded-2xl flex flex-col items-center justify-center text-slate-400 border border-dashed border-slate-300">
                <ShoppingBag className="w-8 h-8 mb-1 opacity-40" />
                <span className="text-[10px] font-semibold">Sem foto</span>
              </div>
            )}

            {/* Etiqueta de Preço: Centralizada sobreposta na base da foto (Exatamente como na foto enviada) */}
            <div
              style={{
                backgroundColor: tagBg,
                color: tagText,
              }}
              className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-xl shadow-[0_4px_14px_rgba(0,0,0,0.45)] border border-amber-300/40 flex items-center justify-center z-20 select-none whitespace-nowrap"
            >
              <div className="flex items-baseline justify-center gap-0.5 leading-none select-none">
                <span
                  style={{
                    fontSize: `${Math.max(12, Math.round(dynamicPriceCurrencySize * 0.95))}px`,
                    color: tagText,
                  }}
                  className="font-black uppercase tracking-tight mr-0.5 opacity-90"
                >
                  R$
                </span>
                <span
                  style={{
                    fontSize: `${Math.round(dynamicPriceIntSize * 0.95)}px`,
                    color: tagText,
                  }}
                  className="font-black font-flyer-heading leading-none tracking-tighter"
                >
                  {integer}
                </span>
                <span
                  style={{
                    fontSize: `${Math.round(dynamicPriceDecSize * 0.95)}px`,
                    color: tagText,
                  }}
                  className="font-black leading-none font-flyer-heading"
                >
                  ,{decimals}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 2. BASE: NOME DO PRODUTO (ABAIXO DA ETIQUETA, CENTRALIZADO EM ATÉ 2 LINHAS COM FONTE GRANDE) */}
        <div className="w-full flex items-center justify-center text-center px-1 shrink-0 z-10 pt-2 min-h-[52px]">
          <h2
            style={{
              fontSize: `${finalTitleFontSize}px`,
              color: titleColor,
              maxWidth: `${Math.round(width * 0.86)}px`,
            }}
            className="font-black leading-[1.12] line-clamp-2 tracking-tight text-center font-sans drop-shadow-[0_1px_1px_rgba(255,255,255,0.7)]"
          >
            {item.name || `Produto ${index + 1}`}
          </h2>
        </div>
      </motion.div>
    )
  }

  // ========================================================
  // MODO 2: COM CARDS (CAIXA COM COR DE FUNDO, BORDA E SOMBRA)
  // ========================================================
  const titleColor = productTitleColor || '#020617'
  const tagBg = priceTagColor || '#d90429'
  const tagText = priceTagTextColor || '#ffffff'

  if (isVerticalCard) {
    const verticalMaxImgHeight = Math.max(85, Math.round(height * 0.48))

    return (
      <motion.div
        key={cardKey}
        layout
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{
          opacity: 0,
          scale: 0.4,
          y: 20,
          transition: { duration: 0.28, ease: 'easeOut' },
        }}
        transition={{
          layout: { type: 'spring', damping: 24, stiffness: 280 },
          opacity: { duration: 0.2 },
          scale: { duration: 0.25 },
        }}
        style={{
          width: `${width}px`,
          height: `${height}px`,
          backgroundColor: cardBgColor || '#ffffff',
          ...customStyle,
        }}
        className="relative rounded-3xl px-3 py-2.5 shadow-[0_8px_20px_rgba(0,0,0,0.22)] border-2 border-white/90 flex flex-col items-center justify-between gap-1.5 overflow-hidden group shrink-0"
      >
        {/* Botão Hover para promover produto a Card em Destaque direto pelo canvas */}
        {onSetFeatured && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onSetFeatured()
            }}
            className="no-export absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-amber-500/95 hover:bg-amber-400 text-slate-950 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all shadow-md cursor-pointer z-30 hover:scale-105 text-[11px] font-black"
            title="Colocar este produto como Card em Destaque"
          >
            <Star className="w-3.5 h-3.5 fill-slate-950" />
            <span>Destacar</span>
          </button>
        )}

        {/* Botão Hover para remover card direto pelo canvas */}
        {onRemove && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onRemove()
            }}
            className="no-export absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-red-600/90 hover:bg-red-700 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all shadow-md cursor-pointer z-30 hover:scale-110"
            title="Remover produto do encarte"
          >
            <X className="w-4 h-4 stroke-[3]" />
          </button>
        )}

        {/* Topo: Nome do Produto ocupando a largura inteira */}
        <div className="w-full flex items-center justify-center text-center px-1 pt-0.5 shrink-0 z-10">
          <h2
            style={{
              fontSize: `${finalTitleFontSize}px`,
              color: titleColor,
              overflowWrap: 'anywhere',
            }}
            className="w-full font-black leading-[1.1] tracking-tight text-center font-sans"
          >
            {item.name || `Produto ${index + 1}`}
          </h2>
        </div>

        {/* Meio: Foto do Produto */}
        <div className="w-full flex-1 min-h-0 flex items-center justify-center relative">
          {hasImage ? (
            isDuplicated ? (
              <div className="relative w-full h-full flex items-center justify-center overflow-visible">
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  crossOrigin="anonymous"
                  style={{
                    imageRendering: '-webkit-optimize-contrast',
                    maxHeight: `${verticalMaxImgHeight}px`,
                    transform: `scale(${effectiveScale * 0.85}) translate(-13%, -2%)`,
                  }}
                  className="max-w-[70%] object-contain filter drop-shadow-[0_6px_10px_rgba(0,0,0,0.20)] absolute transition-transform pointer-events-none z-10"
                />
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  crossOrigin="anonymous"
                  style={{
                    imageRendering: '-webkit-optimize-contrast',
                    maxHeight: `${verticalMaxImgHeight}px`,
                    transform: `scale(${effectiveScale * 0.85}) translate(13%, 2%)`,
                  }}
                  className="max-w-[70%] object-contain filter drop-shadow-[0_8px_14px_rgba(0,0,0,0.28)] absolute transition-transform pointer-events-none z-20"
                />
              </div>
            ) : (
              <img
                src={item.imageUrl}
                alt={item.name}
                crossOrigin="anonymous"
                style={{
                  imageRendering: '-webkit-optimize-contrast',
                  maxHeight: `${verticalMaxImgHeight}px`,
                  transform: `scale(${effectiveScale})`,
                }}
                className="max-w-[92%] object-contain filter drop-shadow-[0_8px_14px_rgba(0,0,0,0.22)] transition-transform"
              />
            )
          ) : (
            <div className="w-3/4 h-[90px] bg-slate-100 rounded-2xl flex flex-col items-center justify-center text-slate-400 border border-dashed border-slate-300">
              <ShoppingBag className="w-7 h-7 mb-1 opacity-40" />
              <span className="text-[10px] font-semibold">Sem foto</span>
            </div>
          )}
        </div>

        {/* Base: Etiqueta de Preço compacta e centralizada */}
        <div className="w-full flex items-center justify-center shrink-0 z-10">
          <div
            style={{
              backgroundColor: tagBg,
              color: tagText,
              padding: '7px 20px',
            }}
            className="shadow-xl inline-flex items-center justify-center min-w-[62%] max-w-[88%] rounded-2xl border border-red-400/40 overflow-hidden"
          >
            <div className="flex items-baseline justify-center gap-0.5 leading-none select-none whitespace-nowrap">
              <span
                style={{ fontSize: `${dynamicPriceCurrencySize}px`, color: tagText }}
                className="font-black uppercase tracking-tight mr-0.5 opacity-90"
              >
                R$
              </span>
              <span
                style={{ fontSize: `${dynamicPriceIntSize}px`, color: tagText }}
                className="font-black font-flyer-heading leading-none tracking-tighter"
              >
                {integer}
              </span>
              <span
                style={{ fontSize: `${dynamicPriceDecSize}px`, color: tagText }}
                className="font-black leading-none"
              >
                ,{decimals}
              </span>
            </div>
          </div>
        </div>
      </motion.div>
    )
  }

  return (
    <motion.div
      key={cardKey}
      layout
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{
        opacity: 0,
        scale: 0.4,
        y: 20,
        transition: { duration: 0.28, ease: 'easeOut' },
      }}
      transition={{
        layout: { type: 'spring', damping: 24, stiffness: 280 },
        opacity: { duration: 0.2 },
        scale: { duration: 0.25 },
      }}
      style={{
        width: `${width}px`,
        height: `${height}px`,
        backgroundColor: cardBgColor || '#ffffff',
        ...customStyle,
      }}
      className="relative rounded-3xl p-2.5 shadow-[0_8px_20px_rgba(0,0,0,0.22)] border-2 border-white/90 flex items-center justify-between overflow-hidden group shrink-0"
    >
      {/* Botão Hover para promover produto a Card em Destaque direto pelo canvas */}
      {onSetFeatured && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onSetFeatured()
          }}
          className="no-export absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-amber-500/95 hover:bg-amber-400 text-slate-950 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all shadow-md cursor-pointer z-30 hover:scale-105 text-[11px] font-black"
          title="Colocar este produto como Card em Destaque"
        >
          <Star className="w-3.5 h-3.5 fill-slate-950" />
          <span>Destacar</span>
        </button>
      )}

      {/* Botão Hover para remover card direto pelo canvas */}
      {onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
          className="no-export absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-red-600/90 hover:bg-red-700 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all shadow-md cursor-pointer z-30 hover:scale-110"
          title="Remover produto do encarte"
        >
          <X className="w-4 h-4 stroke-[3]" />
        </button>
      )}

      {/* Metade Esquerda: Imagem do Produto sem fundo com escala generosa */}
      <div className={`${isWide ? 'w-[49%]' : 'w-[47%]'} h-full flex items-center justify-center p-0 relative`}>
        {hasImage ? (
          isDuplicated ? (
            <div className="relative w-full h-full flex items-center justify-center overflow-visible">
              <img
                src={item.imageUrl}
                alt={item.name}
                crossOrigin="anonymous"
                style={{
                  imageRendering: '-webkit-optimize-contrast',
                  maxHeight: `${maxImgHeight}px`,
                  transform: `scale(${effectiveScale * 0.85}) translate(-13%, -2%)`,
                }}
                className="max-w-[72%] object-contain filter drop-shadow-[0_6px_10px_rgba(0,0,0,0.20)] absolute transition-transform pointer-events-none z-10"
              />
              <img
                src={item.imageUrl}
                alt={item.name}
                crossOrigin="anonymous"
                style={{
                  imageRendering: '-webkit-optimize-contrast',
                  maxHeight: `${maxImgHeight}px`,
                  transform: `scale(${effectiveScale * 0.85}) translate(13%, 2%)`,
                }}
                className="max-w-[72%] object-contain filter drop-shadow-[0_8px_14px_rgba(0,0,0,0.28)] absolute transition-transform pointer-events-none z-20"
              />
            </div>
          ) : (
            <img
              src={item.imageUrl}
              alt={item.name}
              crossOrigin="anonymous"
              style={{
                imageRendering: '-webkit-optimize-contrast',
                maxHeight: `${maxImgHeight}px`,
                transform: `scale(${effectiveScale})`,
              }}
              className="max-w-full object-contain filter drop-shadow-[0_8px_14px_rgba(0,0,0,0.22)] transition-transform group-hover:scale-[1.38]"
            />
          )
        ) : (
          <div className="w-full h-[150px] bg-slate-100 rounded-2xl flex flex-col items-center justify-center text-slate-400 border border-dashed border-slate-300">
            <ShoppingBag className="w-8 h-8 mb-1 opacity-40" />
            <span className="text-[10px] font-semibold">Sem foto</span>
          </div>
        )}
      </div>

      {/* Metade Direita: Descrição e Preço com escala proporcional e etiqueta mais larga */}
      <div
        style={{ gap: `${Math.round(10 + (height - 230) * 0.08)}px` }}
        className={`${isWide ? 'w-[51%]' : 'w-[53%]'} h-full flex flex-col justify-center items-center py-1 px-0.5 text-center`}
      >
        <div className="w-full flex items-center justify-center text-center">
          <h2
            style={{
              fontSize: `${finalTitleFontSize}px`,
              color: titleColor,
              overflowWrap: 'anywhere',
            }}
            className="w-full font-black leading-[1.12] tracking-tight text-center font-sans"
          >
            {item.name || `Produto ${index + 1}`}
          </h2>
        </div>

        {/* Tag de Preço */}
        <div className="w-full flex items-center justify-center">
          <div
            style={{
              backgroundColor: tagBg,
              color: tagText,
              padding: `${Math.round(isWide ? 16 : 10 * heightRatio)}px ${Math.round(isWide ? 18 : 14)}px`,
            }}
            className="shadow-xl flex items-center justify-center w-full rounded-2xl border border-red-400/40 overflow-hidden"
          >
            <div className="flex items-baseline justify-center gap-0.5 leading-none select-none whitespace-nowrap">
              <span
                style={{ fontSize: `${dynamicPriceCurrencySize}px`, color: tagText }}
                className="font-black uppercase tracking-tight mr-0.5 opacity-90"
              >
                R$
              </span>
              <span
                style={{ fontSize: `${dynamicPriceIntSize}px`, color: tagText }}
                className="font-black font-flyer-heading leading-none tracking-tighter"
              >
                {integer}
              </span>
              <span
                style={{ fontSize: `${dynamicPriceDecSize}px`, color: tagText }}
                className="font-black leading-none"
              >
                ,{decimals}
              </span>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

/** Card de Produto em Destaque (Cobre 2 colunas x 3 linhas no Post ou 2x2 no Story) */
function FeaturedProductCard({
  item,
  index,
  width,
  height: baseHeight,
  templateType = 'template_3d',
  templateImage = '/templates/card-imperdivel.png',
  bannerText = 'IMPERDÍVEL',
  cardBgColor = '#fec226',
  priceTagColor = '#d90429',
  priceTagTextColor = '#ffffff',
  productTitleColor = '#020617',
  productTitleFontSize,
  productScale = 1.48,
  priceScale = 1,
  priceLayout = 'side',
  duplicateImage,
  onRemove,
}: {
  item: FlyerItem
  index: number
  width: number
  height: number
  templateType?: 'template_3d' | 'custom'
  templateImage?: string
  bannerText?: string
  cardBgColor?: string
  priceTagColor?: string
  priceTagTextColor?: string
  productTitleColor?: string
  productTitleFontSize?: number
  productScale?: number
  priceScale?: number
  priceLayout?: FeaturedPriceLayout
  duplicateImage?: boolean
  onRemove?: () => void
}) {
  const { integer, decimals } = formatPrice(item.price)
  const height = Math.max(180, Math.round(baseHeight + (item.cardHeightDelta || 0)))
  const hasImage = Boolean(item.imageUrl)
  const isDuplicated = Boolean(duplicateImage || item.duplicateImage)
  const effectiveScale = productScale * (item.imageScale ?? 1)
  const cardKey = item.id || `featured-slot-${item.productId || index}-${item.name}`
  const isTemplate3D = templateType === 'template_3d'
  void templateImage

  const isCompact = width <= 450
  const isTiny = height <= 260
  const isSplit = priceLayout === 'split_left' || priceLayout === 'split_right'

  const defaultTitleSize = isSplit
    ? (isTiny ? 15 : isCompact ? 17 : width < 580 ? 24 : height < 500 ? 30 : 34)
    : priceLayout === 'center'
      ? (isTiny ? 14 : isCompact ? 18 : height < 500 ? 26 : 38)
      : (isTiny ? 13 : isCompact ? 16 : height < 500 ? 28 : 34)

  const finalTitleFontSize = Math.round((productTitleFontSize ?? defaultTitleSize) * (item.titleScale ?? 1))

  // Faixa IMPERDÍVEL proporcional à largura do card, sempre com margem lateral de respiro
  const cleanBannerText = (bannerText || 'IMPERDÍVEL').trim() || 'IMPERDÍVEL'
  const bannerFontSize = isTiny
    ? Math.min(30, Math.max(16, Math.round((width * 0.74) / Math.max(cleanBannerText.length * 0.68, 4.8))))
    : isCompact
    ? Math.min(46, Math.max(20, Math.round((width * 0.74) / Math.max(cleanBannerText.length * 0.68, 4.8))))
    : Math.min(72, Math.max(30, Math.round((width * 0.76) / Math.max(cleanBannerText.length * 0.68, 4.8))))

  // Escala dinâmica e nítida para o valor do preço no destaque
  const safePriceScale = Math.min(1.85, Math.max(0.75, priceScale || 1))
  const basePriceIntSize = isSplit
    ? (isTiny ? 32 : isCompact ? 36 : width < 580 ? 50 : height < 500 ? 60 : 68)
    : priceLayout === 'center'
      ? (isTiny ? 32 : isCompact ? 48 : height < 500 ? 64 : height < 650 ? 74 : 84)
      : (isTiny ? 30 : isCompact ? 42 : height < 500 ? 60 : height < 650 ? 70 : 78)

  const finalPriceIntSize = Math.round(basePriceIntSize * safePriceScale)
  const finalPriceDecSize = Math.max(14, Math.round(finalPriceIntSize * 0.5))
  const finalPriceCurrencySize = Math.max(11, Math.round(finalPriceIntSize * 0.28))
  const padScale = Math.min(1.35, Math.max(0.85, safePriceScale))
  const pricePadX = Math.round((isSplit ? (isTiny ? 10 : isCompact ? 12 : 20) : isTiny ? 12 : isCompact ? 16 : 26) * padScale)
  const pricePadY = Math.round((isSplit ? (isTiny ? 6 : isCompact ? 7 : 10) : isTiny ? 6 : isCompact ? 8 : 11) * padScale)

  const effectiveBgColor = isTemplate3D ? '#fec226' : cardBgColor || '#fec226'
  const isDefaultYellow = effectiveBgColor.toLowerCase() === '#fec226'
  const cardBackgroundStyle = isDefaultYellow
    ? 'linear-gradient(180deg, #ffe055 0%, #fec226 48%, #f4a800 100%)'
    : effectiveBgColor

  const spotlightOrigin =
    priceLayout === 'split_left'
      ? '28% 58%'
      : priceLayout === 'split_right'
        ? '72% 58%'
        : '50% 46%'

      return (
        <motion.div
          key={cardKey}
          layout
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.5, transition: { duration: 0.28 } }}
          transition={{
            layout: { type: 'spring', damping: 24, stiffness: 280 },
            opacity: { duration: 0.2 },
            scale: { duration: 0.25 },
          }}
          style={{
            width: `${width}px`,
            height: `${height}px`,
            background: cardBackgroundStyle,
            boxShadow: '0 16px 34px rgba(0,0,0,0.16), inset 0 0 0 2px rgba(255,255,255,0.45)',
          }}
          className={`relative rounded-[30px] flex flex-col justify-between overflow-hidden group shrink-0 ${
            isCompact ? 'border-[3px] border-white/95' : 'border-4 border-white/95'
          }`}
        >
          {/* Holofote radial sutil atrás do produto para dar profundidade limpa */}
          <div
            className="absolute inset-0 pointer-events-none select-none z-0"
            style={{
              background:
                `radial-gradient(circle at ${spotlightOrigin}, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.12) 38%, rgba(255,255,255,0) 70%)`,
            }}
          />

          {/* Botão Hover para remover card direto pelo canvas */}
          {onRemove && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onRemove()
              }}
              className="no-export absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-red-700/95 hover:bg-red-800 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all shadow-lg cursor-pointer z-40 hover:scale-110"
              title="Remover produto em destaque"
            >
              <X className="w-5 h-5 stroke-[3]" />
            </button>
          )}

          {/* ========================================================
              TOPO: FAIXA "IMPERDÍVEL" VERMELHO SÓLIDO EM MONTSERRAT
              ======================================================== */}
          <div className="relative w-full z-20 shrink-0">
            <div
              style={{
                backgroundColor: '#d90429',
              }}
              className={`relative w-full overflow-hidden border-b-[4px] border-amber-300 flex items-center justify-center ${
                isTiny
                  ? 'py-2.5 px-4 rounded-b-[16px]'
                  : isCompact
                  ? 'py-4 px-6 rounded-b-[24px]'
                  : 'py-6 px-8 rounded-b-[28px]'
              }`}
            >
              <h1
                style={{
                  fontFamily: "'Montserrat', sans-serif",
                  fontSize: `${bannerFontSize}px`,
                  fontWeight: 900,
                  textShadow: '0 3px 8px rgba(0,0,0,0.28)',
                }}
                className="relative z-10 font-black uppercase tracking-[0.03em] leading-none text-white select-none text-center whitespace-nowrap"
              >
                {cleanBannerText}
              </h1>
            </div>
          </div>

          {/* ========================================================
              MIOLO + BASE: LAYOUT DIVIDIDO (LADO A LADO HORIZONTAL) OU PADRÃO (IMAGEM NO TOPO)
              ======================================================== */}
          {isSplit ? (
            <div
              className={`flex-1 min-h-0 w-full flex items-center justify-between relative z-10 ${
                priceLayout === 'split_right' ? 'flex-row-reverse' : 'flex-row'
              } ${isCompact ? 'gap-2 px-3 py-2.5' : 'gap-4 px-5 py-3.5'}`}
            >
              {/* Coluna da Imagem do Produto */}
              <div className="w-[50%] h-full min-h-0 flex items-center justify-center relative overflow-visible">
                {hasImage ? (
                  isDuplicated ? (
                    <div className="relative w-full h-full flex items-center justify-center overflow-visible">
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        crossOrigin="anonymous"
                        style={{
                          imageRendering: '-webkit-optimize-contrast',
                          transform: `scale(${effectiveScale * 0.8}) translate(-13%, -2%)`,
                          filter: 'drop-shadow(0 10px 16px rgba(120,65,0,0.24))',
                        }}
                        className="max-h-full max-w-[74%] object-contain absolute transition-transform duration-300 pointer-events-none z-10"
                      />
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        crossOrigin="anonymous"
                        style={{
                          imageRendering: '-webkit-optimize-contrast',
                          transform: `scale(${effectiveScale * 0.8}) translate(13%, 2%)`,
                          filter: 'drop-shadow(0 14px 20px rgba(120,65,0,0.3))',
                        }}
                        className="max-h-full max-w-[74%] object-contain absolute transition-transform duration-300 pointer-events-none z-20"
                      />
                    </div>
                  ) : (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      crossOrigin="anonymous"
                      style={{
                        imageRendering: '-webkit-optimize-contrast',
                        transform: `scale(${effectiveScale})`,
                        filter: 'drop-shadow(0 14px 20px rgba(120,65,0,0.22))',
                      }}
                      className="max-h-full max-w-[92%] object-contain transition-transform duration-300 pointer-events-none"
                    />
                  )
                ) : (
                  <div
                    className={`w-full ${
                      isTiny ? 'h-[90px]' : isCompact ? 'h-[140px]' : 'h-[200px]'
                    } bg-amber-400/25 rounded-2xl flex flex-col items-center justify-center text-amber-950 border-2 border-dashed border-amber-600/40`}
                  >
                    <ShoppingBag className={`${isCompact ? 'w-9 h-9' : 'w-14 h-14'} mb-1 opacity-60`} />
                    <span className={`${isCompact ? 'text-xs' : 'text-sm'} font-bold`}>Sem foto</span>
                  </div>
                )}
              </div>

              {/* Coluna do Nome + Preço Empilhados */}
              <div
                className={`w-[50%] h-full min-w-0 flex flex-col items-center justify-center text-center z-20 ${
                  isCompact ? 'gap-2 px-1' : 'gap-3.5 px-2'
                }`}
              >
                <div className="w-full flex items-center justify-center text-center">
                  <h2
                    style={{
                      color: productTitleColor || '#020617',
                      fontSize: `${finalTitleFontSize}px`,
                      lineHeight: 1.08,
                    }}
                    className="font-black line-clamp-3 tracking-tight font-sans text-center max-w-full break-words"
                  >
                    {item.name || 'Produto em Destaque'}
                  </h2>
                </div>

                <div
                  style={{
                    backgroundColor: priceTagColor || '#d90429',
                    color: priceTagTextColor || '#ffffff',
                    paddingLeft: `${pricePadX}px`,
                    paddingRight: `${pricePadX}px`,
                    paddingTop: `${pricePadY}px`,
                    paddingBottom: `${pricePadY}px`,
                    borderRadius: `${isTiny ? 10 : isCompact ? 14 : 20}px`,
                    boxShadow: '0 8px 18px rgba(0,0,0,0.24), inset 0 1px 0 rgba(255,255,255,0.28)',
                    border: '2px solid rgba(255,255,255,0.22)',
                  }}
                  className="flex items-center justify-center select-none whitespace-nowrap max-w-full"
                >
                  <div className="flex items-baseline justify-center gap-0.5 leading-none select-none">
                    <span
                      style={{
                        color: priceTagTextColor || '#ffffff',
                        fontSize: `${finalPriceCurrencySize}px`,
                      }}
                      className="font-black uppercase mr-1 tracking-tight leading-none"
                    >
                      R$
                    </span>
                    <span
                      style={{
                        color: priceTagTextColor || '#ffffff',
                        fontSize: `${finalPriceIntSize}px`,
                      }}
                      className="font-black font-flyer-heading leading-none tracking-tighter"
                    >
                      {integer}
                    </span>
                    <span
                      style={{
                        color: priceTagTextColor || '#ffffff',
                        fontSize: `${finalPriceDecSize}px`,
                      }}
                      className="font-black leading-none"
                    >
                      ,{decimals}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* ========================================================
                  MIOLO: IMAGEM DO PRODUTO EM DESTAQUE
                  ======================================================== */}
              <div className={`flex-1 min-h-0 w-full flex items-center justify-center relative my-0 z-10 overflow-visible ${
                isCompact ? 'px-3 py-2' : 'px-5 py-3'
              }`}>
                {hasImage ? (
                  isDuplicated ? (
                    <div className="relative w-full h-full flex items-center justify-center overflow-visible">
                      {/* Foto 1 (Ligeiramente à esquerda e atrás) */}
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        crossOrigin="anonymous"
                        style={{
                          imageRendering: '-webkit-optimize-contrast',
                          transform: `scale(${effectiveScale * 0.84}) translate(-14%, -2%)`,
                          filter: 'drop-shadow(0 10px 16px rgba(120,65,0,0.24))',
                        }}
                        className="max-h-full max-w-[70%] object-contain absolute transition-transform duration-300 pointer-events-none z-10"
                      />
                      {/* Foto 2 (Ligeiramente à direita e à frente) */}
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        crossOrigin="anonymous"
                        style={{
                          imageRendering: '-webkit-optimize-contrast',
                          transform: `scale(${effectiveScale * 0.84}) translate(14%, 2%)`,
                          filter: 'drop-shadow(0 14px 20px rgba(120,65,0,0.3))',
                        }}
                        className="max-h-full max-w-[70%] object-contain absolute transition-transform duration-300 pointer-events-none z-20"
                      />
                    </div>
                  ) : (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      crossOrigin="anonymous"
                      style={{
                        imageRendering: '-webkit-optimize-contrast',
                        transform: `scale(${effectiveScale})`,
                        filter: 'drop-shadow(0 14px 20px rgba(120,65,0,0.22))',
                      }}
                      className="max-h-full max-w-[92%] object-contain transition-transform duration-300 pointer-events-none"
                    />
                  )
                ) : (
                  <div
                    className={`w-full ${
                      isTiny ? 'h-[90px]' : isCompact ? 'h-[160px]' : 'h-[220px]'
                    } bg-amber-400/25 rounded-2xl flex flex-col items-center justify-center text-amber-950 border-2 border-dashed border-amber-600/40`}
                  >
                    <ShoppingBag className={`${isCompact ? 'w-10 h-10' : 'w-16 h-16'} mb-1 opacity-60`} />
                    <span className={`${isCompact ? 'text-xs' : 'text-base'} font-bold`}>Sem foto</span>
                  </div>
                )}
              </div>

              {/* ========================================================
                  BASE: NOME DO PRODUTO + ETIQUETA DE PREÇO ESCALÁVEL
                  ======================================================== */}
              {priceLayout === 'center' ? (
                <div
                  className={`w-full shrink-0 flex flex-col items-center justify-center ${
                    isCompact ? 'gap-2 px-4 pb-4 pt-1' : 'gap-2.5 px-6 pb-6 pt-1'
                  } z-20 text-center`}
                >
                  <div className="w-full flex items-center justify-center text-center">
                    <h2
                      style={{
                        color: productTitleColor || '#020617',
                        fontSize: `${finalTitleFontSize}px`,
                        lineHeight: 1.08,
                      }}
                      className="font-black line-clamp-2 tracking-tight font-sans text-center max-w-[96%] break-words"
                    >
                      {item.name || 'Produto em Destaque'}
                    </h2>
                  </div>

                  <div
                    style={{
                      backgroundColor: priceTagColor || '#d90429',
                      color: priceTagTextColor || '#ffffff',
                      paddingLeft: `${pricePadX}px`,
                      paddingRight: `${pricePadX}px`,
                      paddingTop: `${pricePadY}px`,
                      paddingBottom: `${pricePadY}px`,
                      borderRadius: `${isTiny ? 10 : isCompact ? 16 : 20}px`,
                      boxShadow: '0 8px 18px rgba(0,0,0,0.24), inset 0 1px 0 rgba(255,255,255,0.28)',
                      border: '2px solid rgba(255,255,255,0.22)',
                    }}
                    className="flex items-center justify-center select-none whitespace-nowrap max-w-full"
                  >
                    <div className="flex items-baseline justify-center gap-0.5 leading-none select-none">
                      <span
                        style={{
                          color: priceTagTextColor || '#ffffff',
                          fontSize: `${finalPriceCurrencySize}px`,
                        }}
                        className="font-black uppercase mr-1 tracking-tight leading-none"
                      >
                        R$
                      </span>
                      <span
                        style={{
                          color: priceTagTextColor || '#ffffff',
                          fontSize: `${finalPriceIntSize}px`,
                        }}
                        className="font-black font-flyer-heading leading-none tracking-tighter"
                      >
                        {integer}
                      </span>
                      <span
                        style={{
                          color: priceTagTextColor || '#ffffff',
                          fontSize: `${finalPriceDecSize}px`,
                        }}
                        className="font-black leading-none"
                      >
                        ,{decimals}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  className={`w-full shrink-0 flex items-center justify-between ${
                    isCompact ? 'gap-2.5 px-4 pb-4 pt-1' : 'gap-5 px-6 pb-6 pt-1'
                  } z-20`}
                >
                  {/* Nome do Produto */}
                  <div className="min-w-0 flex-1 flex flex-col items-center justify-center text-center">
                    <h2
                      style={{
                        color: productTitleColor || '#020617',
                        fontSize: `${finalTitleFontSize}px`,
                        lineHeight: 1.08,
                      }}
                      className="font-black line-clamp-2 tracking-tight font-sans text-center max-w-full break-words"
                    >
                      {item.name || 'Produto em Destaque'}
                    </h2>
                  </div>

                  {/* Etiqueta de Preço Estilizada e Escalável */}
                  <div
                    style={{
                      backgroundColor: priceTagColor || '#d90429',
                      color: priceTagTextColor || '#ffffff',
                      paddingLeft: `${pricePadX}px`,
                      paddingRight: `${pricePadX}px`,
                      paddingTop: `${pricePadY}px`,
                      paddingBottom: `${pricePadY}px`,
                      borderRadius: `${isTiny ? 10 : isCompact ? 16 : 20}px`,
                      boxShadow: '0 8px 18px rgba(0,0,0,0.24), inset 0 1px 0 rgba(255,255,255,0.28)',
                      border: '2px solid rgba(255,255,255,0.22)',
                    }}
                    className="shrink-0 flex items-center justify-center select-none whitespace-nowrap"
                  >
                    <div className="flex items-baseline justify-center gap-0.5 leading-none select-none">
                      <span
                        style={{
                          color: priceTagTextColor || '#ffffff',
                          fontSize: `${finalPriceCurrencySize}px`,
                        }}
                        className="font-black uppercase mr-1 tracking-tight leading-none"
                      >
                        R$
                      </span>
                      <span
                        style={{
                          color: priceTagTextColor || '#ffffff',
                          fontSize: `${finalPriceIntSize}px`,
                        }}
                        className="font-black font-flyer-heading leading-none tracking-tighter"
                      >
                        {integer}
                      </span>
                      <span
                        style={{
                          color: priceTagTextColor || '#ffffff',
                          fontSize: `${finalPriceDecSize}px`,
                        }}
                        className="font-black leading-none"
                      >
                        ,{decimals}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </motion.div>
      )
}

export const FlyerCanvas = forwardRef<HTMLDivElement, FlyerCanvasProps>(
  (
    {
      flyer,
      theme,
      scale = 1,
      topOffset,
      cardWidth,
      cardHeight,
      onRemoveItem,
      onSetFeaturedItem,
      floatingTexts,
      onUpdateFloatingText,
      onRemoveFloatingText,
      activeFloatingTextId,
      onSelectFloatingText,
    },
    ref
  ) => {
    // Cores do tema ou customizadas
    const primaryColor = theme?.primaryColor || '#ea580c'
    const priceTagColor = theme?.secondaryColor || '#142c67'

    const isWithoutCards = flyer.productCardStyle === 'none'
    const productCardStyle = flyer.productCardStyle || 'card'
    const cardBgColor = flyer.cardBgColor || '#ffffff'
    const effectivePriceTagColor = flyer.priceTagBgColor || (isWithoutCards ? '#800000' : priceTagColor)
    const effectivePriceTagTextColor = flyer.priceTagTextColor || (isWithoutCards ? '#fde047' : '#ffffff')
    const effectiveProductTitleColor = flyer.productTitleColor || (isWithoutCards ? '#000000' : '#020617')
    const effectiveProductTitleFontSize = flyer.productTitleFontSize
    const effectiveFeaturedTitleFontSize =
      flyer.featuredTitleFontSize || (flyer.productTitleFontSize ? Math.round(flyer.productTitleFontSize * 1.35) : undefined)
    const effectiveRegularProductScale = flyer.regularProductScale || 1.25

    // Background ajustável: Imagem de capa ou Cor Sólida de Fundo
    const isColorBg =
      flyer.bgType === 'color' ||
      (!flyer.customBackground && !theme?.backgroundImage && Boolean(flyer.canvasBgColor)) ||
      (isWithoutCards && flyer.bgType !== 'image')

    const effectiveCanvasBgColor =
      flyer.canvasBgColor || (isWithoutCards ? '#ffffff' : primaryColor)

    // Borda do Canvas (desativada por padrão; remove borda vermelha legada)
    const borderWidth =
      typeof flyer.canvasBorderWidth === 'number' &&
      flyer.canvasBorderWidth > 0 &&
      flyer.canvasBorderColor &&
      flyer.canvasBorderColor !== '#b91c1c' &&
      flyer.canvasBorderColor !== '#c91818'
        ? flyer.canvasBorderWidth
        : 0

    const borderColor = flyer.canvasBorderColor || 'transparent'

    // Imagem da capa/fundo selecionada
    const backgroundImage =
      flyer.customBackground ||
      theme?.backgroundImage ||
      theme?.headerImage ||
      ''

    const isStory = flyer.format === 'STORY_1080x1920'
    const canvasWidth = 1080
    const canvasHeight = isStory ? 1920 : 1350

    const rawSlots = flyer.items || []

    // Verificar se o modo de card em destaque está ativo
    const hasFeaturedCard = Boolean(
      flyer.hasFeaturedCard || rawSlots.some((it) => it.isFeatured)
    )
    const featuredPosition = flyer.featuredPosition || 'left'

    // Configuração adaptativa por formato e layout de grid
    const gridFormat = flyer.gridFormat || 'auto'
    const gridAlignment = flyer.gridAlignment || 'center'
    let effectiveCols = flyer.gridCols || (isStory ? 2 : 3)
    let effectiveRows = flyer.gridRows || (isStory ? 4 : 3)

    if (gridFormat === '3_2_2') {
      effectiveCols = 3
      effectiveRows = 3
    } else if (gridFormat === '2x1') {
      effectiveCols = 2
      effectiveRows = 1
    } else if (gridFormat === '2x1_center') {
      effectiveCols = 2
      effectiveRows = 2
    } else if (gridFormat === '2x2') {
      effectiveCols = 2
      effectiveRows = 2
    } else if (gridFormat === '2x3') {
      effectiveCols = 2
      effectiveRows = 3
    } else if (gridFormat === '3x2') {
      effectiveCols = 3
      effectiveRows = 2
    } else if (gridFormat === '3x3') {
      effectiveCols = 3
      effectiveRows = 3
    } else if (gridFormat === '2x4') {
      effectiveCols = 2
      effectiveRows = 4
    } else if (gridFormat === '4x3') {
      effectiveCols = 4
      effectiveRows = 3
    } else if (gridFormat === 'auto') {
      if (!hasFeaturedCard) {
        // Modo Auto Proporcional: adapta dinamicamente as colunas e linhas à quantidade de produtos
        const totalItems = rawSlots.length
        if (totalItems <= 1) {
          effectiveCols = 1
          effectiveRows = 1
        } else if (totalItems === 2) {
          effectiveCols = 2
          effectiveRows = 1
        } else if (totalItems === 3) {
          effectiveCols = isStory ? 1 : 3
          effectiveRows = isStory ? 3 : 1
        } else if (totalItems === 4) {
          effectiveCols = 2
          effectiveRows = 2
        } else if (totalItems <= 6) {
          effectiveCols = isStory ? 2 : 3
          effectiveRows = isStory ? 3 : 2
        } else if (totalItems === 7) {
          effectiveCols = 3
          effectiveRows = 3
        } else if (totalItems === 8) {
          effectiveCols = isStory ? 2 : 4
          effectiveRows = isStory ? 4 : 2
        } else {
          effectiveCols = isStory ? 2 : 3
          effectiveRows = isStory ? 4 : 3
        }
      } else {
        effectiveCols = isStory ? 2 : 3
        effectiveRows = isStory ? 4 : 3
      }
    }

    let defaultCardWidth = 336
    let gapX = 18
    let gapY = 14

    if (effectiveCols === 1) {
      defaultCardWidth = 640
      gapX = 20
      gapY = 18
    } else if (effectiveCols === 2) {
      defaultCardWidth = 490
      gapX = 24
      gapY = 16
    } else if (effectiveCols === 3) {
      defaultCardWidth = 336
      gapX = 18
      gapY = 14
    } else if (effectiveCols >= 4) {
      defaultCardWidth = 245
      gapX = 14
      gapY = 12
    }

    const autoCalculatedHeight =
      gridFormat === '3_2_2'
        ? (isStory ? 350 : 270)
        : gridFormat === '2x1'
        ? (isStory ? 450 : 380)
        : gridFormat === '2x1_center'
        ? (isStory ? 340 : 270)
        : effectiveCols === 2 && effectiveRows === 1
        ? (isStory ? 450 : 380)
        : effectiveCols === 1 && effectiveRows === 1
        ? (isStory ? 460 : 390)
        : effectiveCols === 3 && effectiveRows === 1
        ? (isStory ? 360 : 330)
        : effectiveCols === 2 && effectiveRows === 2
        ? 310
        : effectiveCols === 3 && effectiveRows === 2
        ? 280
        : isStory
        ? 315
        : 230

    const effectiveCardWidth = cardWidth ?? defaultCardWidth
    const effectiveCardHeight = cardHeight ?? autoCalculatedHeight
    const effectiveTopOffset = topOffset ?? (isWithoutCards ? 75 : (isStory ? 550 : 480))
    const bottomOffset = isStory ? 55 : (isWithoutCards ? 55 : 120)

    // Localizar item em destaque
    const featuredIndex = rawSlots.findIndex((it) => it.isFeatured)
    const actualFeaturedIndex = featuredIndex >= 0 ? featuredIndex : 0
    const featuredItem = rawSlots[actualFeaturedIndex] || null

    const bannerText =
      featuredItem?.featuredBannerText || flyer.featuredBannerText || 'IMPERDÍVEL'
    const featuredBgColor =
      featuredItem?.featuredBgColor || flyer.featuredBgColor || '#fec226'
    const templateType = flyer.featuredTemplateType || 'template_3d'
    const templateImage = flyer.featuredTemplateImage || '/templates/card-imperdivel.png'

    const featuredSize = flyer.featuredCardSize || '2x3'
    const firstFeaturedItem = rawSlots[0] || null
    const secondFeaturedItem = rawSlots[1] || null

    // Dimensões do card em destaque de acordo com o tamanho selecionado (2_cards, 1x1, 1x2, 2x1, 2x2, 2x3):
    let featuredCardWidth: number
    let featuredCardHeight: number
    let sideLimit = 3

    if (isStory) {
      if (featuredSize === '2_cards') {
        featuredCardWidth = 980
        featuredCardHeight = 520
        sideLimit = 0
      } else if (featuredSize === '1x1') {
        featuredCardWidth = effectiveCardWidth
        featuredCardHeight = effectiveCardHeight
        sideLimit = 7
      } else if (featuredSize === '1x2') {
        featuredCardWidth = effectiveCardWidth
        featuredCardHeight = effectiveCardHeight * 2 + gapY
        sideLimit = 6
      } else if (featuredSize === '1x3') {
        featuredCardWidth = effectiveCardWidth
        featuredCardHeight = effectiveCardHeight * 3 + gapY * 2
        sideLimit = 4
      } else if (featuredSize === '2x1') {
        featuredCardWidth = effectiveCardWidth * 2 + 24
        featuredCardHeight = effectiveCardHeight
        sideLimit = 6
      } else if (featuredSize === '2x2') {
        featuredCardWidth = effectiveCardWidth * 2 + 24
        featuredCardHeight = effectiveCardHeight * 2 + 14
        sideLimit = 4
      } else {
        // 2x3 (Padrão no Story)
        featuredCardWidth = effectiveCardWidth * 2 + 24
        featuredCardHeight = effectiveCardHeight * 2 + 14
        sideLimit = 4
      }
    } else {
      // POST (1080x1350)
      if (featuredSize === '2_cards') {
        featuredCardWidth = 496
        featuredCardHeight = effectiveCardHeight * 3 + gapY * 2 // 718px
        sideLimit = 0
      } else if (featuredSize === '1x1') {
        featuredCardWidth = effectiveCardWidth // 336px
        featuredCardHeight = effectiveCardHeight // 230px
        sideLimit = 8
      } else if (featuredSize === '1x2') {
        featuredCardWidth = effectiveCardWidth // 336px
        featuredCardHeight = effectiveCardHeight * 2 + gapY // 474px
        sideLimit = 7
      } else if (featuredSize === '1x3') {
        featuredCardWidth = effectiveCardWidth // 336px
        featuredCardHeight = effectiveCardHeight * 3 + gapY * 2 // 718px
        sideLimit = 6
      } else if (featuredSize === '2x1') {
        featuredCardWidth = effectiveCardWidth * 2 + gapX // 690px
        featuredCardHeight = effectiveCardHeight // 230px
        sideLimit = 7
      } else if (featuredSize === '2x2') {
        featuredCardWidth = effectiveCardWidth * 2 + gapX // 690px
        featuredCardHeight = effectiveCardHeight * 2 + gapY // 474px
        sideLimit = 5
      } else {
        // 2x3 (Padrão Gigante)
        featuredCardWidth = effectiveCardWidth * 2 + gapX // 690px
        featuredCardHeight = effectiveCardHeight * 3 + gapY * 2 // 718px
        sideLimit = 3
      }
    }

    // Itens normais restantes no modo destaque
    const sideItemsWithIndex = rawSlots
      .map((item, originalIndex) => ({ item, originalIndex }))
      .filter(({ originalIndex }) => (featuredSize === '2_cards' ? originalIndex > 1 : originalIndex !== actualFeaturedIndex))
      .slice(0, sideLimit)

    // Modo normal sem destaque: limitado pela capacidade do grid
    const maxStandardSlots = gridFormat === '3_2_2' ? 7 : (gridFormat === '2x1' ? 2 : (gridFormat === '2x1_center' ? 3 : (effectiveCols * effectiveRows)))
    const standardSlots = rawSlots.slice(0, maxStandardSlots)

    return (
      <div
        style={{
          transform: `scale(${scale})`,
          transformOrigin: 'top center',
          width: `${canvasWidth}px`,
          height: `${canvasHeight}px`,
        }}
        className="relative shrink-0 select-none overflow-hidden shadow-2xl transition-transform"
      >
        <div
          ref={ref}
          id="flyer-render-container"
          onPointerDown={() => onSelectFloatingText?.(null)}
          onClick={() => onSelectFloatingText?.(null)}
          style={{
            width: `${canvasWidth}px`,
            height: `${canvasHeight}px`,
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
            textRendering: 'optimizeLegibility',
          }}
          className="relative flex flex-col justify-between overflow-hidden"
        >
          {/* ========================================================
              1. IMAGEM DE FUNDO OU PLANO DE FUNDO SÓLIDO (COR AJUSTÁVEL)
              ======================================================== */}
          <div
            className="absolute inset-0 z-0 bg-cover bg-center bg-no-repeat"
            style={{
              backgroundColor: effectiveCanvasBgColor,
              backgroundImage: !isColorBg && backgroundImage
                ? `url(${backgroundImage})`
                : (!isColorBg
                ? `radial-gradient(circle at 50% 30%, #f97316 0%, #c2410c 70%, #9a3412 100%)`
                : undefined),
              border: borderWidth > 0 ? `${borderWidth}px solid ${borderColor}` : 'none',
              boxSizing: 'border-box',
            }}
          />

          {/* ========================================================
              2. SOMENTE OS CARDS DE PRODUTOS NO MIOLO
              ======================================================== */}
          <div
            style={{
              top: `${effectiveTopOffset}px`,
              bottom: `${bottomOffset}px`,
              left: 0,
              right: 0,
            }}
            className="absolute z-10 flex items-center justify-center px-4"
          >
            {hasFeaturedCard ? (
              /* ========================================================
                 LAYOUT EM DESTAQUE COM SUPORTE A 2_CARDS, 1x1, 1x2, 2x2 e 2x3
                 ======================================================== */
              featuredSize === '2_cards' ? (
                /* Layout Somente 2 Cards em Destaque (Post: 2 lado a lado | Story: 2 verticais) */
                <div
                  className={`flex ${
                    isStory ? 'flex-col gap-y-5' : 'flex-row gap-x-5'
                  } items-center justify-center max-w-[1050px] w-full`}
                >
                  {/* Card 1 em Destaque */}
                  {firstFeaturedItem ? (
                    <FeaturedProductCard
                      item={firstFeaturedItem}
                      index={0}
                      width={featuredCardWidth}
                      height={featuredCardHeight}
                      templateType={templateType}
                      templateImage={templateImage}
                      bannerText={firstFeaturedItem.featuredBannerText || bannerText}
                      cardBgColor={firstFeaturedItem.featuredBgColor || featuredBgColor}
                      priceTagColor={effectivePriceTagColor}
                      priceTagTextColor={effectivePriceTagTextColor}
                      productTitleColor={effectiveProductTitleColor}
                      productTitleFontSize={effectiveFeaturedTitleFontSize}
                      productScale={flyer.featuredProductScale || 1.48}
                      priceLayout={flyer.featuredPriceLayout || 'side'}
                      priceScale={flyer.featuredPriceScale || 1}
                      duplicateImage={firstFeaturedItem.duplicateImage ?? flyer.featuredDuplicateImage}
                      onRemove={onRemoveItem ? () => onRemoveItem(0) : undefined}
                    />
                  ) : (
                    <div
                      style={{ width: `${featuredCardWidth}px`, height: `${featuredCardHeight}px` }}
                      className="bg-white/80 rounded-3xl flex flex-col items-center justify-center text-slate-500 border-2 border-dashed border-slate-300"
                    >
                      <ShoppingBag className="w-16 h-16 mb-2 opacity-40" />
                      <p className="font-bold text-lg">Destaque #1 Vazio</p>
                      <p className="text-sm">Adicione o 1º produto no painel</p>
                    </div>
                  )}

                  {/* Card 2 em Destaque */}
                  {secondFeaturedItem ? (
                    <FeaturedProductCard
                      item={secondFeaturedItem}
                      index={1}
                      width={featuredCardWidth}
                      height={featuredCardHeight}
                      templateType={templateType}
                      templateImage={templateImage}
                      bannerText={secondFeaturedItem.featuredBannerText || bannerText}
                      cardBgColor={secondFeaturedItem.featuredBgColor || featuredBgColor}
                      priceTagColor={effectivePriceTagColor}
                      priceTagTextColor={effectivePriceTagTextColor}
                      productTitleColor={effectiveProductTitleColor}
                      productTitleFontSize={effectiveFeaturedTitleFontSize}
                      productScale={flyer.featuredProductScale || 1.48}
                      priceLayout={flyer.featuredPriceLayout || 'side'}
                      priceScale={flyer.featuredPriceScale || 1}
                      duplicateImage={secondFeaturedItem.duplicateImage ?? flyer.featuredDuplicateImage}
                      onRemove={onRemoveItem ? () => onRemoveItem(1) : undefined}
                    />
                  ) : (
                    <div
                      style={{ width: `${featuredCardWidth}px`, height: `${featuredCardHeight}px` }}
                      className="bg-white/80 rounded-3xl flex flex-col items-center justify-center text-slate-500 border-2 border-dashed border-slate-300"
                    >
                      <ShoppingBag className="w-16 h-16 mb-2 opacity-40" />
                      <p className="font-bold text-lg">Destaque #2 Vazio</p>
                      <p className="text-sm">Adicione o 2º produto no painel</p>
                    </div>
                  )}
                </div>
              ) : featuredSize === '1x2' && !isStory ? (
                /* Layout 1x2 (Médio - 1 Coluna x 2 Linhas: Destaque + 7 cards normais) */
                <div className="flex flex-row gap-x-[18px] items-center justify-center max-w-[1050px] w-full">
                  {featuredPosition === 'right' && (
                    <>
                      {/* Coluna 1 (3 cards) */}
                      <div className="flex flex-col gap-y-[14px] shrink-0">
                        {sideItemsWithIndex.slice(0, 3).map(({ item, originalIndex }) => (
                          <RegularProductCard
                            key={item.id || `side-${originalIndex}`}
                            item={item}
                            index={originalIndex}
                            width={effectiveCardWidth}
                            height={effectiveCardHeight}
                            isStory={isStory}
                            productCardStyle={productCardStyle}
                            cardBgColor={cardBgColor}
                            priceTagColor={effectivePriceTagColor}
                            priceTagTextColor={effectivePriceTagTextColor}
                            productTitleColor={effectiveProductTitleColor}
                            productTitleFontSize={effectiveProductTitleFontSize}
                            productScale={effectiveRegularProductScale}
                            onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                            onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                          />
                        ))}
                      </div>
                      {/* Coluna 2 (3 cards) */}
                      <div className="flex flex-col gap-y-[14px] shrink-0">
                        {sideItemsWithIndex.slice(3, 6).map(({ item, originalIndex }) => (
                          <RegularProductCard
                            key={item.id || `side-${originalIndex}`}
                            item={item}
                            index={originalIndex}
                            width={effectiveCardWidth}
                            height={effectiveCardHeight}
                            isStory={isStory}
                            productCardStyle={productCardStyle}
                            cardBgColor={cardBgColor}
                            priceTagColor={effectivePriceTagColor}
                            priceTagTextColor={effectivePriceTagTextColor}
                            productTitleColor={effectiveProductTitleColor}
                            productTitleFontSize={effectiveProductTitleFontSize}
                            productScale={effectiveRegularProductScale}
                            onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                            onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                          />
                        ))}
                      </div>
                    </>
                  )}

                  {/* Coluna com o Destaque (1x2) e 1 Card Normal abaixo */}
                  <div className="flex flex-col gap-y-[14px] shrink-0">
                    {featuredItem ? (
                      <FeaturedProductCard
                        item={featuredItem}
                        index={actualFeaturedIndex}
                        width={featuredCardWidth}
                        height={featuredCardHeight}
                        templateType={templateType}
                        templateImage={templateImage}
                        bannerText={bannerText}
                        cardBgColor={featuredBgColor}
                        priceTagColor={effectivePriceTagColor}
                        priceTagTextColor={effectivePriceTagTextColor}
                        productTitleColor={effectiveProductTitleColor}
                        productTitleFontSize={effectiveFeaturedTitleFontSize}
                        productScale={flyer.featuredProductScale || 1.48}
                        priceLayout={flyer.featuredPriceLayout || 'side'}
                      priceScale={flyer.featuredPriceScale || 1}
                        duplicateImage={featuredItem.duplicateImage ?? flyer.featuredDuplicateImage}
                        onRemove={onRemoveItem ? () => onRemoveItem(actualFeaturedIndex) : undefined}
                      />
                    ) : (
                      <div
                        style={{ width: `${featuredCardWidth}px`, height: `${featuredCardHeight}px` }}
                        className="bg-white/80 rounded-3xl flex flex-col items-center justify-center text-slate-500 border-2 border-dashed border-slate-300"
                      >
                        <ShoppingBag className="w-12 h-12 mb-2 opacity-40" />
                        <p className="font-bold text-sm">Destaque Vazio</p>
                      </div>
                    )}
                    {/* 1 Card Normal abaixo do destaque */}
                    {sideItemsWithIndex[featuredPosition === 'right' ? 6 : 0] && (
                      <RegularProductCard
                        item={sideItemsWithIndex[featuredPosition === 'right' ? 6 : 0].item}
                        index={sideItemsWithIndex[featuredPosition === 'right' ? 6 : 0].originalIndex}
                        width={effectiveCardWidth}
                        height={effectiveCardHeight}
                        isStory={isStory}
                        productCardStyle={productCardStyle}
                        cardBgColor={cardBgColor}
                        priceTagColor={effectivePriceTagColor}
                        priceTagTextColor={effectivePriceTagTextColor}
                        productTitleColor={effectiveProductTitleColor}
                        productTitleFontSize={effectiveProductTitleFontSize}
                        productScale={effectiveRegularProductScale}
                        onRemove={onRemoveItem ? () => onRemoveItem(sideItemsWithIndex[featuredPosition === 'right' ? 6 : 0].originalIndex) : undefined}
                        onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(sideItemsWithIndex[featuredPosition === 'right' ? 6 : 0].originalIndex) : undefined}
                      />
                    )}
                  </div>

                  {featuredPosition === 'left' && (
                    <>
                      {/* Coluna 2 (3 cards) */}
                      <div className="flex flex-col gap-y-[14px] shrink-0">
                        {sideItemsWithIndex.slice(1, 4).map(({ item, originalIndex }) => (
                          <RegularProductCard
                            key={item.id || `side-${originalIndex}`}
                            item={item}
                            index={originalIndex}
                            width={effectiveCardWidth}
                            height={effectiveCardHeight}
                            isStory={isStory}
                            productCardStyle={productCardStyle}
                            cardBgColor={cardBgColor}
                            priceTagColor={effectivePriceTagColor}
                            priceTagTextColor={effectivePriceTagTextColor}
                            productTitleColor={effectiveProductTitleColor}
                            productTitleFontSize={effectiveProductTitleFontSize}
                            productScale={effectiveRegularProductScale}
                            onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                            onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                          />
                        ))}
                      </div>
                      {/* Coluna 3 (3 cards) */}
                      <div className="flex flex-col gap-y-[14px] shrink-0">
                        {sideItemsWithIndex.slice(4, 7).map(({ item, originalIndex }) => (
                          <RegularProductCard
                            key={item.id || `side-${originalIndex}`}
                            item={item}
                            index={originalIndex}
                            width={effectiveCardWidth}
                            height={effectiveCardHeight}
                            isStory={isStory}
                            productCardStyle={productCardStyle}
                            cardBgColor={cardBgColor}
                            priceTagColor={effectivePriceTagColor}
                            priceTagTextColor={effectivePriceTagTextColor}
                            productTitleColor={effectiveProductTitleColor}
                            productTitleFontSize={effectiveProductTitleFontSize}
                            productScale={effectiveRegularProductScale}
                            onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                            onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ) : featuredSize === '1x3' && !isStory ? (
                /* Layout 1x3 (Coluna Inteira - 1 Coluna x 3 Linhas: Destaque cobrindo toda a primeira coluna + restante nas outras colunas) */
                <div className="flex flex-row gap-x-[18px] items-center justify-center max-w-[1050px] w-full">
                  {featuredPosition === 'right' && (
                    <>
                      {/* Coluna 1 (3 cards) */}
                      <div className="flex flex-col gap-y-[14px] shrink-0">
                        {sideItemsWithIndex.slice(0, 3).map(({ item, originalIndex }) => (
                          <RegularProductCard
                            key={item.id || `side-${originalIndex}`}
                            item={item}
                            index={originalIndex}
                            width={effectiveCardWidth}
                            height={effectiveCardHeight}
                            isStory={isStory}
                            productCardStyle={productCardStyle}
                            cardBgColor={cardBgColor}
                            priceTagColor={effectivePriceTagColor}
                            priceTagTextColor={effectivePriceTagTextColor}
                            productTitleColor={effectiveProductTitleColor}
                            productTitleFontSize={effectiveProductTitleFontSize}
                            productScale={effectiveRegularProductScale}
                            duplicateImage={item.duplicateImage}
                            onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                            onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                          />
                        ))}
                      </div>
                      {/* Coluna 2 (3 cards) */}
                      <div className="flex flex-col gap-y-[14px] shrink-0">
                        {sideItemsWithIndex.slice(3, 6).map(({ item, originalIndex }) => (
                          <RegularProductCard
                            key={item.id || `side-${originalIndex}`}
                            item={item}
                            index={originalIndex}
                            width={effectiveCardWidth}
                            height={effectiveCardHeight}
                            isStory={isStory}
                            productCardStyle={productCardStyle}
                            cardBgColor={cardBgColor}
                            priceTagColor={effectivePriceTagColor}
                            priceTagTextColor={effectivePriceTagTextColor}
                            productTitleColor={effectiveProductTitleColor}
                            productTitleFontSize={effectiveProductTitleFontSize}
                            productScale={effectiveRegularProductScale}
                            duplicateImage={item.duplicateImage}
                            onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                            onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                          />
                        ))}
                      </div>
                    </>
                  )}

                  {/* Coluna com o Destaque (Cobrindo toda a coluna verticalmente) */}
                  <div className="flex flex-col shrink-0 justify-center">
                    {featuredItem ? (
                      <FeaturedProductCard
                        item={featuredItem}
                        index={actualFeaturedIndex}
                        width={featuredCardWidth}
                        height={featuredCardHeight}
                        templateType={templateType}
                        templateImage={templateImage}
                        bannerText={bannerText}
                        cardBgColor={featuredBgColor}
                        priceTagColor={effectivePriceTagColor}
                        priceTagTextColor={effectivePriceTagTextColor}
                        productTitleColor={effectiveProductTitleColor}
                        productTitleFontSize={effectiveFeaturedTitleFontSize}
                        productScale={flyer.featuredProductScale || 1.48}
                        priceLayout={flyer.featuredPriceLayout || 'side'}
                      priceScale={flyer.featuredPriceScale || 1}
                        duplicateImage={featuredItem.duplicateImage ?? flyer.featuredDuplicateImage}
                        onRemove={onRemoveItem ? () => onRemoveItem(actualFeaturedIndex) : undefined}
                      />
                    ) : (
                      <div
                        style={{ width: `${featuredCardWidth}px`, height: `${featuredCardHeight}px` }}
                        className="bg-white/80 rounded-3xl flex flex-col items-center justify-center text-slate-500 border-2 border-dashed border-slate-300"
                      >
                        <ShoppingBag className="w-12 h-12 mb-2 opacity-40" />
                        <p className="font-bold text-sm">Destaque Vazio</p>
                      </div>
                    )}
                  </div>

                  {featuredPosition === 'left' && (
                    <>
                      {/* Coluna 2 (3 cards) */}
                      <div className="flex flex-col gap-y-[14px] shrink-0">
                        {sideItemsWithIndex.slice(0, 3).map(({ item, originalIndex }) => (
                          <RegularProductCard
                            key={item.id || `side-${originalIndex}`}
                            item={item}
                            index={originalIndex}
                            width={effectiveCardWidth}
                            height={effectiveCardHeight}
                            isStory={isStory}
                            productCardStyle={productCardStyle}
                            cardBgColor={cardBgColor}
                            priceTagColor={effectivePriceTagColor}
                            priceTagTextColor={effectivePriceTagTextColor}
                            productTitleColor={effectiveProductTitleColor}
                            productTitleFontSize={effectiveProductTitleFontSize}
                            productScale={effectiveRegularProductScale}
                            duplicateImage={item.duplicateImage}
                            onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                            onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                          />
                        ))}
                      </div>
                      {/* Coluna 3 (3 cards) */}
                      <div className="flex flex-col gap-y-[14px] shrink-0">
                        {sideItemsWithIndex.slice(3, 6).map(({ item, originalIndex }) => (
                          <RegularProductCard
                            key={item.id || `side-${originalIndex}`}
                            item={item}
                            index={originalIndex}
                            width={effectiveCardWidth}
                            height={effectiveCardHeight}
                            isStory={isStory}
                            productCardStyle={productCardStyle}
                            cardBgColor={cardBgColor}
                            priceTagColor={effectivePriceTagColor}
                            priceTagTextColor={effectivePriceTagTextColor}
                            productTitleColor={effectiveProductTitleColor}
                            productTitleFontSize={effectiveProductTitleFontSize}
                            productScale={effectiveRegularProductScale}
                            duplicateImage={item.duplicateImage}
                            onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                            onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ) : featuredSize === '2x2' && !isStory ? (
                /* Layout 2x2 (Grande - 2 Colunas x 2 Linhas: Destaque + 5 cards normais) */
                <div className="flex flex-row gap-x-[18px] items-center justify-center max-w-[1050px] w-full">
                  {featuredPosition === 'right' && (
                    <div className="flex flex-col gap-y-[14px] shrink-0">
                      {sideItemsWithIndex.slice(0, 3).map(({ item, originalIndex }) => (
                        <RegularProductCard
                          key={item.id || `side-${originalIndex}`}
                          item={item}
                          index={originalIndex}
                          width={effectiveCardWidth}
                          height={effectiveCardHeight}
                          isStory={isStory}
                          productCardStyle={productCardStyle}
                          cardBgColor={cardBgColor}
                          priceTagColor={effectivePriceTagColor}
                          priceTagTextColor={effectivePriceTagTextColor}
                          productTitleColor={effectiveProductTitleColor}
                          productTitleFontSize={effectiveProductTitleFontSize}
                          productScale={effectiveRegularProductScale}
                          onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                          onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                        />
                      ))}
                    </div>
                  )}

                  {/* Bloco de 2 Colunas: Destaque 2x2 no topo + linha de 2 cards normais embaixo */}
                  <div className="flex flex-col gap-y-[14px] shrink-0">
                    {featuredItem ? (
                      <FeaturedProductCard
                        item={featuredItem}
                        index={actualFeaturedIndex}
                        width={featuredCardWidth}
                        height={featuredCardHeight}
                        templateType={templateType}
                        templateImage={templateImage}
                        bannerText={bannerText}
                        cardBgColor={featuredBgColor}
                        priceTagColor={effectivePriceTagColor}
                        priceTagTextColor={effectivePriceTagTextColor}
                        productTitleColor={effectiveProductTitleColor}
                        productTitleFontSize={effectiveFeaturedTitleFontSize}
                        productScale={flyer.featuredProductScale || 1.48}
                        priceLayout={flyer.featuredPriceLayout || 'side'}
                      priceScale={flyer.featuredPriceScale || 1}
                        duplicateImage={featuredItem.duplicateImage ?? flyer.featuredDuplicateImage}
                        onRemove={onRemoveItem ? () => onRemoveItem(actualFeaturedIndex) : undefined}
                      />
                    ) : (
                      <div
                        style={{ width: `${featuredCardWidth}px`, height: `${featuredCardHeight}px` }}
                        className="bg-white/80 rounded-3xl flex flex-col items-center justify-center text-slate-500 border-2 border-dashed border-slate-300"
                      >
                        <ShoppingBag className="w-16 h-16 mb-2 opacity-40" />
                        <p className="font-bold text-lg">Card em Destaque Vazio</p>
                      </div>
                    )}
                    <div className="flex flex-row gap-x-[18px]">
                      {sideItemsWithIndex.slice(featuredPosition === 'right' ? 3 : 0, featuredPosition === 'right' ? 5 : 2).map(({ item, originalIndex }) => (
                        <RegularProductCard
                          key={item.id || `side-${originalIndex}`}
                          item={item}
                          index={originalIndex}
                          width={effectiveCardWidth}
                          height={effectiveCardHeight}
                          isStory={isStory}
                          productCardStyle={productCardStyle}
                          cardBgColor={cardBgColor}
                          priceTagColor={effectivePriceTagColor}
                          priceTagTextColor={effectivePriceTagTextColor}
                          productTitleColor={effectiveProductTitleColor}
                          productTitleFontSize={effectiveProductTitleFontSize}
                          productScale={effectiveRegularProductScale}
                          onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                          onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                        />
                      ))}
                    </div>
                  </div>

                  {featuredPosition === 'left' && (
                    <div className="flex flex-col gap-y-[14px] shrink-0">
                      {sideItemsWithIndex.slice(2, 5).map(({ item, originalIndex }) => (
                        <RegularProductCard
                          key={item.id || `side-${originalIndex}`}
                          item={item}
                          index={originalIndex}
                          width={effectiveCardWidth}
                          height={effectiveCardHeight}
                          isStory={isStory}
                          productCardStyle={productCardStyle}
                          cardBgColor={cardBgColor}
                          priceTagColor={effectivePriceTagColor}
                          priceTagTextColor={effectivePriceTagTextColor}
                          productTitleColor={effectiveProductTitleColor}
                          productTitleFontSize={effectiveProductTitleFontSize}
                          productScale={effectiveRegularProductScale}
                          onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                          onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                        />
                      ))}
                    </div>
                  )}
                </div>
              ) : featuredSize === '1x1' && !isStory ? (
                /* Layout 1x1 (Compacto - 1 Coluna x 1 Linha: Destaque + 8 cards normais) */
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(3, ${effectiveCardWidth}px)`,
                    gridTemplateRows: 'repeat(3, auto)',
                    columnGap: `${gapX}px`,
                    rowGap: `${gapY}px`,
                  }}
                  className="items-center justify-center max-w-[1050px]"
                >
                  {featuredItem && (
                    <FeaturedProductCard
                      item={featuredItem}
                      index={actualFeaturedIndex}
                      width={featuredCardWidth}
                      height={featuredCardHeight}
                      templateType={templateType}
                      templateImage={templateImage}
                      bannerText={bannerText}
                      cardBgColor={featuredBgColor}
                      priceTagColor={effectivePriceTagColor}
                      priceTagTextColor={effectivePriceTagTextColor}
                      productTitleColor={effectiveProductTitleColor}
                      productTitleFontSize={effectiveFeaturedTitleFontSize}
                      productScale={flyer.featuredProductScale || 1.48}
                      priceLayout={flyer.featuredPriceLayout || 'side'}
                      priceScale={flyer.featuredPriceScale || 1}
                      duplicateImage={featuredItem.duplicateImage ?? flyer.featuredDuplicateImage}
                      onRemove={onRemoveItem ? () => onRemoveItem(actualFeaturedIndex) : undefined}
                    />
                  )}
                  {sideItemsWithIndex.slice(0, 8).map(({ item, originalIndex }) => (
                    <RegularProductCard
                      key={item.id || `side-${originalIndex}`}
                      item={item}
                      index={originalIndex}
                      width={effectiveCardWidth}
                      height={effectiveCardHeight}
                      isStory={isStory}
                      productCardStyle={productCardStyle}
                      cardBgColor={cardBgColor}
                      priceTagColor={effectivePriceTagColor}
                      priceTagTextColor={effectivePriceTagTextColor}
                      productTitleColor={effectiveProductTitleColor}
                      productTitleFontSize={effectiveProductTitleFontSize}
                      productScale={effectiveRegularProductScale}
                      onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                      onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                    />
                  ))}
                </div>
              ) : featuredSize === '2x1' ? (
                /* Layout 2x1 (Largo - 2 Colunas x 1 Linha: Destaque largo + cards normais) */
                isStory ? (
                  /* Modo Story 2x1: Destaque largo no topo cobrindo as 2 colunas e cards normais embaixo */
                  <div className="flex flex-col gap-y-4 items-center justify-center max-w-[1050px] w-full">
                    {featuredItem ? (
                      <FeaturedProductCard
                        item={featuredItem}
                        index={actualFeaturedIndex}
                        width={featuredCardWidth}
                        height={featuredCardHeight}
                        templateType={templateType}
                        templateImage={templateImage}
                        bannerText={bannerText}
                        cardBgColor={featuredBgColor}
                        priceTagColor={effectivePriceTagColor}
                        priceTagTextColor={effectivePriceTagTextColor}
                        productTitleColor={effectiveProductTitleColor}
                        productTitleFontSize={effectiveFeaturedTitleFontSize}
                        productScale={flyer.featuredProductScale || 1.48}
                        priceLayout={flyer.featuredPriceLayout || 'side'}
                      priceScale={flyer.featuredPriceScale || 1}
                        duplicateImage={featuredItem.duplicateImage ?? flyer.featuredDuplicateImage}
                        onRemove={onRemoveItem ? () => onRemoveItem(actualFeaturedIndex) : undefined}
                      />
                    ) : (
                      <div
                        style={{ width: `${featuredCardWidth}px`, height: `${featuredCardHeight}px` }}
                        className="bg-white/80 rounded-3xl flex items-center justify-center text-slate-500 border-2 border-dashed border-slate-300 gap-3"
                      >
                        <ShoppingBag className="w-10 h-10 opacity-40" />
                        <p className="font-bold text-base">Destaque Largo Vazio</p>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-x-6 gap-y-3.5 justify-center items-center">
                      <AnimatePresence mode="popLayout">
                        {sideItemsWithIndex.map(({ item, originalIndex }) => (
                          <RegularProductCard
                            key={item.id || `side-${originalIndex}`}
                            item={item}
                            index={originalIndex}
                            width={effectiveCardWidth}
                            height={effectiveCardHeight}
                            isStory={isStory}
                            productCardStyle={productCardStyle}
                            cardBgColor={cardBgColor}
                            priceTagColor={effectivePriceTagColor}
                            priceTagTextColor={effectivePriceTagTextColor}
                            productTitleColor={effectiveProductTitleColor}
                            productTitleFontSize={effectiveProductTitleFontSize}
                            productScale={flyer.regularProductScale || 1.25}
                            onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                            onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                          />
                        ))}
                      </AnimatePresence>
                    </div>
                  </div>
                ) : (
                  /* Modo Post 2x1: Destaque largo (2 colunas) + 1 card normal na linha 1; cards normais nas linhas 2 e 3 */
                  <div className="flex flex-col gap-y-[14px] items-center justify-center max-w-[1050px] w-full">
                    {/* Linha 1 */}
                    <div className="flex flex-row gap-x-[18px] items-center justify-center w-full">
                      {featuredPosition === 'right' && sideItemsWithIndex[0] && (
                        <RegularProductCard
                          item={sideItemsWithIndex[0].item}
                          index={sideItemsWithIndex[0].originalIndex}
                          width={effectiveCardWidth}
                          height={effectiveCardHeight}
                          isStory={isStory}
                          productCardStyle={productCardStyle}
                          cardBgColor={cardBgColor}
                          priceTagColor={effectivePriceTagColor}
                          priceTagTextColor={effectivePriceTagTextColor}
                          productTitleColor={effectiveProductTitleColor}
                          productTitleFontSize={effectiveProductTitleFontSize}
                          productScale={flyer.regularProductScale || 1.25}
                          onRemove={onRemoveItem ? () => onRemoveItem(sideItemsWithIndex[0].originalIndex) : undefined}
                          onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(sideItemsWithIndex[0].originalIndex) : undefined}
                        />
                      )}

                      {featuredItem ? (
                        <FeaturedProductCard
                          item={featuredItem}
                          index={actualFeaturedIndex}
                          width={featuredCardWidth}
                          height={featuredCardHeight}
                          templateType={templateType}
                          templateImage={templateImage}
                          bannerText={bannerText}
                          cardBgColor={featuredBgColor}
                          priceTagColor={effectivePriceTagColor}
                          priceTagTextColor={effectivePriceTagTextColor}
                          productTitleColor={effectiveProductTitleColor}
                          productTitleFontSize={effectiveFeaturedTitleFontSize}
                          productScale={flyer.featuredProductScale || 1.48}
                          priceLayout={flyer.featuredPriceLayout || 'side'}
                      priceScale={flyer.featuredPriceScale || 1}
                          duplicateImage={featuredItem.duplicateImage ?? flyer.featuredDuplicateImage}
                          onRemove={onRemoveItem ? () => onRemoveItem(actualFeaturedIndex) : undefined}
                        />
                      ) : (
                        <div
                          style={{ width: `${featuredCardWidth}px`, height: `${featuredCardHeight}px` }}
                          className="bg-white/80 rounded-3xl flex items-center justify-center text-slate-500 border-2 border-dashed border-slate-300 gap-3"
                        >
                          <ShoppingBag className="w-10 h-10 opacity-40" />
                          <p className="font-bold text-base">Destaque Largo Vazio</p>
                        </div>
                      )}

                      {featuredPosition === 'left' && sideItemsWithIndex[0] && (
                        <RegularProductCard
                          item={sideItemsWithIndex[0].item}
                          index={sideItemsWithIndex[0].originalIndex}
                          width={effectiveCardWidth}
                          height={effectiveCardHeight}
                          isStory={isStory}
                          productCardStyle={productCardStyle}
                          cardBgColor={cardBgColor}
                          priceTagColor={effectivePriceTagColor}
                          priceTagTextColor={effectivePriceTagTextColor}
                          productTitleColor={effectiveProductTitleColor}
                          productTitleFontSize={effectiveProductTitleFontSize}
                          productScale={flyer.regularProductScale || 1.25}
                          onRemove={onRemoveItem ? () => onRemoveItem(sideItemsWithIndex[0].originalIndex) : undefined}
                          onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(sideItemsWithIndex[0].originalIndex) : undefined}
                        />
                      )}
                    </div>

                    {/* Linha 2 (até 3 cards) */}
                    {sideItemsWithIndex.length > 1 && (
                      <div className="flex flex-row gap-x-[18px] items-center justify-center">
                        {sideItemsWithIndex.slice(1, 4).map(({ item, originalIndex }) => (
                          <RegularProductCard
                            key={item.id || `side-${originalIndex}`}
                            item={item}
                            index={originalIndex}
                            width={effectiveCardWidth}
                            height={effectiveCardHeight}
                            isStory={isStory}
                            productCardStyle={productCardStyle}
                            cardBgColor={cardBgColor}
                            priceTagColor={effectivePriceTagColor}
                            priceTagTextColor={effectivePriceTagTextColor}
                            productTitleColor={effectiveProductTitleColor}
                            productTitleFontSize={effectiveProductTitleFontSize}
                            productScale={flyer.regularProductScale || 1.25}
                            onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                            onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                          />
                        ))}
                      </div>
                    )}

                    {/* Linha 3 (até 3 cards) */}
                    {sideItemsWithIndex.length > 4 && (
                      <div className="flex flex-row gap-x-[18px] items-center justify-center">
                        {sideItemsWithIndex.slice(4, 7).map(({ item, originalIndex }) => (
                          <RegularProductCard
                            key={item.id || `side-${originalIndex}`}
                            item={item}
                            index={originalIndex}
                            width={effectiveCardWidth}
                            height={effectiveCardHeight}
                            isStory={isStory}
                            productCardStyle={productCardStyle}
                            cardBgColor={cardBgColor}
                            priceTagColor={effectivePriceTagColor}
                            priceTagTextColor={effectivePriceTagTextColor}
                            productTitleColor={effectiveProductTitleColor}
                            productTitleFontSize={effectiveProductTitleFontSize}
                            productScale={flyer.regularProductScale || 1.25}
                            onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                            onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )
              ) : (
                /* Layout 2x3 (Padrão Gigante) ou Story */
                (() => {
                  const sideCount = sideItemsWithIndex.length
                  // Proporção dinâmica dos cards laterais quando há menos de 3 cards adicionados
                  const proportionalSideHeight =
                    sideCount === 1
                      ? Math.min(featuredCardHeight, 380)
                      : sideCount === 2
                      ? Math.round((featuredCardHeight - 14) / 2)
                      : effectiveCardHeight

                  return (
                    <div
                      className={`flex ${
                        isStory ? 'flex-col gap-y-4' : 'flex-row gap-x-[18px]'
                      } items-center justify-center max-w-[1050px] w-full`}
                    >
                      {/* Se a posição for 'left', card em destaque primeiro. Se 'right', cards laterais primeiro */}
                      {featuredPosition === 'right' && !isStory && (
                        <div
                          style={{ minHeight: `${featuredCardHeight}px` }}
                          className="flex flex-col justify-center gap-y-[14px] shrink-0"
                        >
                          <AnimatePresence mode="popLayout">
                            {sideItemsWithIndex.map(({ item, originalIndex }) => (
                              <RegularProductCard
                                key={item.id || `side-${originalIndex}`}
                                item={item}
                                index={originalIndex}
                                width={effectiveCardWidth}
                                height={proportionalSideHeight}
                                isStory={isStory}
                                productCardStyle={productCardStyle}
                                cardBgColor={cardBgColor}
                                priceTagColor={effectivePriceTagColor}
                                priceTagTextColor={effectivePriceTagTextColor}
                                productTitleColor={effectiveProductTitleColor}
                                productTitleFontSize={effectiveProductTitleFontSize}
                                productScale={flyer.regularProductScale || (sideCount < 3 ? 1.30 : 1.25)}
                                onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                                onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                              />
                            ))}
                          </AnimatePresence>
                        </div>
                      )}

                      {/* Card em Destaque */}
                      {featuredItem ? (
                        <FeaturedProductCard
                          item={featuredItem}
                          index={actualFeaturedIndex}
                          width={featuredCardWidth}
                          height={featuredCardHeight}
                          templateType={templateType}
                          templateImage={templateImage}
                          bannerText={bannerText}
                          cardBgColor={featuredBgColor}
                          priceTagColor={effectivePriceTagColor}
                          priceTagTextColor={effectivePriceTagTextColor}
                          productTitleColor={effectiveProductTitleColor}
                          productTitleFontSize={effectiveFeaturedTitleFontSize}
                          productScale={flyer.featuredProductScale || 1.48}
                          priceLayout={flyer.featuredPriceLayout || 'side'}
                      priceScale={flyer.featuredPriceScale || 1}
                          duplicateImage={featuredItem.duplicateImage ?? flyer.featuredDuplicateImage}
                          onRemove={onRemoveItem ? () => onRemoveItem(actualFeaturedIndex) : undefined}
                        />
                      ) : (
                        <div
                          style={{ width: `${featuredCardWidth}px`, height: `${featuredCardHeight}px` }}
                          className="bg-white/80 rounded-3xl flex flex-col items-center justify-center text-slate-500 border-2 border-dashed border-slate-300"
                        >
                          <ShoppingBag className="w-16 h-16 mb-2 opacity-40" />
                          <p className="font-bold text-lg">Card em Destaque Vazio</p>
                          <p className="text-sm">Adicione um produto no painel lateral</p>
                        </div>
                      )}

                      {/* Coluna com cards normais empilhados à direita (Padrão) */}
                      {featuredPosition === 'left' && !isStory && (
                        <div
                          style={{ minHeight: `${featuredCardHeight}px` }}
                          className="flex flex-col justify-center gap-y-[14px] shrink-0"
                        >
                          <AnimatePresence mode="popLayout">
                            {sideItemsWithIndex.map(({ item, originalIndex }) => (
                              <RegularProductCard
                                key={item.id || `side-${originalIndex}`}
                                item={item}
                                index={originalIndex}
                                width={effectiveCardWidth}
                                height={proportionalSideHeight}
                                isStory={isStory}
                                productCardStyle={productCardStyle}
                                cardBgColor={cardBgColor}
                                priceTagColor={effectivePriceTagColor}
                                priceTagTextColor={effectivePriceTagTextColor}
                                productTitleColor={effectiveProductTitleColor}
                                productTitleFontSize={effectiveProductTitleFontSize}
                                productScale={flyer.regularProductScale || (sideCount < 3 ? 1.30 : 1.25)}
                                onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                                onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                              />
                            ))}
                          </AnimatePresence>
                        </div>
                      )}

                      {/* Se for formato STORY */}
                      {isStory && (
                        <div className="flex flex-wrap gap-x-6 gap-y-3.5 justify-center items-center">
                          <AnimatePresence mode="popLayout">
                            {sideItemsWithIndex.map(({ item, originalIndex }) => (
                              <RegularProductCard
                                key={item.id || `side-${originalIndex}`}
                                item={item}
                                index={originalIndex}
                                width={sideCount === 1 ? effectiveCardWidth * 2 + 24 : effectiveCardWidth}
                                height={effectiveCardHeight}
                                isStory={isStory}
                                productCardStyle={productCardStyle}
                                cardBgColor={cardBgColor}
                                priceTagColor={effectivePriceTagColor}
                                priceTagTextColor={effectivePriceTagTextColor}
                                productTitleColor={effectiveProductTitleColor}
                                productTitleFontSize={effectiveProductTitleFontSize}
                                productScale={flyer.regularProductScale || (sideCount === 1 ? 1.35 : 1.25)}
                                onRemove={onRemoveItem ? () => onRemoveItem(originalIndex) : undefined}
                                onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(originalIndex) : undefined}
                              />
                            ))}
                          </AnimatePresence>
                        </div>
                      )}
                    </div>
                  )
                })()
              )
            ) : gridFormat === '3_2_2' ? (
              /* ========================================================
                 LAYOUT ESPECIAL: 3-2-2 (7 Cards: 3 na Linha 1, 2 na Linha 2, 2 na Linha 3)
                 ======================================================== */
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: `${gapY}px`,
                  alignItems: 'center',
                  justifyContent: 'center',
                  maxWidth: '1050px',
                  width: '100%',
                }}
              >
                {standardSlots.length === 0 ? (
                  <div className="flex justify-center w-full">
                    <motion.div
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="bg-white/90 backdrop-blur-sm rounded-3xl p-8 border border-white/90 text-center shadow-lg"
                    >
                      <ShoppingBag className="w-12 h-12 text-slate-400 mx-auto mb-2 opacity-50" />
                      <p className="text-slate-700 font-bold text-lg">Nenhum produto no encarte</p>
                      <p className="text-slate-500 text-sm">Adicione produtos pelo painel lateral para exibi-los aqui.</p>
                    </motion.div>
                  </div>
                ) : (
                  <>
                    {/* Linha 1: Até 3 cards (itens 0, 1, 2) */}
                    <div
                      className="flex items-center justify-center w-full"
                      style={{ gap: `${gapX}px` }}
                    >
                      <AnimatePresence mode="popLayout">
                        {standardSlots.slice(0, 3).map((item, index) => (
                          <RegularProductCard
                            key={item.id || `slot-${item.productId || index}-${item.name}`}
                            item={item}
                            index={index}
                            width={effectiveCardWidth}
                            height={effectiveCardHeight}
                            isStory={isStory}
                            productCardStyle={productCardStyle}
                            cardBgColor={cardBgColor}
                            priceTagColor={effectivePriceTagColor}
                            priceTagTextColor={effectivePriceTagTextColor}
                            productTitleColor={effectiveProductTitleColor}
                            productTitleFontSize={effectiveProductTitleFontSize}
                            productScale={effectiveRegularProductScale}
                            onRemove={onRemoveItem ? () => onRemoveItem(index) : undefined}
                          />
                        ))}
                      </AnimatePresence>
                    </div>

                    {/* Linha 2: Até 2 cards (itens 3, 4) centralizados */}
                    {standardSlots.length > 3 && (
                      <div
                        className="flex items-center justify-center w-full"
                        style={{ gap: `${Math.max(gapX * 2.5, 48)}px` }}
                      >
                        <AnimatePresence mode="popLayout">
                          {standardSlots.slice(3, 5).map((item, sliceIdx) => {
                            const index = 3 + sliceIdx
                            return (
                              <RegularProductCard
                                key={item.id || `slot-${item.productId || index}-${item.name}`}
                                item={item}
                                index={index}
                                width={effectiveCardWidth}
                                height={effectiveCardHeight}
                                isStory={isStory}
                                productCardStyle={productCardStyle}
                                cardBgColor={cardBgColor}
                                priceTagColor={effectivePriceTagColor}
                                priceTagTextColor={effectivePriceTagTextColor}
                                productTitleColor={effectiveProductTitleColor}
                                productTitleFontSize={effectiveProductTitleFontSize}
                                productScale={effectiveRegularProductScale}
                                onRemove={onRemoveItem ? () => onRemoveItem(index) : undefined}
                              />
                            )
                          })}
                        </AnimatePresence>
                      </div>
                    )}

                    {/* Linha 3: Até 2 cards (itens 5, 6) centralizados */}
                    {standardSlots.length > 5 && (
                      <div
                        className="flex items-center justify-center w-full"
                        style={{ gap: `${Math.max(gapX * 2.5, 48)}px` }}
                      >
                        <AnimatePresence mode="popLayout">
                          {standardSlots.slice(5, 7).map((item, sliceIdx) => {
                            const index = 5 + sliceIdx
                            return (
                              <RegularProductCard
                                key={item.id || `slot-${item.productId || index}-${item.name}`}
                                item={item}
                                index={index}
                                width={effectiveCardWidth}
                                height={effectiveCardHeight}
                                isStory={isStory}
                                productCardStyle={productCardStyle}
                                cardBgColor={cardBgColor}
                                priceTagColor={effectivePriceTagColor}
                                priceTagTextColor={effectivePriceTagTextColor}
                                productTitleColor={effectiveProductTitleColor}
                                productTitleFontSize={effectiveProductTitleFontSize}
                                productScale={effectiveRegularProductScale}
                                onRemove={onRemoveItem ? () => onRemoveItem(index) : undefined}
                              />
                            )
                          })}
                        </AnimatePresence>
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : (
              /* ========================================================
                 LAYOUT PADRÃO: GRID CONFIGURADO (2x2, 2x3, 3x3, 4x3, ETC.)
                 COM SUPORTE A CENTRALIZADO SEMPRE OU ALINHADO À ESQUERDA
                 ======================================================== */
              (() => {
                if (standardSlots.length === 0) {
                  return (
                    <div className="flex justify-center w-full">
                      <motion.div
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="bg-white/90 backdrop-blur-sm rounded-3xl p-8 border border-white/90 text-center shadow-lg"
                      >
                        <ShoppingBag className="w-12 h-12 text-slate-400 mx-auto mb-2 opacity-50" />
                        <p className="text-slate-700 font-bold text-lg">Nenhum produto no encarte</p>
                        <p className="text-slate-500 text-sm">Adicione produtos pelo painel lateral para exibi-los aqui.</p>
                      </motion.div>
                    </div>
                  )
                }

                // Agrupar os cards em linhas de tamanho effectiveCols
                const rows: { item: FlyerItem; index: number }[][] = []
                for (let i = 0; i < standardSlots.length; i += effectiveCols) {
                  const rowItems: { item: FlyerItem; index: number }[] = []
                  for (let j = 0; j < effectiveCols && i + j < standardSlots.length; j++) {
                    rowItems.push({ item: standardSlots[i + j], index: i + j })
                  }
                  rows.push(rowItems)
                }

                const fullRowWidth = effectiveCols * effectiveCardWidth + (effectiveCols - 1) * gapX

                return (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      rowGap: `${gapY}px`,
                      alignItems: 'center',
                      justifyContent: 'center',
                      maxWidth: '1050px',
                      width: '100%',
                    }}
                  >
                    {rows.map((row, rowIdx) => (
                      <div
                        key={`row-${rowIdx}`}
                        style={{
                          display: 'flex',
                          flexDirection: 'row',
                          columnGap: `${gapX}px`,
                          justifyContent: gridAlignment === 'left' ? 'flex-start' : 'center',
                          alignItems: 'center',
                          width: gridAlignment === 'left' ? `${fullRowWidth}px` : 'auto',
                        }}
                      >
                        <AnimatePresence mode="popLayout">
                          {row.map(({ item, index }) => (
                            <RegularProductCard
                              key={item.id || `slot-${item.productId || index}-${item.name}`}
                              item={item}
                              index={index}
                              width={effectiveCardWidth}
                              height={effectiveCardHeight}
                              isStory={isStory}
                              productCardStyle={productCardStyle}
                              cardBgColor={cardBgColor}
                              priceTagColor={effectivePriceTagColor}
                              priceTagTextColor={effectivePriceTagTextColor}
                              productTitleColor={effectiveProductTitleColor}
                              productTitleFontSize={effectiveProductTitleFontSize}
                              productScale={effectiveRegularProductScale}
                              onRemove={onRemoveItem ? () => onRemoveItem(index) : undefined}
                              onSetFeatured={onSetFeaturedItem ? () => onSetFeaturedItem(index) : undefined}
                            />
                          ))}
                        </AnimatePresence>
                      </div>
                    ))}
                  </div>
                )
              })()
            )}
          </div>

          {/* ========================================================
              3. TEXTOS FLUTUANTES LIVRES (POPPINS BRANCO TRANSPARENTE)
              Arrastáveis livremente sobre a imagem do encarte
              ======================================================== */}
          {floatingTexts?.map((textItem) => (
            <FloatingTextItem
              key={textItem.id}
              item={textItem}
              scale={scale}
              canvasWidth={canvasWidth}
              canvasHeight={canvasHeight}
              isSelected={activeFloatingTextId === textItem.id}
              onSelect={() => onSelectFloatingText?.(textItem.id)}
              onUpdate={(updates) => onUpdateFloatingText?.(textItem.id, updates)}
              onRemove={onRemoveFloatingText ? () => onRemoveFloatingText(textItem.id) : undefined}
            />
          ))}
        </div>
      </div>
    )
  }
)

FlyerCanvas.displayName = 'FlyerCanvas'

interface FloatingTextItemProps {
  item: FloatingText
  scale: number
  canvasWidth: number
  canvasHeight: number
  isSelected?: boolean
  onSelect?: () => void
  onUpdate?: (updates: Partial<FloatingText>) => void
  onRemove?: () => void
}

function FloatingTextItem({
  item,
  scale,
  canvasWidth,
  canvasHeight,
  isSelected,
  onSelect,
  onUpdate,
  onRemove,
}: FloatingTextItemProps) {
  const [isDragging, setIsDragging] = useState(false)

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    e.stopPropagation()
    onSelect?.()

    const startX = e.clientX
    const startY = e.clientY
    const originX = item.x
    const originY = item.y

    setIsDragging(true)

    const onPointerMove = (moveEvent: PointerEvent) => {
      const deltaX = (moveEvent.clientX - startX) / (scale || 1)
      const deltaY = (moveEvent.clientY - startY) / (scale || 1)
      const newX = Math.round(originX + deltaX)
      const newY = Math.round(originY + deltaY)
      const clampedX = Math.max(40, Math.min(canvasWidth - 40, newX))
      const clampedY = Math.max(30, Math.min(canvasHeight - 30, newY))
      onUpdate?.({ x: clampedX, y: clampedY })
    }

    const onPointerUp = () => {
      setIsDragging(false)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
  }

  return (
    <div
      onPointerDown={handlePointerDown}
      onClick={(e) => {
        e.stopPropagation()
        onSelect?.()
      }}
      style={{
        position: 'absolute',
        left: `${item.x}px`,
        top: `${item.y}px`,
        transform: 'translate(-50%, -50%)',
        zIndex: 35,
        cursor: isDragging ? 'grabbing' : 'grab',
      }}
      className="group select-none touch-none transition-all rounded-2xl"
    >
      {/* Borda de seleção / hover (exibida somente no editor e omitida na exportação PNG) */}
      <div
        className={`no-export pointer-events-none absolute inset-0 rounded-2xl transition-all ${
          isSelected
            ? 'border-2 border-dashed border-white/85 bg-black/10'
            : 'border-2 border-transparent group-hover:border-dashed group-hover:border-white/50'
        }`}
      />
      {/* Botões Flutuantes de Ação Rápida (Omitidos na Exportação do PNG) */}
      <div className="no-export absolute -top-11 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-slate-900/95 backdrop-blur-md text-white px-2.5 py-1 rounded-full shadow-2xl border border-slate-700/80 text-xs opacity-0 group-hover:opacity-100 transition-opacity z-50 whitespace-nowrap pointer-events-auto">
        <span className="flex items-center gap-1 text-[11px] font-bold text-orange-400">
          <Move className="w-3 h-3" /> Arrastar
        </span>
        <span className="w-px h-3 bg-slate-700" />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onUpdate?.({ fontSize: Math.max(18, item.fontSize - 4) })
          }}
          className="px-1.5 py-0.5 hover:bg-slate-800 rounded font-black text-[11px] cursor-pointer"
          title="Diminuir tamanho da fonte"
        >
          A-
        </button>
        <span className="text-[10px] text-slate-300 font-bold">{item.fontSize}px</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onUpdate?.({ fontSize: Math.min(120, item.fontSize + 4) })
          }}
          className="px-1.5 py-0.5 hover:bg-slate-800 rounded font-black text-[11px] cursor-pointer"
          title="Aumentar tamanho da fonte"
        >
          A+
        </button>
        <span className="w-px h-3 bg-slate-700" />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onUpdate?.({ isBold: item.isBold === false ? true : false })
          }}
          className={`px-2 py-0.5 rounded font-black text-[11px] cursor-pointer transition ${
            item.isBold !== false ? 'bg-orange-600 text-white shadow-sm' : 'hover:bg-slate-800 text-slate-400'
          }`}
          title="Alternar Negrito (B)"
        >
          B
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onUpdate?.({ isItalic: !item.isItalic })
          }}
          className={`px-2 py-0.5 rounded font-bold italic text-[11px] cursor-pointer transition ${
            item.isItalic ? 'bg-orange-600 text-white shadow-sm' : 'hover:bg-slate-800 text-slate-400'
          }`}
          title="Alternar Itálico (I)"
        >
          I
        </button>
        <span className="w-px h-3 bg-slate-700" />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onUpdate?.({ hasShadow: !item.hasShadow })
          }}
          className={`px-1.5 py-0.5 rounded font-bold text-[10px] cursor-pointer transition ${
            item.hasShadow ? 'bg-orange-600 text-white shadow-sm' : 'hover:bg-slate-800 text-slate-400'
          }`}
          title={item.hasShadow ? 'Desativar sombra do texto' : 'Ativar sombra escura no texto'}
        >
          {item.hasShadow ? 'Sombra: ON' : 'Sombra: OFF'}
        </button>
        {onRemove && (
          <>
            <span className="w-px h-3 bg-slate-700" />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onRemove()
              }}
              className="p-1 hover:bg-red-950 text-red-400 hover:text-red-300 rounded cursor-pointer transition"
              title="Excluir este texto flutuante"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>

      {/* Texto Flutuante com Suporte a Cor, Destaque de Trecho (*...*), Contorno e Sombra */}
      <div
        style={{
          fontFamily: formatFontFamilyCss(item.fontFamily),
          fontSize: `${item.fontSize}px`,
          fontWeight: item.isBold !== false ? 900 : 400,
          fontStyle: item.isItalic ? 'italic' : 'normal',
          color: item.color || '#ffffff',
          lineHeight: item.lineHeight || 1.08,
          WebkitTextStroke:
            item.strokeWidth && item.strokeWidth > 0
              ? `${item.strokeWidth}px ${item.strokeColor || '#000000'}`
              : undefined,
          paintOrder: item.strokeWidth && item.strokeWidth > 0 ? 'stroke fill' : undefined,
          filter: item.hasShadow
            ? 'drop-shadow(0 4px 6px rgba(0,0,0,0.85)) drop-shadow(0 2px 3px rgba(0,0,0,0.95)) drop-shadow(0 0 14px rgba(0,0,0,0.6))'
            : 'none',
        }}
        className={`tracking-tight text-center p-2 pointer-events-none flex flex-col items-center whitespace-nowrap ${
          item.isBold !== false ? 'font-black' : 'font-normal'
        } ${item.isItalic ? 'italic' : ''}`}
      >
        {item.text.split('\n').map((line, lIdx) => (
          <div
            key={lIdx}
            style={
              item.backgroundColor
                ? {
                    backgroundColor: item.backgroundColor,
                    padding: '0.14em 0.46em',
                    borderRadius: '0.36em',
                    marginTop: lIdx > 0 ? '-0.12em' : 0,
                  }
                : undefined
            }
          >
            <CurvedTextLine
              line={line}
              curvature={item.curvature || 0}
              fontSize={item.fontSize}
              lineHeight={item.lineHeight || 1.08}
              highlightText={item.highlightText}
              highlightColor={item.highlightColor}
              highlightItalic={item.highlightItalic}
              highlightScale={item.highlightScale}
            />
          </div>
        ))}
      </div>
    </div>
  )
}

interface TextSegment {
  text: string
  highlighted: boolean
}

function splitHighlightedSegments(line: string, highlightText?: string): TextSegment[] {
  // 1. Suporte a sintaxe *trecho* diretamente no texto
  if (/\*[^*]+\*/.test(line)) {
    const segments: TextSegment[] = []
    const regex = /\*([^*]+)\*/g
    let lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = regex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        segments.push({ text: line.slice(lastIndex, match.index), highlighted: false })
      }
      segments.push({ text: match[1], highlighted: true })
      lastIndex = regex.lastIndex
    }
    if (lastIndex < line.length) {
      segments.push({ text: line.slice(lastIndex), highlighted: false })
    }
    return segments
  }

  // 2. Suporte ao campo dedicado "Trecho em Destaque" (case-insensitive)
  const target = (highlightText || '').trim()
  if (target) {
    const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const regex = new RegExp(`(${escaped})`, 'gi')
    const parts = line.split(regex).filter((p) => p.length > 0)
    if (parts.length > 0) {
      return parts.map((part) => ({
        text: part,
        highlighted: part.toLowerCase() === target.toLowerCase(),
      }))
    }
  }

  return [{ text: line, highlighted: false }]
}

function CurvedTextLine({
  line,
  curvature,
  fontSize,
  lineHeight = 1.08,
  highlightText,
  highlightColor = '#ffffff',
  highlightItalic = true,
  highlightScale = 1.08,
}: {
  line: string
  curvature: number
  fontSize: number
  lineHeight?: number
  highlightText?: string
  highlightColor?: string
  highlightItalic?: boolean
  highlightScale?: number
}) {
  const segments = splitHighlightedSegments(line, highlightText)

  if (!curvature || curvature === 0 || line.length <= 1) {
    return (
      <div style={{ lineHeight }} className="whitespace-pre">
        {segments.map((seg, idx) =>
          seg.highlighted ? (
            <span
              key={idx}
              style={{
                color: highlightColor || '#ffffff',
                fontStyle: highlightItalic ? 'italic' : undefined,
                fontWeight: 900,
                fontSize:
                  highlightScale && highlightScale !== 1
                    ? `${Math.round(fontSize * highlightScale)}px`
                    : undefined,
                display: 'inline-block',
                paddingRight: highlightItalic ? '0.08em' : undefined,
              }}
            >
              {seg.text}
            </span>
          ) : (
            <span key={idx}>{seg.text}</span>
          )
        )}
      </div>
    )
  }

  const flatChars: Array<{ char: string; highlighted: boolean }> = []
  for (const seg of segments) {
    for (const ch of Array.from(seg.text)) {
      flatChars.push({ char: ch, highlighted: seg.highlighted })
    }
  }

  const count = flatChars.length
  const centerIndex = (count - 1) / 2
  const scaleFactor = fontSize / 45

  return (
    <div className="flex justify-center items-baseline leading-none py-1 whitespace-nowrap">
      {flatChars.map((entry, i) => {
        const u = centerIndex === 0 ? 0 : (i - centerIndex) / centerIndex
        const rot = u * (curvature * 0.42)
        const yOffset = Math.pow(u, 2) * (curvature * 0.55 * scaleFactor)

        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              transform: `translateY(${yOffset}px) rotate(${rot}deg)`,
              transformOrigin: curvature > 0 ? 'center bottom' : 'center top',
              whiteSpace: 'pre',
              color: entry.highlighted ? highlightColor || '#ffffff' : undefined,
              fontStyle: entry.highlighted && highlightItalic ? 'italic' : undefined,
              fontWeight: entry.highlighted ? 900 : undefined,
            }}
          >
            {entry.char === ' ' ? '\u00A0' : entry.char}
          </span>
        )
      })}
    </div>
  )
}
