import { describe, expect, it } from 'vitest'
import { applyKnownWords, progressForKnownWord } from './knownProgress'

describe('known word placement', () => {
  const now = new Date(2026, 11, 31, 10, 0, 0, 0)

  it('places a word at the chosen tier and spreads due dates', () => {
    const first = progressForKnownWord('ni-hao', 'known', now)
    const second = progressForKnownWord('xie-xie', 'known', now)
    expect(first.pinyin.tier).toBe('known')
    expect(first.characters.tier).toBe('locked')
    expect(first.pinyin.dueAt).toBeGreaterThan(now.getTime())
    expect(second.pinyin.dueAt).toBeGreaterThan(now.getTime())
  })

  it('unlocks characters at Strong and leaves other cards unchanged', () => {
    const reviews = applyKnownWords({ keep: progressForKnownWord('keep', 'daily1', now) }, ['apple'], 'strong', now)
    expect(reviews.apple?.pinyin.tier).toBe('strong')
    expect(reviews.apple?.characters.tier).toBe('new')
    expect(reviews.keep?.pinyin.tier).toBe('daily1')
  })
})
