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
  const [questionDirection, setQuestionDirection] = useState<StudyDirection>('zh-en')
  const [choices, setChoices] = useState<Flashcard[]>([])
  const [typed, setTyped] = useState('')
  const [hintOpen, setHintOpen] = useState(false)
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
    const next = [...shuffle(familiar), ...shuffle(unseen)].slice(0, ROUND_SIZE)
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

  const directionForCard = (card: Flashcard): StudyDirection => {
    if (learnOptions.direction === 'en-zh') return 'en-zh'
    return getLearnLevel(card.id) === 'unseen' ? 'zh-en' : 'en-zh'
  }

  const present = (card: Flashcard | null, sourcePool: Flashcard[]) => {
    setCurrent(card)
    setTyped('')
    setHintOpen(false)
    setFeedback(null)
    if (!card) return
    const level = getLearnLevel(card.id)
    const direction = directionForCard(card)
    const writtenEnabled = learnOptions.written || !learnOptions.multipleChoice
    const choiceEnabled = learnOptions.multipleChoice || !learnOptions.written
    const useWritten = writtenEnabled && (!choiceEnabled || level !== 'unseen')
    const nextKind: QuestionKind = useWritten ? 'written' : 'choice'
    setQuestionDirection(direction)
    setKind(nextKind)
    if (nextKind === 'choice') {
      setChoices(buildChoices(card, sourcePool, direction))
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
      given: choiceLabel(choice, questionDirection),
    })
  }

  const submitWritten = () => {
    if (!current || feedback) return
    const correct = matchesWrittenAnswer(typed, current, questionDirection)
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
          Terms become mastered after Mandarin → English recognition and a later English → Mandarin
          written recall.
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
          <span className="muted">Learn progress</span>
          <span className="tabular-nums">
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
        <section className="card-surface study-card rounded-[1.4rem]">
          <StudyPrompt
            eyebrow={
              kind === 'written' && questionDirection === 'en-zh'
                ? 'Write in Mandarin · Active recall'
                : `${kind === 'choice' ? 'Multiple choice' : 'Written'} · Round of ${roundCards.length}`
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
                      setFeedback({ correct: false, card: current, given: "Don't know" })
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
                {feedback.correct ? 'Correct' : 'Not quite'}
              </p>
              {!feedback.correct && questionDirection === 'zh-en' ? (
                <p className="mt-2">
                  Answer: <strong>{expectedAnswer(feedback.card, 'zh-en')}</strong>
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
        Still learning: {remaining.length} · Familiar cards move from Mandarin → English recognition to
        English → Mandarin written recall.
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
