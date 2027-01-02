import { defaultDeckFilter, normalizeDeckFilter } from './cards'
import type { DeckFilter } from '../types'

export const FILTER_STORAGE_KEY = 'mandarin-flashcards-filter-v1'

export function loadDeckFilter(): DeckFilter {
  if (typeof window === 'undefined') return { ...defaultDeckFilter }
  try {
    const raw = window.localStorage.getItem(FILTER_STORAGE_KEY)
    if (!raw) return { ...defaultDeckFilter }
    return normalizeDeckFilter(JSON.parse(raw))
  } catch {
    return { ...defaultDeckFilter }
  }
}

export function saveDeckFilter(filter: DeckFilter): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(filter))
}
