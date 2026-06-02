import path from 'path'
import fs from 'fs'
import { WIKI_DIR, walkDir } from './vault'

export interface WikiPageMeta {
  /** Path relative to vault root, e.g. "wiki/topics/foo.md" */
  path: string
  title: string
  /** First non-empty paragraph after the H1, truncated */
  excerpt: string
}

const FRONTMATTER_RE = /^---\n([\s\S]*?)\n---\n?/

function extractTitle(content: string, fallback: string): string {
  const noFm = content.replace(FRONTMATTER_RE, '')
  const h1 = noFm.match(/^#\s+(.+)$/m)
  if (h1) return h1[1].trim()
  return fallback
}

function extractExcerpt(content: string, maxChars = 200): string {
  const noFm = content.replace(FRONTMATTER_RE, '')
  // Strip H1, blockquotes, then take first paragraph
  const lines = noFm.split('\n').map(l => l.trim()).filter(l =>
    l && !l.startsWith('#') && !l.startsWith('>')
  )
  const text = lines.join(' ').replace(/\s+/g, ' ')
  return text.length > maxChars ? text.slice(0, maxChars) + '…' : text
}

/**
 * List every markdown page in wiki/ with its title + excerpt.
 * Used to give the ingestion LLM a sense of what already exists.
 */
export function listWikiPages(): WikiPageMeta[] {
  const files = walkDir(WIKI_DIR).filter(f => f.endsWith('.md'))
  const pages: WikiPageMeta[] = []
  for (const rel of files) {
    const abs = path.join(WIKI_DIR, rel)
    let content = ''
    try { content = fs.readFileSync(abs, 'utf8') } catch { continue }
    const fallback = path.basename(rel, '.md')
    pages.push({
      path: path.posix.join('wiki', rel.split(path.sep).join('/')),
      title: extractTitle(content, fallback),
      excerpt: extractExcerpt(content),
    })
  }
  return pages
}

/** Read a wiki page (relative to vault root, e.g. "wiki/topics/foo.md") */
export function readWikiPage(relPath: string): string | null {
  // Path safety: must stay under wiki/
  const norm = path.posix.normalize(relPath)
  if (!norm.startsWith('wiki/') || norm.includes('..')) return null
  const abs = path.join(WIKI_DIR, norm.slice('wiki/'.length))
  if (!fs.existsSync(abs)) return null
  return fs.readFileSync(abs, 'utf8')
}
