import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AudioButtons } from '../components/AudioButtons'
import { Modal, ToggleRow } from '../components/Modal'
import { StudyPrompt } from '../components/StudyPrompt'
import { useProgress } from '../context/ProgressContext'
import {
  choiceLabel,
  expectedAnswer,
  matchesWrittenAnswer,
  promptFor,
  recallHint,
} from '../lib/answers'
import { filterCards, flashcards } from '../lib/cards'
import { hanziPromptClass } from '../lib/hanzi'
import { buildChoices } from '../lib/distractors'
import { shuffle } from '../lib/shuffle'
import {
  applyReview,
  isDue,
  nextDueAt,
  selectLearnQueue,
  tierLabel,
} from '../lib/srs'
import type { DeckFilter, Flashcard, ReviewTier, StudyDirection } from '../types'

const ROUND_SIZE = 7

type QuestionKind = 'choice' | 'written'

interface Feedback {
  correct: boolean
  card: Flashcard
  given: string
  hinted: boolean
}

function formatDue(dueAt: number | null): string {
  if (dueAt === null) return 'No upcoming reviews'
  if (dueAt <= Date.now()) return 'Due now'
  return new Date(dueAt).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function LearnPage({ filter }: { filter: DeckFilter }) {
  const {
    starred,
    learnOptions,
    setLearnOptions,
    getReview,
    applyCardReview,
    resetReviews,
  } = useProgress()

  const pool = useMemo(() => {
    let cards = filterCards(flashcards, filter, starred)
    if (learnOptions.starredOnly) cards = cards.filter((card) => starred.includes(card.id))
    return cards
  }, [filter, starred, learnOptions.starredOnly])

  const [queue, setQueue] = useState<Flashcard[]>([])
  const [roundCards, setRoundCards] = useState<Flashcard[]>([])
  const [current, setCurrent] = useState<Flashcard | null>(null)
  const [kind, setKind] = useState<QuestionKind>('choice')
  const [questionDirection, setQuestionDirection] = useState<StudyDirection>('zh-en')
  const [choices, setChoices] = useState<Flashcard[]>([])
  const [typed, setTyped] = useState('')
  const [hintOpen, setHintOpen] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [checkpoint, setCheckpoint] = useState(false)
  const [complete, setComplete] = useState(false)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [roundPromoted, setRoundPromoted] = useState(0)
  const [roundReviewed, setRoundReviewed] = useState(0)
  const [sessionReady, setSessionReady] = useState(false)
  const [retryIds, setRetryIds] = useState<string[]>([])
  const [scheduleEpoch, setScheduleEpoch] = useState(0)

  const writtenEnabled = learnOptions.written || !learnOptions.multipleChoice
  const dueReviews = pool.filter((card) => {
    const review = getReview(card.id)
    return review.tier !== 'new' && isDue(review, new Date())
  })
  const newCount = pool.filter((card) => getReview(card.id).tier === 'new').length
  const queuedCount = dueReviews.length + newCount

  const needsWrittenRecall = (tier: ReviewTier, cardId: string): boolean => {
    if (!writtenEnabled) return false
    if (tier === 'strong') return true
    if (tier === 'daily3' && !getReview(cardId).hadWrittenEnZh) return true
    return false
  }

  const directionForCard = (card: Flashcard): StudyDirection => {
    const review = getReview(card.id)
    if (needsWrittenRecall(review.tier, card.id)) return 'en-zh'
    if (learnOptions.direction === 'en-zh') return 'en-zh'
    return review.tier === 'new' ? 'zh-en' : 'en-zh'
  }

  const present = (card: Flashcard | null, sourcePool: Flashcard[]) => {
    setCurrent(card)
    setTyped('')
    setHintOpen(false)
    setFeedback(null)
    if (!card) return
    const review = getReview(card.id)
    const direction = directionForCard(card)
    const choiceEnabled = learnOptions.multipleChoice || !learnOptions.written
    const forceWritten = needsWrittenRecall(review.tier, card.id)
    const useWritten = forceWritten || (writtenEnabled && (!choiceEnabled || review.tier !== 'new'))
    const nextKind: QuestionKind = useWritten ? 'written' : 'choice'
    setQuestionDirection(direction)
    setKind(nextKind)
    if (nextKind === 'choice') {
      setChoices(buildChoices(card, sourcePool, direction))
    }
  }

  const startRound = (cards: Flashcard[]) => {
    const queued = selectLearnQueue(cards, (id) => getReview(id), new Date())
    const dueCards = queued.filter((card) => getReview(card.id).tier !== 'new')
    const newCards = shuffle(queued.filter((card) => getReview(card.id).tier === 'new'))
    const nextQueue = [...dueCards, ...newCards]
    if (nextQueue.length === 0) {
      setComplete(true)
      setCheckpoint(false)
      setCurrent(null)
      return
    }
    const next = nextQueue.slice(0, ROUND_SIZE)
    setRoundCards(next)
    setQueue(next)
    setCheckpoint(false)
    setComplete(false)
    setRoundPromoted(0)
    setRoundReviewed(0)
    setFeedback(null)
    setTyped('')
    present(next[0] ?? null, cards)
  }

  useEffect(() => {
    if (pool.length === 0) return
    startRound(pool)
    setSessionReady(true)
    // Intentionally start when the filtered pool or options change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, learnOptions.direction, learnOptions.multipleChoice, learnOptions.written, scheduleEpoch])

  const finishOrAdvance = (card: Flashcard, feedbackState: Feedback, override = false) => {
    const practiceOnly = retryIds.includes(card.id)
    const hinted = override || feedbackState.hinted
    const correct = feedbackState.correct || override
    const previous = getReview(card.id)
    const writtenEnZh = kind === 'written' && questionDirection === 'en-zh'
    const input = {
      correct,
      hinted,
      writtenEnZh,
      source: 'learn' as const,
      practiceOnly,
    }
    const now = new Date()
    const nextReview = applyReview(previous, input, {
      writtenEnabled,
      now,
    })
    applyCardReview(card.id, input, { writtenEnabled, now })
    setRoundReviewed((value) => value + 1)
    if (nextReview.tier !== previous.tier && nextReview.lastPromotedOn === nextReview.lastCountedOn) {
      setRoundPromoted((value) => value + 1)
    }

    if (!correct) {
      setRetryIds((prev) => (prev.includes(card.id) ? prev : [...prev, card.id]))
      const rest = [...queue.filter((item) => item.id !== card.id), card]
      setQueue(rest)
      present(rest[0] ?? null, pool)
      return
    }

    const rest = queue.filter((item) => item.id !== card.id)
    setQueue(rest)
    if (rest.length === 0) {
      setCheckpoint(true)
      setCurrent(null)
      return
    }
    present(rest[0] ?? null, pool)
  }

  const submitChoice = (choice: Flashcard) => {
    if (!current || feedback) return
    const correct = choice.id === current.id
    setFeedback({
      correct,
      card: current,
      given: choiceLabel(choice, questionDirection),
      hinted: false,
    })
  }

  const submitWritten = () => {
    if (!current || feedback) return
    const correct = matchesWrittenAnswer(typed, current, questionDirection)
    setFeedback({ correct, card: current, given: typed, hinted: hintOpen })
  }

  const continueAfterFeedback = (override = false) => {
    if (!feedback) return
    finishOrAdvance(feedback.card, feedback, override)
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (optionsOpen || checkpoint || complete) return
      if (feedback) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          continueAfterFeedback()
        }
        return
      }
      if (kind === 'choice' && ['1', '2', '3', '4'].includes(event.key)) {
        const choice = choices[Number(event.key) - 1]
        if (choice) submitChoice(choice)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (pool.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p>No cards available for Learn with the current filters.</p>
        <Link to="/" className="btn btn-primary mt-5 inline-flex no-underline">
          Back to set
        </Link>
      </div>
    )
  }

  if (complete) {
    const upcoming = nextDueAt(pool, (id) => getReview(id))
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-3xl font-black">You're caught up</h1>
        <p className="muted mt-3">
          No due or new cards in this filter right now. Next review: {formatDue(upcoming)}.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/flashcards" className="btn btn-primary no-underline">
            Practice with Flashcards
          </Link>
          <Link to="/" className="btn btn-ghost no-underline">
            Back to set
          </Link>
        </div>
      </div>
    )
  }

  if (checkpoint) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-3xl font-black">Round checkpoint</h1>
        <p className="mt-4 text-lg">
          {roundReviewed} reviewed · {roundPromoted} promoted · {roundCards.length} cards this round
        </p>
        <p className="muted mt-2">
          Due cards come first. A card only moves up when you recall it on the day it is due.
        </p>
        <button type="button" className="btn btn-primary mt-6" onClick={() => startRound(pool)}>
          Continue
        </button>
      </div>
    )
  }

  return (
    <div className="page-main mx-auto flex max-w-3xl flex-col gap-5 px-4 py-6">
      <div className="flex items-center justify-between gap-3">
        <Link to="/" className="muted no-underline">
          ← Set overview
        </Link>
        <button type="button" className="btn btn-ghost" onClick={() => setOptionsOpen(true)}>
          Options
        </button>
      </div>

      <div className="learn-progress">
        <div className="mb-2 flex justify-between gap-3 text-sm">
          <span className="muted">Learn queue</span>
          <span className="tabular-nums">
            {dueReviews.length} due · {newCount} new
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-2)]">
          <div
            className="h-full bg-[#4255ff]"
            style={{
              width: `${pool.length ? ((pool.length - queuedCount) / pool.length) * 100 : 0}%`,
            }}
          />
        </div>
      </div>

      {current && sessionReady ? (
        <section className="card-surface study-card rounded-[1.4rem]">
          <StudyPrompt
            eyebrow={
              retryIds.includes(current.id)
                ? `Retry · ${tierLabel(getReview(current.id).tier)}`
                : kind === 'written' && questionDirection === 'en-zh'
                  ? `Write in Mandarin · ${tierLabel(getReview(current.id).tier)}`
                  : `${kind === 'choice' ? 'Multiple choice' : 'Written'} · ${tierLabel(getReview(current.id).tier)}`
            }
            text={promptFor(current, questionDirection)}
            pinyin={questionDirection === 'zh-en' ? current.pinyin : undefined}
            cardId={current.id}
            hanzi={current.hanzi}
            showAudio={questionDirection === 'zh-en'}
            isHanzi={questionDirection === 'zh-en'}
            extra={
              kind === 'written' && questionDirection === 'en-zh' && !feedback ? (
                <div className="recall-hint">
                  <button
                    type="button"
                    className="hint-toggle"
                    onClick={() => setHintOpen((value) => !value)}
                  >
                    {hintOpen ? 'Hide hint' : 'Need a hint?'}
                  </button>
                  {hintOpen ? <p className="muted mt-2 text-sm">{recallHint(current)}</p> : null}
                </div>
              ) : null
            }
          />

          {kind === 'choice' ? (
            <div className="mt-6 grid gap-3">
              {choices.map((choice, index) => {
                const selected = feedback?.given === choiceLabel(choice, questionDirection)
                const isCorrect = choice.id === current.id
                const className = feedback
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
                    onClick={() => submitChoice(choice)}
                    disabled={Boolean(feedback)}
                  >
                    <span className="muted mr-2">{index + 1}</span>
                    {choiceLabel(choice, questionDirection)}
                  </button>
                )
              })}
              {!feedback ? (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() =>
                    setFeedback({ correct: false, card: current, given: "Don't know", hinted: false })
                  }
                >
                  Don't know?
                </button>
              ) : null}
            </div>
          ) : (
            <form
              className="mt-6"
              onSubmit={(event) => {
                event.preventDefault()
                submitWritten()
              }}
            >
              <input
                type="text"
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                placeholder={
                  questionDirection === 'zh-en' ? 'Type the English meaning' : 'Type Hanzi or Pinyin'
                }
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                disabled={Boolean(feedback)}
                autoFocus
              />
              {!feedback ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="submit" className="btn btn-primary">
                    Check
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() =>
                      setFeedback({ correct: false, card: current, given: "Don't know", hinted: false })
                    }
                  >
                    Don't know?
                  </button>
                </div>
              ) : null}
            </form>
          )}

          {feedback ? (
            <div className="mt-5 rounded-2xl p-4" style={{ background: 'var(--bg)' }}>
              <p className="font-bold" style={{ color: feedback.correct ? 'var(--know)' : 'var(--danger)' }}>
                {feedback.correct ? (feedback.hinted ? 'Correct with hint' : 'Correct') : 'Not quite'}
              </p>
              {!feedback.correct ? (
                <p className="mt-2">
                  Answer: <strong>{expectedAnswer(feedback.card, questionDirection)}</strong>
                </p>
              ) : null}
              <div className="feedback-reveal mt-3">
                <p className={`hanzi hanzi-prompt ${hanziPromptClass(feedback.card.hanzi)}`}>
                  {feedback.card.hanzi}
                </p>
                <p className="pinyin prompt-pinyin">{feedback.card.pinyin}</p>
              </div>
              <div className="mt-3">
                <AudioButtons cardId={feedback.card.id} hanzi={feedback.card.hanzi} />
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary" onClick={() => continueAfterFeedback()}>
                  Continue
                </button>
                {!feedback.correct && kind === 'written' ? (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => continueAfterFeedback(true)}
                  >
                    Override: I was right
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </section>
      ) : (
        <p className="muted">Preparing your next round…</p>
      )}

      <p className="muted text-sm">
        Overdue and due cards are served first, then new cards. Hinted answers and same-session retries
        keep the current tier.
      </p>

      {optionsOpen ? (
        <Modal title="Learn options" onClose={() => setOptionsOpen(false)}>
          <label className="mb-3 block">
            Study direction
            <select
              className="mt-2"
              value={learnOptions.direction}
              onChange={(event) =>
                setLearnOptions({ direction: event.target.value as StudyDirection })
              }
            >
              <option value="zh-en">Mandarin → English, then write Mandarin</option>
              <option value="en-zh">English → Mandarin / Pinyin</option>
            </select>
          </label>
          <ToggleRow
            label="Multiple choice"
            checked={learnOptions.multipleChoice}
            onChange={(multipleChoice) =>
              setLearnOptions({
                multipleChoice,
                written: multipleChoice ? learnOptions.written : true,
              })
            }
          />
          <ToggleRow
            label="Written"
            checked={learnOptions.written}
            onChange={(written) =>
              setLearnOptions({
                written,
                multipleChoice: written ? learnOptions.multipleChoice : true,
              })
            }
          />
          <ToggleRow
            label="Study starred only"
            checked={learnOptions.starredOnly}
            onChange={(starredOnly) => setLearnOptions({ starredOnly })}
          />
          <button
            type="button"
            className="btn btn-ghost mt-3"
            onClick={() => {
              resetReviews()
              setRetryIds([])
              setScheduleEpoch((value) => value + 1)
              setOptionsOpen(false)
            }}
          >
            Reset review schedule
          </button>
        </Modal>
      ) : null}
    </div>
  )
}
