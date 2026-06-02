import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import fs from 'fs'
import { WIKI_DIR, ensureVaultStructure } from '@/lib/vault'
import { getDb } from '@/lib/db'

interface SourceRef {
  id: number
  filename: string
  relative_path: string
  status: string
  ingested_at: string | null
}

// GET /api/wiki/content?p=topics/foo.md
export async function GET(req: NextRequest) {
  ensureVaultStructure()
  const p = req.nextUrl.searchParams.get('p')
  if (!p) return NextResponse.json({ error: 'Missing p param' }, { status: 400 })

  // Safety: path must stay within wiki dir
  const norm = path.posix.normalize(p)
  if (norm.includes('..') || norm.startsWith('/')) {
    return NextResponse.json({ error: 'Invalid path' }, { status: 400 })
  }

  const abs = path.join(WIKI_DIR, norm)
  if (!fs.existsSync(abs) || !abs.endsWith('.md')) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const raw = fs.readFileSync(abs, 'utf8')

  // Parse frontmatter
  let frontmatter: Record<string, string> = {}
  let body = raw
  if (raw.startsWith('---\n')) {
    const end = raw.indexOf('\n---\n', 4)
    if (end !== -1) {
      const fm = raw.slice(4, end)
      body = raw.slice(end + 5)
      fm.split('\n').forEach(line => {
        const m = line.match(/^(\w+):\s*(.+)/)
        if (m) frontmatter[m[1]] = m[2].replace(/^["']|["']$/g, '')
      })
    }
  }

  return NextResponse.json({ path: norm, raw, body, frontmatter, sources: lookupSources(norm) })
}

/**
 * Find every source whose ingest created or updated this wiki page.
 * `wiki_path` in the DB is stored with the leading "wiki/" prefix
 * (e.g. "wiki/topics/foo.md"), while the API uses paths relative to
 * WIKI_DIR (e.g. "topics/foo.md"), so we prepend the prefix here.
 */
function lookupSources(relPath: string): SourceRef[] {
  try {
    const db = getDb()
    return db.prepare(`
      SELECT s.id, s.filename, s.relative_path, s.status, s.ingested_at
      FROM source_wiki_pages swp
      JOIN sources s ON s.id = swp.source_id
      WHERE swp.wiki_path = ?
      ORDER BY s.ingested_at DESC, s.id DESC
    `).all('wiki/' + relPath) as SourceRef[]
  } catch {
    return []
  }
}
