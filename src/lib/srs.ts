import type { CardReview, ReviewSource, ReviewTier } from '../types'

export const REVIEW_TIERS: ReviewTier[] = [
  'new',
  'learning',
  'daily1',
  'daily2',
  'daily3',
  'known',
  'strong',
  'mastered',
]

export const TIER_LABELS: Record<ReviewTier, string> = {
  new: 'New',
  learning: 'Learning',
  daily1: 'Daily 1',
  daily2: 'Daily 2',
  daily3: 'Daily 3',
  known: 'Known',
  strong: 'Strong',
  mastered: 'Mastered',
}

const SIX_HOURS_MS = 6 * 60 * 60 * 1000
const DAILY_PHASE: ReviewTier[] = ['learning', 'daily1', 'daily2', 'daily3']
const KNOWN_PLUS: ReviewTier[] = ['known', 'strong', 'mastered']

export interface ReviewInput {
  correct: boolean
  hinted?: boolean
  writtenEnZh?: boolean
  source: ReviewSource
  practiceOnly?: boolean
}

export interface ReviewOptions {
  writtenEnabled?: boolean
  now?: Date
}

export function localDayKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export function startOfNextLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)
}

export function addLocalDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

export function emptyReview(): CardReview {
  return {
    tier: 'new',
    dueAt: 0,
    lastReviewedAt: null,
    lastCountedOn: null,
    lastPromotedOn: null,
    lastDemotedOn: null,
    reviewCount: 0,
    correctCount: 0,
    lapseCount: 0,
    hadWrittenEnZh: false,
  }
}

export function isReviewTier(value: unknown): value is ReviewTier {
  return typeof value === 'string' && REVIEW_TIERS.includes(value as ReviewTier)
}

export function isNewCard(review: CardReview | undefined): boolean {
  return !review || review.tier === 'new'
}

export function isDue(review: CardReview | undefined, now: Date): boolean {
  if (isNewCard(review)) return true
  return (review?.dueAt ?? 0) <= now.getTime()
}

export function isDueToday(review: CardReview | undefined, now: Date): boolean {
  if (isNewCard(review)) return true
  return (review?.dueAt ?? 0) < startOfNextLocalDay(now).getTime()
}

export function isOverdue(review: CardReview | undefined, now: Date): boolean {
  if (!review || isNewCard(review)) return false
  return review.dueAt < startOfLocalDay(now).getTime()
}

export function tierLabel(tier: ReviewTier): string {
  return TIER_LABELS[tier]
}

export function isDailyPhase(tier: ReviewTier): boolean {
  return DAILY_PHASE.includes(tier)
}

export function isKnownPlus(tier: ReviewTier): boolean {
  return KNOWN_PLUS.includes(tier)
}

function cloneReview(review: CardReview | undefined): CardReview {
  return review ? { ...review } : emptyReview()
}

function dueNextDay(now: Date): number {
  return startOfNextLocalDay(now).getTime()
}

function dueInDays(now: Date, days: number): number {
  return addLocalDays(now, days).getTime()
}

export function intervalDueAt(tier: ReviewTier, now: Date): number {
  switch (tier) {
    case 'new':
      return now.getTime()
    case 'learning':
      return now.getTime() + SIX_HOURS_MS
    case 'daily1':
    case 'daily2':
    case 'daily3':
      return dueNextDay(now)
    case 'known':
      return dueInDays(now, 7)
    case 'strong':
      return dueInDays(now, 14)
    case 'mastered':
      return dueInDays(now, 30)
  }
}

function previousTier(tier: ReviewTier): ReviewTier {
  switch (tier) {
    case 'known':
      return 'daily3'
    case 'strong':
      return 'known'
    case 'mastered':
      return 'strong'
    default:
      return 'learning'
  }
}

function nextTierAfterSuccess(tier: ReviewTier): ReviewTier {
  switch (tier) {
    case 'new':
      return 'learning'
    case 'learning':
      return 'daily1'
    case 'daily1':
      return 'daily2'
    case 'daily2':
      return 'daily3'
    case 'daily3':
      return 'known'
    case 'known':
      return 'strong'
    case 'strong':
      return 'mastered'
    case 'mastered':
      return 'mastered'
  }
}

function canFlashcardsPromote(from: ReviewTier, to: ReviewTier): boolean {
  if (from === 'new' && to === 'learning') return true
  if (from === 'learning' && to === 'daily1') return true
  if (from === 'daily1' && to === 'daily2') return true
  if (from === 'daily2' && to === 'daily3') return true
  return false
}

function needsWrittenGate(
  from: ReviewTier,
  to: ReviewTier,
  review: CardReview,
  input: ReviewInput,
  writtenEnabled: boolean,
): boolean {
  if (!writtenEnabled) return false
  if (from === 'daily3' && to === 'known') {
    return !review.hadWrittenEnZh && !input.writtenEnZh
  }
  if (from === 'strong' && to === 'mastered') {
    return !input.writtenEnZh
  }
  return false
}

function recordAttempt(review: CardReview, input: ReviewInput, now: Date): CardReview {
  const earnedCorrect = Boolean(input.correct && !input.hinted)
  return {
    ...review,
    lastReviewedAt: now.getTime(),
    reviewCount: review.reviewCount + 1,
    correctCount: review.correctCount + (earnedCorrect ? 1 : 0),
    lapseCount: review.lapseCount + (input.correct ? 0 : 1),
    hadWrittenEnZh: review.hadWrittenEnZh || Boolean(earnedCorrect && input.writtenEnZh),
  }
}

