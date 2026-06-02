'use client'
import { useState, useRef, useEffect } from 'react'
import { ChevronDown, X, Check } from 'lucide-react'
import type { Category } from '@/lib/types'

interface Props {
  categories: Category[]
  selectedIds: number[]
  onChange: (ids: number[]) => void
  placeholder?: string
  /** Compact (smaller font/padding) for inline table rows */
  compact?: boolean
}

export function CategoryMultiSelect({
  categories,
  selectedIds,
  onChange,
  placeholder = 'Select categories…',
  compact = false,
}: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const selected = categories.filter(c => selectedIds.includes(c.id))

  function toggle(id: number) {
    if (selectedIds.includes(id)) onChange(selectedIds.filter(x => x !== id))
    else onChange([...selectedIds, id])
  }

  function remove(id: number, ev: React.MouseEvent) {
    ev.stopPropagation()
    onChange(selectedIds.filter(x => x !== id))
  }

  const sizeClasses = compact
    ? 'text-xs min-h-[28px] px-1.5 py-0.5'
    : 'text-sm min-h-[38px] px-2 py-1.5'

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className={`w-full flex items-center flex-wrap gap-1 border border-gray-200 rounded-lg bg-white text-left ${sizeClasses} focus:outline-none focus:ring-2 focus:ring-indigo-500 hover:border-gray-300`}
      >
        {selected.length === 0 ? (
          <span className="text-gray-400">{placeholder}</span>
        ) : (
          selected.map(c => (
            <span
              key={c.id}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs"
              style={{ backgroundColor: `${c.color}20`, color: c.color, border: `1px solid ${c.color}40` }}
            >
              {c.name}
              <span
                onClick={e => remove(c.id, e)}
                className="hover:bg-black/10 rounded-full"
                role="button"
                aria-label={`Remove ${c.name}`}
              >
                <X className="w-3 h-3" />
              </span>
            </span>
          ))
        )}
        <ChevronDown className="w-3.5 h-3.5 text-gray-400 ml-auto" />
      </button>

      {open && (
        <div className="absolute z-20 mt-1 w-full max-h-60 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg">
          {categories.length === 0 ? (
            <div className="px-3 py-2 text-xs text-gray-400">No categories yet.</div>
          ) : (
            categories.map(c => {
              const sel = selectedIds.includes(c.id)
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggle(c.id)}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-sm text-left hover:bg-gray-50"
                >
                  <span className={`w-4 h-4 rounded border flex items-center justify-center ${sel ? 'border-indigo-500 bg-indigo-500' : 'border-gray-300'}`}>
                    {sel && <Check className="w-3 h-3 text-white" />}
                  </span>
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.color }} />
                  <span className="text-gray-800">{c.name}</span>
                </button>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
