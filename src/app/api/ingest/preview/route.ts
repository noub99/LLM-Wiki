import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import fs from 'fs'
import { getDb } from '@/lib/db'
import { VAULT_ROOT, ensureVaultStructure } from '@/lib/vault'
import { readWikiPage } from '@/lib/wiki'
import { generateIngestPlan } from '@/lib/ingest'
import { extractText, isIngestable } from '@/lib/extract'

interface SourceRow {
  id: number
  filename: string
  relative_path: string
  category_name: string | null
}

// POST /api/ingest/preview { sourceId } → plan + diffs (no writes)
export async function POST(req: NextRequest) {
  ensureVaultStructure()
  const body = await req.json() as { sourceId: number }

  const db = getDb()
  const source = db.prepare(`
    SELECT s.id, s.filename, s.relative_path, c.name as category_name
    FROM sources s
    LEFT JOIN categories c ON s.category_id = c.id
    WHERE s.id = ?
  `).get(body.sourceId) as SourceRow | undefined

  if (!source) return NextResponse.json({ error: 'Source not found' }, { status: 404 })

  const absPath = path.join(VAULT_ROOT, source.relative_path)
  if (!fs.existsSync(absPath)) {
    return NextResponse.json({ error: 'Source file missing on disk' }, { status: 404 })
  }

  const ext = path.extname(source.filename).toLowerCase()
  if (!isIngestable(source.filename)) {
    return NextResponse.json({
      error: `Cannot ingest ${ext} files yet. Supported: text, markdown, PDF, CSV, JSON, YAML, HTML.`,
    }, { status: 400 })
  }

  let content: string
  try {
    const extracted = await extractText(absPath, source.filename)
    content = extracted.text
  } catch (e) {
    return NextResponse.json({ error: `Could not read file: ${e instanceof Error ? e.message : e}` }, { status: 500 })
  }

  let result
  try {
    result = await generateIngestPlan({
      filename: source.filename,
      category: source.category_name,
      sourceContent: content,
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'LLM call failed'
    return NextResponse.json({ error: msg }, { status: 500 })
  }

  // Attach the existing content of each touched file so the UI can show diffs
  const opsWithCurrent = result.plan.operations.map(o => ({
    ...o,
    currentContent: readWikiPage(o.path) ?? '',
    exists: readWikiPage(o.path) !== null,
  }))

  return NextResponse.json({
    sourceId: source.id,
    filename: source.filename,
    provider: result.provider,
    model: result.model,
    notes: result.plan.notes ?? '',
    operations: opsWithCurrent,
  })
}
