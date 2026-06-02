'use client'
import { useState } from 'react'
import { Pencil, Trash2, FileStack } from 'lucide-react'
import type { Category } from '@/lib/types'

interface Props {
  categories: Category[]
  onRefresh: () => void
}

interface EditingCat extends Category {
  source_count?: number
}

export function CategoriesGrid({ categories, onRefresh }: Props) {
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editName, setEditName] = useState('')
  const [editColor, setEditColor] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [saving, setSaving] = useState(false)

  function startEdit(cat: EditingCat) {
    setEditingId(cat.id)
    setEditName(cat.name)
    setEditColor(cat.color)
    setEditDesc(cat.description ?? '')
  }

  async function saveEdit(id: number) {
    setSaving(true)
    await fetch(`/api/categories/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: editName,
        color: editColor,
        description: editDesc || null,
      }),
    })
    setEditingId(null)
    setSaving(false)
    onRefresh()
  }

  async function deleteCategory(id: number) {
    if (!confirm('Delete this category? Sources using it will have no category.')) return
    await fetch(`/api/categories/${id}`, { method: 'DELETE' })
    onRefresh()
  }

  if (categories.length === 0) {
    return (
      <div className="text-center py-16 text-gray-400">
        <p className="text-sm">No categories yet. Create one to organize your sources.</p>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {categories.map(cat => (
        <div
          key={cat.id}
          className="bg-white rounded-xl border border-gray-100 p-4 hover:shadow-md transition-shadow group"
          style={{ borderLeftColor: cat.color, borderLeftWidth: '4px' }}
        >
          {editingId === cat.id ? (
            // ── Edit mode ──
            <div className="space-y-2">
              <input
                value={editName}
                onChange={e => setEditName(e.target.value)}
                className="w-full text-sm font-semibold border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-400"
              />
              <textarea
                value={editDesc}
                onChange={e => setEditDesc(e.target.value)}
                placeholder="Description"
                rows={2}
                className="w-full text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-400 resize-none"
              />
              <div className="flex items-center gap-2 pt-2 justify-end">
                <button
                  onClick={() => setEditingId(null)}
                  className="px-2 py-1 text-xs rounded text-gray-500 hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  onClick={() => saveEdit(cat.id)}
                  disabled={saving}
                  className="px-2 py-1 text-xs rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  Save
                </button>
              </div>
            </div>
          ) : (
            // ── Read mode ──
            <>
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h3 className="font-semibold text-gray-900">{cat.name}</h3>
                  {cat.description && (
                    <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{cat.description}</p>
                  )}
                </div>
                <div
                  className="w-6 h-6 rounded-md shrink-0"
                  style={{ backgroundColor: cat.color }}
                />
              </div>

              <div className="flex items-center gap-2 text-sm text-gray-600 mb-3">
                <FileStack className="w-4 h-4 text-gray-400" />
                <span className="text-xs">{(cat as any).source_count ?? 0} source{(cat as any).source_count !== 1 ? 's' : ''}</span>
              </div>

              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={() => startEdit(cat)}
                  className="flex-1 px-2 py-1.5 text-xs rounded text-gray-600 hover:bg-indigo-50 hover:text-indigo-700 transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5 inline mr-1" />
                  Edit
                </button>
                <button
                  onClick={() => deleteCategory(cat.id)}
                  className="flex-1 px-2 py-1.5 text-xs rounded text-gray-600 hover:bg-red-50 hover:text-red-700 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5 inline mr-1" />
                  Delete
                </button>
              </div>
            </>
          )}
        </div>
      ))}
    </div>
  )
}
