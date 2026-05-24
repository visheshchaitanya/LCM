import type { IntentTag } from '../../storage/schema'

interface IntentBadgeProps {
  tag: IntentTag
  size?: 'sm' | 'md'
}

const TAG_STYLES: Record<IntentTag, string> = {
  Investor: 'bg-purple-100 text-purple-700',
  'Potential Customer': 'bg-green-100 text-green-700',
  Recruiter: 'bg-orange-100 text-orange-700',
  Peer: 'bg-blue-100 text-blue-700',
  Collaborator: 'bg-teal-100 text-teal-700',
  Unknown: 'bg-gray-100 text-gray-600',
}

export default function IntentBadge({ tag, size = 'sm' }: IntentBadgeProps) {
  const sizeClass = size === 'sm' ? 'text-xs px-1.5 py-0.5' : 'text-sm px-2 py-1'
  return (
    <span className={`inline-block rounded-full font-medium ${sizeClass} ${TAG_STYLES[tag]}`}>
      {tag}
    </span>
  )
}
