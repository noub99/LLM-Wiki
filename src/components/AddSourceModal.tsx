'use client'
import { useCallback, useState } from 'react'
import { useDropzone } from 'react-dropzone'
import { Upload, X, FileText, Link, Loader2 } from 'lucide-react'
import { cn, formatBytes } from '@/lib/utils'
import { CategoryMultiSelect } from './CategoryMultiSelect'
import type { Category } from '@/lib/types'

interface Props {
  categories: Category[]
  onSuccess: () => void
  onClose: () => void
}

const SUBFOLDERS = ['', 'articles', 'papers', 'clips', 'notes', 'data']
type Tab = 'file' | 'url'

export function AddSourceModal({ categories, onSuccess, onClose }: Props) {
  const [tab, setTab] = useState<Tab>('file')

  // ── File upload state ──────────────────────────────────────────────
  const [files, setFiles] = useState<File[]>([])
  const [subfolder, setSubfolder] = useState<string>('')

  // ── Shared ─────────────────────────────────────────────────────────
  const [categoryIds, setCategoryIds] = useState<number[]>([])
  const [busy, setBusy]   = useState(false)
  const [error, setError] = useState<string | null>(null)

  // ── URL import state ───────────────────────────────────────────────
  const [urlInput, setUrlInput] = useState('')

  const onDrop = useCallback((accepted: File[]) => {
    setFiles(prev => {
      const names = new Set(prev.map(f => f.name))
      return [...prev, ...accepted.filter(f => !names.has(f.name))]
    })
  }, [])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop, multiple: true })

  function removeFile(name: string) {
    setFiles(prev => prev.filter(f => f.name !== name))
  }

  async function handleUpload() {
    if (!files.length) return
    setBusy(true); setError(null)
    try {
      const form = new FormData()
      files.forEach(f => form.append('files', f))
      for (const id of categoryIds) form.append('category_ids', String(id))
      if (subfolder)  form.append('subfolder', subfolder)
      const res = await fetch('/api/sources', { method: 'POST', body: form })
      const data = await res.json()
      if (!res.ok && data.error) throw new Error(data.error)
      if (data.errors?.length) setError(data.errors.join('\n'))
      if (data.added?.length)  onSuccess()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleUrlImport() {
    if (!urlInput.trim()) return
    setBusy(true); setError(null)
    try {
      const res = await fetch('/api/sources/import-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlInput.trim(), categoryIds }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Import failed')
      onSuccess()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg mx-4 p-6 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Add Source</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
          {(['file', 'url'] as Tab[]).map(t => (
            <button
              key={t}
              onClick={() => { setTab(t); setError(null) }}
              className={cn(
                'flex-1 flex items-center justify-center gap-1.5 py-1.5 text-sm font-medium rounded-md transition-colors',
                tab === t ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'
              )}
            >
              {t === 'file' ? <Upload className="w-3.5 h-3.5" /> : <Link className="w-3.5 h-3.5" />}
              {t === 'file' ? 'Upload File' : 'Import URL'}
            </button>
          ))}
        </div>

        {tab === 'file' ? (
          <>
            {/* Dropzone */}
            <div
              {...getRootProps()}
              className={cn(
                'border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors',
                isDragActive
                  ? 'border-indigo-400 bg-indigo-50'
                  : 'border-gray-200 hover:border-indigo-300 hover:bg-gray-50'
              )}
            >
              <input {...getInputProps()} />
              <Upload className="w-8 h-8 mx-auto text-gray-400 mb-2" />
              <p className="text-sm text-gray-600">
                {isDragActive ? 'Drop files here…' : 'Drag & drop files, or click to select'}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                MD, PDF, TXT, images, CSV, JSON, YAML, HTML, EPUB
              </p>
            </div>

            {files.length > 0 && (
              <ul className="space-y-1 max-h-32 overflow-y-auto">
                {files.map(f => (
                  <li key={f.name} className="flex items-center justify-between text-sm bg-gray-50 rounded px-3 py-1.5">
                    <span className="flex items-center gap-2 text-gray-700 truncate">
                      <FileText className="w-4 h-4 text-gray-400 shrink-0" />
                      <span className="truncate">{f.name}</span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0 ml-2">
                      <span className="text-xs text-gray-400">{formatBytes(f.size)}</span>
                      <button onClick={() => removeFile(f.name)} className="text-gray-300 hover:text-red-400">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Categories</label>
                <CategoryMultiSelect
                  categories={categories}
                  selectedIds={categoryIds}
                  onChange={setCategoryIds}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Sub-folder in raw/</label>
                <select value={subfolder} onChange={e => setSubfolder(e.target.value)}
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500">
                  {SUBFOLDERS.map(s => <option key={s} value={s}>{s || '(root)'}</option>)}
                </select>
              </div>
            </div>
          </>
        ) : (
          <>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Article / page URL</label>
              <input
                type="url"
                value={urlInput}
                onChange={e => setUrlInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleUrlImport()}
                placeholder="https://example.com/article"
                className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                autoFocus
              />
              <p className="mt-1 text-xs text-gray-400">
                The page will be fetched, extracted with Mozilla Readability, and saved to <code className="bg-gray-100 px-1 rounded">raw/clips/</code>.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Categories</label>
              <CategoryMultiSelect
                categories={categories}
                selectedIds={categoryIds}
                onChange={setCategoryIds}
              />
            </div>
          </>
        )}

        {error && (
          <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2 whitespace-pre-wrap">{error}</p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose}
            className="px-4 py-2 text-sm rounded-lg text-gray-600 hover:bg-gray-100 transition-colors">
            Cancel
          </button>
          {tab === 'file' ? (
            <button onClick={handleUpload} disabled={!files.length || busy}
              className="px-4 py-2 text-sm rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {busy ? 'Uploading…' : `Add ${files.length || ''} File${files.length !== 1 ? 's' : ''}`}
            </button>
          ) : (
            <button onClick={handleUrlImport} disabled={!urlInput.trim() || busy}
              className="px-4 py-2 text-sm rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {busy ? 'Importing…' : 'Import'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
