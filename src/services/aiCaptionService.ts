import type { Company, FloatingText, Flyer, FlyerItem, Theme } from '../types'

export type CaptionTone = 'promocional' | 'familia' | 'fim_de_semana' | 'direto'
export type CaptionFormat = 'reels' | 'carrossel' | 'post'

export type DetectedSeason =
  | 'natal'
  | 'ano_novo'
  | 'pascoa'
  | 'junina'
  | 'black_friday'
  | 'dia_das_maes'
  | 'dia_dos_pais'
  | 'churrasco'
  | 'hortifruti'
  | 'limpeza'
  | 'acougue'
  | 'bebidas'
  | 'geral'

export interface DetectedFlyerContext {
  marketName: string
  campaignTitle: string
  season: DetectedSeason
  seasonLabel: string
  validity: string
  hasDelivery: boolean
  deliveryText: string
  floatingTexts: string[]
  dominantCategories: string[]
  products: FlyerItem[]
  featuredProducts: FlyerItem[]
  cheapestProducts: FlyerItem[]
  slidesCount: number
  whatsapp: string
  address: string
  businessHours: string
}

export interface GenerateCaptionOptions {
  flyer: Flyer
  company?: Company | null
  theme?: Theme | null
  tone?: CaptionTone
  format?: CaptionFormat
  extraInstructions?: string
  apiKey?: string
  imageBase64?: string | null
  variationIndex?: number
  previousCaption?: string
}

export interface CaptionGenerationResult {
  caption: string
  source: 'gemini-vision' | 'gemini-text' | 'local-smart'
  detectedContext: DetectedFlyerContext
  variationLabel: string
}

/** Extrair todas as lâminas do encarte */
export function extractAllFlyerSlides(flyer: Flyer): Flyer[] {
  if (typeof flyer.serviceBadge === 'string' && flyer.serviceBadge.startsWith('{')) {
    try {
      const parsed = JSON.parse(flyer.serviceBadge)
      if (Array.isArray(parsed.slides) && parsed.slides.length > 0) {
        return parsed.slides
      }
    } catch {}
  }
  if (Array.isArray(flyer.slides) && flyer.slides.length > 0) {
    return flyer.slides
  }
  return [flyer]
}

/** Extrair todos os produtos do encarte (incluindo todas as lâminas se for carrossel) */
export function extractAllFlyerProducts(flyer: Flyer): FlyerItem[] {
  const items: FlyerItem[] = []
  const slides = extractAllFlyerSlides(flyer)

  slides.forEach((slide) => {
    if (Array.isArray(slide.items)) {
      slide.items.forEach((it) => {
        if (it && it.name && !items.some((existing) => existing.name === it.name && existing.price === it.price)) {
          items.push(it)
        }
      })
    }
  })

  if (Array.isArray(flyer.items)) {
    flyer.items.forEach((it) => {
      if (it && it.name && !items.some((existing) => existing.name === it.name && existing.price === it.price)) {
        items.push(it)
      }
    })
  }

  return items
}

/** Extrair todos os textos flutuantes de todas as lâminas */
export function extractAllFloatingTexts(flyer: Flyer): string[] {
  const texts: string[] = []
  const slides = extractAllFlyerSlides(flyer)

  const pushText = (ft?: FloatingText) => {
    const clean = (ft?.text || '').replace(/\s+/g, ' ').trim()
    if (clean && !texts.includes(clean)) {
      texts.push(clean)
    }
  }

  slides.forEach((slide) => {
    if (Array.isArray(slide.floatingTexts)) {
      slide.floatingTexts.forEach(pushText)
    }
  })

  if (Array.isArray(flyer.floatingTexts)) {
    flyer.floatingTexts.forEach(pushText)
  }

  return texts
}

/** Formatar validade para texto amigável */
export function extractValidityString(raw?: any, floatingTexts: string[] = []): string {
  const parseRaw = (val: any): string => {
    if (!val) return ''
    if (typeof val !== 'string') {
      if (Array.isArray(val)) {
        const texts = val.map((item: any) => (item?.text || '').replace(/\n/g, ' ').trim()).filter(Boolean)
        return texts.join(' • ')
      }
      if (typeof val === 'object' && val?.text) {
        return String(val.text).replace(/\n/g, ' ').trim()
      }
      return String(val).trim()
    }
    const trimmed = val.trim()
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed)
        if (Array.isArray(parsed) && parsed.length > 0) {
          const texts = parsed.map((item: any) => (item?.text || '').replace(/\n/g, ' ').trim()).filter(Boolean)
          return texts.join(' • ')
        }
        if (parsed?.text) return String(parsed.text).replace(/\n/g, ' ').trim()
      } catch {}
    }
    return trimmed
  }

  const fromRaw = parseRaw(raw)
  if (fromRaw) return fromRaw

  // Tentar extrair datas dos textos flutuantes na arte (ex: "SEGUNDA - QUARTA 21/12 - 23/12")
  const datePattern =
    /(\d{1,2}\/\d{1,2}|\bsegunda\b|\bter[çc]a\b|\bquarta\b|\bquinta\b|\bsexta\b|\bs[áa]bado\b|\bdomingo\b|\bv[áa]lid|\bat[ée]\b)/i
  const dateCandidates = floatingTexts.filter((t) => datePattern.test(t) && t.length <= 80)
  if (dateCandidates.length > 0) {
    return dateCandidates.join(' • ')
  }

  return 'enquanto durarem os estoques'
}

