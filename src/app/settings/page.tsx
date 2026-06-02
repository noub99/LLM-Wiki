'use client'
import { useEffect, useState, useCallback } from 'react'
import { ProviderCard } from '@/components/ProviderCard'
import type { ProviderInfo, ProviderId } from '@/lib/providers/registry'

interface KeyMeta {
  provider_id: string
  api_key_masked: string
  has_api_key: boolean
  base_url: string | null
  updated_at: string
  rpm: number
  concurrency: number
}

interface SettingsResponse {
  active: { providerId: ProviderId; modelId: string; hasApiKey: boolean }
  keys: KeyMeta[]
  registry: ProviderInfo[]
  vault: { path: string; envOverride: boolean; defaultPath: string }
}

export default function SettingsPage() {
  const [data, setData] = useState<SettingsResponse | null>(null)
  const [vaultDraft, setVaultDraft] = useState('')
  const [vaultStatus, setVaultStatus] = useState<{ kind: 'idle' | 'saving' | 'ok' | 'err'; msg?: string }>({ kind: 'idle' })

  const fetchSettings = useCallback(async () => {
    const res = await fetch('/api/settings')
    const json = (await res.json()) as SettingsResponse
    setData(json)
    setVaultDraft(json.vault.path)
    window.dispatchEvent(new CustomEvent('llmwiki:settings-changed'))
  }, [])

  useEffect(() => { fetchSettings() }, [fetchSettings])

  async function setActive(providerId: ProviderId, modelId: string) {
    await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ activeProviderId: providerId, activeModelId: modelId }),
    })
    fetchSettings()
  }

  async function saveKey(
    providerId: ProviderId,
    apiKey: string | null,
    baseUrl: string | null,
    extra?: { rpm?: number; concurrency?: number },
  ) {
    // Don't overwrite existing key with empty string
    const body: Record<string, unknown> = { providerKey: { providerId, baseUrl } }
    if (apiKey) (body.providerKey as Record<string, unknown>).apiKey = apiKey
    if (extra?.rpm !== undefined)         (body.providerKey as Record<string, unknown>).rpm = extra.rpm
    if (extra?.concurrency !== undefined) (body.providerKey as Record<string, unknown>).concurrency = extra.concurrency
    await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    fetchSettings()
  }

  async function deleteKey(providerId: ProviderId) {
    if (!confirm(`Remove ${providerId} API key?`)) return
    await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        providerKey: { providerId, apiKey: null, baseUrl: null },
      }),
    })
    fetchSettings()
  }

  async function saveVaultPath() {
    const next = vaultDraft.trim()
    if (!next || !data || next === data.vault.path) return
    setVaultStatus({ kind: 'saving' })
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vaultPath: next }),
    })
    if (!res.ok) {
      const j = await res.json().catch(() => ({}))
      setVaultStatus({ kind: 'err', msg: j.error ?? 'Failed to save vault path' })
      return
    }
    setVaultStatus({ kind: 'ok' })
    fetchSettings()
  }

  function resetVaultDraft() {
    if (!data) return
    setVaultDraft(data.vault.defaultPath)
  }

  if (!data) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gray-50">
        <p className="text-gray-400 text-sm">Loading…</p>
      </div>
    )
  }

  const keysByProvider = new Map(data.keys.map(k => [k.provider_id, k]))

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-100 px-6 py-4">
        <h1 className="text-xl font-semibold text-gray-900">LLM Providers</h1>
        <p className="text-sm text-gray-500 mt-0.5">
          Configure API keys and choose your active provider.
          API keys are stored locally in <code className="text-xs bg-gray-100 px-1.5 py-0.5 rounded">~/.llmwiki/state.db</code>
        </p>
      </header>

      <div className="flex-1 px-6 py-6 space-y-5">
        {/* Vault path */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-baseline justify-between mb-1">
            <h2 className="text-sm font-semibold text-gray-900">Vault location</h2>
            {data.vault.envOverride && (
              <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                locked by VAULT_PATH env var
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 mb-3">
            Folder where <code className="text-xs bg-gray-100 px-1 rounded">raw/</code>,
            <code className="text-xs bg-gray-100 px-1 rounded mx-1">wiki/</code>, and
            <code className="text-xs bg-gray-100 px-1 rounded">schema/</code> live. Changing this points the app at a new vault
            (existing files in the old folder are left untouched).
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={vaultDraft}
              onChange={e => { setVaultDraft(e.target.value); setVaultStatus({ kind: 'idle' }) }}
              disabled={data.vault.envOverride}
              placeholder={data.vault.defaultPath}
              className="flex-1 px-3 py-2 text-sm font-mono rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-gray-50 disabled:text-gray-500"
            />
            <button
              onClick={saveVaultPath}
              disabled={data.vault.envOverride || vaultStatus.kind === 'saving' || vaultDraft.trim() === data.vault.path}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-gray-200 disabled:text-gray-400"
            >
              {vaultStatus.kind === 'saving' ? 'Saving…' : 'Save'}
            </button>
            {!data.vault.envOverride && vaultDraft !== data.vault.defaultPath && (
              <button
                onClick={resetVaultDraft}
                className="px-3 py-2 text-xs text-gray-500 hover:text-gray-700"
                title={`Reset to ${data.vault.defaultPath}`}
              >
                Default
              </button>
            )}
          </div>
          {vaultStatus.kind === 'ok' && <p className="text-xs text-emerald-600 mt-2">Saved — vault structure ensured.</p>}
          {vaultStatus.kind === 'err' && <p className="text-xs text-red-600 mt-2">{vaultStatus.msg}</p>}
        </div>

        {/* Active summary */}
        <div className="bg-gradient-to-r from-indigo-500 to-purple-600 rounded-xl px-5 py-4 text-white">
          <p className="text-xs font-medium opacity-90 mb-1">Active provider</p>
          <p className="text-lg font-semibold">
            {data.registry.find(p => p.id === data.active.providerId)?.name ?? '—'}
            <span className="ml-2 text-sm opacity-75">·</span>
            <span className="ml-2 text-sm font-mono opacity-90">{data.active.modelId}</span>
          </p>
          {!data.active.hasApiKey && (
            <p className="text-xs mt-1 bg-white/20 inline-block px-2 py-0.5 rounded">
              ⚠ No API key configured for active provider
            </p>
          )}
        </div>

        {/* Provider cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.registry.map(p => (
            <ProviderCard
              key={p.id}
              provider={p}
              isActive={data.active.providerId === p.id}
              keyMeta={keysByProvider.get(p.id)}
              activeModelId={data.active.modelId}
              onSetActive={setActive}
              onSaveKey={saveKey}
              onDeleteKey={deleteKey}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
