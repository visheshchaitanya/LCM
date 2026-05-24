interface SyncStatusProps {
  lastSyncedAt: string | null
  isSyncing?: boolean
}

function getRelativeTime(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime()
  const diffSecs = Math.floor(diffMs / 1000)
  if (diffSecs < 60) return `${diffSecs}s ago`
  const diffMins = Math.floor(diffSecs / 60)
  if (diffMins < 60) return `${diffMins}m ago`
  const diffHours = Math.floor(diffMins / 60)
  return `${diffHours}h ago`
}

function Spinner() {
  return (
    <svg className="animate-spin h-3 w-3 text-gray-400" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
    </svg>
  )
}

export default function SyncStatus({ lastSyncedAt, isSyncing = false }: SyncStatusProps) {
  if (isSyncing) {
    return (
      <div className="flex items-center gap-1 text-xs text-gray-400">
        <Spinner />
        <span>Syncing...</span>
      </div>
    )
  }

  if (lastSyncedAt) {
    return (
      <span className="text-xs text-gray-400">
        Last synced {getRelativeTime(lastSyncedAt)}
      </span>
    )
  }

  return <span className="text-xs text-gray-400">Not synced yet</span>
}
