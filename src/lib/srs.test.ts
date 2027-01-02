import { describe, expect, it } from 'vitest'
import type { CardProgress, CardReview } from '../types'
import {
  addLocalDays,
  applyCardProgress,
  applyCharacterReview,
  applyReview,
  countByTier,
  countDueToday,
  emptyProgress,
  emptyReview,
  isDue,
  localDayKey,
  migratedReview,
  selectLearnQueue,
  startOfNextLocalDay,
  unlockCharacterReview,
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
  })

  it('walks Daily 1-3, then Known, Strong, and Mastered', () => {
    let state = applyReview(undefined, { correct: true, source: 'learn' }, { now: at(2026, 4, 1, 9) })
    state = applyReview(state, { correct: true, source: 'learn' }, { now: at(2026, 4, 2, 9) })
    state = applyReview(state, { correct: true, source: 'learn' }, { now: at(2026, 4, 3, 9) })
    state = applyReview(state, { correct: true, source: 'learn' }, { now: at(2026, 4, 4, 9) })
    state = applyReview(
      state,
      { correct: true, source: 'learn', writtenEnZh: true },
      { now: at(2026, 4, 5, 9), writtenEnabled: true },
    )
    expect(state.tier).toBe('known')

    state = applyReview(state, { correct: true, source: 'learn' }, { now: new Date(state.dueAt) })
    expect(state.tier).toBe('strong')

    state = applyReview(
      state,
      { correct: true, source: 'learn', writtenEnZh: true },
      { now: new Date(state.dueAt), writtenEnabled: true },
    )
    expect(state.tier).toBe('mastered')
    expect(state.dueAt).toBe(addLocalDays(new Date(state.lastReviewedAt ?? 0), 7).getTime())

    const firstMastered = new Date(state.dueAt)
    state = applyReview(state, { correct: true, source: 'learn' }, { now: firstMastered })
    expect(state.tier).toBe('mastered')
    expect(state.dueAt).toBe(addLocalDays(firstMastered, 14).getTime())
  })

  it('does not promote extra early practice', () => {
    const learned = applyReview(undefined, { correct: true, source: 'learn' }, { now: at(2026, 5, 1, 9) })
    const early = applyReview(learned, { correct: true, source: 'learn' }, { now: at(2026, 5, 1, 11) })
    expect(early.tier).toBe('learning')
    expect(early.dueAt).toBe(learned.dueAt)
  })

  it('allows at most one promotion per card per day', () => {
    const learned = applyReview(undefined, { correct: true, source: 'learn' }, { now: at(2026, 5, 2, 9) })
    expect(learned.lastPromotedOn).toBe(localDayKey(at(2026, 5, 2)))
    const again = applyReview(learned, { correct: true, source: 'learn' }, { now: at(2026, 5, 2, 16) })
    expect(again.tier).toBe('learning')
  })
})

