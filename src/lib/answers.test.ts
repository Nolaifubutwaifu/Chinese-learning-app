import { describe, expect, it } from 'vitest'
import type { Flashcard } from '../types'
import { matchesEnglishAnswer } from './answers'

const card: Flashcard = {
  id: 'dongxi',
  type: 'word',
  hanzi: '东西',
  pinyin: 'dōngxi',
  pinyinPlain: 'dong xi',
  english: 'thing; stuff',
  category: 'Basics',
  addedAt: '2026-01-01',
}

describe('matchesEnglishAnswer', () => {
  it('accepts semicolon variants, optional to/a/the, and compact spacing', () => {
    expect(matchesEnglishAnswer('thing', card)).toBe(true)
    expect(matchesEnglishAnswer('stuff', card)).toBe(true)
    expect(matchesEnglishAnswer('a thing', card)).toBe(true)
    expect(
      matchesEnglishAnswer('look', {
        ...card,
        english: 'to look at; to watch; to read',
      }),
    ).toBe(false)
    expect(
      matchesEnglishAnswer('look at', {
        ...card,
        english: 'to look at; to watch; to read',
      }),
    ).toBe(true)
    expect(
      matchesEnglishAnswer('to look at', {
        ...card,
        english: 'to look at; to watch; to read',
      }),
    ).toBe(true)
  })
})
