// Session storage helpers (in-memory, cleared on browser close)
import type { SessionStorage } from './schema'

export function getSession(): Promise<Partial<SessionStorage>> {
  return browser.storage.session.get(null) as Promise<Partial<SessionStorage>>
}

export function setSession(data: Partial<SessionStorage>): Promise<void> {
  return browser.storage.session.set(data)
}

export function clearSession(): Promise<void> {
  return browser.storage.session.clear()
}
