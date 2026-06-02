import { NextResponse } from 'next/server'
import { ensureVaultStructure, WIKI_DIR, walkDir } from '@/lib/vault'
import path from 'path'
import fs from 'fs'

interface WikiIssue {
  type: 'orphan' | 'stale' | 'missing-link' | 'contradiction'
  page?: string
  message: string
  severity: 'info' | 'warning' | 'critical'
}

export interface WikiHealthData {
  totalPages: number
  orphanPages: string[]
  wikiLinks: number
  averageLinksPerPage: number
  issues: WikiIssue[]
  lastUpdated: string | null
}

// GET /api/wiki-health
export async function GET() {
  ensureVaultStructure()

  const files = walkDir(WIKI_DIR)
  const mdFiles = files.filter(f => f.endsWith('.md') && !f.startsWith('.'))

  const issues: WikiIssue[] = []
  const pageLinks: Map<string, Set<string>> = new Map()
  let totalLinks = 0
  let lastUpdated: string | null = null

  // Parse all markdown files
  for (const file of mdFiles) {
    const absPath = path.join(WIKI_DIR, file)
    const content = fs.readFileSync(absPath, 'utf8')
    const stat = fs.statSync(absPath)

    if (!lastUpdated || new Date(stat.mtime) > new Date(lastUpdated)) {
      lastUpdated = stat.mtime.toISOString()
    }

    // Extract wikilinks [[...]]
    const linkMatches = content.matchAll(/\[\[([^\]]+)\]\]/g)
    const links = new Set<string>()
    for (const match of linkMatches) {
      links.add(match[1].split('|')[0].trim())
    }
    pageLinks.set(file, links)
    totalLinks += links.size
  }

  // Find orphan pages (no outbound or inbound links)
  for (const file of mdFiles) {
    const basename = path.basename(file, '.md')
    const outbound = pageLinks.get(file) ?? new Set()
    let inbound = 0
    for (const links of pageLinks.values()) {
      if (links.has(basename) || links.has(file)) inbound++
    }
    if (outbound.size === 0 && inbound === 0 && !['index', 'log'].includes(basename)) {
      issues.push({
        type: 'orphan',
        page: file,
        message: `Page has no links in or out. Consider linking it from index or other pages.`,
        severity: 'warning',
      })
    }
  }

  // Check for missing cross-references (referenced but doesn't exist)
  const pageSet = new Set(mdFiles.map(f => path.basename(f, '.md')))
  for (const [, links] of pageLinks.entries()) {
    for (const link of links) {
      if (!pageSet.has(link) && link !== 'index.md') {
        issues.push({
          type: 'missing-link',
          message: `Link to '${link}' but page doesn't exist`,
          severity: 'info',
        })
      }
    }
  }

  // Check for stale index.md
  const indexPath = path.join(WIKI_DIR, 'index.md')
  if (fs.existsSync(indexPath)) {
    const indexStat = fs.statSync(indexPath)
    const daysSinceUpdate = (Date.now() - indexStat.mtime.getTime()) / (1000 * 60 * 60 * 24)
    if (daysSinceUpdate > 7) {
      issues.push({
        type: 'stale',
        page: 'index.md',
        message: `Index hasn't been updated in ${Math.floor(daysSinceUpdate)} days. Run a lint pass.`,
        severity: 'warning',
      })
    }
  }

  return NextResponse.json({
    totalPages: mdFiles.length,
    orphanPages: issues
      .filter(i => i.type === 'orphan')
      .map(i => i.page || '')
      .filter(Boolean),
    wikiLinks: totalLinks,
    averageLinksPerPage: mdFiles.length > 0 ? Math.round(totalLinks / mdFiles.length * 10) / 10 : 0,
    issues,
    lastUpdated,
  } as WikiHealthData)
}
