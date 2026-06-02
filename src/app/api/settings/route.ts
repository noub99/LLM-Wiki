import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import os from 'os'
import fs from 'fs'
import {
  getActiveProvider,
  setActiveProvider,
  getAllProviderKeys,
  setProviderKey,
  deleteProviderKey,
  maskKey,
  getVaultPath,
  setVaultPath,
} from '@/lib/settings'
import { setVaultRoot, VAULT_ROOT, ensureVaultStructure } from '@/lib/vault'
import { PROVIDER_LIST, type ProviderId } from '@/lib/providers/registry'

// GET /api/settings — return active provider, all configured keys (masked), and registry
export async function GET() {
  const active = getActiveProvider()
  const keys = getAllProviderKeys().map(k => ({
    provider_id: k.provider_id,
    api_key_masked: maskKey(k.api_key),
    has_api_key: !!k.api_key,
    base_url: k.base_url,
    rpm: k.rpm,
    concurrency: k.concurrency,
    updated_at: k.updated_at,
  }))

  return NextResponse.json({
    active: {
      providerId: active.providerId,
      modelId: active.modelId,
      hasApiKey: !!active.apiKey,
    },
    keys,
    registry: PROVIDER_LIST,
    vault: {
      path: VAULT_ROOT,
      envOverride: !!process.env.VAULT_PATH,
      defaultPath: path.join(os.homedir(), 'Documents', 'LLMWiki'),
    },
  })
}

// PATCH /api/settings — set active provider + model OR update a provider's key OR change vault path
export async function PATCH(req: NextRequest) {
  const body = await req.json() as {
    activeProviderId?: ProviderId
    activeModelId?: string
    providerKey?: {
      providerId: ProviderId
      apiKey?: string | null   // null clears
      baseUrl?: string | null
      rpm?: number
      concurrency?: number
    }
    vaultPath?: string
  }

  if (body.activeProviderId && body.activeModelId) {
    setActiveProvider(body.activeProviderId, body.activeModelId)
  }

  if (body.providerKey) {
    const { providerId, apiKey, baseUrl, rpm, concurrency } = body.providerKey
    if (apiKey === null && baseUrl === null && rpm === undefined && concurrency === undefined) {
      deleteProviderKey(providerId)
    } else {
      setProviderKey(providerId, apiKey ?? null, baseUrl ?? null, { rpm, concurrency })
    }
  }

  if (typeof body.vaultPath === 'string') {
    if (process.env.VAULT_PATH) {
      return NextResponse.json(
        { error: 'Vault path is locked by VAULT_PATH env var. Unset it to edit from Settings.' },
        { status: 400 },
      )
    }
    const trimmed = body.vaultPath.trim()
    if (!trimmed || !path.isAbsolute(trimmed)) {
      return NextResponse.json(
        { error: 'Vault path must be a non-empty absolute path.' },
        { status: 400 },
      )
    }
    // Refuse to point at a file
    if (fs.existsSync(trimmed) && !fs.statSync(trimmed).isDirectory()) {
      return NextResponse.json(
        { error: 'Vault path exists and is not a directory.' },
        { status: 400 },
      )
    }
    setVaultPath(trimmed)
    setVaultRoot(trimmed)
    ensureVaultStructure()
  }

  return NextResponse.json({ ok: true })
}
