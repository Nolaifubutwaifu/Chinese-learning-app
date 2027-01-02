import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useProgress } from '../context/ProgressContext'
import { PLACE_TIER_LABELS, PLACE_TIERS, type PlaceTier } from '../lib/knownProgress'
import type { Flashcard } from '../types'
import { Modal } from './Modal'

export function KnowWordControls({
  cards,
  selectedIds,
  onSelectedIdsChange,
}: {
  cards: Flashcard[]
  selectedIds: string[]
  onSelectedIdsChange: (ids: string[]) => void
}) {
  const { markKnown } = useProgress()
  const [open, setOpen] = useState(false)
  const [tier, setTier] = useState<PlaceTier>('known')
  const selectedCards = useMemo(
    () => cards.filter((card) => selectedIds.includes(card.id)),
    [cards, selectedIds],
  )

  const apply = (ids: string[]) => {
    markKnown(ids, tier)
    onSelectedIdsChange(selectedIds.filter((id) => !ids.includes(id)))
    setOpen(false)
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="btn btn-ghost"
        disabled={selectedIds.length === 0}
        onClick={() => setOpen(true)}
      >
        {selectedIds.length > 0
          ? `I already know ${selectedIds.length} selected`
          : 'I already know selected words'}
      </button>
      <Link to="/place" className="btn btn-ghost no-underline">
        Placement round
      </Link>
      {open ? (
        <Modal title="Mark words as already known" onClose={() => setOpen(false)}>
          <p className="muted mb-3 text-sm">
            {selectedCards.length} word{selectedCards.length === 1 ? '' : 's'} will skip ahead. Due dates are spread out so they do not all come back on the same day.
          </p>
          <label className="mb-4 block">
            Place at
            <select
              className="mt-2"
              value={tier}
              onChange={(event) => setTier(event.target.value as PlaceTier)}
            >
              {PLACE_TIERS.map((value) => (
                <option key={value} value={value}>
                  {PLACE_TIER_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn btn-primary" onClick={() => apply(selectedIds)}>
            Save known words
          </button>
        </Modal>
      ) : null}
    </div>
  )
}

export function KnowThisButton({ cardId }: { cardId: string }) {
  const { markKnown } = useProgress()
  const [open, setOpen] = useState(false)
  const [tier, setTier] = useState<PlaceTier>('known')

  return (
    <>
      <button type="button" className="btn btn-ghost" onClick={() => setOpen(true)}>
        I know this
      </button>
      {open ? (
        <Modal title="I already know this" onClose={() => setOpen(false)}>
          <label className="mb-4 block">
            Place at
            <select
              className="mt-2"
              value={tier}
              onChange={(event) => setTier(event.target.value as PlaceTier)}
            >
              {PLACE_TIERS.map((value) => (
                <option key={value} value={value}>
                  {PLACE_TIER_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              markKnown([cardId], tier)
              setOpen(false)
            }}
          >
            Save
          </button>
        </Modal>
      ) : null}
    </>
  )
}
