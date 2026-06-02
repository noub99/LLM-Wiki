'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { RefreshCw, Tag } from 'lucide-react'
import type { KeywordsByCategory } from '@/app/api/keywords/route'

interface KeywordsResponse {
  groups: KeywordsByCategory[]
  total: number
}

export default function KeywordsPage() {
  const [data, setData] = useState<KeywordsResponse | null>(null)
  const [loading, setLoading] = useState(true)

  async function fetchKeywords() {
    setLoading(true)
    try {
      const res = await fetch('/api/keywords')
      setData(await res.json())
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchKeywords() }, [])

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-100 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Keywords</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Domain terms extracted from ingested sources, organized by category
              {data ? ` — ${data.total} total` : ''}
            </p>
          </div>
          <button
            onClick={fetchKeywords}
            title="Refresh"
            className="p-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-500 hover:text-gray-700 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      <div className="flex-1 px-6 py-6">
        {!data ? (
          <div className="text-center py-16 text-gray-400">
            <p className="text-sm">Loading keywords…</p>
          </div>
        ) : data.groups.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <Tag className="w-8 h-8 mx-auto mb-3 opacity-40" />
            <p className="text-sm">No keywords yet. Ingest some sources to start building the keyword index.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {data.groups.map(group => (
              <div key={group.category_id ?? 'uncategorized'} className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                {/* Category header */}
                <div
                  className="px-5 py-3 border-b border-gray-100 flex items-center gap-3"
                  style={{ borderLeftColor: group.category_color, borderLeftWidth: '4px' }}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: group.category_color }}
                  />
                  <h2 className="font-semibold text-gray-900 text-sm">{group.category_name}</h2>
                  <span className="ml-auto text-xs text-gray-400">{group.keywords.length} keyword{group.keywords.length !== 1 ? 's' : ''}</span>
                </div>

                {/* Keywords cloud */}
                <div className="px-5 py-4 flex flex-wrap gap-2">
                  {group.keywords.map(term => (
                    <Link
                      key={term}
                      href={`/keywords/${encodeURIComponent(term)}`}
                      title={`See pages referencing [[${term}]]`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-all hover:shadow-sm hover:-translate-y-px"
                      style={{
                        backgroundColor: group.category_color + '18',
                        borderColor: group.category_color + '44',
                        color: group.category_color,
                      }}
                    >
                      <span className="opacity-60">[[</span>
                      {term}
                      <span className="opacity-60">]]</span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
