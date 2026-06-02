'use client'
import { AlertTriangle, Info, Zap, Link2 } from 'lucide-react'
import { formatDate } from '@/lib/utils'
import type { WikiHealthData, WikiIssue } from '@/lib/types'

interface Props {
  health: WikiHealthData
}

const SEVERITY_COLORS = {
  info:     'bg-blue-50 border-blue-200 text-blue-900',
  warning: 'bg-yellow-50 border-yellow-200 text-yellow-900',
  critical: 'bg-red-50 border-red-200 text-red-900',
}

const SEVERITY_ICONS = {
  info: Info,
  warning: AlertTriangle,
  critical: AlertTriangle,
}

export function WikiHealthReport({ health }: Props) {
  return (
    <div className="space-y-6">
      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Wiki Pages',         value: health.totalPages,         color: 'text-indigo-600' },
          { label: 'Total Links',        value: health.wikiLinks,          color: 'text-purple-600' },
          { label: 'Avg Links/Page',     value: health.averageLinksPerPage, color: 'text-blue-600' },
          { label: 'Orphan Pages',       value: health.orphanPages.length, color: 'text-yellow-600' },
        ].map(({ label, value, color }) => (
          <div key={label} className="bg-white rounded-xl border border-gray-100 px-4 py-3">
            <p className="text-xs text-gray-500 font-medium">{label}</p>
            <p className={`text-2xl font-bold mt-0.5 ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Last updated */}
      <div className="bg-white rounded-xl border border-gray-100 px-4 py-3">
        <p className="text-xs text-gray-500 font-medium">Last Updated</p>
        <p className="text-sm text-gray-700 mt-0.5">
          {health.lastUpdated ? formatDate(health.lastUpdated) : 'Never'}
        </p>
      </div>

      {/* Issues */}
      <div>
        <h3 className="text-sm font-semibold text-gray-900 mb-3">
          {health.issues.length === 0 ? '✓ No issues found' : `${health.issues.length} Issue${health.issues.length !== 1 ? 's' : ''}`}
        </h3>
        {health.issues.length > 0 && (
          <div className="space-y-2">
            {health.issues.map((issue, idx) => {
              const Icon = SEVERITY_ICONS[issue.severity]
              return (
                <div
                  key={idx}
                  className={`border rounded-lg px-4 py-3 flex items-start gap-3 ${SEVERITY_COLORS[issue.severity]}`}
                >
                  <Icon className="w-4 h-4 mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    {issue.page && (
                      <p className="text-xs font-mono text-opacity-75 mb-0.5">{issue.page}</p>
                    )}
                    <p className="text-sm">{issue.message}</p>
                  </div>
                  <span className="text-xs font-medium uppercase ml-2 shrink-0 opacity-60">
                    {issue.type}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Next steps */}
      <div className="bg-indigo-50 border border-indigo-200 rounded-lg px-4 py-3">
        <p className="text-sm font-medium text-indigo-900 mb-1">Next Steps</p>
        <ul className="text-xs text-indigo-800 space-y-1 list-disc list-inside">
          <li>Link orphan pages from index.md or related concept pages</li>
          <li>Update index.md regularly to reflect new sources and categories</li>
          <li>Create pages for referenced concepts that don't yet exist</li>
          <li>Run lint passes after ingesting major sources</li>
        </ul>
      </div>
    </div>
  )
}
