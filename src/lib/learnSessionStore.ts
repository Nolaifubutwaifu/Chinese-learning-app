import type { DeckFilter } from '../types'
import { localDayKey } from './srs'

export const LEARN_SESSION_KEY = 'mandarin-flashcards-learn-session-v1'

export type StoredLearnPhase = 'due' | 'batch' | 'practice'

export interface StoredLearnSession {
  day: string
  filterKey: string
  phase: StoredLearnPhase
  batchIds: string[]
  dueBatchKeys: string[]
  sessionDueKeys: string[]
  completedDueKeys: string[]
  streaks: Record<string, number>
  reviewedInBatch: string[]
  graduatedIds: string[]
  retryIds: string[]
  missRetryKeys: string[]
  currentKey: string | null
  caughtUp: boolean
}

export function filterStorageKey(filter: DeckFilter, starredOnly: boolean): string {
  return [filter.kind, filter.category ?? '', filter.type, filter.hsk, starredOnly ? 'starred' : 'all'].join('|')
}

export function emptyLearnSession(filterKey: string, now: Date = new Date()): StoredLearnSession {
  return {
    day: localDayKey(now),
    filterKey,
    phase: 'due',
    batchIds: [],
    dueBatchKeys: [],
    sessionDueKeys: [],
    completedDueKeys: [],
    streaks: {},
    reviewedInBatch: [],
    graduatedIds: [],
    retryIds: [],
    missRetryKeys: [],
    currentKey: null,
    caughtUp: false,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

export function parseLearnSession(value: unknown, now: Date = new Date()): StoredLearnSession | null {
  if (!isRecord(value)) return null
  if (value.day !== localDayKey(now)) return null
  if (typeof value.filterKey !== 'string') return null
  const phase = value.phase === 'batch' || value.phase === 'practice' || value.phase === 'due' ? value.phase : null
  if (!phase) return null
  const streaks: Record<string, number> = {}
  if (isRecord(value.streaks)) {
    for (const [key, streak] of Object.entries(value.streaks)) {
      if (typeof streak === 'number' && Number.isFinite(streak)) streaks[key] = streak
    }
  }
  return {
    day: value.day,
    filterKey: value.filterKey,
    phase,
    batchIds: stringList(value.batchIds),
    dueBatchKeys: stringList(value.dueBatchKeys),
    sessionDueKeys: stringList(value.sessionDueKeys),
    completedDueKeys: stringList(value.completedDueKeys),
    streaks,
    reviewedInBatch: stringList(value.reviewedInBatch),
    graduatedIds: stringList(value.graduatedIds),
    retryIds: stringList(value.retryIds),
    missRetryKeys: stringList(value.missRetryKeys),
    currentKey: typeof value.currentKey === 'string' ? value.currentKey : null,
    caughtUp: value.caughtUp === true,
  }
}

export function loadLearnSession(now: Date = new Date()): StoredLearnSession | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(LEARN_SESSION_KEY)
    if (!raw) return null
    return parseLearnSession(JSON.parse(raw), now)
  } catch {
    return null
  }
}

export function saveLearnSession(session: StoredLearnSession): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(LEARN_SESSION_KEY, JSON.stringify(session))
}

export function clearLearnSession(): void {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(LEARN_SESSION_KEY)
}
