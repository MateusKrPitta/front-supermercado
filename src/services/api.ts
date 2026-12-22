import axios from 'axios'
import type {
  Product,
  Theme,
  Flyer,
  FlyerSummary,
  PaginatedResponse,
  AuthSessionResponse,
  AuthUser,
  Company,
  AdminCompanyItem,
  AdminDashboardResponse,
} from '../types'

export const AUTH_TOKEN_KEY = 'superofertas_auth_token'

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY)
  } catch {
    return null
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token)
    } else {
      localStorage.removeItem(AUTH_TOKEN_KEY)
    }
  } catch {}
}

export const API_ORIGIN = (
  import.meta.env.VITE_API_URL || 'http://localhost:3333'
).replace(/\/+$/, '')

export function resolveAssetUrl(url?: string | null): string {
  if (!url) return ''
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('blob:')) {
    return url
  }
  return `${API_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`
}

export const api = axios.create({
  baseURL: `${API_ORIGIN}/api`,
  timeout: 30000,
})

api.interceptors.request.use((config) => {
  const token = getStoredToken()
  if (token) {
    config.headers = config.headers || {}
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    const url = String(error?.config?.url || '')
    if (status === 401 && !url.includes('/auth/login')) {
      setStoredToken(null)
      window.dispatchEvent(new CustomEvent('superofertas:unauthorized'))
    }
    return Promise.reject(error)
  }
)

export const authService = {
  login: (email: string, password: string) =>
    api.post<AuthSessionResponse>('/auth/login', { email, password }).then((res) => res.data),
  me: () =>
    api.get<{ user: AuthUser; company: Company | null }>('/auth/me').then((res) => res.data),
  logout: () => api.post('/auth/logout').then((res) => res.data),
}

export const profileService = {
  get: () =>
    api
      .get<{
        user: AuthUser
        company: Company | null
        usage?: { flyersLast7Days: number; totalFlyers: number; ownProducts: number } | null
      }>('/profile')
      .then((res) => res.data),
  update: (data: {
    fullName?: string
    email?: string
    company?: Partial<Company>
  }) =>
    api
      .put<{ message: string; user: AuthUser; company: Company | null }>('/profile', data)
      .then((res) => res.data),
  updatePassword: (currentPassword: string, newPassword: string) =>
    api
      .put<{ message: string }>('/profile/password', { currentPassword, newPassword })
      .then((res) => res.data),
}

export const adminService = {
  getDashboard: () =>
    api.get<AdminDashboardResponse>('/admin/dashboard').then((res) => res.data),
  getCompanies: (params?: {
    page?: number
    limit?: number
    q?: string
    status?: 'all' | 'active' | 'inactive'
  }) =>
    api
      .get<PaginatedResponse<AdminCompanyItem>>('/admin/companies', { params })
      .then((res) => res.data),
  createCompany: (data: {
    name: string
    ownerName?: string
    email: string
    password: string
    document?: string
    whatsapp?: string
    address?: string
    businessHours?: string
    serviceBadge?: string
    logoUrl?: string | null
    isActive?: boolean
    planName?: string
    expiresAt?: string | null
    maxFlyers?: number | null
  }) => api.post<AdminCompanyItem>('/admin/companies', data).then((res) => res.data),
  updateCompany: (
    id: number,
    data: {
      name?: string
      ownerName?: string
      email?: string
      document?: string | null
      whatsapp?: string | null
      address?: string | null
      businessHours?: string | null
      serviceBadge?: string | null
      logoUrl?: string | null
      isActive?: boolean
      planName?: string
      expiresAt?: string | null
      maxFlyers?: number | null
    }
  ) => api.put<AdminCompanyItem>(`/admin/companies/${id}`, data).then((res) => res.data),
  resetCompanyPassword: (id: number, password: string) =>
    api
      .post<{ message: string }>(`/admin/companies/${id}/reset-password`, { password })
      .then((res) => res.data),
  deleteCompany: (id: number) =>
    api.delete<{ message: string }>(`/admin/companies/${id}`).then((res) => res.data),
}

export const productService = {
  getAll: (q?: string, category?: string, scope?: 'all' | 'mine' | 'global') =>
    api
      .get<Product[] | PaginatedResponse<Product>>('/products', {
        params: { all: '1', q, category, scope },
      })
      .then((res) => (Array.isArray(res.data) ? res.data : res.data?.data || [])),
  getPaginated: (
    params: { page?: number; limit?: number; q?: string; category?: string; scope?: 'all' | 'mine' | 'global' },
    signal?: AbortSignal
  ) =>
    api.get<PaginatedResponse<Product>>('/products', { params, signal }).then((res) => res.data),
  create: (data: Partial<Product>) =>
    api.post<Product>('/products', data).then((res) => res.data),
  update: (id: number, data: Partial<Product>) =>
    api.put<Product>(`/products/${id}`, data).then((res) => res.data),
  delete: (id: number) =>
    api.delete(`/products/${id}`).then((res) => res.data),
}

export const themeService = {
  getAll: () =>
    api
      .get<Theme[] | PaginatedResponse<Theme>>('/themes', { params: { all: '1' } })
      .then((res) => (Array.isArray(res.data) ? res.data : res.data?.data || [])),
  getPaginated: (
    params: { page?: number; limit?: number; q?: string },
    signal?: AbortSignal
  ) =>
    api.get<PaginatedResponse<Theme>>('/themes', { params, signal }).then((res) => res.data),
  create: (data: Partial<Theme>) =>
    api.post<Theme>('/themes', data).then((res) => res.data),
  update: (id: number, data: Partial<Theme>) =>
    api.put<Theme>(`/themes/${id}`, data).then((res) => res.data),
  delete: (id: number) =>
    api.delete(`/themes/${id}`).then((res) => res.data),
}

export const flyerService = {
  getAll: () =>
    api
      .get<Flyer[] | PaginatedResponse<Flyer>>('/flyers', { params: { all: '1', full: '1' } })
      .then((res) => (Array.isArray(res.data) ? res.data : res.data?.data || [])),
  getSummaryList: (q?: string) =>
    api
      .get<FlyerSummary[] | PaginatedResponse<FlyerSummary>>('/flyers', {
        params: { all: '1', summary: '1', q: q || undefined },
      })
      .then((res) => (Array.isArray(res.data) ? res.data : res.data?.data || [])),
  getPaginated: (
    params: { page?: number; limit?: number; q?: string; sort?: string; summary?: string },
    signal?: AbortSignal
  ) =>
    api
      .get<PaginatedResponse<FlyerSummary>>('/flyers', {
        params: { summary: '1', ...params },
        signal,
      })
      .then((res) => res.data),
  getLatest: () =>
    api
      .get<PaginatedResponse<Flyer> | Flyer[]>('/flyers', {
        params: { page: 1, limit: 1, full: '1' },
      })
      .then((res) => (Array.isArray(res.data) ? res.data[0] || null : res.data?.data?.[0] || null)),
  getById: (id: number) => api.get<Flyer>(`/flyers/${id}`).then((res) => res.data),
  create: (data: Partial<Flyer>) =>
    api.post<Flyer>('/flyers', data).then((res) => res.data),
  update: (id: number, data: Partial<Flyer>) =>
    api.put<Flyer>(`/flyers/${id}`, data).then((res) => res.data),
  delete: (id: number) =>
    api.delete(`/flyers/${id}`).then((res) => res.data),
  duplicate: (id: number) =>
    api.post<Flyer>(`/flyers/${id}/duplicate`).then((res) => res.data),
  publishPublic: (id: number, isPublic = true) =>
    api
      .post<{ id: number; isPublic: boolean; publicSlug: string | null }>(
        `/flyers/${id}/publish-public`,
        { isPublic }
      )
      .then((res) => res.data),
}

export interface PublicFlyerResponse {
  flyer: {
    id: number
    title: string
    format: string
    marketName?: string | null
    validityText?: string | null
    serviceBadge?: string | null
    whatsapp?: string
    businessHours?: string
    address?: string
    items: Array<{
      name: string
      price: string
      imageUrl: string
      isFeatured?: boolean
    }>
    publicSlug: string
    updatedAt?: string
  }
  company: {
    name: string
    logoUrl?: string | null
    whatsapp?: string | null
    address?: string | null
    businessHours?: string | null
  } | null
  theme: {
    primaryColor?: string | null
    secondaryColor?: string | null
    badgeColor?: string | null
  } | null
}

export const publicFlyerService = {
  getBySlug: (slug: string) =>
    api.get<PublicFlyerResponse>(`/public/flyers/${encodeURIComponent(slug)}`).then((res) => res.data),
}

export const uploadService = {
  uploadFile: (file: File) => {
    const formData = new FormData()
    formData.append('image', file)
    return api.post<{ url: string }>('/uploads', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then((res) => res.data)
  },
  seedDatabase: () => api.post('/admin/seed').then((res) => res.data),
}
