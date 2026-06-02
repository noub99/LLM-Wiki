import Database from 'better-sqlite3'
import path from 'path'
import os from 'os'
import fs from 'fs'

const DB_DIR = path.join(os.homedir(), '.llmwiki')
const DB_PATH = path.join(DB_DIR, 'state.db')

let _db: Database.Database | null = null

export function getDb(): Database.Database {
  if (_db) return _db
  fs.mkdirSync(DB_DIR, { recursive: true })
  _db = new Database(DB_PATH)
  _db.pragma('journal_mode = WAL')
  _db.pragma('foreign_keys = ON')
  migrate(_db)
  return _db
}

function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT    NOT NULL UNIQUE,
      slug        TEXT    NOT NULL UNIQUE,
      color       TEXT    NOT NULL DEFAULT '#6366f1',
      description TEXT,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sources (
      id                 INTEGER PRIMARY KEY AUTOINCREMENT,
      filename           TEXT    NOT NULL,
      relative_path      TEXT    NOT NULL UNIQUE,
      original_url       TEXT,
      category_id        INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      status             TEXT    NOT NULL DEFAULT 'pending'
                                 CHECK(status IN ('pending','ingested','failed','skipped')),
      notes              TEXT,
      file_size          INTEGER NOT NULL DEFAULT 0,
      size_bytes         INTEGER NOT NULL DEFAULT 0,
      added_at           TEXT    NOT NULL DEFAULT (datetime('now')),
      ingested_at        TEXT,
      wiki_pages_touched INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_sources_status   ON sources(status);
    CREATE INDEX IF NOT EXISTS idx_sources_category ON sources(category_id);

    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS provider_keys (
      provider_id TEXT PRIMARY KEY,
      api_key     TEXT,
      base_url    TEXT,
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)

  // Non-destructive column additions for existing databases
  const addIfMissing = (table: string, column: string, def: string) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
    if (!cols.some(c => c.name === column)) {
      db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`).run()
    }
  }
  // Track which wiki paths were created by each source
  db.exec(`
    CREATE TABLE IF NOT EXISTS source_wiki_pages (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      source_id  INTEGER NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
      wiki_path  TEXT    NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_swp_source ON source_wiki_pages(source_id);
  `)

  // Track keywords (wiki [[links]]) per category, accumulated across ingests
  db.exec(`
    CREATE TABLE IF NOT EXISTS keywords (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      term        TEXT    NOT NULL,
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      UNIQUE(term, category_id)
    );
    CREATE INDEX IF NOT EXISTS idx_keywords_category ON keywords(category_id);
  `)

  // Per-source keywords (which [[terms]] a single ingest contributed)
  db.exec(`
    CREATE TABLE IF NOT EXISTS source_keywords (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      source_id  INTEGER NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
      term       TEXT    NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now')),
      UNIQUE(source_id, term)
    );
    CREATE INDEX IF NOT EXISTS idx_source_keywords_source ON source_keywords(source_id);
  `)

  // Per-call LLM usage log (provider, model, tokens, latency, errors)
  db.exec(`
    CREATE TABLE IF NOT EXISTS llm_calls (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
      provider_id   TEXT    NOT NULL,
      model_id      TEXT    NOT NULL,
      operation     TEXT    NOT NULL CHECK(operation IN ('ingest','chat','test')),
      input_tokens  INTEGER,
      output_tokens INTEGER,
      total_tokens  INTEGER,
      duration_ms   INTEGER,
      ok            INTEGER NOT NULL DEFAULT 1,
      error         TEXT,
      meta          TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_llm_calls_created   ON llm_calls(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_llm_calls_provider  ON llm_calls(provider_id);
    CREATE INDEX IF NOT EXISTS idx_llm_calls_operation ON llm_calls(operation);
  `)

  addIfMissing('sources', 'original_url', 'TEXT')
  addIfMissing('sources', 'size_bytes',   'INTEGER NOT NULL DEFAULT 0')

  // Per-provider rate limits. 0 = unlimited.
  addIfMissing('provider_keys', 'rpm',         'INTEGER NOT NULL DEFAULT 0')
  addIfMissing('provider_keys', 'concurrency', 'INTEGER NOT NULL DEFAULT 1')

  // Many-to-many sources ↔ categories. The legacy `sources.category_id` column
  // is kept as the "primary" category for compatibility, but this join table
  // is the source of truth for multi-category support.
  db.exec(`
    CREATE TABLE IF NOT EXISTS source_categories (
      source_id   INTEGER NOT NULL REFERENCES sources(id)    ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      PRIMARY KEY (source_id, category_id)
    );
    CREATE INDEX IF NOT EXISTS idx_source_categories_source   ON source_categories(source_id);
    CREATE INDEX IF NOT EXISTS idx_source_categories_category ON source_categories(category_id);
  `)

  // One-shot backfill: copy any existing sources.category_id into the join table.
  db.exec(`
    INSERT OR IGNORE INTO source_categories (source_id, category_id)
    SELECT id, category_id FROM sources WHERE category_id IS NOT NULL
  `)

  // Chat history
  db.exec(`
    CREATE TABLE IF NOT EXISTS chat_threads (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      title      TEXT    NOT NULL DEFAULT 'New chat',
      created_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS chat_messages (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      thread_id  INTEGER NOT NULL REFERENCES chat_threads(id) ON DELETE CASCADE,
      role       TEXT    NOT NULL CHECK(role IN ('user','assistant','system')),
      content    TEXT    NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_chat_messages_thread ON chat_messages(thread_id, id);
    CREATE INDEX IF NOT EXISTS idx_chat_threads_updated ON chat_threads(updated_at DESC);
  `)

  // Seed default categories if none exist
  const count = (db.prepare('SELECT COUNT(*) as n FROM categories').get() as { n: number }).n
  if (count === 0) {
    const insert = db.prepare(
      `INSERT INTO categories (name, slug, color, description) VALUES (?, ?, ?, ?)`
    )
    const seedCategories = [
      ['Research',    'research',    '#6366f1', 'Academic papers and research documents'],
      ['Articles',    'articles',    '#0ea5e9', 'Blog posts and online articles'],
      ['Books',       'books',       '#f59e0b', 'Books and long-form reading'],
      ['Notes',       'notes',       '#10b981', 'Personal notes and meeting transcripts'],
      ['Data',        'data',        '#ec4899', 'Datasets, spreadsheets, and structured data'],
      ['Media',       'media',       '#8b5cf6', 'Images, audio, and video transcripts'],
    ]
    for (const [name, slug, color, desc] of seedCategories) {
      insert.run(name, slug, color, desc)
    }
  }
}
