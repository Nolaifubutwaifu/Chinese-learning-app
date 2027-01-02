import { describe, expect, it } from 'vitest'
import type { CardProgress, Flashcard } from '../types'
import { addLocalDays, countByTier, countDueToday, emptyProgress, selectLearnQueue } from './srs'
import {
  SNOOZE_DAYS,
  activeSnoozes,
  isCardSnoozed,
  snoozeUntil,
  snoozedCards,
  withoutSnoozed,
} from './snooze'

function at(year: number, month: number, day: number, hour = 10): Date {
  return new Date(year, month - 1, day, hour, 0, 0, 0)
}

const cards: Flashcard[] = [
  {
    id: 'diet',
    type: 'phrase',
    hanzi: '高蛋白饮食',
    pinyin: 'gāo dànbái yǐnshí',
    pinyinPlain: 'gao danbai yinshi',
    english: 'high protein diet',
    category: 'Food & Drink',
    addedAt: '2026-01-01',
  },
  {
    id: 'apple',
    type: 'word',
    hanzi: '苹果',
    pinyin: 'píngguǒ',
    pinyinPlain: 'ping guo',
    english: 'apple',
    category: 'Food & Drink',
    addedAt: '2026-01-01',
    hskLevel: 1,
  },
]

describe('snooze helpers', () => {
  it('snoozes for 30 local days and expires afterwards', () => {
    const now = at(2026, 12, 31, 11)
    const until = snoozeUntil(now)
    expect(until).toBe(addLocalDays(now, SNOOZE_DAYS).getTime())
    expect(isCardSnoozed('diet', { diet: until }, now)).toBe(true)
    expect(isCardSnoozed('diet', { diet: until }, addLocalDays(now, SNOOZE_DAYS))).toBe(false)
  })

  it('excludes snoozed cards from study pools, queues, and counts', () => {
    const now = at(2026, 8, 10, 12)
    const snoozedUntil = { diet: snoozeUntil(now) }
    const active = withoutSnoozed(cards, snoozedUntil, now)
    expect(active.map((card) => card.id)).toEqual(['apple'])

    const reviews: Record<string, CardProgress> = {
      diet: emptyProgress(),
      apple: emptyProgress(),
    }
    const queue = selectLearnQueue(active, (id) => reviews[id], now)
    expect(queue.map((item) => item.id)).toEqual(['apple'])
    expect(countDueToday(active, (id) => reviews[id], now).total).toBe(0)
    expect(countByTier(active, (id) => reviews[id]).new).toBe(1)
  })

  it('lists currently snoozed cards and drops expired ones', () => {
    const now = at(2026, 8, 10, 12)
    const until = snoozeUntil(now)
    const listed = snoozedCards(cards, { diet: until, apple: addLocalDays(now, -1).getTime() }, now)
    expect(listed.map((card) => card.id)).toEqual(['diet'])
    expect(activeSnoozes({ diet: until, apple: addLocalDays(now, -1).getTime() }, now)).toEqual({
      diet: until,
    })
  })
})
