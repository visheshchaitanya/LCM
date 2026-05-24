# PRD: LinkedIn Triage — Browser Extension

**Version:** 0.1 (Pilot)  
**Status:** Draft  
**Author:** Vishesh (via design session)  
**Last Updated:** May 2026

---

## 1. Problem Statement

LinkedIn power users — founders, senior engineers, investors, PMs — accumulate hundreds of pending connection requests and unread messages with no way to prioritise them. LinkedIn's native UI shows invitations in chronological order with zero intent classification.

The result: high-value requests (potential customers, investors, collaborators) get buried under recruiter spam and cold outreach. A YC founder publicly validated this pain, stating 321 pending invitations and willingness to pay $50–100/month for a solution.

The problem is not volume — it is **the absence of ranked signal**.

---

## 2. Target Users

### Primary — Pilot ICP
- Founders (Seed to Series A)
- Senior/Staff Engineers open to opportunities or building in public
- PMs and GTM folks with active networks

### Key Insight — Scoring is Relative, Not Absolute
A recruiter invitation is **high priority** for an SDE-1 actively job hunting.  
The same invite is **low priority** for a Series A founder.  
The scoring rubric must be personalised to the user's current profile and stated intent — not a generic global ranking.

---

## 3. Product Overview

**LinkedIn Triage** is a Chrome browser extension that:

1. Reads the user's LinkedIn session (no separate login)
2. Fetches all pending connection requests via LinkedIn's internal Voyager API
3. Ranks them in two phases — deterministic rule-based first, AI semantic reranking second
4. Surfaces a ranked, intent-tagged list in a compact popup and an expandable full sidebar panel

It works passively — every time the user opens a LinkedIn tab, the extension syncs and updates in the background.

---

## 4. Core Features

### 4.1 Phased Ranking

#### Phase 1 — Rule-Based Static Ranking (Instant, Offline)
- Runs locally, zero latency, zero cost
- Scores each invite based on:
  - **Headline keywords** — "Partner", "Founder", "CTO", "Investor" → high score; "Recruiter", "Talent Acquisition", "HR" → scored relative to user persona
  - **Personalised note** — has note > no note
  - **Mutual connections count** — weighted signal
  - **Company signals** — known VC firms, YC companies, FAANG etc
- Weights are **personalised** based on user's own profile + stated intent (see Section 6)

#### Phase 2 — AI Semantic Reranking (Async, Background)
- Runs after Phase 1, updates ranking progressively
- Sends batched invitation card data (not full profiles) to Claude API via proxy
- Claude understands nuanced intent — e.g. `"I build developer tools and loved your post on Kafka"` → potential customer, not generic peer
- Adds structured intent tags: `Potential Customer`, `Investor`, `Recruiter`, `Peer`, `Collaborator`, `Unknown`
- Phase 1 score + Phase 2 score stored separately — both visible to user for transparency

#### Design Principle
- Phase 1 makes the product functional with zero external dependencies
- Phase 2 is progressive enhancement — product works without it
- Free tier = Phase 1 only. Paid tier = Phase 2 unlocked.

---

### 4.2 Delta Detection

On every sync, the extension computes a delta against the previously stored invite set:

```
Stored IDs:  {A, B, C, D, E}
Fresh fetch: {A, C, E, F, G}
Delta:
  removed → {B, D}  (accepted/ignored by user on LinkedIn)
  added   → {F, G}  (new invites)
```

- Removed invites are dropped from storage
- New invites are ranked independently and surfaced in a **"New since last visit"** section
- Phase 1 + Phase 2 runs only on the delta — not the full set
- Delta detection uses **invitation URN IDs** (not timestamps) for reliability

---

### 4.3 UI — Popup + Expandable Sidebar

#### Compact Toolbar Popup
- Shows top 5–10 ranked invites at a glance
- Badge on extension icon shows count of unreviewed high-priority invites
- Each invite shows: name, headline, intent tag, phase score
- "New" label on delta invites
- **"Open full view →"** CTA to expand into sidebar

#### Full Sidebar Panel
- Injected into LinkedIn DOM via content script (fixed right panel)
- Persists across LinkedIn page navigations
- Shows full ranked list with filters by intent tag
- Expanded `InviteCard` with:
  - Full headline, company, mutual connections
  - Personalised note (if any)
  - Phase 1 score + Phase 2 score + intent tag
  - Action buttons: **Accept / Ignore / Draft Reply**
- Sort toggle: Phase 1 rank vs Phase 2 rank
- Filter bar: All / Investor / Customer / Recruiter / Peer / Unknown
- `SyncStatus` component: "Syncing…" / "Last synced 2m ago"

