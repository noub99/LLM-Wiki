import path from 'path'
import fs from 'fs'
import { z } from 'zod'
import { generateText } from 'ai'
import { VAULT_ROOT, WIKI_DIR, ensureVaultStructure, readSchema } from './vault'
import { listWikiPages } from './wiki'
import { createLanguageModel } from './providers/client'
import { getActiveProvider } from './settings'
import { PROVIDERS } from './providers/registry'
import { withRateLimit } from './rate-limit'
import { recordLlmCall, shortError } from './llm-log'

// ─── Zod schema describing the LLM output ────────────────────────────
export const FileOpSchema = z.object({
  op: z.enum(['create', 'update', 'append']).describe(
    'create=new file; update=overwrite existing; append=add to end of existing'
  ),
  path: z.string().describe(
    'Path relative to vault root (e.g. "wiki/topics/foo.md"). Must stay under wiki/.'
  ),
  content: z.string().describe('Full file content for create/update; chunk to append for append.'),
  reason: z.string().describe('One-line explanation of why this change.'),
})
export type FileOp = z.infer<typeof FileOpSchema>

export const IngestPlanSchema = z.object({
  operations: z.array(FileOpSchema).min(1).describe(
    'Ordered list of file operations to perform on the wiki.'
  ),
  notes: z.string().optional().describe('Brief overall summary of what this plan does.'),
})
export type IngestPlan = z.infer<typeof IngestPlanSchema>

// ─── Prompt builder ──────────────────────────────────────────────────
function buildPrompt(args: {
  schema: string
  filename: string
  category: string | null
  sourceContent: string
  existingPages: { path: string; title: string; excerpt: string }[]
}) {
  const { schema, filename, category, sourceContent, existingPages } = args

  const pageList = existingPages.length
    ? existingPages.map(p => `- ${p.path} — **${p.title}** — ${p.excerpt}`).join('\n')
    : '(none yet — wiki is empty)'

  return `
You are integrating a new source into an LLM Wiki. Follow the conventions below.

# Wiki Conventions
${schema}

# Existing wiki pages
${pageList}

# New source
- Filename: ${filename}
${category ? `- Category: ${category}` : ''}

\`\`\`
${sourceContent}
\`\`\`

# Your task
Produce a list of file operations (create / update / append) that:

1. **Always** create a source page at \`wiki/sources/<slug>.md\` summarizing this source.
2. **Create or update topic pages** in \`wiki/topics/\` for the major concepts. Prefer
   updating an existing topic page (via \`update\` or \`append\`) over creating duplicates.
3. **Update \`wiki/index.md\`** if you are adding any new topic pages.

Constraints:
- All paths must start with \`wiki/\` and not contain \`..\`.
- For \`create\` and \`update\`, return the FULL file content (including frontmatter).
- For \`append\`, return only the chunk to add (it will be appended verbatim).
- Use \`[[Page Name]]\` for cross-links. Cite source pages as \`[[sources/<slug>]]\`.
- Keep topic pages under ~500 words.
- Provide a one-line \`reason\` for each operation.

# Keyword linking (important)
Identify all significant domain terms, concepts, acronyms, and proper nouns from the source.
- Wrap every occurrence of a keyword as an Obsidian wikilink: \`[[Keyword]]\`
- Each keyword should have its own topic page under \`wiki/topics/<keyword-slug>.md\`
- First occurrence of a keyword in a page should be linked; subsequent occurrences are optional
- Aim to extract at least 5–10 keywords per source
- Use consistent casing for keyword links (e.g. always \`[[AML]]\` not sometimes \`[[aml]]\`)
`.trim()
}

