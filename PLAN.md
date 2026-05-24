# LinkedIn Triage — Implementation Plan

**Version:** 0.1  
**Status:** Ready  
**Date:** May 2026

---

## Overview

11 phases. Each phase independently testable before moving on.

---

## Phase 1 — Project Scaffold

**Goal:** Running WXT project with correct manifest, TypeScript, Tailwind.

**Steps:**
1. `npm create wxt@latest linkedin-triage-extension` — select React + TypeScript
2. Install deps: `tailwindcss`, `@tailwindcss/vite`
3. Configure `tailwind.config.js` and CSS entry
4. Set manifest permissions in `wxt.config.ts`:
   - `permissions`: `["storage", "cookies", "tabs", "activeTab"]`
   - `host_permissions`: `["*://*.linkedin.com/*"]`
5. Add icon assets to `public/icons/` (16, 48, 128px)
6. Create stub entrypoints: `background.ts`, `content.ts`, `popup/App.tsx`, `onboarding/App.tsx`
7. Verify: `npm run dev` builds, popup opens blank page

**Deliverable:** WXT dev server runs cleanly.

---

## Phase 2 — Storage Layer

**Goal:** Typed read/write for all storage.

**Files:**
- `src/storage/session.ts` — getters/setters for `SessionStorage`
- `src/storage/local.ts` — getters/setters for `LocalStorage`

**Key functions:**
```typescript
// session.ts
getSession(): Promise<Partial<SessionStorage>>
setSession(data: Partial<SessionStorage>): Promise<void>

// local.ts
getLocal(): Promise<Partial<LocalStorage>>
setLocal(data: Partial<LocalStorage>): Promise<void>
addInvites(newInvites: Invite[]): Promise<void>   // merge by URN, sort by phase1Score, trim to 500
removeInvites(urns: string[]): Promise<void>
markSeen(urns: string[]): Promise<void>
```

**Deliverable:** Storage module testable in isolation with vitest.

---

## Phase 3 — Voyager Client + Transformer

**Goal:** Fetch LinkedIn data using session tokens.

**Files:**
- `src/voyager/auth.ts` — builds auth headers from session storage
- `src/voyager/client.ts` — base fetch wrapper with auth headers
- `src/voyager/endpoints/me.ts` — `fetchMyProfile(): Promise<UserProfile>`
- `src/voyager/endpoints/invitations.ts` — `fetchAllInvitations(): Promise<RawInvite[]>` with pagination
- `src/voyager/endpoints/invitationResponses.ts` — `respondToInvitation(inviteId, secret, action): Promise<void>`
- `src/voyager/transformer.ts` — `transformInvite(raw: RawInvite): Invite`

**Pagination in `fetchAllInvitations`:**
- Fetch first page (start=0, count=20), read total
- Compute remaining pages
- Fetch remaining in parallel (max 5 concurrent)
- Return flat array

**Deliverable:** Can fetch real invitations from background script.

---

## Phase 4 — Token Capture

**Goal:** Background auto-captures LinkedIn session tokens.

**File:** `entrypoints/background.ts` — `captureTokens()` function

**Logic:**
```typescript
async function captureTokens() {
  const [liAt, jsessionId] = await Promise.all([
    chrome.cookies.get({ url: 'https://www.linkedin.com', name: 'li_at' }),
    chrome.cookies.get({ url: 'https://www.linkedin.com', name: 'JSESSIONID' }),
  ])
  if (liAt && jsessionId) {
    await setSession({ liAt: liAt.value, jsessionId: jsessionId.value, csrfToken: jsessionId.value })
  }
}
```

Note: LinkedIn's `csrf-token` header equals `JSESSIONID` cookie value.

**Triggers:**
- `chrome.tabs.onActivated` — when any tab becomes active
- `chrome.tabs.onUpdated` — filter `status === 'complete'` on `*.linkedin.com`

**Deliverable:** Session storage populated whenever LinkedIn tab is active.

---

## Phase 5 — Phase 1 Ranking Engine

