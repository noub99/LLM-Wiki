import type { Database } from 'better-sqlite3'
import { getDb } from './db'
import type { CategoryRef } from './types'

/**
 * Replace the full set of categories for a source.
 * Also keeps the legacy `sources.category_id` column in sync with the
 * smallest selected id (used as a "primary" for back-compat).
 */
export function setSourceCategories(sourceId: number, categoryIds: number[]): void {
  const db = getDb()
  const ids = Array.from(new Set(categoryIds.filter(n => Number.isInteger(n))))
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM source_categories WHERE source_id = ?').run(sourceId)
    if (ids.length === 0) {
      db.prepare('UPDATE sources SET category_id = NULL WHERE id = ?').run(sourceId)
      return
    }
    const insert = db.prepare(
      'INSERT OR IGNORE INTO source_categories (source_id, category_id) VALUES (?, ?)'
    )
    for (const cid of ids) insert.run(sourceId, cid)
    // Primary = smallest id (deterministic; users rarely care which one)
    const primary = ids.reduce((a, b) => (a < b ? a : b))
    db.prepare('UPDATE sources SET category_id = ? WHERE id = ?').run(primary, sourceId)
  })
  tx()
}

/** Append categories to a source without removing existing ones. */
export function addSourceCategories(sourceId: number, categoryIds: number[]): void {
  const db = getDb()
  const ids = Array.from(new Set(categoryIds.filter(n => Number.isInteger(n))))
  if (ids.length === 0) return
  const tx = db.transaction(() => {
    const insert = db.prepare(
      'INSERT OR IGNORE INTO source_categories (source_id, category_id) VALUES (?, ?)'
    )
    for (const cid of ids) insert.run(sourceId, cid)
    // Update primary if currently null
    const row = db.prepare('SELECT category_id FROM sources WHERE id = ?').get(sourceId) as
      | { category_id: number | null }
      | undefined
    if (row && row.category_id == null) {
      const primary = ids.reduce((a, b) => (a < b ? a : b))
      db.prepare('UPDATE sources SET category_id = ? WHERE id = ?').run(primary, sourceId)
    }
  })
  tx()
}

export function getSourceCategories(sourceId: number): CategoryRef[] {
  const db = getDb()
  return db.prepare(`
    SELECT c.id, c.name, c.color
    FROM source_categories sc
    JOIN categories c ON c.id = sc.category_id
    WHERE sc.source_id = ?
    ORDER BY c.name COLLATE NOCASE
  `).all(sourceId) as CategoryRef[]
}

/** Bulk fetch categories for a list of source ids → Map(sourceId → refs). */
export function getCategoriesForSources(sourceIds: number[]): Map<number, CategoryRef[]> {
  const result = new Map<number, CategoryRef[]>()
  for (const id of sourceIds) result.set(id, [])
  if (sourceIds.length === 0) return result
  const db = getDb()
  const placeholders = sourceIds.map(() => '?').join(',')
  const rows = db.prepare(`
    SELECT sc.source_id, c.id, c.name, c.color
    FROM source_categories sc
    JOIN categories c ON c.id = sc.category_id
    WHERE sc.source_id IN (${placeholders})
    ORDER BY c.name COLLATE NOCASE
  `).all(...sourceIds) as Array<{ source_id: number; id: number; name: string; color: string }>
  for (const r of rows) {
    result.get(r.source_id)?.push({ id: r.id, name: r.name, color: r.color })
  }
  return result
}

// Re-export Database type for callers that need it
export type { Database }
