import { NextResponse } from 'next/server'
import { getDb } from '@/lib/db'

export interface KeywordEntry {
  id: number
  term: string
  category_id: number | null
  category_name: string | null
  category_color: string | null
  created_at: string
}

export interface KeywordsByCategory {
  category_id: number | null
  category_name: string
  category_color: string
  keywords: string[]
}

// GET /api/keywords — keywords grouped by category
export async function GET() {
  const db = getDb()

  const rows = db.prepare(`
    SELECT k.id, k.term, k.category_id, k.created_at,
           c.name as category_name, c.color as category_color
    FROM keywords k
    LEFT JOIN categories c ON k.category_id = c.id
    ORDER BY c.name ASC NULLS LAST, k.term ASC
  `).all() as KeywordEntry[]

  // Group by category
  const map = new Map<string, KeywordsByCategory>()
  for (const row of rows) {
    const key = String(row.category_id ?? 'uncategorized')
    if (!map.has(key)) {
      map.set(key, {
        category_id: row.category_id,
        category_name: row.category_name ?? 'Uncategorized',
        category_color: row.category_color ?? '#94a3b8',
        keywords: [],
      })
    }
    map.get(key)!.keywords.push(row.term)
  }

  return NextResponse.json({
    groups: Array.from(map.values()),
    total: rows.length,
  })
}
