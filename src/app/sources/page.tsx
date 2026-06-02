'use client'
import { useEffect, useState, useCallback } from 'react'
import { Plus, Search, RefreshCw, Filter } from 'lucide-react'
import { SourceTable } from '@/components/SourceTable'
import { AddSourceModal } from '@/components/AddSourceModal'
import { StatusBadge } from '@/components/Badges'
import type { Source, Category, VaultStats, IngestStatus } from '@/lib/types'

const STATUSES: (IngestStatus | '')[] = ['', 'pending', 'ingested', 'failed', 'skipped']

export default function SourcesPage() {
  const [sources, setSources] = useState<Source[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [stats, setStats] = useState<VaultStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)

  // Filters
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [catFilter, setCatFilter] = useState<string>('')

  const fetchData = useCallback(async () => {
    setLoading(true)
    const params = new URLSearchParams()
    if (search)       params.set('q', search)
    if (statusFilter) params.set('status', statusFilter)
    if (catFilter)    params.set('category_id', catFilter)

    const [srcRes, catRes, statsRes] = await Promise.all([
      fetch(`/api/sources?${params}`),
      fetch('/api/categories'),
      fetch('/api/vault-stats'),
    ])
    setSources(await srcRes.json())
    setCategories(await catRes.json())
    setStats(await statsRes.json())
    setLoading(false)
  }, [search, statusFilter, catFilter])

  useEffect(() => { fetchData() }, [fetchData])

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-100 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Source Manager</h1>
            <p className="text-sm text-gray-500 mt-0.5">Manage raw sources for your Obsidian wiki</p>
          </div>
          <button
            onClick={() => setShowAdd(true)}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Sources
          </button>
        </div>
      </header>

      <div className="flex-1 px-6 py-6 space-y-5">
        {/* Stats row */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Total Sources',   value: stats.totalSources,   color: 'text-gray-700' },
              { label: 'Pending',         value: stats.pendingSources,  color: 'text-yellow-600' },
              { label: 'Ingested',        value: stats.ingestedSources, color: 'text-green-600' },
              { label: 'Wiki Pages',      value: stats.wikiPageCount,   color: 'text-indigo-600' },
            ].map(({ label, value, color }) => (
              <div key={label} className="bg-white rounded-xl border border-gray-100 px-4 py-3">
                <p className="text-xs text-gray-500 font-medium">{label}</p>
                <p className={`text-2xl font-bold mt-0.5 ${color}`}>{value ?? 0}</p>
              </div>
            ))}
          </div>
        )}

        {/* Filters row */}
        <div className="flex flex-wrap gap-3 items-center">
          {/* Search */}
          <div className="relative flex-1 min-w-48">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by filename or notes…"
              className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white"
            />
          </div>

          {/* Status filter */}
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
          >
            <option value="">All statuses</option>
            {(['pending','ingested','failed','skipped'] as IngestStatus[]).map(s => (
              <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
            ))}
          </select>

          {/* Category filter */}
          <select
            value={catFilter}
            onChange={e => setCatFilter(e.target.value)}
            className="text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
          >
            <option value="">All categories</option>
            {categories.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>

          {/* Refresh */}
          <button
            onClick={fetchData}
            title="Refresh"
            className="p-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-500 hover:text-gray-700 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Table */}
        <SourceTable sources={sources} categories={categories} onRefresh={fetchData} />
      </div>

      {showAdd && (
        <AddSourceModal
          categories={categories}
          onClose={() => setShowAdd(false)}
          onSuccess={() => { setShowAdd(false); fetchData() }}
        />
      )}
    </div>
  )
}