#### Shared Component Architecture
`InviteCard` has three layers:
- `Base.tsx` — shared logic, state, handlers
- `Compact.tsx` — popup variant
- `Expanded.tsx` — sidebar variant

---

## 5. Onboarding Flow

Triggered on first extension install. Opens a new tab (welcome page — not LinkedIn directly).

### Step 1 — Welcome Page
- What the extension does, clearly explained
- No LinkedIn opened yet — trust first

### Step 2 — Intent Question (Single Question)
> *"What are you most open to right now?"*
> - [ ] New job opportunities
> - [ ] Meeting investors / fundraising
> - [ ] Finding customers / partnerships
> - [ ] Growing my professional network

This single input personalises the Phase 1 scoring weights.

### Step 3 — Connect LinkedIn
- CTA: `"Connect your LinkedIn →"` opens LinkedIn in a new tab
- Extension background script detects active LinkedIn session cookies
- **If already logged in** → tokens captured immediately, user redirected back to welcome page showing success
- **If not logged in** → extension listens for auth cookies to be set post-login, captures on login completion

### Step 4 — Profile Fetch
- Extension calls `/voyager/api/me` using captured session
- Extracts: name, headline, current role, industry, company
- Infers user persona and displays:
  > *"We detected you're a Senior Backend Engineer. We'll prioritise founders and potential collaborators. Does this look right?"*
- User can override persona manually

### Step 5 — Background Sync Begins
- Extension paginates all pending invitations
- Phase 1 ranking runs immediately
- Phase 2 queued async
- Popup badge populates

---

## 6. Personalised Scoring Model

### Persona Detection
Derived from `/voyager/api/me` response:
- Headline keywords → maps to persona bucket
- Seniority signals → SDE-1, Senior, Staff, Lead, Founder, C-Suite

### Scoring Weight Matrix (Phase 1)

| Invite Type | SDE-1 (Job Seeking) | Senior Engineer | Founder/CEO | PM |
|---|---|---|---|---|
| Recruiter/TA | 🔼 High | Medium | 🔽 Low | Low |
| Investor/VC | Low | Low | 🔼 High | Medium |
| Founder | Medium | Medium | 🔼 High | High |
| Peer Engineer | High | 🔼 High | Low | Medium |
| Potential Customer | Low | Low | 🔼 High | High |
| Unknown | Medium | Medium | Medium | Medium |

Weights are further adjusted by stated intent from onboarding question.

### Keyword Lists (Phase 1)
Maintained in `ranking/phase1/keywords.ts`:

```typescript
export const HIGH_SIGNAL_TITLES = [
  "Founder", "Co-Founder", "CEO", "CTO", "Partner",
  "General Partner", "Managing Director", "Angel Investor",
  "Venture Capital", "Principal"
]

export const RECRUITER_TITLES = [
  "Recruiter", "Talent Acquisition", "HR", "Headhunter",
  "Staffing", "Hiring Manager", "People Operations"
]

export const CUSTOMER_SIGNALS = [
  "Head of Engineering", "VP Engineering", "Director of",
  "Head of Product", "CTO", "Engineering Manager"
]
```

---

## 7. Technical Architecture

### 7.1 Extension Structure

