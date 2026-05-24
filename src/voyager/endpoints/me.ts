import type { UserProfile, Persona } from '../../storage/schema'
import { voyagerGet } from '../client'

const PERSONA_MAP: Array<{ keywords: string[]; persona: Persona }> = [
  { keywords: ['founder', 'co-founder', 'ceo', 'cto', 'chief'], persona: 'founder' },
  { keywords: ['partner', 'general partner', 'managing director', 'venture', 'angel investor', 'vc'], persona: 'investor' },
  { keywords: ['vp', 'vice president', 'director', 'head of', 'c-suite', 'chief'], persona: 'executive' },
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

function extractPictureUrl(picture: unknown): string {
  if (!picture || typeof picture !== 'object') return ''
  const vectorImage = (picture as Record<string, unknown>)['com.linkedin.common.VectorImage']
  if (!vectorImage || typeof vectorImage !== 'object') return ''
  const { rootUrl, artifacts } = vectorImage as {
    rootUrl?: string
    artifacts?: Array<{ fileIdentifyingUrlPathSegment: string; width: number }>
  }
  if (!rootUrl || !artifacts || artifacts.length === 0) return ''
  const largest = artifacts.reduce((best, a) => (a.width > best.width ? a : best), artifacts[0])
  return `${rootUrl}${largest.fileIdentifyingUrlPathSegment}`
}

export async function fetchMyProfile(): Promise<UserProfile> {
  const data = await voyagerGet('/voyager/api/me')
  const raw = data as Record<string, unknown>
  const mini = raw.miniProfile as Record<string, unknown>

  const firstName = (mini.firstName as string) ?? ''
  const lastName = (mini.lastName as string) ?? ''
  const headline = (mini.occupation as string) ?? ''
  const publicIdentifier = (mini.publicIdentifier as string) ?? ''
  const pictureUrl = extractPictureUrl(mini.picture)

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
