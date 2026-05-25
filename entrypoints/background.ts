import { getSession, setSession } from '../src/storage/session'
import { getLocal, setLocal, addInvites, removeInvites, getBadgeCount } from '../src/storage/local'
import { fetchAllInvitations } from '../src/voyager/endpoints/invitations'
import { fetchMyProfile } from '../src/voyager/endpoints/me'
import { scoreInvites } from '../src/ranking/phase1/scorer'
import { runPhase2 } from '../src/ranking/phase2/reranker'
import type { Invite } from '../src/storage/schema'

async function captureTokens(): Promise<boolean> {
  const liAt = await browser.cookies.get({ url: 'https://www.linkedin.com', name: 'li_at' })
  const jsessionId = await browser.cookies.get({ url: 'https://www.linkedin.com', name: 'JSESSIONID' })

  if (liAt && jsessionId) {
    // LinkedIn JSESSIONID cookie is quote-wrapped (e.g. "ajax:123") but
    // the csrf-token header must be unquoted
    const csrfToken = jsessionId.value.replace(/^"|"$/g, '')
    await setSession({
      liAt: liAt.value,
      jsessionId: jsessionId.value,
      csrfToken,
    })
    return true
  }
  return false
}

async function updateBadge(): Promise<void> {
  const count = await getBadgeCount()
  await browser.action.setBadgeText({ text: count > 0 ? String(count) : '' })
  await browser.action.setBadgeBackgroundColor({ color: '#0a66c2' })
}

async function runSync(): Promise<void> {
  // 1. Check isSyncing flag — abort if already running
  const session = await getSession()
  if (session.isSyncing) {
    console.log('[background] runSync aborted — already syncing')
    return
  }

  // 2. Set isSyncing: true
  await setSession({ isSyncing: true })

  try {
    // Check prerequisites
    const stored = await getLocal()

    if (!stored.userProfile) {
      console.log('[background] runSync skipped — onboarding not complete (no userProfile)')
      return
    }

    if (!stored.userIntent) {
      console.log('[background] runSync skipped — onboarding not complete (no userIntent)')
      return
    }

    const { userProfile, userIntent } = stored
    const knownInviteUrns: string[] = stored.knownInviteUrns ?? []

    // 4. Fetch all invitations from Voyager
    const freshInvites = await fetchAllInvitations()
    const freshUrnSet = new Set(freshInvites.map((inv) => inv.inviteUrn))

    // 5. Compute delta
    // 6. Removed: in knownInviteUrns but NOT in fresh fetch
    const removedUrns = knownInviteUrns.filter((urn) => !freshUrnSet.has(urn))

    // 7. New: in fresh fetch but NOT in knownInviteUrns
    const knownUrnSet = new Set(knownInviteUrns)
    const newInvites = freshInvites.filter((inv) => !knownUrnSet.has(inv.inviteUrn))

    // 8. Phase 1 score new invites
    const scoredNewInvites = scoreInvites(newInvites, userProfile.inferredPersona, userIntent)

    // 9. Mark new invites
    const markedNewInvites = scoredNewInvites.map((inv) => ({
      ...inv,
      isNew: true,
      seenByUser: false,
    }))

    // 10. Add new invites to storage (merges and updates knownInviteUrns)
    await addInvites(markedNewInvites)

    // 11. Remove withdrawn invitations
    await removeInvites(removedUrns)

    // 12. Update lastSyncedAt
    await setLocal({ lastSyncedAt: new Date().toISOString() })

    // 13. Update badge
    await updateBadge()

    console.log(
      `[background] runSync complete — ${newInvites.length} new, ${removedUrns.length} removed`,
    )

    // 15. Queue Phase 2
    if (markedNewInvites.length > 0) {
      const { userProfile: up, userIntent: ui, installId: iid } = await getLocal()
      if (up && ui && iid) {
        runPhase2(markedNewInvites, up, ui, iid).catch((err) => {
          console.error('[background] Phase 2 failed:', err)
        })
        // Fire and forget — don't await
      }
    }
  } catch (err) {
    console.error('[background] runSync error:', err)
  } finally {
    // 14. Reset isSyncing
    await setSession({ isSyncing: false })
  }
}

export default defineBackground(() => {
  console.log('LinkedIn Triage background script started.')

  // Token capture on tab load
  browser.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete' && tab.url?.includes('linkedin.com')) {
      try {
        const hasTokens = await captureTokens()
        if (hasTokens) {
          await runSync()
        }
      } catch {
        // Tab may be gone or tokens unavailable
      }
    }
  })

  // Token capture on tab focus
  browser.tabs.onActivated.addListener(({ tabId }) => {
    browser.tabs.get(tabId).then(async (tab) => {
      if (tab.url?.includes('linkedin.com')) {
        const hasTokens = await captureTokens()
        if (hasTokens) await runSync()
      }
    }).catch(() => {})
  })

  // Open onboarding tab on first install
  browser.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') {
      browser.tabs.create({ url: browser.runtime.getURL('/onboarding.html') })
    }
  })

  // Message listener: forward OPEN_SIDEBAR to content script; handle LINKEDIN_CONNECTED
  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'OPEN_SIDEBAR') {
      browser.tabs.query({ active: true, currentWindow: true }).then(async (tabs) => {
        const tab = tabs[0]
        if (tab?.id && tab.url?.includes('linkedin.com')) {
          await browser.tabs.sendMessage(tab.id, { type: 'OPEN_SIDEBAR' })
        }
      }).catch(() => {})
    }

    if (message.type === 'LINKEDIN_CONNECTED') {
      browser.runtime.sendMessage({ type: 'LINKEDIN_CONNECTED' }).catch(() => {})
    }

    if (message.type === 'UPDATE_BADGE') {
      updateBadge().then(() => sendResponse({ ok: true })).catch(() => sendResponse({ ok: false }))
      return true
    }

    if (message.type === 'CHECK_LINKEDIN_AUTH') {
      getSession().then((session) => {
        sendResponse({ connected: !!session.liAt })
      }).catch(() => {
        sendResponse({ connected: false })
      })
      return true
    }

    if (message.type === 'FETCH_PROFILE') {
      fetchMyProfile().then((profile) => {
        sendResponse({ profile })
      }).catch(() => {
        sendResponse({ profile: null })
      })
      return true
    }
  })

  // Detect LinkedIn cookie changes for onboarding flow
  browser.cookies.onChanged.addListener(({ cookie, removed }) => {
    if (!removed && cookie.name === 'li_at' && cookie.domain.includes('linkedin.com')) {
      browser.runtime.sendMessage({ type: 'LINKEDIN_CONNECTED' }).catch(() => {})
    }
  })
})
