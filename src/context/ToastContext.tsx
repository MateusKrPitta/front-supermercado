import React, { createContext, useContext, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react'

export type ToastType = 'success' | 'error' | 'warning' | 'info'

export interface ToastItem {
  id: string
  type: ToastType
  message: string
  title?: string
}

interface ConfirmOptions {
  title?: string
  message: string
  confirmText?: string
  cancelText?: string
  isDestructive?: boolean
}

interface ToastContextType {
  toast: {
    success: (message: string, title?: string) => void
    error: (message: string, title?: string) => void
    warning: (message: string, title?: string) => void
    info: (message: string, title?: string) => void
  }
  showConfirm: (options: ConfirmOptions) => Promise<boolean>
}

const ToastContext = createContext<ToastContextType | null>(null)

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [confirmDialog, setConfirmDialog] = useState<{
    options: ConfirmOptions
    resolve: (val: boolean) => void
  } | null>(null)

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const addToast = useCallback((type: ToastType, message: string, title?: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`
    setToasts((prev) => [...prev.slice(-3), { id, type, message, title }])

    setTimeout(() => {
      removeToast(id)
    }, 4500)
  }, [removeToast])

  const toast = {
    success: (message: string, title?: string) => addToast('success', message, title),
    error: (message: string, title?: string) => addToast('error', message, title),
    warning: (message: string, title?: string) => addToast('warning', message, title),
    info: (message: string, title?: string) => addToast('info', message, title),
  }

  const showConfirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmDialog({ options, resolve })
    })
  }, [])

  const handleConfirmClose = (result: boolean) => {
    if (confirmDialog) {
      confirmDialog.resolve(result)
      setConfirmDialog(null)
    }
  }

  return (
    <ToastContext.Provider value={{ toast, showConfirm }}>
      {children}

      {/* Container de Toasts Flutuantes */}
      <div className="fixed top-5 right-5 z-[9999] flex flex-col gap-2.5 pointer-events-none max-w-sm w-full">
        <AnimatePresence>
          {toasts.map((t) => {
            const config = {
              success: {
                bg: 'bg-emerald-950/95 border-emerald-500/80 text-emerald-100',
                iconBg: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40',
                icon: CheckCircle2,
                defaultTitle: 'Sucesso',
              },
              error: {
                bg: 'bg-red-950/95 border-red-500/80 text-red-100',
                iconBg: 'bg-red-500/20 text-red-400 border-red-500/40',
                icon: AlertCircle,
                defaultTitle: 'Erro',
              },
              warning: {
                bg: 'bg-amber-950/95 border-amber-500/80 text-amber-100',
                iconBg: 'bg-amber-500/20 text-amber-400 border-amber-500/40',
                icon: AlertTriangle,
                defaultTitle: 'Atenção',
              },
              info: {
                bg: 'bg-blue-950/95 border-blue-500/80 text-blue-100',
                iconBg: 'bg-blue-500/20 text-blue-400 border-blue-500/40',
                icon: Info,
                defaultTitle: 'Informação',
              },
            }[t.type]

            const Icon = config.icon

            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: -20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 40, scale: 0.9 }}
                transition={{ duration: 0.2 }}
                className={`pointer-events-auto p-4 rounded-2xl border shadow-2xl backdrop-blur-md flex items-start gap-3 ${config.bg}`}
              >
                <div
                  className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${config.iconBg}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0 pr-1">
                  <p className="font-black text-xs uppercase tracking-wider opacity-90">
                    {t.title || config.defaultTitle}
                  </p>
                  <p className="text-xs font-medium leading-relaxed mt-0.5 whitespace-pre-wrap">
                    {t.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeToast(t.id)}
                  className="text-white/60 hover:text-white p-1 rounded-lg transition shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>

      {/* Modal Customizado de Confirmação */}
      <AnimatePresence>
        {confirmDialog && (
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 15 }}
              className="bg-slate-900 border border-slate-700/80 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-white">
                    {confirmDialog.options.title || 'Confirmação'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Esta ação precisa da sua aprovação
                  </p>
                </div>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed font-medium bg-slate-950/60 p-4 rounded-2xl border border-slate-800">
                {confirmDialog.options.message}
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => handleConfirmClose(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
                >
                  {confirmDialog.options.cancelText || 'Cancelar'}
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmClose(true)}
                  className={`px-4 py-2 rounded-xl text-white text-xs font-black shadow-lg transition cursor-pointer ${
                    confirmDialog.options.isDestructive !== false
                      ? 'bg-red-600 hover:bg-red-500 shadow-red-600/30'
                      : 'bg-orange-600 hover:bg-orange-500 shadow-orange-600/30'
                  }`}
                >
                  {confirmDialog.options.confirmText || 'Confirmar'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ToastContext.Provider>
  )
}

export const useToast = () => {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast deve ser usado dentro de um ToastProvider')
  }
  return context
}
