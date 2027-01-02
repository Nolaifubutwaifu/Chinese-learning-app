import type { CardProgress, CharacterReview, ReviewTier } from '../types'
import {
  addLocalDays,
  emptyReview,
  intervalDueAt,
  localDayKey,
  lockedCharacterReview,
  pinyinUnlocksCharacters,
  spreadDueAt,
  startOfLocalDay,
  unlockCharacterReview,
} from './srs'

export const PLACE_TIERS = ['learning', 'daily1', 'known', 'strong'] as const
export type PlaceTier = (typeof PLACE_TIERS)[number]

export const PLACE_TIER_LABELS: Record<PlaceTier, string> = {
  learning: 'Learning',
  daily1: 'Daily 1',
  known: 'Known',
  strong: 'Strong',
}

export function isPlaceTier(value: unknown): value is PlaceTier {
  return typeof value === 'string' && PLACE_TIERS.includes(value as PlaceTier)
}

function spanDaysForTier(tier: PlaceTier): number {
  if (tier === 'learning') return 1
  if (tier === 'daily1') return 2
  if (tier === 'known') return 7
  return 14
}

function placedDueAt(id: string, tier: PlaceTier, now: Date): number {
  if (tier === 'learning') {
    const start = startOfLocalDay(now).getTime()
    const offsetHours = 6 + (spreadDueAt(id, now, 8) === start ? 0 : 2)
    return now.getTime() + offsetHours * 60 * 60 * 1000
  }
  const spread = spreadDueAt(id, addLocalDays(now, 1), spanDaysForTier(tier))
  const minimum = intervalDueAt(tier, now)
  return Math.max(spread, Math.min(minimum, addLocalDays(now, spanDaysForTier(tier)).getTime()))
}

function placedCharacters(id: string, tier: ReviewTier, now: Date): CharacterReview {
  if (!pinyinUnlocksCharacters(tier)) return lockedCharacterReview()
  return {
    ...unlockCharacterReview(now),
    dueAt: spreadDueAt(`${id}:characters`, addLocalDays(now, 1), 3),
  }
}

export function progressForKnownWord(id: string, tier: PlaceTier, now: Date = new Date()): CardProgress {
  const today = localDayKey(now)
  return {
    pinyin: {
      ...emptyReview(),
      tier,
      dueAt: placedDueAt(id, tier, now),
      lastReviewedAt: now.getTime(),
      lastCountedOn: today,
      lastPromotedOn: today,
      reviewCount: 1,
      correctCount: 1,
      hadWrittenEnZh: tier === 'known' || tier === 'strong',
    },
    characters: placedCharacters(id, tier, now),
  }
}

export function applyKnownWords(
  reviews: Record<string, CardProgress>,
  ids: string[],
  tier: PlaceTier,
  now: Date = new Date(),
): Record<string, CardProgress> {
  if (ids.length === 0) return reviews
  const next = { ...reviews }
  for (const id of ids) {
    next[id] = progressForKnownWord(id, tier, now)
  }
  return next
}

export const PLACEMENT_ROUND_SIZE = 12
