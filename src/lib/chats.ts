import { getDb } from './db'

export interface ChatThread {
  id: number
  title: string
  created_at: string
  updated_at: string
  message_count: number
}

export interface ChatMessage {
  id: number
  thread_id: number
  role: 'user' | 'assistant' | 'system'
  content: string
  created_at: string
}

const MAX_TITLE_LEN = 60

/** Derive a short human title from a user prompt. */
export function deriveTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim()
  if (!cleaned) return 'New chat'
  // Cut on sentence boundary if there's one near the start, else hard truncate.
  const punct = cleaned.search(/[.!?]\s/)
  const stop = punct > 0 && punct <= MAX_TITLE_LEN ? punct : MAX_TITLE_LEN
  let title = cleaned.slice(0, stop)
  if (cleaned.length > stop) title = title.replace(/\s+\S*$/, '') + '…'
  return title || 'New chat'
}

export function listChats(): ChatThread[] {
  const db = getDb()
  return db.prepare(`
    SELECT t.id, t.title, t.created_at, t.updated_at,
           (SELECT COUNT(*) FROM chat_messages m WHERE m.thread_id = t.id) AS message_count
    FROM chat_threads t
    ORDER BY t.updated_at DESC, t.id DESC
  `).all() as ChatThread[]
}

export function createChat(title?: string): ChatThread {
  const db = getDb()
  const info = db.prepare(
    `INSERT INTO chat_threads (title) VALUES (?)`,
  ).run(title?.trim() || 'New chat')
  return getChat(Number(info.lastInsertRowid))!
}

export function getChat(id: number): ChatThread | null {
  const db = getDb()
  const row = db.prepare(`
    SELECT t.id, t.title, t.created_at, t.updated_at,
           (SELECT COUNT(*) FROM chat_messages m WHERE m.thread_id = t.id) AS message_count
    FROM chat_threads t WHERE t.id = ?
  `).get(id) as ChatThread | undefined
  return row ?? null
}

export function renameChat(id: number, title: string): boolean {
  const t = title.trim().slice(0, 200)
  if (!t) return false
  const db = getDb()
  const info = db.prepare(
    `UPDATE chat_threads SET title = ?, updated_at = datetime('now') WHERE id = ?`,
  ).run(t, id)
  return info.changes > 0
}

export function deleteChat(id: number): boolean {
  const db = getDb()
  const info = db.prepare(`DELETE FROM chat_threads WHERE id = ?`).run(id)
  return info.changes > 0
}

export function listMessages(threadId: number): ChatMessage[] {
  const db = getDb()
  return db.prepare(`
    SELECT id, thread_id, role, content, created_at
    FROM chat_messages WHERE thread_id = ? ORDER BY id ASC
  `).all(threadId) as ChatMessage[]
}

export function appendMessage(
  threadId: number,
  role: ChatMessage['role'],
  content: string,
): ChatMessage | null {
  if (!content) return null
  const db = getDb()
  const info = db.prepare(
    `INSERT INTO chat_messages (thread_id, role, content) VALUES (?, ?, ?)`,
  ).run(threadId, role, content)
  db.prepare(
    `UPDATE chat_threads SET updated_at = datetime('now') WHERE id = ?`,
  ).run(threadId)
  return db.prepare(
    `SELECT id, thread_id, role, content, created_at FROM chat_messages WHERE id = ?`,
  ).get(Number(info.lastInsertRowid)) as ChatMessage
}

/**
 * Auto-title a chat from its first user message if it still has the default title.
 * Returns the new title if it was updated, otherwise null.
 */
export function maybeAutoTitle(threadId: number): string | null {
  const db = getDb()
  const t = db.prepare(`SELECT title FROM chat_threads WHERE id = ?`).get(threadId) as
    | { title: string }
    | undefined
  if (!t) return null
  if (t.title && t.title !== 'New chat') return null
  const firstUser = db.prepare(
    `SELECT content FROM chat_messages WHERE thread_id = ? AND role = 'user' ORDER BY id ASC LIMIT 1`,
  ).get(threadId) as { content: string } | undefined
  if (!firstUser) return null
  const title = deriveTitle(firstUser.content)
  db.prepare(
    `UPDATE chat_threads SET title = ?, updated_at = datetime('now') WHERE id = ?`,
  ).run(title, threadId)
  return title
}