**Goal:** Offline scoring, zero external deps.

**Files:**
- `src/ranking/phase1/keywords.ts` — keyword lists + company signals
- `src/ranking/phase1/personaWeights.ts` — weight matrix + intent bonuses
- `src/ranking/phase1/scorer.ts` — `scoreInvite(invite, persona, intent): number`

**Scorer breakdown:**
```typescript
function scoreInvite(invite, persona, intent): number {
  let score = 0
  score += titleScore(invite.headline, persona, intent)  // 0-40
  score += noteScore(invite.note)                         // 0-20
  score += mutualScore(invite.mutualConnectionsCount)     // 0-20 (min(count,10)*2)
  score += companyScore(invite.company)                   // 0-20
  return Math.min(100, Math.max(0, score))
}
```

All pure functions. No I/O.

**Deliverable:** Unit tests pass with fixture invite objects.

---

## Phase 6 — Background Sync Orchestrator

**Goal:** Full sync pipeline wired end-to-end.

**File:** `entrypoints/background.ts` — `runSync()` function

**Flow (per SPEC 2.2):**
1. Guard with `isSyncing` flag
2. Capture tokens
3. Fetch all invitations
4. Compute delta vs `knownInviteUrns`
5. Transform new invites
6. Phase 1 score new invites
7. Merge into storage (addInvites, removeInvites)
8. Update badge
9. Queue Phase 2 async

**Badge update:**
```typescript
async function updateBadge() {
  const { rankedInvites = [] } = await getLocal()
  const count = rankedInvites.filter(i => i.phase1Score > 60 && !i.seenByUser).length
  chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' })
  chrome.action.setBadgeBackgroundColor({ color: '#0a66c2' })
}
```

**Deliverable:** Badge appears after opening a LinkedIn tab.

---

## Phase 7 — Cloudflare Worker

**Goal:** Proxy that shields API key and rate-limits by installId.

**Files:**
- `worker/wrangler.toml` — name, KV binding, compatibility_date
- `worker/index.ts` — full worker

**Worker flow:**
1. Parse `Authorization: Bearer <installId>` — return `401` if missing
2. KV rate limit: key `rate:<installId>`, max 10 per hour — return `429` if exceeded
3. Construct Claude API request using system prompt from SPEC Section 6
4. Await response, parse JSON array from content
5. Return `{ ranked: [...] }`

**Error responses:** `401`, `429`, `502` (Claude error)

**Local test:** `wrangler dev` → `curl -X POST http://localhost:8787/rank -H "Authorization: Bearer test-id" -d '{...}'`

**Deliverable:** Worker passes curl tests locally. Deploy when ready, paste URL into `src/proxy/client.ts`.

---

## Phase 8 — Phase 2 Reranking

**Goal:** AI scores merged progressively after Phase 1.

**Files:**
- `src/proxy/client.ts` — `rankInvites(invites, profile, intent): Promise<Phase2Result[]>`
- `src/ranking/phase2/reranker.ts` — `runPhase2(newInvites, profile, intent): Promise<void>`

**Batching:**
```typescript
const chunks = chunk(newInvites, 25)
for (const chunk of chunks) {
  const results = await rankInvites(chunk, profile, intent)
  await mergePhase2Results(results)  // writes to storage, updates UI
}
```

Sequential chunks (not parallel) to stay under rate limit.

**Deliverable:** Phase 2 scores appear in storage after sync, sidebar re-sorts.

---

## Phase 9 — Onboarding Flow

**Goal:** First-run tab guides user through setup.

**Files:**
- `entrypoints/onboarding/App.tsx` — step state machine
- Steps: `Welcome.tsx`, `IntentQuestion.tsx`, `ConnectLinkedIn.tsx`, `ProfileConfirm.tsx`, `Syncing.tsx`

**Step state:** `'welcome' | 'intent' | 'connect' | 'profile' | 'syncing'`

**Background `onInstalled` handler:**
```typescript
chrome.runtime.onInstalled.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('onboarding/index.html') })
})
```

