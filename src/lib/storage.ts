import type {
  CardProgress,
  CardReview,
  CharacterReview,
  DailyLearnState,
  FlashcardOptions,
  LearnOptions,
  ProgressState,
} from '../types'
import {
  emptyReview,
  isCharacterTier,
  isReviewTier,
  lockedCharacterReview,
  migratedReview,
  progressFromPinyin,
} from './srs'
import { activeSnoozes } from './snooze'
import { clampDailyNewLimit, DEFAULT_DAILY_NEW_LIMIT, emptyDailyLearn, normalizeDailyLearn } from './learnDay'
import { resetWrongGlossDailyLearn, resetWrongGlossReviews } from './wrongGlossReset'

export const STORAGE_KEY_V1 = 'mandarin-flashcards-progress-v1'
export const STORAGE_KEY_V2 = 'mandarin-flashcards-progress-v2'
export const STORAGE_KEY_V3 = 'mandarin-flashcards-progress-v3'
export const STORAGE_KEY_V4 = 'mandarin-flashcards-progress-v4'
export const STORAGE_KEY_V5 = 'mandarin-flashcards-progress-v5'
export const STORAGE_KEY = 'mandarin-flashcards-progress-v6'
export const PROGRESS_VERSION = 6 as const

export const defaultFlashcardOptions: FlashcardOptions = {
  frontFace: 'hanzi-pinyin',
  showPinyin: true,
  shuffle: false,
  autoPlay: false,
  starredOnly: false,
  trackProgress: true,
  audioEnabled: true,
}

export const defaultLearnOptions: LearnOptions = {
  direction: 'zh-en',
  multipleChoice: true,
  written: true,
  starredOnly: false,
  dailyNewLimit: DEFAULT_DAILY_NEW_LIMIT,
}

