import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { slugify } from '@/lib/utils'

// GET /api/categories
export async function GET() {
  const db = getDb()
  const categories = db.prepare(`
    SELECT c.*, COALESCE(cnt.n, 0) as source_count
    FROM categories c
    LEFT JOIN (
      SELECT category_id, COUNT(DISTINCT source_id) AS n
      FROM source_categories
      GROUP BY category_id
    ) cnt ON cnt.category_id = c.id
    ORDER BY c.name ASC
  `).all()
  return NextResponse.json(categories)
}

// POST /api/categories
export async function POST(req: NextRequest) {
  const db = getDb()
  const body = await req.json() as { name: string; color?: string; description?: string }
  if (!body.name?.trim()) return NextResponse.json({ error: 'Name required' }, { status: 400 })

  const slug = slugify(body.name)
  try {
    const result = db.prepare(`
      INSERT INTO categories (name, slug, color, description) VALUES (?, ?, ?, ?)
    `).run(body.name.trim(), slug, body.color ?? '#6366f1', body.description ?? null)
    return NextResponse.json({ id: result.lastInsertRowid }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Category name already exists' }, { status: 409 })
  }
}
