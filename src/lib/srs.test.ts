import { describe, expect, it } from 'vitest'
import type { CardReview } from '../types'
import {
  addLocalDays,
  applyReview,
  countByTier,
  emptyReview,
  isDue,
  isDueToday,
  localDayKey,
  migratedReview,
  selectLearnQueue,
  startOfNextLocalDay,
} from './srs'

function at(year: number, month: number, day: number, hour = 10, minute = 0): Date {
  return new Date(year, month - 1, day, hour, minute, 0, 0)
}

function review(partial: Partial<CardReview> = {}): CardReview {
  return { ...emptyReview(), ...partial }
}

describe('applyReview promotions', () => {
  it('promotes a new card to Learning after the first unhinted correct answer', () => {
    const now = at(2026, 3, 10, 9)
    const next = applyReview(undefined, { correct: true, source: 'learn' }, { now })
    expect(next.tier).toBe('learning')
    expect(next.dueAt).toBe(now.getTime() + 6 * 60 * 60 * 1000)
    expect(next.lastPromotedOn).toBe('2026-03-10')
    expect(next.correctCount).toBe(1)
  })

  it('treats the optional same-day 6h check as confirmation, not a Daily promotion', () => {
    const morning = applyReview(undefined, { correct: true, source: 'learn' }, { now: at(2026, 3, 10, 9) })
    const later = applyReview(morning, { correct: true, source: 'learn' }, { now: at(2026, 3, 10, 16) })
    expect(later.tier).toBe('learning')
    expect(later.dueAt).toBe(startOfNextLocalDay(at(2026, 3, 10, 16)).getTime())
  })

  it('still advances Learning the next day if the 6h check was skipped', () => {
    const morning = applyReview(undefined, { correct: true, source: 'learn' }, { now: at(2026, 3, 10, 9) })
    const nextDay = applyReview(morning, { correct: true, source: 'learn' }, { now: at(2026, 3, 11, 8) })
    expect(nextDay.tier).toBe('daily1')
    expect(nextDay.dueAt).toBe(startOfNextLocalDay(at(2026, 3, 11)).getTime())
  })

  it('walks Daily 1-3 on consecutive counted days, then Known, Strong, and Mastered', () => {
    let state = applyReview(undefined, { correct: true, source: 'learn' }, { now: at(2026, 4, 1, 9) })
    state = applyReview(state, { correct: true, source: 'learn' }, { now: at(2026, 4, 2, 9) })
    expect(state.tier).toBe('daily1')
    state = applyReview(state, { correct: true, source: 'learn' }, { now: at(2026, 4, 3, 9) })
    expect(state.tier).toBe('daily2')
    state = applyReview(state, { correct: true, source: 'learn' }, { now: at(2026, 4, 4, 9) })
    expect(state.tier).toBe('daily3')
    state = applyReview(
      state,
      { correct: true, source: 'learn', writtenEnZh: true },
      { now: at(2026, 4, 5, 9), writtenEnabled: true },
    )
    expect(state.tier).toBe('known')
    expect(state.dueAt).toBe(at(2026, 4, 12).setHours(0, 0, 0, 0))

    const knownDue = new Date(state.dueAt)
    state = applyReview(state, { correct: true, source: 'learn' }, { now: knownDue })
    expect(state.tier).toBe('strong')

    const strongDue = new Date(state.dueAt)
    state = applyReview(
      state,
      { correct: true, source: 'learn', writtenEnZh: true },
      { now: strongDue, writtenEnabled: true },
    )
    expect(state.tier).toBe('mastered')

    const masteredDue = new Date(state.dueAt)
    state = applyReview(state, { correct: true, source: 'learn' }, { now: masteredDue })
    expect(state.tier).toBe('mastered')
    expect(state.dueAt).toBe(addLocalDays(masteredDue, 30).getTime())
  })

  it('does not promote extra early practice', () => {
    const learned = applyReview(undefined, { correct: true, source: 'learn' }, { now: at(2026, 5, 1, 9) })
    const early = applyReview(learned, { correct: true, source: 'learn' }, { now: at(2026, 5, 1, 11) })
    expect(early.tier).toBe('learning')
    expect(early.dueAt).toBe(learned.dueAt)
    expect(early.correctCount).toBe(2)
  })

  it('allows at most one promotion per card per day', () => {
    const learned = applyReview(undefined, { correct: true, source: 'learn' }, { now: at(2026, 5, 2, 9) })
    expect(learned.lastPromotedOn).toBe(localDayKey(at(2026, 5, 2)))
    const again = applyReview(learned, { correct: true, source: 'learn' }, { now: at(2026, 5, 2, 16) })
    expect(again.tier).toBe('learning')
  })

  it('does not demote overdue cards just for being late', () => {
    const daily = review({
      tier: 'daily2',
      dueAt: at(2026, 6, 1).getTime(),
      lastCountedOn: '2026-05-31',
    })
    const now = at(2026, 6, 4, 12)
    expect(isDue(daily, now)).toBe(true)
    const next = applyReview(daily, { correct: true, source: 'learn' }, { now })
    expect(next.tier).toBe('daily3')
  })
})

