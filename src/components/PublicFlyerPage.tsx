import { useState, useEffect, useMemo } from 'react'
import type { FC } from 'react'
import {
  Search,
  MessageCircle,
  MapPin,
  Clock,
  Calendar,
  ShoppingBag,
  Loader2,
  AlertCircle,
  Star,
} from 'lucide-react'
import { publicFlyerService, resolveAssetUrl } from '../services/api'
import type { PublicFlyerResponse } from '../services/api'

interface PublicFlyerPageProps {
  slug: string
}

function cleanWhatsAppDigits(raw?: string | null): string {
  if (!raw) return ''
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  return digits.startsWith('55') ? digits : `55${digits}`
}

export const PublicFlyerPage: FC<PublicFlyerPageProps> = ({ slug }) => {
  const [data, setData] = useState<PublicFlyerResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    publicFlyerService
      .getBySlug(slug)
      .then((res) => {
        if (!cancelled) setData(res)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err?.response?.data?.message ||
              'Este encarte não está disponível ou foi desativado pelo supermercado.'
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [slug])

  // Extrai todos os produtos (incluindo lâminas de carrossel)
  const allItems = useMemo(() => {
    if (!data) return []
    const items = [...(data.flyer.items || [])]
    const seen = new Set(items.map((i) => `${i.name}|${i.price}`))

    if (typeof data.flyer.serviceBadge === 'string' && data.flyer.serviceBadge.startsWith('{')) {
      try {
        const parsed = JSON.parse(data.flyer.serviceBadge)
        if (Array.isArray(parsed.slides)) {
          for (const slide of parsed.slides) {
            if (Array.isArray(slide.items)) {
              for (const it of slide.items) {
                const key = `${it.name}|${it.price}`
                if (!seen.has(key)) {
                  seen.add(key)
                  items.push(it)
                }
              }
            }
          }
        }
      } catch {}
    }
    return items
  }, [data])

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return allItems
    return allItems.filter((item) => (item.name || '').toLowerCase().includes(q))
  }, [allItems, search])

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
        <p className="text-sm font-bold text-slate-300">Carregando ofertas...</p>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 space-y-3 shadow-2xl">
          <AlertCircle className="w-12 h-12 text-orange-400 mx-auto" />
          <h1 className="text-lg font-black text-white">Encarte Indisponível</h1>
          <p className="text-sm text-slate-400">{error}</p>
        </div>
      </div>
    )
  }

  const { flyer, company } = data
  const marketTitle = company?.name || flyer.marketName || 'Ofertas da Semana'
  const waDigits = cleanWhatsAppDigits(flyer.whatsapp || company?.whatsapp)
  const buildWaUrl = (msg: string) =>
    waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(msg)}` : ''

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-24">
      {/* Header do Supermercado */}
      <header className="bg-gradient-to-b from-orange-600 to-orange-700 text-white shadow-xl">
        <div className="max-w-5xl mx-auto px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {company?.logoUrl ? (
              <img
                src={resolveAssetUrl(company.logoUrl)}
                alt={marketTitle}
                className="w-14 h-14 rounded-2xl bg-white object-contain p-1.5 shadow-md shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <ShoppingBag className="w-7 h-7 text-white" />
              </div>
            )}
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-orange-100">
                Encarte Digital de Ofertas
              </p>
              <h1 className="text-xl sm:text-2xl font-black leading-tight">{marketTitle}</h1>
              <p className="text-xs text-orange-100 font-semibold mt-0.5">{flyer.title}</p>
            </div>
          </div>

          {flyer.validityText && (
            <div className="px-3.5 py-2 rounded-2xl bg-slate-950/25 border border-white/20 text-xs font-bold flex items-center gap-2 shrink-0">
              <Calendar className="w-4 h-4 text-amber-200" />
              <span>{flyer.validityText}</span>
            </div>
          )}
        </div>
      </header>

      {/* Informações da loja + Busca */}
      <main className="max-w-5xl mx-auto px-4 pt-5 space-y-5">
        {(flyer.address || flyer.businessHours) && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300 bg-slate-900/90 border border-slate-800 rounded-2xl px-4 py-3">
            {flyer.address && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                {flyer.address}
              </span>
            )}
            {flyer.businessHours && (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                {flyer.businessHours}
              </span>
            )}
          </div>
        )}

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Buscar entre ${allItems.length} ofertas...`}
            className="w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-900 border border-slate-800 focus:border-orange-500 outline-none text-sm text-white placeholder-slate-400"
          />
        </div>

        {/* Grade de Ofertas */}
        {filteredItems.length === 0 ? (
          <div className="bg-slate-900/60 border border-dashed border-slate-800 rounded-3xl p-10 text-center text-sm text-slate-400">
            Nenhum produto encontrado para "{search}".
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
            {filteredItems.map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className={`bg-white text-slate-900 rounded-2xl p-3 flex flex-col justify-between shadow-lg border-2 ${
                  item.isFeatured ? 'border-orange-500 ring-2 ring-orange-500/30' : 'border-slate-200'
                }`}
              >
                <div>
                  {item.isFeatured && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-600 text-white text-[10px] font-black uppercase mb-2">
                      <Star className="w-3 h-3 fill-current" /> Destaque
                    </span>
                  )}
                  <div className="h-32 sm:h-36 flex items-center justify-center p-1">
                    <img
                      src={resolveAssetUrl(item.imageUrl)}
                      alt={item.name}
                      className="max-h-full max-w-full object-contain"
                      loading="lazy"
                    />
                  </div>
                  <h2 className="mt-2 text-xs sm:text-sm font-black text-slate-800 leading-snug line-clamp-2 text-center">
                    {item.name}
                  </h2>
                </div>

                <div className="mt-3 space-y-2">
                  <div className="bg-orange-600 text-white rounded-xl py-1.5 px-2 text-center">
                    <span className="text-[10px] font-bold mr-1">R$</span>
                    <span className="text-lg sm:text-xl font-black tracking-tight">
                      {item.price}
                    </span>
                  </div>

                  {waDigits && (
                    <a
                      href={buildWaUrl(
                        `Olá! Vi no encarte "${flyer.title}" a oferta: ${item.name} por R$ ${item.price}. Ainda está disponível?`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-1.5 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center justify-center gap-1 transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Pedir</span>
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Botão flutuante WhatsApp */}
      {waDigits && (
        <a
          href={buildWaUrl(`Olá! Gostaria de saber mais sobre as ofertas do encarte "${flyer.title}".`)}
          target="_blank"
          rel="noopener noreferrer"
          className="fixed bottom-5 right-5 z-50 px-5 py-3.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm shadow-2xl shadow-emerald-600/40 flex items-center gap-2 transition"
        >
          <MessageCircle className="w-5 h-5" />
          <span>Falar no WhatsApp</span>
        </a>
      )}
    </div>
  )
}
