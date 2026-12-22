import { useState } from 'react'
import {
  ShoppingBag,
  LayoutGrid,
  Palette,
  FolderOpen,
  LogOut,
  Loader2,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { FlyerEditor } from './components/FlyerEditor'
import { ProductsManager } from './components/ProductsManager'
import { ThemesManager } from './components/ThemesManager'
import { FlyersList } from './components/FlyersList'
import { FlyerPublishView } from './components/FlyerPublishView'
import { CompanyProfile } from './components/CompanyProfile'
import { LoginScreen } from './components/LoginScreen'
import { AdminPanel } from './components/admin/AdminPanel'
import { PublicFlyerPage } from './components/PublicFlyerPage'
import type { Flyer } from './types'
import { ToastProvider } from './context/ToastContext'
import { AuthProvider, useAuth } from './context/AuthContext'
import { resolveAssetUrl } from './services/api'

function AuthenticatedApp() {
  const { user, company, isLoading, isAuthenticated, isAdmin, logout } = useAuth()

  const [activeTab, setActiveTab] = useState<
    'editor' | 'products' | 'themes' | 'list' | 'publish' | 'profile'
  >('editor')
  const [selectedFlyerForEdit, setSelectedFlyerForEdit] = useState<Flyer | null>(null)
  const [selectedFlyerForPublish, setSelectedFlyerForPublish] = useState<Flyer | null>(null)

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
        <p className="text-xs font-bold text-slate-400">Verificando sessão...</p>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <LoginScreen />
  }

  if (isAdmin) {
    return <AdminPanel />
  }

  const handleEditFlyerFromList = (flyer: Flyer) => {
    setSelectedFlyerForEdit(flyer)
    setActiveTab('editor')
  }

  const handleViewFlyerPublish = (flyer: Flyer) => {
    setSelectedFlyerForPublish(flyer)
    setActiveTab('publish')
  }

  const handleNewFlyer = () => {
    setSelectedFlyerForEdit(null)
    setActiveTab('editor')
  }

  const navItems = [
    { id: 'editor', label: 'Editor de Encarte', icon: LayoutGrid },
    { id: 'products', label: 'Produtos', icon: ShoppingBag },
    { id: 'themes', label: 'Capas & Fundos', icon: Palette },
    { id: 'list', label: 'Encartes Salvos', icon: FolderOpen },
  ] as const

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-orange-500 selection:text-white">
      {/* ========================================================
          NAVBAR PRINCIPAL (MINIMALISTA)
          ======================================================== */}
      <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur border-b border-slate-800/90">
        <div className="max-w-[1800px] mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-3">
          {/* Nome da Plataforma */}
          <div className="flex items-center shrink-0 whitespace-nowrap">
            <span className="font-flyer-heading text-lg tracking-tight text-white font-black">
              Super<span className="text-orange-500">Ofertas</span>
            </span>
          </div>

          {/* Abas de Navegação com Sliding Pill */}
          <nav className="flex items-center p-0.5 bg-slate-950 rounded-xl border border-slate-800 relative overflow-x-auto max-w-full">
            {navItems.map((item) => {
              const Icon = item.icon
              const isActive = activeTab === item.id

              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`relative px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer z-10 whitespace-nowrap shrink-0 ${
                    isActive ? 'text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="activeNavTab"
                      transition={{ type: 'spring', damping: 26, stiffness: 380 }}
                      className="absolute inset-0 bg-orange-600 rounded-lg shadow-sm"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5 whitespace-nowrap">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {item.label}
                  </span>
                </button>
              )
            })}
          </nav>

          {/* Ação de Conta (Meu Perfil com Logo) / Logout */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`flex items-center gap-2 px-2.5 py-1 rounded-xl border transition cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-orange-600/20 border-orange-500/70 text-white shadow-sm shadow-orange-500/20'
                  : 'bg-slate-950/70 hover:bg-slate-800 border-slate-800 text-slate-300'
              }`}
              title="Abrir Meu Perfil"
            >
              {company?.logoUrl ? (
                <img
                  src={resolveAssetUrl(company.logoUrl)}
                  alt={company.name}
                  className="w-6 h-6 rounded-lg object-contain bg-slate-950 border border-slate-700/80 p-0.5 shrink-0"
                />
              ) : (
                <div className="w-6 h-6 rounded-lg bg-orange-500/20 text-orange-400 text-[10px] font-black flex items-center justify-center shrink-0">
                  {user?.initials || 'EM'}
                </div>
              )}
              <span className="hidden sm:inline text-[11px] font-bold max-w-[120px] truncate">
                {user?.fullName || company?.name || user?.email}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="p-2 sm:px-2.5 sm:py-1.5 rounded-xl bg-slate-800 hover:bg-red-600/90 text-slate-300 hover:text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              title="Sair da conta"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Sair</span>
            </button>
          </div>
        </div>
      </header>

      {/* ========================================================
          CONTEÚDO DA TELA ATIVA COM TRANSIÇÃO ANIMADA
          ======================================================== */}
      <main className="max-w-[1800px] mx-auto px-3 sm:px-4 flex-1 w-full py-2.5">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            {activeTab === 'editor' && (
              <FlyerEditor initialFlyer={selectedFlyerForEdit} />
            )}

            {activeTab === 'products' && <ProductsManager />}

            {activeTab === 'themes' && (
              <ThemesManager
                onSelectTheme={() => {
                  setActiveTab('editor')
                }}
              />
            )}

            {activeTab === 'list' && (
              <FlyersList
                onEditFlyer={handleEditFlyerFromList}
                onNewFlyer={handleNewFlyer}
                onViewPublish={handleViewFlyerPublish}
              />
            )}

            {activeTab === 'publish' && selectedFlyerForPublish && (
              <FlyerPublishView
                flyer={selectedFlyerForPublish}
                onBack={() => setActiveTab('list')}
                onEdit={(fl) => {
                  setSelectedFlyerForEdit(fl)
                  setActiveTab('editor')
                }}
              />
            )}

            {activeTab === 'profile' && <CompanyProfile />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* ========================================================
          FOOTER
          ======================================================== */}
      <footer className="border-t border-slate-800/70 py-2 text-center text-[11px] text-slate-500 bg-slate-950">
        {company?.name ? `${company.name} • ` : ''}SuperOfertas • Post (1080×1350) & Story (1080×1920)
      </footer>
    </div>
  )
}

export function App() {
  const publicMatch =
    typeof window !== 'undefined'
      ? window.location.pathname.match(/^\/encarte\/([^/?#]+)/i)
      : null

  if (publicMatch && publicMatch[1]) {
    return <PublicFlyerPage slug={decodeURIComponent(publicMatch[1])} />
  }

  return (
    <ToastProvider>
      <AuthProvider>
        <AuthenticatedApp />
      </AuthProvider>
    </ToastProvider>
  )
}

export default App
