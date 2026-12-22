import React, { useState, useEffect } from 'react'
import {
  Store,
  User,
  Lock,
  Upload,
  Save,
  Loader2,
  Phone,
  MapPin,
  Clock,
  FileBadge,
  Sparkles,
  CheckCircle2,
  Mail,
  Crown,
  Check,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { profileService, uploadService, resolveAssetUrl } from '../services/api'
import { COMMERCIAL_PLANS, getPlanConfig } from '../constants/plans'

export const CompanyProfile: React.FC = () => {
  const { user, company, updateSessionData } = useAuth()
  const { toast } = useToast()

  const [fullName, setFullName] = useState(user?.fullName || '')
  const [email, setEmail] = useState(user?.email || '')

  const [companyName, setCompanyName] = useState(company?.name || '')
  const [document, setDocument] = useState(company?.document || '')
  const [logoUrl, setLogoUrl] = useState(company?.logoUrl || '')
  const [whatsapp, setWhatsapp] = useState(company?.whatsapp || '')
  const [address, setAddress] = useState(company?.address || '')
  const [businessHours, setBusinessHours] = useState(company?.businessHours || '')
  const [serviceBadge, setServiceBadge] = useState(company?.serviceBadge || '')

  const [isSavingProfile, setIsSavingProfile] = useState(false)
  const [isUploadingLogo, setIsUploadingLogo] = useState(false)
  const [usage, setUsage] = useState<{
    flyersLast7Days: number
    totalFlyers: number
    ownProducts: number
  } | null>(null)

  const currentPlan = getPlanConfig(company?.planName)

  useEffect(() => {
    profileService
      .get()
      .then((res) => {
        if (res.usage) setUsage(res.usage)
      })
      .catch(() => {})
  }, [])

  // Senha
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isSavingPassword, setIsSavingPassword] = useState(false)

  useEffect(() => {
    setFullName(user?.fullName || '')
    setEmail(user?.email || '')
    setCompanyName(company?.name || '')
    setDocument(company?.document || '')
    setLogoUrl(company?.logoUrl || '')
    setWhatsapp(company?.whatsapp || '')
    setAddress(company?.address || '')
    setBusinessHours(company?.businessHours || '')
    setServiceBadge(company?.serviceBadge || '')
  }, [user, company])

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setIsUploadingLogo(true)
    try {
      const res = await uploadService.uploadFile(file)
      setLogoUrl(res.url)
      toast.success('Logo atualizada! Clique em "Salvar Perfil" para confirmar.')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao enviar logo.')
    } finally {
      setIsUploadingLogo(false)
      e.target.value = ''
    }
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!companyName.trim()) {
      toast.warning('Informe o nome do supermercado.')
      return
    }
    if (!email.trim()) {
      toast.warning('Informe um e-mail válido.')
      return
    }

    setIsSavingProfile(true)
    try {
      const res = await profileService.update({
        fullName: fullName.trim(),
        email: email.trim(),
        company: {
          name: companyName.trim(),
          document: document.trim() || null,
          logoUrl: logoUrl || null,
          whatsapp: whatsapp.trim() || null,
          address: address.trim() || null,
          businessHours: businessHours.trim() || null,
          serviceBadge: serviceBadge.trim() || null,
        },
      })
      updateSessionData(res.user, res.company)
      toast.success('Perfil atualizado com sucesso!')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao salvar perfil.')
    } finally {
      setIsSavingProfile(false)
    }
  }

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentPassword || !newPassword) {
      toast.warning('Preencha a senha atual e a nova senha.')
      return
    }
    if (newPassword.length < 6) {
      toast.warning('A nova senha deve ter pelo menos 6 caracteres.')
      return
    }
    if (newPassword !== confirmPassword) {
      toast.warning('A confirmação de senha não confere.')
      return
    }

    setIsSavingPassword(true)
    try {
      await profileService.updatePassword(currentPassword, newPassword)
      toast.success('Senha alterada com sucesso!')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao alterar senha.')
    } finally {
      setIsSavingPassword(false)
    }
  }

  return (
    <div className="max-w-5xl mx-auto py-4 space-y-6">
      {/* Cabeçalho do Perfil */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-20 h-20 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-center overflow-hidden shrink-0">
            {logoUrl ? (
              <img
                src={resolveAssetUrl(logoUrl)}
                alt={companyName || 'Logo'}
                className="w-full h-full object-contain p-1.5"
              />
            ) : (
              <Store className="w-8 h-8 text-orange-500/80" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-black text-white">
                {company?.name || 'Perfil da Empresa'}
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Conta Ativa
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">{user?.email}</p>
            <div className="flex items-center gap-2 mt-2.5">
              <label className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition">
                {isUploadingLogo ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {isUploadingLogo ? 'Enviando...' : 'Alterar Logo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
              {logoUrl && (
                <button
                  type="button"
                  onClick={() => setLogoUrl('')}
                  className="px-3 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs font-bold cursor-pointer transition"
                >
                  Remover
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="bg-orange-500/10 border border-orange-500/25 rounded-2xl p-3.5 max-w-xs">
          <p className="text-[11px] font-black text-orange-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" /> Preenchimento Automático
          </p>
          <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
            O nome, WhatsApp, endereço e horário salvos aqui preenchem automaticamente os novos encartes que você criar.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Formulário Principal: Dados da Empresa e Conta */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-5"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
            <Store className="w-4 h-4 text-orange-500" />
            <h2 className="text-sm font-black text-white uppercase tracking-wider">
              Dados da Empresa & Contato
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300 block">
                Nome do Supermercado *
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Ex: Supermercado Central"
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <FileBadge className="w-3.5 h-3.5 text-slate-500" />
                CNPJ / Documento
              </label>
              <input
                type="text"
                value={document}
                onChange={(e) => setDocument(e.target.value)}
                placeholder="00.000.000/0001-00"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-slate-500" />
                WhatsApp
              </label>
              <input
                type="text"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="(11) 99999-9999"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                Horário de Funcionamento
              </label>
              <input
                type="text"
                value={businessHours}
                onChange={(e) => setBusinessHours(e.target.value)}
                placeholder="Seg a Sáb: 07h às 21h | Dom: 07h às 13h"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-500" />
                Endereço Completo
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Rua Exemplo, 100 - Centro - Cidade/UF"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-bold text-slate-300 block">
                Selo / Frase Padrão do Rodapé
              </label>
              <input
                type="text"
                value={serviceBadge}
                onChange={(e) => setServiceBadge(e.target.value)}
                placeholder="Ex: ENTREGA GRÁTIS • ACEITAMOS PIX E CARTÕES"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2 pb-2 border-b border-slate-800">
            <User className="w-4 h-4 text-orange-500" />
            <h2 className="text-sm font-black text-white uppercase tracking-wider">
              Dados de Acesso
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300 block">Nome do Responsável</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Seu nome"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-slate-500" />
                E-mail de Login *
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSavingProfile}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 disabled:opacity-60 text-white text-xs font-black shadow-lg shadow-orange-600/25 inline-flex items-center gap-2 transition cursor-pointer"
            >
              {isSavingProfile ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              Salvar Perfil
            </button>
          </div>
        </form>

        {/* Formulário de Alteração de Senha */}
        <form
          onSubmit={handleUpdatePassword}
          className="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 h-fit"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
            <Lock className="w-4 h-4 text-orange-500" />
            <h2 className="text-sm font-black text-white uppercase tracking-wider">
              Segurança & Senha
            </h2>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300 block">Senha Atual *</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••"
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300 block">
              Nova Senha * (mín. 6 caracteres)
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
              minLength={6}
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300 block">Confirmar Nova Senha *</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              minLength={6}
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 outline-none text-xs text-white"
            />
          </div>

          <button
            type="submit"
            disabled={isSavingPassword}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-orange-600 disabled:opacity-60 text-white text-xs font-black inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {isSavingPassword ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Lock className="w-3.5 h-3.5" />
            )}
            Atualizar Senha
          </button>
        </form>
      </div>

      {/* ========================================================
          MEU PLANO & COMPARATIVO DE ASSINATURA
          ======================================================== */}
      <section className="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-600/20 border border-orange-500/40 text-orange-400 flex items-center justify-center">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-black text-white uppercase tracking-wider">
                Meu Plano &amp; Assinatura
              </h2>
              <p className="text-xs text-slate-400">
                Plano atual:{' '}
                <strong className="text-orange-300">{currentPlan.name}</strong>
                {currentPlan.priceMonthly > 0
                  ? ` (R$ ${currentPlan.priceMonthly}/mês)`
                  : ' (Avaliação)'}
                {company?.expiresAt
                  ? ` • Válido até ${new Date(company.expiresAt).toLocaleDateString('pt-BR')}`
                  : ' • Sem data de vencimento'}
              </p>
            </div>
          </div>

          {usage && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-slate-400">Encartes (7 dias): </span>
                <strong className="text-white">
                  {usage.flyersLast7Days}
                  {currentPlan.maxFlyersPerWeek ? ` / ${currentPlan.maxFlyersPerWeek}` : ' (∞)'}
                </strong>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800">
                <span className="text-slate-400">Produtos próprios: </span>
                <strong className="text-white">
                  {usage.ownProducts}
                  {currentPlan.maxOwnProducts ? ` / ${currentPlan.maxOwnProducts}` : ' (∞)'}
                </strong>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {COMMERCIAL_PLANS.map((plan) => {
            const isCurrent = currentPlan.id === plan.id
            return (
              <div
                key={plan.id}
                className={`rounded-2xl p-5 border flex flex-col justify-between transition ${
                  isCurrent
                    ? 'bg-orange-600/10 border-orange-500 ring-1 ring-orange-500/40'
                    : plan.popular
                    ? 'bg-slate-950/90 border-amber-500/40'
                    : 'bg-slate-950/60 border-slate-800'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-black text-white">{plan.name}</h3>
                    {isCurrent ? (
                      <span className="px-2 py-0.5 rounded-full bg-orange-600 text-white text-[10px] font-black uppercase">
                        Seu Plano
                      </span>
                    ) : plan.popular ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-black uppercase">
                        Mais Vendido
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[11px] text-slate-400">{plan.tagline}</p>

                  <div className="pt-1">
                    <span className="text-xs font-bold text-slate-400">R$ </span>
                    <span className="text-2xl font-black text-white">{plan.priceMonthly}</span>
                    <span className="text-xs text-slate-400">/mês</span>
                  </div>

                  <ul className="space-y-1.5 pt-2 border-t border-slate-800/80">
                    {plan.highlights.map((item) => (
                      <li key={item} className="text-xs text-slate-300 flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {!isCurrent && (
                  <button
                    type="button"
                    onClick={() =>
                      toast.info(
                        `Para mudar para o plano ${plan.name} (R$ ${plan.priceMonthly}/mês), fale com o administrador do SuperOfertas.`
                      )
                    }
                    className="mt-4 w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-orange-600 text-white text-xs font-black transition cursor-pointer"
                  >
                    Solicitar Plano {plan.name}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
