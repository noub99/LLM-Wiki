import { Suspense } from 'react'
import { WikiBrowser } from '@/components/WikiBrowser'

export default function WikiBrowsePage() {
  return (
    <Suspense fallback={
      <div className="flex flex-1 items-center justify-center h-64">
        <div className="animate-spin w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full" />
      </div>
    }>
      <WikiBrowser />
    </Suspense>
  )
}
