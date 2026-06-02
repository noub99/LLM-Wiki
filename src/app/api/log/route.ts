import { NextResponse } from 'next/server'
import { ensureVaultStructure, WIKI_DIR, VAULT_ROOT } from '@/lib/vault'
import { getDb } from '@/lib/db'
import path from 'path'
import fs from 'fs'

export interface LogEntry {
  date: string
  operation: 'ingest' | 'query' | 'lint'
  title: string
  details?: string
  raw: string
  /** For ingest entries: wiki topic pages this source created/touched */
  topics?: string[]
  /** For ingest entries: [[wikilink]] terms extracted during this ingest */
  keywords?: string[]
  /** Linked source row id (when matchable) */
  sourceId?: number
}

interface SourceMatch {
  id: number
  filename: string
  ingested_at: string | null
}

/** Build "filename → most-recently-ingested source id" map. */
function buildSourceIndex(): Map<string, number> {
  const db = getDb()
  const rows = db.prepare(`
    SELECT id, filename, ingested_at
    FROM sources
    WHERE ingested_at IS NOT NULL
    ORDER BY ingested_at ASC
  `).all() as SourceMatch[]
  const idx = new Map<string, number>()
  // Later rows overwrite earlier → ends up holding the most recent id per filename
  for (const r of rows) idx.set(r.filename, r.id)
  return idx
}

function getTopicsForSource(sourceId: number): string[] {
  const db = getDb()
  const rows = db.prepare(`
    SELECT wiki_path FROM source_wiki_pages
    WHERE source_id = ? AND wiki_path LIKE 'wiki/topics/%'
    ORDER BY wiki_path
  `).all(sourceId) as { wiki_path: string }[]
  return rows.map(r => {
    const slug = r.wiki_path.replace(/^wiki\/topics\//, '').replace(/\.md$/, '')
    return slug
  })
}

function getKeywordsForSource(sourceId: number): string[] {
  const db = getDb()
  const rows = db.prepare(`
    SELECT term FROM source_keywords
    WHERE source_id = ?
    ORDER BY term COLLATE NOCASE
  `).all(sourceId) as { term: string }[]
  return rows.map(r => r.term)
}

let backfillRan = false
/**
 * One-shot lazy backfill: for any ingested source that has no rows in
 * `source_keywords`, scan the wiki files it created and extract [[terms]].
 * Runs at most once per server process.
 */
function backfillSourceKeywordsOnce() {
  if (backfillRan) return
  backfillRan = true
  try {
    const db = getDb()
    const candidates = db.prepare(`
      SELECT s.id AS source_id
      FROM sources s
      WHERE s.ingested_at IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM source_keywords sk WHERE sk.source_id = s.id)
    `).all() as { source_id: number }[]
    if (candidates.length === 0) return

    const insertSourceKeyword = db.prepare(
      `INSERT OR IGNORE INTO source_keywords (source_id, term) VALUES (?, ?)`
    )
    const getPages = db.prepare(
      `SELECT wiki_path FROM source_wiki_pages WHERE source_id = ?`
    )
    const wikiLinkRegex = /\[\[([^\]|#]+?)(?:\|[^\]]*)?\]\]/g

    const tx = db.transaction((rows: { source_id: number }[]) => {
      for (const { source_id } of rows) {
        const pages = getPages.all(source_id) as { wiki_path: string }[]
        for (const { wiki_path } of pages) {
          const abs = path.join(VAULT_ROOT, wiki_path)
          if (!fs.existsSync(abs)) continue
          const content = fs.readFileSync(abs, 'utf8')
          for (const m of content.matchAll(wikiLinkRegex)) {
            const term = m[1].trim()
            if (term.includes('/')) continue
            insertSourceKeyword.run(source_id, term)
          }
        }
      }
    })
    tx(candidates)
  } catch (e) {
    console.error('[log] source_keywords backfill failed:', e)
  }
}

// GET /api/log
export async function GET() {
  ensureVaultStructure()

  const logPath = path.join(WIKI_DIR, 'log.md')
  if (!fs.existsSync(logPath)) {
    return NextResponse.json({
      entries: [],
      totalIngest: 0,
      totalQuery: 0,
      totalLint: 0,
    })
  }

  const content = fs.readFileSync(logPath, 'utf8')
  const entries: LogEntry[] = []

  // Parse log entries: ## [YYYY-MM-DD] operation | Title
  const pattern = /^## \[(\d{4}-\d{2}-\d{2})\]\s+(ingest|query|lint)\s*\|\s*(.+?)(?:\n|$)/gm
  let match
  while ((match = pattern.exec(content)) !== null) {
    const [fullMatch, date, operation, title] = match
    entries.push({
      date,
      operation: operation as 'ingest' | 'query' | 'lint',
      title: title.trim(),
      raw: fullMatch,
    })
  }

  // Enrich ingest entries with topics + keywords from the SQLite store
  backfillSourceKeywordsOnce()
  const sourceIdx = buildSourceIndex()
  for (const entry of entries) {
    if (entry.operation !== 'ingest') continue
    const sourceId = sourceIdx.get(entry.title)
    if (sourceId == null) continue
    entry.sourceId = sourceId
    entry.topics   = getTopicsForSource(sourceId)
    entry.keywords = getKeywordsForSource(sourceId)
  }

  // Sort by date descending (most recent first)
  entries.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

  return NextResponse.json({
    entries,
    totalIngest: entries.filter(e => e.operation === 'ingest').length,
    totalQuery: entries.filter(e => e.operation === 'query').length,
    totalLint: entries.filter(e => e.operation === 'lint').length,
  })
}
