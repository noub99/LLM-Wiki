import { NextRequest } from 'next/server'
import { streamText, convertToModelMessages, type UIMessage } from 'ai'
import path from 'path'
import fs from 'fs'
import { WIKI_DIR, walkDir, ensureVaultStructure } from '@/lib/vault'
import { createLanguageModel } from '@/lib/providers/client'
import { getActiveProvider } from '@/lib/settings'
import { PROVIDERS } from '@/lib/providers/registry'
import { acquireSlot } from '@/lib/rate-limit'
import { recordLlmCall, shortError } from '@/lib/llm-log'
import { appendMessage, maybeAutoTitle, getChat, createChat } from '@/lib/chats'

const MAX_CONTEXT_CHARS = 60_000

/**
 * Simple keyword search: score each wiki page by how many query words appear in it.
 * Returns top pages sorted by relevance.
 */
function findRelevantPages(query: string, topN = 8): { relPath: string; content: string; title: string }[] {
  ensureVaultStructure()
  const files = walkDir(WIKI_DIR).filter(f => f.endsWith('.md'))
  const words = query.toLowerCase().split(/\W+/).filter(w => w.length > 2)

  const scored = files.map(rel => {
    const abs = path.join(WIKI_DIR, rel)
    const content = fs.readFileSync(abs, 'utf8')
    const lower = content.toLowerCase()
    const score = words.reduce((s, w) => {
      let count = 0
      let pos = 0
      while ((pos = lower.indexOf(w, pos)) !== -1) { count++; pos++ }
      return s + count
    }, 0)

    // Parse title from frontmatter or first H1
    let title = path.basename(rel, '.md')
    const lines = content.split('\n')
    if (lines[0] === '---') {
      for (let i = 1; i < lines.length; i++) {
        if (lines[i] === '---') break
        const m = lines[i].match(/^title:\s*["']?(.+?)["']?\s*$/)
        if (m) { title = m[1]; break }
      }
    } else {
      const h1 = lines.find(l => l.startsWith('# '))
      if (h1) title = h1.replace(/^#\s+/, '').trim()
    }

    return { relPath: rel, content, title, score }
  })

  return scored
    .filter(p => p.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topN)
    .map(({ relPath, content, title }) => ({ relPath, content, title }))
}

function uiMessageToText(m: UIMessage): string {
  return (m.parts ?? [])
    .filter(p => p.type === 'text')
    .map(p => (p as { type: 'text'; text: string }).text)
    .join('')
}

// POST /api/chat  { messages: UIMessage[], threadId?: number }
export async function POST(req: NextRequest) {
  const { messages, threadId: rawThreadId } = await req.json() as {
    messages: UIMessage[]
    threadId?: number | null
  }

  // Resolve / create the persistent thread.
  let threadId: number | null = null
  if (typeof rawThreadId === 'number' && getChat(rawThreadId)) {
    threadId = rawThreadId
  } else {
    threadId = createChat().id
  }

  const lastUser = [...messages].reverse().find(m => m.role === 'user')
  const lastUserMessage = lastUser ? uiMessageToText(lastUser) : ''

  // Persist the user turn before we kick off the model.
  if (lastUserMessage) appendMessage(threadId, 'user', lastUserMessage)
  maybeAutoTitle(threadId)

  // Find relevant wiki pages for the latest user message
  const pages = findRelevantPages(lastUserMessage)

  // Build context block, respecting max chars
  let contextBlock = ''
  let chars = 0
  for (const p of pages) {
    const chunk = `### ${p.title} (${p.relPath})\n${p.content}\n\n`
    if (chars + chunk.length > MAX_CONTEXT_CHARS) break
    contextBlock += chunk
    chars += chunk.length
  }

  const system = contextBlock
    ? `You are a knowledgeable assistant for a private wiki. Answer questions using ONLY the wiki content provided below. If the answer isn't in the wiki, say so clearly. Use [[Page Name]] wikilink syntax when referencing wiki pages.

## Relevant Wiki Pages
${contextBlock}`
    : `You are a knowledgeable assistant for a private wiki. No relevant pages were found for this query. Let the user know and suggest they ingest more sources.`

  const active = getActiveProvider()
  const provider = PROVIDERS[active.providerId]
  if (!active.apiKey && !provider.optionalKey) {
    return new Response(JSON.stringify({ error: `No API key for ${provider.name}` }), { status: 400 })
  }

  const model = createLanguageModel(active.providerId, {
    apiKey: active.apiKey ?? undefined,
    baseUrl: active.baseUrl ?? provider.defaultBaseUrl,
    modelId: active.modelId,
  })

  // Hold a rate-limit slot for the lifetime of the stream.
  const release = await acquireSlot(active.providerId, {
    rpm: active.rpm,
    concurrency: active.concurrency,
  })

  // Safety net: always release within a bounded time even if callbacks
  // never fire (e.g. client disconnects, sync error before stream starts).
  const safetyTimer = setTimeout(release, 10 * 60_000)
  let released = false
  const releaseOnce = () => {
    if (released) return
    released = true
    clearTimeout(safetyTimer)
    release()
  }

  const startedAt = Date.now()
  const queryPreview = lastUserMessage.slice(0, 200)

  try {
    const result = streamText({
      model,
      system,
      messages: await convertToModelMessages(messages),
      onFinish: ({ usage, text }) => {
        if (text) appendMessage(threadId!, 'assistant', text)
        recordLlmCall({
          providerId:   active.providerId,
          modelId:      active.modelId,
          operation:    'chat',
          inputTokens:  usage?.inputTokens  ?? null,
          outputTokens: usage?.outputTokens ?? null,
          durationMs:   Date.now() - startedAt,
          ok: true,
          meta: { query: queryPreview, contextPages: pages.length, threadId },
        })
        releaseOnce()
      },
      onError: ({ error }) => {
        recordLlmCall({
          providerId: active.providerId,
          modelId:    active.modelId,
          operation:  'chat',
          durationMs: Date.now() - startedAt,
          ok: false,
          error: shortError(error),
          meta: { query: queryPreview, contextPages: pages.length, threadId },
        })
        releaseOnce()
      },
      onAbort: releaseOnce,
    })

    const response = result.toUIMessageStreamResponse()
    response.headers.set('x-thread-id', String(threadId))
    return response
  } catch (e) {
    recordLlmCall({
      providerId: active.providerId,
      modelId:    active.modelId,
      operation:  'chat',
      durationMs: Date.now() - startedAt,
      ok: false,
      error: shortError(e),
      meta: { query: queryPreview, contextPages: pages.length, threadId, phase: 'pre-stream' },
    })
    releaseOnce()
    throw e
  }
}
