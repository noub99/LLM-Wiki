'use client'
import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { LogViewer } from '@/components/LogViewer'
import { LlmUsageView } from '@/components/LlmUsageView'
import type { LogEntry } from '@/lib/types'

interface LogResponse {
  entries: LogEntry[]
  totalIngest: number
  totalQuery: number
  totalLint: number
}

type Tab = 'activity' | 'llm'

export default function LogPage() {
  const [tab, setTab] = useState<Tab>('activity')
  const [data, setData] = useState<LogResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshNonce, setRefreshNonce] = useState(0)

  async function fetchActivity() {
    setLoading(true)
    try {
      const res = await fetch('/api/log')
      setData(await res.json())
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchActivity() }, [])

  function refresh() {
    if (tab === 'activity') fetchActivity()
    else setRefreshNonce(n => n + 1)
  }

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-100 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Activity Log</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {tab === 'activity'
                ? 'Timeline of ingests, queries, and lint passes'
                : 'LLM API calls — provider, tokens, and errors'}
            </p>
          </div>
          <button
            onClick={refresh}
            title="Refresh"
            className="p-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-500 hover:text-gray-700 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Tabs */}
        <div className="mt-4 flex gap-1 border-b border-gray-100 -mb-4">
          {([
            { id: 'activity', label: 'Activity' },
            { id: 'llm',      label: 'LLM Usage' },
          ] as Array<{ id: Tab; label: string }>).map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
                tab === t.id
                  ? 'border-indigo-500 text-indigo-700'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <div className="flex-1 px-6 py-6">
        {tab === 'activity' ? (
          data ? (
            <LogViewer
              entries={data.entries}
              stats={{
                totalIngest: data.totalIngest,
                totalQuery: data.totalQuery,
                totalLint: data.totalLint,
              }}
            />
          ) : (
            <div className="text-center py-16 text-gray-400">
              <p className="text-sm">Loading activity log…</p>
            </div>
          )
        ) : (
          <LlmUsageView key={refreshNonce} />
        )}
      </div>
    </div>
  )
}
