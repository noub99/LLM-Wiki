import { NextResponse } from 'next/server'
import path from 'path'
import fs from 'fs'
import { WIKI_DIR, walkDir, ensureVaultStructure } from '@/lib/vault'

export interface WikiTreeNode {
  /** Path relative to wiki root, e.g. "topics/foo.md" */
  path: string
  name: string
  title: string
}

function readTitle(absPath: string, fallback: string): string {
  try {
    const lines = fs.readFileSync(absPath, 'utf8').split('\n')
    // Check frontmatter title first
    if (lines[0] === '---') {
      for (let i = 1; i < lines.length; i++) {
        if (lines[i] === '---') break
        const m = lines[i].match(/^title:\s*["']?(.+?)["']?\s*$/)
        if (m) return m[1]
      }
    }
    // Fall back to first H1
    const h1 = lines.find(l => l.startsWith('# '))
    if (h1) return h1.replace(/^#\s+/, '').trim()
  } catch {}
  return fallback
}

// GET /api/wiki/pages — list all wiki pages as a tree
export async function GET() {
  ensureVaultStructure()
  const files = walkDir(WIKI_DIR).filter(f => f.endsWith('.md'))

  const nodes: WikiTreeNode[] = files.map(rel => {
    const abs = path.join(WIKI_DIR, rel)
    const name = path.basename(rel, '.md')
    return {
      path: rel.split(path.sep).join('/'), // normalise to posix
      name,
      title: readTitle(abs, name),
    }
  })

  // Sort: index.md first, then log.md, then alphabetically by path
  nodes.sort((a, b) => {
    if (a.path === 'index.md') return -1
    if (b.path === 'index.md') return 1
    if (a.path === 'log.md') return -1
    if (b.path === 'log.md') return 1
    return a.path.localeCompare(b.path)
  })

  return NextResponse.json({ pages: nodes })
}
