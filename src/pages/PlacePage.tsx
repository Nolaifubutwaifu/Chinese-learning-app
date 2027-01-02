import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { StudyPrompt } from '../components/StudyPrompt'
import { useProgress } from '../context/ProgressContext'
import { choiceLabel } from '../lib/answers'
import { filterCards, flashcards } from '../lib/cards'
import { buildChoices } from '../lib/distractors'
import { PLACEMENT_ROUND_SIZE } from '../lib/knownProgress'
import { shuffle } from '../lib/shuffle'
import { withoutSnoozed } from '../lib/snooze'
import { isNewCard } from '../lib/srs'
import type { DeckFilter, Flashcard } from '../types'

export function PlacePage({ filter }: { filter: DeckFilter }) {
  const { starred, snoozedUntil, getReview, markKnown } = useProgress()
  const pool = useMemo(() => {
    const cards = withoutSnoozed(filterCards(flashcards, filter, starred), snoozedUntil)
    return cards.filter((card) => isNewCard(getReview(card.id).pinyin))
  }, [filter, starred, snoozedUntil, getReview])
  const [round] = useState(() => shuffle(pool).slice(0, Math.min(PLACEMENT_ROUND_SIZE, pool.length)))
  const [index, setIndex] = useState(0)
  const [knownIds, setKnownIds] = useState<string[]>([])
  const [picked, setPicked] = useState<string | null>(null)
  const current = round[index]
  const choices = useMemo(
    () => (current ? buildChoices(current, pool.length >= 4 ? pool : flashcards, 'zh-en') : []),
    [current, pool],
  )
  const finished = index >= round.length

  const answer = (choice: Flashcard) => {
    if (!current || picked) return
    setPicked(choice.id)
    if (choice.id === current.id) {
      setKnownIds((prev) => (prev.includes(current.id) ? prev : [...prev, current.id]))
    }
  }

  const next = () => {
    const nextKnown =
      current && picked === current.id && !knownIds.includes(current.id)
        ? [...knownIds, current.id]
        : knownIds
    if (index + 1 >= round.length) {
      markKnown(nextKnown, 'known')
      setKnownIds(nextKnown)
    }
    setPicked(null)
    setIndex((value) => value + 1)
  }

  if (round.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-3xl font-black">Placement round</h1>
        <p className="muted mt-3">No new words are available in this filter.</p>
        <Link to="/" className="btn btn-primary mt-5 inline-flex no-underline">
          Back to set
        </Link>
      </div>
    )
  }

  if (finished) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-3xl font-black">Placement saved</h1>
        <p className="muted mt-3">
          {knownIds.length} word{knownIds.length === 1 ? '' : 's'} marked Known. The rest stay New.
        </p>
        <Link to="/" className="btn btn-primary mt-5 inline-flex no-underline">
          Back to set
        </Link>
      </div>
    )
  }

  return (
    <div className="page-main mx-auto flex max-w-3xl flex-col gap-5 px-4 py-6">
      <Link to="/" className="muted no-underline">
        ← Set overview
      </Link>
      <div>
        <h1 className="text-3xl font-black">Placement round</h1>
        <p className="muted mt-2">
          {index + 1} / {round.length}. A correct answer marks the word Known. A miss leaves it New.
        </p>
      </div>
      {current ? (
        <section className="card-surface study-card rounded-[1.4rem]">
          <StudyPrompt
            eyebrow="Multiple choice · Placement"
            text={current.hanzi}
            pinyin={current.pinyin}
            cardId={current.id}
            hanzi={current.hanzi}
            showAudio
            isHanzi
          />
          <div className="mt-6 grid gap-3">
            {choices.map((choice, choiceIndex) => {
              const selected = picked === choice.id
              const isCorrect = choice.id === current.id
              const className = picked
                ? isCorrect
                  ? 'choice correct'
                  : selected
                    ? 'choice wrong'
                    : 'choice'
                : 'choice'
              return (
                <button
                  key={choice.id}
                  type="button"
                  className={className}
                  onClick={() => answer(choice)}
                  disabled={Boolean(picked)}
                >
                  <span className="muted mr-2">{choiceIndex + 1}</span>
                  {choiceLabel(choice, 'zh-en')}
                </button>
              )
            })}
          </div>
          {picked ? (
            <button type="button" className="btn btn-primary mt-4" onClick={next}>
              Continue
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}
