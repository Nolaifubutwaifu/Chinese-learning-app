import type { DailyLearnState, Flashcard } from '../types'
import { localDayKey } from './srs'

export const DEFAULT_DAILY_NEW_LIMIT = 50
export const NEW_BATCH_SIZE = 8
export const MIN_DAILY_NEW_LIMIT = 0
export const MAX_DAILY_NEW_LIMIT = 200

export function clampDailyNewLimit(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return DEFAULT_DAILY_NEW_LIMIT
  return Math.min(MAX_DAILY_NEW_LIMIT, Math.max(MIN_DAILY_NEW_LIMIT, Math.round(numeric)))
}

export function emptyDailyLearn(now: Date = new Date()): DailyLearnState {
  return { day: localDayKey(now), introducedIds: [], missedIds: [] }
}

export function normalizeDailyLearn(value: unknown, now: Date = new Date()): DailyLearnState {
  const today = localDayKey(now)
  if (!value || typeof value !== 'object') return emptyDailyLearn(now)
  const record = value as Record<string, unknown>
  if (record.day !== today) return emptyDailyLearn(now)
  const ids = (input: unknown) =>
    Array.isArray(input) ? [...new Set(input.filter((id): id is string => typeof id === 'string'))] : []
  return {
    day: today,
    introducedIds: ids(record.introducedIds),
    missedIds: ids(record.missedIds),
  }
}

export function withIntroduced(state: DailyLearnState, ids: string[], now: Date = new Date()): DailyLearnState {
  const current = normalizeDailyLearn(state, now)
  return {
    ...current,
    introducedIds: [...new Set([...current.introducedIds, ...ids])],
  }
}

export function withMissed(state: DailyLearnState, id: string, now: Date = new Date()): DailyLearnState {
  const current = normalizeDailyLearn(state, now)
  if (current.missedIds.includes(id)) return current
  return { ...current, missedIds: [...current.missedIds, id] }
}

export function remainingNewQuota(introducedCount: number, limit: number): number {
  return Math.max(0, clampDailyNewLimit(limit) - introducedCount)
}

export function countNewToday(
  cards: Flashcard[],
  introducedIds: string[],
): number {
  const introduced = new Set(introducedIds)
  return cards.filter((card) => introduced.has(card.id)).length
}
