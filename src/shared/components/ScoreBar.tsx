interface ScoreBandProps {
  score: number  // 0-100
  label?: string // "P1" or "P2"
}

function getBarColor(score: number): string {
  if (score >= 70) return 'bg-green-500'
  if (score >= 40) return 'bg-yellow-400'
  return 'bg-red-400'
}

export default function ScoreBar({ score, label }: ScoreBandProps) {
  const clampedScore = Math.max(0, Math.min(100, score))
  return (
    <div className="flex items-center gap-1.5">
      {label && <span className="text-xs text-gray-400 font-medium">{label}</span>}
      <div className="w-16 h-1.5 bg-gray-200 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${getBarColor(clampedScore)}`}
          style={{ width: `${clampedScore}%` }}
        />
      </div>
      <span className="text-xs text-gray-500 tabular-nums">{clampedScore}</span>
    </div>
  )
}
