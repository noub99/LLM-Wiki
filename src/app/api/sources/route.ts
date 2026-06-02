import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { ensureVaultStructure, RAW_DIR, isAllowedFile } from '@/lib/vault'
import { setSourceCategories, getCategoriesForSources } from '@/lib/source-categories'
import path from 'path'
import fs from 'fs'

interface SourceRow {
  id: number
  [key: string]: unknown
}

function pickCategoryIds(form: FormData): number[] {
  // Accept both single `category_id` and repeated `category_ids` form fields.
  const ids = new Set<number>()
  for (const v of form.getAll('category_id')) {
    const n = Number(v)
    if (Number.isInteger(n) && n > 0) ids.add(n)
  }
  for (const v of form.getAll('category_ids')) {
    const n = Number(v)
    if (Number.isInteger(n) && n > 0) ids.add(n)
  }
  return Array.from(ids)
}

// GET /api/sources  — list all sources with optional filters
export async function GET(req: NextRequest) {
  const db = getDb()
  ensureVaultStructure()

  const { searchParams } = new URL(req.url)
  const status = searchParams.get('status')
  const categoryId = searchParams.get('category_id')
  const search = searchParams.get('q')

  let query = `
    SELECT s.*, c.name as category_name, c.color as category_color
    FROM sources s
    LEFT JOIN categories c ON s.category_id = c.id
    WHERE 1=1
  `
  const params: (string | number)[] = []

  if (status) {
    query += ` AND s.status = ?`
    params.push(status)
  }
  if (categoryId) {
    // Match if the source belongs to this category via the join table.
    query += ` AND EXISTS (
      SELECT 1 FROM source_categories sc
      WHERE sc.source_id = s.id AND sc.category_id = ?
    )`
    params.push(Number(categoryId))
  }
  if (search) {
    query += ` AND (s.filename LIKE ? OR s.notes LIKE ?)`
    params.push(`%${search}%`, `%${search}%`)
  }

  query += ` ORDER BY s.added_at DESC`

  const sources = db.prepare(query).all(...params) as SourceRow[]
  const catMap = getCategoriesForSources(sources.map(s => s.id))
  const enriched = sources.map(s => ({ ...s, categories: catMap.get(s.id) ?? [] }))
  return NextResponse.json(enriched)
}

// POST /api/sources  — add a new source file (multipart or json with path)
export async function POST(req: NextRequest) {
  const db = getDb()
  ensureVaultStructure()

  const contentType = req.headers.get('content-type') ?? ''

  if (contentType.includes('multipart/form-data')) {
    const form = await req.formData()
    const files = form.getAll('files') as File[]
    const categoryIds = pickCategoryIds(form)
    const subfolder = (form.get('subfolder') as string) || ''

    const added: string[] = []
    const errors: string[] = []

    for (const file of files) {
      if (!isAllowedFile(file.name)) {
        errors.push(`${file.name}: unsupported file type`)
        continue
      }
      const destDir = subfolder ? path.join(RAW_DIR, subfolder) : RAW_DIR
      fs.mkdirSync(destDir, { recursive: true })
      const destPath = path.join(destDir, file.name)

      // Prevent path traversal
      const resolved = path.resolve(destPath)
      if (!resolved.startsWith(path.resolve(RAW_DIR))) {
        errors.push(`${file.name}: invalid path`)
        continue
      }

      const buffer = Buffer.from(await file.arrayBuffer())
      fs.writeFileSync(destPath, buffer)

      const relativePath = path.relative(
        path.dirname(RAW_DIR),   // vault root
        destPath
      )

      const existing = db.prepare('SELECT id FROM sources WHERE relative_path = ?').get(relativePath) as
        | { id: number }
        | undefined
      let sourceId: number
      if (!existing) {
        const result = db.prepare(`
          INSERT INTO sources (filename, relative_path, file_size)
          VALUES (?, ?, ?)
        `).run(file.name, relativePath, buffer.length)
        sourceId = Number(result.lastInsertRowid)
      } else {
        sourceId = existing.id
      }
      if (categoryIds.length > 0) {
        setSourceCategories(sourceId, categoryIds)
      }
      added.push(file.name)
    }

    return NextResponse.json({ added, errors }, { status: errors.length && !added.length ? 400 : 201 })
  }

  // JSON body — register an existing vault file
  const body = await req.json() as {
    relative_path: string
    category_id?: number | null
    category_ids?: number[]
    notes?: string
  }
  const absPath = path.join(path.dirname(RAW_DIR), body.relative_path)
  if (!fs.existsSync(absPath)) {
    return NextResponse.json({ error: 'File not found in vault' }, { status: 404 })
  }
  const stat = fs.statSync(absPath)
  const result = db.prepare(`
    INSERT OR IGNORE INTO sources (filename, relative_path, notes, file_size)
    VALUES (?, ?, ?, ?)
  `).run(
    path.basename(body.relative_path),
    body.relative_path,
    body.notes ?? null,
    stat.size,
  )
  const sourceId = Number(
    result.lastInsertRowid ||
    (db.prepare('SELECT id FROM sources WHERE relative_path = ?').get(body.relative_path) as { id: number } | undefined)?.id ||
    0,
  )
  const cats = body.category_ids ?? (body.category_id != null ? [body.category_id] : [])
  if (sourceId && cats.length > 0) setSourceCategories(sourceId, cats.filter((n): n is number => typeof n === 'number'))
  return NextResponse.json({ id: sourceId }, { status: 201 })
}