/** Normalizar texto para comparação sem acentos */
function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/** Converter string de preço brasileira ("17,98") para número */
function parsePriceNumber(price?: string): number {
  if (!price) return Number.POSITIVE_INFINITY
  const normalized = price.replace(/[^\d.,]/g, '').replace(/\.(?=\d{3})/g, '').replace(',', '.')
  const num = Number.parseFloat(normalized)
  return Number.isFinite(num) ? num : Number.POSITIVE_INFINITY
}

/** Formatar preço no padrão brasileiro */
function formatPrice(price?: string): string {
  if (!price || !price.trim()) return 'Preço Especial'
  const clean = price.replace(/^R\$\s*/i, '').trim().replace('.', ',')
  return `R$ ${clean}`
}

/** Verificar se uma string parece nome de campanha/tema em vez de nome do supermercado */
function looksLikeCampaignOrThemeName(name: string): boolean {
  const n = normalizeText(name).trim()
  if (!n) return true
  const campaignPrefixes = [
    'segunda',
    'terca',
    'quarta',
    'quinta',
    'sexta',
    'sabado',
    'domingo',
    'oferta',
    'promocao',
    'tema',
    'encarte',
    'especial',
    'festival',
    'feirao',
    'semana',
    'fim de semana',
    'natal',
    'pascoa',
    'black',
    'hortifruti',
    'churrasco',
    'limpeza',
    'acougue',
  ]
  return campaignPrefixes.some((prefix) => n.startsWith(prefix))
}