describe('applyReview misses and hints', () => {
  it('restarts the daily streak after a miss in Learning or Daily', () => {
    const daily = review({
      tier: 'daily2',
      dueAt: at(2026, 6, 10).getTime(),
      lastCountedOn: '2026-06-09',
    })
    const next = applyReview(daily, { correct: false, source: 'learn' }, { now: at(2026, 6, 10, 11) })
    expect(next.tier).toBe('learning')
    expect(next.dueAt).toBe(startOfNextLocalDay(at(2026, 6, 10)).getTime())
  })

  it('drops one tier after a miss at Known or above', () => {
    const strong = review({
      tier: 'strong',
      dueAt: at(2026, 6, 10).getTime(),
      lastCountedOn: '2026-05-27',
    })
    const next = applyReview(strong, { correct: false, source: 'learn' }, { now: at(2026, 6, 10, 11) })
    expect(next.tier).toBe('known')
    expect(next.dueAt).toBe(startOfNextLocalDay(at(2026, 6, 10)).getTime())
  })

  it('allows at most one demotion per card per day', () => {
    const known = review({
      tier: 'known',
      dueAt: at(2026, 6, 10).getTime(),
      lastCountedOn: '2026-06-03',
    })
    const first = applyReview(known, { correct: false, source: 'learn' }, { now: at(2026, 6, 10, 11) })
    const second = applyReview(first, { correct: false, source: 'learn' }, { now: at(2026, 6, 10, 18) })
    expect(first.tier).toBe('daily3')
    expect(second.tier).toBe('daily3')
  })

  it('does not promote hinted or overridden answers', () => {
    const daily = review({
      tier: 'daily1',
      dueAt: at(2026, 6, 10).getTime(),
      lastCountedOn: '2026-06-09',
    })
    const next = applyReview(
      daily,
      { correct: true, hinted: true, source: 'learn' },
      { now: at(2026, 6, 10, 11) },
    )
    expect(next.tier).toBe('daily1')
    expect(next.dueAt).toBe(startOfNextLocalDay(at(2026, 6, 10)).getTime())
    expect(next.correctCount).toBe(0)
  })

  it('does not promote a same-session retry after a miss', () => {
    const learned = applyReview(undefined, { correct: true, source: 'learn' }, { now: at(2026, 6, 11, 9) })
    const missed = applyReview(learned, { correct: false, source: 'learn' }, { now: at(2026, 6, 11, 16) })
    const retry = applyReview(
      missed,
      { correct: true, source: 'learn', practiceOnly: true },
      { now: at(2026, 6, 11, 16) },
    )
    expect(missed.tier).toBe('learning')
    expect(retry.tier).toBe('learning')
    expect(retry.dueAt).toBe(missed.dueAt)
  })
})

