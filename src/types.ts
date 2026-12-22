export interface Product {
  id: number
  companyId?: number | null
  name: string
  category: string
  imageUrl: string
  unit: string
  createdAt?: string
}

export interface PaginationMeta {
  total: number
  perPage: number
  currentPage: number
  lastPage: number
  firstPage?: number
  firstPageUrl?: string
  lastPageUrl?: string
  nextPageUrl?: string | null
  previousPageUrl?: string | null
}

export interface PaginatedResponse<T> {
  meta: PaginationMeta
  data: T[]
}

export interface Theme {
  id: number
  companyId?: number | null
  name: string
  backgroundImage?: string | null
  headerImage?: string | null
  primaryColor: string
  secondaryColor: string
  badgeColor: string
  isDefault?: boolean
}

export interface FlyerItem {
  id?: string | number
  productId?: number
  name: string
  imageUrl: string
  price: string
  isFeatured?: boolean
  featuredBannerText?: string
  featuredBgColor?: string
  duplicateImage?: boolean
  imageScale?: number
  titleScale?: number
  cardHeightDelta?: number
  cardLayout?: 'horizontal' | 'vertical'
}

export interface FloatingText {
  id: string
  text: string
  fontFamily?: string
  x: number // Posição horizontal no canvas 1080px (centro)
  y: number // Posição vertical no canvas
  fontSize: number // Tamanho da fonte em px
  color?: string
  backgroundColor?: string // Cor de fundo opcional atrás de cada linha do texto (ex: "#161b6d")
  highlightText?: string // Palavra ou trecho destacado dentro do texto (ex: "06/12/2026")
  highlightColor?: string // Cor do trecho destacado
  highlightItalic?: boolean // Itálico apenas no trecho destacado
  highlightScale?: number // Escala relativa do trecho destacado (ex: 1.0 a 1.35)
  strokeColor?: string // Cor do contorno do texto
  strokeWidth?: number // Espessura do contorno em px (0 = sem contorno)
  lineHeight?: number // Espaçamento entre linhas (ex: 0.95 a 1.4)
  curvature?: number // Curvatura em arco (-60 a +60, 0 = reto)
  hasShadow?: boolean // Sombra ativa ou desativada
  isBold?: boolean // Negrito (padrão true)
  isItalic?: boolean // Itálico (padrão false)
}

export type GridFormat = 'auto' | '2x1' | '2x2' | '2x3' | '3x2' | '3x3' | '2x4' | '4x3' | '2x1_center' | '3_2_2' | 'custom'
export type ProductCardStyle = 'card' | 'none'
export type CanvasBgType = 'image' | 'color'

export type FeaturedCardSize = '1x1' | '1x2' | '1x3' | '2x1' | '2x2' | '2x3' | '2_cards'
export type FeaturedPriceLayout = 'side' | 'center' | 'split_left' | 'split_right'

export interface Flyer {
  id?: number
  title: string
  format: 'POST_1080x1350' | 'STORY_1080x1920'
  themeId?: number | null
  marketName: string
  validityText: string
  serviceBadge: string
  hasFeaturedCard?: boolean
  featuredCardSize?: FeaturedCardSize
  featuredPosition?: 'left' | 'right'
  featuredTemplateType?: 'template_3d' | 'custom'
  featuredTemplateImage?: string
  featuredProductScale?: number
  featuredDuplicateImage?: boolean
  regularProductScale?: number
  featuredPriceLayout?: FeaturedPriceLayout
  featuredPriceScale?: number
  featuredBannerText?: string
  featuredBgColor?: string
  featuredTitleFontSize?: number
  gridFormat?: GridFormat
  gridCols?: number
  gridRows?: number
  gridAlignment?: 'center' | 'left'
  cardWidth?: number
  cardHeight?: number
  cardsTopOffset?: number
  productCardStyle?: ProductCardStyle
  cardBgColor?: string
  bgType?: CanvasBgType
  canvasBgColor?: string
  canvasBorderColor?: string
  canvasBorderWidth?: number
  priceTagBgColor?: string
  priceTagTextColor?: string
  productTitleColor?: string
  productTitleFontSize?: number
  customBackground?: string | null
  customHeaderImage?: string | null
  whatsapp: string
  businessHours: string
  address: string
  items: FlyerItem[]
  floatingTexts?: FloatingText[]
  isGroup?: boolean
  slides?: Flyer[]
  publicSlug?: string | null
  isPublic?: boolean
  createdAt?: string
  updatedAt?: string
}

export interface FlyerSummary {
  id: number
  title: string
  format: 'POST_1080x1350' | 'STORY_1080x1920'
  themeId?: number | null
  marketName?: string | null
  validityText?: string | null
  itemsCount: number
  isGroup: boolean
  totalSlides: number
  hasFeaturedCard?: boolean
  featuredCardSize?: string
  publicSlug?: string | null
  isPublic?: boolean
  createdAt?: string
  updatedAt?: string
}

export interface AuthUser {
  id: number
  fullName: string | null
  email: string
  role: 'admin' | 'company'
  companyId: number | null
  isActive: boolean
  initials: string
  createdAt?: string
  updatedAt?: string
}

export interface PlanFeatures {
  allowStory: boolean
  allowAiBgRemoval: boolean
  allowCoverStudio: boolean
  allowBatchImport: boolean
  allowPdfExport: boolean
  allowPublicLink: boolean
  allowAiCaption: boolean
}

export interface CompanyPlanConfig {
  id: 'basico' | 'profissional' | 'premium' | 'teste'
  name: string
  priceMonthly: number
  maxFlyersPerWeek: number | null
  maxOwnProducts: number | null
  maxBranches: number
  features: PlanFeatures
}

export interface Company {
  id: number
  name: string
  document?: string | null
  logoUrl?: string | null
  whatsapp?: string | null
  address?: string | null
  businessHours?: string | null
  serviceBadge?: string | null
  isActive: boolean
  planName?: string | null
  planConfig?: CompanyPlanConfig
  expiresAt?: string | null
  maxFlyers?: number | null
  isExpired?: boolean
  createdAt?: string
  updatedAt?: string
}

export interface AdminCompanyItem extends Company {
  primaryUser: AuthUser | null
  counts?: {
    flyers: number
    products: number
    themes: number
  }
}

export interface AdminDashboardResponse {
  stats: {
    totalCompanies: number
    activeCompanies: number
    inactiveCompanies: number
    expiredCompanies?: number
    totalFlyers: number
    totalProducts: number
    totalThemes: number
  }
  recentCompanies: Company[]
}

export interface AuthSessionResponse {
  token: string
  user: AuthUser
  company: Company | null
}
