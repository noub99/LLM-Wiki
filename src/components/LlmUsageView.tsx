'use client'
import { useEffect, useState, useCallback } from 'react'
import { AlertCircle, CheckCircle2, Cpu } from 'lucide-react'

interface LlmCall {
  id: number
  created_at: string
  provider_id: string
  model_id: string
  operation: 'ingest' | 'chat' | 'test'
  input_tokens: number | null
  output_tokens: number | null
  total_tokens: number | null
  duration_ms: number | null
  ok: boolean
  error: string | null
  meta: Record<string, unknown> | null
}

interface Stats {
  totalCalls: number
  totalTokens: number
  inputTokens: number
  outputTokens: number
  errorCount: number
  byProvider: Array<{ provider_id: string; calls: number; tokens: number; errors: number }>
  byOperation: Array<{ operation: string; calls: number; tokens: number }>
}

const OP_COLOR: Record<string, string> = {
  ingest: 'text-blue-700 bg-blue-50 border-blue-200',
  chat:   'text-purple-700 bg-purple-50 border-purple-200',
  test:   'text-emerald-700 bg-emerald-50 border-emerald-200',
}

function fmtNum(n: number | null | undefined): string {
  if (n == null) return '—'
  return n.toLocaleString()
}

function fmtDuration(ms: number | null): string {
  if (ms == null) return '—'
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(2)}s`
}

function fmtTime(iso: string): string {
  // SQLite "YYYY-MM-DD HH:MM:SS" UTC → local
  const d = new Date(iso.replace(' ', 'T') + 'Z')
  return d.toLocaleString()
}

export function LlmUsageView() {
  const [entries, setEntries] = useState<LlmCall[]>([])
  const [stats, setStats] = useState<Stats | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorsOnly, setErrorsOnly] = useState(false)
  const [operation, setOperation] = useState<string>('')

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (errorsOnly) params.set('errorsOnly', '1')
      if (operation)  params.set('operation', operation)
      const res = await fetch(`/api/log/llm?${params}`)
      const data = await res.json()
      setEntries(data.entries ?? [])
      setStats(data.stats ?? null)
    } finally {
      setLoading(false)
    }
  }, [errorsOnly, operation])

  useEffect(() => { fetchData() }, [fetchData])

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Total Calls',    value: fmtNum(stats?.totalCalls ?? 0) },
          { label: 'Total Tokens',   value: fmtNum(stats?.totalTokens ?? 0) },
          { label: 'Input / Output', value: `${fmtNum(stats?.inputTokens ?? 0)} / ${fmtNum(stats?.outputTokens ?? 0)}` },
          { label: 'Errors',         value: fmtNum(stats?.errorCount ?? 0), danger: (stats?.errorCount ?? 0) > 0 },
        ].map(({ label, value, danger }) => (
          <div key={label} className="bg-white rounded-xl border border-gray-100 px-4 py-3">
            <p className="text-xs text-gray-500 font-medium">{label}</p>
            <p className={`text-2xl font-bold mt-0.5 ${danger ? 'text-red-600' : 'text-gray-900'}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* By provider */}
      {stats && stats.byProvider.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-100 px-4 py-3">
          <p className="text-xs text-gray-500 font-medium mb-2">By Provider</p>
          <div className="flex flex-wrap gap-2">
            {stats.byProvider.map(p => (
              <div key={p.provider_id} className="text-xs bg-gray-50 border border-gray-200 rounded-lg px-3 py-1.5">
                <span className="font-semibold text-gray-900">{p.provider_id}</span>
                <span className="text-gray-500 ml-2">{p.calls} calls · {fmtNum(p.tokens)} tok</span>
                {p.errors > 0 && <span className="ml-2 text-red-600">· {p.errors} err</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex items-center gap-3 text-sm">
        <select
          value={operation}
          onChange={e => setOperation(e.target.value)}
          className="border border-gray-200 rounded-lg px-3 py-1.5 bg-white"
        >
          <option value="">All operations</option>
          <option value="ingest">Ingest</option>
          <option value="chat">Chat</option>
          <option value="test">Test</option>
        </select>
        <label className="flex items-center gap-2 text-gray-700">
          <input
            type="checkbox"
            checked={errorsOnly}
            onChange={e => setErrorsOnly(e.target.checked)}
          />
          Errors only
        </label>
        {loading && <span className="text-xs text-gray-400">Loading…</span>}
      </div>

      {/* Table */}
      {entries.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 px-6 py-12 text-center">
          <Cpu className="w-8 h-8 text-gray-300 mx-auto mb-2" />
          <p className="text-sm text-gray-500">No LLM calls recorded yet.</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="px-4 py-2 font-medium">When</th>
                <th className="px-4 py-2 font-medium">Op</th>
                <th className="px-4 py-2 font-medium">Provider / Model</th>
                <th className="px-4 py-2 font-medium text-right">In</th>
                <th className="px-4 py-2 font-medium text-right">Out</th>
                <th className="px-4 py-2 font-medium text-right">Total</th>
                <th className="px-4 py-2 font-medium text-right">Time</th>
                <th className="px-4 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {entries.map(e => (
                <tr key={e.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50">
                  <td className="px-4 py-2 text-gray-600 whitespace-nowrap">{fmtTime(e.created_at)}</td>
                  <td className="px-4 py-2">
                    <span className={`inline-block px-2 py-0.5 rounded border text-xs font-medium ${OP_COLOR[e.operation] ?? 'border-gray-200 bg-gray-50 text-gray-700'}`}>
                      {e.operation}
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    <div className="font-medium text-gray-900">{e.provider_id}</div>
                    <div className="text-xs text-gray-500 font-mono">{e.model_id}</div>
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums text-gray-700">{fmtNum(e.input_tokens)}</td>
                  <td className="px-4 py-2 text-right tabular-nums text-gray-700">{fmtNum(e.output_tokens)}</td>
                  <td className="px-4 py-2 text-right tabular-nums font-medium text-gray-900">{fmtNum(e.total_tokens)}</td>
                  <td className="px-4 py-2 text-right tabular-nums text-gray-600">{fmtDuration(e.duration_ms)}</td>
                  <td className="px-4 py-2">
                    {e.ok ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" /> ok
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center gap-1 text-red-700 cursor-help"
                        title={e.error ?? 'error'}
                      >
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span className="truncate max-w-[260px]">{e.error ?? 'error'}</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
