interface Env {
  GROQ_API_KEY: string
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

interface RankedItem {
  inviteUrn: string
  phase2Score: number
  intentTag: string
  reasoning: string
}

const VALID_INTENT_TAGS = new Set([
  'Investor', 'Potential Customer', 'Recruiter', 'Peer', 'Collaborator', 'Unknown',
])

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

function validateItem(item: unknown, validUrns: Set<string>): RankedItem | null {
  if (!item || typeof item !== 'object') return null
  const obj = item as Record<string, unknown>

  const inviteUrn = typeof obj.inviteUrn === 'string' ? obj.inviteUrn : null
  if (!inviteUrn || !validUrns.has(inviteUrn)) return null

  const rawScore = typeof obj.phase2Score === 'number'
    ? obj.phase2Score
    : Number(obj.phase2Score)
  const phase2Score = isNaN(rawScore) ? 50 : Math.min(100, Math.max(0, Math.round(rawScore)))

  const rawTag = String(obj.intentTag ?? '')
  const intentTag = VALID_INTENT_TAGS.has(rawTag) ? rawTag : 'Unknown'

  const reasoning = typeof obj.reasoning === 'string'
    ? obj.reasoning.slice(0, 300)
    : ''

  return { inviteUrn, phase2Score, intentTag, reasoning }
}

async function rankWithGroq(body: RankRequest, apiKey: string): Promise<RankedItem[]> {
  const systemPrompt = `You are a professional network triage assistant. Score each LinkedIn connection request 0-100 and classify intent.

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

Respond with a JSON object containing a "ranked" array. Each element must have exactly these fields:
{ "inviteUrn": "<string>", "phase2Score": <integer 0-100>, "intentTag": "<Investor|Potential Customer|Recruiter|Peer|Collaborator|Unknown>", "reasoning": "<one sentence max>" }`

  const userPrompt = JSON.stringify(body.invitations)

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'llama-3.1-8b-instant',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      response_format: { type: 'json_object' },
      max_tokens: 4096,
      temperature: 0.1,
    }),
  })

  if (!response.ok) {
    const errorBody = await response.text()
    throw new Error(`Groq API error ${response.status}: ${errorBody}`)
  }

  const groq = await response.json() as { choices: Array<{ message: { content: string } }> }
  const text = groq.choices[0]?.message?.content ?? '{}'

  // response_format: json_object guarantees valid JSON — but structure may still vary
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('Groq returned non-JSON despite json_object mode')
  }

  // Extract array — model may return { ranked: [...] } or { results: [...] } or even [...]
  let items: unknown[]
  if (Array.isArray(parsed)) {
    items = parsed
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>
    const firstArray = Object.values(obj).find(v => Array.isArray(v))
    items = Array.isArray(firstArray) ? firstArray : []
  } else {
    items = []
  }

  // Validate each item individually — drop malformed ones, never fail the whole batch
  const validUrns = new Set(body.invitations.map(i => i.inviteUrn))
  const ranked: RankedItem[] = []
  for (const item of items) {
    const valid = validateItem(item, validUrns)
    if (valid) ranked.push(valid)
  }

  return ranked
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') return corsResponse()

    const url = new URL(request.url)
    if (request.method !== 'POST' || url.pathname !== '/rank') {
      return new Response('Not found', { status: 404 })
    }

    const auth = request.headers.get('Authorization')
    if (!auth || !auth.startsWith('Bearer ')) {
      return new Response('Unauthorized', { status: 401 })
    }
    const installId = auth.replace('Bearer ', '').trim()
    if (!installId) {
      return new Response('Unauthorized', { status: 401 })
    }

    const rateLimitResult = await checkRateLimit(env.RATE_LIMIT_KV, installId)
    if (!rateLimitResult.allowed) {
      return new Response(
        JSON.stringify({ error: 'Rate limit exceeded. Max 10 requests per hour.' }),
        { status: 429, headers: { 'Content-Type': 'application/json' } }
      )
    }

    let body: RankRequest
    try {
      body = await request.json() as RankRequest
    } catch {
      return new Response('Invalid JSON', { status: 400 })
    }

    if (!body.invitations || !Array.isArray(body.invitations)) {
      return new Response('Missing invitations array', { status: 400 })
    }

    try {
      const ranked = await rankWithGroq(body, env.GROQ_API_KEY)
      return new Response(
        JSON.stringify({ ranked }),
        { status: 200, headers: { 'Content-Type': 'application/json', ...corsHeaders() } }
      )
    } catch (err) {
      console.error('Groq API error:', err)
      return new Response('Upstream error', { status: 502 })
    }
  },
}
