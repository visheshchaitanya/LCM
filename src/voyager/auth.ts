import { getSession } from '../storage/session'

export async function buildVoyagerHeaders(): Promise<Record<string, string>> {
  const session = await getSession()
  const { liAt, jsessionId, csrfToken } = session

  if (!liAt || !jsessionId) {
    console.warn('[voyager/auth] Session tokens missing — Voyager requests will fail')
    return {}
  }

  if (!csrfToken) {
    return {}
  }

  return {
    Cookie: `li_at=${liAt}; JSESSIONID="${jsessionId}"`,
    'csrf-token': csrfToken,
    'accept': 'application/vnd.linkedin.normalized+json+2.1',
    'x-restli-protocol-version': '2.0.0',
    'x-li-lang': 'en_US',
    'x-li-page-instance': 'urn:li:page:d_flagship3_invitations',
    'x-li-track':
      '{"clientVersion":"1.0","osName":"web","timezoneOffset":0,"timezone":"UTC","deviceFormFactor":"DESKTOP","mpName":"voyager-web","displayDensity":1,"displayWidth":1920,"displayHeight":1080}',
  }
}
