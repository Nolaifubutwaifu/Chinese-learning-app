import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useProgress } from '../context/ProgressContext'
import { filterCards, flashcards } from '../lib/cards'
import { withoutSnoozed } from '../lib/snooze'
import { hanziListClass } from '../lib/hanzi'
import { formatTime, shuffle } from '../lib/shuffle'
import type { DeckFilter, Flashcard } from '../types'

interface Tile {
  key: string
  cardId: string
  side: 'zh' | 'en'
  label: string
}

function buildTiles(cards: Flashcard[]): Tile[] {
  const chosen = shuffle(cards).slice(0, Math.min(6, cards.length))
  const tiles: Tile[] = chosen.flatMap((card) => [
    { key: `${card.id}-zh`, cardId: card.id, side: 'zh', label: card.hanzi },
    { key: `${card.id}-en`, cardId: card.id, side: 'en', label: card.english },
  ])
  return shuffle(tiles)
}

export function MatchPage({ filter }: { filter: DeckFilter }) {
  const { starred, matchBestMs, setMatchBest, snoozedUntil } = useProgress()
  const cards = useMemo(
    () => withoutSnoozed(filterCards(flashcards, filter, starred), snoozedUntil),
    [filter, starred, snoozedUntil],
  )
  const [tiles, setTiles] = useState<Tile[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [matched, setMatched] = useState<string[]>([])
  const [wrong, setWrong] = useState<string[]>([])
  const [running, setRunning] = useState(false)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [penaltyMs, setPenaltyMs] = useState(0)
  const [now, setNow] = useState(0)
  const [finishedMs, setFinishedMs] = useState<number | null>(null)
  const [newBest, setNewBest] = useState(false)

  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setNow(Date.now()), 47)
    return () => window.clearInterval(id)
  }, [running])

  const elapsed = finishedMs ?? (startedAt ? now - startedAt + penaltyMs : 0)

  const start = () => {
    setTiles(buildTiles(cards))
    setSelected(null)
    setMatched([])
    setWrong([])
    setPenaltyMs(0)
    setFinishedMs(null)
    setNewBest(false)
    setStartedAt(Date.now())
    setNow(Date.now())
    setRunning(true)
  }

  const onTile = (tile: Tile) => {
    if (!running || matched.includes(tile.key) || wrong.length > 0) return
    if (!selected) {
      setSelected(tile.key)
      return
    }
    if (selected === tile.key) {
      setSelected(null)
      return
    }
    const first = tiles.find((item) => item.key === selected)
    if (!first) return
    if (first.cardId === tile.cardId && first.side !== tile.side) {
      const nextMatched = [...matched, first.key, tile.key]
      setMatched(nextMatched)
      setSelected(null)
      if (nextMatched.length === tiles.length) {
        const total = Date.now() - (startedAt ?? Date.now()) + penaltyMs
        setFinishedMs(total)
        setRunning(false)
        const previous = matchBestMs
        setMatchBest(total)
        setNewBest(previous === null || total < previous)
      }
      return
    }
    setWrong([first.key, tile.key])
    setPenaltyMs((value) => value + 1000)
    window.setTimeout(() => {
      setWrong([])
      setSelected(null)
    }, 420)
  }

  if (cards.length < 2) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p>Need at least two cards to play Match.</p>
        <Link to="/" className="btn btn-primary mt-5 inline-flex no-underline">
          Back to set
        </Link>
      </div>
    )
  }

  if (!running && finishedMs === null) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-3xl font-black">Match</h1>
        <p className="muted mt-3">
          Pair six Mandarin cards with their English meanings. Each miss adds 1.0s.
        </p>
        {matchBestMs !== null ? (
          <p className="mt-3 font-semibold">Personal best: {formatTime(matchBestMs)}</p>
        ) : null}
        <button type="button" className="btn btn-primary mt-6" onClick={start}>
          Start game
        </button>
      </div>
    )
  }

  if (finishedMs !== null) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-3xl font-black">Nice matching</h1>
        <p className="mt-4 text-4xl font-black">{formatTime(finishedMs)}</p>
        {newBest ? <p className="mt-2 font-bold text-[#ffcd1f]">New personal best</p> : null}
        {matchBestMs !== null ? (
          <p className="muted mt-2">Personal best: {formatTime(matchBestMs)}</p>
        ) : null}
        <div className="mt-6 flex justify-center gap-3">
          <button type="button" className="btn btn-primary" onClick={start}>
            Play again
          </button>
          <Link to="/" className="btn btn-ghost no-underline">
            Back to set
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="page-main mx-auto max-w-4xl px-4 py-6">
      <div className="mb-5 flex items-center justify-between">
        <Link to="/" className="muted no-underline">
          ← Set overview
        </Link>
        <strong className="text-2xl tabular-nums">{formatTime(elapsed)}</strong>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((tile) => {
          const isMatched = matched.includes(tile.key)
          const isWrong = wrong.includes(tile.key)
          const isSelected = selected === tile.key
          return (
            <button
              key={tile.key}
              type="button"
              className={`match-tile ${isSelected ? 'selected' : ''} ${isMatched ? 'correct' : ''} ${isWrong ? 'wrong' : ''}`}
              onClick={() => onTile(tile)}
              disabled={isMatched}
            >
              <span className={tile.side === 'zh' ? `hanzi hanzi-match ${hanziListClass(tile.label)}` : ''}>
                {tile.label}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
