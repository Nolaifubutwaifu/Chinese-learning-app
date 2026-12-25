import type {
  FlashcardOptions,
  LearnLevel,
  LearnOptions,
  MasteryStatus,
  ProgressState,
} from '../types'

const STORAGE_KEY = 'mandarin-flashcards-progress-v1'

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
  starred: [],
  mastery: {},
  learn: {},
  matchBestMs: null,
  theme: 'dark',
  flashcardOptions: defaultFlashcardOptions,
  learnOptions: defaultLearnOptions,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function loadProgress(): ProgressState {
  if (typeof window === 'undefined') return defaultProgress
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultProgress
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return defaultProgress
    return {
      starred: Array.isArray(parsed.starred)
        ? parsed.starred.filter((id): id is string => typeof id === 'string')
        : [],
      mastery: isRecord(parsed.mastery) ? (parsed.mastery as Record<string, MasteryStatus>) : {},
      learn: isRecord(parsed.learn) ? (parsed.learn as Record<string, LearnLevel>) : {},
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
  } catch {
    return defaultProgress
  }
}

export function saveProgress(state: ProgressState): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}
