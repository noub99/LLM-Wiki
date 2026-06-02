import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import fs from 'fs'
import { JSDOM } from 'jsdom'
import { Readability } from '@mozilla/readability'
import { getDb } from '@/lib/db'
import { RAW_DIR, ensureVaultStructure } from '@/lib/vault'
import { setSourceCategories } from '@/lib/source-categories'
import { slugify } from '@/lib/utils'

// POST /api/sources/import-url  { url: string, categoryId?: number, categoryIds?: number[] }
export async function POST(req: NextRequest) {
  ensureVaultStructure()
  const body = await req.json() as { url: string; categoryId?: number; categoryIds?: number[] }
  const { url } = body
  const categoryIds: number[] = body.categoryIds?.length
    ? body.categoryIds
    : (body.categoryId != null ? [body.categoryId] : [])

  // Basic URL validation
  let parsed: URL
  try {
    parsed = new URL(url)
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Only http/https')
  } catch {
    return NextResponse.json({ error: 'Invalid URL. Must be http or https.' }, { status: 400 })
  }

  // Fetch the page
  let html: string
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; LLMWiki/1.0)',
        'Accept': 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    html = await res.text()
  } catch (e) {
    return NextResponse.json({
      error: `Could not fetch URL: ${e instanceof Error ? e.message : e}`,
    }, { status: 502 })
  }

  // Extract article content with Readability
  const dom = new JSDOM(html, { url })
  const reader = new Readability(dom.window.document)
  const article = reader.parse()
  if (!article || !article.textContent?.trim()) {
    return NextResponse.json({
      error: 'Could not extract readable content from this page. It may require JavaScript or be behind a paywall.',
    }, { status: 422 })
  }

  const title = article.title?.trim() || parsed.hostname
  const slug = slugify(title) || `clip-${Date.now()}`
  const filename = `${slug}.md`
  const clipsDir = path.join(RAW_DIR, 'clips')
  const destPath = path.join(clipsDir, filename)

  // Build a clean markdown document
  const today = new Date().toISOString().slice(0, 10)
  const markdown = [
    `---`,
    `title: "${title.replace(/"/g, '\\"')}"`,
    `source_url: ${url}`,
    `date_clipped: ${today}`,
    `site: ${parsed.hostname}`,
    `---`,
    ``,
    `# ${title}`,
    ``,
    `> Source: [${parsed.hostname}](${url})`,
    ``,
    article.textContent.trim(),
    ``,
  ].join('\n')

  // Avoid overwriting if slug collides
  let finalPath = destPath
  let finalFilename = filename
  if (fs.existsSync(finalPath)) {
    const stamp = Date.now()
    finalFilename = `${slug}-${stamp}.md`
    finalPath = path.join(clipsDir, finalFilename)
  }

  fs.writeFileSync(finalPath, markdown, 'utf8')

  const relativePath = path.posix.join('raw', 'clips', finalFilename)
  const sizeBytes = Buffer.byteLength(markdown, 'utf8')

  const db = getDb()
  const result = db.prepare(`
    INSERT INTO sources (filename, relative_path, original_url, size_bytes, status)
    VALUES (?, ?, ?, ?, 'pending')
  `).run(finalFilename, relativePath, url, sizeBytes)

  const sourceId = Number(result.lastInsertRowid)
  if (categoryIds.length > 0) {
    setSourceCategories(sourceId, categoryIds)
  }

  return NextResponse.json({
    id: sourceId,
    filename: finalFilename,
    title,
    relativePath,
    sizeBytes,
  })
}
