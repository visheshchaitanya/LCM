import { Persona, UserIntent } from '../../storage/schema'

type InviteCategory = 'high_signal' | 'recruiter' | 'customer_signal' | 'none'

interface PersonaMultipliers {
  high_signal: number
  recruiter: number
  customer_signal: number
}

export const PERSONA_MULTIPLIERS: Record<Persona, PersonaMultipliers> = {
  sde_junior:  { high_signal: 0.5, recruiter: 1.5, customer_signal: 0.3 },
  sde_senior:  { high_signal: 0.5, recruiter: 1.0, customer_signal: 0.5 },
  founder:     { high_signal: 1.5, recruiter: 0.3, customer_signal: 1.5 },
  executive:   { high_signal: 1.0, recruiter: 0.5, customer_signal: 1.5 },
  pm:          { high_signal: 1.0, recruiter: 0.5, customer_signal: 1.5 },
  investor:    { high_signal: 1.0, recruiter: 0.3, customer_signal: 0.5 },
  other:       { high_signal: 0.8, recruiter: 1.0, customer_signal: 0.8 },
}

// Flat bonus points added to title score based on user's stated intent
export function getIntentBonus(
  category: InviteCategory,
  intent: UserIntent,
  headline: string
): number {
  if (intent === 'job_opportunities' && category === 'recruiter') return 10
  if (intent === 'fundraising' && category === 'high_signal') {
    const lcHeadline = headline.toLowerCase()
    const isInvestorTitle = ['partner', 'investor', 'venture', 'vc', 'fund'].some(k => lcHeadline.includes(k))
    return isInvestorTitle ? 15 : 0
  }
  if (intent === 'finding_customers' && category === 'customer_signal') return 10
  return 0
}
