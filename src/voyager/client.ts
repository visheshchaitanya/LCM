import { buildVoyagerHeaders } from './auth'

const BASE_URL = 'https://www.linkedin.com'

export class VoyagerError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = 'VoyagerError'
  }
}

export async function voyagerGet(path: string): Promise<unknown> {
  const headers = await buildVoyagerHeaders()
  const response = await fetch(`${BASE_URL}${path}`, {
    method: 'GET',
    headers,
    credentials: 'include',
  })

  if (!response.ok) {
    const body = await response.text().catch(() => '(unreadable)')
    throw new VoyagerError(response.status, `Voyager GET ${path} failed [${response.status}]: ${body}`)
  }

  return response.json()
}

export async function voyagerPost(path: string, body: unknown): Promise<unknown> {
  const headers = await buildVoyagerHeaders()
  const response = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const body = await response.text().catch(() => '(unreadable)')
    throw new VoyagerError(response.status, `Voyager POST ${path} failed [${response.status}]: ${body}`)
  }

  return response.json()
}
