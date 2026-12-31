import { describe, expect, it } from 'vitest'
import type { Flashcard } from '../types'
import { filterCards, normalizeDeckFilter } from './cards'

const cards: Flashcard[] = [
  {
    id: 'apple',
    type: 'word',
    hanzi: '苹果',
    pinyin: 'píngguǒ',
    pinyinPlain: 'ping guo',
    english: 'apple',
    category: 'Food & Drink',
    addedAt: '2026-01-01',
  },
  {
    id: 'want-apple',
    type: 'phrase',
    hanzi: '我要苹果',
    pinyin: 'wǒ yào píngguǒ',
    pinyinPlain: 'wo yao ping guo',
    english: 'I want an apple',
    category: 'Food & Drink',
    addedAt: '2026-01-01',
  },
  {
    id: 'station',
    type: 'word',
    hanzi: '车站',
    pinyin: 'chēzhàn',
    pinyinPlain: 'che zhan',
    english: 'station',
    category: 'Getting Around & Locations',
    addedAt: '2026-01-01',
  },
]

describe('filterCards', () => {
  it('combines category and type with AND', () => {
    const foodWords = filterCards(cards, { kind: 'category', category: 'Food & Drink', type: 'words' }, [])
    expect(foodWords.map((card) => card.id)).toEqual(['apple'])

    const foodPhrases = filterCards(
      cards,
      { kind: 'category', category: 'Food & Drink', type: 'phrases' },
      [],
    )
    expect(foodPhrases.map((card) => card.id)).toEqual(['want-apple'])
  })

  it('keeps starred cards inside the active type filter', () => {
    const starredWords = filterCards(cards, { kind: 'starred', type: 'words' }, ['apple', 'want-apple'])
    expect(starredWords.map((card) => card.id)).toEqual(['apple'])
  })

  it('normalizes legacy exclusive word and phrase filters', () => {
    expect(normalizeDeckFilter({ kind: 'words' })).toEqual({ kind: 'all', type: 'words' })
    expect(normalizeDeckFilter({ kind: 'category', category: 'Food & Drink' })).toEqual({
      kind: 'category',
      category: 'Food & Drink',
      type: 'all',
    })
  })
})
