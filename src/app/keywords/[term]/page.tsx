'use client'
import { use, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, FileText, Tag, Loader2 } from 'lucide-react'

interface Backlink {
  path: string
  title: string
  snippet: string
  count: number
}

function termToTopicPath(term: string): string {
  const slug = term.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9\-]/g, '')
  return `topics/${slug}.md`
}

export default function KeywordDetailPage({ params }: { params: Promise<{ term: string }> }) {
  const { term: rawTerm } = use(params)
  const term = decodeURIComponent(rawTerm)

  const [backlinks, setBacklinks] = useState<Backlink[] | null>(null)
  const [topicExists, setTopicExists] = useState<boolean | null>(null)
  const topicPath = termToTopicPath(term)

  useEffect(() => {
    let cancelled = false
    fetch(`/api/keywords/${encodeURIComponent(term)}/backlinks`)
      .then(r => r.json())
      .then(d => { if (!cancelled) setBacklinks(d.backlinks ?? []) })
      .catch(() => { if (!cancelled) setBacklinks([]) })

    // Probe whether a dedicated topic page exists
    fetch(`/api/wiki/content?p=${encodeURIComponent(topicPath)}`)
      .then(r => { if (!cancelled) setTopicExists(r.ok) })
      .catch(() => { if (!cancelled) setTopicExists(false) })

    return () => { cancelled = true }
  }, [term, topicPath])

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-100 px-6 py-4">
        <div className="flex items-center gap-3">
          <Link
            href="/keywords"
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
            title="Back to keywords"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <Tag className="w-5 h-5 text-indigo-500" />
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-gray-900 truncate">
              <span className="text-gray-400 font-normal">[[</span>
              {term}
              <span className="text-gray-400 font-normal">]]</span>
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Pages that reference this keyword
            </p>
          </div>
        </div>
      </header>

      <div className="flex-1 px-6 py-6 max-w-4xl w-full mx-auto space-y-4">
        {/* Topic-page link (if any) */}
        {topicExists && (
          <Link
            href={`/wiki/browse?p=${encodeURIComponent('wiki/' + topicPath)}`}
            className="flex items-center gap-3 px-4 py-3 bg-white rounded-xl border border-indigo-200 hover:border-indigo-300 hover:shadow-sm transition-all"
          >
            <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium text-gray-900">Open dedicated topic page</p>
              <p className="text-xs text-gray-500 font-mono">wiki/{topicPath}</p>
            </div>
          </Link>
        )}

        {/* Backlinks */}
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100 flex items-center gap-2">
            <h2 className="font-semibold text-gray-900 text-sm">Referenced in</h2>
            {backlinks && (
              <span className="text-xs text-gray-400">
                {backlinks.length} page{backlinks.length !== 1 ? 's' : ''}
              </span>
            )}
          </div>

          {backlinks === null ? (
            <div className="px-5 py-12 flex justify-center text-gray-400">
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
          ) : backlinks.length === 0 ? (
            <div className="px-5 py-12 text-center text-gray-400 text-sm">
              No pages reference this keyword.
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {backlinks.map(b => (
                <li key={b.path}>
                  <Link
                    href={`/wiki/browse?p=${encodeURIComponent('wiki/' + b.path)}`}
                    className="block px-5 py-3 hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-3 mb-1">
                      <span className="text-sm font-medium text-gray-900 truncate">{b.title}</span>
                      <span className="text-[11px] text-gray-400 shrink-0">
                        {b.count} mention{b.count !== 1 ? 's' : ''}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 line-clamp-2 mb-1">{b.snippet}</p>
                    <p className="text-[11px] font-mono text-gray-400">wiki/{b.path}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
