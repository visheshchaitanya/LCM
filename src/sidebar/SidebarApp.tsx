import { useState, useEffect, useRef } from 'react'
import { getLocal, removeInvites, addInvites } from '../storage/local'
import type { Invite, IntentTag } from '../storage/schema'
import SyncStatus from '../shared/components/SyncStatus'
import ExpandedCard from '../shared/components/InviteCard/Expanded'
import { acceptInvite, ignoreInvite } from './actions'

interface SidebarAppProps {
  onClose: () => void
}

const FILTER_TAGS: Array<IntentTag | 'All'> = [
  'All',
  'Investor',
  'Potential Customer',
  'Recruiter',
  'Peer',
  'Collaborator',
  'Unknown',
]

export default function SidebarApp({ onClose }: SidebarAppProps) {
  const [invites, setInvites] = useState<Invite[]>([])
  const [filter, setFilter] = useState<IntentTag | 'All'>('All')
  const [sort, setSort] = useState<'phase1' | 'phase2'>('phase1')
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
  const [isSyncing, setIsSyncing] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  function showToast(message: string) {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setToast(message)
    toastTimerRef.current = setTimeout(() => setToast(null), 3000)
  }

  async function loadStorage() {
    const stored = await getLocal()
    setInvites(stored.rankedInvites ?? [])
    setLastSyncedAt(stored.lastSyncedAt ?? null)

    // Read isSyncing from session storage
    try {
      const session = await browser.storage.session.get('isSyncing') as { isSyncing?: boolean }
      setIsSyncing(session.isSyncing ?? false)
    } catch {
      // Session storage may not be available in all contexts
      setIsSyncing(false)
    }
  }

  useEffect(() => {
    loadStorage()
    const interval = setInterval(loadStorage, 10_000)
    return () => {
      clearInterval(interval)
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [])

  const hasPhase2 = invites.some((inv) => inv.phase2Score !== null)

  const filtered = invites.filter(
    (inv) => filter === 'All' || inv.intentTag === filter,
  )

  const sorted = [...filtered].sort((a, b) => {
    if (sort === 'phase2') {
      const aScore = a.phase2Score ?? a.phase1Score
      const bScore = b.phase2Score ?? b.phase1Score
      return bScore - aScore
    }
    return b.phase1Score - a.phase1Score
  })

  async function handleAccept(invite: Invite) {
    // Optimistic update
    setInvites((prev) => prev.filter((i) => i.inviteUrn !== invite.inviteUrn))
    await removeInvites([invite.inviteUrn])
    try {
      await acceptInvite(invite)
    } catch {
      // Revert optimistic remove
      try {
        setInvites((prev) => [invite, ...prev])
        await addInvites([invite])
      } catch {
        // Revert failed — ignore, storage may be inconsistent
      }
      showToast('Action failed — try on LinkedIn directly')
    }
  }

  async function handleIgnore(invite: Invite) {
    // Optimistic update
    setInvites((prev) => prev.filter((i) => i.inviteUrn !== invite.inviteUrn))
    await removeInvites([invite.inviteUrn])
    try {
      await ignoreInvite(invite)
    } catch {
      // Revert optimistic remove
      try {
        setInvites((prev) => [invite, ...prev])
        await addInvites([invite])
      } catch {
        // Revert failed — ignore, storage may be inconsistent
      }
      showToast('Action failed — try on LinkedIn directly')
    }
  }

  return (
    <div className="flex flex-col h-full bg-gray-50">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-white border-b border-gray-200 flex-shrink-0">
        <span className="font-semibold text-sm text-gray-900">LinkedIn Triage</span>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 transition-colors text-lg leading-none"
          aria-label="Close sidebar"
        >
          ✕
        </button>
      </div>

      {/* Sync status */}
      <div className="px-4 py-2 bg-white border-b border-gray-100 flex-shrink-0">
        <SyncStatus lastSyncedAt={lastSyncedAt} isSyncing={isSyncing} />
      </div>

      {/* Filter + Sort bar */}
      <div className="px-4 py-2 bg-white border-b border-gray-200 flex-shrink-0 space-y-2">
        {/* Filter pills */}
        <div className="flex gap-1.5 flex-wrap">
          {FILTER_TAGS.map((tag) => (
            <button
              key={tag}
              onClick={() => setFilter(tag)}
              className={`text-xs rounded-full px-2.5 py-0.5 font-medium transition-colors ${
                filter === tag
                  ? 'bg-[#0a66c2] text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
        {/* Sort toggle */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-gray-400">Sort:</span>
          <button
            onClick={() => setSort('phase1')}
            className={`text-xs rounded-md px-2 py-0.5 font-medium transition-colors ${
              sort === 'phase1'
                ? 'bg-gray-800 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Phase 1
          </button>
          <button
            onClick={() => setSort('phase2')}
            disabled={!hasPhase2}
            className={`text-xs rounded-md px-2 py-0.5 font-medium transition-colors ${
              sort === 'phase2'
                ? 'bg-gray-800 text-white'
                : !hasPhase2
                ? 'bg-gray-100 text-gray-300 cursor-not-allowed'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Phase 2
          </button>
        </div>
      </div>

      {/* Invite list */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-2">
        {sorted.length === 0 ? (
          <p className="text-xs text-gray-400 text-center mt-8">No invites to show.</p>
        ) : (
          sorted.map((invite) => (
            <ExpandedCard
              key={invite.inviteUrn}
              invite={invite}
              onAccept={handleAccept}
              onIgnore={handleIgnore}
            />
          ))
        )}
      </div>

      {/* Toast */}
      {toast && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-red-600 text-white text-xs rounded-lg px-4 py-2 shadow-lg pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  )
}
