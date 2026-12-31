import type { CardReview, FlashcardOptions, LearnOptions, ProgressState } from '../types'
import { isReviewTier, migratedReview } from './srs'

export const STORAGE_KEY_V1 = 'mandarin-flashcards-progress-v1'
export const STORAGE_KEY = 'mandarin-flashcards-progress-v2'
export const PROGRESS_VERSION = 2 as const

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
}

export const defaultProgress: ProgressState = {
  version: PROGRESS_VERSION,
  starred: [],
  reviews: {},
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
  }
}

function parseReviews(value: unknown): Record<string, CardReview> {
  if (!isRecord(value)) return {}
  const reviews: Record<string, CardReview> = {}
  for (const [id, entry] of Object.entries(value)) {
    const parsed = parseReview(entry)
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
    },
  }
}

function legacyLevel(
  id: string,
  mastery: Record<string, unknown>,
  learn: Record<string, unknown>,
): 'none' | 'learning' | 'known' {
  if (learn[id] === 'mastered' || mastery[id] === 'mastered') return 'known'
  if (learn[id] === 'familiar' || mastery[id] === 'still_learning') return 'learning'
  return 'none'
}

export function migrateProgress(parsed: unknown, now: Date = new Date()): ProgressState {
  if (!isRecord(parsed)) return { ...defaultProgress }

  const options = parseOptions(parsed)
  if (parsed.version === PROGRESS_VERSION || isRecord(parsed.reviews)) {
    return {
      version: PROGRESS_VERSION,
      ...options,
      reviews: parseReviews(parsed.reviews),
    }
  }

  const mastery = isRecord(parsed.mastery) ? parsed.mastery : {}
  const learn = isRecord(parsed.learn) ? parsed.learn : {}
  const ids = new Set([...Object.keys(mastery), ...Object.keys(learn)])
  const reviews: Record<string, CardReview> = {}

  for (const id of ids) {
    const level = legacyLevel(id, mastery, learn)
    if (level === 'known') reviews[id] = migratedReview('known', id, now)
    else if (level === 'learning') reviews[id] = migratedReview('learning', id, now)
  }

  return {
    version: PROGRESS_VERSION,
    ...options,
    reviews,
  }
}

export function loadProgress(now: Date = new Date()): ProgressState {
  if (typeof window === 'undefined') return defaultProgress
  try {
    const rawV2 = window.localStorage.getItem(STORAGE_KEY)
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
      matchBestMs: state.matchBestMs,
      theme: state.theme,
      flashcardOptions: state.flashcardOptions,
      learnOptions: state.learnOptions,
    }),
  )
}
