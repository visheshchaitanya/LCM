import type { Invite } from '../storage/schema'

function extractPictureUrl(picture: unknown): string | null {
  if (!picture || typeof picture !== 'object') return null
  const vectorImage = (picture as Record<string, unknown>)['com.linkedin.common.VectorImage']
  if (!vectorImage || typeof vectorImage !== 'object') return null
  const { rootUrl, artifacts } = vectorImage as {
    rootUrl?: string
    artifacts?: Array<{ fileIdentifyingUrlPathSegment: string; width: number }>
  }
  if (!rootUrl || !artifacts || artifacts.length === 0) return null
  const largest = artifacts.reduce((best, a) => (a.width > best.width ? a : best), artifacts[0])
  return `${rootUrl}${largest.fileIdentifyingUrlPathSegment}`
}

function extractInviteId(entityUrn: string): string {
  // "urn:li:invitation:123456789" → "123456789"
  const parts = entityUrn.split(':')
  return parts[parts.length - 1]
}

export function transformInvite(raw: unknown): Invite {
  const element = raw as Record<string, unknown>
  const invitation = element.invitation as Record<string, unknown>
  const fromMember = invitation.fromMember as Record<string, unknown> | undefined
  const memberDistance = element.memberDistance as Record<string, unknown> | undefined
  const company = element.company as Record<string, unknown> | undefined

  const entityUrn = (invitation.entityUrn as string) ?? ''
  const inviteId = extractInviteId(entityUrn)

  const firstName = (fromMember?.firstName as string) ?? ''
  const lastName = (fromMember?.lastName as string) ?? ''
  const headline = (fromMember?.occupation as string) ?? ''
  const pictureUrl = extractPictureUrl(fromMember?.picture)

  return {
    inviteUrn: entityUrn,
    inviteId,
    invitationSharedSecret: (invitation.sharedSecret as string) ?? '',
    name: `${firstName} ${lastName}`.trim(),
    headline,
    company: (company?.name as string) ?? '',
    mutualConnectionsCount: (memberDistance?.numMutualConnections as number) ?? 0,
    note: (invitation.message as string | undefined) ?? null,
    invitedAt: (invitation.sentTime as string) ?? '',
    profilePictureUrl: pictureUrl,
    phase1Score: 0,
    phase2Score: null,
    intentTag: 'Unknown',
    reasoning: null,
    isNew: true,
    seenByUser: false,
    rankedAt: new Date().toISOString(),
  }
}
