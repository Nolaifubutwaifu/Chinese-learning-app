import { describe, expect, it } from 'vitest'
import type { CardProgress, Flashcard } from '../types'
import { emptyProgress, unlockCharacterReview } from './srs'
import {
  batchGraduated,
  cycleBatchQueue,
  cycleDueBatchQueue,
  nextBatchStreak,
  nextDueBatch,
  nextNewBatch,
  pickPracticeItem,
  selectDueItems,
  selectPracticeItems,
} from './learnSession'
import {
  countNewToday,
  normalizeDailyLearn,
  remainingNewQuota,
  withIntroduced,
} from './learnDay'

function card(id: string): Flashcard {
  return {
    id,
    type: 'word',
    hanzi: id,
    pinyin: id,
    pinyinPlain: id,
    english: id,
    category: 'Test',
    addedAt: '2026-01-01',
  }
}

function at(year: number, month: number, day: number, hour = 10): Date {
  return new Date(year, month - 1, day, hour, 0, 0, 0)
}

describe('daily new-word limit', () => {
  it('resets introduced words at local midnight and counts only visible cards', () => {
    const morning = at(2026, 12, 31, 9)
    const nextDay = at(2027, 1, 1, 0)
    const started = withIntroduced(normalizeDailyLearn(null, morning), ['a', 'b'], morning)
    expect(started.introducedIds).toEqual(['a', 'b'])
    expect(normalizeDailyLearn(started, nextDay).introducedIds).toEqual([])
    expect(countNewToday([card('a'), card('c')], started.introducedIds)).toBe(1)
    expect(remainingNewQuota(48, 50)).toBe(2)
  })
})

describe('learn batches and practice', () => {
  const now = at(2026, 12, 31, 12)
  const cards = [card('due'), card('fresh-a'), card('fresh-b'), card('later')]
  const reviews: Record<string, CardProgress> = {
    due: {
      ...emptyProgress(),
      pinyin: { ...emptyProgress().pinyin, tier: 'learning', dueAt: now.getTime() - 1000 },
    },
    later: {
      ...emptyProgress(),
      pinyin: { ...emptyProgress().pinyin, tier: 'known', dueAt: now.getTime() + 86400000 },
    },
  }
  const getProgress = (id: string) => reviews[id] ?? emptyProgress()

  it('serves due reviews before introducing a limited new batch', () => {
    expect(selectDueItems(cards, getProgress, now).map((item) => item.card.id)).toEqual(['due'])
    const batch = nextNewBatch(cards, getProgress, [], 1, 8)
    expect(batch).toHaveLength(1)
    expect(batch[0]?.id === 'fresh-a' || batch[0]?.id === 'fresh-b').toBe(true)
  })

  it('caps unfinished new-word batches at 8', () => {
    const many = Array.from({ length: 12 }, (_, index) => card(`new-${index + 1}`))
    const batch = nextNewBatch(
      many,
      () => emptyProgress(),
      many.map((item) => item.id),
      50,
    )
    expect(batch).toHaveLength(8)
  })

  it('requires two correct answers in a row before a batch graduates', () => {
    expect(nextBatchStreak(1, false)).toBe(0)
    expect(nextBatchStreak(1, true)).toBe(2)
    expect(batchGraduated(['a', 'b'], { a: 2, b: 1 })).toBe(false)
    expect(batchGraduated(['a', 'b'], { a: 2, b: 2 })).toBe(true)
    const queue = cycleBatchQueue([card('a'), card('b')], { a: 2, b: 0 }, 'a')
    expect(queue.map((item) => item.card.id)).toEqual(['b'])
  })

  it('splits due reviews into the same batch size as new words and keeps missed items in the batch', () => {
    const dueItems = Array.from({ length: 10 }, (_, index) => ({
      card: card(`due-${index + 1}`),
      track: 'pinyin' as const,
    }))
    const firstBatch = nextDueBatch(dueItems, [], 8)
    expect(firstBatch.map((item) => item.card.id)).toEqual([
      'due-1',
      'due-2',
      'due-3',
      'due-4',
      'due-5',
      'due-6',
      'due-7',
      'due-8',
    ])
    const remaining = nextDueBatch(
      dueItems,
      firstBatch.map((item) => `${item.card.id}:${item.track}`),
      8,
    )
    expect(remaining.map((item) => item.card.id)).toEqual(['due-9', 'due-10'])

    const streaks = { 'due-1:pinyin': 2, 'due-2:pinyin': 0 }
    expect(batchGraduated(['due-1:pinyin', 'due-2:pinyin'], streaks)).toBe(false)
    const queue = cycleDueBatchQueue(firstBatch.slice(0, 2), streaks, 'due-1:pinyin')
    expect(queue.map((item) => `${item.card.id}:${item.track}`)).toEqual(['due-2:pinyin'])
  })

  it('builds a practice mix of today and not-yet-due reviews, skipping the previous word', () => {
    const studied = {
      ...reviews,
      'fresh-a': {
        ...emptyProgress(),
        pinyin: {
          ...emptyProgress().pinyin,
          tier: 'learning' as const,
          dueAt: now.getTime() + 3600000,
          lastReviewedAt: now.getTime(),
          lapseCount: 4,
        },
      },
    }
    const practice = selectPracticeItems(cards, (id) => studied[id] ?? emptyProgress(), ['fresh-a'], now)
    expect(practice.map((item) => item.card.id).sort()).toEqual(['fresh-a', 'later'])
    const picked = pickPracticeItem(practice, (id) => studied[id] ?? emptyProgress(), ['fresh-a'], 'later')
    expect(picked?.card.id).toBe('fresh-a')
  })

  it('includes unlocked character reviews that are not due', () => {
    const unlocked = {
      ...emptyProgress(),
      pinyin: { ...emptyProgress().pinyin, tier: 'strong' as const, dueAt: now.getTime() + 86400000 },
      characters: { ...unlockCharacterReview(now), dueAt: now.getTime() + 86400000 },
    }
    const practice = selectPracticeItems([card('chars')], () => unlocked, [], now)
    expect(practice.map((item) => item.track).sort()).toEqual(['characters', 'pinyin'])
  })
})
