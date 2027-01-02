import type {
  CardProgress,
  CardReview,
  CharacterExercise,
  CharacterReview,
  CharacterTier,
  ReviewSource,
  ReviewTier,
  ReviewTrack,
} from '../types'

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

export const CHARACTER_TIERS: CharacterTier[] = ['locked', 'new', 'review2', 'review3', 'mastered']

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

export const CHARACTER_TIER_LABELS: Record<CharacterTier, string> = {
  locked: 'Locked',
  new: 'New',
  review2: 'Day 3',
  review3: 'Day 7',
  mastered: 'Mastered',
}

const SIX_HOURS_MS = 6 * 60 * 60 * 1000
const DAILY_PHASE: ReviewTier[] = ['learning', 'daily1', 'daily2', 'daily3']
const KNOWN_PLUS: ReviewTier[] = ['known', 'strong', 'mastered']
const CHARACTER_LATER: CharacterTier[] = ['review2', 'review3', 'mastered']
const MAINTENANCE_DAYS = [7, 14, 30]

export interface ReviewInput {
  correct: boolean
  hinted?: boolean
  writtenEnZh?: boolean
  characterProduction?: boolean
  source: ReviewSource
  practiceOnly?: boolean
  track?: ReviewTrack
}

export interface ReviewOptions {
  writtenEnabled?: boolean
  now?: Date
}

export interface LearnQueueItem {
  id: string
  track: ReviewTrack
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
    maintenanceStep: 0,
  }
}

export function lockedCharacterReview(): CharacterReview {
  return {
    tier: 'locked',
    dueAt: 0,
    unlockedAt: null,
    lastReviewedAt: null,
    lastCountedOn: null,
    lastPromotedOn: null,
    lastDemotedOn: null,
    reviewCount: 0,
    correctCount: 0,
    lapseCount: 0,
    maintenanceStep: 0,
    lastExercise: null,
  }
}

export function emptyProgress(): CardProgress {
  return {
    pinyin: emptyReview(),
    characters: lockedCharacterReview(),
  }
}

export function isReviewTier(value: unknown): value is ReviewTier {
  return typeof value === 'string' && REVIEW_TIERS.includes(value as ReviewTier)
}

