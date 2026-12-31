import type { Flashcard, StudyDirection } from '../types'
import { choiceLabel } from './answers'
import { shuffle } from './shuffle'

function sampleCards(cards: Flashcard[], limit: number): Flashcard[] {
  if (cards.length <= limit) return shuffle(cards)
  const picked: Flashcard[] = []
  const used = new Set<number>()
  while (picked.length < limit && used.size < cards.length) {
    const index = Math.floor(Math.random() * cards.length)
    if (used.has(index)) continue
    used.add(index)
    const card = cards[index]
    if (card) picked.push(card)
  }
  return picked
}

export function buildChoices(
  card: Flashcard,
  pool: Flashcard[],
  direction: StudyDirection,
  count = 4,
): Flashcard[] {
  const sameType = pool.filter((item) => item.id !== card.id && item.type === card.type)
  const others = pool.filter((item) => item.id !== card.id && item.type !== card.type)
  const unique: Flashcard[] = []
  const seen = new Set<string>([choiceLabel(card, direction)])
  const candidates = [...sampleCards(sameType, 24), ...sampleCards(others, 12)]

  for (const candidate of candidates) {
    const label = choiceLabel(candidate, direction)
    if (seen.has(label)) continue
    seen.add(label)
    unique.push(candidate)
    if (unique.length >= count - 1) break
  }

  if (unique.length < count - 1) {
    for (const candidate of [...sameType, ...others]) {
      const label = choiceLabel(candidate, direction)
      if (seen.has(label)) continue
      seen.add(label)
      unique.push(candidate)
      if (unique.length >= count - 1) break
    }
  }

  return shuffle([card, ...unique])
}
