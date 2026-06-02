import { NextRequest, NextResponse } from 'next/server'
import { listChats, createChat } from '@/lib/chats'

export async function GET() {
  return NextResponse.json({ chats: listChats() })
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const chat = createChat(typeof body.title === 'string' ? body.title : undefined)
  return NextResponse.json(chat, { status: 201 })
}
