import { getDb } from '@/lib/db'
import { PROVIDERS, type ProviderId } from '@/lib/providers/registry'

const ACTIVE_PROVIDER_KEY = 'active_provider'
const ACTIVE_MODEL_KEY    = 'active_model'
const VAULT_PATH_KEY      = 'vault_path'

export interface ProviderKeyRow {
  provider_id: string
  api_key: string | null
  base_url: string | null
  rpm: number
  concurrency: number
  updated_at: string
}

export interface ActiveProvider {
  providerId: ProviderId
  modelId: string
  apiKey: string | null
  baseUrl: string | null
  rpm: number
  concurrency: number
}

/* ── Active provider/model selection ────────────────────────────────── */

export function getActiveProvider(): ActiveProvider {
  const db = getDb()
  const provRow = db.prepare('SELECT value FROM settings WHERE key = ?')
                    .get(ACTIVE_PROVIDER_KEY) as { value: string } | undefined
  const modelRow = db.prepare('SELECT value FROM settings WHERE key = ?')
                     .get(ACTIVE_MODEL_KEY) as { value: string } | undefined

  const providerId = (provRow?.value as ProviderId) ?? 'anthropic'
  const provider   = PROVIDERS[providerId] ?? PROVIDERS.anthropic
  const modelId    = modelRow?.value ?? provider.defaultModel

  const keyRow = db.prepare('SELECT api_key, base_url, rpm, concurrency FROM provider_keys WHERE provider_id = ?')
                   .get(providerId) as { api_key: string | null, base_url: string | null, rpm: number, concurrency: number } | undefined

  return {
    providerId,
    modelId,
    apiKey:  keyRow?.api_key  ?? null,
    baseUrl: keyRow?.base_url ?? null,
    rpm:         keyRow?.rpm         ?? 0,
    concurrency: keyRow?.concurrency ?? 1,
  }
}

export function setActiveProvider(providerId: ProviderId, modelId: string) {
  const db = getDb()
  const upsert = db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `)
  upsert.run(ACTIVE_PROVIDER_KEY, providerId)
  upsert.run(ACTIVE_MODEL_KEY,    modelId)
}

/* ── Provider keys CRUD ──────────────────────────────────────────────── */

export function getAllProviderKeys(): ProviderKeyRow[] {
  const db = getDb()
  return db.prepare('SELECT * FROM provider_keys').all() as ProviderKeyRow[]
}

export function getProviderKey(providerId: ProviderId): ProviderKeyRow | null {
  const db = getDb()
  return db.prepare('SELECT * FROM provider_keys WHERE provider_id = ?')
           .get(providerId) as ProviderKeyRow | null
}

export function setProviderKey(
  providerId: ProviderId,
  apiKey: string | null,
  baseUrl: string | null,
  opts?: { rpm?: number; concurrency?: number },
) {
  const db = getDb()
  // Read existing rate limits so partial updates don't reset them
  const existing = db.prepare('SELECT rpm, concurrency FROM provider_keys WHERE provider_id = ?')
                     .get(providerId) as { rpm: number; concurrency: number } | undefined
  const rpm         = opts?.rpm         ?? existing?.rpm         ?? 0
  const concurrency = opts?.concurrency ?? existing?.concurrency ?? 1

  db.prepare(`
    INSERT INTO provider_keys (provider_id, api_key, base_url, rpm, concurrency, updated_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(provider_id) DO UPDATE SET
      api_key     = excluded.api_key,
      base_url    = excluded.base_url,
      rpm         = excluded.rpm,
      concurrency = excluded.concurrency,
      updated_at  = excluded.updated_at
  `).run(providerId, apiKey, baseUrl, rpm, concurrency)
}

export function deleteProviderKey(providerId: ProviderId) {
  const db = getDb()
  db.prepare('DELETE FROM provider_keys WHERE provider_id = ?').run(providerId)
}

/** Mask an API key for safe display: first 4 + last 4 chars */
export function maskKey(key: string | null | undefined): string {
  if (!key) return ''
  if (key.length <= 12) return '••••••••'
  return `${key.slice(0, 4)}••••${key.slice(-4)}`
}

/* ── Vault path ──────────────────────────────────────────────────────── */

/** Returns the persisted vault path, or null if none has been saved. */
export function getVaultPath(): string | null {
  const db = getDb()
  const row = db.prepare('SELECT value FROM settings WHERE key = ?')
                .get(VAULT_PATH_KEY) as { value: string } | undefined
  return row?.value ?? null
}

/** Persist a new vault path. */
export function setVaultPath(p: string) {
  const db = getDb()
  db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(VAULT_PATH_KEY, p)
}
