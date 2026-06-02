'use client'
import Link from 'next/link'
import { FileUp, MessageCircle, Zap, Hash, Tag } from 'lucide-react'
import { formatDate } from '@/lib/utils'
import type { LogEntry } from '@/lib/types'

interface Props {
  entries: LogEntry[]
  stats: {
    totalIngest: number
    totalQuery: number
    totalLint: number
  }
}

const OPERATION_CONFIG = {
  ingest: {
    icon: FileUp,
    label: 'Ingest',
    color: 'text-blue-600 bg-blue-50 border-blue-200',
  },
  query: {
    icon: MessageCircle,
    label: 'Query',
    color: 'text-purple-600 bg-purple-50 border-purple-200',
  },
  lint: {
    icon: Zap,
    label: 'Lint',
    color: 'text-amber-600 bg-amber-50 border-amber-200',
  },
}

export function LogViewer({ entries, stats }: Props) {
  return (
    <div className="space-y-6">
      {/* Stats row */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Ingests',  value: stats.totalIngest },
          { label: 'Queries',  value: stats.totalQuery },
          { label: 'Lint Passes', value: stats.totalLint },
        ].map(({ label, value }) => (
          <div key={label} className="bg-white rounded-xl border border-gray-100 px-4 py-3">
            <p className="text-xs text-gray-500 font-medium">{label}</p>
            <p className="text-2xl font-bold text-gray-900 mt-0.5">{value}</p>
          </div>
        ))}
      </div>

      {/* Timeline */}
      {entries.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 px-6 py-12 text-center">
          <p className="text-sm text-gray-500">No activities yet. Start by adding sources and running an ingest.</p>
        </div>
      ) : (
        <div className="space-y-1">
          {entries.map((entry, idx) => {
            const config = OPERATION_CONFIG[entry.operation]
            const Icon = config.icon
            const hasExtras =
              entry.operation === 'ingest' &&
              ((entry.topics?.length ?? 0) > 0 || (entry.keywords?.length ?? 0) > 0)
            return (
              <div
                key={idx}
                className="bg-white border border-gray-100 rounded-lg px-4 py-3 flex items-start gap-3 hover:shadow-md transition-shadow"
              >
                <div
                  className={`mt-0.5 p-2 rounded-lg border ${config.color}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-2">
                    <p className="font-semibold text-gray-900">{entry.title}</p>
                    <span className="text-xs text-gray-400">
                      {formatDate(entry.date)}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5 capitalize">{config.label}</p>

                  {hasExtras && (
                    <div className="mt-2 space-y-1.5">
                      {entry.topics && entry.topics.length > 0 && (
                        <div className="flex items-start gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1 text-[11px] uppercase tracking-wide text-gray-400 font-medium pt-0.5">
                            <Hash className="w-3 h-3" /> Topics
                          </span>
                          {entry.topics.map(t => (
                            <Link
                              key={t}
                              href={`/wiki/browse?p=${encodeURIComponent('wiki/topics/' + t + '.md')}`}
                              className="inline-block text-xs px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100 hover:bg-blue-100 transition-colors"
                            >
                              {t}
                            </Link>
                          ))}
                        </div>
                      )}
                      {entry.keywords && entry.keywords.length > 0 && (
                        <div className="flex items-start gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1 text-[11px] uppercase tracking-wide text-gray-400 font-medium pt-0.5">
                            <Tag className="w-3 h-3" /> Keywords
                          </span>
                          {entry.keywords.map(k => (
                            <Link
                              key={k}
                              href={`/keywords/${encodeURIComponent(k)}`}
                              className="inline-block text-xs px-2 py-0.5 rounded-md bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100 hover:border-gray-300 transition-colors"
                            >
                              {k}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
