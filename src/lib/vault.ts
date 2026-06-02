import path from 'path'
import fs from 'fs'
import os from 'os'
import { getVaultPath } from './settings'

// Default location used when no env override and no persisted setting exist.
const DEFAULT_VAULT = path.join(os.homedir(), 'Documents', 'LLMWiki')

function resolveInitialRoot(): string {
  if (process.env.VAULT_PATH) return process.env.VAULT_PATH
  try {
    const persisted = getVaultPath()
    if (persisted) return persisted
  } catch {
    /* DB not initialised yet — fall through */
  }
  return DEFAULT_VAULT
}

// Vault root — mutable so Settings UI can swap it at runtime via setVaultRoot()
export let VAULT_ROOT = resolveInitialRoot()

// Sub-directories inside the vault
export let RAW_DIR = path.join(VAULT_ROOT, 'raw')
export let WIKI_DIR = path.join(VAULT_ROOT, 'wiki')
export let SCHEMA_DIR = path.join(VAULT_ROOT, 'schema')
export let WIKI_TOPICS_DIR  = path.join(WIKI_DIR, 'topics')
export let WIKI_SOURCES_DIR = path.join(WIKI_DIR, 'sources')

/** Repoint the vault root and recompute all derived paths. Call after persisting. */
export function setVaultRoot(p: string) {
  VAULT_ROOT = p
  RAW_DIR = path.join(p, 'raw')
  WIKI_DIR = path.join(p, 'wiki')
  SCHEMA_DIR = path.join(p, 'schema')
  WIKI_TOPICS_DIR  = path.join(WIKI_DIR, 'topics')
  WIKI_SOURCES_DIR = path.join(WIKI_DIR, 'sources')
}

// Path to the bundled schema template (shipped in the repo)
const SCHEMA_TEMPLATE = path.join(process.cwd(), 'templates', 'CLAUDE.md')

/** Ensure the vault skeleton exists (idempotent) */
export function ensureVaultStructure() {
  for (const dir of [
    RAW_DIR, WIKI_DIR, SCHEMA_DIR,
    WIKI_TOPICS_DIR, WIKI_SOURCES_DIR,
    path.join(RAW_DIR, 'articles'),
    path.join(RAW_DIR, 'papers'),
    path.join(RAW_DIR, 'clips'),
  ]) {
    fs.mkdirSync(dir, { recursive: true })
  }

  // Seed schema/CLAUDE.md from the bundled template if it doesn't exist
  const claudeMd = path.join(SCHEMA_DIR, 'CLAUDE.md')
  if (!fs.existsSync(claudeMd) && fs.existsSync(SCHEMA_TEMPLATE)) {
    fs.copyFileSync(SCHEMA_TEMPLATE, claudeMd)
  }

  // Seed wiki/index.md if missing
  const indexMd = path.join(WIKI_DIR, 'index.md')
  if (!fs.existsSync(indexMd)) {
    fs.writeFileSync(indexMd,
      `---\ntitle: Index\ntype: index\n---\n\n# Wiki Index\n\n> Topic pages will appear here as you ingest sources.\n`,
      'utf8'
    )
  }
}

/** Read the schema/CLAUDE.md file (returns empty string if missing) */
export function readSchema(): string {
  const p = path.join(SCHEMA_DIR, 'CLAUDE.md')
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : ''
}

/** Walk a directory recursively and return all file paths */
export function walkDir(dir: string, base = dir): string[] {
  if (!fs.existsSync(dir)) return []
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      files.push(...walkDir(full, base))
    } else {
      files.push(path.relative(base, full))
    }
  }
  return files
}

/** Count markdown files in wiki/ */
export function countWikiPages(): number {
  const files = walkDir(WIKI_DIR)
  return files.filter(f => f.endsWith('.md')).length
}

/** Resolve a relative path (from vault root) to an absolute path */
export function vaultAbs(relative: string) {
  return path.join(VAULT_ROOT, relative)
}

/** Allowed source file extensions */
export const ALLOWED_EXTENSIONS = new Set([
  '.md', '.txt', '.pdf', '.png', '.jpg', '.jpeg', '.gif', '.webp',
  '.csv', '.json', '.yaml', '.yml', '.html', '.epub',
])

export function isAllowedFile(filename: string): boolean {
  const ext = path.extname(filename).toLowerCase()
  return ALLOWED_EXTENSIONS.has(ext)
}
