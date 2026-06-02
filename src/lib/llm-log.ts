import { getDb } from './db'

export type LlmOperation = 'ingest' | 'chat' | 'test'

export interface LlmCallRecord {
  providerId: string
  modelId: string
  operation: LlmOperation
  inputTokens?: number | null
  outputTokens?: number | null
  totalTokens?: number | null
  durationMs?: number | null
  ok: boolean
  error?: string | null
  /** Free-form context, stored as JSON. e.g. {filename, sourceId, queryPreview} */
  meta?: Record<string, unknown> | null
}

export interface LlmCallRow {
  id: number
  created_at: string
  provider_id: string
  model_id: string
  operation: LlmOperation
  input_tokens: number | null
  output_tokens: number | null
  total_tokens: number | null
  duration_ms: number | null
  ok: number
  error: string | null
  meta: string | null
}

/** Insert a single LLM call record. Never throws — logging must not break the caller. */
export function recordLlmCall(rec: LlmCallRecord): void {
  try {
    const db = getDb()
    const total =
      rec.totalTokens ??
      (rec.inputTokens != null && rec.outputTokens != null
        ? rec.inputTokens + rec.outputTokens
        : null)
    db.prepare(`
      INSERT INTO llm_calls
        (provider_id, model_id, operation,
         input_tokens, output_tokens, total_tokens,
         duration_ms, ok, error, meta)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      rec.providerId,
      rec.modelId,
      rec.operation,
      rec.inputTokens ?? null,
      rec.outputTokens ?? null,
      total,
      rec.durationMs ?? null,
      rec.ok ? 1 : 0,
      rec.error ?? null,
      rec.meta ? JSON.stringify(rec.meta) : null,
    )
  } catch (e) {
    console.error('[llm-log] failed to record call:', e)
  }
}

export interface LlmCallListOptions {
  limit?: number
  offset?: number
  providerId?: string
  operation?: LlmOperation
  okOnly?: boolean
  errorsOnly?: boolean
}

export function listLlmCalls(opts: LlmCallListOptions = {}): LlmCallRow[] {
  const db = getDb()
  const where: string[] = []
  const params: unknown[] = []
  if (opts.providerId) { where.push('provider_id = ?'); params.push(opts.providerId) }
  if (opts.operation)  { where.push('operation = ?');   params.push(opts.operation) }
  if (opts.okOnly)     { where.push('ok = 1') }
  if (opts.errorsOnly) { where.push('ok = 0') }
  const sql = `
    SELECT * FROM llm_calls
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY id DESC
    LIMIT ? OFFSET ?
  `
  params.push(opts.limit ?? 200, opts.offset ?? 0)
  return db.prepare(sql).all(...params) as LlmCallRow[]
}

export interface LlmCallStats {
  totalCalls: number
  totalTokens: number
  inputTokens: number
  outputTokens: number
  errorCount: number
  byProvider: Array<{ provider_id: string; calls: number; tokens: number; errors: number }>
  byOperation: Array<{ operation: LlmOperation; calls: number; tokens: number }>
}

export function getLlmCallStats(): LlmCallStats {
  const db = getDb()
  const totals = db.prepare(`
    SELECT
      COUNT(*)                                         AS totalCalls,
      COALESCE(SUM(total_tokens), 0)                   AS totalTokens,
      COALESCE(SUM(input_tokens), 0)                   AS inputTokens,
      COALESCE(SUM(output_tokens), 0)                  AS outputTokens,
      COALESCE(SUM(CASE WHEN ok = 0 THEN 1 ELSE 0 END), 0) AS errorCount
    FROM llm_calls
  `).get() as {
    totalCalls: number
    totalTokens: number
    inputTokens: number
    outputTokens: number
    errorCount: number
  }

  const byProvider = db.prepare(`
    SELECT
      provider_id,
      COUNT(*) AS calls,
      COALESCE(SUM(total_tokens), 0) AS tokens,
      COALESCE(SUM(CASE WHEN ok = 0 THEN 1 ELSE 0 END), 0) AS errors
    FROM llm_calls
    GROUP BY provider_id
    ORDER BY calls DESC
  `).all() as LlmCallStats['byProvider']

  const byOperation = db.prepare(`
    SELECT
      operation,
      COUNT(*) AS calls,
      COALESCE(SUM(total_tokens), 0) AS tokens
    FROM llm_calls
    GROUP BY operation
  `).all() as LlmCallStats['byOperation']

  return { ...totals, byProvider, byOperation }
}

/** Truncate an error message for storage (full stack stays in server logs). */
export function shortError(e: unknown, max = 500): string {
  const msg = e instanceof Error ? (e.message || e.name) : String(e)
  return msg.length > max ? msg.slice(0, max) + '…' : msg
}
