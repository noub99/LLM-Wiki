'use client'
import { useEffect, useState, useCallback } from 'react'
import { Check, Eye, EyeOff, ExternalLink, Trash2, Zap, Loader2, RefreshCw } from 'lucide-react'
import type { ProviderInfo, ProviderId, ModelInfo } from '@/lib/providers/registry'

interface KeyMeta {
  provider_id: string
  api_key_masked: string
  has_api_key: boolean
  base_url: string | null
  rpm: number
  concurrency: number
  updated_at: string
}

interface Props {
  provider: ProviderInfo
  isActive: boolean
  keyMeta: KeyMeta | undefined
  activeModelId: string
  onSetActive: (providerId: ProviderId, modelId: string) => void
  onSaveKey: (
    providerId: ProviderId,
    apiKey: string | null,
    baseUrl: string | null,
    extra?: { rpm?: number; concurrency?: number },
  ) => Promise<void>
  onDeleteKey: (providerId: ProviderId) => Promise<void>
}

export function ProviderCard({
  provider,
  isActive,
  keyMeta,
  activeModelId,
  onSetActive,
  onSaveKey,
  onDeleteKey,
}: Props) {
  const [editing, setEditing]       = useState(false)
  const [keyInput, setKeyInput]     = useState('')
  const [baseUrl, setBaseUrl]       = useState(keyMeta?.base_url ?? provider.defaultBaseUrl ?? '')
  const [rpm, setRpm]               = useState<number>(keyMeta?.rpm ?? 0)
  const [concurrency, setConcurrency] = useState<number>(keyMeta?.concurrency ?? 1)
  const [showKey, setShowKey]       = useState(false)
  const [saving, setSaving]         = useState(false)
  const [testing, setTesting]       = useState(false)
  const [testResult, setTestResult] = useState<{ok: boolean; msg: string} | null>(null)
  const [selectedModel, setSelectedModel] = useState(
    isActive ? activeModelId : provider.defaultModel
  )
  // Live model list fetched from the provider's API. Falls back to the
  // static registry list when not loaded.
  const [liveModels, setLiveModels]   = useState<ModelInfo[] | null>(null)
  const [loadingModels, setLoadingModels] = useState(false)
  const [modelsError, setModelsError] = useState<string | null>(null)
  // For providers that allow custom model ids, detect whether the active
  // model id is one in the dropdown or a user-supplied custom string.
  const initialIsCustom =
    !!provider.allowCustomModel &&
    isActive &&
    !provider.models.some(m => m.id === activeModelId)
  const [customMode, setCustomMode]   = useState(initialIsCustom)
  const [customModel, setCustomModel] = useState(initialIsCustom ? activeModelId : '')

  const effectiveModel = customMode ? customModel.trim() : selectedModel

  const configured = !!keyMeta?.has_api_key || provider.optionalKey

  // Display list: live models if loaded, otherwise the static registry list.
  // If the active model isn't in the live list, prepend it so the user can
  // still see what is selected.
  const displayModels: ModelInfo[] = (() => {
    const base = liveModels ?? provider.models
    if (!base.some(m => m.id === selectedModel) && !customMode) {
      return [{ id: selectedModel, label: selectedModel, notes: 'currently selected' }, ...base]
    }
    return base
  })()

  const refreshModels = useCallback(async () => {
    if (!configured) return
    setLoadingModels(true)
    setModelsError(null)
    try {
      const res = await fetch(`/api/settings/models?providerId=${provider.id}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      setLiveModels(data.models as ModelInfo[])
    } catch (e) {
      setModelsError(e instanceof Error ? e.message : 'Failed to fetch models')
    } finally {
      setLoadingModels(false)
    }
  }, [configured, provider.id])

  // Auto-fetch on mount when the provider is configured.
  // Re-fetch whenever the saved key/base URL changes (parent passes new keyMeta).
  useEffect(() => {
    if (configured) {
      setLiveModels(null)
      void refreshModels()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configured, keyMeta?.api_key_masked, keyMeta?.base_url])

  async function handleSave() {
    setSaving(true)
    setTestResult(null)
    await onSaveKey(
      provider.id,
      keyInput.trim() || null,
      baseUrl.trim() || null,
      { rpm, concurrency },
    )
    setSaving(false)
    setEditing(false)
    setKeyInput('')
  }

  async function handleTest() {
    setTesting(true)
    setTestResult(null)
    try {
      const res = await fetch('/api/settings/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerId: provider.id, modelId: effectiveModel }),
      })
      const data = await res.json()
      if (data.ok) {
        setTestResult({ ok: true, msg: `✓ Connected · model ${data.model} replied: "${data.reply}"` })
      } else {
        setTestResult({ ok: false, msg: data.error || 'Connection failed' })
      }
    } catch (e) {
      setTestResult({ ok: false, msg: e instanceof Error ? e.message : 'Network error' })
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className={`bg-white rounded-xl border-2 p-5 transition-all ${
      isActive ? 'border-indigo-500 shadow-md' : 'border-gray-100 hover:border-gray-200'
    }`}>
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <h3 className="font-semibold text-gray-900">{provider.name}</h3>
            {isActive && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-700">
                <Check className="w-3 h-3" />
                Active
              </span>
            )}
            {configured && !isActive && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-50 text-green-700 border border-green-200">
                Configured
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500">{provider.description}</p>
        </div>
        <a
          href={provider.apiKeyUrl}
          target="_blank"
          rel="noreferrer"
          title="Get API key"
          className="text-gray-300 hover:text-indigo-500 transition-colors shrink-0"
        >
          <ExternalLink className="w-4 h-4" />
        </a>
      </div>

      {/* Model selector */}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs font-medium text-gray-600">Model</label>
          {configured && (
            <button
              type="button"
              onClick={refreshModels}
              disabled={loadingModels}
              title="Refresh model list from provider"
              className="text-xs text-gray-400 hover:text-indigo-600 disabled:opacity-50 inline-flex items-center gap-1"
            >
              {loadingModels
                ? <Loader2 className="w-3 h-3 animate-spin" />
                : <RefreshCw className="w-3 h-3" />}
              {liveModels ? `${liveModels.length} live` : 'Refresh'}
            </button>
          )}
        </div>
        <select
          value={customMode ? '__custom__' : selectedModel}
          onChange={e => {
            if (e.target.value === '__custom__') {
              setCustomMode(true)
              if (!customModel) setCustomModel(selectedModel)
            } else {
              setCustomMode(false)
              setSelectedModel(e.target.value)
            }
          }}
          className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-400"
        >
          {displayModels.map(m => (
            <option key={m.id} value={m.id}>
              {m.label}
              {m.contextWindow ? ` — ${(m.contextWindow / 1000).toFixed(0)}K ctx` : ''}
              {m.notes ? ` · ${m.notes}` : ''}
            </option>
          ))}
          {provider.allowCustomModel && (
            <option value="__custom__">Custom model…</option>
          )}
        </select>
        {modelsError && (
          <p className="mt-1 text-xs text-amber-600">Couldn&apos;t fetch live models: {modelsError}</p>
        )}

        {customMode && (
          <input
            type="text"
            value={customModel}
            onChange={e => setCustomModel(e.target.value)}
            placeholder={
              provider.id === 'openrouter'
                ? 'e.g. anthropic/claude-opus-4.5'
                : 'e.g. llama3.3:70b-instruct-q4_K_M'
            }
            className="mt-2 w-full text-sm font-mono border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-400"
          />
        )}
      </div>

      {/* Key row */}
      {!editing ? (
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex-1 min-w-0">
            <p className="text-xs text-gray-500 mb-0.5">{provider.apiKeyLabel}</p>
            {provider.optionalKey ? (
              <p className="text-xs text-gray-400">No key required (local)</p>
            ) : keyMeta?.has_api_key ? (
              <p className="text-sm font-mono text-gray-700 truncate">{keyMeta.api_key_masked}</p>
            ) : (
              <p className="text-xs text-gray-400">Not configured</p>
            )}
            {(keyMeta?.has_api_key || provider.optionalKey) && (
              <p className="text-[11px] text-gray-400 mt-0.5">
                Rate: {(keyMeta?.rpm ?? 0) === 0 ? '∞' : `${keyMeta?.rpm}/min`}
                {' · '}
                Concurrency: {(keyMeta?.concurrency ?? 1) === 0 ? '∞' : (keyMeta?.concurrency ?? 1)}
              </p>
            )}
          </div>
          <button
            onClick={() => {
              setEditing(true)
              setKeyInput('')
              setBaseUrl(keyMeta?.base_url ?? provider.defaultBaseUrl ?? '')
              setRpm(keyMeta?.rpm ?? 0)
              setConcurrency(keyMeta?.concurrency ?? 1)
            }}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
          >
            {keyMeta?.has_api_key ? 'Edit' : 'Add Key'}
          </button>
        </div>
      ) : (
        <div className="space-y-2 mb-3">
          {!provider.optionalKey && (
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">{provider.apiKeyLabel}</label>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={keyInput}
                  onChange={e => setKeyInput(e.target.value)}
                  placeholder={keyMeta?.has_api_key ? '(leave empty to keep current)' : 'sk-...'}
                  className="w-full text-sm font-mono border border-gray-200 rounded-lg px-3 py-2 pr-9 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(s => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {provider.customBaseUrl && (
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Base URL {provider.defaultBaseUrl && <span className="text-gray-400">(optional)</span>}
              </label>
              <input
                type="text"
                value={baseUrl}
                onChange={e => setBaseUrl(e.target.value)}
                placeholder={provider.defaultBaseUrl ?? ''}
                className="w-full text-sm font-mono border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
            </div>
          )}

          {/* Rate limits */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Requests / min <span className="text-gray-400">(0 = unlimited)</span>
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={rpm}
                onChange={e => setRpm(Math.max(0, parseInt(e.target.value || '0', 10) || 0))}
                className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Max concurrency <span className="text-gray-400">(0 = unlimited)</span>
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={concurrency}
                onChange={e => setConcurrency(Math.max(0, parseInt(e.target.value || '0', 10) || 0))}
                className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
            </div>
          </div>
          <p className="text-[11px] text-gray-400 -mt-1">
            Throttles ingest, chat, and connection tests. Applied per-provider, in-memory.
          </p>

          <div className="flex gap-2">
            <button
              onClick={() => { setEditing(false); setKeyInput('') }}
              className="px-3 py-1.5 text-xs rounded-lg text-gray-600 hover:bg-gray-100"
            >
              Cancel
            </button>
            {keyMeta?.has_api_key && !provider.optionalKey && (
              <button
                onClick={() => { onDeleteKey(provider.id); setEditing(false) }}
                className="px-3 py-1.5 text-xs rounded-lg text-red-600 hover:bg-red-50 border border-red-200"
              >
                <Trash2 className="w-3 h-3 inline mr-1" />
                Remove
              </button>
            )}
            <button
              onClick={handleSave}
              disabled={saving}
              className="ml-auto px-3 py-1.5 text-xs rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      )}

      {/* Action row */}
      <div className="flex items-center gap-2 pt-3 border-t border-gray-100">
        <button
          onClick={() => onSetActive(provider.id, effectiveModel)}
          disabled={!configured || (isActive && effectiveModel === activeModelId) || (customMode && !customModel.trim())}
          className="flex-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed transition-colors"
        >
          {isActive && effectiveModel === activeModelId ? 'Currently Active' : 'Set as Active'}
        </button>
        <button
          onClick={handleTest}
          disabled={!configured || testing || (customMode && !customModel.trim())}
          title="Test connection"
          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-1"
        >
          {testing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
          Test
        </button>
      </div>

      {testResult && (
        <p className={`mt-2 text-xs px-3 py-2 rounded ${
          testResult.ok
            ? 'bg-green-50 text-green-700 border border-green-200'
            : 'bg-red-50 text-red-700 border border-red-200'
        }`}>
          {testResult.msg}
        </p>
      )}
    </div>
  )
}