export function applyReview(
  current: CardReview | undefined,
  input: ReviewInput,
  options: ReviewOptions = {},
): CardReview {
  const now = options.now ?? new Date()
  const today = localDayKey(now)
  const writtenEnabled = Boolean(options.writtenEnabled)
  const review = recordAttempt(cloneReview(current), input, now)

  if (input.practiceOnly) {
    return review
  }

  const due = isDue(current, now)

  if (!input.correct) {
    if (review.lastDemotedOn === today) {
      return {
        ...review,
        dueAt: isNewCard(current) ? now.getTime() : Math.min(review.dueAt, dueNextDay(now)),
      }
    }
    if (isNewCard(current)) {
      return {
        ...review,
        tier: 'new',
        dueAt: now.getTime(),
        lastDemotedOn: today,
      }
    }
    if (isDailyPhase(review.tier)) {
      return {
        ...review,
        tier: 'learning',
        dueAt: dueNextDay(now),
        lastDemotedOn: today,
        lastCountedOn: today,
      }
    }
    return {
      ...review,
      tier: previousTier(review.tier),
      dueAt: dueNextDay(now),
      lastDemotedOn: today,
      lastCountedOn: today,
    }
  }

  if (input.hinted) {
    if (!due) return review
    return {
      ...review,
      dueAt: dueNextDay(now),
      lastCountedOn: today,
    }
  }

  if (!due) {
    return review
  }

  if (review.tier === 'new') {
    return {
      ...review,
      tier: 'learning',
      dueAt: now.getTime() + SIX_HOURS_MS,
      lastCountedOn: today,
      lastPromotedOn: today,
    }
  }

  if (review.tier === 'learning' && review.lastCountedOn === today) {
    return {
      ...review,
      dueAt: dueNextDay(now),
      lastCountedOn: today,
    }
  }

  if (review.lastCountedOn === today || review.lastPromotedOn === today) {
    return review
  }

  const target = nextTierAfterSuccess(review.tier)

  if (review.tier === 'mastered') {
    return {
      ...review,
      dueAt: intervalDueAt('mastered', now),
      lastCountedOn: today,
    }
  }

  if (input.source === 'flashcards' && !canFlashcardsPromote(review.tier, target)) {
    const maintainedDue = review.tier === 'daily3' ? dueNextDay(now) : intervalDueAt(review.tier, now)
    return {
      ...review,
      dueAt: maintainedDue,
      lastCountedOn: today,
    }
  }

  if (needsWrittenGate(review.tier, target, review, input, writtenEnabled)) {
    return {
      ...review,
      dueAt: dueNextDay(now),
      lastCountedOn: today,
    }
  }

  return {
    ...review,
    tier: target,
    dueAt: intervalDueAt(target, now),
    lastCountedOn: today,
    lastPromotedOn: today,
  }
}

export function selectLearnQueue<T extends { id: string }>(
  cards: T[],
  getReview: (id: string) => CardReview | undefined,
  now: Date,
): T[] {
  const due: T[] = []
  const fresh: T[] = []
  for (const card of cards) {
    const review = getReview(card.id)
    if (isNewCard(review)) {
      fresh.push(card)
      continue
    }
    if (isDue(review, now)) due.push(card)
  }
  due.sort((a, b) => (getReview(a.id)?.dueAt ?? 0) - (getReview(b.id)?.dueAt ?? 0))
  return [...due, ...fresh]
}

export function countDueToday<T extends { id: string }>(
  cards: T[],
  getReview: (id: string) => CardReview | undefined,
  now: Date,
): number {
  return cards.filter((card) => isDueToday(getReview(card.id), now)).length
}

export function countByTier<T extends { id: string }>(
  cards: T[],
  getReview: (id: string) => CardReview | undefined,
): Record<ReviewTier, number> {
  const counts = Object.fromEntries(REVIEW_TIERS.map((tier) => [tier, 0])) as Record<ReviewTier, number>
  for (const card of cards) {
    const tier = getReview(card.id)?.tier ?? 'new'
    counts[tier] += 1
  }
  return counts
}

export function nextDueAt<T extends { id: string }>(
  cards: T[],
  getReview: (id: string) => CardReview | undefined,
): number | null {
  let soonest: number | null = null
  for (const card of cards) {
    const review = getReview(card.id)
    if (isNewCard(review)) return 0
    const dueAt = review?.dueAt ?? 0
    if (soonest === null || dueAt < soonest) soonest = dueAt
  }
  return soonest
}

export function hashCardId(id: string): number {
  let hash = 0
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  }
  return hash
}

export function spreadDueAt(id: string, now: Date, spanDays: number): number {
  const offset = hashCardId(id) % Math.max(spanDays, 1)
  if (offset === 0) return startOfLocalDay(now).getTime()
  return addLocalDays(now, offset).getTime()
}

export function migratedReview(kind: 'learning' | 'known', id: string, now: Date): CardReview {
  const span = kind === 'known' ? 5 : 4
  return {
    ...emptyReview(),
    tier: kind,
    dueAt: spreadDueAt(id, now, span),
    lastCountedOn: localDayKey(addLocalDays(now, -1)),
  }
}