/** Resolver o nome real do supermercado sem cair na armadilha de usar o nome do tema */
function resolveMarketName(flyer: Flyer, company?: Company | null, floatingTexts: string[] = []): string {
  const companyName = (company?.name || '').trim()
  const flyerMarket = (flyer.marketName || '').trim()
  const title = (flyer.title || '').trim()

  // 1. Se o nome da empresa logada existe e o marketName do encarte parece um tema/campanha (ex: "Quarta Flor do Vale")
  if (companyName && (!flyerMarket || looksLikeCampaignOrThemeName(flyerMarket))) {
    return companyName
  }

  // 2. Se o título do encarte cita explicitamente o nome da empresa (ex: "Natal Faros 21/12")
  if (companyName && title) {
    const firstWordCompany = normalizeText(companyName.split(/\s+/)[0] || '')
    if (firstWordCompany.length >= 3 && normalizeText(title).includes(firstWordCompany)) {
      return companyName
    }
  }

  // 3. Se existe algum texto flutuante com "Supermercado" ou "Mercado"
  const floatingMarket = floatingTexts.find((t) => /\b(supermercado|mercado|atacarejo|hipermercado)\b/i.test(t) && t.length <= 45)
  if (floatingMarket && looksLikeCampaignOrThemeName(flyerMarket)) {
    return floatingMarket
  }

  // 4. Se o título contém um nome próprio diferente do marketName suspeito (ex: "Natal Faros 21/12")
  if (looksLikeCampaignOrThemeName(flyerMarket) && title) {
    const cleanedTitle = title
      .replace(/\b(\d{1,2}\/\d{1,2}(\/\d{2,4})?)\b/g, '')
      .replace(
        /\b(natal|ano novo|reveillon|pascoa|ofertas?|encarte|promocao|semana|segunda|terca|quarta|quinta|sexta|sabado|domingo|especial|post|story|reels|carrossel|lamina|camada|\d+)\b/gi,
        ''
      )
      .replace(/[-–•|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (cleanedTitle.length >= 3 && cleanedTitle.length <= 35) {
      return /mercado/i.test(cleanedTitle) ? cleanedTitle : `${cleanedTitle} Supermercado`
    }
  }

  if (companyName) return companyName
  if (flyerMarket && !looksLikeCampaignOrThemeName(flyerMarket)) return flyerMarket
  return 'Nosso Supermercado'
}

/** Categorizar produto pelo nome */
function categorizeProduct(productName: string): string {
  const n = normalizeText(productName)
  if (/(inseticida|cera|agua sanitaria|qboa|lava louca|detergente|limpol|desinfetante|papel hig|sabao|amaciante|alvejante|esponja|vassoura|rodo|saco de lixo|multiuso|veja|ype|omo|tixan|brilhante|cloro|lustra)/.test(n)) {
    return 'Limpeza & Casa'
  }
  if (/(picanha|alcatra|contrafile|costela|acem|patinho|maminha|fraldinha|linguica|bisteca|pernil|lombo|carne|frango|coxa|peito de frango|salsicha|bacon|calabresa|hamburguer|peixe|tilapia|bacalhau)/.test(n)) {
    return 'Açougue & Carnes'
  }
  if (/(banana|maca|laranja|limao|uva|melancia|mamao|abacaxi|tomate|batata|cebola|alho|cenoura|alface|brocolis|couve|abobora|pepino|pimentao|morango|manga|pera|hortifruti)/.test(n)) {
    return 'Hortifrúti Fresquinho'
  }
  if (/(cerveja|refrigerante|coca|guarana|fanta|pepsi|suco|vinho|espumante|energetico|agua mineral|whisky|vodka|gin|chopp|skol|brahma|heineken|amstel|itaipava|antarctica)/.test(n)) {
    return 'Bebidas'
  }
  if (/(panetone|chocotone|peru|chester|tender|frutas cristalizadas|uva passa|nozes|castanha|champagne|sidra|natal)/.test(n)) {
    return 'Especial de Natal'
  }
  if (/(leite|queijo|mussarela|presunto|manteiga|margarina|requeijao|iogurte|creme de leite|leite condensado|nata)/.test(n)) {
    return 'Frios & Laticínios'
  }
  if (/(arroz|feijao|oleo|azeite|acucar|cafe|macarrao|farinha|molho|extrato|sal|biscoito|bolacha|chocolate|achocolatado|aveia|milho|ervilha|atum|sardinha|maionese|ketchup)/.test(n)) {
    return 'Mercearia'
  }
  if (/(shampoo|condicionador|sabonete|creme dental|pasta de dente|desodorante|fralda|absorvente|escova|protetor)/.test(n)) {
    return 'Higiene & Cuidados'
  }
  if (/(pao|bolo|torta|salgado|sonho|croissant|bisnaguinha|torrada)/.test(n)) {
    return 'Padaria'
  }
  return 'Ofertas da Loja'
}

/** Detectar sazonalidade/tema visual e de produtos */
function detectSeason(
  flyer: Flyer,
  theme: Theme | null | undefined,
  floatingTexts: string[],
  products: FlyerItem[],
  dominantCategories: string[]
): { season: DetectedSeason; label: string } {
  const combined = normalizeText(
    [
      flyer.title || '',
      theme?.name || '',
      flyer.marketName || '',
      flyer.featuredBannerText || '',
      ...floatingTexts,
      ...products.map((p) => p.name),
    ].join(' ')
  )

  if (/(natal|papai noel|panetone|chocotone|ceia|natalin|24\/12|25\/12|21\/12|22\/12|23\/12)/.test(combined)) {
    return { season: 'natal', label: 'Especial de Natal' }
  }
  if (/(ano novo|reveillon|virada|espumante|31\/12|01\/01)/.test(combined)) {
    return { season: 'ano_novo', label: 'Ano Novo & Réveillon' }
  }
  if (/(pascoa|ovo de pascoa|bacalhau|coelho)/.test(combined)) {
    return { season: 'pascoa', label: 'Especial de Páscoa' }
  }
  if (/(sao joao|junina|arraia|pacoca|canjica|milho verde|quentao)/.test(combined)) {
    return { season: 'junina', label: 'Festa Junina' }
  }
  if (/(black friday|esquenta black|black week)/.test(combined)) {
    return { season: 'black_friday', label: 'Black Friday' }
  }
  if (/(dia das maes|mes das maes)/.test(combined)) {
    return { season: 'dia_das_maes', label: 'Dia das Mães' }
  }
  if (/(dia dos pais|mes dos pais)/.test(combined)) {
    return { season: 'dia_dos_pais', label: 'Dia dos Pais' }
  }
  if (/(churrasco|carvao|espeto)/.test(combined)) {
    return { season: 'churrasco', label: 'Churrasco & Fim de Semana' }
  }

  // Se não houver data comemorativa, usar a categoria predominante dos produtos
  const topCat = dominantCategories[0]
  if (topCat === 'Limpeza & Casa') return { season: 'limpeza', label: 'Limpeza & Casa' }
  if (topCat === 'Hortifrúti Fresquinho') return { season: 'hortifruti', label: 'Hortifrúti' }
  if (topCat === 'Açougue & Carnes') return { season: 'acougue', label: 'Açougue & Carnes' }
  if (topCat === 'Bebidas') return { season: 'bebidas', label: 'Bebidas' }

  return { season: 'geral', label: 'Ofertas da Semana' }
}

/** Analisar todo o contexto disponível do encarte, lâminas, textos flutuantes e empresa */
export function analyzeFlyerContext(
  flyer: Flyer,
  company?: Company | null,
  theme?: Theme | null
): DetectedFlyerContext {
  const slides = extractAllFlyerSlides(flyer)
  const products = extractAllFlyerProducts(flyer)
  const floatingTexts = extractAllFloatingTexts(flyer)
  const marketName = resolveMarketName(flyer, company, floatingTexts)
  const validity = extractValidityString(flyer.validityText, floatingTexts)

  // Contar categorias predominantes
  const categoryCount = new Map<string, number>()
  products.forEach((p) => {
    const cat = categorizeProduct(p.name)
    categoryCount.set(cat, (categoryCount.get(cat) || 0) + 1)
  })
  const dominantCategories = Array.from(categoryCount.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([cat]) => cat)

  const { season, label: seasonLabel } = detectSeason(flyer, theme, floatingTexts, products, dominantCategories)

  // Detectar menção a entrega / delivery
  const rawBadge = typeof flyer.serviceBadge === 'string' && !flyer.serviceBadge.startsWith('{') ? flyer.serviceBadge : ''
  const deliverySources = [...floatingTexts, rawBadge, company?.serviceBadge || '']
  const deliveryMatch = deliverySources.find((t) => /(entreg|delivery|levamos|em casa)/i.test(t))
  const hasDelivery = Boolean(deliveryMatch)
  const deliveryText = deliveryMatch || 'Entregamos as suas compras!'

  const featuredProducts = products.filter((p) => p.isFeatured)
  const cheapestProducts = [...products]
    .filter((p) => Number.isFinite(parsePriceNumber(p.price)))
    .sort((a, b) => parsePriceNumber(a.price) - parsePriceNumber(b.price))
    .slice(0, 5)

  return {
    marketName,
    campaignTitle: (flyer.title || '').trim(),
    season,
    seasonLabel,
    validity,
    hasDelivery,
    deliveryText,
    floatingTexts,
    dominantCategories,
    products,
    featuredProducts,
    cheapestProducts,
    slidesCount: slides.length,
    whatsapp: (flyer.whatsapp || company?.whatsapp || '').trim(),
    address: (flyer.address || company?.address || '').trim(),
    businessHours: (flyer.businessHours || company?.businessHours || '').trim(),
  }
}

const CREATIVE_ANGLES = [
  {
    id: 'impacto_visual',
    label: 'Gancho de Impacto & Destaque',
    instruction:
      'Use uma abertura curta e magnética destacando o tema visual da arte e o melhor preço chamariz logo nas duas primeiras linhas.',
  },
  {
    id: 'reels_dinamico',
    label: 'Ritmo Ágil para Reels',
    instruction:
      'Escreva em ritmo dinâmico e escaneável, ideal para prender atenção no Reels/Instagram: frases curtas, energia alta, destaque dos itens mais procurados e CTA forte para salvar e compartilhar.',
  },
  {
    id: 'storytelling_cotidiano',
    label: 'Conexão & Dia a Dia',
    instruction:
      'Comece com uma cena real do dia a dia do cliente (preparar a casa, abastecer a despensa, economizar de verdade na data/campanha) antes de apresentar as ofertas.',
  },
  {
    id: 'pergunta_engajamento',
    label: 'Pergunta Interativa & Comentários',
    instruction:
      'Abra com uma pergunta direta que desperte curiosidade ou identificação imediata e termine incentivando o seguidor a comentar qual produto vai direto pro carrinho.',
  },
  {
    id: 'lista_esperta',
    label: 'Checklist de Economia',
    instruction:
      'Estruture como um checklist inteligente de compras agrupando os produtos por necessidade (ex: casa/limpeza, despensa, destaque) para o cliente salvar o post como lista.',
  },
  {
    id: 'vizinhanca_urgencia',
    label: 'Proximidade & Escassez',
    instruction:
      'Combine tom acolhedor de supermercado próximo do cliente com senso claro de prazo curto/estoque limitado e conveniência (entrega/WhatsApp se houver).',
  },
] as const

function pick<T>(arr: readonly T[], index: number, offset = 0): T {
  return arr[(Math.abs(index) + offset) % arr.length]
}

/** Formatar produtos com estilos variados conforme o índice de variação */
function formatProductsBlock(ctx: DetectedFlyerContext, variationIndex: number, format: CaptionFormat): string {
  const { products, featuredProducts, cheapestProducts } = ctx
  if (products.length === 0) {
    return '✨ Ofertas especiais selecionadas direto nas nossas prateleiras — passe na loja e confira!'
  }

  const maxItems = format === 'reels' ? 8 : 12
  const style = variationIndex % 4

  // Estilo 0: Agrupado por categoria (quando há mais de 1 categoria ou 4+ itens)
  if (style === 0 && products.length >= 4) {
    const grouped = new Map<string, FlyerItem[]>()
    products.slice(0, maxItems).forEach((p) => {
      const cat = categorizeProduct(p.name)
      const list = grouped.get(cat) || []
      list.push(p)
      grouped.set(cat, list)
    })

    const catEmoji: Record<string, string> = {
      'Limpeza & Casa': '🧼',
      'Açougue & Carnes': '🥩',
      'Hortifrúti Fresquinho': '🥬',
      Bebidas: '🥤',
      'Especial de Natal': '🎄',
      'Frios & Laticínios': '🧀',
      Mercearia: '🛒',
      'Higiene & Cuidados': '🧴',
      Padaria: '🥖',
      'Ofertas da Loja': '🏷️',
    }

    const blocks: string[] = []
    grouped.forEach((items, cat) => {
      const emoji = catEmoji[cat] || '✨'
      const lines = items.map((p) => `• ${p.name} — ${formatPrice(p.price)}`)
      blocks.push(`${emoji} ${cat.toUpperCase()}:\n${lines.join('\n')}`)
    })
    if (products.length > maxItems) {
      blocks.push(`➕ E mais ${products.length - maxItems} ofertas esperando por você na loja!`)
    }
    return blocks.join('\n\n')
  }

  // Estilo 1: Destaques mais baratos / em destaque primeiro
  if (style === 1) {
    const prioritized = [
      ...featuredProducts,
      ...cheapestProducts.filter((c) => !featuredProducts.some((f) => f.name === c.name)),
      ...products.filter(
        (p) => !featuredProducts.some((f) => f.name === p.name) && !cheapestProducts.some((c) => c.name === p.name)
      ),
    ].slice(0, maxItems)

    const lines = prioritized.map((p, idx) => `${idx < 2 ? '🔥' : '✅'} ${p.name} por apenas ${formatPrice(p.price)}`)
    if (products.length > maxItems) {
      lines.push(`✨ E tem muito mais na loja e nas próximas lâminas!`)
    }
    return `🏷️ OLHA SÓ ESSES PREÇOS:\n${lines.join('\n')}`
  }

  // Estilo 2: Checklist para salvar
  if (style === 2) {
    const lines = products.slice(0, maxItems).map((p) => `▫️ ${p.name} ➔ ${formatPrice(p.price)}`)
    if (products.length > maxItems) {
      lines.push(`▫️ ... e outras ${products.length - maxItems} promoções imperdíveis!`)
    }
    return `📝 JÁ ANOTA NA SUA LISTA:\n${lines.join('\n')}`
  }

  // Estilo 3: Direto com setas e foco em preço
  const lines = products.slice(0, maxItems).map((p) => `▸ ${p.name}: ${formatPrice(p.price)}`)
  if (products.length > maxItems) {
    lines.push(`▸ + ${products.length - maxItems} ofertas válidas na loja!`)
  }
  return `💥 DESTAQUES QUE VALEM CADA CENTAVO:\n${lines.join('\n')}`
}

/** Gerar hashtags contextuais variadas (nunca exatamente as mesmas) */
function buildContextualHashtags(ctx: DetectedFlyerContext, format: CaptionFormat, variationIndex: number): string {
  const cleanMarket = normalizeText(ctx.marketName).replace(/[^a-z0-9]/g, '')
  const marketTag = cleanMarket ? `#${cleanMarket}` : '#supermercado'

  const seasonTags: Record<DetectedSeason, string[]> = {
    natal: ['#natal', '#ofertasdenatal', '#natalchegando', '#ceiadonatal', '#promocaodenatal'],
    ano_novo: ['#anonovo', '#reveillon', '#ofertasdereveillon', '#viradadeano'],
    pascoa: ['#pascoa', '#ofertasdepascoa', '#chocolates'],
    junina: ['#festajunina', '#saojoao', '#arraia'],
    black_friday: ['#blackfriday', '#esquentablack', '#descontosimperdiveis'],
    dia_das_maes: ['#diadasmaes', '#especialmaes'],
    dia_dos_pais: ['#diadospais', '#especialpais'],
    churrasco: ['#churrasco', '#fimdesemana', '#churrascoemcasa'],
    hortifruti: ['#hortifruti', '#frutaseverduras', '#feira'],
    limpeza: ['#limpeza', '#casalimpa', '#produtosdelimpeza', '#faxina'],
    acougue: ['#acougue', '#carnesfrescas', '#qualidade'],
    bebidas: ['#bebidas', '#gelada', '#ofertasdebebidas'],
    geral: ['#ofertasdasemana', '#economiadomestica', '#carrinhocheio'],
  }

  const formatTags: Record<CaptionFormat, string[]> = {
    reels: ['#reelsinstagram', '#reelsbrasil', '#ofertasnoreels', '#dicasdeeconomia'],
    carrossel: ['#carrossel', '#ofertasdasemana', '#encarte'],
    post: ['#ofertasdodia', '#promocaosupermercado', '#precobaixo'],
  }

  const extraPool = [
    '#supermercado',
    '#precobaixo',
    '#promocao',
    '#economiadeverdade',
    '#comprasdomes',
    '#descontos',
    '#mercadolocal',
    '#ofertasimperdiveis',
    '#economizar',
    '#qualidadeeprecobaixo',
  ]

  const rotatedExtras = [
    ...extraPool.slice(variationIndex % extraPool.length),
    ...extraPool.slice(0, variationIndex % extraPool.length),
  ].slice(0, 5)

  const tags = Array.from(
    new Set([marketTag, ...(seasonTags[ctx.season] || []).slice(0, 3), ...(formatTags[format] || []).slice(0, 2), ...rotatedExtras])
  )

  return tags.slice(0, 11).join(' ')
}

/** Gerador de Legenda Estratégica Local (Contexto Profundo + 6+ Variações Reais sem Repetição) */
export function generateSmartLocalCaption({
  flyer,
  company,
  theme,
  tone = 'promocional',
  format = 'reels',
  extraInstructions,
  variationIndex = 0,
}: GenerateCaptionOptions): CaptionGenerationResult {
  const ctx = analyzeFlyerContext(flyer, company, theme)
  const angle = CREATIVE_ANGLES[variationIndex % CREATIVE_ANGLES.length]
  const market = ctx.marketName
  const marketUpper = market.toUpperCase()
  const cheapest = ctx.cheapestProducts[0]
  const cheapestMention = cheapest ? `${cheapest.name} por ${formatPrice(cheapest.price)}` : 'preços lá embaixo'
  const topCategory = ctx.dominantCategories[0] || 'ofertas especiais'

  // 1. Hooks temáticos + por tom (várias opções reais que rodam a cada clique!)
  const seasonHooks: Partial<Record<DetectedSeason, string[]>> = {
    natal: [
      `🎄 O NATAL JÁ COMEÇOU COM ECONOMIA DE VERDADE EM ${marketUpper}! ✨`,
      `🎅 CLIMA DE NATAL E CARRINHO CHEIO! Olha o que preparamos em ${market} 👇`,
      `🎁 PRESENTE PRO SEU BOLSO NESTE NATAL! ${cheapestMention} e muito mais!`,
      `✨ PREPARANDO A CASA PRO NATAL? Dá uma olhada nessas ofertas de ${market}! 🎄`,
      `🎄 NATAL SEM PESAR NO BOLSO É AQUI! Confira a seleção especial de ${market} 💥`,
      `🎅 JÁ FEZ A LISTA DE NATAL? Para tudo e salva essas ofertas de ${market}! 👇`,
    ],
    limpeza: [
      `🧼 CASA LIMPA, CHEIROSA E BOLSO FELIZ! Olha os preços de ${market} ✨`,
      `✨ HORA DA FAXINA ECONOMIZANDO MUITO! Tem ${cheapestMention} em ${market} 👇`,
      `🏠 RENOVE OS PRODUTOS DE LIMPEZA SEM GASTAR MUITO! Confira ${market} 💥`,
      `🫧 QUEM AMA CASA BRILHANDO E PREÇO BAIXO? Vem ver essas ofertas de ${market}!`,
    ],
    churrasco: [
      `🔥 CHURRASCO GARANTIDO COM PREÇO BAIXO EM ${marketUpper}! 🥩🍻`,
      `🥩 O FIM DE SEMANA PEDE BRASA ACESA E ECONOMIA! Olha o que tem em ${market} 👇`,
      `🍻 REÚNA A GALERA SEM PESAR NO BOLSO! Ofertas especiais de ${market} 🔥`,
    ],
    hortifruti: [
      `🥬 FRESCOR QUE VOCÊ SENTE E PREÇO QUE VOCÊ AMA EM ${marketUpper}! 🍎`,
      `🍅 HORTIFRÚTI SELECIONADO E BARATO DE VERDADE! Confira hoje em ${market} 👇`,
    ],
  }

  const toneHooks: Record<CaptionTone, string[]> = {
    promocional: [
      `🚨 ALERTA DE ECONOMIA! Olha o que acabou de entrar em oferta em ${market}! 💥`,
      `🔥 PREÇO BAIXO DE VERDADE: ${cheapestMention} e várias outras ofertas em ${market}!`,
      `💥 QUEIMA DE PREÇOS EM ${marketUpper}! Salve agora antes que acabe 👇`,
      `⚡ PASSOU RÁPIDO? VOLTA AQUI! Tem oferta imperdível em ${market} esperando por você!`,
      `🏷️ ENCHA O CARRINHO PAGANDO MENOS! Confira os destaques de ${market} 🛒`,
      `🎯 ACERTAMOS EM CHEIO NO PREÇO! Veja o que separamos hoje em ${market} 👇`,
    ],
    familia: [
      `🛒 CUIDAR DA CASA E DO SEU BOLSO FICA MAIS FÁCIL EM ${marketUpper}! ❤️`,
      `🏡 COMPRAS DA SEMANA COM QUALIDADE E ECONOMIA REAL! Vem conferir ${market} 👇`,
      `💛 TUDO O QUE SUA FAMÍLIA PRECISA COM PREÇOS QUE CABEM NO ORÇAMENTO!`,
      `👨‍👩‍👧‍👦 DESPENSA CHEIA E ZERO SUSTO NO CAIXA! Veja as ofertas de ${market} ✨`,
      `🛍️ QUALIDADE TODO DIA E PREÇO JUSTO DE VERDADE! Confira nossa seleção 👇`,
      `❤️ FAZER COMPRAS EM ${marketUpper} É ECONOMIZAR EM CADA ITEM!`,
    ],
    fim_de_semana: [
      `🍻 FIM DE SEMANA CHEGANDO COM OFERTAS IMPERDÍVEIS EM ${marketUpper}! 🔥`,
      `🎉 PREPARA A REUNIÃO COM A FAMÍLIA E OS AMIGOS! Olha os preços de ${market} 👇`,
      `🥩 DESCANSO, MESA FARTA E ECONOMIA! Confira os destaques de ${market} ✨`,
      `🔥 TUDO PRONTO PRO SEU FIM DE SEMANA RENDER MUITO MAIS! Veja aqui 👇`,
      `🥂 CELEBRE SEM GASTAR DEMAIS! Ofertas especiais esperando por você em ${market}!`,
      `🍗 O FIM DE SEMANA FICA MELHOR QUANDO O PREÇO É BAIXO ASSIM! 👇`,
    ],
    direto: [
      `📢 OFERTAS ATUALIZADAS EM ${marketUpper} — CONFIRA OS PREÇOS! 🏷️`,
      `⚡ DIRETO AO PONTO: ${cheapestMention} e mais ${Math.max(ctx.products.length - 1, 1)} ofertas!`,
      `🏷️ TABELA DE OFERTAS LIBERADA EM ${marketUpper}! Veja os valores abaixo 👇`,
      `📌 SALVE ESTES PREÇOS! Seleção especial de ${topCategory} em ${market}:`,
      `✅ QUALIDADE + PREÇO BAIXO SEM ENROLAÇÃO! Confira em ${market} 👇`,
      `🛒 RESUMO DAS MELHORES OFERTAS DE HOJE EM ${marketUpper}:`,
    ],
  }

  // Alternar entre hook temático (quando houver tema específico) e hook do tom selecionado
  const themedPool = seasonHooks[ctx.season]
  const hook =
    themedPool && variationIndex % 2 === 0
      ? pick(themedPool, Math.floor(variationIndex / 2))
      : pick(toneHooks[tone], variationIndex)

  // 2. Intros variadas conforme formato (Reels vs Carrossel vs Post) e contexto
  const formatAction =
    format === 'reels'
      ? pick(
          [
            'Assista até o final e já salva esse Reels pra não perder nenhum preço! 🎬📌',
            'Dá o play, confere cada detalhe e já envia pra quem faz as compras com você! 🎬📲',
            'Em poucos segundos você vê como economizar de verdade nesta semana! 👀👇',
            'Salva esse vídeo agora pra consultar na hora de passar aqui na loja! 📌🛒',
          ],
          variationIndex
        )
      : format === 'carrossel' && ctx.slidesCount > 1
        ? pick(
            [
              `Arraste para o lado e confira todas as ${ctx.slidesCount} lâminas recheadas de ofertas! 👉🛒`,
              `São ${ctx.slidesCount} telas de economia esperando por você — deslize pro lado! 👉✨`,
              'Passa o dedo pro lado pra ver cada oferta antes de vir pra loja! 👉🏷️',
            ],
            variationIndex
          )
        : pick(
            [
              'Selecionamos os itens que mais fazem diferença na sua rotina com preços especiais! 🛒✨',
              'É a chance perfeita para abastecer a casa com marcas de confiança pagando bem menos! 👇',
              'Confira os destaques que acabaram de sair do forno e aproveite! 🔥',
            ],
            variationIndex
          )

  const seasonIntroNote: Partial<Record<DetectedSeason, string[]>> = {
    natal: [
      'A época mais especial do ano pede casa pronta, mesa farta e muita economia no carrinho.',
      'Deixe tudo pronto para as festas de fim de ano sem estourar o orçamento!',
      'Separamos produtos essenciais para deixar sua casa e suas compras de Natal em dia.',
    ],
    limpeza: [
      'Produtos de limpeza das marcas que você já confia com aquele precinho que faz diferença no mês.',
      'Aproveite para repor todo o estoque de limpeza da casa gastando bem menos!',
    ],
    churrasco: [
      'Tudo o que você precisa para caprichar no encontro com a família e os amigos.',
    ],
  }

  const introLead = seasonIntroNote[ctx.season] ? `${pick(seasonIntroNote[ctx.season]!, variationIndex)} ` : ''
  const intro = `${introLead}${formatAction}`

  // 3. Bloco de produtos (com 4 estilos visuais que alternam a cada regeneração)
  const productsBlock = formatProductsBlock(ctx, variationIndex, format)

  // 4. Validade & Urgência (usando a data real detectada da arte/textos flutuantes!)
  const validityBlock = pick(
    [
      `⏰ VÁLIDO: ${ctx.validity} (ou enquanto durarem os estoques).`,
      `📅 ANOTE AS DATAS: Ofertas válidas ${ctx.validity}. Corra para garantir antes que acabe!`,
      `⏳ NÃO DEIXE PRA DEPOIS: Promoções válidas ${ctx.validity} — estoque limitado!`,
      `🗓️ PERÍODO DA CAMPANHA: ${ctx.validity}. Aproveite enquanto tem nas prateleiras!`,
    ],
    variationIndex
  )

  // 5. Bloco de Entrega / Conveniência (se detectado na arte ou empresa!)
  const deliveryLine = ctx.hasDelivery
    ? `🛵 ${ctx.deliveryText} Receba tudo no conforto da sua casa!`
    : ''

  // 6. CTA + Pergunta de Engajamento (variados)
  const engagementCta = pick(
    [
      '💬 Comenta aqui embaixo qual desses produtos já vai direto pro seu carrinho! 👇',
      '👥 Marca aquela pessoa que adora economizar e não pode perder esses preços!',
      format === 'reels'
        ? '📌 Salva esse Reels agora e envia no grupo da família!'
        : '📌 Salve este post para usar como lista de compras e compartilhe com a família!',
      '📲 Compartilha com quem divide as compras do mês com você!',
      '👇 Qual oferta chamou mais a sua atenção? Conta pra gente nos comentários!',
    ],
    variationIndex
  )

  const contactLines: string[] = []
  if (deliveryLine) contactLines.push(deliveryLine)
  if (ctx.whatsapp) contactLines.push(`💬 Peça pelo WhatsApp: ${ctx.whatsapp}`)
  if (ctx.address) contactLines.push(`📍 Endereço: ${ctx.address}`)
  if (ctx.businessHours) contactLines.push(`🕒 Horário: ${ctx.businessHours}`)

  const extraNote =
    extraInstructions && extraInstructions.trim()
      ? `\n💡 ${extraInstructions.trim()}\n`
      : ''

  const hashtags = buildContextualHashtags(ctx, format, variationIndex)

  const sections = [
    hook,
    intro,
    productsBlock,
    validityBlock,
    contactLines.length > 0 ? contactLines.join('\n') : '',
    extraNote.trim(),
    engagementCta,
    `.\n.\n.\n${hashtags}`,
  ].filter(Boolean)

  return {
    caption: sections.join('\n\n'),
    source: 'local-smart',
    detectedContext: ctx,
    variationLabel: angle.label,
  }
}

/** Gerar legenda com Gemini Vision (interpretando a imagem real da arte) ou Motor Estratégico Local */
export async function generateFlyerCaption(options: GenerateCaptionOptions): Promise<CaptionGenerationResult> {
  const apiKey = options.apiKey || (typeof window !== 'undefined' ? localStorage.getItem('GEMINI_API_KEY') : null)
  const format = options.format || 'reels'
  const tone = options.tone || 'promocional'
  const variationIndex = options.variationIndex ?? 0
  const ctx = analyzeFlyerContext(options.flyer, options.company, options.theme)
  const angle = CREATIVE_ANGLES[variationIndex % CREATIVE_ANGLES.length]

  if (apiKey && apiKey.trim()) {
    const formatDescription =
      format === 'reels'
        ? 'REELS do Instagram (vídeo curto — precisa de gancho super chamativo na 1ª linha, texto dinâmico, fácil de ler no celular e CTA para salvar/compartilhar o Reels)'
        : format === 'carrossel'
          ? `CARROSSEL do Instagram (${ctx.slidesCount} lâminas — convide o leitor a arrastar para o lado)`
          : 'POST de Feed do Instagram'

    const toneDescription: Record<CaptionTone, string> = {
      promocional: 'Urgência & Ofertas (foco em preço baixo, oportunidade imperdível e escassez)',
      familia: 'Economia da Família (caloroso, acolhedor, compras do mês com qualidade)',
      fim_de_semana: 'Fim de Semana & Churrasco (festivo, descontraído, reunir amigos e família)',
      direto: 'Direto & Rápido (objetivo, limpo, foco total nos produtos e preços)',
    }

    const prompt = `
Você é um especialista sênior em Marketing Digital e Copywriting para Supermercados no Instagram (Reels, Carrossel e Feed).

TAREFA:
Analise ATENTAMENTE A IMAGEM DO ENCARTE ANEXADA (se presente) e os dados abaixo para criar uma LEGENDA ORIGINAL, PERSUASIVA E NATURAL em português do Brasil para ${formatDescription}.

REGRAS CRÍTICAS DE INTERPRETAÇÃO DA IMAGEM:
1. A IMAGEM TEM PRIORIDADE ABSOLUTA sobre qualquer campo de texto antigo! Leia diretamente da imagem:
   - O NOME REAL DO SUPERMERCADO exibido no cabeçalho/logo da arte (ex: se a imagem diz "Faros Supermercado", use "Faros Supermercado", mesmo que algum metadado tenha outro nome).
   - O TEMA VISUAL / DATA COMEMORATIVA da arte (ex: Natal, Papai Noel, Páscoa, Churrasco, Hortifrúti, Limpeza, São João, Black Friday). Incorpore esse clima na legenda!
   - FAIXAS, SELOS E DATAS na imagem (ex: "SEGUNDA - QUARTA 21/12 - 23/12", "Entregamos as suas compras!", "Oferta Relâmpago").
   - OS PRODUTOS, MARCAS E PREÇOS visíveis na imagem, combinados com a lista completa de ofertas de todas as lâminas abaixo.
2. NÃO invente preços, endereços ou telefones que não estejam na imagem nem nos dados abaixo.

ÂNGULO CRIATIVO DESTA GERAÇÃO (OBRIGATÓRIO SEGUIR):
- Estilo: ${angle.label}
- Diretriz: ${angle.instruction}
- Tom solicitado: ${toneDescription[tone]}
- Instrução adicional do usuário: ${options.extraInstructions?.trim() || 'Nenhuma'}

${
  options.previousCaption && options.previousCaption.trim()
    ? `REGRA ANTI-REPETIÇÃO (MUITO IMPORTANTE):
O usuário clicou em "Regenerar Legenda" porque quer uma VERSÃO TOTALMENTE DIFERENTE da anterior.
NÃO repita a mesma frase de abertura, NÃO use os mesmos emojis iniciais e NÃO copie a mesma estrutura da legenda anterior abaixo:
---
${options.previousCaption.slice(0, 900)}
---`
    : ''
}

DADOS COMPLEMENTARES DO SISTEMA (use como apoio para todas as lâminas do encarte):
- Título do encarte: ${ctx.campaignTitle || 'Não informado'}
- Empresa cadastrada: ${ctx.marketName}
- Validade detectada: ${ctx.validity}
- Textos da arte: ${ctx.floatingTexts.join(' | ') || 'Nenhum'}
- Total de lâminas: ${ctx.slidesCount}
- WhatsApp: ${ctx.whatsapp || 'Não informado'}
- Endereço: ${ctx.address || 'Não informado'}
- Horário: ${ctx.businessHours || 'Não informado'}
- Produtos cadastrados em todas as lâminas:
${ctx.products.map((p) => `- ${p.name}: ${formatPrice(p.price)}`).join('\n') || '- Consulte os produtos diretamente na imagem'}

FORMATO DE SAÍDA:
- Escreva uma legenda pronta para copiar e colar no Instagram, bem espaçada para leitura no celular.
- Inclua: 1) Gancho forte na 1ª linha, 2) Abertura conectada ao tema visual da imagem, 3) Principais ofertas organizadas com preços destacados, 4) Validade/urgência e entrega (se houver), 5) CTA de engajamento (salvar, comentar, compartilhar ou chamar no WhatsApp), 6) 8 a 12 hashtags relevantes (incluindo o nome do mercado, o tema visual e o formato).
- Responda APENAS com o texto final da legenda, sem explicações, sem aspas externas e sem comentários.
`.trim()

    const parts: any[] = []
    if (options.imageBase64) {
      parts.push({
        inline_data: {
          mime_type: 'image/jpeg',
          data: options.imageBase64,
        },
      })
    }
    parts.push({ text: prompt })

    // Tentar modelos modernos em cascata (evita falha silenciosa por modelo descontinuado)
    const models = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash']

    for (const model of models) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey.trim())}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts }],
              generationConfig: {
                temperature: 0.92,
                topP: 0.95,
                maxOutputTokens: 1400,
              },
            }),
          }
        )

        if (response.ok) {
          const data = await response.json()
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text
          if (text && text.trim()) {
            return {
              caption: text.trim(),
              source: options.imageBase64 ? 'gemini-vision' : 'gemini-text',
              detectedContext: ctx,
              variationLabel: angle.label,
            }
          }
        } else {
          console.warn(`Modelo ${model} retornou status ${response.status}, tentando próximo...`)
        }
      } catch (err) {
        console.warn(`Falha ao chamar ${model}:`, err)
      }
    }
  }

  // Fallback Estratégico Local (interpreta contexto, tema, categorias, textos da arte e varia a cada clique)
  return generateSmartLocalCaption(options)
}
