import { setSession } from '../src/storage/session'

async function captureTokens(): Promise<boolean> {
  const liAt = await browser.cookies.get({ url: 'https://www.linkedin.com', name: 'li_at' })
  const jsessionId = await browser.cookies.get({ url: 'https://www.linkedin.com', name: 'JSESSIONID' })

  if (liAt && jsessionId) {
    await setSession({
      liAt: liAt.value,
      jsessionId: jsessionId.value,
      csrfToken: jsessionId.value,
    })
    return true
  }
  return false
}

async function runSync(): Promise<void> {
  // Phase 6 will implement this
  console.log('[background] runSync called — Phase 6 will implement')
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
  })

  // Detect LinkedIn cookie changes for onboarding flow
  browser.cookies.onChanged.addListener(({ cookie, removed }) => {
    if (!removed && cookie.name === 'li_at' && cookie.domain.includes('linkedin.com')) {
      browser.runtime.sendMessage({ type: 'LINKEDIN_CONNECTED' }).catch(() => {})
    }
  })
})
