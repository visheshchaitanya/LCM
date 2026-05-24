// All shared storage types

export interface SessionStorage {
  liAt: string
  jsessionId: string
  csrfToken: string
  isSyncing: boolean
}

export type Persona =
  | 'sde_junior'
  | 'sde_senior'
  | 'founder'
  | 'executive'
  | 'pm'
  | 'investor'
  | 'other'

export type UserIntent =
  | 'job_opportunities'
  | 'fundraising'
  | 'finding_customers'
  | 'growing_network'

export type IntentTag =
  | 'Investor'
  | 'Potential Customer'
  | 'Recruiter'
  | 'Peer'
  | 'Collaborator'
  | 'Unknown'

export interface UserProfile {
  name: string
  headline: string
  industry: string
  company: string
  publicIdentifier: string
  inferredPersona: Persona
  profilePictureUrl: string
}

export interface Invite {
  inviteUrn: string
  inviteId: string
  invitationSharedSecret: string
  name: string
  headline: string
  company: string
  mutualConnectionsCount: number
  note: string | null
  invitedAt: string
  profilePictureUrl: string | null
  phase1Score: number
  phase2Score: number | null
  intentTag: IntentTag
  reasoning: string | null
  isNew: boolean
  seenByUser: boolean
  rankedAt: string
}

export interface LocalStorage {
  userProfile: UserProfile | null
  userIntent: UserIntent | null
  onboardingComplete: boolean
  knownInviteUrns: string[]
  rankedInvites: Invite[]
  lastSyncedAt: string | null
  installId: string
}
