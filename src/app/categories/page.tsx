'use client'
import { useEffect, useState } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import { CategoriesGrid } from '@/components/CategoriesGrid'
import { CreateCategoryModal } from '@/components/CreateCategoryModal'
import type { Category } from '@/lib/types'

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)

  async function fetchCategories() {
    setLoading(true)
    try {
      const res = await fetch('/api/categories')
      setCategories(await res.json())
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchCategories() }, [])

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-100 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Categories</h1>
            <p className="text-sm text-gray-500 mt-0.5">Organize your sources into knowledge domains</p>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Category
          </button>
        </div>
      </header>

      <div className="flex-1 px-6 py-6">
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm text-gray-600">{categories.length} categor{categories.length === 1 ? 'y' : 'ies'}</p>
          <button
            onClick={fetchCategories}
            title="Refresh"
            className="p-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-500 hover:text-gray-700 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
        <CategoriesGrid categories={categories} onRefresh={fetchCategories} />
      </div>

      {showCreate && (
        <CreateCategoryModal
          onClose={() => setShowCreate(false)}
          onSuccess={() => { setShowCreate(false); fetchCategories() }}
        />
      )}
    </div>
  )
}
