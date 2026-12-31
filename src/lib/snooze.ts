import type { Flashcard } from '../types'
import { addLocalDays } from './srs'

export const SNOOZE_DAYS = 30

export function snoozeUntil(now: Date = new Date(), days: number = SNOOZE_DAYS): number {
  return addLocalDays(now, days).getTime()
}

export function isSnoozedUntil(until: number | undefined, now: Date = new Date()): boolean {
  return typeof until === 'number' && until > now.getTime()
}

export function isCardSnoozed(
  cardId: string,
  snoozedUntil: Record<string, number>,
  now: Date = new Date(),
): boolean {
  return isSnoozedUntil(snoozedUntil[cardId], now)
}

export function activeSnoozes(
  snoozedUntil: Record<string, number>,
  now: Date = new Date(),
): Record<string, number> {
  const next: Record<string, number> = {}
  for (const [id, until] of Object.entries(snoozedUntil)) {
    if (isSnoozedUntil(until, now)) next[id] = until
  }
  return next
}

export function withoutSnoozed<T extends { id: string }>(
  cards: T[],
  snoozedUntil: Record<string, number>,
  now: Date = new Date(),
): T[] {
  return cards.filter((card) => !isCardSnoozed(card.id, snoozedUntil, now))
}

export function snoozedCards(
  cards: Flashcard[],
  snoozedUntil: Record<string, number>,
  now: Date = new Date(),
): Array<Flashcard & { snoozedUntil: number }> {
  return cards
    .filter((card) => isCardSnoozed(card.id, snoozedUntil, now))
    .map((card) => ({ ...card, snoozedUntil: snoozedUntil[card.id]! }))
    .sort((a, b) => a.snoozedUntil - b.snoozedUntil || a.hanzi.localeCompare(b.hanzi))
}

export function formatSnoozeReturn(until: number): string {
  return new Date(until).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}
