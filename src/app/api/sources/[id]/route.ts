import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { RAW_DIR, VAULT_ROOT } from '@/lib/vault'
import { setSourceCategories, getSourceCategories } from '@/lib/source-categories'
import path from 'path'
import fs from 'fs'

type Params = { params: Promise<{ id: string }> }

// GET /api/sources/[id]
export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params
  const db = getDb()
  const source = db.prepare(`
    SELECT s.*, c.name as category_name, c.color as category_color
    FROM sources s LEFT JOIN categories c ON s.category_id = c.id
    WHERE s.id = ?
  `).get(Number(id)) as Record<string, unknown> | undefined
  if (!source) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({ ...source, categories: getSourceCategories(Number(id)) })
}

// PATCH /api/sources/[id]  — update categories, status, notes
export async function PATCH(req: NextRequest, { params }: Params) {
  const { id } = await params
  const sourceId = Number(id)
  const db = getDb()
  const body = await req.json() as {
    category_id?: number | null      // legacy single-cat
    category_ids?: number[]          // new multi-cat
    status?: string
    notes?: string | null
  }

  // Non-category fields update on the row
  const allowed = ['status', 'notes', 'ingested_at', 'wiki_pages_touched']
  const sets: string[] = []
  const vals: unknown[] = []
  for (const key of allowed) {
    if (key in body) {
      sets.push(`${key} = ?`)
      vals.push((body as Record<string, unknown>)[key])
    }
  }
  if (sets.length > 0) {
    vals.push(sourceId)
    db.prepare(`UPDATE sources SET ${sets.join(', ')} WHERE id = ?`).run(...vals)
  }

  // Category update (multi-cat takes precedence; legacy single-cat normalized to array)
  const incomingCats: number[] | null =
    body.category_ids != null
      ? body.category_ids
      : 'category_id' in body
        ? (body.category_id == null ? [] : [body.category_id])
        : null

  if (incomingCats != null) {
    setSourceCategories(sourceId, incomingCats)

    // Re-tag this source's keywords with the (new) primary category
    const primaryRow = db.prepare('SELECT category_id FROM sources WHERE id = ?').get(sourceId) as
      | { category_id: number | null }
      | undefined
    const newPrimary = primaryRow?.category_id ?? null

    const pages = db.prepare('SELECT wiki_path FROM source_wiki_pages WHERE source_id = ?')
      .all(sourceId) as { wiki_path: string }[]
    if (pages.length > 0) {
      const wikiLinkRegex = /\[\[([^\]|#]+?)(?:\|[^\]]*)?\]\]/g
      const terms = new Set<string>()
      for (const { wiki_path } of pages) {
        const abs = path.join(VAULT_ROOT, wiki_path)
        if (fs.existsSync(abs)) {
          const content = fs.readFileSync(abs, 'utf8')
          for (const match of content.matchAll(wikiLinkRegex)) {
            const term = match[1].trim()
            if (!term.includes('/')) terms.add(term)
          }
        }
      }
      const updateKw = db.prepare(`UPDATE keywords SET category_id = ? WHERE term = ?`)
      for (const term of terms) updateKw.run(newPrimary, term)
    }
  }

  if (sets.length === 0 && incomingCats == null) {
    return NextResponse.json({ error: 'Nothing to update' }, { status: 400 })
  }
  return NextResponse.json({ ok: true })
}

// DELETE /api/sources/[id]  — removes DB record, wiki pages it created, and the source file
export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id } = await params
  const db = getDb()
  const source = db.prepare('SELECT * FROM sources WHERE id = ?').get(Number(id)) as { relative_path: string } | undefined
  if (!source) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  // Remove wiki pages that were created by this source
  const wikiPages = db.prepare('SELECT wiki_path FROM source_wiki_pages WHERE source_id = ?')
    .all(Number(id)) as { wiki_path: string }[]

  // Collect keywords from this source's wiki pages before deleting them
  const wikiLinkRegex = /\[\[([^\]|#]+?)(?:\|[^\]]*)?\]\]/g
  const sourceTerms = new Set<string>()
  for (const { wiki_path } of wikiPages) {
    const abs = path.join(VAULT_ROOT, wiki_path)
    if (fs.existsSync(abs)) {
      const content = fs.readFileSync(abs, 'utf8')
      for (const match of content.matchAll(wikiLinkRegex)) {
        const term = match[1].trim()
        if (!term.includes('/')) sourceTerms.add(term)
      }
    }
  }

  const deletedPages: string[] = []
  for (const { wiki_path } of wikiPages) {
    const abs = path.join(VAULT_ROOT, wiki_path)
    if (fs.existsSync(abs)) {
      fs.rmSync(abs)
      deletedPages.push(wiki_path)
    }
  }

  // Delete the source file from the vault
  const sourceAbs = path.join(VAULT_ROOT, source.relative_path)
  if (fs.existsSync(sourceAbs)) {
    fs.rmSync(sourceAbs)
  }

  // Remove DB record (cascades to source_wiki_pages)
  db.prepare('DELETE FROM sources WHERE id = ?').run(Number(id))

  // Remove keywords that are no longer referenced by any remaining wiki page
  for (const term of sourceTerms) {
    const remainingPages = db.prepare('SELECT wiki_path FROM source_wiki_pages').all() as { wiki_path: string }[]
    let found = false
    for (const { wiki_path } of remainingPages) {
      const abs = path.join(VAULT_ROOT, wiki_path)
      if (fs.existsSync(abs)) {
        const content = fs.readFileSync(abs, 'utf8')
        if (content.includes(`[[${term}]]`)) { found = true; break }
      }
    }
    if (!found) {
      db.prepare('DELETE FROM keywords WHERE term = ?').run(term)
    }
  }

  // Strip dead [[links]] from surviving wiki pages.
  // A link is dead if the target page no longer exists on disk.
  const { WIKI_DIR, walkDir } = await import('@/lib/vault')
  const allWikiFiles = walkDir(WIKI_DIR).filter(f => f.endsWith('.md'))
  const existingPageNames = new Set(
    allWikiFiles.map(f => path.basename(f, '.md').toLowerCase())
  )
  // Also include path-style slugs like "sources/foo" or "topics/bar"
  const existingPathSlugs = new Set(
    allWikiFiles.map(f => f.replace(/\.md$/, '').toLowerCase())
  )

  for (const relFile of allWikiFiles) {
    const abs = path.join(WIKI_DIR, relFile)
    let content: string
    try { content = fs.readFileSync(abs, 'utf8') } catch { continue }

    let changed = false
    const cleaned = content.replace(/\[\[([^\]|#]+?)(?:\|([^\]]*))?\]\]/g, (full, target, alias) => {
      const slug = target.trim()
      const slugLower = slug.toLowerCase()
      const exists =
        existingPageNames.has(slugLower) ||
        existingPathSlugs.has(slugLower)
      if (exists) return full
      // Replace dead link with plain text (use alias if present, else the term)
      changed = true
      return alias?.trim() || slug
    })

    if (changed) fs.writeFileSync(abs, cleaned, 'utf8')
  }

  // Final pass: prune orphan wiki files (not referenced by any surviving
  // source) and, if zero sources remain, reset index.md to the seed so the
  // wiki actually looks empty after the user removes everything.
  const refRows = db.prepare('SELECT DISTINCT wiki_path FROM source_wiki_pages').all() as { wiki_path: string }[]
  const referenced = new Set(refRows.map(r => r.wiki_path))
  const PROTECTED = new Set(['index.md', 'log.md'])

  for (const relFile of allWikiFiles) {
    const posixRel = relFile.split(path.sep).join('/')
    if (PROTECTED.has(posixRel)) continue
    if (referenced.has('wiki/' + posixRel)) continue
    const abs = path.join(WIKI_DIR, relFile)
    try { fs.rmSync(abs) } catch { /* ignore */ }
  }

  const remainingSources = (db.prepare('SELECT COUNT(*) as n FROM sources').get() as { n: number }).n
  if (remainingSources === 0) {
    const indexAbs = path.join(WIKI_DIR, 'index.md')
    fs.writeFileSync(
      indexAbs,
      `---\ntitle: Index\ntype: index\n---\n\n# Wiki Index\n\n> Topic pages will appear here as you ingest sources.\n`,
      'utf8',
    )
    // Also clear the keyword index — nothing left to reference anything
    db.prepare('DELETE FROM keywords').run()
    db.prepare('DELETE FROM source_keywords').run()
  }

  return NextResponse.json({ ok: true, deletedPages })
}
