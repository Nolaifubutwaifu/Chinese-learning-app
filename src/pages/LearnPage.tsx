import { useEffect, useMemo, useRef, useState } from 'react'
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
import { countNewToday, NEW_BATCH_SIZE, normalizeDailyLearn } from '../lib/learnDay'
import { chooseLearnQuestion, missRetryKey, type QuestionKind } from '../lib/learnQuestion'
import {
  batchGraduated,
  cycleBatchQueue,
  cycleDueBatchQueue,
  itemKey,
  nextBatchStreak,
  nextDueBatch,
  nextNewBatch,
  pickPracticeItem,
  selectDueItems,
  selectPracticeItems,
  type LearnItem,
} from '../lib/learnSession'
import {
  clearLearnSession,
  filterStorageKey,
  loadLearnSession,
  saveLearnSession,
  type StoredLearnSession,
} from '../lib/learnSessionStore'
import {
  characterTierLabel,
  isCharacterDue,
  isDue,
  tierLabel,
} from '../lib/srs'
import type {
  CharacterExercise,
  DeckFilter,
  Flashcard,
  StudyDirection,
} from '../types'

type LearnPhase = 'due' | 'batch' | 'practice'

interface Feedback {
  correct: boolean
  item: LearnItem
  given: string
  hinted: boolean
}

