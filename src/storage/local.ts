// Local (persistent) storage helpers
import type { Invite, LocalStorage } from './schema'

const MAX_INVITES = 500

export function getLocal(): Promise<Partial<LocalStorage>> {
  return browser.storage.local.get(null) as Promise<Partial<LocalStorage>>
}

export function setLocal(data: Partial<LocalStorage>): Promise<void> {
  return browser.storage.local.set(data)
}

export async function addInvites(newInvites: Invite[]): Promise<void> {
  const stored = await getLocal()
  const existing: Invite[] = stored.rankedInvites ?? []
  const knownUrns: string[] = stored.knownInviteUrns ?? []

  // Merge by inviteUrn — new values overwrite existing
  const byUrn = new Map<string, Invite>(existing.map((inv) => [inv.inviteUrn, inv]))
  for (const inv of newInvites) {
    byUrn.set(inv.inviteUrn, inv)
  }

  // Sort by phase1Score descending, trim to max 500
  const sorted = Array.from(byUrn.values()).sort((a, b) => b.phase1Score - a.phase1Score)
  const trimmed = sorted.slice(0, MAX_INVITES)

  // Keep knownInviteUrns in sync — currently-pending invite URNs for delta detection
  const allUrns = Array.from(new Set([...knownUrns, ...newInvites.map((i) => i.inviteUrn)]))

  await browser.storage.local.set({ rankedInvites: trimmed, knownInviteUrns: allUrns })
}

export async function removeInvites(urns: string[]): Promise<void> {
  const stored = await getLocal()
  const urnSet = new Set(urns)

  const rankedInvites = (stored.rankedInvites ?? []).filter((inv) => !urnSet.has(inv.inviteUrn))
  const knownInviteUrns = (stored.knownInviteUrns ?? []).filter((urn) => !urnSet.has(urn))

  await browser.storage.local.set({ rankedInvites, knownInviteUrns })
}

export async function markSeen(urns: string[]): Promise<void> {
  const stored = await getLocal()
  const urnSet = new Set(urns)

  const rankedInvites = (stored.rankedInvites ?? []).map((inv) =>
    urnSet.has(inv.inviteUrn) ? { ...inv, seenByUser: true } : inv,
  )

  await browser.storage.local.set({ rankedInvites })
}

export async function getBadgeCount(): Promise<number> {
  const stored = await getLocal()
  return (stored.rankedInvites ?? []).filter(
    (inv) => inv.phase1Score > 60 && !inv.seenByUser,
  ).length
}

export async function ensureInstallId(): Promise<string> {
  const stored = await getLocal()
  if (stored.installId) return stored.installId

  const installId = crypto.randomUUID()
  await browser.storage.local.set({ installId })
  return installId
}
