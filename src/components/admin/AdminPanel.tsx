import React, { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Building2,
  Plus,
  Search,
  Edit3,
  Trash2,
  KeyRound,
  Power,
  LogOut,
  ShieldCheck,
  Store,
  FileText,
  ShoppingBag,
  Palette,
  X,
  Upload,
  Loader2,
  CheckCircle2,
  XCircle,
  Phone,
  Mail,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { adminService, uploadService, resolveAssetUrl } from '../../services/api'
import type { AdminCompanyItem, AdminDashboardResponse, PaginationMeta } from '../../types'
import { PaginationBar } from '../PaginationBar'
import { ProductsManager } from '../ProductsManager'
import { getPlanConfig } from '../../constants/plans'

interface CompanyFormState {
  name: string
  ownerName: string
  email: string
  password: string
  document: string
  whatsapp: string
  address: string
  businessHours: string
  serviceBadge: string
  logoUrl: string
  isActive: boolean
  planName: string
  expiresAt: string
  maxFlyers: string
}

const emptyForm: CompanyFormState = {
  name: '',
  ownerName: '',
  email: '',
  password: '',
  document: '',
  whatsapp: '',
  address: '',
  businessHours: '',
  serviceBadge: '',
  logoUrl: '',
  isActive: true,
  planName: 'Profissional',
  expiresAt: '',
  maxFlyers: '',
}

function addDaysToIsoDate(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

export const AdminPanel: React.FC = () => {
  const { user, logout } = useAuth()
  const { toast, showConfirm } = useToast()

  const [adminTab, setAdminTab] = useState<'companies' | 'products'>('companies')
  const [dashboard, setDashboard] = useState<AdminDashboardResponse | null>(null)
  const [companies, setCompanies] = useState<AdminCompanyItem[]>([])
  const [meta, setMeta] = useState<PaginationMeta | null>(null)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(12)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [isLoading, setIsLoading] = useState(true)

  // Modal Criar/Editar Empresa
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingCompany, setEditingCompany] = useState<AdminCompanyItem | null>(null)
  const [form, setForm] = useState<CompanyFormState>(emptyForm)
  const [isSaving, setIsSaving] = useState(false)
  const [isUploadingLogo, setIsUploadingLogo] = useState(false)

  // Modal Redefinir Senha
  const [passwordModalCompany, setPasswordModalCompany] = useState<AdminCompanyItem | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [isResettingPassword, setIsResettingPassword] = useState(false)

  const loadData = useCallback(async () => {
    setIsLoading(true)
    try {
      const [dashRes, companiesRes] = await Promise.all([
        adminService.getDashboard(),
        adminService.getCompanies({
          page,
          limit,
          q: search.trim() || undefined,
          status: statusFilter,
        }),
      ])
      setDashboard(dashRes)
      setCompanies(companiesRes.data || [])
      setMeta(companiesRes.meta || null)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao carregar dados do painel admin.')
    } finally {
      setIsLoading(false)
    }
  }, [page, limit, search, statusFilter, toast])

  useEffect(() => {
    if (adminTab === 'companies') {
      void loadData()
    }
  }, [adminTab, loadData])

  const openCreateModal = () => {
    setEditingCompany(null)
    setForm(emptyForm)
    setIsModalOpen(true)
  }

  const openEditModal = (company: AdminCompanyItem) => {
    setEditingCompany(company)
    setForm({
      name: company.name || '',
      ownerName: company.primaryUser?.fullName || '',
      email: company.primaryUser?.email || '',
      password: '',
      document: company.document || '',
      whatsapp: company.whatsapp || '',
      address: company.address || '',
      businessHours: company.businessHours || '',
      serviceBadge: company.serviceBadge || '',
      logoUrl: company.logoUrl || '',
      isActive: company.isActive,
      planName: company.planName || 'Mensal',
      expiresAt: company.expiresAt ? String(company.expiresAt).slice(0, 10) : '',
      maxFlyers: company.maxFlyers ? String(company.maxFlyers) : '',
    })
    setIsModalOpen(true)
  }

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setIsUploadingLogo(true)
    try {
      const res = await uploadService.uploadFile(file)
      setForm((prev) => ({ ...prev, logoUrl: res.url }))
      toast.success('Logo enviada com sucesso!')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao enviar logo.')
    } finally {
      setIsUploadingLogo(false)
      e.target.value = ''
    }
  }

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!form.name.trim()) {
      toast.warning('Informe o nome da empresa.')
      return
    }
    if (!form.email.trim()) {
      toast.warning('Informe o e-mail de acesso da empresa.')
      return
    }
    if (!editingCompany && form.password.length < 6) {
      toast.warning('A senha inicial deve ter pelo menos 6 caracteres.')
      return
    }

    setIsSaving(true)
    try {
      if (editingCompany) {
        await adminService.updateCompany(editingCompany.id, {
          name: form.name.trim(),
          ownerName: form.ownerName.trim() || undefined,
          email: form.email.trim(),
          document: form.document.trim() || null,
          whatsapp: form.whatsapp.trim() || null,
          address: form.address.trim() || null,
          businessHours: form.businessHours.trim() || null,
          serviceBadge: form.serviceBadge.trim() || null,
          logoUrl: form.logoUrl || null,
          isActive: form.isActive,
          planName: form.planName.trim() || 'Mensal',
          expiresAt: form.expiresAt.trim() || null,
          maxFlyers: form.maxFlyers.trim() ? Number(form.maxFlyers) : null,
        })
        toast.success('Empresa atualizada com sucesso!')
      } else {
        await adminService.createCompany({
          name: form.name.trim(),
          ownerName: form.ownerName.trim() || form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          document: form.document.trim() || undefined,
          whatsapp: form.whatsapp.trim() || undefined,
          address: form.address.trim() || undefined,
          businessHours: form.businessHours.trim() || undefined,
          serviceBadge: form.serviceBadge.trim() || undefined,
          logoUrl: form.logoUrl || null,
          isActive: form.isActive,
          planName: form.planName.trim() || 'Mensal',
          expiresAt: form.expiresAt.trim() || null,
          maxFlyers: form.maxFlyers.trim() ? Number(form.maxFlyers) : null,
        })
        toast.success('Empresa cadastrada com sucesso! Ela já pode fazer login no sistema.')
      }
      setIsModalOpen(false)
      await loadData()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao salvar empresa.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleToggleActive = async (company: AdminCompanyItem) => {
    const nextState = !company.isActive
    const confirmed = await showConfirm({
      title: nextState ? 'Reativar Empresa' : 'Desativar Empresa',
      message: nextState
        ? `Deseja reativar o acesso da empresa "${company.name}"?`
        : `Deseja desativar "${company.name}"? A sessão ativa dela será encerrada e ela não poderá entrar até ser reativada.`,
      confirmText: nextState ? 'Reativar' : 'Desativar',
      isDestructive: !nextState,
    })
    if (!confirmed) return

    try {
      await adminService.updateCompany(company.id, { isActive: nextState })
      toast.success(
        nextState ? 'Empresa reativada com sucesso!' : 'Acesso da empresa desativado.'
      )
      await loadData()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao alterar status da empresa.')
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!passwordModalCompany) return
    if (newPassword.length < 6) {
      toast.warning('A nova senha deve ter pelo menos 6 caracteres.')
      return
    }

    setIsResettingPassword(true)
    try {
      await adminService.resetCompanyPassword(passwordModalCompany.id, newPassword)
      toast.success(`Senha da empresa "${passwordModalCompany.name}" redefinida com sucesso!`)
      setPasswordModalCompany(null)
      setNewPassword('')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao redefinir senha.')
    } finally {
      setIsResettingPassword(false)
    }
  }

  const handleDeleteCompany = async (company: AdminCompanyItem) => {
    const confirmed = await showConfirm({
      title: 'Excluir Empresa Permanentemente',
      message: `Tem certeza que deseja excluir "${company.name}"? Todos os encartes, produtos e acessos vinculados a esta empresa serão removidos permanentemente.`,
      confirmText: 'Excluir Empresa',
      isDestructive: true,
    })
    if (!confirmed) return

    try {
      await adminService.deleteCompany(company.id)
      toast.success('Empresa removida com sucesso.')
      await loadData()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao remover empresa.')
    }
  }

  const stats = dashboard?.stats

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-orange-500 selection:text-white">
      {/* Header Admin */}
      <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur border-b border-slate-800/90">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-orange-600 via-amber-500 to-orange-400 flex items-center justify-center shadow shadow-orange-500/20">
              <ShieldCheck className="w-4 h-4 text-white" />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-flyer-heading text-lg tracking-tight text-white font-black">
                Super<span className="text-orange-500">Ofertas</span>
              </span>
              <span className="px-2 py-0.5 rounded bg-orange-500/15 text-orange-400 text-[10px] font-black border border-orange-500/30 uppercase tracking-wider">
                Admin
              </span>
            </div>
          </div>

          <nav className="flex items-center p-0.5 bg-slate-950 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => setAdminTab('companies')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                adminTab === 'companies'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              Empresas
            </button>
            <button
              type="button"
              onClick={() => setAdminTab('products')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                adminTab === 'products'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Catálogo de Produtos
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex flex-col items-end leading-tight">
              <span className="text-xs font-bold text-white">{user?.fullName || 'Administrador'}</span>
              <span className="text-[10px] text-slate-400">{user?.email}</span>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-red-600/90 text-slate-200 hover:text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              title="Sair da conta"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 py-6 flex-1 w-full">
        {adminTab === 'products' ? (
          <div className="space-y-4">
            <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-black text-white">Catálogo Compartilhado de Produtos</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Todos os produtos e imagens cadastrados aqui ficam disponíveis para todas as empresas usarem nos seus encartes.
                </p>
              </div>
            </div>
            <ProductsManager />
          </div>
        ) : (
          <div className="space-y-6">
            {/* KPIs Globais */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-400 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Empresas
                  </p>
                  <p className="text-2xl font-black text-white leading-tight">
                    {stats?.totalCompanies ?? 0}
                  </p>
                  <p className="text-[11px] text-emerald-400 font-semibold">
                    {stats?.activeCompanies ?? 0} ativas · {stats?.inactiveCompanies ?? 0} inativas
                  </p>
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Encartes Gerados
                  </p>
                  <p className="text-2xl font-black text-white leading-tight">
                    {stats?.totalFlyers ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-400">Em todas as empresas</p>
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-blue-500/15 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Produtos
                  </p>
                  <p className="text-2xl font-black text-white leading-tight">
                    {stats?.totalProducts ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-400">Cadastrados no sistema</p>
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-purple-500/15 border border-purple-500/30 text-purple-400 flex items-center justify-center shrink-0">
                  <Palette className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Capas & Temas
                  </p>
                  <p className="text-2xl font-black text-white leading-tight">
                    {stats?.totalThemes ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-400">Globais e personalizados</p>
                </div>
              </div>
            </div>

            {/* Barra de Filtros e Ação */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value)
                      setPage(1)
                    }}
                    placeholder="Buscar empresa por nome, CNPJ, WhatsApp ou e-mail..."
                    className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white placeholder:text-slate-500"
                  />
                </div>

                <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl">
                  {(['all', 'active', 'inactive'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setStatusFilter(st)
                        setPage(1)
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        statusFilter === st
                          ? 'bg-orange-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {st === 'all' ? 'Todas' : st === 'active' ? 'Ativas' : 'Inativas'}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={openCreateModal}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white text-xs font-black shadow-lg shadow-orange-600/20 flex items-center justify-center gap-2 transition cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                Nova Empresa
              </button>
            </div>

            {/* Lista de Empresas */}
            {isLoading ? (
              <div className="py-16 flex flex-col items-center justify-center text-slate-400 gap-2">
                <Loader2 className="w-7 h-7 animate-spin text-orange-500" />
                <span className="text-xs font-semibold">Carregando empresas...</span>
              </div>
            ) : companies.length === 0 ? (
              <div className="bg-slate-900/60 border border-slate-800 rounded-3xl py-16 px-4 text-center">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-800 flex items-center justify-center text-slate-400 mb-3">
                  <Store className="w-7 h-7" />
                </div>
                <h3 className="text-base font-black text-white">Nenhuma empresa encontrada</h3>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  Cadastre a primeira empresa para que ela receba acesso próprio ao sistema SuperOfertas.
                </p>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="mt-4 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-black inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Cadastrar Empresa
                </button>
              </div>
            ) : (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800 bg-slate-950/60 text-[11px] font-black uppercase tracking-wider text-slate-400">
                        <th className="py-3.5 px-4">Empresa</th>
                        <th className="py-3.5 px-4">Acesso &amp; Contato</th>
                        <th className="py-3.5 px-4 text-center">Plano &amp; Validade</th>
                        <th className="py-3.5 px-4 text-center">Encartes</th>
                        <th className="py-3.5 px-4 text-center">Produtos</th>
                        <th className="py-3.5 px-4 text-center">Capas</th>
                        <th className="py-3.5 px-4 text-center">Status</th>
                        <th className="py-3.5 px-4 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {companies.map((company) => (
                        <tr
                          key={company.id}
                          className={`transition hover:bg-slate-800/40 ${
                            company.isActive ? '' : 'opacity-75 bg-red-950/10'
                          }`}
                        >
                          {/* Empresa */}
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3 min-w-[200px]">
                              {company.logoUrl ? (
                                <img
                                  src={resolveAssetUrl(company.logoUrl)}
                                  alt={company.name}
                                  className="w-10 h-10 rounded-xl object-contain bg-slate-950 border border-slate-800 p-1 shrink-0"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-400 flex items-center justify-center font-black text-xs shrink-0">
                                  {company.name.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="font-black text-sm text-white truncate">
                                  {company.name}
                                </p>
                                <p className="text-[11px] text-slate-400 truncate">
                                  {company.document ? `CNPJ: ${company.document}` : `ID #${company.id}`}
                                </p>
                              </div>
                            </div>
                          </td>

                          {/* Acesso & Contato */}
                          <td className="py-3.5 px-4">
                            <div className="space-y-1 text-xs text-slate-300 min-w-[200px]">
                              <div className="flex items-center gap-1.5 truncate">
                                <Mail className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                <span className="truncate">
                                  {company.primaryUser?.email || 'Sem e-mail vinculado'}
                                </span>
                              </div>
                              {company.whatsapp && (
                                <div className="flex items-center gap-1.5 text-slate-400 truncate">
                                  <Phone className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                  <span className="truncate">{company.whatsapp}</span>
                                </div>
                              )}
                            </div>
                          </td>

                          {/* Plano & Validade */}
                          <td className="py-3.5 px-4 text-center">
                            <div className="inline-flex flex-col items-center gap-0.5">
                              <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-200">
                                {company.planName || 'Mensal'}
                              </span>
                              <span
                                className={`text-[10px] font-semibold ${
                                  company.isExpired
                                    ? 'text-red-400 font-black'
                                    : company.expiresAt
                                    ? 'text-slate-400'
                                    : 'text-emerald-400/80'
                                }`}
                              >
                                {company.isExpired
                                  ? 'Vencido'
                                  : company.expiresAt
                                  ? `Até ${new Date(company.expiresAt).toLocaleDateString('pt-BR')}`
                                  : 'Sem vencimento'}
                              </span>
                              {company.maxFlyers ? (
                                <span className="text-[9px] text-slate-500">
                                  Máx. {company.maxFlyers} encartes
                                </span>
                              ) : null}
                            </div>
                          </td>

                          {/* Contadores */}
                          <td className="py-3.5 px-4 text-center">
                            <span className="inline-flex items-center justify-center min-w-[36px] px-2 py-0.5 rounded-lg bg-slate-950 border border-slate-800 text-xs font-black text-white">
                              {company.counts?.flyers ?? 0}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span className="inline-flex items-center justify-center min-w-[36px] px-2 py-0.5 rounded-lg bg-slate-950 border border-slate-800 text-xs font-black text-white">
                              {company.counts?.products ?? 0}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span className="inline-flex items-center justify-center min-w-[36px] px-2 py-0.5 rounded-lg bg-slate-950 border border-slate-800 text-xs font-black text-white">
                              {company.counts?.themes ?? 0}
                            </span>
                          </td>

                          {/* Status */}
                          <td className="py-3.5 px-4 text-center">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-black inline-flex items-center gap-1 whitespace-nowrap ${
                                !company.isActive
                                  ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                                  : company.isExpired
                                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                  : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                              }`}
                            >
                              {!company.isActive ? (
                                <>
                                  <XCircle className="w-3 h-3" /> Inativa
                                </>
                              ) : company.isExpired ? (
                                <>
                                  <XCircle className="w-3 h-3" /> Vencida
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-3 h-3" /> Ativa
                                </>
                              )}
                            </span>
                          </td>

                          {/* Ações */}
                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openEditModal(company)}
                                className="py-1.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPasswordModalCompany(company)
                                  setNewPassword('')
                                }}
                                className="p-2 rounded-xl bg-slate-800 hover:bg-amber-600 text-slate-300 hover:text-white transition cursor-pointer"
                                title="Redefinir senha da empresa"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleActive(company)}
                                className={`p-2 rounded-xl transition cursor-pointer ${
                                  company.isActive
                                    ? 'bg-slate-800 hover:bg-red-600 text-slate-300 hover:text-white'
                                    : 'bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white'
                                }`}
                                title={company.isActive ? 'Desativar acesso' : 'Reativar acesso'}
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteCompany(company)}
                                className="p-2 rounded-xl bg-slate-800 hover:bg-red-600 text-slate-300 hover:text-white transition cursor-pointer"
                                title="Excluir empresa"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {meta && meta.total > 0 && (
              <PaginationBar
                pagination={meta}
                page={page}
                limit={limit}
                itemLabel="empresas"
                onPageChange={(nextPage) => setPage(nextPage)}
                onLimitChange={(nextLimit) => {
                  setLimit(nextLimit)
                  setPage(1)
                }}
              />
            )}
          </div>
        )}
      </main>

      {/* Modal Criar / Editar Empresa */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              className="bg-slate-900 border border-slate-700/80 rounded-3xl p-6 max-w-2xl w-full shadow-2xl my-auto max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <div>
                  <h3 className="text-base font-black text-white">
                    {editingCompany ? 'Editar Empresa' : 'Cadastrar Nova Empresa'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {editingCompany
                      ? 'Atualize os dados cadastrais e de acesso da empresa.'
                      : 'Crie a empresa e defina o e-mail e senha para ela acessar o SuperOfertas.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveCompany} className="space-y-4 mt-5">
                {/* Logo */}
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-center overflow-hidden shrink-0">
                    {form.logoUrl ? (
                      <img
                        src={resolveAssetUrl(form.logoUrl)}
                        alt="Logo"
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <Store className="w-6 h-6 text-slate-600" />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition">
                      {isUploadingLogo ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      {isUploadingLogo ? 'Enviando...' : 'Enviar Logo'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                    </label>
                    {form.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, logoUrl: '' }))}
                        className="px-3 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs font-bold cursor-pointer transition"
                      >
                        Remover
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-300">Nome da Empresa *</label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                      placeholder="Ex: Supermercado Bom Preço"
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-300">CNPJ / Documento</label>
                    <input
                      type="text"
                      value={form.document}
                      onChange={(e) => setForm((prev) => ({ ...prev, document: e.target.value }))}
                      placeholder="00.000.000/0001-00"
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-300">Nome do Responsável</label>
                    <input
                      type="text"
                      value={form.ownerName}
                      onChange={(e) => setForm((prev) => ({ ...prev, ownerName: e.target.value }))}
                      placeholder="Ex: João Silva"
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-300">E-mail de Login *</label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                      placeholder="contato@mercado.com"
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
                      required
                    />
                  </div>

                  {!editingCompany && (
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-xs font-bold text-slate-300">
                        Senha Inicial de Acesso * (mín. 6 caracteres)
                      </label>
                      <input
                        type="password"
                        value={form.password}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, password: e.target.value }))
                        }
                        placeholder="Defina a senha para o primeiro acesso"
                        className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
                        minLength={6}
                        required
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-300">WhatsApp</label>
                    <input
                      type="text"
                      value={form.whatsapp}
                      onChange={(e) => setForm((prev) => ({ ...prev, whatsapp: e.target.value }))}
                      placeholder="(11) 99999-9999"
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-300">Horário de Funcionamento</label>
                    <input
                      type="text"
                      value={form.businessHours}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, businessHours: e.target.value }))
                      }
                      placeholder="Seg a Sáb: 07h às 21h"
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-bold text-slate-300">Endereço</label>
                    <input
                      type="text"
                      value={form.address}
                      onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                      placeholder="Av. Brasil, 1234 - Centro"
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
                    />
                  </div>

                  {/* Plano e Vencimento */}
                  <div className="sm:col-span-2 pt-2 border-t border-slate-800">
                    <p className="text-[11px] font-black uppercase tracking-wider text-orange-400 mb-2.5">
                      Plano &amp; Limites da Assinatura
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-300">Plano</label>
                        <select
                          value={form.planName}
                          onChange={(e) => setForm((prev) => ({ ...prev, planName: e.target.value }))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white cursor-pointer"
                        >
                          <option value="Teste">Teste (7 dias grátis)</option>
                          <option value="Básico">Básico — R$ 97/mês (3/sem)</option>
                          <option value="Profissional">Profissional — R$ 197/mês (10/sem)</option>
                          <option value="Premium">Premium — R$ 347/mês (Ilimitado)</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-slate-300">Vencimento</label>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setForm((prev) => ({ ...prev, expiresAt: addDaysToIsoDate(7) }))
                              }
                              className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[9px] font-bold text-slate-300 cursor-pointer"
                              title="Definir vencimento para daqui 7 dias"
                            >
                              +7d
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setForm((prev) => ({ ...prev, expiresAt: addDaysToIsoDate(30) }))
                              }
                              className="px-1.5 py-0.5 rounded bg-orange-600/20 hover:bg-orange-600/35 text-[9px] font-bold text-orange-300 cursor-pointer"
                              title="Definir vencimento para daqui 30 dias"
                            >
                              +30d
                            </button>
                          </div>
                        </div>
                        <input
                          type="date"
                          value={form.expiresAt}
                          onChange={(e) => setForm((prev) => ({ ...prev, expiresAt: e.target.value }))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-300">
                          Limite Extra (opcional)
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={form.maxFlyers}
                          onChange={(e) => setForm((prev) => ({ ...prev, maxFlyers: e.target.value }))}
                          placeholder="Vazio = padrão do plano"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
                        />
                      </div>
                    </div>
                    {(() => {
                      const cfg = getPlanConfig(form.planName)
                      return (
                        <p className="mt-2 text-[11px] text-slate-400 bg-slate-950/70 border border-slate-800/80 rounded-xl px-3 py-2">
                          <strong className="text-orange-300">{cfg.name}</strong>:{' '}
                          {cfg.maxFlyersPerWeek
                            ? `até ${cfg.maxFlyersPerWeek} encartes/semana`
                            : 'encartes ilimitados'}
                          {' • '}
                          {cfg.maxOwnProducts
                            ? `até ${cfg.maxOwnProducts} produtos próprios`
                            : 'produtos ilimitados'}
                          {' • '}
                          {cfg.features.allowAiBgRemoval
                            ? 'IA + Story + PDF + Link Público liberados'
                            : 'Post PNG + Catálogo Global (sem IA/PDF/QR)'}
                        </p>
                      )
                    })()}
                  </div>
                </div>

                <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                    className="w-4 h-4 accent-orange-500 rounded cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-200">
                    Empresa ativa (pode fazer login e usar o sistema)
                  </span>
                </label>

                <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-black inline-flex items-center gap-2 shadow-lg shadow-orange-600/25 cursor-pointer"
                  >
                    {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {editingCompany ? 'Salvar Alterações' : 'Cadastrar Empresa'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Redefinir Senha */}
      <AnimatePresence>
        {passwordModalCompany && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              className="bg-slate-900 border border-slate-700/80 rounded-3xl p-6 max-w-md w-full shadow-2xl"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-amber-400" />
                  Redefinir Senha
                </h3>
                <button
                  type="button"
                  onClick={() => setPasswordModalCompany(null)}
                  className="p-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleResetPassword} className="space-y-4 mt-4">
                <p className="text-xs text-slate-300">
                  Definir nova senha de acesso para{' '}
                  <strong className="text-white">{passwordModalCompany.name}</strong> (
                  {passwordModalCompany.primaryUser?.email}).
                </p>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">Nova Senha *</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    minLength={6}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPasswordModalCompany(null)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isResettingPassword}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {isResettingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Salvar Nova Senha
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
