'use client'
import { cn } from '@/lib/utils'
import type { IngestStatus } from '@/lib/types'

const STATUS_STYLES: Record<IngestStatus, string> = {
  pending:  'bg-yellow-100 text-yellow-800 border-yellow-200',
  ingested: 'bg-green-100  text-green-800  border-green-200',
  failed:   'bg-red-100    text-red-800    border-red-200',
  skipped:  'bg-gray-100   text-gray-600   border-gray-200',
}

const STATUS_LABELS: Record<IngestStatus, string> = {
  pending:  'Pending',
  ingested: 'Ingested',
  failed:   'Failed',
  skipped:  'Skipped',
}

export function StatusBadge({ status }: { status: IngestStatus }) {
  return (
    <span className={cn(
      'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border',
      STATUS_STYLES[status]
    )}>
      {STATUS_LABELS[status]}
    </span>
  )
}

export function CategoryBadge({ name, color }: { name: string; color: string }) {
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border"
      style={{
        backgroundColor: `${color}20`,
        color,
        borderColor: `${color}40`,
      }}
    >
      {name}
    </span>
  )
}