describe('applyReview misses and hints', () => {
  it('keeps Learning and Daily tiers after a miss and makes the card due the next day', () => {
    const daily = review({
      tier: 'daily2',
      dueAt: at(2026, 6, 10).getTime(),
      lastCountedOn: '2026-06-09',
    })
    const next = applyReview(daily, { correct: false, source: 'learn' }, { now: at(2026, 6, 10, 11) })
    expect(next.tier).toBe('daily2')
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

  it('does not promote hinted answers or same-session retries', () => {
    const daily = review({
      tier: 'daily1',
      dueAt: at(2026, 6, 10).getTime(),
      lastCountedOn: '2026-06-09',
    })
    const hinted = applyReview(
      daily,
      { correct: true, hinted: true, source: 'learn' },
      { now: at(2026, 6, 10, 11) },
    )
    expect(hinted.tier).toBe('daily1')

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

describe('character track', () => {
  it('unlocks when the pinyin track reaches Strong', () => {
    const progress = emptyProgress()
    progress.pinyin = review({
      tier: 'known',
      dueAt: at(2026, 7, 1).getTime(),
      lastCountedOn: '2026-06-24',
    })
    const next = applyCardProgress(
      progress,
      { correct: true, source: 'learn', track: 'pinyin' },
      { now: at(2026, 7, 1, 10) },
    )
    expect(next.pinyin.tier).toBe('strong')
    expect(next.characters.tier).toBe('new')
    expect(next.characters.dueAt).toBe(addLocalDays(at(2026, 7, 1, 10), 1).getTime())
  })

  it('keeps the first character stage after a miss and demotes later stages', () => {
    const unlocked = unlockCharacterReview(at(2026, 7, 1, 10))
    const firstMiss = applyCharacterReview(
      { ...unlocked, dueAt: at(2026, 7, 2).getTime() },
      { correct: false, source: 'learn', track: 'characters' },
      { now: at(2026, 7, 2, 11) },
    )
    expect(firstMiss.tier).toBe('new')

    const later = applyCharacterReview(
      { ...firstMiss, tier: 'review2', dueAt: at(2026, 7, 4).getTime(), lastCountedOn: '2026-07-02' },
      { correct: false, source: 'learn', track: 'characters' },
      { now: at(2026, 7, 4, 11) },
    )
    expect(later.tier).toBe('new')
  })

  it('advances the three character reviews and requires production at Mastered', () => {
    let character = unlockCharacterReview(at(2026, 7, 1, 10))
    character = applyCharacterReview(
      character,
      { correct: true, source: 'learn', track: 'characters', characterProduction: true },
      { now: new Date(character.dueAt) },
    )
    expect(character.tier).toBe('review2')
    character = applyCharacterReview(
      { ...character, dueAt: at(2026, 7, 4).getTime() },
      { correct: true, source: 'learn', track: 'characters' },
      { now: at(2026, 7, 4, 10) },
    )
    expect(character.tier).toBe('review3')
    character = applyCharacterReview(
      { ...character, dueAt: at(2026, 7, 8).getTime() },
      { correct: true, source: 'learn', track: 'characters', characterProduction: true },
      { now: at(2026, 7, 8, 10) },
    )
    expect(character.tier).toBe('mastered')

    const blocked = applyCharacterReview(
      { ...character, dueAt: at(2026, 7, 15).getTime(), lastCountedOn: '2026-07-08' },
      { correct: true, source: 'learn', track: 'characters', characterProduction: false },
      { now: at(2026, 7, 15, 10) },
    )
    expect(blocked.tier).toBe('mastered')
    expect(blocked.maintenanceStep).toBe(0)
  })

  it('does not change the pinyin track when a character exercise is missed', () => {
    const progress = emptyProgress()
    progress.pinyin = review({ tier: 'strong', dueAt: at(2026, 8, 1).getTime() })
    progress.characters = { ...unlockCharacterReview(at(2026, 7, 20)), dueAt: at(2026, 8, 1).getTime() }
    const next = applyCardProgress(
      progress,
      { correct: false, source: 'learn', track: 'characters' },
      { now: at(2026, 8, 1, 10) },
    )
    expect(next.pinyin.tier).toBe('strong')
    expect(next.characters.tier).toBe('new')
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
  })

  it('counts Flashcards Still learning as a miss without dropping a Daily tier', () => {
    const daily = review({
      tier: 'daily2',
      dueAt: at(2026, 7, 2).getTime(),
      lastCountedOn: '2026-07-01',
    })
    const next = applyReview(daily, { correct: false, source: 'flashcards' }, { now: at(2026, 7, 2, 10) })
    expect(next.tier).toBe('daily2')
  })
})

describe('queue, counts, and migration helpers', () => {
  it('serves due items from both tracks before new pinyin cards', () => {
    const now = at(2026, 8, 10, 12)
    const cards = [{ id: 'new' }, { id: 'later' }, { id: 'overdue' }, { id: 'chars' }]
    const reviews: Record<string, CardProgress> = {
      later: {
        ...emptyProgress(),
        pinyin: review({ tier: 'known', dueAt: at(2026, 8, 20).getTime() }),
      },
      overdue: {
        ...emptyProgress(),
        pinyin: review({ tier: 'daily1', dueAt: at(2026, 8, 8).getTime() }),
      },
      chars: {
        pinyin: review({ tier: 'strong', dueAt: at(2026, 8, 20).getTime() }),
        characters: { ...unlockCharacterReview(at(2026, 8, 1)), dueAt: at(2026, 8, 9).getTime() },
      },
    }
    const queue = selectLearnQueue(cards, (id) => reviews[id], now)
    expect(queue.map((item) => `${item.id}:${item.track}`)).toEqual([
      'overdue:pinyin',
      'chars:characters',
      'new:pinyin',
    ])
  })

  it('counts pinyin tiers and keeps migrated cards off Mastered', () => {
    const counts = countByTier(
      [{ id: 'a' }, { id: 'b' }],
      (id) =>
        id === 'b'
          ? { ...emptyProgress(), pinyin: review({ tier: 'known' }) }
          : undefined,
    )
    expect(counts.new).toBe(1)
    expect(counts.known).toBe(1)
    expect(isDue(undefined, at(2026, 8, 10))).toBe(true)
    expect(
      countDueToday(
        [{ id: 'fresh' }, { id: 'due' }],
        (id) =>
          id === 'due'
            ? { ...emptyProgress(), pinyin: review({ tier: 'learning', dueAt: at(2026, 8, 10, 9).getTime() }) }
            : emptyProgress(),
        at(2026, 8, 10, 12),
      ),
    ).toEqual({ pinyin: 1, characters: 0, total: 1 })
    const daily = migratedReview('daily1', 'xie-xie', at(2026, 8, 10, 12))
    expect(daily.tier).toBe('daily1')
  })
})