**ConnectLinkedIn step:**
- Opens `https://www.linkedin.com` in new tab
- Listens for `{ type: 'LINKEDIN_CONNECTED' }` from background
- Background sends this message when `li_at` cookie first detected

**ProfileConfirm step:**
- Shows inferred persona label
- Override dropdown: sde_junior / sde_senior / founder / executive / pm / investor / other
- "Looks right" → saves profile, sets `onboardingComplete: true`, starts sync

**Deliverable:** Complete onboarding flow works from fresh install.

---

## Phase 10 — Popup UI

**Goal:** Functional compact popup.

**Files:**
- `entrypoints/popup/App.tsx` — routes to Onboarding prompt or Dashboard
- `src/shared/components/InviteCard/Compact.tsx`
- `src/shared/components/IntentBadge.tsx`
- `src/shared/components/ScoreBar.tsx`
- `src/shared/components/SyncStatus.tsx`

**Dashboard layout:**
```
[SyncStatus]
── New since last visit (N) ──
[InviteCard compact] × delta invites
── Top ranked ──
[InviteCard compact] × remaining (up to 10 total)
[Open full view →]
```

**On popup mount:**
1. Load `rankedInvites` from storage
2. Render top 10
3. Call `markSeen` for displayed URNs
4. Call `updateBadge`

**Deliverable:** Popup shows real ranked invites, badge clears on open.

---

## Phase 11 — Sidebar + Content Script + Actions

**Goal:** Full sidebar with all interactions.

**Files:**
- `entrypoints/content.ts` — mount sidebar on `OPEN_SIDEBAR` message
- `src/shared/components/InviteCard/Expanded.tsx`
- Sidebar `App.tsx` — filter bar, sort toggle, full list

**Content script mount:**
```typescript
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'OPEN_SIDEBAR') mountSidebar()
})

function mountSidebar() {
  if (document.getElementById('lt-sidebar')) {
    // already mounted — just show it
    document.getElementById('lt-sidebar')!.style.display = 'block'
    return
  }
  const root = document.createElement('div')
  root.id = 'lt-sidebar'
  document.body.appendChild(root)
  ReactDOM.createRoot(root).render(<SidebarApp />)
}
```

**InviteActions:**
- Accept → `respondToInvitation(inviteId, secret, 'accept')` → optimistic remove → on error restore + toast
- Ignore → `respondToInvitation(inviteId, secret, 'ignore')` → optimistic remove → on error restore + toast
- Draft Reply → `<button disabled title="Coming Soon">Draft Reply</button>`

**LinkedIn CSP fallback:** If inline DOM injection blocked by LinkedIn CSP, mount sidebar as `<iframe src="chrome-extension://.../sidebar.html">` instead.

**Deliverable:** Full end-to-end experience working on LinkedIn.

---

## Build Order Summary

| Phase | Description | Testable When Done |
|---|---|---|
| 1 | WXT scaffold | Dev server runs |
| 2 | Storage layer | Unit tests |
| 3 | Voyager client | Manual: log fetched invites to console |
| 4 | Token capture | Manual: check session storage in devtools |
| 5 | Phase 1 scorer | Unit tests |
| 6 | Sync orchestrator | Badge appears on LinkedIn tab open |
| 7 | Cloudflare Worker | curl tests locally |
| 8 | Phase 2 reranker | Phase 2 scores in storage after sync |
| 9 | Onboarding | Full new-install flow |
| 10 | Popup UI | Popup shows ranked list |
| 11 | Sidebar + actions | Accept/Ignore work on LinkedIn |

---

## Notes

- Capture real Voyager response JSON early (browser network tab) — use as fixture for transformer tests.
- For worker local dev: set `PROXY_URL = 'http://localhost:8787'` in `src/proxy/client.ts`.
- If LinkedIn CSP blocks sidebar injection, use iframe fallback (Phase 11 note above).
- Voyager schema changes: `src/voyager/transformer.ts` is the only file to touch.
