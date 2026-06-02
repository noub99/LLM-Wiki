import path from 'path'
import fs from 'fs'

/**
 * Extract plain text from a source file.
 * Returns { text, truncated } — text is always ≤ MAX_CHARS.
 */
export async function extractText(
  absPath: string,
  filename: string,
): Promise<{ text: string; truncated: boolean }> {
  const ext = path.extname(filename).toLowerCase()
  const MAX_CHARS = 100_000

  let raw: string

  if (ext === '.pdf') {
    raw = await extractPdf(absPath)
  } else {
    // All other supported text formats
    raw = fs.readFileSync(absPath, 'utf8')
  }

  if (raw.length > MAX_CHARS) {
    return { text: raw.slice(0, MAX_CHARS) + '\n\n... [truncated]', truncated: true }
  }
  return { text: raw, truncated: false }
}

async function extractPdf(absPath: string): Promise<string> {
  const { PDFParse } = await import('pdf-parse')
  const buffer = fs.readFileSync(absPath)
  const parser = new PDFParse({ data: buffer })
  const result = await parser.getText()
  return result.text
}

export const INGESTABLE_EXTENSIONS = new Set([
  '.md', '.txt', '.csv', '.json', '.yaml', '.yml', '.html', '.pdf',
])

export function isIngestable(filename: string): boolean {
  return INGESTABLE_EXTENSIONS.has(path.extname(filename).toLowerCase())
}
