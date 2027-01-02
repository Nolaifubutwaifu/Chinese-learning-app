import { describe, expect, it } from 'vitest'
import type { Flashcard } from '../types'
import { buildChoices, choicesConflict } from './distractors'

function card(id: string, english: string, hanzi = id): Flashcard {
  return {
    id,
    type: 'word',
    hanzi,
    pinyin: id,
    pinyinPlain: id,
    english,
    category: 'Test',
    addedAt: '2026-01-01',
  }
}

describe('buildChoices', () => {
  it('does not offer two choices with the same or overlapping English meaning', () => {
    const target = card('ni-hao', 'Hello', '你好')
    const pool = [
      target,
      card('wei', 'Hello', '喂'),
      card('xie-xie', 'Thanks', '谢谢'),
      card('zaijian', 'Goodbye', '再见'),
      card('qing', 'Please', '请'),
      card('duibuqi', 'Sorry', '对不起'),
    ]
    expect(choicesConflict(target, pool[1]!, 'zh-en')).toBe(true)
    const choices = buildChoices(target, pool, 'zh-en')
    const labels = choices.map((choice) => choice.english)
    expect(new Set(labels).size).toBe(labels.length)
    expect(choices.some((choice) => choice.id === 'wei')).toBe(false)
  })
})