// ─── Main entry: generate a plan (no disk writes yet) ────────────────
export async function generateIngestPlan(opts: {
  filename: string
  category: string | null
  sourceContent: string
}): Promise<{ plan: IngestPlan; provider: string; model: string }> {
  ensureVaultStructure()

  const active = getActiveProvider()
  const provider = PROVIDERS[active.providerId]
  if (!active.apiKey && !provider.optionalKey) {
    throw new Error(`No API key configured for ${provider.name}. Visit Settings.`)
  }

  const model = createLanguageModel(active.providerId, {
    apiKey:  active.apiKey ?? undefined,
    baseUrl: active.baseUrl ?? provider.defaultBaseUrl,
    modelId: active.modelId,
  })

  const prompt = buildPrompt({
    schema: readSchema(),
    filename: opts.filename,
    category: opts.category,
    sourceContent: opts.sourceContent,
    existingPages: listWikiPages(),
  })

  const startedAt = Date.now()
  let llmResult
  try {
    llmResult = await withRateLimit(
      active.providerId,
      { rpm: active.rpm, concurrency: active.concurrency },
      () => generateText({
        model,
        system: 'You are a JSON-only assistant. Respond ONLY with a valid JSON object with this exact shape: {"operations": [...], "notes": "..."}. Each operation must have fields: "op" (one of "create","update","append"), "path", "content", "reason". Do not return a bare array. Do not use "operation" — use "op". No markdown, no code fences, no thinking tags.',
        prompt,
      }),
    )
  } catch (e) {
    recordLlmCall({
      providerId: active.providerId,
      modelId:    active.modelId,
      operation:  'ingest',
      durationMs: Date.now() - startedAt,
      ok: false,
      error: shortError(e),
      meta: { filename: opts.filename, category: opts.category },
    })
    throw e
  }
  recordLlmCall({
    providerId:   active.providerId,
    modelId:      active.modelId,
    operation:    'ingest',
    inputTokens:  llmResult.usage?.inputTokens  ?? null,
    outputTokens: llmResult.usage?.outputTokens ?? null,
    durationMs:   Date.now() - startedAt,
    ok: true,
    meta: { filename: opts.filename, category: opts.category },
  })
  const { text } = llmResult

  // Strip <think>...</think> blocks (Qwen3 and similar reasoning models)
  // then extract the first JSON object or array from the response
  const stripped = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
  const jsonMatch = stripped.match(/(\{[\s\S]*\}|\[[\s\S]*\])/)
  if (!jsonMatch) {
    throw new Error(`LLM did not return JSON. Raw response:\n${text.slice(0, 500)}`)
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(jsonMatch[0])
  } catch {
    throw new Error(`LLM returned invalid JSON. Raw response:\n${text.slice(0, 500)}`)
  }

  // Normalize: if LLM returned a bare array, wrap it; also normalize "operation" → "op"
  if (Array.isArray(parsed)) {
    parsed = { operations: parsed }
  }
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>
    if (Array.isArray(obj.operations)) {
      obj.operations = (obj.operations as Record<string, unknown>[]).map(op => ({
        ...op,
        op: op.op ?? op.operation,
      }))
    }
  }

  const result = IngestPlanSchema.safeParse(parsed)
  if (!result.success) {
    throw new Error(`LLM response did not match schema: ${result.error.message}`)
  }
  const object = result.data

  // Validate paths server-side as defense-in-depth
  for (const o of object.operations) {
    const norm = path.posix.normalize(o.path)
    if (!norm.startsWith('wiki/') || norm.includes('..')) {
      throw new Error(`LLM produced unsafe path: ${o.path}`)
    }
  }

  return {
    plan: object,
    provider: active.providerId,
    model: active.modelId,
  }
}

// ─── Apply a plan to disk ────────────────────────────────────────────
export interface AppliedOp extends FileOp {
  applied: boolean
  error?: string
  /** Was the file already present before the op ran? */
  existedBefore: boolean
}

export function applyIngestPlan(plan: IngestPlan): AppliedOp[] {
  const results: AppliedOp[] = []

  for (const op of plan.operations) {
    const norm = path.posix.normalize(op.path)
    const safe = norm.startsWith('wiki/') && !norm.includes('..')
    const abs = path.join(VAULT_ROOT, norm)
    const existedBefore = fs.existsSync(abs)

    if (!safe) {
      results.push({ ...op, applied: false, existedBefore, error: 'unsafe path' })
      continue
    }

    try {
      fs.mkdirSync(path.dirname(abs), { recursive: true })
      if (op.op === 'create' || op.op === 'update') {
        fs.writeFileSync(abs, op.content, 'utf8')
      } else if (op.op === 'append') {
        const sep = existedBefore && fs.readFileSync(abs, 'utf8').endsWith('\n') ? '' : '\n'
        fs.appendFileSync(abs, sep + op.content + (op.content.endsWith('\n') ? '' : '\n'), 'utf8')
      }
      results.push({ ...op, applied: true, existedBefore })
    } catch (e) {
      results.push({
        ...op,
        applied: false,
        existedBefore,
        error: e instanceof Error ? e.message : 'write failed',
      })
    }
  }

  return results
}

/** Append a structured ingest entry to wiki/log.md */
export function appendIngestLog(args: {
  filename: string
  provider: string
  model: string
  applied: AppliedOp[]
  notes?: string
}) {
  const today = new Date().toISOString().slice(0, 10)
  const lines = [
    ``,
    `## [${today}] ingest | ${args.filename}`,
    `- Provider: ${args.provider} (${args.model})`,
    ...(args.notes ? [`- Notes: ${args.notes}`] : []),
    `- Operations:`,
    ...args.applied.map(o => {
      const ok = o.applied ? '✓' : '✗'
      const wikiLink = o.path.startsWith('wiki/') ? `[[${o.path.slice(5).replace(/\.md$/, '')}]]` : o.path
      return `  - ${ok} \`${o.op}\` ${wikiLink} — ${o.reason}${o.error ? ` (${o.error})` : ''}`
    }),
    ``,
  ]
  fs.appendFileSync(path.join(WIKI_DIR, 'log.md'), lines.join('\n'), 'utf8')
}