function parseItemKey(key: string): { id: string; track: LearnItem['track'] } | null {
  const split = key.lastIndexOf(':')
  if (split <= 0) return null
  const track = key.slice(split + 1)
  if (track !== 'pinyin' && track !== 'characters') return null
  return { id: key.slice(0, split), track }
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
    dailyLearn,
    markIntroduced,
    markMissedToday,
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

  const [phase, setPhase] = useState<LearnPhase>('due')
  const [batch, setBatch] = useState<Flashcard[]>([])
  const [dueBatch, setDueBatch] = useState<LearnItem[]>([])
  const [sessionDueItems, setSessionDueItems] = useState<LearnItem[]>([])
  const [completedDueKeys, setCompletedDueKeys] = useState<string[]>([])
  const [streaks, setStreaks] = useState<Record<string, number>>({})
  const [reviewedInBatch, setReviewedInBatch] = useState<string[]>([])
  const [current, setCurrent] = useState<LearnItem | null>(null)
  const [kind, setKind] = useState<QuestionKind>('choice')
  const [questionDirection, setQuestionDirection] = useState<StudyDirection>('zh-en')
  const [characterExercise, setCharacterExercise] = useState<CharacterExercise>('recognition')
  const [choices, setChoices] = useState<Flashcard[]>([])
  const [typed, setTyped] = useState('')
  const [hintOpen, setHintOpen] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [sessionReady, setSessionReady] = useState(false)
  const [retryIds, setRetryIds] = useState<string[]>([])
  const [missRetryKeys, setMissRetryKeys] = useState<string[]>([])
  const [currentWasRetry, setCurrentWasRetry] = useState(false)
  const [scheduleEpoch, setScheduleEpoch] = useState(0)
  const [graduatedIds, setGraduatedIds] = useState<string[]>([])
  const [caughtUp, setCaughtUp] = useState(false)
  const introducedRef = useRef<string[]>(normalizeDailyLearn(dailyLearn).introducedIds)
  const introducedDayRef = useRef(normalizeDailyLearn(dailyLearn).day)
  const missRetryRef = useRef<string[]>([])

  const writtenEnabled = learnOptions.written || !learnOptions.multipleChoice
  const now = new Date()
  const todayLearn = normalizeDailyLearn(dailyLearn, now)
  if (introducedDayRef.current !== todayLearn.day) {
    introducedDayRef.current = todayLearn.day
    introducedRef.current = todayLearn.introducedIds
  } else {
    introducedRef.current = [...new Set([...introducedRef.current, ...todayLearn.introducedIds])]
  }
  const newToday = countNewToday(pool, introducedRef.current)
  const pinyinDue = pool.filter((card) => {
    const review = getReview(card.id).pinyin
    return review.tier !== 'new' && isDue(review, now)
  }).length
  const characterDue = pool.filter((card) => isCharacterDue(getReview(card.id).characters, now)).length
  const sessionFilterKey = filterStorageKey(filter, learnOptions.starredOnly)

  const present = (item: LearnItem | null, sourcePool: Flashcard[], retryKeys = missRetryRef.current) => {
    setCurrent(item)
    setTyped('')
    setHintOpen(false)
    setFeedback(null)
    if (!item) {
      setCurrentWasRetry(false)
      return
    }

    const retry = retryKeys.includes(missRetryKey(item.card.id, item.track))
    setCurrentWasRetry(retry)
    const question = chooseLearnQuestion({
      track: item.track,
      progress: getReview(item.card.id),
      options: learnOptions,
      missRetry: retry,
    })
    setCharacterExercise(question.characterExercise)
    setQuestionDirection(question.direction)
    setKind(question.kind)
    if (question.kind === 'choice') {
      setChoices(buildChoices(item.card, sourcePool, question.direction))
    }
  }

  const startPractice = (cards: Flashcard[], previousId?: string) => {
    const today = normalizeDailyLearn(dailyLearn, new Date())
    const items = selectPracticeItems(cards, (id) => getReview(id), introducedRef.current, new Date())
    const next = pickPracticeItem(items, (id) => getReview(id), today.missedIds, previousId)
    setPhase('practice')
    setBatch([])
    setDueBatch([])
    setCaughtUp(!next)
    present(next, cards)
  }

  const startBatchOrPractice = (
    cards: Flashcard[],
    introducedIds = introducedRef.current,
    doneIds = graduatedIds,
  ) => {
    const nextBatch = nextNewBatch(
      cards.filter((card) => !doneIds.includes(card.id)),
      (id) => getReview(id),
      introducedIds,
      learnOptions.dailyNewLimit,
    )
    if (nextBatch.length === 0) {
      startPractice(cards)
      return
    }
    const freshIds = nextBatch
      .filter((card) => !introducedIds.includes(card.id))
      .map((card) => card.id)
    introducedRef.current = [...new Set([...introducedRef.current, ...freshIds])]
    markIntroduced(freshIds)
    const nextQueue = cycleBatchQueue(nextBatch, {})
    setPhase('batch')
    setBatch(nextBatch)
    setDueBatch([])
    setStreaks({})
    setReviewedInBatch([])
    setCaughtUp(false)
    present(nextQueue[0] ?? null, cards)
  }

  const startDueBatch = (
    cards: Flashcard[],
    dueItems: LearnItem[],
    doneKeys: string[],
  ) => {
    const nextBatch = nextDueBatch(dueItems, doneKeys)
    if (nextBatch.length === 0) {
      startBatchOrPractice(cards)
      return
    }
    const nextQueue = cycleDueBatchQueue(nextBatch, {})
    setPhase('due')
    setDueBatch(nextBatch)
    setBatch([])
    setStreaks({})
    setReviewedInBatch([])
    setRetryIds([])
    setCaughtUp(false)
    present(nextQueue[0] ?? null, cards)
  }

  const startSession = (cards: Flashcard[]) => {
    const dueItems = selectDueItems(cards, (id) => getReview(id), new Date())
    setRetryIds([])
    setFeedback(null)
    setTyped('')
    setGraduatedIds([])
    setSessionDueItems(dueItems)
    setCompletedDueKeys([])
    missRetryRef.current = []
    setMissRetryKeys([])
    if (dueItems.length > 0) {
      startDueBatch(cards, dueItems, [])
      return
    }
    startBatchOrPractice(cards, introducedRef.current, [])
  }

  const restoreSession = (cards: Flashcard[], saved: StoredLearnSession) => {
    const byId = new Map(cards.map((card) => [card.id, card]))
    const resolveItem = (key: string): LearnItem | null => {
      const parsed = parseItemKey(key)
      if (!parsed) return null
      const card = byId.get(parsed.id)
      return card ? { card, track: parsed.track } : null
    }
    const dueItems = saved.sessionDueKeys.map(resolveItem).filter((item): item is LearnItem => Boolean(item))
    const nextDueBatch = saved.dueBatchKeys.map(resolveItem).filter((item): item is LearnItem => Boolean(item))
    const nextBatch = saved.batchIds.map((id) => byId.get(id)).filter((card): card is Flashcard => Boolean(card))
    missRetryRef.current = saved.missRetryKeys
    setMissRetryKeys(saved.missRetryKeys)
    setRetryIds(saved.retryIds)
    setStreaks(saved.streaks)
    setReviewedInBatch(saved.reviewedInBatch)
    setGraduatedIds(saved.graduatedIds)
    setCompletedDueKeys(saved.completedDueKeys)
    setSessionDueItems(dueItems)
    setCaughtUp(saved.caughtUp)
    setPhase(saved.phase)
    setBatch(nextBatch)
    setDueBatch(nextDueBatch)
    const currentItem = saved.currentKey
      ? resolveItem(saved.currentKey) ?? (byId.get(saved.currentKey) ? { card: byId.get(saved.currentKey)!, track: 'pinyin' as const } : null)
      : null
    if (saved.caughtUp || !currentItem) {
      if (saved.phase === 'practice') startPractice(cards)
      else if (saved.phase === 'batch' && nextBatch.length > 0) {
        const queue = cycleBatchQueue(nextBatch, saved.streaks)
        present(queue[0] ?? null, cards, saved.missRetryKeys)
      } else if (dueItems.length > 0) {
        startDueBatch(cards, dueItems, saved.completedDueKeys)
      } else {
        startBatchOrPractice(cards, introducedRef.current, saved.graduatedIds)
      }
      return
    }
    present(currentItem, cards, saved.missRetryKeys)
  }

  useEffect(() => {
    if (filteredPool.length === 0) return
    const cards = withoutSnoozed(filteredPool, snoozedUntil)
    const saved = loadLearnSession()
    if (saved && saved.filterKey === sessionFilterKey && (saved.batchIds.length > 0 || saved.dueBatchKeys.length > 0 || saved.phase === 'practice')) {
      restoreSession(cards, saved)
    } else {
      startSession(cards)
    }
    setSessionReady(true)
    // Restart when filters or options change. Mid-session snoozes update the batch locally.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredPool, learnOptions.direction, learnOptions.multipleChoice, learnOptions.written, scheduleEpoch])

  useEffect(() => {
    if (!sessionReady) return
    saveLearnSession({
      day: normalizeDailyLearn(dailyLearn).day,
      filterKey: sessionFilterKey,
      phase,
      batchIds: batch.map((card) => card.id),
      dueBatchKeys: dueBatch.map(itemKey),
      sessionDueKeys: sessionDueItems.map(itemKey),
      completedDueKeys,
      streaks,
      reviewedInBatch,
      graduatedIds,
      retryIds,
      missRetryKeys,
      currentKey: current ? itemKey(current) : null,
      caughtUp,
    })
  }, [
    sessionReady,
    dailyLearn,
    sessionFilterKey,
    phase,
    batch,
    dueBatch,
    sessionDueItems,
    completedDueKeys,
    streaks,
    reviewedInBatch,
    graduatedIds,
    retryIds,
    missRetryKeys,
    current,
    caughtUp,
  ])

  const updateMissRetry = (item: LearnItem, correct: boolean) => {
    const key = missRetryKey(item.card.id, item.track)
    const next = currentWasRetry
      ? missRetryRef.current.filter((entry) => entry !== key)
      : correct
        ? missRetryRef.current.filter((entry) => entry !== key)
        : missRetryRef.current.includes(key)
          ? missRetryRef.current
          : [...missRetryRef.current, key]
    missRetryRef.current = next
    setMissRetryKeys(next)
  }

  const advanceDue = (item: LearnItem, correct: boolean) => {
    const key = itemKey(item)
    if (!correct) {
      setRetryIds((prev) => (prev.includes(key) ? prev : [...prev, key]))
    }
    const nextStreaks = {
      ...streaks,
      [key]: nextBatchStreak(streaks[key] ?? 0, correct),
    }
    setStreaks(nextStreaks)
    if (batchGraduated(dueBatch.map(itemKey), nextStreaks)) {
      const done = [...completedDueKeys, ...dueBatch.map(itemKey)]
      setCompletedDueKeys(done)
      startDueBatch(pool, sessionDueItems, done)
      return
    }
    const nextQueue = cycleDueBatchQueue(dueBatch, nextStreaks, key)
    present(nextQueue[0] ?? null, pool)
  }

  const advanceBatch = (item: LearnItem, correct: boolean) => {
    const nextStreaks = {
      ...streaks,
      [item.card.id]: nextBatchStreak(streaks[item.card.id] ?? 0, correct),
    }
    setStreaks(nextStreaks)
    if (batchGraduated(batch.map((card) => card.id), nextStreaks)) {
      const done = [...graduatedIds, ...batch.map((card) => card.id)]
      setGraduatedIds(done)
      startBatchOrPractice(
        pool,
        [...new Set([...introducedRef.current, ...batch.map((card) => card.id)])],
        done,
      )
      return
    }
    const nextQueue = cycleBatchQueue(batch, nextStreaks, item.card.id)
    present(nextQueue[0] ?? null, pool)
  }

  const finishOrAdvance = (item: LearnItem, feedbackState: Feedback, override = false) => {
    const hinted = override ? false : feedbackState.hinted
    const correct = feedbackState.correct || override
    if (!correct) markMissedToday(item.card.id)
    updateMissRetry(item, correct)

    if (phase === 'practice') {
      startPractice(pool, item.card.id)
      return
    }

    const alreadyReviewed =
      phase === 'batch'
        ? reviewedInBatch.includes(item.card.id)
        : reviewedInBatch.includes(itemKey(item))
    const stillNeedsSchedule =
      item.track === 'characters'
        ? isCharacterDue(getReview(item.card.id).characters, new Date())
        : getReview(item.card.id).pinyin.tier === 'new' || isDue(getReview(item.card.id).pinyin, new Date())
    const practiceOnly = alreadyReviewed && !stillNeedsSchedule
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
    applyCardReview(item.card.id, input, { writtenEnabled, now: reviewNow })
    const reviewedKey = phase === 'batch' ? item.card.id : itemKey(item)
    if ((phase === 'batch' || phase === 'due') && !reviewedInBatch.includes(reviewedKey)) {
      setReviewedInBatch((prev) => [...prev, reviewedKey])
    }

    if (phase === 'batch') {
      advanceBatch(item, correct)
      return
    }
    advanceDue(item, correct)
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
    const nextPool = pool.filter((card) => card.id !== current.card.id)
    setRetryIds((prev) => prev.filter((id) => !id.startsWith(`${current.card.id}:`)))
    setFeedback(null)
    setTyped('')
    setHintOpen(false)
    if (phase === 'practice') {
      startPractice(nextPool, current.card.id)
      return
    }
    if (phase === 'batch') {
      const nextBatch = batch.filter((card) => card.id !== current.card.id)
      setBatch(nextBatch)
      if (nextBatch.length === 0 || batchGraduated(nextBatch.map((card) => card.id), streaks)) {
        startBatchOrPractice(nextPool)
        return
      }
      const nextQueue = cycleBatchQueue(nextBatch, streaks, current.card.id)
      present(nextQueue[0] ?? null, nextPool)
      return
    }
    const nextDueItems = sessionDueItems.filter((entry) => entry.card.id !== current.card.id)
    const nextDueBatchItems = dueBatch.filter((entry) => entry.card.id !== current.card.id)
    setSessionDueItems(nextDueItems)
    setDueBatch(nextDueBatchItems)
    if (
      nextDueBatchItems.length === 0 ||
      batchGraduated(nextDueBatchItems.map(itemKey), streaks)
    ) {
      const done = [
        ...completedDueKeys,
        ...nextDueBatchItems
          .filter((entry) => (streaks[itemKey(entry)] ?? 0) >= 2)
          .map(itemKey),
      ]
      setCompletedDueKeys(done)
      startDueBatch(nextPool, nextDueItems, done)
      return
    }
    const nextQueue = cycleDueBatchQueue(nextDueBatchItems, streaks, itemKey(current))
    present(nextQueue[0] ?? null, nextPool)
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (optionsOpen || caughtUp) return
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

  if (caughtUp) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-3xl font-black">You're caught up</h1>
        <p className="muted mt-3">
          No due reviews, new words, or practice cards are available in this filter right now.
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

  const currentCard = current?.card
  const showingCharacter = current?.track === 'characters'
  const promptText = currentCard
    ? showingCharacter
      ? characterExercise === 'production' && kind === 'written'
        ? currentCard.english
        : questionDirection === 'en-zh'
          ? currentCard.english
          : currentCard.hanzi
      : promptFor(currentCard, questionDirection)
    : ''
  const expected = currentCard
    ? showingCharacter
      ? characterExercise === 'production' && kind === 'written'
        ? currentCard.hanzi
        : `${currentCard.english} · ${currentCard.pinyin}`
      : expectedAnswer(currentCard, questionDirection)
    : ''
  const dueBatchNumber =
    sessionDueItems.length === 0
      ? 0
      : Math.floor(completedDueKeys.length / NEW_BATCH_SIZE) + (phase === 'due' ? 1 : 0)
  const dueBatchTotal = Math.max(1, Math.ceil(sessionDueItems.length / NEW_BATCH_SIZE))
  const dueBatchRemaining = dueBatch.filter((item) => (streaks[itemKey(item)] ?? 0) < 2).length
  const dueReviewsDone =
    completedDueKeys.length + dueBatch.filter((item) => (streaks[itemKey(item)] ?? 0) >= 2).length
  const phaseLabel =
    phase === 'due'
      ? `Review batch ${dueBatchNumber}/${dueBatchTotal}`
      : phase === 'batch'
        ? 'New-word batch'
        : 'Keep practising'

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
        <div className="mb-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-sm">
          <span className="muted">{phaseLabel}</span>
          <span className="tabular-nums">
            {phase === 'due'
              ? `${dueBatchRemaining} left in batch · ${dueReviewsDone}/${sessionDueItems.length} reviews`
              : `${pinyinDue} pinyin due · ${characterDue} character due · New today: ${newToday}/${learnOptions.dailyNewLimit}`}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-2)]">
          <div
            className="h-full bg-[#4255ff]"
            style={{
              width: `${Math.min(
                100,
                phase === 'due'
                  ? (dueReviewsDone / Math.max(sessionDueItems.length, 1)) * 100
                  : (newToday / Math.max(learnOptions.dailyNewLimit, 1)) * 100,
              )}%`,
            }}
          />
        </div>
      </div>

      {current && currentCard && sessionReady ? (
        <section className="card-surface study-card rounded-[1.4rem]">
          <StudyPrompt
            eyebrow={
              phase === 'practice'
                ? `Keep practising · ${showingCharacter ? 'Characters' : 'Pinyin'}`
                : retryIds.includes(itemKey(current))
                  ? `Retry · ${showingCharacter ? 'Characters' : 'Pinyin'}`
                  : showingCharacter
                    ? `${kind === 'choice' ? 'Multiple choice' : characterExercise === 'production' ? 'Type the characters' : 'Characters · no pinyin'} · ${characterTierLabel(getReview(currentCard.id).characters.tier)}`
                    : `${kind === 'choice' ? 'Multiple choice' : 'Written'} · Pinyin · ${tierLabel(getReview(currentCard.id).pinyin.tier)}`
            }
            text={promptText}
            pinyin={
              (!showingCharacter && questionDirection === 'zh-en') || (showingCharacter && kind === 'choice')
                ? currentCard.pinyin
                : undefined
            }
            cardId={currentCard.id}
            hanzi={currentCard.hanzi}
            showAudio={(!showingCharacter && questionDirection === 'zh-en') || (showingCharacter && questionDirection === 'zh-en')}
            isHanzi={showingCharacter ? questionDirection !== 'en-zh' && !(characterExercise === 'production' && kind === 'written') : questionDirection === 'zh-en'}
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
              ) : showingCharacter && characterExercise === 'production' && kind === 'written' && !feedback ? (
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
                {feedback.item.card.notes ? (
                  <p className="muted mt-3 text-sm">{feedback.item.card.notes}</p>
                ) : null}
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
        {phase === 'practice'
          ? 'Keep practising mixes today\'s words with reviews that are not due. These answers do not change tiers, due dates, or counts.'
          : phase === 'batch'
            ? 'Each new word stays in this batch until you answer it correctly twice in a row. Extra repeats do not promote it again today.'
            : 'Due reviews come in batches of 8. Each word stays in this batch until you answer it correctly twice in a row. Extra repeats do not change the schedule again today.'}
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
              <option value="zh-en">Mandarin first</option>
              <option value="en-zh">English first</option>
            </select>
          </label>
          <label className="mb-3 block">
            Daily new-word limit
            <input
              type="number"
              min={0}
              max={200}
              className="mt-2"
              value={learnOptions.dailyNewLimit}
              onChange={(event) => setLearnOptions({ dailyNewLimit: Number(event.target.value) })}
            />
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
              clearLearnSession()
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
