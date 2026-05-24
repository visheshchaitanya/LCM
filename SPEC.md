# LinkedIn Triage — Technical Specification

**Version:** 0.1  
**Status:** Ready for Implementation  
**Date:** May 2026

---

## 1. Decisions Captured

| Decision | Choice |
|---|---|
| Build tooling | WXT |
| Pro/Free gating | Phase 2 hardcoded ON for pilot (rate-limited by proxy) |
| Accept/Ignore | Real Voyager API calls |
| Draft Reply button | Disabled, "Coming Soon" tooltip |
| Badge count | Phase1Score > 60 AND seenByUser=false |
| Seen state reset | On popup open |
| Proxy deployment | User deploys; URL configured in `proxy/client.ts` |
| Claude model | `claude-haiku-4-5-20251001` |

---

## 2. Functional Requirements

### 2.1 Onboarding

**Trigger:** `chrome.runtime.onInstalled` fires → opens `onboarding/index.html` in new tab.

**Steps in order:**

1. **Welcome** — static page explaining the extension. No LinkedIn interaction yet.

2. **Intent Question** — single radio selection:
   - "New job opportunities" → `job_opportunities`
   - "Meeting investors / fundraising" → `fundraising`
   - "Finding customers / partnerships" → `finding_customers`
   - "Growing my professional network" → `growing_network`
   - Selection stored to `chrome.storage.local` immediately.

3. **Connect LinkedIn** — CTA opens `https://www.linkedin.com` in new tab. Background script polls `chrome.cookies.get` for `li_at`. On detection → sends message to onboarding tab `{ type: 'LINKEDIN_CONNECTED' }` → onboarding tab advances to Step 4.

4. **Profile Fetch** — background calls `/voyager/api/me`. Extracts name, headline, company, industry, publicIdentifier, profilePictureUrl. Infers persona via headline keyword matching. Displays inferred persona with override dropdown. User confirms or changes. Stored to `chrome.storage.local`.

5. **Sync Begins** — onboarding tab shows progress. Background begins pagination of invitations. Phase 1 runs. Phase 2 queued. After first page resolves, popup badge populates. Onboarding complete → sets `onboardingComplete: true`.

**Edge cases:**
- User already logged into LinkedIn when they install → `li_at` cookie exists immediately → skip "wait for login" in Step 3, advance directly.
- Profile fetch fails → use `other` as default persona, proceed without error.
- User closes onboarding tab mid-flow → on next popup open, detect `onboardingComplete === false` and show inline onboarding prompt.

---

### 2.2 Background Sync

**Trigger:** Any LinkedIn tab opens or gains focus (`chrome.tabs.onActivated` + `chrome.tabs.onUpdated` with `status: 'complete'` on `*://*.linkedin.com/*`).

**Sync flow:**
1. Check `isSyncing` flag in session storage. If true, abort.
2. Set `isSyncing: true`.
3. Capture tokens from cookies (li_at, JSESSIONID, csrf-token) → `chrome.storage.session`.
4. Fetch all invitations: paginate `count=20`, increment `start` until exhausted.
5. Compute delta against `knownInviteUrns`.
6. Remove withdrawn invitations from `rankedInvites` and `knownInviteUrns`.
7. Transform new invites via `voyager/transformer.ts`.
8. Mark new invites `isNew: true`, `seenByUser: false`.
9. Run Phase 1 scoring on new invites only.
10. Merge into `rankedInvites`, sorted by `phase1Score` descending.
11. Update `knownInviteUrns` and `lastSyncedAt`.
12. Recompute badge count, call `chrome.action.setBadgeText`.
13. Set `isSyncing: false`.
14. Queue Phase 2 for new invites (async, non-blocking).

---

### 2.3 Phase 1 Ranking

Runs synchronously. Produces `phase1Score` (0–100).

**Scoring components:**

| Component | Max Points | Logic |
|---|---|---|
| Title keyword match | 40 | Matched against keyword lists; multiplied by persona weight |
| Personalised note | 20 | `note !== null && note.length > 10` → 20 pts |
| Mutual connections | 20 | `min(mutualConnectionsCount, 10) * 2` |
| Company signal | 20 | Company name contains known VC/YC/FAANG string |

**Persona weight multipliers** applied to title keyword score:

| Invite Type | sde_junior | sde_senior | founder/executive | pm | investor | other |
|---|---|---|---|---|---|---|
| HIGH_SIGNAL_TITLES | 0.5 | 0.5 | 1.5 | 1.0 | 1.0 | 0.8 |
| RECRUITER_TITLES | 1.5 | 1.0 | 0.3 | 0.5 | 0.3 | 1.0 |
| CUSTOMER_SIGNALS | 0.3 | 0.5 | 1.5 | 1.5 | 0.5 | 0.8 |

