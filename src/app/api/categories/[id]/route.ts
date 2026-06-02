import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { slugify } from '@/lib/utils'

type Params = { params: Promise<{ id: string }> }

// PATCH /api/categories/[id]
export async function PATCH(req: NextRequest, { params }: Params) {
  const { id } = await params
  const db = getDb()
  const body = await req.json() as { name?: string; color?: string; description?: string }

  const sets: string[] = []
  const vals: unknown[] = []

  if (body.name) { sets.push('name = ?', 'slug = ?'); vals.push(body.name.trim(), slugify(body.name)) }
  if (body.color) { sets.push('color = ?'); vals.push(body.color) }
  if ('description' in body) { sets.push('description = ?'); vals.push(body.description ?? null) }

  if (!sets.length) return NextResponse.json({ error: 'Nothing to update' }, { status: 400 })
  vals.push(Number(id))
  db.prepare(`UPDATE categories SET ${sets.join(', ')} WHERE id = ?`).run(...vals)
  return NextResponse.json({ ok: true })
}

// DELETE /api/categories/[id]
export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id } = await params
  const db = getDb()
  db.prepare('DELETE FROM categories WHERE id = ?').run(Number(id))
  return NextResponse.json({ ok: true })
}
