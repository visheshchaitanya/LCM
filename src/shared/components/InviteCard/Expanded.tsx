import type { Invite } from '../../../storage/schema'
import IntentBadge from '../IntentBadge'
import ScoreBar from '../ScoreBar'
import { getInitials, getAvatarColor } from './Base'

interface ExpandedCardProps {
  invite: Invite
  onAccept: (invite: Invite) => Promise<void>
  onIgnore: (invite: Invite) => Promise<void>
}

function Avatar({ name, url }: { name: string; url: string | null }) {
  if (url) {
    return (
      <img
        src={url}
        alt={name}
        className="w-12 h-12 rounded-full object-cover flex-shrink-0"
      />
    )
  }
  const initials = getInitials(name)
  const colorClass = getAvatarColor(name)
  return (
    <div
      className={`w-12 h-12 rounded-full flex items-center justify-center text-white text-sm font-semibold flex-shrink-0 ${colorClass}`}
    >
      {initials}
    </div>
  )
}

export default function ExpandedCard({ invite, onAccept, onIgnore }: ExpandedCardProps) {
  return (
    <div className="bg-white rounded-lg shadow-sm px-4 py-3 space-y-2">
      {/* Row 1: Avatar + Name + New pill + IntentBadge */}
      <div className="flex items-center gap-3">
        <Avatar name={invite.name} url={invite.profilePictureUrl} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-sm text-gray-900">{invite.name}</span>
            {invite.isNew && (
              <span className="text-xs bg-green-100 text-green-700 rounded-full px-1.5 py-0.5 font-medium flex-shrink-0">
                New
              </span>
            )}
            <IntentBadge tag={invite.intentTag} size="sm" />
          </div>
          {/* Row 2: Headline */}
          <p className="text-xs text-gray-500 mt-0.5 truncate">{invite.headline}</p>
          {/* Row 3: Company + Mutual connections */}
          <div className="flex items-center gap-2 mt-0.5 text-xs text-gray-400">
            {invite.company && <span className="truncate">{invite.company}</span>}
            {invite.mutualConnectionsCount > 0 && (
              <>
                {invite.company && <span>·</span>}
                <span>{invite.mutualConnectionsCount} mutual</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Note */}
      {invite.note && (
        <p className="text-xs text-gray-400 italic leading-relaxed">{invite.note}</p>
      )}

      {/* Score bars */}
      <div className="flex items-center gap-4">
        <ScoreBar score={invite.phase1Score} label="P1" />
        {invite.phase2Score !== null ? (
          <ScoreBar score={invite.phase2Score} label="P2" />
        ) : (
          <span className="text-xs text-gray-400 italic">P2 pending...</span>
        )}
      </div>

      {/* Reasoning */}
      {invite.reasoning && invite.phase2Score !== null && (
        <p className="text-xs text-gray-400 italic leading-relaxed">{invite.reasoning}</p>
      )}

      {/* Action buttons */}
      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={() => onAccept(invite)}
          className="flex-1 bg-[#0a66c2] text-white text-xs font-medium rounded-md px-3 py-1.5 hover:bg-[#004182] transition-colors"
        >
          Accept
        </button>
        <button
          onClick={() => onIgnore(invite)}
          className="flex-1 bg-white border border-gray-300 text-gray-700 text-xs font-medium rounded-md px-3 py-1.5 hover:bg-gray-50 transition-colors"
        >
          Ignore
        </button>
        <button
          disabled
          title="Coming Soon"
          className="flex-1 bg-gray-100 text-gray-400 text-xs font-medium rounded-md px-3 py-1.5 cursor-not-allowed"
        >
          Draft Reply
        </button>
      </div>
    </div>
  )
}
