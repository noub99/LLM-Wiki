'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { RefreshCw, BookOpen } from 'lucide-react'
import { WikiHealthReport } from '@/components/WikiHealthReport'
import type { WikiHealthData } from '@/lib/types'

export default function WikiPage() {
  const [health, setHealth] = useState<WikiHealthData | null>(null)
  const [loading, setLoading] = useState(true)

  async function fetchHealth() {
    setLoading(true)
    const res = await fetch('/api/wiki-health')
    setHealth(await res.json())
    setLoading(false)
  }

  useEffect(() => { fetchHealth() }, [])

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-100 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Wiki Health</h1>
            <p className="text-sm text-gray-500 mt-0.5">Check for orphan pages, broken links, and stale content</p>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/wiki/browse"
              className="flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors text-gray-600">
              <BookOpen className="w-4 h-4" />
              Browse Wiki
            </Link>
            <button
              onClick={fetchHealth}
              title="Refresh"
              className="p-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-500 hover:text-gray-700 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 px-6 py-6">
        {health ? <WikiHealthReport health={health} /> : (
          <div className="text-center py-16 text-gray-400">
            <p className="text-sm">Loading wiki health…</p>
          </div>
        )}
      </div>
    </div>
  )
}
