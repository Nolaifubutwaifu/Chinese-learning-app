import raw from '../data/flashcards.json'
import type { DeckFilter, Flashcard } from '../types'

export const flashcards = raw as Flashcard[]

export const SET_TITLE = 'Mandarin Essentials'
export const SET_DESCRIPTION =
  'Everyday phrases and the words that build them — greetings, ordering, travel, and prices.'

export function getCardById(id: string): Flashcard | undefined {
  return flashcards.find((card) => card.id === id)
}

export function categoriesOf(cards: Flashcard[] = flashcards): string[] {
  return [...new Set(cards.map((card) => card.category))]
}

export function filterCards(
  cards: Flashcard[],
  filter: DeckFilter,
  starred: string[],
): Flashcard[] {
  switch (filter.kind) {
    case 'words':
      return cards.filter((card) => card.type === 'word')
    case 'phrases':
      return cards.filter((card) => card.type === 'phrase')
    case 'starred':
      return cards.filter((card) => starred.includes(card.id))
    case 'category':
      return cards.filter((card) => card.category === filter.category)
    default:
      return cards
  }
}

export function relatedCards(card: Flashcard): Flashcard[] {
  if (card.type === 'phrase' && card.wordIds) {
    return card.wordIds
      .map((id) => getCardById(id))
      .filter((item): item is Flashcard => Boolean(item))
  }
  if (card.phraseId) {
    const phrase = getCardById(card.phraseId)
    return phrase ? [phrase] : []
  }
  return []
}
