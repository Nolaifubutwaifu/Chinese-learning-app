import { TIER_LABELS } from '../lib/srs'
import type { CardType, HskLevel, ReviewTier } from '../types'

export function TypeBadge({ type }: { type: CardType }) {
  return (
    <span
      className="badge"
      style={{
        background: type === 'phrase' ? 'rgba(66,85,255,0.18)' : 'rgba(147,155,180,0.18)',
        color: type === 'phrase' ? 'var(--pinyin)' : 'var(--muted)',
      }}
    >
      {type === 'phrase' ? 'Phrase' : 'Word'}
    </span>
  )
}

const TIER_COLORS: Record<ReviewTier, string> = {
  new: 'var(--muted)',
  learning: 'var(--learn)',
  daily1: 'var(--learn)',
  daily2: 'var(--learn)',
  daily3: 'var(--learn)',
  known: 'var(--pinyin)',
  strong: 'var(--know)',
  mastered: 'var(--know)',
}

export function TierBadge({ tier }: { tier: ReviewTier }) {
  return (
    <span className="badge" style={{ background: 'var(--surface-2)', color: TIER_COLORS[tier] }}>
      {TIER_LABELS[tier]}
    </span>
  )
}

export function HskBadge({ level }: { level?: HskLevel }) {
  return (
    <span className="badge" style={{ background: 'var(--surface-2)', color: 'var(--pinyin)' }}>
      {level ? `HSK ${level}` : 'Non-HSK'}
    </span>
  )
}
