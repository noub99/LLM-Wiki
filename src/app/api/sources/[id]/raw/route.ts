import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import fs from 'fs'
import { getDb } from '@/lib/db'
import { VAULT_ROOT } from '@/lib/vault'

type Params = { params: Promise<{ id: string }> }

const MIME: Record<string, string> = {
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
}

// GET /api/sources/[id]/raw — stream the original file
export async function GET(req: NextRequest, { params }: Params) {
  const { id } = await params
  const db = getDb()
  const row = db.prepare(
    `SELECT filename, relative_path FROM sources WHERE id = ?`,
  ).get(Number(id)) as { filename: string; relative_path: string } | undefined
  if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  // Path safety: must stay inside the vault
  const abs = path.resolve(VAULT_ROOT, row.relative_path)
  const vaultAbs = path.resolve(VAULT_ROOT)
  if (!abs.startsWith(vaultAbs + path.sep) || !fs.existsSync(abs)) {
    return NextResponse.json({ error: 'File missing on disk' }, { status: 404 })
  }

  const ext = path.extname(abs).toLowerCase()
  const mime = MIME[ext] ?? 'application/octet-stream'
  const data = fs.readFileSync(abs)

  // Allow inline preview by default; clients can ?download=1 to force download
  const wantDownload = req.nextUrl.searchParams.get('download') === '1'
  const disposition = wantDownload ? 'attachment' : 'inline'

  return new NextResponse(new Uint8Array(data), {
    headers: {
      'Content-Type': mime,
      'Content-Disposition': `${disposition}; filename="${encodeURIComponent(row.filename)}"`,
      'Content-Length': String(data.length),
    },
  })
}
