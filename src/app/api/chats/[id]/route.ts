import { NextRequest, NextResponse } from 'next/server'
import { renameChat, deleteChat, getChat } from '@/lib/chats'

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params
  const chat = getChat(Number(id))
  if (!chat) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(chat)
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const { id } = await params
  const body = await req.json().catch(() => ({})) as { title?: string }
  if (typeof body.title !== 'string') {
    return NextResponse.json({ error: 'title required' }, { status: 400 })
  }
  const ok = renameChat(Number(id), body.title)
  if (!ok) return NextResponse.json({ error: 'Not found or empty title' }, { status: 404 })
  return NextResponse.json(getChat(Number(id)))
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id } = await params
  const ok = deleteChat(Number(id))
  if (!ok) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
