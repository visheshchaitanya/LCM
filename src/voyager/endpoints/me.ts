import type { UserProfile, Persona } from '../../storage/schema'
import { voyagerGet } from '../client'
import { extractPictureUrl } from '../utils'

const PERSONA_MAP: Array<{ keywords: string[]; persona: Persona }> = [
  { keywords: ['founder', 'co-founder', 'ceo', 'cto', 'chief'], persona: 'founder' },
  { keywords: ['partner', 'general partner', 'managing director', 'venture', 'angel investor', 'vc'], persona: 'investor' },
  { keywords: ['vp', 'vice president', 'director', 'head of', 'c-suite'], persona: 'executive' },
  { keywords: ['product manager', 'pm ', ' pm', 'product lead', 'product owner'], persona: 'pm' },
  { keywords: ['staff engineer', 'principal engineer', 'lead engineer', 'senior engineer', 'senior software', 'staff software'], persona: 'sde_senior' },
  { keywords: ['software engineer', 'developer', 'engineer', 'sde', 'swe'], persona: 'sde_junior' },
]

function inferPersona(headline: string): Persona {
  const lower = headline.toLowerCase()
  for (const { keywords, persona } of PERSONA_MAP) {
    if (keywords.some((kw) => lower.includes(kw))) {
      return persona
    }
  }
  return 'other'
}

export async function fetchMyProfile(): Promise<UserProfile> {
  const data = await voyagerGet('/voyager/api/me')
  const raw = data as Record<string, unknown>
  const mini = (raw as Record<string, unknown>).miniProfile as Record<string, unknown> | undefined
  if (!mini) {
    return {
      name: 'LinkedIn User',
      headline: '',
      industry: '',
      company: '',
      publicIdentifier: '',
      inferredPersona: 'other',
      profilePictureUrl: '',
    }
  }

  const firstName = (mini.firstName as string) ?? ''
  const lastName = (mini.lastName as string) ?? ''
  const headline = (mini.occupation as string) ?? ''
  const publicIdentifier = (mini.publicIdentifier as string) ?? ''
  const pictureUrl = extractPictureUrl(mini.picture, '') as string

  return {
    name: `${firstName} ${lastName}`.trim(),
    headline,
    industry: '',
    company: '',
    publicIdentifier,
    inferredPersona: inferPersona(headline),
    profilePictureUrl: pictureUrl,
  }
}
