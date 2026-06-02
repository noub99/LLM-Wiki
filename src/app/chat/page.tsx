'use client'
import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport, type UIMessage } from 'ai'
import { useRef, useEffect, useState, useMemo, useCallback, Fragment } from 'react'
import Link from 'next/link'
import {
  Send, Bot, User, Loader2, Plus, Trash2, Pencil, Check, X, MessageCircle, RefreshCw,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface WikiPage { path: string; name: string; title: string }
interface ChatThread {
  id: number
  title: string
  created_at: string
  updated_at: string
  message_count: number
}
interface StoredMessage {
  id: number
  role: 'user' | 'assistant' | 'system'
  content: string
}

function renderWithWikilinks(text: string, index: Map<string, string>) {
  const parts: React.ReactNode[] = []
  const re = /\[\[([^\]|#]+?)(?:\|([^\]]+))?\]\]/g
  let last = 0
  let m: RegExpExecArray | null
  let key = 0
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(<Fragment key={key++}>{text.slice(last, m.index)}</Fragment>)
    const target = m[1].trim()
    const alias = (m[2] ?? target).trim()
    const targetPath = index.get(target.toLowerCase())
    if (targetPath) {
      parts.push(
        <Link
          key={key++}
          href={`/wiki/browse?p=${encodeURIComponent(targetPath)}`}
          className="underline decoration-indigo-300 decoration-2 underline-offset-2 hover:decoration-indigo-500 hover:text-indigo-700"
        >
          {alias}
        </Link>,
      )
    } else {
      parts.push(
        <span key={key++} className="text-gray-400 underline decoration-dotted decoration-gray-300" title="No wiki page found">
          {alias}
        </span>,
      )
    }
    last = re.lastIndex
  }
  if (last < text.length) parts.push(<Fragment key={key++}>{text.slice(last)}</Fragment>)
  return parts
}

function toUIMessages(stored: StoredMessage[]): UIMessage[] {
  return stored.map(m => ({
    id: String(m.id),
    role: m.role,
    parts: [{ type: 'text', text: m.content }],
  }))
}

function relativeTime(iso: string): string {
  const t = new Date(iso + (iso.endsWith('Z') ? '' : 'Z')).getTime()
  if (Number.isNaN(t)) return ''
  const diff = (Date.now() - t) / 1000
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  if (diff < 7 * 86400) return `${Math.floor(diff / 86400)}d ago`
  return new Date(t).toLocaleDateString()
}

export default function ChatPage() {
  const [chats, setChats] = useState<ChatThread[]>([])
  const [activeId, setActiveId] = useState<number | null>(null)
  const [initialMessages, setInitialMessages] = useState<UIMessage[]>([])
  const [chatKey, setChatKey] = useState(0)
  const [pageIndex, setPageIndex] = useState<Map<string, string>>(new Map())
  const [editing, setEditing] = useState<{ id: number; title: string } | null>(null)

  const refreshChats = useCallback(async () => {
    const r = await fetch('/api/chats').then(r => r.json())
    setChats(r.chats ?? [])
    return (r.chats ?? []) as ChatThread[]
  }, [])

  const selectChat = useCallback(async (id: number) => {
    setActiveId(id)
    const data = await fetch(`/api/chats/${id}/messages`).then(r => r.json())
    setInitialMessages(toUIMessages(data.messages ?? []))
    setChatKey(k => k + 1)
  }, [])

  useEffect(() => {
    refreshChats().then(list => {
      if (list.length > 0) void selectChat(list[0].id)
    })
    fetch('/api/wiki/pages')
      .then(r => r.json())
      .then((data: { pages: WikiPage[] }) => {
        const map = new Map<string, string>()
        for (const p of data.pages) {
          map.set(p.title.toLowerCase(), p.path)
          map.set(p.name.toLowerCase(), p.path)
          map.set(p.path.replace(/\.md$/, '').toLowerCase(), p.path)
        }
        setPageIndex(map)
      })
      .catch(() => {})
  }, [refreshChats, selectChat])

  const newChat = useCallback(async () => {
    const r = await fetch('/api/chats', { method: 'POST' }).then(r => r.json())
    await refreshChats()
    setActiveId(r.id)
    setInitialMessages([])
    setChatKey(k => k + 1)
  }, [refreshChats])

  const deleteThread = useCallback(async (id: number) => {
    if (!confirm('Delete this chat?')) return
    await fetch(`/api/chats/${id}`, { method: 'DELETE' })
    const list = await refreshChats()
    if (activeId === id) {
      if (list.length > 0) {
        void selectChat(list[0].id)
      } else {
        setActiveId(null)
        setInitialMessages([])
        setChatKey(k => k + 1)
      }
    }
  }, [activeId, refreshChats, selectChat])

  const renameThread = useCallback(async (id: number, title: string) => {
    await fetch(`/api/chats/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title }),
    })
    setEditing(null)
    await refreshChats()
  }, [refreshChats])

  const createThreadInline = useCallback(async () => {
    const r = await fetch('/api/chats', { method: 'POST' }).then(r => r.json())
    await refreshChats()
    setActiveId(r.id)
    return r.id as number
  }, [refreshChats])

  return (
    <div className="flex flex-1 min-h-screen overflow-hidden bg-gray-50">
      <aside className="w-64 shrink-0 border-r border-gray-100 bg-white flex flex-col">
        <div className="px-3 py-3 border-b border-gray-100 flex items-center justify-between">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Chats</span>
          <div className="flex items-center gap-1">
            <button onClick={() => refreshChats()} title="Refresh"
              className="p-1 text-gray-300 hover:text-gray-600">
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button onClick={newChat} title="New chat"
              className="p-1 text-indigo-600 hover:text-indigo-700">
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5">
          {chats.length === 0 && (
            <p className="px-2 py-6 text-xs text-gray-400 text-center">
              No chats yet.<br />
              <button onClick={newChat} className="mt-2 text-indigo-600 hover:text-indigo-700 underline">
                Start a new chat
              </button>
            </p>
          )}
          {chats.map(c => {
            const isActive = c.id === activeId
            const isEditing = editing?.id === c.id
            return (
              <div key={c.id} className={cn(
                'group flex items-center gap-1 rounded-lg transition-colors',
                isActive ? 'bg-indigo-50' : 'hover:bg-gray-50',
              )}>
                {isEditing ? (
                  <div className="flex-1 flex items-center gap-1 px-2 py-1.5">
                    <input
                      autoFocus
                      value={editing!.title}
                      onChange={e => setEditing({ id: c.id, title: e.target.value })}
                      onKeyDown={e => {
                        if (e.key === 'Enter') renameThread(c.id, editing!.title)
                        if (e.key === 'Escape') setEditing(null)
                      }}
                      className="flex-1 px-2 py-1 text-sm border border-indigo-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-400"
                    />
                    <button onClick={() => renameThread(c.id, editing!.title)}
                      className="p-1 text-green-600 hover:text-green-700">
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => setEditing(null)}
                      className="p-1 text-gray-400 hover:text-gray-600">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      onClick={() => selectChat(c.id)}
                      className={cn(
                        'flex-1 flex items-start gap-2 px-2 py-1.5 text-left text-sm min-w-0',
                        isActive ? 'text-indigo-700 font-medium' : 'text-gray-700',
                      )}
                    >
                      <MessageCircle className={cn('w-3.5 h-3.5 shrink-0 mt-0.5', isActive ? 'text-indigo-500' : 'text-gray-400')} />
                      <div className="flex-1 min-w-0">
                        <div className="truncate">{c.title}</div>
                        <div className="text-[11px] text-gray-400 mt-0.5">
                          {relativeTime(c.updated_at)} · {c.message_count} msg
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center pr-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={e => { e.stopPropagation(); setEditing({ id: c.id, title: c.title }) }}
                        title="Rename"
                        className="p-1 text-gray-400 hover:text-gray-700"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        onClick={e => { e.stopPropagation(); deleteThread(c.id) }}
                        title="Delete"
                        className="p-1 text-gray-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            )
          })}
        </nav>
      </aside>

      <ChatPanel
        key={chatKey}
        threadId={activeId}
        initialMessages={initialMessages}
        pageIndex={pageIndex}
        onAssistantDone={refreshChats}
        onCreateThread={createThreadInline}
      />
    </div>
  )
}

function ChatPanel(props: {
  threadId: number | null
  initialMessages: UIMessage[]
  pageIndex: Map<string, string>
  onAssistantDone: () => void
  onCreateThread: () => Promise<number>
}) {
  const { threadId, initialMessages, pageIndex, onAssistantDone, onCreateThread } = props
  const threadIdRef = useRef<number | null>(threadId)
  useEffect(() => { threadIdRef.current = threadId }, [threadId])

  const transport = useMemo(
    () => new DefaultChatTransport({
      api: '/api/chat',
      prepareSendMessagesRequest({ messages, body }) {
        return {
          body: { messages, threadId: threadIdRef.current, ...(body ?? {}) },
        }
      },
    }),
    [],
  )

  const { messages, sendMessage, status, error } = useChat({
    transport,
    messages: initialMessages,
    onFinish: () => onAssistantDone(),
  })

  const [input, setInput] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)
  const isLoading = status === 'submitted' || status === 'streaming'

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || isLoading) return

    if (threadIdRef.current == null) {
      threadIdRef.current = await onCreateThread()
    }

    sendMessage({ text: trimmed })
    setInput('')
  }

  return (
    <div className="flex-1 flex flex-col min-h-screen">
      <header className="bg-white border-b border-gray-100 px-6 py-4 shrink-0">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Ask the Wiki</h1>
          <p className="text-sm text-gray-500 mt-0.5">Query your knowledge base using the active LLM</p>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-4">
        {messages.length === 0 && (
          <div className="text-center py-20 text-gray-400">
            <Bot className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm font-medium">Ask anything about your ingested documents</p>
            <p className="text-xs mt-1">The LLM will answer using relevant wiki pages as context</p>
          </div>
        )}

        {messages.map(m => {
          const text = (m.parts ?? [])
            .filter(p => p.type === 'text')
            .map(p => (p as { type: 'text'; text: string }).text)
            .join('')

          return (
            <div key={m.id} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {m.role === 'assistant' && (
                <div className="w-7 h-7 rounded-full bg-indigo-100 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4 text-indigo-600" />
                </div>
              )}
              <div
                className={`max-w-2xl px-4 py-3 rounded-2xl text-sm whitespace-pre-wrap leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-indigo-600 text-white rounded-br-sm'
                    : 'bg-white border border-gray-100 text-gray-800 rounded-bl-sm shadow-sm'
                }`}
              >
                {m.role === 'assistant' ? renderWithWikilinks(text, pageIndex) : text}
              </div>
              {m.role === 'user' && (
                <div className="w-7 h-7 rounded-full bg-gray-200 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-4 h-4 text-gray-600" />
                </div>
              )}
            </div>
          )
        })}

        {isLoading && (
          <div className="flex gap-3 justify-start">
            <div className="w-7 h-7 rounded-full bg-indigo-100 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="bg-white border border-gray-100 rounded-2xl rounded-bl-sm px-4 py-3 shadow-sm">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
            </div>
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
            {error.message}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <div className="shrink-0 bg-white border-t border-gray-100 px-6 py-4">
        <form onSubmit={onSubmit} className="flex gap-3">
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            placeholder="Ask a question about your wiki…"
            disabled={isLoading}
            className="flex-1 px-4 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="px-4 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  )
}
