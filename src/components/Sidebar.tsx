'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { FileStack, Tags, BookOpen, Activity, ScrollText, Settings as SettingsIcon, Cpu, Library, Hash, MessageCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { PROVIDERS, type ProviderId } from '@/lib/providers/registry'

const NAV = [
  { href: '/sources',    label: 'Sources',     icon: FileStack },
  { href: '/categories', label: 'Categories',  icon: Tags },
  { href: '/keywords',   label: 'Keywords',    icon: Hash },
  { href: '/chat',       label: 'Ask Wiki',    icon: MessageCircle },
  { href: '/wiki',       label: 'Wiki Health', icon: BookOpen, sub: [
    { href: '/wiki/browse', label: 'Browse', icon: Library },
  ]},
  { href: '/log',        label: 'Log',         icon: ScrollText },
  { href: '/settings',   label: 'Settings',    icon: SettingsIcon },
]

interface ActiveProvider {
  providerId: string
  modelId: string
  hasApiKey: boolean
}

function shortenPath(p: string): string {
  if (!p) return ''
  // Replace $HOME with ~ for compactness
  const home = '/Users/'
  if (p.startsWith(home)) {
    const parts = p.split('/')
    return '~/' + parts.slice(3).join('/')
  }
  return p
}

export function Sidebar() {
  const pathname = usePathname()
  const [active, setActive] = useState<ActiveProvider | null>(null)
  const [vaultPath, setVaultPath] = useState<string>('')

  useEffect(() => {
    let cancelled = false
    const load = () => {
      fetch('/api/settings')
        .then(r => r.json())
        .then(d => {
          if (cancelled) return
          setActive(d.active)
          setVaultPath(d.vault?.path ?? '')
        })
        .catch(() => {})
    }
    load()
    const handler = () => load()
    window.addEventListener('llmwiki:settings-changed', handler)
    return () => {
      cancelled = true
      window.removeEventListener('llmwiki:settings-changed', handler)
    }
  }, [pathname])

  return (
    <aside className="w-56 shrink-0 bg-white border-r border-gray-100 flex flex-col h-screen sticky top-0 self-start overflow-y-auto">
      {/* Logo */}
      <div className="px-5 py-5 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center">
            <Activity className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="font-semibold text-gray-900 text-sm leading-none">LLM Wiki</p>
            <p className="text-xs text-gray-400 leading-none mt-0.5">Source Manager</p>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-0.5">
        {NAV.map(({ href, label, icon: Icon, sub }) => (
          <div key={href}>
            <Link
              href={href}
              className={cn(
                'flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors',
                pathname === href || (pathname.startsWith(href) && !sub?.some(s => pathname.startsWith(s.href)))
                  ? 'bg-indigo-50 text-indigo-700 font-medium'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              )}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {label}
            </Link>
            {sub?.map(({ href: sh, label: sl, icon: SIcon }) => (
              <Link
                key={sh}
                href={sh}
                className={cn(
                  'flex items-center gap-2 ml-4 pl-3 pr-3 py-1.5 rounded-lg text-xs transition-colors border-l border-gray-100',
                  pathname.startsWith(sh)
                    ? 'text-indigo-600 font-medium'
                    : 'text-gray-500 hover:text-gray-700'
                )}
              >
                <SIcon className="w-3.5 h-3.5 shrink-0" />
                {sl}
              </Link>
            ))}
          </div>
        ))}
      </nav>

      {/* Active provider */}
      {active && (
        <Link
          href="/settings"
          className="px-4 py-3 border-t border-gray-100 hover:bg-gray-50 transition-colors"
          title="Configure providers"
        >
          <p className="text-xs text-gray-400 font-medium mb-0.5 flex items-center gap-1">
            <Cpu className="w-3 h-3" />
            Active LLM
          </p>
          <p className="text-xs text-gray-700 font-medium truncate">
            {PROVIDERS[active.providerId as ProviderId]?.name ?? active.providerId}
          </p>
          <p className="text-xs text-gray-500 font-mono truncate">{active.modelId}</p>
          {!active.hasApiKey && (
            <p className="text-xs text-amber-600 mt-0.5">⚠ No key set</p>
          )}
        </Link>
      )}

      {/* Vault path */}
      <Link
        href="/settings"
        className="px-4 py-4 border-t border-gray-100 hover:bg-gray-50 transition-colors"
        title={vaultPath || 'Configure vault path in Settings'}
      >
        <p className="text-xs text-gray-400 font-medium mb-0.5">Vault</p>
        <p className="text-xs text-gray-500 font-mono truncate">
          {vaultPath ? shortenPath(vaultPath) : '—'}
        </p>
      </Link>
    </aside>
  )
}
