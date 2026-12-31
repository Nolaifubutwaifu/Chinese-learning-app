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
    expect(migrated.version).toBe(3)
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

  it('moves v2 review state onto the pinyin track', () => {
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
    expect(migrated.reviews.strong?.pinyin.tier).toBe('strong')
    expect(migrated.reviews.strong?.characters.tier).toBe('new')
    expect(migrated.flashcardOptions.audioEnabled).toBe(defaultProgress.flashcardOptions.audioEnabled)
  })
})
