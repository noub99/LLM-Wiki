import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import fs from 'fs'
import { WIKI_DIR, walkDir, ensureVaultStructure } from '@/lib/vault'

interface Backlink {
  path: string         // e.g. "topics/foo.md"
  title: string
  snippet: string      // surrounding text around the first match
  count: number        // number of times the term appears
}

// GET /api/keywords/[term]/backlinks — pages that reference [[term]]
// (or contain the term as plain text, case-insensitive).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ term: string }> }) {
  ensureVaultStructure()
  const { term: rawTerm } = await params
  const term = decodeURIComponent(rawTerm).trim()
  if (!term) return NextResponse.json({ term, backlinks: [] })

  const files = walkDir(WIKI_DIR).filter(f => f.endsWith('.md'))
  const termLower = term.toLowerCase()
  const wikilinkRe = new RegExp(
    `\\[\\[\\s*${escapeRegExp(term)}(?:\\s*\\|[^\\]]+)?\\s*\\]\\]`,
    'gi',
  )

  const backlinks: Backlink[] = []
  for (const rel of files) {
    const abs = path.join(WIKI_DIR, rel)
    let content: string
    try { content = fs.readFileSync(abs, 'utf8') } catch { continue }

    const linkMatches = content.match(wikilinkRe)
    const linkCount = linkMatches?.length ?? 0
    // Fall back to plain-text occurrence so backlinks work even when the
    // referencing page didn't bother to wrap the term in [[]].
    const lower = content.toLowerCase()
    let plainCount = 0
    if (linkCount === 0) {
      let pos = 0
      while ((pos = lower.indexOf(termLower, pos)) !== -1) {
        plainCount++
        pos += termLower.length
      }
    }
    const count = linkCount > 0 ? linkCount : plainCount
    if (count === 0) continue

    // Find first occurrence for snippet
    const firstIdx = linkCount > 0
      ? content.search(wikilinkRe)
      : lower.indexOf(termLower)
    const start = Math.max(0, firstIdx - 60)
    const end = Math.min(content.length, firstIdx + term.length + 100)
    let snippet = content.slice(start, end).replace(/\s+/g, ' ').trim()
    if (start > 0) snippet = '… ' + snippet
    if (end < content.length) snippet = snippet + ' …'

    // Title from first H1 / frontmatter / filename
    const title = extractTitle(content) ?? path.basename(rel, '.md')

    backlinks.push({
      path: rel.split(path.sep).join('/'),
      title,
      snippet,
      count,
    })
  }

  backlinks.sort((a, b) => b.count - a.count)
  return NextResponse.json({ term, backlinks })
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function extractTitle(content: string): string | null {
  const noFm = content.replace(/^---\n[\s\S]*?\n---\n?/, '')
  const h1 = noFm.match(/^#\s+(.+)$/m)
  if (h1) return h1[1].trim()
  const fm = content.match(/^---\n([\s\S]*?)\n---/)
  if (fm) {
    const t = fm[1].match(/^title:\s*["']?(.+?)["']?\s*$/m)
    if (t) return t[1].trim()
  }
  return null
}
