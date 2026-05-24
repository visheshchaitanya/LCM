import { Invite, Persona, UserIntent } from '../../storage/schema'
import { HIGH_SIGNAL_TITLES, RECRUITER_TITLES, CUSTOMER_SIGNALS, COMPANY_SIGNALS } from './keywords'
import { PERSONA_MULTIPLIERS, getIntentBonus } from './personaWeights'

type InviteCategory = 'high_signal' | 'recruiter' | 'customer_signal' | 'none'

function classifyHeadline(headline: string): InviteCategory {
  const lc = headline.toLowerCase()
  if (CUSTOMER_SIGNALS.some(k => lc.includes(k.toLowerCase()))) return 'customer_signal'
  if (HIGH_SIGNAL_TITLES.some(k => lc.includes(k.toLowerCase()))) return 'high_signal'
  if (RECRUITER_TITLES.some(k => lc.includes(k.toLowerCase()))) return 'recruiter'
  return 'none'
}

function scoreTitleComponent(
  headline: string,
  persona: Persona,
  intent: UserIntent
): number {
  const category = classifyHeadline(headline)
  if (category === 'none') return 0

  const multiplier = PERSONA_MULTIPLIERS[persona][category]
  const base = Math.min(40 * multiplier, 40)
  const bonus = getIntentBonus(category, intent, headline)
  return Math.min(base + bonus, 40)
}

function scoreNoteComponent(note: string | null): number {
  return note !== null && note.length > 10 ? 20 : 0
}

function scoreMutualConnectionsComponent(mutualConnectionsCount: number): number {
  return Math.min(mutualConnectionsCount, 10) * 2
}

function scoreCompanyComponent(company: string): number {
  const lc = company.toLowerCase()
  return COMPANY_SIGNALS.some(k => lc.includes(k.toLowerCase())) ? 20 : 0
}

export function scoreInvite(
  invite: Pick<Invite, 'headline' | 'company' | 'mutualConnectionsCount' | 'note'>,
  persona: Persona,
  intent: UserIntent
): number {
  const titleScore = scoreTitleComponent(invite.headline, persona, intent)
  const noteScore = scoreNoteComponent(invite.note)
  const mutualScore = scoreMutualConnectionsComponent(invite.mutualConnectionsCount)
  const companyScore = scoreCompanyComponent(invite.company)

  const total = titleScore + noteScore + mutualScore + companyScore
  return Math.min(100, Math.max(0, total))
}

export function scoreInvites(
  invites: Invite[],
  persona: Persona,
  intent: UserIntent
): Invite[] {
  const rankedAt = new Date().toISOString()
  return invites.map(invite => ({
    ...invite,
    phase1Score: scoreInvite(invite, persona, intent),
    rankedAt,
  }))
}
