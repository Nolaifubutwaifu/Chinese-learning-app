import type { Flashcard, StudyDirection } from '../types'
import { choiceLabel } from './answers'
import { shuffle } from './shuffle'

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

  for (const candidate of [...shuffle(sameType), ...shuffle(others)]) {
    const label = choiceLabel(candidate, direction)
    if (seen.has(label)) continue
    seen.add(label)
    unique.push(candidate)
    if (unique.length >= count - 1) break
  }

  return shuffle([card, ...unique])
}
