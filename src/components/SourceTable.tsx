'use client'
import { useState } from 'react'
import { Pencil, Trash2, Sparkles, Loader2 } from 'lucide-react'
import { StatusBadge, CategoryBadge } from './Badges'
import { CategoryMultiSelect } from './CategoryMultiSelect'
import { IngestPreviewModal, type PreviewData } from './IngestPreviewModal'
import { formatBytes, formatDate } from '@/lib/utils'
import type { Source, Category, IngestStatus } from '@/lib/types'

interface Props {
  sources: Source[]
  categories: Category[]
  onRefresh: () => void
}

export function SourceTable({ sources, categories, onRefresh }: Props) {
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editCatIds, setEditCatIds] = useState<number[]>([])
  const [editStatus, setEditStatus] = useState<string>('')
  const [editNotes, setEditNotes] = useState<string>('')
  const [ingestingId, setIngestingId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<PreviewData | null>(null)

  function startEdit(s: Source) {
    setEditingId(s.id)
    setEditCatIds(s.categories?.map(c => c.id) ?? (s.category_id != null ? [s.category_id] : []))
    setEditStatus(s.status)
    setEditNotes(s.notes ?? '')
  }

  async function saveEdit(id: number) {
    await fetch(`/api/sources/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category_ids: editCatIds,
        status: editStatus,
        notes: editNotes || null,
      }),
    })
    setEditingId(null)
    onRefresh()
  }

  async function deleteSource(id: number) {
    if (!confirm('Delete this source? This will remove the source file and any wiki pages it created.')) return
    await fetch(`/api/sources/${id}`, { method: 'DELETE' })
    onRefresh()
  }

  async function ingestSource(id: number) {
    setIngestingId(id)
    setError(null)
    try {
      const res = await fetch('/api/ingest/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceId: id }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Ingest preview failed')
      setPreview(data as PreviewData)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ingest failed')
    } finally {
      setIngestingId(null)
    }
  }

  if (sources.length === 0) {
    return (
      <div className="text-center py-16 text-gray-400">
        <p className="text-sm">No sources found. Add your first source above.</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700 flex items-start justify-between gap-2">
          <span className="whitespace-pre-wrap">{error}</span>
          <button onClick={() => setError(null)} className="text-red-400 hover:text-red-600 shrink-0">
            ✕
          </button>
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-gray-100">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-100 bg-gray-50 text-left">
            <th className="px-4 py-3 font-medium text-gray-500 w-2/5">File</th>
            <th className="px-4 py-3 font-medium text-gray-500">Category</th>
            <th className="px-4 py-3 font-medium text-gray-500">Status</th>
            <th className="px-4 py-3 font-medium text-gray-500">Size</th>
            <th className="px-4 py-3 font-medium text-gray-500">Added</th>
            <th className="px-4 py-3 font-medium text-gray-500">Ingested</th>
            <th className="px-4 py-3 font-medium text-gray-500 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {sources.map(s => (
            <tr key={s.id} className="hover:bg-gray-50 transition-colors">
              {editingId === s.id ? (
                // ── Edit row ──────────────────────────────────────────
                <>
                  <td className="px-4 py-2" colSpan={2}>
                    <div className="space-y-1">
                      <p className="font-medium text-gray-800 truncate">{s.filename}</p>
                      <p className="text-xs text-gray-400 font-mono truncate">{s.relative_path}</p>
                      <input
                        value={editNotes}
                        onChange={e => setEditNotes(e.target.value)}
                        placeholder="Notes (optional)"
                        className="w-full mt-1 text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                      />
                    </div>
                  </td>
                  <td className="px-4 py-2">
                    <CategoryMultiSelect
                      categories={categories}
                      selectedIds={editCatIds}
                      onChange={setEditCatIds}
                      compact
                    />
                  </td>
                  <td className="px-4 py-2">
                    <select
                      value={editStatus}
                      onChange={e => setEditStatus(e.target.value)}
                      className="text-xs border border-gray-200 rounded px-2 py-1 w-full focus:outline-none focus:ring-1 focus:ring-indigo-400"
                    >
                      {(['pending','ingested','failed','skipped'] as IngestStatus[]).map(st => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-2 text-gray-400 text-xs">{formatBytes(s.file_size)}</td>
                  <td className="px-4 py-2 text-gray-400 text-xs">{formatDate(s.added_at)}</td>
                  <td className="px-4 py-2" colSpan={2}>
                    <div className="flex gap-2 justify-end">
                      <button
                        onClick={() => setEditingId(null)}
                        className="px-2 py-1 text-xs rounded text-gray-500 hover:bg-gray-100"
                      >Cancel</button>
                      <button
                        onClick={() => saveEdit(s.id)}
                        className="px-2 py-1 text-xs rounded bg-indigo-600 text-white hover:bg-indigo-700"
                      >Save</button>
                    </div>
                  </td>
                </>
              ) : (
                // ── Read row ──────────────────────────────────────────
                <>
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-800 truncate max-w-xs" title={s.filename}>{s.filename}</p>
                    <p className="text-xs text-gray-400 font-mono truncate max-w-xs" title={s.relative_path}>{s.relative_path}</p>
                    {s.notes && <p className="text-xs text-gray-500 mt-0.5 italic truncate">{s.notes}</p>}
                  </td>
                  <td className="px-4 py-3">
                    {s.categories && s.categories.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {s.categories.map(c => (
                          <CategoryBadge key={c.id} name={c.name} color={c.color} />
                        ))}
                      </div>
                    ) : s.category_name ? (
                      <CategoryBadge name={s.category_name} color={s.category_color!} />
                    ) : (
                      <span className="text-xs text-gray-300">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={s.status} /></td>
                  <td className="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">{formatBytes(s.file_size)}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">{formatDate(s.added_at)}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">
                    {s.ingested_at ? (
                      <span title={formatDate(s.ingested_at)}>
                        {formatDate(s.ingested_at)}
                        {s.wiki_pages_touched > 0 && (
                          <span className="ml-1 text-indigo-400">({s.wiki_pages_touched} pages)</span>
                        )}
                      </span>
                    ) : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button
                        onClick={() => ingestSource(s.id)}
                        disabled={ingestingId === s.id}
                        title={s.status === 'ingested' ? 'Re-ingest' : 'Ingest with active LLM'}
                        className={`p-1.5 rounded transition-colors disabled:opacity-50 ${
                          s.status === 'ingested'
                            ? 'text-gray-300 hover:bg-purple-50 hover:text-purple-400'
                            : 'text-gray-400 hover:bg-purple-50 hover:text-purple-600'
                        }`}
                      >
                        {ingestingId === s.id
                          ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          : <Sparkles className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        onClick={() => startEdit(s)}
                        title="Edit"
                        className="p-1.5 rounded hover:bg-indigo-50 text-gray-400 hover:text-indigo-600 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => deleteSource(s.id)}
                        title="Remove"
                        className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-500 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      </div>

      {preview && (
        <IngestPreviewModal
          data={preview}
          onClose={() => setPreview(null)}
          onApplied={onRefresh}
        />
      )}
    </div>
  )
}
