import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { FlipCard } from '../components/FlipCard'
import { CardsIcon, LearnIcon, MatchIcon, TestIcon } from '../components/Icons'
import { NotNowButton } from '../components/NotNowButton'
import { SnoozedList } from '../components/SnoozedList'
import { KnowWordControls } from '../components/KnowWordControls'
import { TermList } from '../components/TermList'
import { useProgress } from '../context/ProgressContext'
import { SET_DESCRIPTION, SET_TITLE, filterCards, flashcards } from '../lib/cards'
import { countNewToday, normalizeDailyLearn } from '../lib/learnDay'
import { snoozedCards, withoutSnoozed } from '../lib/snooze'
import {
  CHARACTER_TIERS,
  CHARACTER_TIER_LABELS,
  REVIEW_TIERS,
  TIER_LABELS,
  countByCharacterTier,
  countByTier,
  countDueToday,
} from '../lib/srs'
import type { DeckFilter } from '../types'

const modes = [
  { to: '/flashcards', title: 'Flashcards', blurb: 'Flip, swipe, and self-check cards against the review schedule.', icon: CardsIcon },
  { to: '/learn', title: 'Learn', blurb: 'Due reviews and new words in batches, then keep practising.', icon: LearnIcon },
  { to: '/test', title: 'Test', blurb: 'A practice exam with mixed question types.', icon: TestIcon },
  { to: '/match', title: 'Match', blurb: 'Race the clock to pair Mandarin and English.', icon: MatchIcon },
]

export function HomePage({ filter }: { filter: DeckFilter }) {
  const { starred, flashcardOptions, getReview, snoozedUntil, snoozeCard, dailyLearn, learnOptions } = useProgress()
  const filtered = useMemo(() => filterCards(flashcards, filter, starred), [filter, starred])
  const [now] = useState(() => new Date())
  const cards = useMemo(() => withoutSnoozed(filtered, snoozedUntil, now), [filtered, snoozedUntil, now])
  const snoozed = useMemo(() => snoozedCards(filtered, snoozedUntil, now), [filtered, snoozedUntil, now])
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const current = cards[Math.min(index, Math.max(cards.length - 1, 0))]

  useEffect(() => {
    setIndex(0)
    setFlipped(false)
  }, [cards])
  const dueToday = countDueToday(cards, (id) => getReview(id), now)
  const tierCounts = countByTier(cards, (id) => getReview(id))
  const characterCounts = countByCharacterTier(cards, (id) => getReview(id))
  const todayLearn = normalizeDailyLearn(dailyLearn, now)
  const newToday = countNewToday(cards, todayLearn.introducedIds)

  return (
    <div className="page-main mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8">
      <section>
        <p className="muted text-sm font-semibold uppercase tracking-[0.18em]">Study set</p>
        <h1 className="mt-2 text-4xl font-black md:text-5xl">{SET_TITLE}</h1>
        <p className="muted mt-3 max-w-2xl text-lg">{SET_DESCRIPTION}</p>
        <p className="muted mt-2 text-sm">
          {flashcards.length} terms · {flashcards.filter((card) => card.type === 'phrase').length} phrases ·{' '}
          {flashcards.filter((card) => card.type === 'word').length} words
        </p>
      </section>

      <section className="review-stats card-surface rounded-[1.4rem] p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="muted text-sm font-semibold uppercase tracking-[0.14em]">Review schedule</p>
            <p className="mt-1 text-3xl font-black">{dueToday.total} due today</p>
            <p className="muted mt-1 text-sm">
              {dueToday.pinyin} pinyin · {dueToday.characters} characters
              {snoozed.length > 0 ? ` · ${snoozed.length} snoozed` : ''}
            </p>
            <p className="mt-2 text-lg font-bold tabular-nums">
              {tierCounts.new} new · New today: {newToday}/{learnOptions.dailyNewLimit}
            </p>
          </div>
          <Link to="/learn" className="btn btn-primary no-underline">
            Start Learn
          </Link>
        </div>
        <p className="muted mt-4 text-xs font-semibold uppercase tracking-[0.14em]">Pinyin track</p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          {REVIEW_TIERS.map((tier) => (
            <div key={tier} className="rounded-xl bg-[var(--bg)] px-3 py-2">
              <p className="muted text-xs font-semibold">{TIER_LABELS[tier]}</p>
              <p className="text-lg font-black tabular-nums">{tierCounts[tier]}</p>
            </div>
          ))}
        </div>
        <p className="muted mt-4 text-xs font-semibold uppercase tracking-[0.14em]">Character track</p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {CHARACTER_TIERS.map((tier) => (
            <div key={tier} className="rounded-xl bg-[var(--bg)] px-3 py-2">
              <p className="muted text-xs font-semibold">{CHARACTER_TIER_LABELS[tier]}</p>
              <p className="text-lg font-black tabular-nums">{characterCounts[tier]}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {modes.map((mode) => (
          <Link key={mode.to} to={mode.to} className="mode-tile">
            <span className="text-[#4255ff]">
              <mode.icon />
            </span>
            <strong className="text-lg">{mode.title}</strong>
            <span className="muted text-sm">{mode.blurb}</span>
          </Link>
        ))}
      </section>

      <section className="card-surface rounded-[1.4rem] p-5 md:p-7">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Flashcards preview</h2>
          <Link to="/flashcards" className="btn btn-primary no-underline">
            Study this set
          </Link>
        </div>
        {current ? (
          <>
            <FlipCard
              card={current}
              flipped={flipped}
              frontFace={flashcardOptions.frontFace}
              showPinyin={flashcardOptions.showPinyin}
              audioEnabled={flashcardOptions.audioEnabled}
              onFlip={() => setFlipped((value) => !value)}
            />
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setFlipped(false)
                  setIndex((value) => (value - 1 + cards.length) % cards.length)
                }}
              >
                Previous
              </button>
              <span className="muted text-sm">
                {Math.min(index + 1, cards.length)} / {cards.length}
              </span>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setFlipped(false)
                  setIndex((value) => (value + 1) % cards.length)
                }}
              >
                Next
              </button>
              <NotNowButton
                onClick={() => {
                  snoozeCard(current.id)
                  setFlipped(false)
                }}
              />
            </div>
          </>
        ) : (
          <p className="muted">No cards in this filter yet.</p>
        )}
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-2xl font-bold">Terms in this set</h2>
          <span className="muted text-sm">{cards.length} shown</span>
        </div>
        <div className="mb-4">
          <KnowWordControls cards={cards} selectedIds={selectedIds} onSelectedIdsChange={setSelectedIds} />
        </div>
        <TermList
          cards={cards}
          selectedIds={selectedIds}
          onToggleSelected={(id) =>
            setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
          }
        />
      </section>

      <SnoozedList cards={snoozed} />
    </div>
  )
}
