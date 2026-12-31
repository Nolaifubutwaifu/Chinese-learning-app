import { describe, expect, it } from 'vitest'
import { defaultProgress, migrateProgress } from './storage'

describe('migrateProgress', () => {
  const now = new Date(2026, 7, 10, 12, 0, 0, 0)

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
    expect(migrated.version).toBe(2)
    expect(migrated.starred).toEqual(['ni-hao', 'xie-xie'])
    expect(migrated.matchBestMs).toBe(12345)
    expect(migrated.theme).toBe('light')
    expect(migrated.flashcardOptions.shuffle).toBe(true)
    expect(migrated.learnOptions.written).toBe(false)
  })

  it('maps familiar and still-learning cards to Learning', () => {
    const migrated = migrateProgress(
      {
        mastery: { apple: 'still_learning', idle: 'not_started' },
        learn: { tea: 'familiar' },
      },
      now,
    )
    expect(migrated.reviews.apple?.tier).toBe('learning')
    expect(migrated.reviews.tea?.tier).toBe('learning')
    expect(migrated.reviews.idle).toBeUndefined()
  })

  it('maps previously mastered cards to Known and spreads due dates', () => {
    const migrated = migrateProgress(
      {
        mastery: { one: 'mastered', two: 'mastered', three: 'mastered' },
        learn: { one: 'mastered', four: 'mastered' },
      },
      now,
    )
    expect(migrated.reviews.one?.tier).toBe('known')
    expect(migrated.reviews.two?.tier).toBe('known')
    expect(migrated.reviews.four?.tier).toBe('known')
    expect(Object.values(migrated.reviews).every((review) => review.tier !== 'mastered')).toBe(true)
    const dueDays = new Set(
      Object.values(migrated.reviews).map((review) => new Date(review.dueAt).getDate()),
    )
    expect(dueDays.size).toBeGreaterThan(1)
  })

  it('reads v2 review records field by field', () => {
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
          broken: { tier: 'nope' },
        },
        matchBestMs: null,
        theme: 'dark',
      },
      now,
    )
    expect(migrated.starred).toEqual(['keep-me'])
    expect(migrated.reviews['ni-hao']?.tier).toBe('daily2')
    expect(migrated.reviews['ni-hao']?.hadWrittenEnZh).toBe(true)
    expect(migrated.reviews.broken).toBeUndefined()
    expect(migrated.flashcardOptions.audioEnabled).toBe(defaultProgress.flashcardOptions.audioEnabled)
  })
})
