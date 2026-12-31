import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AudioButtons } from '../components/AudioButtons'
import { Modal, ToggleRow } from '../components/Modal'
import { NotNowButton } from '../components/NotNowButton'
import { StudyPrompt } from '../components/StudyPrompt'
import { useProgress } from '../context/ProgressContext'
import {
  choiceLabel,
  expectedAnswer,
  matchesCharacterRecognition,
  matchesHanziOnly,
  matchesWrittenAnswer,
  promptFor,
  recallHint,
} from '../lib/answers'
import { filterCards, flashcards } from '../lib/cards'
import { withoutSnoozed } from '../lib/snooze'
import { hanziPromptClass } from '../lib/hanzi'
import { buildChoices } from '../lib/distractors'
import { shuffle } from '../lib/shuffle'
import {
  applyCardProgress,
  characterTierLabel,
  isCharacterDue,
  isDue,
  nextCharacterExercise,
  nextDueAt,
  selectLearnQueue,
  tierLabel,
} from '../lib/srs'
import type {
  CharacterExercise,
  DeckFilter,
  Flashcard,
  ReviewTier,
  ReviewTrack,
  StudyDirection,
} from '../types'

const ROUND_SIZE = 7

type QuestionKind = 'choice' | 'written'

interface LearnItem {
  card: Flashcard
  track: ReviewTrack
}

