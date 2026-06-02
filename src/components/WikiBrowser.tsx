'use client'
import { useEffect, useState, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { FileText, ChevronRight, FolderOpen, Folder, ExternalLink, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'
import 'github-markdown-css/github-markdown-light.css'

interface TreeNode {
  path: string
  name: string
  title: string
}

interface SourceRef {
  id: number
  filename: string
  relative_path: string
  status: string
  ingested_at: string | null
}

interface PageData {
  path: string
  body: string
  frontmatter: Record<string, string>
  sources?: SourceRef[]
}

function groupPages(pages: TreeNode[]) {
  const root: TreeNode[] = []
  const groups: Record<string, TreeNode[]> = {}
  for (const p of pages) {
    const parts = p.path.split('/')
    if (parts.length === 1) root.push(p)
    else (groups[parts[0]] ??= []).push(p)
  }
  return { root, groups }
}

function slugToWikiPath(slug: string): string {
  const s = slug.trim()
  if (s.includes('/')) return s + (s.endsWith('.md') ? '' : '.md')
  return 'topics/' + s.toLowerCase().replace(/\s+/g, '-') + '.md'
}

function transformWikilinks(md: string): string {
  return md.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target: string, label?: string) => {
    const wikPath = slugToWikiPath(target.trim())
    const display = label?.trim() ?? target.trim()
    return `[${display}](wiki://${wikPath})`
  })
}