export function isCharacterTier(value: unknown): value is CharacterTier {
  return typeof value === 'string' && CHARACTER_TIERS.includes(value as CharacterTier)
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

export function isCharacterUnlocked(review: CharacterReview | undefined): boolean {
  return Boolean(review && review.tier !== 'locked')
}

export function isCharacterDue(review: CharacterReview | undefined, now: Date): boolean {
  if (!isCharacterUnlocked(review) || !review) return false
  return review.dueAt <= now.getTime()
}

export function isCharacterDueToday(review: CharacterReview | undefined, now: Date): boolean {
  if (!isCharacterUnlocked(review) || !review) return false
  return review.dueAt < startOfNextLocalDay(now).getTime()
}

export function tierLabel(tier: ReviewTier): string {
  return TIER_LABELS[tier]
}

export function characterTierLabel(tier: CharacterTier): string {
  return CHARACTER_TIER_LABELS[tier]
}

export function isDailyPhase(tier: ReviewTier): boolean {
  return DAILY_PHASE.includes(tier)
}

export function isKnownPlus(tier: ReviewTier): boolean {
  return KNOWN_PLUS.includes(tier)
}

export function pinyinUnlocksCharacters(tier: ReviewTier): boolean {
  return tier === 'strong' || tier === 'mastered'
}

function cloneReview(review: CardReview | undefined): CardReview {
  return review ? { ...emptyReview(), ...review } : emptyReview()
}

function cloneCharacter(review: CharacterReview | undefined): CharacterReview {
  return review ? { ...lockedCharacterReview(), ...review } : lockedCharacterReview()
}

function dueNextDay(now: Date): number {
  return startOfNextLocalDay(now).getTime()
}

function dueInDays(now: Date, days: number): number {
  return addLocalDays(now, days).getTime()
}

function maintenanceDueAt(step: number, now: Date): number {
  const days = MAINTENANCE_DAYS[Math.min(Math.max(step, 0), MAINTENANCE_DAYS.length - 1)] ?? 30
  return dueInDays(now, days)
}

export function intervalDueAt(tier: ReviewTier, now: Date, maintenanceStep = 0): number {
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
      return maintenanceDueAt(maintenanceStep, now)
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
      return tier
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
    if (isNewCard(current) || isDailyPhase(review.tier) || review.tier === 'learning') {
      return {
        ...review,
        dueAt: isNewCard(current) ? now.getTime() : dueNextDay(now),
        lastCountedOn: isNewCard(current) ? review.lastCountedOn : today,
      }
    }
    if (review.lastDemotedOn === today) {
      return {
        ...review,
        dueAt: Math.min(review.dueAt, dueNextDay(now)),
      }
    }
    return {
      ...review,
      tier: previousTier(review.tier),
      dueAt: dueNextDay(now),
      lastDemotedOn: today,
      lastCountedOn: today,
      maintenanceStep: 0,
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
    const nextStep = Math.min(review.maintenanceStep + 1, 2)
    return {
      ...review,
      dueAt: maintenanceDueAt(nextStep, now),
      lastCountedOn: today,
      maintenanceStep: nextStep,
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
    dueAt: target === 'mastered' ? maintenanceDueAt(0, now) : intervalDueAt(target, now),
    lastCountedOn: today,
    lastPromotedOn: today,
    maintenanceStep: target === 'mastered' ? 0 : review.maintenanceStep,
  }
}

export function unlockCharacterReview(now: Date): CharacterReview {
  return {
    ...lockedCharacterReview(),
    tier: 'new',
    unlockedAt: now.getTime(),
    dueAt: dueInDays(now, 1),
  }
}

function characterDueAfterSuccess(review: CharacterReview, now: Date): { tier: CharacterTier; dueAt: number; maintenanceStep: number } {
  const unlocked = review.unlockedAt ? new Date(review.unlockedAt) : now
  if (review.tier === 'new') {
    return { tier: 'review2', dueAt: Math.max(dueInDays(unlocked, 3), dueNextDay(now)), maintenanceStep: 0 }
  }
  if (review.tier === 'review2') {
    return { tier: 'review3', dueAt: Math.max(dueInDays(unlocked, 7), dueNextDay(now)), maintenanceStep: 0 }
  }
  if (review.tier === 'review3') {
    return { tier: 'mastered', dueAt: maintenanceDueAt(0, now), maintenanceStep: 0 }
  }
  const nextStep = Math.min(review.maintenanceStep + 1, 2)
  return {
    tier: 'mastered',
    dueAt: maintenanceDueAt(nextStep, now),
    maintenanceStep: nextStep,
  }
}

function previousCharacterTier(tier: CharacterTier): CharacterTier {
  switch (tier) {
    case 'review2':
      return 'new'
    case 'review3':
      return 'review2'
    case 'mastered':
      return 'review3'
    default:
      return tier
  }
}

export function applyCharacterReview(
  current: CharacterReview | undefined,
  input: ReviewInput,
  options: ReviewOptions = {},
): CharacterReview {
  const now = options.now ?? new Date()
  const today = localDayKey(now)
  const review = cloneCharacter(current)
  if (review.tier === 'locked') return review

  const earnedCorrect = Boolean(input.correct && !input.hinted)
  const recorded: CharacterReview = {
    ...review,
    lastReviewedAt: now.getTime(),
    reviewCount: review.reviewCount + 1,
    correctCount: review.correctCount + (earnedCorrect ? 1 : 0),
    lapseCount: review.lapseCount + (input.correct ? 0 : 1),
    lastExercise: input.characterProduction ? 'production' : 'recognition',
  }

  if (input.practiceOnly) return recorded

  const due = isCharacterDue(current, now)

  if (!input.correct) {
    if (recorded.tier === 'new' || !CHARACTER_LATER.includes(recorded.tier)) {
      return {
        ...recorded,
        dueAt: dueNextDay(now),
        lastCountedOn: today,
      }
    }
    if (recorded.lastDemotedOn === today) {
      return {
        ...recorded,
        dueAt: Math.min(recorded.dueAt, dueNextDay(now)),
      }
    }
    return {
      ...recorded,
      tier: previousCharacterTier(recorded.tier),
      dueAt: dueNextDay(now),
      lastDemotedOn: today,
      lastCountedOn: today,
      maintenanceStep: 0,
    }
  }

  if (input.hinted || !due) {
    if (input.hinted && due) {
      return { ...recorded, dueAt: dueNextDay(now), lastCountedOn: today }
    }
    return recorded
  }

  if (recorded.lastCountedOn === today || recorded.lastPromotedOn === today) {
    return recorded
  }

  if (recorded.tier === 'mastered' && !input.characterProduction) {
    return {
      ...recorded,
      dueAt: dueNextDay(now),
      lastCountedOn: today,
    }
  }

  const next = characterDueAfterSuccess(recorded, now)
  return {
    ...recorded,
    tier: next.tier,
    dueAt: next.dueAt,
    lastCountedOn: today,
    lastPromotedOn: next.tier !== recorded.tier ? today : recorded.lastPromotedOn,
    maintenanceStep: next.maintenanceStep,
  }
}

export function applyCardProgress(
  current: CardProgress | undefined,
  input: ReviewInput,
  options: ReviewOptions = {},
): CardProgress {
  const now = options.now ?? new Date()
  const progress = current
    ? { pinyin: cloneReview(current.pinyin), characters: cloneCharacter(current.characters) }
    : emptyProgress()
  const track = input.track ?? 'pinyin'

  if (track === 'characters') {
    return {
      ...progress,
      characters: applyCharacterReview(progress.characters, input, options),
    }
  }

  const pinyin = applyReview(progress.pinyin, input, options)
  const characters =
    progress.characters.tier === 'locked' && pinyinUnlocksCharacters(pinyin.tier)
      ? unlockCharacterReview(now)
      : progress.characters
  return { pinyin, characters }
}

export function nextCharacterExercise(review: CharacterReview | undefined): CharacterExercise {
  if (!review || review.tier === 'mastered') return 'production'
  if (review.lastExercise === 'production') return 'recognition'
  return 'production'
}

export function selectLearnQueue<T extends { id: string }>(
  cards: T[],
  getProgress: (id: string) => CardProgress | undefined,
  now: Date,
): Array<T & { track: ReviewTrack }> {
  const due: Array<T & { track: ReviewTrack; dueAt: number }> = []
  const fresh: Array<T & { track: ReviewTrack }> = []

  for (const card of cards) {
    const progress = getProgress(card.id) ?? emptyProgress()
    if (isNewCard(progress.pinyin)) {
      fresh.push({ ...card, track: 'pinyin' })
    } else if (isDue(progress.pinyin, now)) {
      due.push({ ...card, track: 'pinyin', dueAt: progress.pinyin.dueAt })
    }
    if (isCharacterDue(progress.characters, now)) {
      due.push({ ...card, track: 'characters', dueAt: progress.characters.dueAt })
    }
  }

  due.sort((a, b) => a.dueAt - b.dueAt)
  return [
    ...due.map((item) => {
      const { dueAt: _dueAt, ...rest } = item
      return rest as T & { track: ReviewTrack }
    }),
    ...fresh,
  ]
}

export function countDueToday<T extends { id: string }>(
  cards: T[],
  getProgress: (id: string) => CardProgress | undefined,
  now: Date,
): { pinyin: number; characters: number; total: number } {
  let pinyin = 0
  let characters = 0
  for (const card of cards) {
    const progress = getProgress(card.id) ?? emptyProgress()
    if (!isNewCard(progress.pinyin) && isDueToday(progress.pinyin, now)) pinyin += 1
    if (isCharacterDueToday(progress.characters, now)) characters += 1
  }
  return { pinyin, characters, total: pinyin + characters }
}

export function countByTier<T extends { id: string }>(
  cards: T[],
  getProgress: (id: string) => CardProgress | undefined,
): Record<ReviewTier, number> {
  const counts = Object.fromEntries(REVIEW_TIERS.map((tier) => [tier, 0])) as Record<ReviewTier, number>
  for (const card of cards) {
    const tier = getProgress(card.id)?.pinyin.tier ?? 'new'
    counts[tier] += 1
  }
  return counts
}

export function countByCharacterTier<T extends { id: string }>(
  cards: T[],
  getProgress: (id: string) => CardProgress | undefined,
): Record<CharacterTier, number> {
  const counts = Object.fromEntries(CHARACTER_TIERS.map((tier) => [tier, 0])) as Record<CharacterTier, number>
  for (const card of cards) {
    const tier = getProgress(card.id)?.characters.tier ?? 'locked'
    counts[tier] += 1
  }
  return counts
}

export function nextDueAt<T extends { id: string }>(
  cards: T[],
  getProgress: (id: string) => CardProgress | undefined,
): number | null {
  let soonest: number | null = null
  for (const card of cards) {
    const progress = getProgress(card.id) ?? emptyProgress()
    if (isNewCard(progress.pinyin)) return 0
    const candidates = [progress.pinyin.dueAt]
    if (isCharacterUnlocked(progress.characters)) candidates.push(progress.characters.dueAt)
    for (const dueAt of candidates) {
      if (soonest === null || dueAt < soonest) soonest = dueAt
    }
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

export function migratedReview(kind: 'learning' | 'daily1', id: string, now: Date): CardReview {
  if (kind === 'daily1') {
    const offset = 1 + (hashCardId(id) % 2)
    return {
      ...emptyReview(),
      tier: 'daily1',
      dueAt: addLocalDays(now, offset).getTime(),
      lastCountedOn: localDayKey(addLocalDays(now, -1)),
    }
  }
  return {
    ...emptyReview(),
    tier: 'learning',
    dueAt: spreadDueAt(id, now, 4),
    lastCountedOn: localDayKey(addLocalDays(now, -1)),
  }
}

export function progressFromPinyin(pinyin: CardReview, now: Date): CardProgress {
  return {
    pinyin,
    characters: pinyinUnlocksCharacters(pinyin.tier) ? unlockCharacterReview(now) : lockedCharacterReview(),
  }
}
