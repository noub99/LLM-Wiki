import { NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { countWikiPages, ensureVaultStructure } from '@/lib/vault'

// GET /api/vault-stats
export async function GET() {
  const db = getDb()
  ensureVaultStructure()

  const stats = db.prepare(`
    SELECT
      COUNT(*)                                          AS totalSources,
      SUM(CASE WHEN status='pending'  THEN 1 ELSE 0 END) AS pendingSources,
      SUM(CASE WHEN status='ingested' THEN 1 ELSE 0 END) AS ingestedSources,
      SUM(CASE WHEN status='failed'   THEN 1 ELSE 0 END) AS failedSources,
      MAX(ingested_at)                                  AS lastIngestedAt
    FROM sources
  `).get() as Record<string, number | string | null>

  return NextResponse.json({
    ...stats,
    wikiPageCount: countWikiPages(),
  })
}
