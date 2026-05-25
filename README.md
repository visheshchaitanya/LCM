# LinkedIn Triage

A Chrome extension that ranks your LinkedIn connection requests by relevance so you never miss someone worth talking to.

## What it does

LinkedIn surfaces connection requests in chronological order with no signal about who matters. LinkedIn Triage fetches all pending invitations, scores them offline using rule-based ranking, then re-ranks them with Claude AI — giving you a prioritized list you can act on directly from the extension.

**Key features:**
- Automatic sync whenever you open a LinkedIn tab
- Two-phase ranking: fast offline scoring + Claude AI reranking
- Accept or ignore requests without leaving the extension
- Badge count for high-signal unseen invites
- Full sidebar on LinkedIn with filtering and sort toggling
- Popup showing top 10 ranked invites at a glance

## How it works

### Token capture

The extension captures your LinkedIn session cookies (`li_at`, `JSESSIONID`) automatically when you open any LinkedIn tab. These are used to call LinkedIn's internal Voyager API — the same API LinkedIn's own web app uses — so no scraping or reverse-proxied login is involved.

### Sync pipeline

Every time a LinkedIn tab opens or gains focus:

1. Fetches all pending invitations via Voyager API (paginated, up to 5 parallel pages)
2. Computes delta against previously known invite URNs
3. Transforms raw Voyager data into typed `Invite` objects
4. Runs Phase 1 scoring on new invites only
5. Merges into local storage, sorted by score, trimmed to 500 entries
6. Updates the badge count
7. Queues Phase 2 AI reranking in the background

### Phase 1: Offline scoring (0–100)

Runs synchronously with no network calls. Four components:

| Component | Max | Logic |
|---|---|---|
| Title keyword match | 40 | Matched against signal lists, weighted by your persona |
| Personalised note | 20 | Note present and length > 10 → 20 pts |
| Mutual connections | 20 | `min(mutuals, 10) × 2` |
| Company signal | 20 | Company is a known VC/YC/FAANG |

Keyword weights are multiplied by your **persona** (sde_junior, sde_senior, founder, executive, pm, investor, other) and your **intent** (job opportunities, fundraising, finding customers, growing network) adds a flat bonus on top.

### Phase 2: Claude AI reranking

After Phase 1, new invites are batched in groups of 25 and sent to a Cloudflare Worker you deploy. The worker holds your Anthropic API key, enforces a rate limit of 10 requests per hour per installation, and forwards each batch to `claude-haiku-4-5-20251001`. Claude returns:

- `phase2Score` (0–100)
- `intentTag` (Investor / Potential Customer / Recruiter / Peer / Collaborator / Unknown)
- `reasoning` (one sentence)

Phase 2 runs sequentially (not in parallel) to stay within the rate limit. If the proxy times out or errors, Phase 1 data is retained and no retry is attempted.

### Accept / Ignore

Both actions call LinkedIn's `POST /voyager/api/relationships/invitationResponses` endpoint directly. The extension uses optimistic updates — the invite disappears immediately from the list. If Voyager returns an error, the invite is restored and a toast is shown.

### Storage

All data is local. Nothing leaves your device except what's sent to the Cloudflare Worker you control.

- `chrome.storage.session` — auth tokens, sync lock flag
- `chrome.storage.local` — ranked invites, user profile, intent, settings

An anonymous UUID (`installId`) is generated on first install and used as the Bearer token for proxy rate limiting. No user accounts, no backend.

## Architecture

```
linkedin-triage-extension/
├── entrypoints/
│   ├── background.ts          # Service worker: sync, badge, message routing
│   ├── content.ts             # Sidebar mount via Shadow DOM
│   ├── popup/App.tsx          # Compact top-10 view
│   └── onboarding/App.tsx     # First-run 5-step wizard
│
├── src/
│   ├── storage/               # Typed read/write for session + local storage
│   ├── voyager/               # Auth headers, API client, endpoints, transformer
│   ├── ranking/
│   │   ├── phase1/            # Keyword lists, persona weights, scorer
│   │   └── phase2/            # Batching, proxy calls, result merging
│   ├── proxy/client.ts        # Cloudflare Worker client (15s timeout)
│   ├── sidebar/SidebarApp.tsx # Full sidebar with filters, sort, actions
│   └── shared/components/     # InviteCard, IntentBadge, ScoreBar, SyncStatus
│
└── worker/
    ├── index.ts               # Cloudflare Worker (Claude proxy + rate limiting)
    └── wrangler.toml          # Deployment config
```

## Setup

### Extension

```bash
npm install
npm run dev        # dev mode with hot reload
npm run build      # production build → .output/chrome-mv3/
```

Load the extension in Chrome: `chrome://extensions` → Developer Mode → Load unpacked → select `.output/chrome-mv3/`

### Cloudflare Worker (required for Phase 2)

1. Create a KV namespace in the Cloudflare dashboard for rate limiting
2. Update `worker/wrangler.toml` with your KV namespace IDs
3. Deploy:

```bash
cd worker
npm install
wrangler secret put GROQ_API_KEY   # paste your key from console.groq.com
wrangler deploy
```

4. Copy the deployed worker URL into `src/proxy/client.ts`:

```typescript
const PROXY_URL = 'https://your-worker.workers.dev'
```

5. Rebuild the extension: `npm run build`

Without the worker deployed, Phase 1 scores are still shown — only AI reranking is unavailable.

## Onboarding

On first install, a tab opens with a 5-step wizard:

1. **Welcome** — overview of the extension
2. **Intent** — what are you trying to do? (job search / fundraising / customers / networking)
3. **Connect LinkedIn** — opens LinkedIn; extension detects the session cookie automatically
4. **Profile confirm** — shows your inferred persona with an override dropdown
5. **Syncing** — first sync runs; badge populates after the first page resolves

If you close the onboarding tab mid-flow, the popup shows an inline prompt to resume.

## Tech stack

- [WXT](https://wxt.dev) — Chrome extension framework (Manifest V3)
- React 18 + TypeScript
- Tailwind CSS v3
- Shadow DOM for sidebar injection (CSP isolation on LinkedIn pages)
- Cloudflare Workers + KV for the AI proxy
- Claude Haiku (`claude-haiku-4-5-20251001`) for Phase 2 reranking

## Limitations

- Chrome only (no Firefox support)
- Requires an active LinkedIn session in the browser
- Phase 2 is rate-limited to 10 proxy requests per hour
- Accept/Ignore uses LinkedIn's internal API — may break if LinkedIn changes their schema
- Draft Reply is not implemented (button renders as disabled, "Coming Soon")
- No InMail, Sales Navigator, or multi-account support

## Disclaimer

This extension calls LinkedIn's internal Voyager API using your own session credentials. It does not automate any actions without your explicit click. Use responsibly and in accordance with LinkedIn's Terms of Service.
