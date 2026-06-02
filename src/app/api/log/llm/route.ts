import { NextRequest, NextResponse } from 'next/server'
import { listLlmCalls, getLlmCallStats, type LlmOperation } from '@/lib/llm-log'

export async function GET(req: NextRequest) {
  const url = req.nextUrl
  const limit  = Math.min(500, Number(url.searchParams.get('limit')  ?? 200))
  const offset = Math.max(0,   Number(url.searchParams.get('offset') ?? 0))
  const providerId = url.searchParams.get('providerId') ?? undefined
  const opParam = url.searchParams.get('operation')
  const operation: LlmOperation | undefined =
    opParam === 'ingest' || opParam === 'chat' || opParam === 'test' ? opParam : undefined
  const errorsOnly = url.searchParams.get('errorsOnly') === '1'

  const entries = listLlmCalls({ limit, offset, providerId, operation, errorsOnly })
  const stats = getLlmCallStats()

  return NextResponse.json({
    entries: entries.map(e => ({
      ...e,
      ok: e.ok === 1,
      meta: e.meta ? safeParseJson(e.meta) : null,
    })),
    stats,
  })
}

function safeParseJson(s: string): unknown {
  try { return JSON.parse(s) } catch { return s }
}
