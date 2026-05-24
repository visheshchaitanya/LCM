interface Env {
  ANTHROPIC_API_KEY: string
  RATE_LIMIT_KV: KVNamespace
}

interface RankRequest {
  invitations: Array<{
    inviteUrn: string
    name: string
    headline: string
    company: string
    note: string | null
    mutualConnectionsCount: number
  }>
  userProfile: {
    headline: string
    inferredPersona: string
    company: string
  }
  userIntent: string
}

interface RankResponse {
  ranked: Array<{
    inviteUrn: string
    phase2Score: number
    intentTag: string
    reasoning: string
  }>
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': 'chrome-extension://*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  }
}

function corsResponse() {
  return new Response(null, { status: 204, headers: corsHeaders() })
}

async function checkRateLimit(kv: KVNamespace, installId: string): Promise<{ allowed: boolean }> {
  const key = `rate:${installId}`
  const MAX_REQUESTS = 10
  const TTL_SECONDS = 3600

  const existing = await kv.get(key)
  const count = existing ? parseInt(existing, 10) : 0

  if (count >= MAX_REQUESTS) return { allowed: false }

  await kv.put(key, String(count + 1), { expirationTtl: TTL_SECONDS })
  return { allowed: true }
}

async function rankWithClaude(body: RankRequest, apiKey: string): Promise<RankResponse['ranked']> {
  const systemPrompt = `You are a professional network triage assistant. Score each LinkedIn connection request from 0-100 and classify intent.

User context:
- Role: ${body.userProfile.headline}
- Persona: ${body.userProfile.inferredPersona}
- Company: ${body.userProfile.company}
- Intent: ${body.userIntent}

Score rubric:
80-100: Strong alignment with user's stated intent
60-79: Moderate relevance
40-59: Neutral / generic peer
0-39: Low relevance or likely noise

Return a JSON array ONLY. No prose, no markdown, no code blocks. Just the raw JSON array.
Each item: { "inviteUrn": "...", "phase2Score": <number 0-100>, "intentTag": "<Investor|Potential Customer|Recruiter|Peer|Collaborator|Unknown>", "reasoning": "<one sentence max>" }`

  const userPrompt = JSON.stringify(body.invitations)

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 4096,
      messages: [{ role: 'user', content: userPrompt }],
      system: systemPrompt,
    }),
  })

  if (!response.ok) {
    const errorBody = await response.text()
    throw new Error(`Claude API error ${response.status}: ${errorBody}`)
  }

  const claude = await response.json() as { content: Array<{ text: string }> }
  const text = claude.content[0]?.text ?? '[]'

  const parsed = JSON.parse(text) as Array<{
    inviteUrn: string
    phase2Score: number
    intentTag: string
    reasoning: string
  }>

  return parsed
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // 1. CORS preflight
    if (request.method === 'OPTIONS') return corsResponse()

    // 2. Only POST /rank
    const url = new URL(request.url)
    if (request.method !== 'POST' || url.pathname !== '/rank') {
      return new Response('Not found', { status: 404 })
    }

    // 3. Auth: require Authorization: Bearer <installId>
    const auth = request.headers.get('Authorization')
    if (!auth || !auth.startsWith('Bearer ')) {
      return new Response('Unauthorized', { status: 401 })
    }
    const installId = auth.replace('Bearer ', '').trim()
    if (!installId) {
      return new Response('Unauthorized', { status: 401 })
    }

    // 4. Rate limit: 10 requests per hour per installId
    const rateLimitResult = await checkRateLimit(env.RATE_LIMIT_KV, installId)
    if (!rateLimitResult.allowed) {
      return new Response(
        JSON.stringify({ error: 'Rate limit exceeded. Max 10 requests per hour.' }),
        { status: 429, headers: { 'Content-Type': 'application/json' } }
      )
    }

    // 5. Parse body
    let body: RankRequest
    try {
      body = await request.json() as RankRequest
    } catch {
      return new Response('Invalid JSON', { status: 400 })
    }

    if (!body.invitations || !Array.isArray(body.invitations)) {
      return new Response('Missing invitations array', { status: 400 })
    }

    // 6. Call Claude API
    try {
      const ranked = await rankWithClaude(body, env.ANTHROPIC_API_KEY)
      return new Response(
        JSON.stringify({ ranked }),
        { status: 200, headers: { 'Content-Type': 'application/json', ...corsHeaders() } }
      )
    } catch (err) {
      console.error('Claude API error:', err)
      return new Response('Upstream error', { status: 502 })
    }
  },
}
