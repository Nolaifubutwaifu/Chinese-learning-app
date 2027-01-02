import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { clampDailyNewLimit, normalizeDailyLearn, withIntroduced, withMissed } from '../lib/learnDay'
import { isCardSnoozed, snoozeUntil } from '../lib/snooze'
import { applyKnownWords, type PlaceTier } from '../lib/knownProgress'
import { applyCardProgress, emptyProgress, type ReviewInput, type ReviewOptions } from '../lib/srs'
import { loadProgress, saveProgress } from '../lib/storage'
import type {
  CardProgress,
  FlashcardOptions,
  LearnOptions,
  ProgressState,
} from '../types'

interface ProgressContextValue extends ProgressState {
  toggleStar: (id: string) => void
  isStarred: (id: string) => boolean
  getReview: (id: string) => CardProgress
  applyCardReview: (id: string, input: ReviewInput, options?: ReviewOptions) => CardProgress
  restoreReview: (id: string, previous: CardProgress | undefined) => void
  resetReviews: () => void
  markKnown: (ids: string[], tier: PlaceTier, now?: Date) => void
  snoozeCard: (id: string, now?: Date) => void
  unsnoozeCard: (id: string) => void
  isSnoozed: (id: string, now?: Date) => boolean
  markIntroduced: (ids: string[], now?: Date) => void
  markMissedToday: (id: string, now?: Date) => void
  setMatchBest: (ms: number) => boolean
  setTheme: (theme: 'dark' | 'light') => void
  toggleTheme: () => void
  setFlashcardOptions: (options: Partial<FlashcardOptions>) => void
  setLearnOptions: (options: Partial<LearnOptions>) => void
}

const ProgressContext = createContext<ProgressContextValue | null>(null)

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ProgressState>(() => loadProgress())

  useEffect(() => {
    saveProgress(state)
    document.documentElement.classList.toggle('light', state.theme === 'light')
  }, [state])

  const toggleStar = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      starred: prev.starred.includes(id)
        ? prev.starred.filter((item) => item !== id)
        : [...prev.starred, id],
    }))
  }, [])

  const isStarred = useCallback((id: string) => state.starred.includes(id), [state.starred])

  const getReview = useCallback(
    (id: string) => state.reviews[id] ?? emptyProgress(),
    [state.reviews],
  )

  const applyCardReview = useCallback((id: string, input: ReviewInput, options?: ReviewOptions) => {
    let nextReview = emptyProgress()
    setState((prev) => {
      nextReview = applyCardProgress(prev.reviews[id], input, options)
      return {
        ...prev,
        reviews: { ...prev.reviews, [id]: nextReview },
      }
    })
    return nextReview
  }, [])

  const restoreReview = useCallback((id: string, previous: CardProgress | undefined) => {
    setState((prev) => {
      const reviews = { ...prev.reviews }
      if (previous) reviews[id] = previous
      else delete reviews[id]
      return { ...prev, reviews }
    })
  }, [])

  const resetReviews = useCallback(() => {
    setState((prev) => ({ ...prev, reviews: {} }))
  }, [])

  const markKnown = useCallback((ids: string[], tier: PlaceTier, now: Date = new Date()) => {
    if (ids.length === 0) return
    setState((prev) => ({
      ...prev,
      reviews: applyKnownWords(prev.reviews, ids, tier, now),
      dailyLearn: {
        ...normalizeDailyLearn(prev.dailyLearn, now),
        introducedIds: normalizeDailyLearn(prev.dailyLearn, now).introducedIds.filter((id) => !ids.includes(id)),
        missedIds: normalizeDailyLearn(prev.dailyLearn, now).missedIds.filter((id) => !ids.includes(id)),
      },
    }))
  }, [])

  const snoozeCard = useCallback((id: string, now: Date = new Date()) => {
    setState((prev) => ({
      ...prev,
      snoozedUntil: { ...prev.snoozedUntil, [id]: snoozeUntil(now) },
    }))
  }, [])

  const unsnoozeCard = useCallback((id: string) => {
    setState((prev) => {
      if (!(id in prev.snoozedUntil)) return prev
      const snoozedUntil = { ...prev.snoozedUntil }
      delete snoozedUntil[id]
      return { ...prev, snoozedUntil }
    })
  }, [])

  const isSnoozed = useCallback(
    (id: string, now: Date = new Date()) => isCardSnoozed(id, state.snoozedUntil, now),
    [state.snoozedUntil],
  )

  const markIntroduced = useCallback((ids: string[], now: Date = new Date()) => {
    if (ids.length === 0) return
    setState((prev) => ({
      ...prev,
      dailyLearn: withIntroduced(normalizeDailyLearn(prev.dailyLearn, now), ids, now),
    }))
  }, [])

  const markMissedToday = useCallback((id: string, now: Date = new Date()) => {
    setState((prev) => ({
      ...prev,
      dailyLearn: withMissed(normalizeDailyLearn(prev.dailyLearn, now), id, now),
    }))
  }, [])

  const setMatchBest = useCallback((ms: number) => {
    let improved = false
    setState((prev) => {
      if (prev.matchBestMs === null || ms < prev.matchBestMs) {
        improved = true
        return { ...prev, matchBestMs: ms }
      }
      return prev
    })
    return improved
  }, [])

  const setTheme = useCallback((theme: 'dark' | 'light') => {
    setState((prev) => ({ ...prev, theme }))
  }, [])

  const toggleTheme = useCallback(() => {
    setState((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }))
  }, [])

  const setFlashcardOptions = useCallback((options: Partial<FlashcardOptions>) => {
    setState((prev) => ({
      ...prev,
      flashcardOptions: { ...prev.flashcardOptions, ...options },
    }))
  }, [])

  const setLearnOptions = useCallback((options: Partial<LearnOptions>) => {
    setState((prev) => ({
      ...prev,
      learnOptions: {
        ...prev.learnOptions,
        ...options,
        dailyNewLimit: clampDailyNewLimit(options.dailyNewLimit ?? prev.learnOptions.dailyNewLimit),
      },
    }))
  }, [])

  const value = useMemo<ProgressContextValue>(
    () => ({
      ...state,
      toggleStar,
      isStarred,
      getReview,
      applyCardReview,
      restoreReview,
      resetReviews,
      markKnown,
      snoozeCard,
      unsnoozeCard,
      isSnoozed,
      markIntroduced,
      markMissedToday,
      setMatchBest,
      setTheme,
      toggleTheme,
      setFlashcardOptions,
      setLearnOptions,
    }),
    [
      state,
      toggleStar,
      isStarred,
      getReview,
      applyCardReview,
      restoreReview,
      resetReviews,
      markKnown,
      snoozeCard,
      unsnoozeCard,
      isSnoozed,
      markIntroduced,
      markMissedToday,
      setMatchBest,
      setTheme,
      toggleTheme,
      setFlashcardOptions,
      setLearnOptions,
    ],
  )

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>
}

export function useProgress(): ProgressContextValue {
  const value = useContext(ProgressContext)
  if (!value) throw new Error('useProgress must be used within ProgressProvider')
  return value
}
