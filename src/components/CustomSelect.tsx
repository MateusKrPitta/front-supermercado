import { useState, useRef, useEffect } from 'react'
import type { ReactNode } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronDown, Check } from 'lucide-react'

export interface SelectOption<T = string | number> {
  value: T
  label: string
  icon?: ReactNode
  image?: string | null
  badge?: string
  description?: string
}

interface CustomSelectProps<T = string | number> {
  value: T
  options: SelectOption<T>[]
  onChange: (value: T) => void
  placeholder?: string
  className?: string
  menuClassName?: string
  disabled?: boolean
  renderItem?: (option: SelectOption<T>, isSelected: boolean) => ReactNode
}

export function CustomSelect<T extends string | number>({
  value,
  options,
  onChange,
  placeholder = 'Selecione uma opção...',
  className = '',
  menuClassName = '',
  disabled = false,
  renderItem,
}: CustomSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const selectedOption = options.find((opt) => opt.value === value)

  // Fechar ao clicar fora
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false)
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      document.addEventListener('keydown', handleKeyDown)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  return (
    <div ref={containerRef} className={`relative select-none ${className}`}>
      {/* Botão de Disparo do Select */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full px-3.5 py-2.5 bg-slate-900/90 hover:bg-slate-850 border rounded-xl text-left flex items-center justify-between gap-2.5 transition-all cursor-pointer shadow-inner ${
          isOpen
            ? 'border-orange-500 shadow-[0_0_0_2px_rgba(249,115,22,0.2)]'
            : 'border-slate-700/80 hover:border-slate-500'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {selectedOption?.image && (
            <div className="w-8 h-8 rounded-lg overflow-hidden bg-slate-800 border border-slate-700 shrink-0">
              <img
                src={selectedOption.image}
                alt=""
                className="w-full h-full object-cover"
              />
            </div>
          )}

          {selectedOption?.icon && (
            <span className="text-orange-400 shrink-0">{selectedOption.icon}</span>
          )}

          <div className="truncate">
            <span
              className={`text-xs font-bold block truncate ${
                selectedOption ? 'text-white' : 'text-slate-400'
              }`}
            >
              {selectedOption ? selectedOption.label : placeholder}
            </span>
            {selectedOption?.description && (
              <span className="text-[10px] text-slate-400 truncate block">
                {selectedOption.description}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {selectedOption?.badge && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-400 border border-orange-500/30">
              {selectedOption.badge}
            </span>
          )}
          <motion.div
            animate={{ rotate: isOpen ? 180 : 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
          >
            <ChevronDown className="w-4 h-4 text-slate-400" />
          </motion.div>
        </div>
      </button>

      {/* Menu Dropdown Animado com Framer Motion */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className={`absolute z-50 left-0 right-0 mt-1.5 bg-slate-900/98 border border-slate-700/90 rounded-2xl shadow-2xl backdrop-blur-xl overflow-hidden p-1.5 max-h-64 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-700 ${menuClassName}`}
          >
            {options.length === 0 ? (
              <div className="p-3 text-center text-xs text-slate-400">
                Nenhuma opção disponível
              </div>
            ) : (
              options.map((option) => {
                const isSelected = option.value === value

                if (renderItem) {
                  return (
                    <div
                      key={String(option.value)}
                      onClick={() => {
                        onChange(option.value)
                        setIsOpen(false)
                      }}
                    >
                      {renderItem(option, isSelected)}
                    </div>
                  )
                }

                return (
                  <motion.button
                    key={String(option.value)}
                    type="button"
                    onClick={() => {
                      onChange(option.value)
                      setIsOpen(false)
                    }}
                    whileHover={{ x: 2 }}
                    transition={{ duration: 0.1 }}
                    className={`w-full px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer text-xs ${
                      isSelected
                        ? 'bg-orange-600/20 text-orange-300 font-bold border border-orange-500/30'
                        : 'text-slate-200 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {option.image && (
                        <div className="w-9 h-9 rounded-lg overflow-hidden bg-slate-800 border border-slate-700/80 shrink-0">
                          <img
                            src={option.image}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}

                      {option.icon && (
                        <span className="text-orange-400 shrink-0">{option.icon}</span>
                      )}

                      <div className="truncate">
                        <span className="block truncate font-bold">{option.label}</span>
                        {option.description && (
                          <span className="text-[10px] text-slate-400 block truncate">
                            {option.description}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {option.badge && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                          {option.badge}
                        </span>
                      )}
                      {isSelected && (
                        <Check className="w-4 h-4 text-orange-400 stroke-[3]" />
                      )}
                    </div>
                  </motion.button>
                )
              })
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