```
linkedin-triage-extension/
│
├── src/
│   ├── background/
│   │   ├── index.ts                 # Service worker entry
│   │   ├── tokenCapture.ts          # Capture li_at, JSESSIONID, csrf-token
│   │   ├── invitationSync.ts        # Paginate Voyager invitations
│   │   ├── deltaDetector.ts         # Delta computation vs stored IDs
│   │   └── scheduler.ts             # Sync trigger on LinkedIn tab open/focus
│   │
│   ├── content/
│   │   ├── index.ts                 # LinkedIn context detection
│   │   └── sidebar/
│   │       ├── index.tsx            # Sidebar mount point
│   │       ├── SidebarApp.tsx       # Sidebar root
│   │       └── SidebarToggle.tsx    # Floating open/close button
│   │
│   ├── popup/
│   │   ├── index.tsx
│   │   ├── App.tsx
│   │   ├── views/
│   │   │   ├── Onboarding.tsx
│   │   │   ├── Dashboard.tsx        # Top 5-10 ranked invites
│   │   │   ├── NewInvites.tsx
│   │   │   └── Settings.tsx
│   │   └── components/
│   │       ├── InviteCard.tsx       # Compact variant
│   │       ├── IntentBadge.tsx
│   │       ├── ScoreBar.tsx
│   │       ├── SyncStatus.tsx
│   │       ├── EmptyState.tsx
│   │       └── ExpandButton.tsx
│   │
│   ├── sidebar/
│   │   ├── index.tsx
│   │   ├── App.tsx
│   │   ├── views/
│   │   │   ├── Dashboard.tsx        # Full ranked list
│   │   │   ├── NewInvites.tsx
│   │   │   ├── InviteDetail.tsx
│   │   │   └── Settings.tsx
│   │   └── components/
│   │       ├── InviteCard.tsx       # Expanded variant
│   │       ├── InviteActions.tsx    # Accept / Ignore / Draft Reply
│   │       ├── IntentBadge.tsx
│   │       ├── ScoreBar.tsx
│   │       ├── FilterBar.tsx
│   │       ├── SortToggle.tsx
│   │       └── SyncStatus.tsx
│   │
│   ├── shared/
│   │   └── components/
│   │       ├── InviteCard/
│   │       │   ├── Base.tsx
│   │       │   ├── Compact.tsx
│   │       │   └── Expanded.tsx
│   │       ├── IntentBadge.tsx
│   │       ├── ScoreBar.tsx
│   │       └── SyncStatus.tsx
│   │
│   ├── onboarding/
│   │   ├── index.html
│   │   ├── index.tsx
│   │   └── steps/
│   │       ├── Welcome.tsx
│   │       ├── IntentQuestion.tsx
│   │       └── ConnectLinkedIn.tsx
│   │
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
│   │   │   └── profile.ts
│   │   └── transformer.ts
│   │
│   ├── storage/
│   │   ├── session.ts
│   │   ├── local.ts
│   │   └── schema.ts
│   │
│   └── proxy/
│       └── client.ts
│
├── worker/
│   ├── index.ts
│   └── wrangler.toml
│
├── public/
│   └── icons/
│
├── manifest.json
├── package.json
├── tsconfig.json
└── tailwind.config.js
```

---

### 7.2 Voyager API

LinkedIn's internal frontend API. No cost, no partner approval. Used entirely within the authenticated user's own session.

**Auth headers required on every request:**
```
Cookie: li_at=<token>; JSESSIONID=<session>
csrf-token: <csrf>
x-restli-protocol-version: 2.0.0
x-li-lang: en_US
```

**Key endpoints:**

| Endpoint | Purpose |
|---|---|
| `GET /voyager/api/me` | Fetch authenticated user's own profile |
| `GET /voyager/api/relationships/invitationViews?start=0&count=20` | Paginated invitation list |
| `GET /voyager/api/identity/profiles/:publicIdentifier` | Individual profile (on-demand only) |

**Pagination:** Offset-based (`start` + `count`). Fetch page size of 20. Total count returned in first response — compute page count upfront.

**Profile enrichment strategy:** Do NOT bulk-fetch all profiles. Classify from invitation card data first. Only fetch individual profiles on user demand (click to expand).

**Risk:** LinkedIn may change Voyager endpoint schemas. Isolated in `voyager/` module — single place to fix.

---

### 7.3 Token Capture

Three tokens required, all from active LinkedIn session:

| Token | Source | Storage |
|---|---|---|
| `li_at` | Cookie | `chrome.storage.session` |
| `JSESSIONID` | Cookie | `chrome.storage.session` |
| `csrf-token` | Cookie | `chrome.storage.session` |

Captured via `chrome.cookies.get()` in background service worker. Re-captured on every LinkedIn tab activation — no staleness risk. Never persisted to `chrome.storage.local` or any backend.

---

### 7.4 Storage Schema

#### `chrome.storage.session` — Ephemeral
```typescript
interface SessionStorage {
  liAt: string
  jsessionId: string
  csrfToken: string
}
```

#### `chrome.storage.local` — Persistent
```typescript
interface UserProfile {
  name: string
  headline: string
  industry: string
  company: string
  publicIdentifier: string
  inferredPersona: Persona
  profilePictureUrl: string
}

type Persona = 
  | 'sde_junior'
  | 'sde_senior'
  | 'founder'
  | 'executive'
  | 'pm'
  | 'investor'
  | 'other'

type UserIntent = 
  | 'job_opportunities'
  | 'fundraising'
  | 'finding_customers'
  | 'growing_network'

type IntentTag = 
  | 'Investor'
  | 'Potential Customer'
  | 'Recruiter'
  | 'Peer'
  | 'Collaborator'
  | 'Unknown'

interface Invite {
  inviteUrn: string                  // Primary key for delta detection
  name: string
  headline: string
  company: string
  mutualConnectionsCount: number
  note: string | null
  invitedAt: string                  // Display only, not used for delta logic
  phase1Score: number                // 0-100
  phase2Score: number | null         // null until AI reranking completes
  intentTag: IntentTag
  isNew: boolean                     // Part of latest delta
  seenByUser: boolean
  rankedAt: string
}

interface LocalStorage {
  userProfile: UserProfile | null
  userIntent: UserIntent | null
  knownInviteUrns: string[]          // Full set of known IDs for delta detection
  rankedInvites: Invite[]            // Full ranked list
  lastSyncedAt: string | null        // Display only
  installId: string                  // Anonymous UUID for proxy rate limiting
}
```