export function WikiBrowser() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const currentPath = searchParams.get('p') ?? 'index.md'

  const [pages, setPages]     = useState<TreeNode[]>([])
  const [page, setPage]       = useState<PageData | null>(null)
  const [loading, setLoading] = useState(false)
  const [openFolders, setOpenFolders] = useState<Set<string>>(new Set(['topics', 'sources']))
  const [vaultBase, setVaultBase] = useState<string>('')

  const loadPages = useCallback(async () => {
    const res = await fetch('/api/wiki/pages')
    const data = await res.json()
    setPages(data.pages ?? [])
  }, [])

  const loadPage = useCallback(async (p: string) => {
    setLoading(true)
    try {
      const res = await fetch(`/api/wiki/content?p=${encodeURIComponent(p)}`)
      setPage(res.ok ? await res.json() : null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadPages() }, [loadPages])
  useEffect(() => { loadPage(currentPath) }, [currentPath, loadPage])
  useEffect(() => {
    fetch('/api/settings')
      .then(r => r.json())
      .then(d => setVaultBase(d.vault?.path ?? ''))
      .catch(() => {})
  }, [])

  function navigate(p: string) {
    router.push(`/wiki/browse?p=${encodeURIComponent(p)}`)
  }

  function toggleFolder(dir: string) {
    setOpenFolders(prev => {
      const next = new Set(prev)
      if (next.has(dir)) next.delete(dir); else next.add(dir)
      return next
    })
  }

  const { root, groups } = groupPages(pages)
  const obsidianPath = page && vaultBase
    ? `obsidian://open?path=${encodeURIComponent(vaultBase + '/wiki/' + page.path)}`
    : ''

  return (
    <div className="flex flex-1 min-h-screen overflow-hidden">
      {/* Sidebar */}
      <aside className="w-56 shrink-0 border-r border-gray-100 bg-white flex flex-col overflow-y-auto">
        <div className="px-3 py-3 border-b border-gray-100 flex items-center justify-between">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Wiki Pages</span>
          <button onClick={loadPages} title="Refresh" className="text-gray-300 hover:text-gray-600">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        <nav className="flex-1 py-2 px-2 space-y-0.5">
          {root.map(p => (
            <button key={p.path} onClick={() => navigate(p.path)}
              className={cn(
                'w-full flex items-center gap-1.5 px-2 py-1.5 rounded text-xs text-left transition-colors',
                currentPath === p.path ? 'bg-indigo-50 text-indigo-700 font-medium' : 'text-gray-600 hover:bg-gray-50'
              )}
            >
              <FileText className="w-3.5 h-3.5 shrink-0 text-gray-400" />
              <span className="truncate">{p.title}</span>
            </button>
          ))}

          {Object.entries(groups).sort().map(([dir, items]) => (
            <div key={dir}>
              <button onClick={() => toggleFolder(dir)}
                className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded text-xs text-gray-500 hover:text-gray-700 hover:bg-gray-50 transition-colors font-medium uppercase tracking-wide">
                {openFolders.has(dir)
                  ? <><FolderOpen className="w-3.5 h-3.5 shrink-0" /><span className="flex-1 text-left">{dir}</span><ChevronRight className="w-3 h-3 rotate-90" /></>
                  : <><Folder className="w-3.5 h-3.5 shrink-0" /><span className="flex-1 text-left">{dir}</span><ChevronRight className="w-3 h-3" /></>
                }
              </button>
              {openFolders.has(dir) && (
                <div className="ml-3 pl-2 border-l border-gray-100 space-y-0.5 mb-1">
                  {items.map(p => (
                    <button key={p.path} onClick={() => navigate(p.path)}
                      className={cn(
                        'w-full flex items-center gap-1.5 px-2 py-1 rounded text-xs text-left transition-colors',
                        currentPath === p.path ? 'bg-indigo-50 text-indigo-700 font-medium' : 'text-gray-600 hover:bg-gray-50'
                      )}
                    >
                      <FileText className="w-3 h-3 shrink-0 text-gray-400" />
                      <span className="truncate">{p.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}

          {pages.length === 0 && (
            <p className="px-2 py-4 text-xs text-gray-400 text-center">
              No wiki pages yet.<br />Ingest a source to create some.
            </p>
          )}
        </nav>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto bg-gray-50">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full" />
          </div>
        ) : page ? (
          <div className="max-w-3xl mx-auto px-8 py-8">
            <div className="flex items-center justify-between mb-6">
              <p className="text-xs font-mono text-gray-400">wiki/{page.path}</p>
              {obsidianPath && (
                <a href={obsidianPath}
                  className="flex items-center gap-1.5 text-xs text-indigo-600 hover:text-indigo-800 transition-colors"
                  title="Open in Obsidian">
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open in Obsidian
                </a>
              )}
            </div>

            <div className="bg-white rounded-xl border border-gray-100 shadow-sm px-8 py-8">
              <div className="markdown-body">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    a({ href, children, ...props }) {
                      if (href?.startsWith('wiki://')) {
                        const target = href.slice(7)
                        return (
                          <button
                            onClick={() => navigate(target)}
                            className="text-indigo-600 hover:underline font-medium"
                            {...(props as React.ButtonHTMLAttributes<HTMLButtonElement>)}
                          >
                            {children}
                          </button>
                        )
                      }
                      return <a href={href} target="_blank" rel="noreferrer" {...props}>{children}</a>
                    },
                  }}
                >
                  {transformWikilinks(page.body)}
                </ReactMarkdown>
              </div>
            </div>

            {page.sources && page.sources.length > 0 && (
              <div className="mt-6 bg-white rounded-xl border border-gray-100 shadow-sm px-8 py-6">
                <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                  Sources ({page.sources.length})
                </h3>
                <ul className="space-y-2">
                  {page.sources.map(s => (
                    <li key={s.id} className="flex items-center justify-between gap-3 text-sm">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 shrink-0 text-gray-400" />
                        <a
                          href={`/api/sources/${s.id}/raw`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-indigo-600 hover:underline truncate"
                          title={s.relative_path}
                        >
                          {s.filename}
                        </a>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 text-xs text-gray-400">
                        {s.ingested_at && (
                          <span title={`Ingested ${s.ingested_at}`}>
                            {s.ingested_at.slice(0, 10)}
                          </span>
                        )}
                        <a
                          href={`/api/sources/${s.id}/raw?download=1`}
                          className="text-gray-400 hover:text-gray-700"
                          title="Download original"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-64 gap-2 text-gray-400">
            <FileText className="w-8 h-8" />
            <p className="text-sm">Page not found</p>
            <p className="text-xs">It may not have been ingested yet</p>
          </div>
        )}
      </main>
    </div>
  )
}
