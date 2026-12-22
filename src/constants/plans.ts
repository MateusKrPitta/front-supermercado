export type PlanTierId = 'basico' | 'profissional' | 'premium' | 'teste'

export interface PlanFeatures {
  allowStory: boolean
  allowAiBgRemoval: boolean
  allowCoverStudio: boolean
  allowBatchImport: boolean
  allowPdfExport: boolean
  allowPublicLink: boolean
  allowAiCaption: boolean
}

export interface PlanConfig {
  id: PlanTierId
  name: string
  tagline: string
  priceMonthly: number
  popular?: boolean
  maxFlyersPerWeek: number | null
  maxOwnProducts: number | null
  maxBranches: number
  features: PlanFeatures
  highlights: string[]
}

export const PLAN_CATALOG: Record<PlanTierId, PlanConfig> = {
  teste: {
    id: 'teste',
    name: 'Teste',
    tagline: 'Avaliação gratuita de 7 dias',
    priceMonthly: 0,
    maxFlyersPerWeek: 5,
    maxOwnProducts: 50,
    maxBranches: 1,
    features: {
      allowStory: true,
      allowAiBgRemoval: true,
      allowCoverStudio: true,
      allowBatchImport: true,
      allowPdfExport: true,
      allowPublicLink: true,
      allowAiCaption: true,
    },
    highlights: [
      'Até 5 encartes durante a semana de teste',
      'Acesso completo aos recursos Profissionais',
      'Catálogo Global de Produtos liberado',
    ],
  },
  basico: {
    id: 'basico',
    name: 'Básico',
    tagline: 'Ideal para mercadinhos de bairro',
    priceMonthly: 97,
    maxFlyersPerWeek: 3,
    maxOwnProducts: 100,
    maxBranches: 1,
    features: {
      allowStory: false,
      allowAiBgRemoval: false,
      allowCoverStudio: false,
      allowBatchImport: false,
      allowPdfExport: false,
      allowPublicLink: false,
      allowAiCaption: false,
    },
    highlights: [
      'Até 3 encartes por semana (12/mês)',
      'Formato Post (1080×1350) em PNG',
      'Catálogo Global + até 100 produtos próprios',
      'Estúdio de Fotos (recorte + fundo claro)',
      'Temas prontos do sistema',
    ],
  },
  profissional: {
    id: 'profissional',
    name: 'Profissional',
    tagline: 'Mais vendido para supermercados ativos',
    priceMonthly: 197,
    popular: true,
    maxFlyersPerWeek: 10,
    maxOwnProducts: 500,
    maxBranches: 1,
    features: {
      allowStory: true,
      allowAiBgRemoval: true,
      allowCoverStudio: true,
      allowBatchImport: true,
      allowPdfExport: true,
      allowPublicLink: true,
      allowAiCaption: true,
    },
    highlights: [
      'Até 10 encartes por semana (40/mês)',
      'Post + Story + Conversão Inteligente',
      'Remover Fundo com IA + Estúdio de Capas',
      'Exportação PDF (A4) p/ impressão',
      'Link Público + QR Code + WhatsApp',
      'Gerador de Legendas + Importação em lote',
    ],
  },
  premium: {
    id: 'premium',
    name: 'Premium',
    tagline: 'Para mercados grandes e redes',
    priceMonthly: 347,
    maxFlyersPerWeek: null,
    maxOwnProducts: null,
    maxBranches: 3,
    features: {
      allowStory: true,
      allowAiBgRemoval: true,
      allowCoverStudio: true,
      allowBatchImport: true,
      allowPdfExport: true,
      allowPublicLink: true,
      allowAiCaption: true,
    },
    highlights: [
      'Encartes e Carrosséis ilimitados',
      'Produtos próprios ilimitados',
      'Todos os recursos de IA, PDF e QR Code',
      'Até 3 filiais + suporte VIP prioritário',
    ],
  },
}

export const COMMERCIAL_PLANS: PlanConfig[] = [
  PLAN_CATALOG.basico,
  PLAN_CATALOG.profissional,
  PLAN_CATALOG.premium,
]

export function normalizePlanId(planName?: string | null): PlanTierId {
  const normalized = (planName || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

  if (normalized === 'basico' || normalized === 'basic') return 'basico'
  if (normalized === 'premium' || normalized === 'rede' || normalized === 'ilimitado') {
    return 'premium'
  }
  if (normalized === 'teste' || normalized === 'trial') return 'teste'
  return 'profissional'
}

export function getPlanConfig(planName?: string | null): PlanConfig {
  return PLAN_CATALOG[normalizePlanId(planName)]
}
