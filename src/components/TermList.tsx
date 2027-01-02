import { useEffect, useState } from 'react'
import { useProgress } from '../context/ProgressContext'
import { hanziListClass } from '../lib/hanzi'
import type { Flashcard } from '../types'
import { AudioButtons } from './AudioButtons'
import { CharacterTierBadge, HskBadge, TierBadge, TypeBadge } from './Badges'
import { StarIcon } from './Icons'
import { KnowThisButton } from './KnowWordControls'
import { NotNowButton } from './NotNowButton'

const PAGE_SIZE = 40

export function TermList({
  cards,
  selectedIds = [],
  onToggleSelected,
}: {
  cards: Flashcard[]
  selectedIds?: string[]
  onToggleSelected?: (id: string) => void
}) {
  const { getReview, isStarred, toggleStar, snoozeCard } = useProgress()
  const [page, setPage] = useState(0)
  const pageCount = Math.max(1, Math.ceil(cards.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  const visible = cards.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)

  useEffect(() => {
    setPage(0)
  }, [cards])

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
      {visible.map((card) => (
        <article
          key={card.id}
          className="card-surface grid gap-3 rounded-2xl p-4 md:grid-cols-[1.2fr_1fr_auto] md:items-center"
        >
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              {onToggleSelected ? (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(card.id)}
                    onChange={() => onToggleSelected(card.id)}
                  />
                  Select
                </label>
              ) : null}
              <TypeBadge type={card.type} />
              <HskBadge level={card.hskLevel} />
              <TierBadge tier={getReview(card.id).pinyin.tier} prefix="Pinyin" />
              <CharacterTierBadge tier={getReview(card.id).characters.tier} />
              <span className="muted text-xs">{card.category}</span>
            </div>
            <p className={`hanzi hanzi-list ${hanziListClass(card.hanzi)}`}>{card.hanzi}</p>
            <p className="pinyin mt-1">{card.pinyin}</p>
          </div>
          <div>
            <p className="text-lg font-semibold">{card.english}</p>
            {card.notes ? <p className="muted mt-1 text-sm">{card.notes}</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2 md:justify-end">
            <AudioButtons cardId={card.id} hanzi={card.hanzi} />
            <KnowThisButton cardId={card.id} />
            <NotNowButton onClick={() => snoozeCard(card.id)} />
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
      {pageCount > 1 ? (
        <div className="mt-2 flex items-center justify-center gap-3">
          <button
            type="button"
            className="btn btn-ghost"
            disabled={safePage === 0}
            onClick={() => setPage((value) => Math.max(0, value - 1))}
          >
            Previous
          </button>
          <span className="muted text-sm">
            {safePage + 1} / {pageCount}
          </span>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={safePage >= pageCount - 1}
            onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}
          >
            Next
          </button>
        </div>
      ) : null}
    </div>
  )
}