**Intent additive bonus** (flat points, applied after persona weight):
- `job_opportunities` → RECRUITER_TITLES match gets +10
- `fundraising` → Investor/VC/Partner subset of HIGH_SIGNAL_TITLES gets +15
- `finding_customers` → CUSTOMER_SIGNALS match gets +10
- `growing_network` → no bonus

Score is clamped to [0, 100].

---

### 2.4 Phase 2 Reranking

Async. Batches of 25. Runs only on new invites after Phase 1.

**Proxy request body:**
```json
{
  "invitations": [
    { "inviteUrn": "...", "name": "...", "headline": "...", "company": "...", "note": "...", "mutualConnectionsCount": 3 }
  ],
  "userProfile": { "headline": "...", "inferredPersona": "founder", "company": "..." },
  "userIntent": "finding_customers"
}
```

**Proxy response:**
```json
{
  "ranked": [
    { "inviteUrn": "...", "phase2Score": 87, "intentTag": "Potential Customer", "reasoning": "One sentence." }
  ]
}
```

On response: merge `phase2Score`, `intentTag`, `reasoning` into matching invites in storage. Re-sort by Phase 2 score in sidebar when Phase 2 sort is active.

**Failure:** If proxy returns error or times out (15s timeout), retain Phase 1 data only. No automatic retry in pilot.

---

### 2.5 Accept / Ignore Actions

**Voyager endpoint (both actions):**
```
POST /voyager/api/relationships/invitationResponses
Content-Type: application/json

{
  "invitationId": "<inviteId>",
  "invitationSharedSecret": "<invitationSharedSecret>",
  "isGenericInvitation": false,
  "action": "accept" | "ignore"
}
```

`inviteId` and `invitationSharedSecret` are stored in the `Invite` record (see Section 3).

**Optimistic update flow:**
1. Remove invite from `rankedInvites` and `knownInviteUrns` immediately.
2. Update badge.
3. Fire Voyager call.
4. On Voyager error: restore invite to list, show error toast "Action failed — try on LinkedIn directly."

---

### 2.6 Popup Behaviour

- On open: if `onboardingComplete === false`, show inline onboarding prompt. Else show `Dashboard`.
- Dashboard: top 10 invites sorted by Phase 1 score (default).
- On popup open: set `seenByUser: true` on all currently displayed invites → recompute badge.
- "New" label on `isNew: true` invites.
- "Open full view →" → `chrome.runtime.sendMessage({ type: 'OPEN_SIDEBAR' })`.

---

### 2.7 Sidebar Behaviour

- Mounted on message `{ type: 'OPEN_SIDEBAR' }` received by content script.
- Persists across LinkedIn navigations.
- Floating toggle button visible when sidebar is closed.
- Filter bar: All / Investor / Customer / Recruiter / Peer / Unknown.
- Sort toggle: Phase 1 | Phase 2 (Phase 2 toggle disabled if no `phase2Score` in list yet).
- `SyncStatus` component polls `lastSyncedAt` and `isSyncing` from storage every 10s.
- `Draft Reply` button in `InviteActions`: rendered, disabled, tooltip "Coming Soon".

---

### 2.8 Badge

```typescript
const count = rankedInvites.filter(i => i.phase1Score > 60 && !i.seenByUser).length
chrome.action.setBadgeText({ text: count > 0 ? count.toString() : '' })
chrome.action.setBadgeBackgroundColor({ color: '#0a66c2' })
```

---

## 3. Data Schema (Final)

### `chrome.storage.session`
```typescript
interface SessionStorage {
  liAt: string
  jsessionId: string
  csrfToken: string
  isSyncing: boolean
}
```

### `chrome.storage.local`
```typescript
type Persona = 'sde_junior' | 'sde_senior' | 'founder' | 'executive' | 'pm' | 'investor' | 'other'
type UserIntent = 'job_opportunities' | 'fundraising' | 'finding_customers' | 'growing_network'
type IntentTag = 'Investor' | 'Potential Customer' | 'Recruiter' | 'Peer' | 'Collaborator' | 'Unknown'

interface UserProfile {
  name: string
  headline: string
  industry: string
  company: string
  publicIdentifier: string
  inferredPersona: Persona
  profilePictureUrl: string
}

interface Invite {
  inviteUrn: string                  // Primary key
  inviteId: string                   // Numeric ID for action API
  invitationSharedSecret: string     // Required for Accept/Ignore
  name: string
  headline: string
  company: string
  mutualConnectionsCount: number
  note: string | null
  invitedAt: string
  profilePictureUrl: string | null
  phase1Score: number
  phase2Score: number | null
  intentTag: IntentTag
  reasoning: string | null
  isNew: boolean
  seenByUser: boolean
  rankedAt: string
}

interface LocalStorage {
  userProfile: UserProfile | null
  userIntent: UserIntent | null
  onboardingComplete: boolean
  knownInviteUrns: string[]
  rankedInvites: Invite[]
  lastSyncedAt: string | null
  installId: string                  // Anonymous UUID, generated on first install
}
```

