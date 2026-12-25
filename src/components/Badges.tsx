import type { CardType, MasteryStatus } from '../types'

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

export function MasteryBadge({ status }: { status: MasteryStatus }) {
  const label =
    status === 'mastered' ? 'Mastered' : status === 'still_learning' ? 'Still learning' : 'Not started'
  const color =
    status === 'mastered' ? 'var(--know)' : status === 'still_learning' ? 'var(--learn)' : 'var(--muted)'
  return (
    <span className="badge" style={{ background: 'var(--surface-2)', color }}>
      {label}
    </span>
  )
}
