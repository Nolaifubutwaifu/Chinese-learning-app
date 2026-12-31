import raw from '../data/flashcards.json'
import type { DeckFilter, Flashcard, TypeFilter } from '../types'

export const flashcards = raw as Flashcard[]

export const SET_TITLE = 'Mandarin Essentials'
export const SET_DESCRIPTION =
  'Everyday phrases and the words that build them — greetings, ordering, travel, and prices.'

export const defaultDeckFilter: DeckFilter = { kind: 'all', type: 'all' }

export function getCardById(id: string): Flashcard | undefined {
  return flashcards.find((card) => card.id === id)
}

export function categoriesOf(cards: Flashcard[] = flashcards): string[] {
  return [...new Set(cards.map((card) => card.category))]
}

export function matchesTypeFilter(card: Flashcard, type: TypeFilter): boolean {
  if (type === 'words') return card.type === 'word'
  if (type === 'phrases') return card.type === 'phrase'
  return true
}

export function filterCards(
  cards: Flashcard[],
  filter: DeckFilter,
  starred: string[],
): Flashcard[] {
  return cards.filter((card) => {
    if (!matchesTypeFilter(card, filter.type ?? 'all')) return false
    if (filter.kind === 'starred' && !starred.includes(card.id)) return false
    if (filter.kind === 'category' && card.category !== filter.category) return false
    return true
  })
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

export function normalizeDeckFilter(value: unknown): DeckFilter {
  if (typeof value !== 'object' || value === null) return { ...defaultDeckFilter }
  const record = value as Record<string, unknown>
  const type: TypeFilter =
    record.type === 'words' || record.type === 'phrases' ? record.type : 'all'
  if (record.kind === 'words') return { kind: 'all', type: 'words' }
  if (record.kind === 'phrases') return { kind: 'all', type: 'phrases' }
  if (record.kind === 'starred') return { kind: 'starred', type }
  if (record.kind === 'category' && typeof record.category === 'string') {
    return { kind: 'category', category: record.category, type }
  }
  return { kind: 'all', type }
}
