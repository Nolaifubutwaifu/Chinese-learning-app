import { describe, expect, it } from 'vitest'
import { emptyProgress, unlockCharacterReview } from './srs'
import { chooseLearnQuestion } from './learnQuestion'

const options = { direction: 'zh-en' as const, multipleChoice: true, written: true }

function at(day: number, hour = 10): Date {
  return new Date(2026, 11, day, hour, 0, 0, 0)
}

describe('chooseLearnQuestion', () => {
  it('uses Mandarin to English multiple choice for new words', () => {
    const question = chooseLearnQuestion({
      track: 'pinyin',
      progress: emptyProgress(),
      options,
      missRetry: false,
      now: at(31),
    })
    expect(question).toMatchObject({ kind: 'choice', direction: 'zh-en' })
  })

  it('keeps same-day Learning repeats on multiple choice', () => {
    const progress = emptyProgress()
    progress.pinyin = {
      ...progress.pinyin,
      tier: 'learning',
      lastCountedOn: '2026-12-31',
      lastPromotedOn: '2026-12-31',
    }
    const question = chooseLearnQuestion({
      track: 'pinyin',
      progress,
      options,
      missRetry: false,
      now: at(31, 16),
    })
    expect(question.kind).toBe('choice')
    expect(question.direction).toBe('zh-en')
  })

  it('uses English to Mandarin multiple choice for a later Learning review', () => {
    const progress = emptyProgress()
    progress.pinyin = {
      ...progress.pinyin,
      tier: 'learning',
      lastCountedOn: '2026-12-30',
      lastPromotedOn: '2026-12-30',
    }
    const question = chooseLearnQuestion({
      track: 'pinyin',
      progress,
      options,
      missRetry: false,
      now: at(31),
    })
    expect(question).toMatchObject({ kind: 'choice', direction: 'en-zh' })
  })

  it('uses written recall from Daily 1 onward, and English to Mandarin at Daily 3', () => {
    const daily = emptyProgress()
    daily.pinyin = { ...daily.pinyin, tier: 'daily1', lastCountedOn: '2026-12-30' }
    expect(chooseLearnQuestion({ track: 'pinyin', progress: daily, options, missRetry: false, now: at(31) })).toMatchObject({
      kind: 'written',
      direction: 'zh-en',
    })

    const daily3 = emptyProgress()
    daily3.pinyin = { ...daily3.pinyin, tier: 'daily3', hadWrittenEnZh: false, lastCountedOn: '2026-12-30' }
    expect(chooseLearnQuestion({ track: 'pinyin', progress: daily3, options, missRetry: false, now: at(31) })).toMatchObject({
      kind: 'written',
      direction: 'en-zh',
    })
  })

  it('returns multiple choice once after a miss, even on a written stage', () => {
    const progress = emptyProgress()
    progress.pinyin = { ...progress.pinyin, tier: 'known', lastCountedOn: '2026-12-20' }
    expect(chooseLearnQuestion({ track: 'pinyin', progress, options, missRetry: true, now: at(31) })).toMatchObject({
      kind: 'choice',
      direction: 'zh-en',
    })
    expect(chooseLearnQuestion({ track: 'pinyin', progress, options, missRetry: false, now: at(31) }).kind).toBe('written')
  })

  it('uses multiple choice for early character recognition and typing for later production', () => {
    const early = emptyProgress()
    early.characters = { ...unlockCharacterReview(at(20)), dueAt: at(21).getTime() }
    expect(chooseLearnQuestion({ track: 'characters', progress: early, options, missRetry: false }).kind).toBe('choice')

    const later = emptyProgress()
    later.characters = { ...unlockCharacterReview(at(20)), tier: 'review3', lastExercise: 'recognition' }
    expect(chooseLearnQuestion({ track: 'characters', progress: later, options, missRetry: false })).toMatchObject({
      kind: 'written',
      characterExercise: 'production',
    })
    expect(chooseLearnQuestion({ track: 'characters', progress: later, options, missRetry: true }).kind).toBe('choice')
  })
})
