import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AudioButtons } from '../components/AudioButtons'
import { Modal, ToggleRow } from '../components/Modal'
import { useProgress } from '../context/ProgressContext'
import { choiceLabel, expectedAnswer, matchesWrittenAnswer, promptFor } from '../lib/answers'
import { filterCards, flashcards } from '../lib/cards'
import { buildChoices } from '../lib/distractors'
import { shuffle } from '../lib/shuffle'
import type { DeckFilter, Flashcard, LearnLevel, StudyDirection } from '../types'

const ROUND_SIZE = 7

type QuestionKind = 'choice' | 'written'

interface Feedback {
  correct: boolean
  card: Flashcard
  given: string
}

function nextLevel(level: LearnLevel): LearnLevel {
  if (level === 'unseen') return 'familiar'
  return 'mastered'
}

export function LearnPage({ filter }: { filter: DeckFilter }) {
  const {
    starred,
    learnOptions,
    setLearnOptions,
    getLearnLevel,
    setLearnLevel,
    resetLearn,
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
  const [choices, setChoices] = useState<Flashcard[]>([])
  const [typed, setTyped] = useState('')
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [checkpoint, setCheckpoint] = useState(false)
  const [complete, setComplete] = useState(false)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [roundFamiliar, setRoundFamiliar] = useState(0)
  const [roundMastered, setRoundMastered] = useState(0)
  const [sessionReady, setSessionReady] = useState(false)

  const remaining = pool.filter((card) => getLearnLevel(card.id) !== 'mastered')
  const masteredCount = pool.filter((card) => getLearnLevel(card.id) === 'mastered').length

  const startRound = (cards: Flashcard[]) => {
    const unfinished = cards.filter((card) => getLearnLevel(card.id) !== 'mastered')
    if (unfinished.length === 0) {
      setComplete(true)
      setCheckpoint(false)
      setCurrent(null)
      return
    }
    const unseen = unfinished.filter((card) => getLearnLevel(card.id) === 'unseen')
    const familiar = unfinished.filter((card) => getLearnLevel(card.id) === 'familiar')
    const next = shuffle([...unseen, ...familiar]).slice(0, ROUND_SIZE)
    setRoundCards(next)
    setQueue(next)
    setCheckpoint(false)
    setComplete(false)
    setRoundFamiliar(0)
    setRoundMastered(0)
    setFeedback(null)
    setTyped('')
    present(next[0] ?? null, cards)
  }

  const present = (card: Flashcard | null, sourcePool: Flashcard[]) => {
    setCurrent(card)
    setTyped('')
    setFeedback(null)
    if (!card) return
    const level = getLearnLevel(card.id)
    const writtenEnabled = learnOptions.written || !learnOptions.multipleChoice
    const choiceEnabled = learnOptions.multipleChoice || !learnOptions.written
    const useWritten = writtenEnabled && (!choiceEnabled || level !== 'unseen')
    const nextKind: QuestionKind = useWritten ? 'written' : 'choice'
    setKind(nextKind)
    if (nextKind === 'choice') {
      setChoices(buildChoices(card, sourcePool, learnOptions.direction))
    }
  }

  useEffect(() => {
    if (pool.length === 0) return
    startRound(pool)
    setSessionReady(true)
    // Intentionally start when the filtered pool or options change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, learnOptions.direction, learnOptions.multipleChoice, learnOptions.written])

  const finishOrAdvance = (card: Flashcard, correct: boolean) => {
    if (correct) {
      const updated = nextLevel(getLearnLevel(card.id))
      setLearnLevel(card.id, updated)
      if (updated === 'familiar') setRoundFamiliar((value) => value + 1)
      if (updated === 'mastered') setRoundMastered((value) => value + 1)
      const rest = queue.filter((item) => item.id !== card.id)
      setQueue(rest)
      if (rest.length === 0) {
        setCheckpoint(true)
        setCurrent(null)
        return
      }
      present(rest[0] ?? null, pool)
      return
    }
    const rest = [...queue.filter((item) => item.id !== card.id), card]
    setQueue(rest)
    present(rest[0] ?? null, pool)
  }

  const submitChoice = (choice: Flashcard) => {
    if (!current || feedback) return
    const correct = choice.id === current.id
    setFeedback({
      correct,
      card: current,
      given: choiceLabel(choice, learnOptions.direction),
    })
  }

  const submitWritten = () => {
    if (!current || feedback) return
    const correct = matchesWrittenAnswer(typed, current, learnOptions.direction)
    setFeedback({ correct, card: current, given: typed })
  }

  const continueAfterFeedback = (override = false) => {
    if (!feedback) return
    finishOrAdvance(feedback.card, feedback.correct || override)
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
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-3xl font-black">Set mastered</h1>
        <p className="muted mt-3">You worked through every term in this Learn session.</p>
        <div className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              resetLearn()
              setComplete(false)
            }}
          >
            Study again
          </button>
          <Link to="/" className="btn btn-ghost no-underline">
            Back to set
          </Link>
        </div>
      </div>
    )
  }

  if (checkpoint) {
    const stillNeedRecall = roundCards.length - roundMastered
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-3xl font-black">Round checkpoint</h1>
        <p className="mt-4 text-lg">
          {roundMastered} mastered this round · {roundFamiliar} now familiar · {stillNeedRecall} still
          need another correct answer
        </p>
        <p className="muted mt-2">
          Terms become mastered after a correct multiple-choice answer and a later written recall.
        </p>
        <button type="button" className="btn btn-primary mt-6" onClick={() => startRound(pool)}>
          Continue
        </button>
      </div>
    )
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-6">
      <div className="flex items-center justify-between gap-3">
        <Link to="/" className="muted no-underline">
          ← Set overview
        </Link>
        <button type="button" className="btn btn-ghost" onClick={() => setOptionsOpen(true)}>
          Options
        </button>
      </div>

      <div>
        <div className="mb-2 flex justify-between text-sm">
          <span className="muted">Learn progress</span>
          <span>
            {masteredCount} / {pool.length} mastered
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-2)]">
          <div
            className="h-full bg-[#4255ff]"
            style={{ width: `${pool.length ? (masteredCount / pool.length) * 100 : 0}%` }}
          />
        </div>
      </div>

      {current && sessionReady ? (
        <section className="card-surface rounded-[1.4rem] p-6">
          <p className="muted text-sm uppercase tracking-[0.16em]">
            {kind === 'choice' ? 'Multiple choice' : 'Written'} · Round of {roundCards.length}
          </p>
          <div className="mt-4 flex items-start justify-between gap-3">
            <div>
              {learnOptions.direction === 'zh-en' ? (
                <>
                  <p className="hanzi text-5xl">{promptFor(current, learnOptions.direction)}</p>
                  <p className="pinyin mt-2">{current.pinyin}</p>
                </>
              ) : (
                <p className="text-3xl font-bold">{promptFor(current, learnOptions.direction)}</p>
              )}
            </div>
            {learnOptions.direction === 'zh-en' ? (
              <AudioButtons cardId={current.id} hanzi={current.hanzi} />
            ) : null}
          </div>

          {kind === 'choice' ? (
            <div className="mt-6 grid gap-3">
              {choices.map((choice, index) => {
                const selected = feedback?.given === choiceLabel(choice, learnOptions.direction)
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
                  >
                    <span className="muted mr-2">{index + 1}</span>
                    {choiceLabel(choice, learnOptions.direction)}
                  </button>
                )
              })}
              {!feedback ? (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() =>
                    setFeedback({ correct: false, card: current, given: "Don't know" })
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
                  learnOptions.direction === 'zh-en'
                    ? 'Type the English meaning'
                    : 'Type Hanzi or Pinyin'
                }
                autoFocus
              />
              <button type="submit" className="btn btn-primary mt-3">
                Check
              </button>
            </form>
          )}

          {feedback ? (
            <div className="mt-5 rounded-2xl p-4" style={{ background: 'var(--bg)' }}>
              <p className="font-bold" style={{ color: feedback.correct ? 'var(--know)' : 'var(--danger)' }}>
                {feedback.correct ? 'Correct' : 'Not quite'}
              </p>
              {!feedback.correct ? (
                <p className="mt-2">
                  Answer: <strong>{expectedAnswer(feedback.card, learnOptions.direction)}</strong>
                </p>
              ) : null}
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
        Still learning: {remaining.length} · Familiar cards move from multiple choice to written recall.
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
              <option value="zh-en">Mandarin → English</option>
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
              resetLearn()
              setOptionsOpen(false)
            }}
          >
            Reset Learn progress
          </button>
        </Modal>
      ) : null}
    </div>
  )
}