describe('written recall gates and flashcards', () => {
  it('holds Daily 3 until a written English to Mandarin recall when written answers are enabled', () => {
    const daily3 = review({
      tier: 'daily3',
      dueAt: at(2026, 7, 1).getTime(),
      lastCountedOn: '2026-06-30',
      hadWrittenEnZh: false,
    })
    const blocked = applyReview(
      daily3,
      { correct: true, source: 'learn', writtenEnZh: false },
      { now: at(2026, 7, 1, 10), writtenEnabled: true },
    )
    expect(blocked.tier).toBe('daily3')

    const passed = applyReview(
      daily3,
      { correct: true, source: 'learn', writtenEnZh: true },
      { now: at(2026, 7, 1, 10), writtenEnabled: true },
    )
    expect(passed.tier).toBe('known')
  })

  it('requires written recall at the Mastered check when written answers are enabled', () => {
    const strong = review({
      tier: 'strong',
      dueAt: at(2026, 7, 8).getTime(),
      lastCountedOn: '2026-06-24',
      hadWrittenEnZh: true,
    })
    const blocked = applyReview(
      strong,
      { correct: true, source: 'learn', writtenEnZh: false },
      { now: at(2026, 7, 8, 10), writtenEnabled: true },
    )
    expect(blocked.tier).toBe('strong')
  })

  it('lets Flashcards Know promote only through the daily phase', () => {
    const daily3 = review({
      tier: 'daily3',
      dueAt: at(2026, 7, 2).getTime(),
      lastCountedOn: '2026-07-01',
      hadWrittenEnZh: true,
    })
    const next = applyReview(daily3, { correct: true, source: 'flashcards' }, { now: at(2026, 7, 2, 10) })
    expect(next.tier).toBe('daily3')
    expect(next.dueAt).toBe(startOfNextLocalDay(at(2026, 7, 2)).getTime())
  })

  it('counts Flashcards Still learning as a miss', () => {
    const known = review({
      tier: 'known',
      dueAt: at(2026, 7, 2).getTime(),
      lastCountedOn: '2026-06-25',
    })
    const next = applyReview(known, { correct: false, source: 'flashcards' }, { now: at(2026, 7, 2, 10) })
    expect(next.tier).toBe('daily3')
  })
})

describe('queue, counts, and migration helpers', () => {
  it('serves overdue and due cards before new cards', () => {
    const now = at(2026, 8, 10, 12)
    const cards = [{ id: 'new' }, { id: 'later' }, { id: 'overdue' }, { id: 'due' }]
    const reviews: Record<string, CardReview> = {
      later: review({ tier: 'known', dueAt: at(2026, 8, 20).getTime() }),
      overdue: review({ tier: 'daily1', dueAt: at(2026, 8, 8).getTime() }),
      due: review({ tier: 'learning', dueAt: at(2026, 8, 10, 9).getTime() }),
    }
    const queue = selectLearnQueue(cards, (id) => reviews[id], now)
    expect(queue.map((card) => card.id)).toEqual(['overdue', 'due', 'new'])
  })

  it('counts due today including new cards and later-today reviews', () => {
    const now = at(2026, 8, 10, 8)
    expect(isDueToday(undefined, now)).toBe(true)
    expect(isDueToday(review({ tier: 'learning', dueAt: at(2026, 8, 10, 14).getTime() }), now)).toBe(true)
    expect(isDueToday(review({ tier: 'known', dueAt: at(2026, 8, 11).getTime() }), now)).toBe(false)
    const counts = countByTier(
      [{ id: 'a' }, { id: 'b' }],
      (id) => (id === 'b' ? review({ tier: 'known' }) : undefined),
    )
    expect(counts.new).toBe(1)
    expect(counts.known).toBe(1)
  })

  it('spreads migrated due dates and does not start anyone at Mastered', () => {
    const now = at(2026, 8, 10, 12)
    const learning = migratedReview('learning', 'ni-hao', now)
    const known = migratedReview('known', 'xie-xie', now)
    expect(learning.tier).toBe('learning')
    expect(known.tier).toBe('known')
    expect(known.tier).not.toBe('mastered')
    expect(learning.dueAt).toBeGreaterThanOrEqual(at(2026, 8, 10, 0).getTime())
    expect(known.dueAt).toBeLessThan(at(2026, 8, 15, 0).getTime())
  })
})
