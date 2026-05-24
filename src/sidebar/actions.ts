import { respondToInvitation } from '../voyager/endpoints/invitationResponses'
import type { Invite } from '../storage/schema'

export async function acceptInvite(invite: Invite): Promise<void> {
  await respondToInvitation(invite.inviteId, invite.invitationSharedSecret, 'accept')
}

export async function ignoreInvite(invite: Invite): Promise<void> {
  await respondToInvitation(invite.inviteId, invite.invitationSharedSecret, 'ignore')
}