Storage cap: trim `rankedInvites` to 500 entries on every write (drop lowest Phase 1 score).

---

## 4. Voyager API

### Auth headers (all requests)
```
Cookie: li_at=<liAt>; JSESSIONID=<jsessionId>
csrf-token: <csrfToken>
x-restli-protocol-version: 2.0.0
x-li-lang: en_US
```

### Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/voyager/api/me` | Own profile |
| GET | `/voyager/api/relationships/invitationViews?start={n}&count=20` | Paginated invites |
| POST | `/voyager/api/relationships/invitationResponses` | Accept / Ignore |

### Transformer

`src/voyager/transformer.ts` maps raw Voyager response → `Invite`. All field mappings live here.

Key fields from Voyager invitation object:
- `inviteUrn` ← `invitation.entityUrn`
- `inviteId` ← numeric portion extracted from URN
- `invitationSharedSecret` ← `invitation.sharedSecret`
- `name` ← `invitation.fromMember.firstName + ' ' + invitation.fromMember.lastName`
- `headline` ← `invitation.fromMember.occupation`
- `note` ← `invitation.message || null`
- `mutualConnectionsCount` ← `invitation.memberDistance?.numMutualConnections || 0`

---

## 5. Proxy

**URL constant:** `src/proxy/client.ts` → `const PROXY_URL = 'https://<your-worker>.workers.dev'`

```
POST <PROXY_URL>/rank
Authorization: Bearer <installId>
Content-Type: application/json
```

Rate limit: 10 req / installId / hour → `429` on breach.

---

## 6. Cloudflare Worker

**File:** `worker/index.ts`

1. Require `Authorization: Bearer <non-empty string>` header.
2. KV rate limit: key `rate:<installId>`, 10 hits per 3600s TTL.
3. Forward to Claude API with system + user prompt.
4. Return JSON response.

**Env vars:**
- `ANTHROPIC_API_KEY`
- `RATE_LIMIT_KV` (KV namespace binding)

**Claude system prompt template:**
```
You are a professional network triage assistant. Score each LinkedIn connection request 0-100 and classify intent.

User context:
- Role: {headline}
- Persona: {persona}
- Intent: {userIntent}

Score rubric:
80-100: Strong alignment with user's stated intent
60-79: Moderate relevance
40-59: Neutral / generic peer
0-39: Low relevance or likely noise

Return a JSON array only. No prose. No markdown.
[{ "inviteUrn": "...", "phase2Score": <number>, "intentTag": "<Investor|Potential Customer|Recruiter|Peer|Collaborator|Unknown>", "reasoning": "<one sentence max>" }]
```

---

## 7. WXT Project Structure

WXT uses `entrypoints/` for extension entry points. Internal modules stay under `src/`.

```
linkedin-triage-extension/
├── entrypoints/
│   ├── background.ts
│   ├── content.ts
│   ├── popup/
│   │   ├── index.html
│   │   └── App.tsx
│   └── onboarding/
│       ├── index.html
│       └── App.tsx
│
├── src/
│   ├── ranking/
│   │   ├── phase1/
│   │   │   ├── scorer.ts
│   │   │   ├── keywords.ts
│   │   │   └── personaWeights.ts
│   │   └── phase2/
│   │       ├── reranker.ts
│   │       └── prompt.ts
│   │
│   ├── voyager/
│   │   ├── client.ts
│   │   ├── auth.ts
│   │   ├── endpoints/
│   │   │   ├── me.ts
│   │   │   ├── invitations.ts
│   │   │   └── invitationResponses.ts
│   │   └── transformer.ts
│   │
│   ├── storage/
│   │   ├── session.ts
│   │   └── local.ts
│   │
│   ├── proxy/
│   │   └── client.ts
│   │
│   └── shared/
│       └── components/
│           ├── InviteCard/
│           │   ├── Base.tsx
│           │   ├── Compact.tsx
│           │   └── Expanded.tsx
│           ├── IntentBadge.tsx
│           ├── ScoreBar.tsx
│           └── SyncStatus.tsx
│
├── worker/
│   ├── index.ts
│   └── wrangler.toml
│
└── public/icons/
```

---

## 8. Out of Scope (Confirmed)

- Firefox
- InMail triage
- Full profile deep-fetch on all invites
- Backend database / user accounts
- Proxy auth beyond anonymous installId
- AI reply generation (button present, disabled, "Coming Soon")
- Mobile, Sales Navigator, multi-account
