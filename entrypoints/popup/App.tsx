import { useState, useEffect } from 'react'
import { getLocal, markSeen } from '../../src/storage/local'
import type { Invite } from '../../src/storage/schema'
import CompactCard from '../../src/shared/components/InviteCard/Compact'
import SyncStatus from '../../src/shared/components/SyncStatus'

function OnboardingPrompt() {
  function openOnboarding() {
    browser.tabs.create({ url: browser.runtime.getURL('/onboarding.html') })
    window.close()
  }
  return (
    <div className="flex flex-col items-center justify-center h-32 gap-3 px-4">
      <p className="text-sm text-gray-600 text-center">LinkedIn Triage isn't set up yet.</p>
      <button
        onClick={openOnboarding}
        className="bg-[#0a66c2] text-white text-sm rounded-lg px-4 py-2 hover:bg-[#004182] font-medium transition-colors"
      >
        Complete Setup →
      </button>
    </div>
  )
}

function SectionHeader({ label }: { label: string }) {
  return (
    <div className="px-3 py-1.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-gray-400">{label}</span>
    </div>
  )
}

interface DashboardProps {
  invites: Invite[]
  lastSyncedAt: string | null
  isSyncing: boolean
}

function Dashboard({ invites, lastSyncedAt, isSyncing }: DashboardProps) {
  const newInvites = invites.filter((inv) => inv.isNew)
  const otherInvites = invites.filter((inv) => !inv.isNew)

  function openSidebar() {
    browser.runtime.sendMessage({ type: 'OPEN_SIDEBAR' }).catch(() => {})
    window.close()
  }

  return (
    <div className="flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2.5 bg-white border-b border-gray-200">
        <span className="font-bold text-sm text-gray-900">LinkedIn Triage</span>
        <SyncStatus lastSyncedAt={lastSyncedAt} isSyncing={isSyncing} />
      </div>

      {/* Invite list */}
      <div className="flex flex-col gap-0.5 px-2 py-2">
        {newInvites.length > 0 && (
          <>
            <SectionHeader label="New" />
            {newInvites.map((inv) => (
              <CompactCard key={inv.inviteUrn} invite={inv} />
            ))}
          </>
        )}

        {otherInvites.length > 0 && (
          <>
            <SectionHeader label="Top Ranked" />
            {otherInvites.map((inv) => (
              <CompactCard key={inv.inviteUrn} invite={inv} />
            ))}
          </>
        )}

        {invites.length === 0 && (
          <p className="text-sm text-gray-400 text-center py-6">No pending invitations.</p>
        )}
      </div>

      {/* Open full view */}
      <div className="px-2 pb-2">
        <button
          onClick={openSidebar}
          className="w-full bg-[#0a66c2] text-white text-sm rounded-lg py-2 hover:bg-[#004182] font-medium transition-colors"
        >
          Open full view →
        </button>
      </div>
    </div>
  )
}

export default function App() {
  const [onboardingComplete, setOnboardingComplete] = useState<boolean | null>(null)
  const [invites, setInvites] = useState<Invite[]>([])
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
  const [isSyncing, setIsSyncing] = useState(false)

  useEffect(() => {
    async function loadAndMark() {
      const { rankedInvites = [], onboardingComplete: oc, lastSyncedAt: lsa } = await getLocal()
      setOnboardingComplete(oc ?? false)
      const top10 = rankedInvites.slice(0, 10)
      setInvites(top10)
      setLastSyncedAt(lsa ?? null)

      // Mark displayed invites as seen
      const urnsToMark = top10.map((i) => i.inviteUrn)
      await markSeen(urnsToMark)

      // Update badge
      browser.runtime.sendMessage({ type: 'UPDATE_BADGE' }).catch(() => {})
    }
    loadAndMark()
  }, [])

  // Still loading
  if (onboardingComplete === null) {
    return <div className="w-[380px] bg-gray-50" style={{ minHeight: '60px' }} />
  }

  return (
    <div className="w-[380px] bg-gray-50">
      {!onboardingComplete ? (
        <OnboardingPrompt />
      ) : (
        <Dashboard invites={invites} lastSyncedAt={lastSyncedAt} isSyncing={isSyncing} />
      )}
    </div>
  )
}
