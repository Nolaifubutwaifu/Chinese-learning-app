import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { NotNowButton } from '../components/NotNowButton'
import { StudyPrompt } from '../components/StudyPrompt'
import { useProgress } from '../context/ProgressContext'
import { choiceLabel, expectedAnswer, matchesWrittenAnswer, promptFor } from '../lib/answers'
import { categoriesOf, filterCards, flashcards, normalizeDeckFilter, toggleTypeFilter } from '../lib/cards'
import { withoutSnoozed } from '../lib/snooze'
import { buildChoices } from '../lib/distractors'
import { formatTime, shuffle } from '../lib/shuffle'
import type { DeckFilter, Flashcard, HskFilter, StudyDirection } from '../types'

type QuestionType = 'truefalse' | 'choice' | 'matching' | 'written'

interface MatchingPair {
  card: Flashcard
  choices: Flashcard[]
}

interface TestQuestion {
  id: string
  type: QuestionType
  card?: Flashcard
  prompt?: string
  shownAnswer?: string
  isTrue?: boolean
  choices?: Flashcard[]
  pairs?: MatchingPair[]
}

interface TestConfig {
  questionCount: number
  trueFalse: boolean
  multipleChoice: boolean
  matching: boolean
  written: boolean
  direction: StudyDirection
  filter: DeckFilter
}

function buildTest(cards: Flashcard[], config: TestConfig): TestQuestion[] {
  const types: QuestionType[] = []
  if (config.trueFalse) types.push('truefalse')
  if (config.multipleChoice) types.push('choice')
  if (config.matching) types.push('matching')
  if (config.written) types.push('written')
  if (types.length === 0 || cards.length === 0) return []

  const questions: TestQuestion[] = []
  const deck = shuffle(cards)
  let cursor = 0

  while (questions.length < config.questionCount) {
    const type = types[questions.length % types.length]
    if (!type) break
    if (type === 'matching') {
      const group = shuffle(cards).slice(0, Math.min(4, cards.length))
      questions.push({
        id: `m-${questions.length}`,
        type,
        pairs: group.map((card) => ({
          card,
          choices: shuffle(group),
        })),
      })
      continue
    }
    const card = deck[cursor % deck.length]
    cursor += 1
    if (!card) break
    if (type === 'truefalse') {
      const isTrue = Math.random() > 0.5
      const others = cards.filter((item) => item.id !== card.id)
      const other = others[Math.floor(Math.random() * others.length)] ?? card
      questions.push({
        id: `tf-${questions.length}`,
        type,
        card,
        prompt: promptFor(card, config.direction),
        shownAnswer: isTrue
          ? choiceLabel(card, config.direction)
          : choiceLabel(other, config.direction),
        isTrue,
      })
    } else if (type === 'choice') {
      questions.push({
        id: `mc-${questions.length}`,
        type,
        card,
        prompt: promptFor(card, config.direction),
        choices: buildChoices(card, cards, config.direction),
      })
    } else {
      questions.push({
        id: `w-${questions.length}`,
        type,
        card,
        prompt: promptFor(card, config.direction),
      })
    }
  }

  return questions
}

