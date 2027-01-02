import { describe, expect, it } from 'vitest'
import { emptyLearnSession, parseLearnSession } from './learnSessionStore'

describe('learn session storage', () => {
  const now = new Date(2026, 11, 31, 12, 0, 0, 0)

  it('restores a same-day in-progress batch and ignores another day', () => {
    const session = {
      ...emptyLearnSession('all||all|all|all', now),
      phase: 'batch' as const,
      batchIds: ['a', 'b'],
      currentKey: 'a:pinyin',
      streaks: { a: 1 },
    }
    expect(parseLearnSession(session, now)?.batchIds).toEqual(['a', 'b'])
    expect(parseLearnSession({ ...session, day: '2026-12-30' }, now)).toBeNull()
  })
})
