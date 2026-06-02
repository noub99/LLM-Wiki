import { NextRequest, NextResponse } from 'next/server'
import { listMessages } from '@/lib/chats'

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params
  return NextResponse.json({ messages: listMessages(Number(id)) })
}