**Storage limits:** `chrome.storage.local` has 5MB cap. Mitigate by capping stored invites to last 500 or 90 days, whichever comes first.

---

### 7.5 Cloudflare Worker Proxy

Thin key-shield proxy. No business logic. No database.

**Responsibilities:**
- Hold Claude API key server-side
- Rate limit per `installId` (anonymous UUID from extension)
- Forward request to Claude API
- Return response

**Endpoint:**
```
POST /rank
Authorization: Bearer <installId>
Content-Type: application/json

Body:
{
  "invitations": [...],      // Batch of invitation card data
  "userProfile": {...},      // User persona context
  "userIntent": "..."        // Stated intent
}

Response:
{
  "ranked": [
    {
      "inviteUrn": "...",
      "phase2Score": 87,
      "intentTag": "Potential Customer",
      "reasoning": "..."     // Optional, shown in expanded view
    }
  ]
}
```

**Rate limiting:** Max 10 requests per `installId` per hour for pilot. Prevents abuse without requiring proper auth.

**Deployment:** Cloudflare Worker via `wrangler deploy`. Zero cold starts, generous free tier sufficient for pilot.

---

### 7.6 Claude Prompt Strategy (Phase 2)

Batched — all invitations sent in a single prompt, not one per invite.

System prompt includes:
- User's persona and current role
- Stated intent from onboarding
- Scoring rubric explanation
- Output format specification (JSON)

User prompt includes:
- Array of invitation card objects (name, headline, company, note, mutual connections)

Output: ranked array with `phase2Score`, `intentTag`, optional `reasoning`.

Batched in groups of 25 to keep prompt size manageable.

---

## 8. Popup → Sidebar Communication

```
User clicks "Open full view" in popup
  → chrome.runtime.sendMessage({ type: 'OPEN_SIDEBAR' })
    → background service worker receives message
      → sends to content script via chrome.tabs.sendMessage
        → content script mounts sidebar into LinkedIn DOM
```

Sidebar state is read from `chrome.storage.local` — same source of truth as popup.

---

## 9. Monetisation

| Tier | Features | Price |
|---|---|---|
| Free | Phase 1 ranking only, top 20 invites, popup view | $0 |
| Pro | Phase 2 AI reranking, unlimited invites, sidebar, Draft Reply | $9/mo |

Phase 1 runs entirely client-side — zero infra cost on free tier. Claude API calls only triggered for Pro users via proxy.

---

## 10. Distribution

- **Chrome Web Store** (pilot)
- Privacy policy must explicitly disclose session token handling
- Do NOT use "LinkedIn" in extension name — trademark risk
- Suggested name: **"Triage"** or **"Inbound"** or **"NetSort"**
- Frame as "Professional Network Manager" in store listing

---

## 11. Out of Scope for v1

- Firefox support
- InMail / message triage (architecture supports it, deferred)
- Full profile deep-fetch on all invites
- Backend database / user accounts
- Proper OAuth auth on proxy (using anonymous installId for pilot)
- AI-generated reply drafts (InviteActions has the button, feature deferred)
- Mobile support
- LinkedIn Sales Navigator support
- Multi-account LinkedIn support

---

## 12. Open Questions

1. **Voyager schema stability** — how frequently do endpoints change? Need a monitoring strategy or community source (e.g. `linkedin-api` PyPI repo) to track changes.
2. **Chrome Web Store review** — extensions reading cookies face scrutiny. May need to frame token capture carefully in store listing and privacy policy.
3. **Batch size for Phase 2** — 25 invites per Claude call is an estimate. Needs tuning based on token limits and latency.
4. **Phase 2 latency** — how long does reranking take for 300+ invites across multiple batches? May need a progress indicator in UI.
5. **Proxy auth post-pilot** — anonymous installId is fine for pilot. What's the upgrade path? Google OAuth is the cleanest given LinkedIn users likely have Google accounts.

---

## 13. Success Metrics (Pilot)

- **Activation** — % of installs that complete onboarding
- **Retention** — DAU/WAU on LinkedIn tabs with extension active
- **Ranking quality** — subjective feedback: "Did the top 10 feel right?"
- **Phase 2 upgrade rate** — free → pro conversion
- **Voyager stability** — how often does the sync break due to schema changes

---

*This PRD was designed for handoff to Claude Code. All major architecture decisions are captured above. Implementation should follow the folder structure in Section 7.1 and data schema in Section 7.4 precisely.*
