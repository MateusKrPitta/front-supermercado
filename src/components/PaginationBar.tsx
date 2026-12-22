import type { FC } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { PaginationMeta } from '../types'
import { CustomSelect } from './CustomSelect'

interface PaginationBarProps {
  pagination: PaginationMeta
  page: number
  limit: number
  itemLabel: string
  onPageChange: (page: number) => void
  onLimitChange: (limit: number) => void
}

const LIMIT_OPTIONS = [8, 10, 15, 25, 50].map((n) => ({
  value: n,
  label: String(n),
}))

export const PaginationBar: FC<PaginationBarProps> = ({
  pagination,
  page,
  limit,
  itemLabel,
  onPageChange,
  onLimitChange,
}) => {
  const start = pagination.total === 0 ? 0 : (page - 1) * limit + 1
  const end = Math.min(page * limit, pagination.total)

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-lg">
      {/* Informações e Por Página */}
      <div className="flex items-center gap-3 text-xs text-slate-400 flex-wrap justify-center sm:justify-start">
        <span>
          Mostrando <b className="text-white">{start}</b> a <b className="text-white">{end}</b> de{' '}
          <b className="text-orange-400">{pagination.total}</b> {itemLabel}
        </span>

        <div className="flex items-center gap-2 pl-3 border-l border-slate-800">
          <span>Por página:</span>
          <CustomSelect
            value={limit}
            onChange={(val) => onLimitChange(Number(val))}
            options={LIMIT_OPTIONS}
            className="w-20"
          />
        </div>
      </div>

      {/* Navegação */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 ${
            page <= 1
              ? 'bg-slate-950 text-slate-600 cursor-not-allowed border border-slate-800'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer'
          }`}
          title="Página Anterior"
        >
          <ChevronLeft className="w-4 h-4" />
          <span className="hidden md:inline">Anterior</span>
        </button>

        <div className="flex items-center gap-1 px-1">
          {Array.from({ length: Math.max(1, pagination.lastPage) }, (_, i) => i + 1)
            .filter((p) => {
              if (pagination.lastPage <= 7) return true
              if (p === 1 || p === pagination.lastPage) return true
              return Math.abs(p - page) <= 1
            })
            .map((p, idx, arr) => {
              const prevPage = arr[idx - 1]
              const hasGap = prevPage && p - prevPage > 1

              return (
                <div key={p} className="flex items-center">
                  {hasGap && (
                    <span className="px-1 text-slate-600 text-xs font-bold select-none">...</span>
                  )}
                  <button
                    type="button"
                    onClick={() => onPageChange(p)}
                    className={`w-8 h-8 rounded-xl text-xs font-black transition cursor-pointer flex items-center justify-center ${
                      page === p
                        ? 'bg-orange-600 text-white shadow-md shadow-orange-600/30'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                    }`}
                  >
                    {p}
                  </button>
                </div>
              )
            })}
        </div>

        <button
          type="button"
          onClick={() => onPageChange(Math.min(pagination.lastPage, page + 1))}
          disabled={page >= pagination.lastPage}
          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 ${
            page >= pagination.lastPage
              ? 'bg-slate-950 text-slate-600 cursor-not-allowed border border-slate-800'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer'
          }`}
          title="Próxima Página"
        >
          <span className="hidden md:inline">Próxima</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