export function TestPage({ filter }: { filter: DeckFilter }) {
  const { starred, snoozedUntil, snoozeCard } = useProgress()
  const [config, setConfig] = useState<TestConfig>({
    questionCount: Math.min(12, flashcards.length),
    trueFalse: true,
    multipleChoice: true,
    matching: true,
    written: true,
    direction: 'zh-en',
    filter: normalizeDeckFilter(filter),
  })
  const [questions, setQuestions] = useState<TestQuestion[] | null>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [matchAnswers, setMatchAnswers] = useState<Record<string, string>>({})
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [submitted, setSubmitted] = useState(false)

  const cards = useMemo(
    () => withoutSnoozed(filterCards(flashcards, config.filter, starred), snoozedUntil),
    [config.filter, starred, snoozedUntil],
  )

  const snoozeFromTest = (cardId: string) => {
    snoozeCard(cardId)
    setQuestions((prev) => {
      if (!prev) return prev
      return prev
        .map((question) => {
          if (question.type === 'matching' && question.pairs) {
            return {
              ...question,
              pairs: question.pairs.filter((pair) => pair.card.id !== cardId),
            }
          }
          return question
        })
        .filter((question) => {
          if (question.type === 'matching') return (question.pairs?.length ?? 0) > 0
          return question.card?.id !== cardId
        })
    })
  }
  const typesSelected = config.trueFalse || config.multipleChoice || config.matching || config.written

  const start = () => {
    if (!typesSelected || cards.length === 0) return
    const next = buildTest(cards, {
      ...config,
      questionCount: Math.min(Math.max(config.questionCount, 1), Math.max(cards.length * 2, 1)),
    })
    setQuestions(next)
    setAnswers({})
    setMatchAnswers({})
    setSubmitted(false)
    setStartedAt(Date.now())
    setElapsed(0)
  }

  const grade = () => {
    if (!questions) return { score: 0, total: 0, details: [] as Array<{ q: TestQuestion; ok: boolean; given: string; expected: string }> }
    const details = questions.map((question) => {
      if (question.type === 'matching' && question.pairs) {
        const ok = question.pairs.every((pair) => matchAnswers[`${question.id}:${pair.card.id}`] === pair.card.id)
        return {
          q: question,
          ok,
          given: ok ? 'All pairs matched' : 'Some pairs missed',
          expected: 'Match every term to its definition',
        }
      }
      if (!question.card) {
        return { q: question, ok: false, given: '', expected: '' }
      }
      if (question.type === 'truefalse') {
        const given = answers[question.id] ?? ''
        const ok = (given === 'true') === Boolean(question.isTrue)
        return {
          q: question,
          ok,
          given: given || 'No answer',
          expected: question.isTrue ? 'True' : 'False',
        }
      }
      if (question.type === 'choice') {
        const given = answers[question.id] ?? ''
        const ok = given === question.card.id
        const chosen = flashcards.find((card) => card.id === given)
        return {
          q: question,
          ok,
          given: chosen ? choiceLabel(chosen, config.direction) : 'No answer',
          expected: choiceLabel(question.card, config.direction),
        }
      }
      const given = answers[question.id] ?? ''
      const ok = matchesWrittenAnswer(given, question.card, config.direction)
      return {
        q: question,
        ok,
        given: given || 'No answer',
        expected: expectedAnswer(question.card, config.direction),
      }
    })
    const score = details.filter((item) => item.ok).length
    return { score, total: details.length, details }
  }

  if (!questions) {
    return (
      <div className="page-main mx-auto max-w-2xl px-4 py-8">
        <Link to="/" className="muted no-underline">
          ← Set overview
        </Link>
        <h1 className="mt-4 text-3xl font-black">Set up your test</h1>
        <div className="card-surface mt-6 grid gap-4 rounded-[1.4rem] p-6">
          <label>
            Question count
            <input
              type="number"
              min={1}
              max={Math.max(cards.length * 2, 1)}
              className="mt-2"
              value={config.questionCount}
              onChange={(event) =>
                setConfig((prev) => ({
                  ...prev,
                  questionCount: Math.min(
                    Math.max(Number(event.target.value) || 1, 1),
                    Math.max(cards.length * 2, 1),
                  ),
                }))
              }
            />
          </label>
          <fieldset className="grid gap-2">
            <legend className="font-semibold">Question types</legend>
            {(
              [
                ['trueFalse', 'True / False'],
                ['multipleChoice', 'Multiple choice'],
                ['matching', 'Matching'],
                ['written', 'Written'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={config[key]}
                  onChange={(event) => setConfig((prev) => ({ ...prev, [key]: event.target.checked }))}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <label>
            Answer direction
            <select
              className="mt-2"
              value={config.direction}
              onChange={(event) =>
                setConfig((prev) => ({ ...prev, direction: event.target.value as StudyDirection }))
              }
            >
              <option value="zh-en">Mandarin → English</option>
              <option value="en-zh">English → Mandarin / Pinyin</option>
            </select>
          </label>
          <label>
            Deck
            <select
              className="mt-2"
              value={
                config.filter.kind === 'category'
                  ? `category:${config.filter.category ?? ''}`
                  : config.filter.kind
              }
              onChange={(event) => {
                const value = event.target.value
                if (value.startsWith('category:')) {
                  setConfig((prev) => ({
                    ...prev,
                  filter: {
                    kind: 'category',
                    category: value.slice('category:'.length),
                    type: prev.filter.type,
                    hsk: prev.filter.hsk,
                  },
                  }))
                  return
                }
                setConfig((prev) => ({
                  ...prev,
                  filter: {
                    kind: value === 'starred' ? 'starred' : 'all',
                    type: prev.filter.type,
                    hsk: prev.filter.hsk,
                  },
                }))
              }}
            >
              <option value="all">All</option>
              <option value="starred">Starred</option>
              {categoriesOf().map((category) => (
                <option key={category} value={`category:${category}`}>
                  {category}
                </option>
              ))}
            </select>
          </label>
          <div>
            <p className="font-semibold">Type</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(
                [
                  ['words', 'Words'],
                  ['phrases', 'Phrases'],
                ] as const
              ).map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  className={`chip ${config.filter.type === type ? 'active' : ''}`}
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      filter: { ...prev.filter, type: toggleTypeFilter(prev.filter.type, type) },
                    }))
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="muted mt-2 text-sm">Leave both unselected to include words and phrases.</p>
          </div>
          <label>
            HSK level
            <select
              className="mt-2"
              value={config.filter.hsk}
              onChange={(event) =>
                setConfig((prev) => ({
                  ...prev,
                  filter: { ...prev.filter, hsk: event.target.value as HskFilter },
                }))
              }
            >
              <option value="all">All levels</option>
              <option value="1">HSK 1</option>
              <option value="2">HSK 2</option>
              <option value="3">HSK 3</option>
              <option value="none">Non-HSK</option>
            </select>
          </label>
          {!typesSelected ? (
            <p className="text-sm" style={{ color: 'var(--danger)' }}>
              Choose at least one question type.
            </p>
          ) : null}
          <button
            type="button"
            className="btn btn-primary"
            onClick={start}
            disabled={cards.length === 0 || !typesSelected}
          >
            Start test
          </button>
        </div>
      </div>
    )
  }

  const result = submitted ? grade() : null

  if (questions.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p>No cards left in this test.</p>
        <button
          type="button"
          className="btn btn-primary mt-5"
          onClick={() => {
            setQuestions(null)
            setSubmitted(false)
          }}
        >
          Set up a new test
        </button>
      </div>
    )
  }

  return (
    <div className="page-main mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-3xl font-black">{submitted ? 'Test results' : 'Practice test'}</h1>
        <Link to="/" className="muted no-underline">
          Set overview
        </Link>
      </div>

      {result ? (
        <section className="card-surface mb-6 rounded-[1.4rem] p-6">
          <p className="text-5xl font-black">{Math.round((result.score / Math.max(result.total, 1)) * 100)}%</p>
          <p className="muted mt-2">
            {result.score} / {result.total} correct · {formatTime(elapsed)}
          </p>
          <button
            type="button"
            className="btn btn-primary mt-4"
            onClick={() => {
              setQuestions(null)
              setSubmitted(false)
            }}
          >
            Take a new test
          </button>
        </section>
      ) : null}

      <div className="flex flex-col gap-4">
        {questions.map((question, index) => {
          const detail = result?.details[index]
          return (
            <article key={question.id} className="card-surface study-card rounded-2xl">
              {question.type === 'truefalse' ? (
                <>
                  <StudyPrompt
                    eyebrow={`Question ${index + 1}`}
                    text={question.prompt ?? ''}
                    pinyin={config.direction === 'zh-en' ? question.card?.pinyin : undefined}
                    cardId={question.card?.id}
                    hanzi={question.card?.hanzi}
                    showAudio={config.direction === 'zh-en' && Boolean(question.card)}
                    isHanzi={config.direction === 'zh-en'}
                    notes={config.direction === 'en-zh' ? question.card?.notes : undefined}
                    extra={
                      <p className="mt-3 text-lg font-semibold">= {question.shownAnswer}?</p>
                    }
                  />
                  <div className="mt-3 flex flex-wrap gap-2">
                    {['true', 'false'].map((value) => (
                      <button
                        key={value}
                        type="button"
                        className={`btn ${answers[question.id] === value ? 'btn-primary' : 'btn-ghost'}`}
                        disabled={submitted}
                        onClick={() => setAnswers((prev) => ({ ...prev, [question.id]: value }))}
                      >
                        {value === 'true' ? 'True' : 'False'}
                      </button>
                    ))}
                    {!submitted && question.card ? (
                      <NotNowButton onClick={() => snoozeFromTest(question.card!.id)} />
                    ) : null}
                  </div>
                </>
              ) : null}
              {question.type === 'choice' && question.choices ? (
                <>
                  <StudyPrompt
                    eyebrow={`Question ${index + 1}`}
                    text={question.prompt ?? ''}
                    pinyin={config.direction === 'zh-en' ? question.card?.pinyin : undefined}
                    cardId={question.card?.id}
                    hanzi={question.card?.hanzi}
                    showAudio={config.direction === 'zh-en' && Boolean(question.card)}
                    isHanzi={config.direction === 'zh-en'}
                    notes={config.direction === 'en-zh' ? question.card?.notes : undefined}
                  />
                  <div className="mt-4 grid gap-2">
                    {question.choices.map((choice) => (
                      <button
                        key={choice.id}
                        type="button"
                        className={`choice ${answers[question.id] === choice.id ? 'correct' : ''}`}
                        disabled={submitted}
                        onClick={() => setAnswers((prev) => ({ ...prev, [question.id]: choice.id }))}
                      >
                        {choiceLabel(choice, config.direction)}
                      </button>
                    ))}
                    {!submitted && question.card ? (
                      <NotNowButton onClick={() => snoozeFromTest(question.card!.id)} />
                    ) : null}
                  </div>
                </>
              ) : null}
              {question.type === 'written' ? (
                <>
                  <StudyPrompt
                    eyebrow={`Question ${index + 1}`}
                    text={question.prompt ?? ''}
                    pinyin={config.direction === 'zh-en' ? question.card?.pinyin : undefined}
                    cardId={question.card?.id}
                    hanzi={question.card?.hanzi}
                    showAudio={config.direction === 'zh-en' && Boolean(question.card)}
                    isHanzi={config.direction === 'zh-en'}
                    notes={config.direction === 'en-zh' ? question.card?.notes : undefined}
                  />
                  <input
                    type="text"
                    className="mt-3"
                    disabled={submitted}
                    value={answers[question.id] ?? ''}
                    onChange={(event) =>
                      setAnswers((prev) => ({ ...prev, [question.id]: event.target.value }))
                    }
                    placeholder="Your answer"
                  />
                  {!submitted && question.card ? (
                    <div className="mt-3">
                      <NotNowButton onClick={() => snoozeFromTest(question.card!.id)} />
                    </div>
                  ) : null}
                </>
              ) : null}
              {question.type === 'matching' && question.pairs ? (
                <div className="grid gap-3">
                  <p className="muted text-sm">Question {index + 1}</p>
                  <p className="font-semibold">Match each prompt with the correct answer.</p>
                  {question.pairs.map((pair) => (
                    <div key={pair.card.id} className="grid gap-2">
                      <StudyPrompt
                        text={promptFor(pair.card, config.direction)}
                        pinyin={config.direction === 'zh-en' ? pair.card.pinyin : undefined}
                        cardId={pair.card.id}
                        hanzi={pair.card.hanzi}
                        showAudio={config.direction === 'zh-en'}
                        isHanzi={config.direction === 'zh-en'}
                        notes={config.direction === 'en-zh' ? pair.card.notes : undefined}
                      />
                      <select
                        disabled={submitted}
                        value={matchAnswers[`${question.id}:${pair.card.id}`] ?? ''}
                        onChange={(event) =>
                          setMatchAnswers((prev) => ({
                            ...prev,
                            [`${question.id}:${pair.card.id}`]: event.target.value,
                          }))
                        }
                      >
                        <option value="">Choose…</option>
                        {pair.choices.map((choice) => (
                          <option key={choice.id} value={choice.id}>
                            {choiceLabel(choice, config.direction)}
                          </option>
                        ))}
                      </select>
                      {!submitted ? <NotNowButton onClick={() => snoozeFromTest(pair.card.id)} /> : null}
                    </div>
                  ))}
                </div>
              ) : null}
              {detail ? (
                <>
                  <p className="mt-3 text-sm" style={{ color: detail.ok ? 'var(--know)' : 'var(--danger)' }}>
                    {detail.ok ? 'Correct' : `Incorrect · You: ${detail.given} · Answer: ${detail.expected}`}
                  </p>
                  {question.card?.notes ? <p className="muted mt-2 text-sm">{question.card.notes}</p> : null}
                  {question.pairs?.map((pair) =>
                    pair.card.notes ? (
                      <p key={pair.card.id} className="muted mt-2 text-sm">
                        {pair.card.hanzi}: {pair.card.notes}
                      </p>
                    ) : null,
                  )}
                </>
              ) : null}
            </article>
          )
        })}
      </div>

      {!submitted ? (
        <button
          type="button"
          className="btn btn-primary mt-6"
          onClick={() => {
            setSubmitted(true)
            if (startedAt) setElapsed(Date.now() - startedAt)
          }}
        >
          Check answers
        </button>
      ) : null}
    </div>
  )
}
