import { NextRequest, NextResponse } from 'next/server'
import { generateText } from 'ai'
import { createLanguageModel } from '@/lib/providers/client'
import { getProviderKey } from '@/lib/settings'
import { PROVIDERS, type ProviderId } from '@/lib/providers/registry'
import { withRateLimit } from '@/lib/rate-limit'
import { recordLlmCall, shortError } from '@/lib/llm-log'

// POST /api/settings/test — { providerId, modelId? }
export async function POST(req: NextRequest) {
  const { providerId, modelId } = await req.json() as {
    providerId: ProviderId
    modelId?: string
  }

  const provider = PROVIDERS[providerId]
  if (!provider) {
    return NextResponse.json({ ok: false, error: 'Unknown provider' }, { status: 400 })
  }

  const keyRow = getProviderKey(providerId)
  if (!keyRow?.api_key && !provider.optionalKey) {
    return NextResponse.json({ ok: false, error: 'API key not configured' }, { status: 400 })
  }

  const targetModel = modelId ?? provider.defaultModel
  const startedAt = Date.now()

  try {
    const model = createLanguageModel(providerId, {
      apiKey:  keyRow?.api_key ?? undefined,
      baseUrl: keyRow?.base_url ?? provider.defaultBaseUrl,
      modelId: targetModel,
    })

    const result = await withRateLimit(
      providerId,
      { rpm: keyRow?.rpm ?? 0, concurrency: keyRow?.concurrency ?? 1 },
      () => generateText({
        model,
        prompt: 'Reply with exactly the word: pong',
        maxOutputTokens: 10,
      }),
    )

    recordLlmCall({
      providerId,
      modelId:      targetModel,
      operation:    'test',
      inputTokens:  result.usage?.inputTokens  ?? null,
      outputTokens: result.usage?.outputTokens ?? null,
      durationMs:   Date.now() - startedAt,
      ok: true,
    })

    return NextResponse.json({
      ok: true,
      model: targetModel,
      reply: result.text.trim(),
    })
  } catch (e) {
    recordLlmCall({
      providerId,
      modelId:    targetModel,
      operation:  'test',
      durationMs: Date.now() - startedAt,
      ok: false,
      error: shortError(e),
    })
    const message = e instanceof Error ? e.message : 'Unknown error'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
