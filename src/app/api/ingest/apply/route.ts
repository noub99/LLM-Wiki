import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { ensureVaultStructure } from '@/lib/vault'
import {
  applyIngestPlan,
  appendIngestLog,
  type FileOp,
} from '@/lib/ingest'

interface ApplyBody {
  sourceId: number
  filename: string
  provider: string
  model: string
  notes?: string
  operations: FileOp[]
}

// POST /api/ingest/apply — write the (possibly user-edited) plan to disk
export async function POST(req: NextRequest) {
  ensureVaultStructure()
  const body = await req.json() as ApplyBody

  if (!body.operations?.length) {
    return NextResponse.json({ error: 'No operations to apply' }, { status: 400 })
  }

  const applied = applyIngestPlan({ operations: body.operations, notes: body.notes })

  appendIngestLog({
    filename: body.filename,
    provider: body.provider,
    model: body.model,
    notes: body.notes,
    applied,
  })

  // Update source row
  const successCount = applied.filter(a => a.applied).length
  const db = getDb()
  db.prepare(`
    UPDATE sources
    SET status='ingested',
        ingested_at=datetime('now'),
        wiki_pages_touched=?
    WHERE id=?
  `).run(successCount, body.sourceId)

  // Record which wiki paths this source created or updated.
  // Tracking updates too lets the wiki UI show "contributed by" footers
  // even when this source only added paragraphs to an existing topic page.
  const insertPage = db.prepare(
    `INSERT OR IGNORE INTO source_wiki_pages (source_id, wiki_path) VALUES (?, ?)`
  )
  const touchedPaths = applied
    .filter(a => a.applied && (a.op === 'create' || a.op === 'update'))
    .map(a => a.path)
  for (const p of touchedPaths) {
    insertPage.run(body.sourceId, p)
  }

  // Extract [[keyword]] links from all applied content and accumulate in keywords table
  // for EVERY category this source belongs to (multi-cat support).
  const sourceCats = db.prepare(
    'SELECT category_id FROM source_categories WHERE source_id = ?'
  ).all(body.sourceId) as { category_id: number }[]
  // Fall back to the legacy single column if the join table is empty for old rows
  let categoryIds: (number | null)[] = sourceCats.map(r => r.category_id)
  if (categoryIds.length === 0) {
    const legacy = db.prepare('SELECT category_id FROM sources WHERE id = ?').get(body.sourceId) as
      | { category_id: number | null }
      | undefined
    categoryIds = [legacy?.category_id ?? null]
  }

  const insertKeyword = db.prepare(
    `INSERT OR IGNORE INTO keywords (term, category_id) VALUES (?, ?)`
  )
  const insertSourceKeyword = db.prepare(
    `INSERT OR IGNORE INTO source_keywords (source_id, term) VALUES (?, ?)`
  )
  const wikiLinkRegex = /\[\[([^\]|#]+?)(?:\|[^\]]*)?\]\]/g
  for (const op of applied) {
    if (!op.applied || !op.content) continue
    for (const match of op.content.matchAll(wikiLinkRegex)) {
      const term = match[1].trim()
      // Skip path-style links like sources/foo or topics/bar
      if (term.includes('/')) continue
      for (const cid of categoryIds) insertKeyword.run(term, cid)
      insertSourceKeyword.run(body.sourceId, term)
    }
  }

  return NextResponse.json({
    ok: true,
    appliedCount: successCount,
    totalCount: applied.length,
    operations: applied,
  })
}
