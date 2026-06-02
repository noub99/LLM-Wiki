export type IngestStatus = 'pending' | 'ingested' | 'failed' | 'skipped'

export interface Category {
  id: number
  name: string
  slug: string
  color: string
  description: string | null
  created_at: string
}

export interface CategoryRef {
  id: number
  name: string
  color: string
}

export interface Source {
  id: number
  filename: string
  relative_path: string   // relative to vault root
  /** Primary/legacy single category — kept for back-compat. */
  category_id: number | null
  category_name: string | null
  category_color: string | null
  /** All categories this source belongs to (source of truth). */
  categories: CategoryRef[]
  status: IngestStatus
  notes: string | null
  file_size: number       // bytes
  added_at: string
  ingested_at: string | null
  wiki_pages_touched: number
}

export interface VaultStats {
  totalSources: number
  pendingSources: number
  ingestedSources: number
  failedSources: number
  wikiPageCount: number
  lastIngestedAt: string | null
}

export interface WikiIssue {
  type: 'orphan' | 'stale' | 'missing-link' | 'contradiction'
  page?: string
  message: string
  severity: 'info' | 'warning' | 'critical'
}

export interface WikiHealthData {
  totalPages: number
  orphanPages: string[]
  wikiLinks: number
  averageLinksPerPage: number
  issues: WikiIssue[]
  lastUpdated: string | null
}

export interface LogEntry {
  date: string
  operation: 'ingest' | 'query' | 'lint'
  title: string
  details?: string
  raw: string
  topics?: string[]
  keywords?: string[]
  sourceId?: number
}
