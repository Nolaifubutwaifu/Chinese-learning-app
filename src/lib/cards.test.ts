import { describe, expect, it } from 'vitest'
import type { Flashcard } from '../types'
import { flashcards, filterCards, normalizeDeckFilter, toggleTypeFilter } from './cards'
import { WRONG_GLOSS_CARD_IDS } from './wrongGlossReset'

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
    hskLevel: 1,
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
    hskLevel: 2,
  },
]

describe('filterCards', () => {
  it('combines category and type with AND', () => {
    const foodWords = filterCards(
      cards,
      { kind: 'category', category: 'Food & Drink', type: 'words', hsk: 'all' },
      [],
    )
    expect(foodWords.map((card) => card.id)).toEqual(['apple'])

    const foodPhrases = filterCards(
      cards,
      { kind: 'category', category: 'Food & Drink', type: 'phrases', hsk: 'all' },
      [],
    )
    expect(foodPhrases.map((card) => card.id)).toEqual(['want-apple'])
  })

  it('shows every type when no type filter is selected', () => {
    const food = filterCards(cards, { kind: 'category', category: 'Food & Drink', type: 'all', hsk: 'all' }, [])
    expect(food.map((card) => card.id)).toEqual(['apple', 'want-apple'])
  })

  it('combines HSK level with category and type', () => {
    const hsk1FoodWords = filterCards(
      cards,
      { kind: 'category', category: 'Food & Drink', type: 'words', hsk: '1' },
      [],
    )
    expect(hsk1FoodWords.map((card) => card.id)).toEqual(['apple'])

    const nonHsk = filterCards(cards, { kind: 'all', type: 'all', hsk: 'none' }, [])
    expect(nonHsk.map((card) => card.id)).toEqual(['want-apple'])
  })

  it('keeps starred cards inside the active type filter', () => {
    const starredWords = filterCards(
      cards,
      { kind: 'starred', type: 'words', hsk: 'all' },
      ['apple', 'want-apple'],
    )
    expect(starredWords.map((card) => card.id)).toEqual(['apple'])
  })

  it('normalizes legacy exclusive word and phrase filters', () => {
    expect(normalizeDeckFilter({ kind: 'words' })).toEqual({ kind: 'all', type: 'words', hsk: 'all' })
    expect(normalizeDeckFilter({ kind: 'category', category: 'Food & Drink' })).toEqual({
      kind: 'category',
      category: 'Food & Drink',
      type: 'all',
      hsk: 'all',
    })
  })

  it('toggles a type choice off to show every type again', () => {
    expect(toggleTypeFilter('all', 'words')).toBe('words')
    expect(toggleTypeFilter('words', 'words')).toBe('all')
    expect(toggleTypeFilter('words', 'phrases')).toBe('phrases')
  })
})

describe('HSK deck', () => {
  it('keeps unique hanzi and tags official HSK 1-3 cards', () => {
    const hanzi = flashcards.map((card) => card.hanzi)
    expect(new Set(hanzi).size).toBe(flashcards.length)
    expect(flashcards.length).toBeGreaterThan(1000)
    expect(flashcards.filter((card) => card.hskLevel === 1).length).toBe(300)
    expect(flashcards.filter((card) => card.hskLevel === 2).length).toBe(197)
    expect(flashcards.filter((card) => card.hskLevel === 3).length).toBe(491)
    expect(flashcards.find((card) => card.id === 'ni-hao')?.hskLevel).toBe(1)
    expect(flashcards.find((card) => card.id === 'pingguo')?.hskLevel).toBe(1)
  })

  it('keeps corrected HSK glosses and synonym usage notes', () => {
    const byId = new Map(flashcards.map((card) => [card.id, card]))
    expect(byId.get('dongxi-949fb2')?.english).toBe('thing; stuff')
    expect(byId.get('kan-5f386e')?.english).toBe('to look at; to watch; to read')
    expect(byId.get('guo-e19e21')?.notes).toContain('过 guo: experienced-action particle')
    expect(byId.get('hua-9be461')?.english).toContain('to spend')
    expect(byId.get('keyi-791761')?.notes).toContain('Compare 能')
    expect(byId.get('miantiao')?.notes).toContain('Same as 面条儿')
    expect(byId.get('ruguo-24a9af')?.category).toBe('Grammar words')
    expect(byId.get('bu-tong-b3d980')?.type).toBe('word')
    expect(WRONG_GLOSS_CARD_IDS).toHaveLength(57)
    expect(WRONG_GLOSS_CARD_IDS.every((id) => byId.has(id))).toBe(true)
  })
})
