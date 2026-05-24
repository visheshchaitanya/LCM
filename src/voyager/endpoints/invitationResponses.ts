import { voyagerPost } from '../client'

export async function respondToInvitation(
  inviteId: string,
  invitationSharedSecret: string,
  action: 'accept' | 'ignore',
): Promise<void> {
  await voyagerPost('/voyager/api/relationships/invitationResponses', {
    invitationId: inviteId,
    invitationSharedSecret,
    isGenericInvitation: false,
    action,
  })
}
