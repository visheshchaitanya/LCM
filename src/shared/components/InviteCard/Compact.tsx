import type { Invite } from '../../../storage/schema'
import IntentBadge from '../IntentBadge'
import ScoreBar from '../ScoreBar'
import { getInitials, getAvatarColor } from './Base'

interface CompactCardProps {
  invite: Invite
  onClick?: () => void
}

function Avatar({ name, url }: { name: string; url: string | null }) {
  if (url) {
    return (
      <img
        src={url}
        alt={name}
        className="w-9 h-9 rounded-full object-cover flex-shrink-0"
      />
    )
  }
  const initials = getInitials(name)
  const colorClass = getAvatarColor(name)
  return (
    <div
      className={`w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-semibold flex-shrink-0 ${colorClass}`}
    >
      {initials}
    </div>
  )
}

export default function CompactCard({ invite, onClick }: CompactCardProps) {
  return (
    <div
      className="bg-white rounded-lg shadow-sm px-3 py-2.5 cursor-pointer hover:bg-gray-50 transition-colors"
      onClick={onClick}
    >
      <div className="flex items-center gap-2.5">
        <Avatar name={invite.name} url={invite.profilePictureUrl} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-sm text-gray-900 truncate">{invite.name}</span>
            {invite.isNew && (
              <span className="flex-shrink-0 text-xs bg-green-100 text-green-700 rounded-full px-1.5 py-0.5 font-medium">
                New
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 truncate">{invite.headline}</p>
          <div className="flex items-center gap-2 mt-1">
            <IntentBadge tag={invite.intentTag} size="sm" />
            <ScoreBar score={invite.phase1Score} label="P1" />
          </div>
        </div>
      </div>
    </div>
  )
}
