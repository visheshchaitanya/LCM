// Cloudflare Worker proxy client

// URL to configure after worker deployment
const PROXY_URL = 'https://linkedin-triage-proxy.lcm-triage.workers.dev'

export interface Phase2Result {
  inviteUrn: string
  phase2Score: number
  intentTag: string
  reasoning: string
}

export async function rankInvites(
  invitations: Array<{
    inviteUrn: string
    name: string
    headline: string
    company: string
    note: string | null
    mutualConnectionsCount: number
  }>,
  userProfile: {
    headline: string
    inferredPersona: string
    company: string
  },
  userIntent: string,
  installId: string,
): Promise<Phase2Result[]> {
  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 15_000)

    let response: Response
    try {
      response = await fetch(`${PROXY_URL}/rank`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${installId}`,
        },
        body: JSON.stringify({ invitations, userProfile, userIntent }),
        signal: controller.signal,
      })
    } finally {
      clearTimeout(timeoutId)
    }

    if (response.status === 429) {
      console.warn('[proxy/client] Rate limited by proxy')
      return []
    }

    if (!response.ok) {
      console.warn(`[proxy/client] Proxy returned ${response.status}`)
      return []
    }

    const data = await response.json()
    return Array.isArray(data) ? (data as Phase2Result[]) : []
  } catch (err) {
    console.warn('[proxy/client] rankInvites failed:', err)
    return []
  }
}
