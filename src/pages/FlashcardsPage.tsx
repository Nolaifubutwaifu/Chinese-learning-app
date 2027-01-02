import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { FlipCard } from '../components/FlipCard'
import { StarIcon } from '../components/Icons'
import { Modal, ToggleRow } from '../components/Modal'
import { NotNowButton } from '../components/NotNowButton'
import { ProgressRing } from '../components/ProgressRing'
import { useProgress } from '../context/ProgressContext'
import { filterCards, flashcards } from '../lib/cards'
import { withoutSnoozed } from '../lib/snooze'
import { playCardAudio } from '../lib/speech'
import { shuffle } from '../lib/shuffle'
import { isDue, isNewCard } from '../lib/srs'
import type { CardProgress, DeckFilter, Flashcard, FrontFace } from '../types'

interface SortAction {
  id: string
  result: 'know' | 'still'
  previous: CardProgress | undefined
}

export function FlashcardsPage({ filter }: { filter: DeckFilter }) {
  const {
    starred,
    flashcardOptions,
    setFlashcardOptions,
    toggleStar,
    isStarred,
    getReview,
    applyCardReview,
    restoreReview,
    reviews,
    snoozedUntil,
    snoozeCard,
  } = useProgress()

  const starredKey = flashcardOptions.starredOnly || filter.kind === 'starred' ? starred.join('|') : ''
  const filteredCards = useMemo(() => {
    let cards = filterCards(flashcards, filter, starred)
    if (flashcardOptions.starredOnly) cards = cards.filter((card) => starred.includes(card.id))
    return cards
    // starredKey keeps the deck stable when starring during a round.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, starredKey, flashcardOptions.starredOnly])
  const baseCards = useMemo(
    () => withoutSnoozed(filteredCards, snoozedUntil),
    [filteredCards, snoozedUntil],
  )

  const [order, setOrder] = useState<Flashcard[]>(baseCards)
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [know, setKnow] = useState<string[]>([])
  const [still, setStill] = useState<string[]>([])
  const [history, setHistory] = useState<SortAction[]>([])
  const [roundDone, setRoundDone] = useState(false)
  const [practiceStill, setPracticeStill] = useState(false)
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const startX = useRef(0)
  const moved = useRef(false)

  const deck = practiceStill ? order.filter((card) => still.includes(card.id) || !know.includes(card.id)) : order
  const current = deck[index]

  const restart = useCallback(
    (cards: Flashcard[], shuffled = flashcardOptions.shuffle) => {
      setOrder(shuffled ? shuffle(cards) : cards)
      setIndex(0)
      setFlipped(false)
      setKnow([])
      setStill([])
      setHistory([])
      setRoundDone(false)
      setPracticeStill(false)
      setDragX(0)
    },
    [flashcardOptions.shuffle],
  )

  useEffect(() => {
    restart(withoutSnoozed(filteredCards, snoozedUntil))
    // Restart when the filtered deck changes. Mid-round snoozes remove the card locally.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredCards, restart])

  useEffect(() => {
    if (!flashcardOptions.autoPlay || flashcardOptions.trackProgress || !current || roundDone) return
    const flipTimer = window.setTimeout(() => setFlipped(true), 1400)
    const nextTimer = window.setTimeout(() => {
      setFlipped(false)
      setIndex((value) => (value + 1) % Math.max(deck.length, 1))
    }, 3200)
    return () => {
      window.clearTimeout(flipTimer)
      window.clearTimeout(nextTimer)
    }
  }, [flashcardOptions.autoPlay, flashcardOptions.trackProgress, current, deck.length, roundDone, index])

  const go = useCallback(
    (delta: number) => {
      if (deck.length === 0) return
      setFlipped(false)
      setIndex((value) => (value + delta + deck.length) % deck.length)
    },
    [deck.length],
  )

  const sortCard = useCallback(
    (result: 'know' | 'still') => {
      if (!current || roundDone) return
      const previous = reviews[current.id]
        ? {
            pinyin: { ...getReview(current.id).pinyin },
            characters: { ...getReview(current.id).characters },
          }
        : undefined
      setHistory((prev) => [...prev, { id: current.id, result, previous }])
      const nextKnow =
        result === 'know'
          ? [...know.filter((id) => id !== current.id), current.id]
          : know.filter((id) => id !== current.id)
      const nextStill =
        result === 'still'
          ? [...still.filter((id) => id !== current.id), current.id]
          : still.filter((id) => id !== current.id)
      setKnow(nextKnow)
      setStill(nextStill)
      const review = getReview(current.id).pinyin
      const now = new Date()
      if (isNewCard(review) || isDue(review, now)) {
        applyCardReview(
          current.id,
          { correct: result === 'know', source: 'flashcards', track: 'pinyin' },
          { writtenEnabled: false, now },
        )
      }
      if (nextKnow.length + nextStill.length >= deck.length) {
        setRoundDone(true)
        return
      }
      setFlipped(false)
      setIndex((value) => Math.min(value + 1, deck.length - 1))
    },
    [applyCardReview, current, deck, getReview, know, reviews, roundDone, still],
  )

  const snoozeCurrent = useCallback(() => {
    if (!current || roundDone) return
    snoozeCard(current.id)
    const nextOrder = order.filter((card) => card.id !== current.id)
    const nextKnow = know.filter((id) => id !== current.id)
    const nextStill = still.filter((id) => id !== current.id)
    setOrder(nextOrder)
    setKnow(nextKnow)
    setStill(nextStill)
    setFlipped(false)
    setDragX(0)
    if (nextOrder.length === 0) {
      setRoundDone(flashcardOptions.trackProgress && nextKnow.length + nextStill.length > 0)
      setIndex(0)
      return
    }
    if (flashcardOptions.trackProgress && nextKnow.length + nextStill.length >= nextOrder.length) {
      setRoundDone(true)
      return
    }
    setIndex((value) => Math.min(value, nextOrder.length - 1))
  }, [
    current,
    flashcardOptions.trackProgress,
    know,
    order,
    roundDone,
    snoozeCard,
    still,
  ])

  const undo = useCallback(() => {
    const last = history[history.length - 1]
    if (!last) return
    setHistory((prev) => prev.slice(0, -1))
    setKnow((prev) => prev.filter((id) => id !== last.id))
    setStill((prev) => prev.filter((id) => id !== last.id))
    restoreReview(last.id, last.previous)
    setRoundDone(false)
    const restoredIndex = deck.findIndex((card) => card.id === last.id)
    setIndex(restoredIndex >= 0 ? restoredIndex : Math.max(index - 1, 0))
    setFlipped(false)
  }, [deck, history, index, restoreReview])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (event.key === ' ' || event.code === 'Space') {
        event.preventDefault()
        setFlipped((value) => !value)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        if (flashcardOptions.trackProgress) sortCard('know')
        else go(1)
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        if (flashcardOptions.trackProgress) sortCard('still')
        else go(-1)
      } else if (event.key.toLowerCase() === 's' && current) {
        toggleStar(current.id)
      } else if (event.key.toLowerCase() === 'a' && current && flashcardOptions.audioEnabled) {
        playCardAudio(current.id, current.hanzi, 1)
      } else if (event.key.toLowerCase() === 'z') {
        undo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [current, flashcardOptions.audioEnabled, flashcardOptions.trackProgress, go, sortCard, toggleStar, undo])

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    startX.current = event.clientX
    moved.current = false
    setDragging(true)
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    const dx = event.clientX - startX.current
    if (Math.abs(dx) > 6) moved.current = true
    setDragX(dx)
  }

  const onPointerUp = () => {
    if (!dragging) return
    setDragging(false)
    if (Math.abs(dragX) > 90) {
      if (flashcardOptions.trackProgress) sortCard(dragX > 0 ? 'know' : 'still')
      else go(dragX > 0 ? 1 : -1)
    } else if (!moved.current) {
      setFlipped((value) => !value)
    }
    setDragX(0)
  }

  const stillCards = flashcards.filter((card) => still.includes(card.id))

  if (filteredCards.length === 0 || (baseCards.length === 0 && order.length === 0 && !roundDone)) {
    return (
      <EmptyMode message="No cards available for Flashcards with the current filters." />
    )
  }

  if (roundDone && flashcardOptions.trackProgress) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center">
        <div className="relative mx-auto mb-6 grid h-[120px] w-[120px] place-items-center">
          <ProgressRing value={know.length} total={know.length + still.length} />
          <strong className="absolute text-xl">
            {know.length}/{know.length + still.length}
          </strong>
        </div>
        <h1 className="text-3xl font-black">Round complete</h1>
        <p className="muted mt-2">
          {know.length} Know · {still.length} Still learning
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {stillCards.length > 0 ? (
            <button
              type="button"
              className="btn btn-learn"
              onClick={() => {
                setPracticeStill(true)
                setOrder(shuffle(stillCards))
                setIndex(0)
                setFlipped(false)
                setKnow([])
                setStill([])
                setHistory([])
                setRoundDone(false)
              }}
            >
              Practice Still Learning terms
            </button>
          ) : null}
          <button type="button" className="btn btn-primary" onClick={() => restart(baseCards)}>
            Restart Flashcards
          </button>
          <Link to="/" className="btn btn-ghost no-underline">
            Back to set
          </Link>
        </div>
      </div>
    )
  }

  const tilt = dragX / 18
  const border =
    dragX > 40 ? 'var(--know)' : dragX < -40 ? 'var(--learn)' : 'transparent'

  return (
    <div className="page-main mx-auto flex max-w-3xl flex-col gap-5 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/" className="muted no-underline">
          ← Set overview
        </Link>
        <div className="flex items-center gap-2">
          <span className="muted text-sm">
            {Math.min(index + 1, deck.length)} / {deck.length}
          </span>
          <button type="button" className="btn btn-ghost" onClick={() => setOptionsOpen(true)}>
            Options
          </button>
        </div>
      </div>

      {flashcardOptions.trackProgress ? (
        <div className="flex justify-center gap-4 text-sm font-bold">
          <span style={{ color: 'var(--learn)' }}>Still learning {still.length}</span>
          <span style={{ color: 'var(--know)' }}>Know {know.length}</span>
        </div>
      ) : null}
      {flashcardOptions.trackProgress && current && !isNewCard(getReview(current.id).pinyin) && !isDue(getReview(current.id).pinyin, new Date()) ? (
        <p className="muted text-center text-sm">This card is not due yet. Sorting it here will not change the review schedule.</p>
      ) : null}

      {current ? (
        <div
          className={`swipe-card ${dragging ? 'dragging' : ''}`}
          style={{
            transform: `translateX(${dragX}px) rotate(${tilt}deg)`,
            outline: `3px solid ${border}`,
            borderRadius: '1.4rem',
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <FlipCard
            card={current}
            flipped={flipped}
            frontFace={flashcardOptions.frontFace}
            showPinyin={flashcardOptions.showPinyin}
            audioEnabled={flashcardOptions.audioEnabled}
            onFlip={() => undefined}
          />
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-center gap-3">
        {flashcardOptions.trackProgress ? (
          <>
            <button type="button" className="btn btn-learn" onClick={() => sortCard('still')}>
              Still learning
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setFlipped((value) => !value)}>
              Flip
            </button>
            <button type="button" className="btn btn-know" onClick={() => sortCard('know')}>
              Know
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-ghost" onClick={() => go(-1)}>
              Previous
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setFlipped((value) => !value)}>
              Flip
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => go(1)}>
              Next
            </button>
          </>
        )}
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => current && toggleStar(current.id)}
        >
          <StarIcon filled={current ? isStarred(current.id) : false} />
        </button>
        <NotNowButton onClick={snoozeCurrent} disabled={!current} />
        <button type="button" className="btn btn-ghost" onClick={undo} disabled={history.length === 0}>
          Undo
        </button>
      </div>

      <p className="muted text-center text-sm">
        Shortcuts: Space flip · ← Still learning / previous · → Know / next · S star · A audio · Z undo
      </p>

      {optionsOpen ? (
        <Modal title="Flashcards options" onClose={() => setOptionsOpen(false)}>
          <label className="mb-3 block">
            Front of card
            <select
              className="mt-2"
              value={flashcardOptions.frontFace}
              onChange={(event) =>
                setFlashcardOptions({ frontFace: event.target.value as FrontFace })
              }
            >
              <option value="hanzi-pinyin">Hanzi + Pinyin</option>
              <option value="hanzi">Hanzi only</option>
              <option value="english">English</option>
            </select>
          </label>
          <ToggleRow
            label="Show Pinyin"
            checked={flashcardOptions.showPinyin}
            onChange={(showPinyin) => setFlashcardOptions({ showPinyin })}
          />
          <ToggleRow
            label="Shuffle"
            checked={flashcardOptions.shuffle}
            onChange={(shuffleOn) => {
              setFlashcardOptions({ shuffle: shuffleOn })
              restart(baseCards, shuffleOn)
            }}
          />
          <ToggleRow
            label="Auto-play"
            checked={flashcardOptions.autoPlay}
            onChange={(autoPlay) => setFlashcardOptions({ autoPlay })}
          />
          <ToggleRow
            label="Study starred only"
            checked={flashcardOptions.starredOnly}
            onChange={(starredOnly) => setFlashcardOptions({ starredOnly })}
          />
          <ToggleRow
            label="Track progress (sorting)"
            checked={flashcardOptions.trackProgress}
            onChange={(trackProgress) => setFlashcardOptions({ trackProgress })}
          />
          <ToggleRow
            label="Audio playback"
            checked={flashcardOptions.audioEnabled}
            onChange={(audioEnabled) => setFlashcardOptions({ audioEnabled })}
          />
        </Modal>
      ) : null}
    </div>
  )
}

function EmptyMode({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <p className="text-lg">{message}</p>
      <Link to="/" className="btn btn-primary mt-5 inline-flex no-underline">
        Back to set
      </Link>
    </div>
  )
}
