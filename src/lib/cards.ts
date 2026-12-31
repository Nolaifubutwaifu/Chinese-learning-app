import raw from '../data/flashcards.json'
import type { DeckFilter, Flashcard, HskFilter, TypeFilter } from '../types'

export const flashcards = raw as Flashcard[]

const cardsById = new Map(flashcards.map((card) => [card.id, card]))

export const SET_TITLE = 'Mandarin Essentials'
export const SET_DESCRIPTION =
  'Everyday phrases, the words that build them, and official HSK 1–3 vocabulary.'

export const defaultDeckFilter: DeckFilter = { kind: 'all', type: 'all', hsk: 'all' }

export function getCardById(id: string): Flashcard | undefined {
  return cardsById.get(id)
}

export function categoriesOf(cards: Flashcard[] = flashcards): string[] {
  return [...new Set(cards.map((card) => card.category))].sort((a, b) => a.localeCompare(b))
}

export function matchesTypeFilter(card: Flashcard, type: TypeFilter): boolean {
  if (type === 'words') return card.type === 'word'
  if (type === 'phrases') return card.type === 'phrase'
  return true
}

export function matchesHskFilter(card: Flashcard, hsk: HskFilter): boolean {
  if (hsk === 'all') return true
  if (hsk === 'none') return card.hskLevel == null
  return card.hskLevel === Number(hsk)
}

export function filterCards(
  cards: Flashcard[],
  filter: DeckFilter,
  starred: string[],
): Flashcard[] {
  const starredSet = filter.kind === 'starred' ? new Set(starred) : null
  return cards.filter((card) => {
    if (!matchesTypeFilter(card, filter.type ?? 'all')) return false
    if (!matchesHskFilter(card, filter.hsk ?? 'all')) return false
    if (starredSet && !starredSet.has(card.id)) return false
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

function parseHsk(value: unknown): HskFilter {
  return value === '1' || value === '2' || value === '3' || value === 'none' ? value : 'all'
}

export function normalizeDeckFilter(value: unknown): DeckFilter {
  if (typeof value !== 'object' || value === null) return { ...defaultDeckFilter }
  const record = value as Record<string, unknown>
  const type: TypeFilter =
    record.type === 'words' || record.type === 'phrases' ? record.type : 'all'
  const hsk = parseHsk(record.hsk)
  if (record.kind === 'words') return { kind: 'all', type: 'words', hsk }
  if (record.kind === 'phrases') return { kind: 'all', type: 'phrases', hsk }
  if (record.kind === 'starred') return { kind: 'starred', type, hsk }
  if (record.kind === 'category' && typeof record.category === 'string') {
    return { kind: 'category', category: record.category, type, hsk }
  }
  return { kind: 'all', type, hsk }
}

export function toggleTypeFilter(current: TypeFilter, next: Exclude<TypeFilter, 'all'>): TypeFilter {
  return current === next ? 'all' : next
}
