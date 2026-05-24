// Phase 2 AI reranker
import type { Invite, IntentTag } from '../../storage/schema'
import { getLocal, setLocal } from '../../storage/local'
import { rankInvites, type Phase2Result } from '../../proxy/client'

const VALID_INTENT_TAGS: IntentTag[] = [
  'Investor',
  'Potential Customer',
  'Recruiter',
  'Peer',
  'Collaborator',
  'Unknown',
]

function toIntentTag(raw: string): IntentTag {
  return VALID_INTENT_TAGS.includes(raw as IntentTag) ? (raw as IntentTag) : 'Unknown'
}

function chunk<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size))
  }
  return chunks
}

async function mergePhase2Results(results: Phase2Result[]): Promise<void> {
  const stored = await getLocal()
  const rankedInvites = stored.rankedInvites ?? []

  const byUrn = new Map(rankedInvites.map((inv) => [inv.inviteUrn, inv]))

  for (const result of results) {
    const existing = byUrn.get(result.inviteUrn)
    if (existing) {
      byUrn.set(result.inviteUrn, {
        ...existing,
        phase2Score: result.phase2Score,
        intentTag: toIntentTag(result.intentTag),
        reasoning: result.reasoning,
      })
    }
  }

  await setLocal({ rankedInvites: Array.from(byUrn.values()) })
}

export async function runPhase2(
  newInvites: Invite[],
  userProfile: { headline: string; inferredPersona: string; company: string; name: string },
  userIntent: string,
  installId: string,
): Promise<void> {
  const batches = chunk(newInvites, 25)

  for (const batch of batches) {
    const invitations = batch.map((inv) => ({
      inviteUrn: inv.inviteUrn,
      name: inv.name,
      headline: inv.headline,
      company: inv.company,
      note: inv.note,
      mutualConnectionsCount: inv.mutualConnectionsCount,
    }))

    const results = await rankInvites(
      invitations,
      {
        headline: userProfile.headline,
        inferredPersona: userProfile.inferredPersona,
        company: userProfile.company,
      },
      userIntent,
      installId,
    )

    if (results.length > 0) {
      await mergePhase2Results(results)
    }
  }
}