export const defaultProgress: ProgressState = {
  version: PROGRESS_VERSION,
  starred: [],
  reviews: {},
  snoozedUntil: {},
  dailyLearn: emptyDailyLearn(),
  matchBestMs: null,
  theme: 'dark',
  flashcardOptions: defaultFlashcardOptions,
  learnOptions: defaultLearnOptions,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function parseStarred(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []
}

function parseReview(value: unknown): CardReview | null {
  if (!isRecord(value) || !isReviewTier(value.tier)) return null
  return {
    tier: value.tier,
    dueAt: typeof value.dueAt === 'number' ? value.dueAt : 0,
    lastReviewedAt: typeof value.lastReviewedAt === 'number' ? value.lastReviewedAt : null,
    lastCountedOn: typeof value.lastCountedOn === 'string' ? value.lastCountedOn : null,
    lastPromotedOn: typeof value.lastPromotedOn === 'string' ? value.lastPromotedOn : null,
    lastDemotedOn: typeof value.lastDemotedOn === 'string' ? value.lastDemotedOn : null,
    reviewCount: typeof value.reviewCount === 'number' ? value.reviewCount : 0,
    correctCount: typeof value.correctCount === 'number' ? value.correctCount : 0,
    lapseCount: typeof value.lapseCount === 'number' ? value.lapseCount : 0,
    hadWrittenEnZh: value.hadWrittenEnZh === true,
    maintenanceStep: typeof value.maintenanceStep === 'number' ? value.maintenanceStep : 0,
  }
}

function parseCharacterReview(value: unknown): CharacterReview | null {
  if (!isRecord(value) || !isCharacterTier(value.tier)) return null
  return {
    tier: value.tier,
    dueAt: typeof value.dueAt === 'number' ? value.dueAt : 0,
    unlockedAt: typeof value.unlockedAt === 'number' ? value.unlockedAt : null,
    lastReviewedAt: typeof value.lastReviewedAt === 'number' ? value.lastReviewedAt : null,
    lastCountedOn: typeof value.lastCountedOn === 'string' ? value.lastCountedOn : null,
    lastPromotedOn: typeof value.lastPromotedOn === 'string' ? value.lastPromotedOn : null,
    lastDemotedOn: typeof value.lastDemotedOn === 'string' ? value.lastDemotedOn : null,
    reviewCount: typeof value.reviewCount === 'number' ? value.reviewCount : 0,
    correctCount: typeof value.correctCount === 'number' ? value.correctCount : 0,
    lapseCount: typeof value.lapseCount === 'number' ? value.lapseCount : 0,
    maintenanceStep: typeof value.maintenanceStep === 'number' ? value.maintenanceStep : 0,
    lastExercise: value.lastExercise === 'production' || value.lastExercise === 'recognition' ? value.lastExercise : null,
  }
}

function parseCardProgress(value: unknown, now: Date): CardProgress | null {
  if (!isRecord(value)) return null
  if (isRecord(value.pinyin)) {
    const pinyin = parseReview(value.pinyin)
    if (!pinyin) return null
    const characters = parseCharacterReview(value.characters) ?? progressFromPinyin(pinyin, now).characters
    return { pinyin, characters }
  }
  const pinyin = parseReview(value)
  if (!pinyin) return null
  return progressFromPinyin(pinyin, now)
}

function parseSnoozedUntil(value: unknown, now: Date): Record<string, number> {
  if (!isRecord(value)) return {}
  const parsed: Record<string, number> = {}
  for (const [id, until] of Object.entries(value)) {
    if (typeof until === 'number' && Number.isFinite(until)) parsed[id] = until
  }
  return activeSnoozes(parsed, now)
}

function parseReviews(value: unknown, now: Date): Record<string, CardProgress> {
  if (!isRecord(value)) return {}
  const reviews: Record<string, CardProgress> = {}
  for (const [id, entry] of Object.entries(value)) {
    const parsed = parseCardProgress(entry, now)
    if (parsed) reviews[id] = parsed
  }
  return reviews
}

function parseOptions(parsed: Record<string, unknown>): Pick<
  ProgressState,
  'starred' | 'matchBestMs' | 'theme' | 'flashcardOptions' | 'learnOptions'
> {
  return {
    starred: parseStarred(parsed.starred),
    matchBestMs: typeof parsed.matchBestMs === 'number' ? parsed.matchBestMs : null,
    theme: parsed.theme === 'light' ? 'light' : 'dark',
    flashcardOptions: {
      ...defaultFlashcardOptions,
      ...(isRecord(parsed.flashcardOptions) ? parsed.flashcardOptions : {}),
    },
    learnOptions: {
      ...defaultLearnOptions,
      ...(isRecord(parsed.learnOptions) ? parsed.learnOptions : {}),
      dailyNewLimit: clampDailyNewLimit(
        isRecord(parsed.learnOptions) ? parsed.learnOptions.dailyNewLimit : DEFAULT_DAILY_NEW_LIMIT,
      ),
    },
  }
}

function parseDailyLearn(value: unknown, now: Date): DailyLearnState {
  return normalizeDailyLearn(value, now)
}

function legacyLevel(
  id: string,
  mastery: Record<string, unknown>,
  learn: Record<string, unknown>,
): 'none' | 'learning' | 'daily1' {
  if (learn[id] === 'mastered' || mastery[id] === 'mastered') return 'daily1'
  if (learn[id] === 'familiar' || mastery[id] === 'still_learning') return 'learning'
  return 'none'
}

function withWrongGlossReset(state: ProgressState): ProgressState {
  return {
    ...state,
    reviews: resetWrongGlossReviews(state.reviews),
    dailyLearn: resetWrongGlossDailyLearn(state.dailyLearn),
  }
}

function remapPreviewKnown(reviews: Record<string, CardProgress>, now: Date): Record<string, CardProgress> {
  const next: Record<string, CardProgress> = {}
  for (const [id, progress] of Object.entries(reviews)) {
    if (progress.pinyin.tier === 'known') {
      next[id] = {
        pinyin: migratedReview('daily1', id, now),
        characters: lockedCharacterReview(),
      }
    } else {
      next[id] = progress
    }
  }
  return next
}

export function migrateProgress(parsed: unknown, now: Date = new Date()): ProgressState {
  if (!isRecord(parsed)) return { ...defaultProgress }

  const options = parseOptions(parsed)
  const snoozedUntil = parseSnoozedUntil(parsed.snoozedUntil, now)
  const dailyLearn = parseDailyLearn(parsed.dailyLearn, now)
  if (parsed.version === PROGRESS_VERSION) {
    return {
      version: PROGRESS_VERSION,
      ...options,
      reviews: parseReviews(parsed.reviews, now),
      snoozedUntil,
      dailyLearn,
    }
  }
  if (parsed.version === 5 || parsed.version === 4 || parsed.version === 3) {
    return withWrongGlossReset({
      version: PROGRESS_VERSION,
      ...options,
      reviews: parseReviews(parsed.reviews, now),
      snoozedUntil,
      dailyLearn,
    })
  }
  if (parsed.version === 2 || isRecord(parsed.reviews)) {
    return withWrongGlossReset({
      version: PROGRESS_VERSION,
      ...options,
      reviews: remapPreviewKnown(parseReviews(parsed.reviews, now), now),
      snoozedUntil,
      dailyLearn,
    })
  }

  const mastery = isRecord(parsed.mastery) ? parsed.mastery : {}
  const learn = isRecord(parsed.learn) ? parsed.learn : {}
  const ids = new Set([...Object.keys(mastery), ...Object.keys(learn)])
  const reviews: Record<string, CardProgress> = {}

  for (const id of ids) {
    const level = legacyLevel(id, mastery, learn)
    if (level === 'daily1') {
      reviews[id] = {
        pinyin: migratedReview('daily1', id, now),
        characters: lockedCharacterReview(),
      }
    } else if (level === 'learning') {
      reviews[id] = progressFromPinyin(migratedReview('learning', id, now), now)
    }
  }

  return withWrongGlossReset({
    version: PROGRESS_VERSION,
    ...options,
    reviews,
    snoozedUntil,
    dailyLearn,
  })
}

export function loadProgress(now: Date = new Date()): ProgressState {
  if (typeof window === 'undefined') return defaultProgress
  try {
    const rawV6 = window.localStorage.getItem(STORAGE_KEY)
    if (rawV6) {
      const parsed: unknown = JSON.parse(rawV6)
      return migrateProgress(parsed, now)
    }
    const rawV5 = window.localStorage.getItem(STORAGE_KEY_V5)
    if (rawV5) {
      const parsed: unknown = JSON.parse(rawV5)
      return migrateProgress(parsed, now)
    }
    const rawV4 = window.localStorage.getItem(STORAGE_KEY_V4)
    if (rawV4) {
      const parsed: unknown = JSON.parse(rawV4)
      return migrateProgress(parsed, now)
    }
    const rawV3 = window.localStorage.getItem(STORAGE_KEY_V3)
    if (rawV3) {
      const parsed: unknown = JSON.parse(rawV3)
      return migrateProgress(parsed, now)
    }
    const rawV2 = window.localStorage.getItem(STORAGE_KEY_V2)
    if (rawV2) {
      const parsed: unknown = JSON.parse(rawV2)
      return migrateProgress(parsed, now)
    }
    const rawV1 = window.localStorage.getItem(STORAGE_KEY_V1)
    if (!rawV1) return defaultProgress
    const parsed: unknown = JSON.parse(rawV1)
    return migrateProgress(parsed, now)
  } catch {
    return defaultProgress
  }
}

export function saveProgress(state: ProgressState): void {
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: PROGRESS_VERSION,
      starred: state.starred,
      reviews: state.reviews,
      snoozedUntil: state.snoozedUntil,
      dailyLearn: state.dailyLearn,
      matchBestMs: state.matchBestMs,
      theme: state.theme,
      flashcardOptions: state.flashcardOptions,
      learnOptions: state.learnOptions,
    }),
  )
}

export { emptyReview, lockedCharacterReview }
