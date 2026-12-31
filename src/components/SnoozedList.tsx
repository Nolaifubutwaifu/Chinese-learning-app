import { useProgress } from '../context/ProgressContext'
import { formatSnoozeReturn } from '../lib/snooze'
import { hanziListClass } from '../lib/hanzi'
import type { Flashcard } from '../types'
import { HskBadge, TypeBadge } from './Badges'

export function SnoozedList({
  cards,
}: {
  cards: Array<Flashcard & { snoozedUntil: number }>
}) {
  const { unsnoozeCard } = useProgress()

  if (cards.length === 0) return null

  return (
    <section>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Snoozed</h2>
          <p className="muted mt-1 text-sm">These words stay out of study until they return.</p>
        </div>
        <span className="muted text-sm">{cards.length} snoozed</span>
      </div>
      <div className="flex flex-col gap-3">
        {cards.map((card) => (
          <article
            key={card.id}
            className="card-surface grid gap-3 rounded-2xl p-4 md:grid-cols-[1.2fr_1fr_auto] md:items-center"
          >
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <TypeBadge type={card.type} />
                <HskBadge level={card.hskLevel} />
                <span className="muted text-xs">{card.category}</span>
              </div>
              <p className={`hanzi hanzi-list ${hanziListClass(card.hanzi)}`}>{card.hanzi}</p>
              <p className="pinyin mt-1">{card.pinyin}</p>
            </div>
            <div>
              <p className="text-lg font-semibold">{card.english}</p>
              <p className="muted mt-1 text-sm">Returns {formatSnoozeReturn(card.snoozedUntil)}</p>
            </div>
            <div className="flex items-center gap-2 md:justify-end">
              <button type="button" className="btn btn-primary" onClick={() => unsnoozeCard(card.id)}>
                Bring back
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
