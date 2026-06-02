import { NextRequest, NextResponse } from 'next/server'
import { PROVIDERS, type ProviderId } from '@/lib/providers/registry'
import { getProviderKey } from '@/lib/settings'

export interface LiveModel {
  id: string
  label: string
  notes?: string
}

async function fetchJson(url: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(url, init)
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`${res.status} ${res.statusText}${text ? ` — ${text.slice(0, 200)}` : ''}`)
  }
  return res.json()
}

function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : []
}

async function listOpenAICompatible(baseUrl: string, apiKey: string): Promise<LiveModel[]> {
  const data = await fetchJson(`${baseUrl.replace(/\/$/, '')}/models`, {
    headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
  }) as { data?: unknown[] }
  return asArray(data.data).map((m) => {
    const o = m as { id?: string }
    return { id: o.id ?? '', label: o.id ?? '' }
  }).filter(m => m.id)
}

async function listAnthropic(apiKey: string): Promise<LiveModel[]> {
  const data = await fetchJson('https://api.anthropic.com/v1/models?limit=100', {
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
  }) as { data?: unknown[] }
  return asArray(data.data).map((m) => {
    const o = m as { id?: string; display_name?: string }
    return { id: o.id ?? '', label: o.display_name ?? o.id ?? '' }
  }).filter(m => m.id)
}

async function listGoogle(apiKey: string): Promise<LiveModel[]> {
  const data = await fetchJson(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=200`
  ) as { models?: unknown[] }
  return asArray(data.models)
    .map((m) => {
      const o = m as {
        name?: string
        displayName?: string
        supportedGenerationMethods?: string[]
      }
      const id = (o.name ?? '').replace(/^models\//, '')
      const supports = o.supportedGenerationMethods ?? []
      return {
        id,
        label: o.displayName ? `${o.displayName}` : id,
        supports,
      }
    })
    .filter(m => m.id && m.supports.includes('generateContent'))
    .map(({ id, label }) => ({ id, label }))
}

async function listOllama(baseUrl: string): Promise<LiveModel[]> {
  // Our default baseUrl ends in /api; the tags endpoint is /api/tags.
  const root = baseUrl.replace(/\/$/, '').replace(/\/api$/, '')
  const data = await fetchJson(`${root}/api/tags`) as { models?: unknown[] }
  return asArray(data.models).map((m) => {
    const o = m as { name?: string; model?: string }
    const id = o.name ?? o.model ?? ''
    return { id, label: id }
  }).filter(m => m.id)
}

// GET /api/settings/models?providerId=X
export async function GET(req: NextRequest) {
  const providerId = req.nextUrl.searchParams.get('providerId') as ProviderId | null
  if (!providerId || !PROVIDERS[providerId]) {
    return NextResponse.json({ error: 'Invalid providerId' }, { status: 400 })
  }
  const provider = PROVIDERS[providerId]
  const keyRow = getProviderKey(providerId)
  const apiKey = keyRow?.api_key ?? ''
  const baseUrl = keyRow?.base_url ?? provider.defaultBaseUrl ?? ''

  if (!apiKey && !provider.optionalKey) {
    return NextResponse.json({ error: 'No API key configured' }, { status: 400 })
  }

  try {
    let models: LiveModel[] = []
    switch (providerId) {
      case 'openai':
        models = await listOpenAICompatible(baseUrl || 'https://api.openai.com/v1', apiKey)
        break
      case 'anthropic':
        models = await listAnthropic(apiKey)
        break
      case 'google':
        models = await listGoogle(apiKey)
        break
      case 'mistral':
        models = await listOpenAICompatible('https://api.mistral.ai/v1', apiKey)
        break
      case 'groq':
        models = await listOpenAICompatible('https://api.groq.com/openai/v1', apiKey)
        break
      case 'xai':
        models = await listOpenAICompatible('https://api.x.ai/v1', apiKey)
        break
      case 'deepseek':
        models = await listOpenAICompatible('https://api.deepseek.com', apiKey)
        break
      case 'openrouter':
        models = await listOpenAICompatible('https://openrouter.ai/api/v1', apiKey)
        break
      case 'ollama':
        models = await listOllama(baseUrl || 'http://localhost:11434/api')
        break
      case 'lmstudio':
        models = await listOpenAICompatible(
          baseUrl || 'http://localhost:1234/v1',
          apiKey || 'lm-studio',
        )
        break
    }

    // Sort alphabetically (case-insensitive)
    models.sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }))
    return NextResponse.json({ models })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to fetch models' },
      { status: 502 },
    )
  }
}