interface Feedback {
  correct: boolean
  item: LearnItem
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

function itemKey(item: LearnItem): string {
  return `${item.card.id}:${item.track}`
}

export function LearnPage({ filter }: { filter: DeckFilter }) {
  const {
    starred,
    learnOptions,
    setLearnOptions,
    getReview,
    applyCardReview,
    resetReviews,
    snoozedUntil,
    snoozeCard,
  } = useProgress()

  const filteredPool = useMemo(() => {
    let cards = filterCards(flashcards, filter, starred)
    if (learnOptions.starredOnly) cards = cards.filter((card) => starred.includes(card.id))
    return cards
  }, [filter, starred, learnOptions.starredOnly])

  const pool = useMemo(
    () => withoutSnoozed(filteredPool, snoozedUntil),
    [filteredPool, snoozedUntil],
  )

  const [queue, setQueue] = useState<LearnItem[]>([])
  const [roundCards, setRoundCards] = useState<LearnItem[]>([])
  const [current, setCurrent] = useState<LearnItem | null>(null)
  const [kind, setKind] = useState<QuestionKind>('choice')
  const [questionDirection, setQuestionDirection] = useState<StudyDirection>('zh-en')
  const [characterExercise, setCharacterExercise] = useState<CharacterExercise>('recognition')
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
  const now = new Date()
  const pinyinDue = pool.filter((card) => {
    const review = getReview(card.id).pinyin
    return review.tier !== 'new' && isDue(review, now)
  }).length
  const characterDue = pool.filter((card) => isCharacterDue(getReview(card.id).characters, now)).length
  const newCount = pool.filter((card) => getReview(card.id).pinyin.tier === 'new').length
  const queuedCount = pinyinDue + characterDue + newCount

  const needsWrittenRecall = (tier: ReviewTier, cardId: string): boolean => {
    if (!writtenEnabled) return false
    if (tier === 'strong') return true
    if (tier === 'daily3' && !getReview(cardId).pinyin.hadWrittenEnZh) return true
    return false
  }

  const directionForCard = (card: Flashcard): StudyDirection => {
    const review = getReview(card.id).pinyin
    if (needsWrittenRecall(review.tier, card.id)) return 'en-zh'
    if (learnOptions.direction === 'en-zh') return 'en-zh'
    return review.tier === 'new' ? 'zh-en' : 'en-zh'
  }

  const present = (item: LearnItem | null, sourcePool: Flashcard[]) => {
    setCurrent(item)
    setTyped('')
    setHintOpen(false)
    setFeedback(null)
    if (!item) return

    if (item.track === 'characters') {
      const exercise = nextCharacterExercise(getReview(item.card.id).characters)
      setCharacterExercise(exercise)
      setKind('written')
      setQuestionDirection(exercise === 'production' ? 'en-zh' : 'zh-en')
      return
    }

    const review = getReview(item.card.id).pinyin
    const direction = directionForCard(item.card)
    const choiceEnabled = learnOptions.multipleChoice || !learnOptions.written
    const forceWritten = needsWrittenRecall(review.tier, item.card.id)
    const useWritten = forceWritten || (writtenEnabled && (!choiceEnabled || review.tier !== 'new'))
    const nextKind: QuestionKind = useWritten ? 'written' : 'choice'
    setQuestionDirection(direction)
    setKind(nextKind)
    if (nextKind === 'choice') {
      setChoices(buildChoices(item.card, sourcePool, direction))
    }
  }

  const startRound = (cards: Flashcard[]) => {
    const queued = selectLearnQueue(cards, (id) => getReview(id), new Date())
    const dueItems = queued
      .filter((item) => item.track === 'characters' || getReview(item.id).pinyin.tier !== 'new')
      .map((item) => ({ card: cards.find((card) => card.id === item.id)!, track: item.track }))
      .filter((item) => item.card)
    const newItems = shuffle(
      queued
        .filter((item) => item.track === 'pinyin' && getReview(item.id).pinyin.tier === 'new')
        .map((item) => ({ card: cards.find((card) => card.id === item.id)!, track: item.track })),
    )
    const nextQueue = [...dueItems, ...newItems]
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
    if (filteredPool.length === 0) return
    startRound(withoutSnoozed(filteredPool, snoozedUntil))
    setSessionReady(true)
    // Restart when filters or options change. Mid-round snoozes update the queue locally.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredPool, learnOptions.direction, learnOptions.multipleChoice, learnOptions.written, scheduleEpoch])

  const finishOrAdvance = (item: LearnItem, feedbackState: Feedback, override = false) => {
    const practiceOnly = retryIds.includes(itemKey(item))
    const hinted = override || feedbackState.hinted
    const correct = feedbackState.correct || override
    const previous = getReview(item.card.id)
    const writtenEnZh = item.track === 'pinyin' && kind === 'written' && questionDirection === 'en-zh'
    const input = {
      correct,
      hinted,
      writtenEnZh,
      characterProduction: item.track === 'characters' && characterExercise === 'production',
      source: 'learn' as const,
      practiceOnly,
      track: item.track,
    }
    const reviewNow = new Date()
    const nextProgress = applyCardProgress(previous, input, {
      writtenEnabled,
      now: reviewNow,
    })
    applyCardReview(item.card.id, input, { writtenEnabled, now: reviewNow })
    setRoundReviewed((value) => value + 1)
    const previousTier = item.track === 'characters' ? previous.characters.tier : previous.pinyin.tier
    const nextTier = item.track === 'characters' ? nextProgress.characters.tier : nextProgress.pinyin.tier
    if (nextTier !== previousTier) {
      setRoundPromoted((value) => value + 1)
    }

    if (!correct) {
      setRetryIds((prev) => (prev.includes(itemKey(item)) ? prev : [...prev, itemKey(item)]))
      const rest = [...queue.filter((entry) => itemKey(entry) !== itemKey(item)), item]
      setQueue(rest)
      present(rest[0] ?? null, pool)
      return
    }

    const rest = queue.filter((entry) => itemKey(entry) !== itemKey(item))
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
    const correct = choice.id === current.card.id
    setFeedback({
      correct,
      item: current,
      given: choiceLabel(choice, questionDirection),
      hinted: false,
    })
  }

  const submitWritten = () => {
    if (!current || feedback) return
    let correct = false
    if (current.track === 'characters') {
      correct =
        characterExercise === 'production'
          ? matchesHanziOnly(typed, current.card)
          : matchesCharacterRecognition(typed, current.card)
    } else {
      correct = matchesWrittenAnswer(typed, current.card, questionDirection)
    }
    setFeedback({ correct, item: current, given: typed, hinted: hintOpen })
  }

  const continueAfterFeedback = (override = false) => {
    if (!feedback) return
    finishOrAdvance(feedback.item, feedback, override)
  }

  const snoozeCurrent = () => {
    if (!current) return
    snoozeCard(current.card.id)
    const rest = queue.filter((entry) => entry.card.id !== current.card.id)
    setQueue(rest)
    setRetryIds((prev) => prev.filter((id) => !id.startsWith(`${current.card.id}:`)))
    setFeedback(null)
    setTyped('')
    setHintOpen(false)
    if (rest.length === 0) {
      setCheckpoint(true)
      setCurrent(null)
      return
    }
    present(rest[0] ?? null, pool.filter((card) => card.id !== current.card.id))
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
          {roundReviewed} reviewed · {roundPromoted} promoted · {roundCards.length} items this round
        </p>
        <p className="muted mt-2">
          Due pinyin and character reviews come first. A track only moves up when you recall it on the day it is due.
        </p>
        <button type="button" className="btn btn-primary mt-6" onClick={() => startRound(pool)}>
          Continue
        </button>
      </div>
    )
  }

  const currentCard = current?.card
  const showingCharacter = current?.track === 'characters'
  const promptText = currentCard
    ? showingCharacter
      ? characterExercise === 'production'
        ? currentCard.english
        : currentCard.hanzi
      : promptFor(currentCard, questionDirection)
    : ''
  const expected = currentCard
    ? showingCharacter
      ? characterExercise === 'production'
        ? currentCard.hanzi
        : `${currentCard.english} · ${currentCard.pinyin}`
      : expectedAnswer(currentCard, questionDirection)
    : ''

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
            {pinyinDue} pinyin due · {characterDue} character due · {newCount} new
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-2)]">
          <div
            className="h-full bg-[#4255ff]"
            style={{
              width: `${pool.length ? ((pool.length * 2 - queuedCount) / (pool.length * 2)) * 100 : 0}%`,
            }}
          />
        </div>
      </div>

      {current && currentCard && sessionReady ? (
        <section className="card-surface study-card rounded-[1.4rem]">
          <StudyPrompt
            eyebrow={
              retryIds.includes(itemKey(current))
                ? `Retry · ${showingCharacter ? 'Characters' : 'Pinyin'}`
                : showingCharacter
                  ? `${characterExercise === 'production' ? 'Type the characters' : 'Characters · no pinyin'} · ${characterTierLabel(getReview(currentCard.id).characters.tier)}`
                  : `${kind === 'choice' ? 'Multiple choice' : 'Written'} · Pinyin · ${tierLabel(getReview(currentCard.id).pinyin.tier)}`
            }
            text={promptText}
            pinyin={!showingCharacter && questionDirection === 'zh-en' ? currentCard.pinyin : undefined}
            cardId={currentCard.id}
            hanzi={currentCard.hanzi}
            showAudio={!showingCharacter && questionDirection === 'zh-en'}
            isHanzi={showingCharacter ? characterExercise !== 'production' : questionDirection === 'zh-en'}
            extra={
              kind === 'written' && !showingCharacter && questionDirection === 'en-zh' && !feedback ? (
                <div className="recall-hint">
                  <button
                    type="button"
                    className="hint-toggle"
                    onClick={() => setHintOpen((value) => !value)}
                  >
                    {hintOpen ? 'Hide hint' : 'Need a hint?'}
                  </button>
                  {hintOpen ? <p className="muted mt-2 text-sm">{recallHint(currentCard)}</p> : null}
                </div>
              ) : showingCharacter && characterExercise === 'production' && !feedback ? (
                <div className="recall-hint">
                  <button
                    type="button"
                    className="hint-toggle"
                    onClick={() => setHintOpen((value) => !value)}
                  >
                    {hintOpen ? 'Hide hint' : 'Need a hint?'}
                  </button>
                  {hintOpen ? (
                    <p className="muted mt-2 text-sm">{currentCard.hanzi.length} character{currentCard.hanzi.length === 1 ? '' : 's'}</p>
                  ) : null}
                </div>
              ) : null
            }
          />

          {kind === 'choice' ? (
            <div className="mt-6 grid gap-3">
              {choices.map((choice, index) => {
                const selected = feedback?.given === choiceLabel(choice, questionDirection)
                const isCorrect = choice.id === currentCard.id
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
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() =>
                      setFeedback({ correct: false, item: current, given: "Don't know", hinted: false })
                    }
                  >
                    Don't know?
                  </button>
                  <NotNowButton onClick={snoozeCurrent} />
                </div>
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
                  showingCharacter
                    ? characterExercise === 'production'
                      ? 'Type the Chinese characters'
                      : 'Type the English meaning or pinyin'
                    : questionDirection === 'zh-en'
                      ? 'Type the English meaning'
                      : 'Type Hanzi or Pinyin'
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
                      setFeedback({ correct: false, item: current, given: "Don't know", hinted: false })
                    }
                  >
                    Don't know?
                  </button>
                  <NotNowButton onClick={snoozeCurrent} />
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
                  Answer: <strong>{expected}</strong>
                </p>
              ) : null}
              <div className="feedback-reveal mt-3">
                <p className={`hanzi hanzi-prompt ${hanziPromptClass(feedback.item.card.hanzi)}`}>
                  {feedback.item.card.hanzi}
                </p>
                <p className="pinyin prompt-pinyin">{feedback.item.card.pinyin}</p>
              </div>
              <div className="mt-3">
                <AudioButtons cardId={feedback.item.card.id} hanzi={feedback.item.card.hanzi} />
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
                <NotNowButton onClick={snoozeCurrent} />
              </div>
            </div>
          ) : null}
        </section>
      ) : (
        <p className="muted">Preparing your next round…</p>
      )}

      <p className="muted text-sm">
        Due pinyin and character reviews are served first, then new cards. A miss only affects the track you just practiced.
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
