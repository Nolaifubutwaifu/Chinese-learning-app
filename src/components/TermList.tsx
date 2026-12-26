import { useProgress } from '../context/ProgressContext'
import { hanziListClass } from '../lib/hanzi'
import type { Flashcard } from '../types'
import { AudioButtons } from './AudioButtons'
import { MasteryBadge, TypeBadge } from './Badges'
import { StarIcon } from './Icons'

export function TermList({ cards }: { cards: Flashcard[] }) {
  const { getMastery, isStarred, toggleStar } = useProgress()

  if (cards.length === 0) {
    return (
      <div className="card-surface rounded-2xl p-8 text-center">
        <p className="text-lg font-semibold">No terms match this filter.</p>
        <p className="muted mt-2">Star a few cards or choose another deck filter.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {cards.map((card) => (
        <article
          key={card.id}
          className="card-surface grid gap-3 rounded-2xl p-4 md:grid-cols-[1.2fr_1fr_auto] md:items-center"
        >
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <TypeBadge type={card.type} />
              <MasteryBadge status={getMastery(card.id)} />
              <span className="muted text-xs">{card.category}</span>
            </div>
            <p className={`hanzi hanzi-list ${hanziListClass(card.hanzi)}`}>{card.hanzi}</p>
            <p className="pinyin mt-1">{card.pinyin}</p>
          </div>
          <div>
            <p className="text-lg font-semibold">{card.english}</p>
            {card.notes ? <p className="muted mt-1 text-sm">{card.notes}</p> : null}
          </div>
          <div className="flex items-center gap-2 md:justify-end">
            <AudioButtons cardId={card.id} hanzi={card.hanzi} />
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '0.45rem 0.7rem' }}
              onClick={() => toggleStar(card.id)}
              aria-label={isStarred(card.id) ? 'Unstar term' : 'Star term'}
            >
              <StarIcon filled={isStarred(card.id)} />
            </button>
          </div>
        </article>
      ))}
    </div>
  )
}
