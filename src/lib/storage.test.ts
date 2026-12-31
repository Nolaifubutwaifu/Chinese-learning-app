import { describe, expect, it } from 'vitest'
import { addLocalDays, startOfLocalDay } from './srs'
import { defaultProgress, migrateProgress } from './storage'

describe('migrateProgress', () => {
  const now = new Date(2026, 7, 10, 12, 0, 0, 0)
  const tomorrow = addLocalDays(now, 1).getTime()
  const dayAfter = addLocalDays(now, 2).getTime()

  function expectDaily1Soon(dueAt: number | undefined) {
    expect(dueAt === tomorrow || dueAt === dayAfter).toBe(true)
    expect(dueAt ?? 0).toBeGreaterThan(startOfLocalDay(now).getTime())
  }

  it('keeps stars and settings from v1 progress', () => {
    const migrated = migrateProgress(
      {
        starred: ['ni-hao', 'xie-xie'],
        mastery: { 'ni-hao': 'still_learning' },
        learn: { 'ni-hao': 'familiar' },
        matchBestMs: 12345,
        theme: 'light',
        flashcardOptions: { shuffle: true },
        learnOptions: { written: false },
      },
      now,
    )
    expect(migrated.version).toBe(6)
    expect(migrated.learnOptions.dailyNewLimit).toBe(50)
    expect(migrated.snoozedUntil).toEqual({})
    expect(migrated.starred).toEqual(['ni-hao', 'xie-xie'])
    expect(migrated.matchBestMs).toBe(12345)
    expect(migrated.theme).toBe('light')
    expect(migrated.flashcardOptions.shuffle).toBe(true)
    expect(migrated.learnOptions.written).toBe(false)
  })

  it('maps familiar cards onto the pinyin track and leaves characters locked', () => {
    const migrated = migrateProgress(
      {
        mastery: { apple: 'still_learning', idle: 'not_started' },
        learn: { tea: 'familiar' },
      },
      now,
    )
    expect(migrated.reviews.apple?.pinyin.tier).toBe('learning')
    expect(migrated.reviews.apple?.characters.tier).toBe('locked')
    expect(migrated.reviews.tea?.pinyin.tier).toBe('learning')
    expect(migrated.reviews.idle).toBeUndefined()
  })

  it('maps previously mastered v1 cards to pinyin Daily 1 with characters locked', () => {
    const migrated = migrateProgress(
      {
        mastery: { one: 'mastered', two: 'mastered' },
        learn: { one: 'mastered', four: 'mastered' },
      },
      now,
    )
    for (const id of ['one', 'two', 'four']) {
      expect(migrated.reviews[id]?.pinyin.tier).toBe('daily1')
      expect(migrated.reviews[id]?.characters.tier).toBe('locked')
      expectDaily1Soon(migrated.reviews[id]?.pinyin.dueAt)
    }
  })

  it('maps previously migrated v2 Known cards to Daily 1 and leaves other v2 tiers unchanged', () => {
    const migrated = migrateProgress(
      {
        version: 2,
        starred: ['keep-me'],
        reviews: {
          'ni-hao': {
            tier: 'daily2',
            dueAt: 100,
            lastReviewedAt: 50,
            lastCountedOn: '2026-08-09',
            lastPromotedOn: '2026-08-09',
            lastDemotedOn: null,
            reviewCount: 4,
            correctCount: 3,
            lapseCount: 1,
            hadWrittenEnZh: true,
          },
          known: {
            tier: 'known',
            dueAt: 200,
            lastReviewedAt: 50,
            lastCountedOn: '2026-08-01',
            lastPromotedOn: '2026-08-01',
            lastDemotedOn: null,
            reviewCount: 2,
            correctCount: 2,
            lapseCount: 0,
            hadWrittenEnZh: true,
          },
          strong: {
            tier: 'strong',
            dueAt: 200,
            lastReviewedAt: 50,
            lastCountedOn: '2026-08-01',
            lastPromotedOn: '2026-08-01',
            lastDemotedOn: null,
            reviewCount: 8,
            correctCount: 8,
            lapseCount: 0,
            hadWrittenEnZh: true,
          },
        },
        matchBestMs: null,
        theme: 'dark',
      },
      now,
    )
    expect(migrated.starred).toEqual(['keep-me'])
    expect(migrated.reviews['ni-hao']?.pinyin.tier).toBe('daily2')
    expect(migrated.reviews['ni-hao']?.characters.tier).toBe('locked')
    expect(migrated.reviews.known?.pinyin.tier).toBe('daily1')
    expect(migrated.reviews.known?.characters.tier).toBe('locked')
    expectDaily1Soon(migrated.reviews.known?.pinyin.dueAt)
    expect(migrated.reviews.strong?.pinyin.tier).toBe('strong')
    expect(migrated.reviews.strong?.characters.tier).toBe('new')
    expect(migrated.flashcardOptions.audioEnabled).toBe(defaultProgress.flashcardOptions.audioEnabled)
  })

  it('does not remigrate already migrated v3 Known cards', () => {
    const migrated = migrateProgress(
      {
        version: 3,
        starred: [],
        reviews: {
          kept: {
            pinyin: {
              tier: 'known',
              dueAt: 999,
              lastReviewedAt: 50,
              lastCountedOn: '2026-08-01',
              lastPromotedOn: '2026-08-01',
              lastDemotedOn: null,
              reviewCount: 6,
              correctCount: 6,
              lapseCount: 0,
              hadWrittenEnZh: true,
              maintenanceStep: 0,
            },
            characters: {
              tier: 'locked',
              dueAt: 0,
              unlockedAt: null,
              lastReviewedAt: null,
              lastCountedOn: null,
              lastPromotedOn: null,
              lastDemotedOn: null,
              reviewCount: 0,
              correctCount: 0,
              lapseCount: 0,
              maintenanceStep: 0,
              lastExercise: null,
            },
          },
        },
        matchBestMs: null,
        theme: 'dark',
      },
      now,
    )
    expect(migrated.version).toBe(6)
    expect(migrated.learnOptions.dailyNewLimit).toBe(50)
    expect(migrated.reviews.kept?.pinyin.tier).toBe('known')
    expect(migrated.reviews.kept?.pinyin.dueAt).toBe(999)
    expect(migrated.reviews.kept?.characters.tier).toBe('locked')
    expect(migrated.snoozedUntil).toEqual({})
  })

  it('keeps active snoozes from v4 progress and drops expired ones', () => {
    const until = addLocalDays(now, 30).getTime()
    const migrated = migrateProgress(
      {
        version: 4,
        starred: ['diet'],
        reviews: {},
        snoozedUntil: {
          diet: until,
          expired: addLocalDays(now, -1).getTime(),
        },
        matchBestMs: null,
        theme: 'dark',
      },
      now,
    )
    expect(migrated.starred).toEqual(['diet'])
    expect(migrated.version).toBe(6)
    expect(migrated.snoozedUntil).toEqual({ diet: until })
    expect(migrated.dailyLearn.introducedIds).toEqual([])
  })

  it('resets wrong-gloss cards from v5 and leaves stars, snoozes, and other cards alone', () => {
    const until = addLocalDays(now, 30).getTime()
    const keptReview = {
      pinyin: {
        tier: 'known' as const,
        dueAt: 999,
        lastReviewedAt: 50,
        lastCountedOn: '2026-08-01',
        lastPromotedOn: '2026-08-01',
        lastDemotedOn: null,
        reviewCount: 6,
        correctCount: 6,
        lapseCount: 0,
        hadWrittenEnZh: true,
        maintenanceStep: 0,
      },
      characters: {
        tier: 'mastered' as const,
        dueAt: 888,
        unlockedAt: 10,
        lastReviewedAt: 50,
        lastCountedOn: '2026-08-01',
        lastPromotedOn: '2026-08-01',
        lastDemotedOn: null,
        reviewCount: 4,
        correctCount: 4,
        lapseCount: 0,
        maintenanceStep: 1,
        lastExercise: 'recognition' as const,
      },
    }
    const migrated = migrateProgress(
      {
        version: 5,
        starred: ['dongxi-949fb2', 'ni-hao'],
        reviews: {
          'dongxi-949fb2': keptReview,
          'ni-hao': keptReview,
        },
        snoozedUntil: { 'dongxi-949fb2': until, 'ni-hao': until },
        dailyLearn: {
          day: '2026-08-10',
          introducedIds: ['dongxi-949fb2', 'ni-hao'],
          missedIds: ['dongxi-949fb2', 'apple'],
        },
        matchBestMs: null,
        theme: 'dark',
      },
      now,
    )
    expect(migrated.version).toBe(6)
    expect(migrated.starred).toEqual(['dongxi-949fb2', 'ni-hao'])
    expect(migrated.snoozedUntil).toEqual({ 'dongxi-949fb2': until, 'ni-hao': until })
    expect(migrated.reviews['dongxi-949fb2']?.pinyin.tier).toBe('new')
    expect(migrated.reviews['dongxi-949fb2']?.pinyin.dueAt).toBe(0)
    expect(migrated.reviews['dongxi-949fb2']?.pinyin.reviewCount).toBe(0)
    expect(migrated.reviews['dongxi-949fb2']?.pinyin.lapseCount).toBe(0)
    expect(migrated.reviews['dongxi-949fb2']?.characters.tier).toBe('new')
    expect(migrated.reviews['dongxi-949fb2']?.characters.dueAt).toBe(0)
    expect(migrated.reviews['dongxi-949fb2']?.characters.reviewCount).toBe(0)
    expect(migrated.reviews['ni-hao']?.pinyin.tier).toBe('known')
    expect(migrated.reviews['ni-hao']?.characters.tier).toBe('mastered')
    expect(migrated.dailyLearn.introducedIds).toEqual(['ni-hao'])
    expect(migrated.dailyLearn.missedIds).toEqual(['apple'])
  })

  it('does not reset wrong-gloss cards again after progress is already v6', () => {
    const migrated = migrateProgress(
      {
        version: 6,
        starred: [],
        reviews: {
          'dongxi-949fb2': {
            pinyin: {
              tier: 'learning',
              dueAt: 123,
              lastReviewedAt: 50,
              lastCountedOn: '2026-08-10',
              lastPromotedOn: '2026-08-10',
              lastDemotedOn: null,
              reviewCount: 1,
              correctCount: 1,
              lapseCount: 0,
              hadWrittenEnZh: false,
              maintenanceStep: 0,
            },
            characters: {
              tier: 'locked',
              dueAt: 0,
              unlockedAt: null,
              lastReviewedAt: null,
              lastCountedOn: null,
              lastPromotedOn: null,
              lastDemotedOn: null,
              reviewCount: 0,
              correctCount: 0,
              lapseCount: 0,
              maintenanceStep: 0,
              lastExercise: null,
            },
          },
        },
        snoozedUntil: {},
        dailyLearn: { day: '2026-08-10', introducedIds: ['dongxi-949fb2'], missedIds: [] },
        matchBestMs: null,
        theme: 'dark',
      },
      now,
    )
    expect(migrated.reviews['dongxi-949fb2']?.pinyin.tier).toBe('learning')
    expect(migrated.reviews['dongxi-949fb2']?.pinyin.dueAt).toBe(123)
    expect(migrated.dailyLearn.introducedIds).toEqual(['dongxi-949fb2'])
  })

  it('keeps v5 reviews and daily new-word progress from the same local day', () => {
    const migrated = migrateProgress(
      {
        version: 5,
        starred: ['keep-me'],
        reviews: {},
        snoozedUntil: {},
        dailyLearn: {
          day: '2026-08-10',
          introducedIds: ['diet'],
          missedIds: ['apple'],
        },
        matchBestMs: 99,
        theme: 'dark',
        learnOptions: { dailyNewLimit: 12 },
      },
      now,
    )
    expect(migrated.starred).toEqual(['keep-me'])
    expect(migrated.matchBestMs).toBe(99)
    expect(migrated.learnOptions.dailyNewLimit).toBe(12)
    expect(migrated.dailyLearn).toEqual({
      day: '2026-08-10',
      introducedIds: ['diet'],
      missedIds: ['apple'],
    })
  })
})
