import type { Flashcard, StudyDirection } from '../types'
import { choiceLabel, compactPinyin, englishChoiceKeys } from './answers'
import { shuffle } from './shuffle'

function choiceKeys(card: Flashcard, direction: StudyDirection): string[] {
  if (direction === 'zh-en') return englishChoiceKeys(card.english)
  return [card.hanzi.replace(/\s+/g, ''), compactPinyin(card.pinyinPlain || card.pinyin)].filter(Boolean)
}

export function choicesConflict(left: Flashcard, right: Flashcard, direction: StudyDirection): boolean {
  if (choiceLabel(left, direction) === choiceLabel(right, direction)) return true
  const rightKeys = new Set(choiceKeys(right, direction))
  return choiceKeys(left, direction).some((key) => rightKeys.has(key))
}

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
  const candidates = [...sampleCards(sameType, 24), ...sampleCards(others, 12)]

  const taken = (candidate: Flashcard) =>
    choicesConflict(card, candidate, direction) || unique.some((item) => choicesConflict(item, candidate, direction))

  for (const candidate of candidates) {
    if (taken(candidate)) continue
    unique.push(candidate)
    if (unique.length >= count - 1) break
  }

  if (unique.length < count - 1) {
    for (const candidate of [...sameType, ...others]) {
      if (taken(candidate)) continue
      unique.push(candidate)
      if (unique.length >= count - 1) break
    }
  }

  return shuffle([card, ...unique])
}
