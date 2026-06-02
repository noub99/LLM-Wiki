'use client'
import { useState } from 'react'
import { X, FilePlus2, FileEdit, FilePlus, Loader2, Check, AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react'

export interface PreviewOp {
  op: 'create' | 'update' | 'append'
  path: string
  content: string
  reason: string
  currentContent: string
  exists: boolean
}

export interface PreviewData {
  sourceId: number
  filename: string
  provider: string
  model: string
  notes: string
  operations: PreviewOp[]
}

interface Props {
  data: PreviewData
  onClose: () => void
  onApplied: () => void
}

const OP_META = {
  create: { icon: FilePlus2, label: 'Create', color: 'text-green-600',  bg: 'bg-green-50',  border: 'border-green-200' },
  update: { icon: FileEdit,  label: 'Update', color: 'text-amber-600',  bg: 'bg-amber-50',  border: 'border-amber-200' },
  append: { icon: FilePlus,  label: 'Append', color: 'text-indigo-600', bg: 'bg-indigo-50', border: 'border-indigo-200' },
}

export function IngestPreviewModal({ data, onClose, onApplied }: Props) {
  // Each op gets local enabled flag + editable content
  const [ops, setOps] = useState(data.operations.map(o => ({ ...o, enabled: true })))
  const [expanded, setExpanded] = useState<Set<number>>(new Set([0]))
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ appliedCount: number; totalCount: number } | null>(null)

  function toggleExpanded(i: number) {
    const next = new Set(expanded)
    if (next.has(i)) next.delete(i); else next.add(i)
    setExpanded(next)
  }

  function updateOp(i: number, patch: Partial<typeof ops[0]>) {
    setOps(ops.map((o, idx) => idx === i ? { ...o, ...patch } : o))
  }

  async function apply() {
    setApplying(true)
    setError(null)
    const enabled = ops.filter(o => o.enabled).map(({ enabled: _e, currentContent: _c, exists: _x, ...op }) => op)
    try {
      const res = await fetch('/api/ingest/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceId: data.sourceId,
          filename: data.filename,
          provider: data.provider,
          model: data.model,
          notes: data.notes,
          operations: enabled,
        }),
      })
      const j = await res.json()
      if (!res.ok) throw new Error(j.error ?? 'Apply failed')
      setResult({ appliedCount: j.appliedCount, totalCount: j.totalCount })
      onApplied()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Apply failed')
    } finally {
      setApplying(false)
    }
  }

  const enabledCount = ops.filter(o => o.enabled).length

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Review Ingest Plan</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              <span className="font-mono">{data.filename}</span> · {data.provider} / {data.model}
            </p>
            {data.notes && <p className="text-xs text-gray-600 mt-1 italic">{data.notes}</p>}
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Result banner */}
        {result && (
          <div className="px-6 py-3 bg-green-50 border-b border-green-200 text-sm text-green-800 flex items-center gap-2">
            <Check className="w-4 h-4" />
            Applied {result.appliedCount} of {result.totalCount} operations.
          </div>
        )}

        {error && (
          <div className="px-6 py-3 bg-red-50 border-b border-red-200 text-sm text-red-700 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {ops.map((op, i) => {
            const meta = OP_META[op.op]
            const Icon = meta.icon
            const isOpen = expanded.has(i)
            const collision = op.op === 'create' && op.exists

            return (
              <div key={i} className={`rounded-lg border ${meta.border} ${op.enabled ? '' : 'opacity-50'}`}>
                <div className={`flex items-center gap-2 px-3 py-2 ${meta.bg}`}>
                  <input
                    type="checkbox"
                    checked={op.enabled}
                    onChange={e => updateOp(i, { enabled: e.target.checked })}
                    className="w-4 h-4 rounded"
                  />
                  <button onClick={() => toggleExpanded(i)} className="text-gray-500 hover:text-gray-700">
                    {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                  <Icon className={`w-4 h-4 ${meta.color}`} />
                  <span className={`text-xs font-semibold uppercase tracking-wide ${meta.color}`}>{meta.label}</span>
                  <code className="text-xs font-mono text-gray-700 truncate flex-1">{op.path}</code>
                  {collision && (
                    <span title="File already exists — will overwrite" className="text-xs text-amber-700 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> exists
                    </span>
                  )}
                </div>

                <div className="px-3 py-2 text-xs text-gray-600 border-t border-gray-100">
                  <span className="font-medium">Reason:</span> {op.reason}
                </div>

                {isOpen && (
                  <div className="border-t border-gray-100 p-3 space-y-2">
                    {op.op !== 'create' && op.exists && (
                      <details className="text-xs">
                        <summary className="cursor-pointer text-gray-500 hover:text-gray-700">
                          Current content ({op.currentContent.length} chars)
                        </summary>
                        <pre className="mt-2 p-2 bg-gray-50 rounded text-xs whitespace-pre-wrap font-mono text-gray-600 max-h-48 overflow-y-auto">
                          {op.currentContent || '(empty)'}
                        </pre>
                      </details>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        {op.op === 'append' ? 'Content to append' : 'New content'}
                        <span className="text-gray-400 ml-1">(editable)</span>
                      </label>
                      <textarea
                        value={op.content}
                        onChange={e => updateOp(i, { content: e.target.value })}
                        rows={Math.min(20, Math.max(6, op.content.split('\n').length))}
                        className="w-full text-xs font-mono border border-gray-200 rounded p-2 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                      />
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between">
          <p className="text-xs text-gray-500">
            {enabledCount} of {ops.length} operations selected
          </p>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm rounded-lg text-gray-600 hover:bg-gray-100"
            >
              {result ? 'Close' : 'Cancel'}
            </button>
            {!result && (
              <button
                onClick={apply}
                disabled={applying || enabledCount === 0}
                className="px-4 py-2 text-sm rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-2"
              >
                {applying && <Loader2 className="w-4 h-4 animate-spin" />}
                Apply {enabledCount} {enabledCount === 1 ? 'change' : 'changes'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
