import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { loadProgress, saveProgress } from '../lib/storage'
import type {
  FlashcardOptions,
  LearnLevel,
  LearnOptions,
  MasteryStatus,
  ProgressState,
} from '../types'

interface ProgressContextValue extends ProgressState {
  toggleStar: (id: string) => void
  isStarred: (id: string) => boolean
  setMastery: (id: string, status: MasteryStatus) => void
  getMastery: (id: string) => MasteryStatus
  setLearnLevel: (id: string, level: LearnLevel) => void
  getLearnLevel: (id: string) => LearnLevel
  resetLearn: () => void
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

  const setMastery = useCallback((id: string, status: MasteryStatus) => {
    setState((prev) => ({ ...prev, mastery: { ...prev.mastery, [id]: status } }))
  }, [])

  const getMastery = useCallback(
    (id: string) => state.mastery[id] ?? 'not_started',
    [state.mastery],
  )

  const setLearnLevel = useCallback((id: string, level: LearnLevel) => {
    setState((prev) => {
      const mastery: MasteryStatus =
        level === 'mastered' ? 'mastered' : level === 'familiar' ? 'still_learning' : prev.mastery[id] ?? 'not_started'
      return {
        ...prev,
        learn: { ...prev.learn, [id]: level },
        mastery: { ...prev.mastery, [id]: mastery },
      }
    })
  }, [])

  const getLearnLevel = useCallback(
    (id: string) => state.learn[id] ?? 'unseen',
    [state.learn],
  )

  const resetLearn = useCallback(() => {
    setState((prev) => ({ ...prev, learn: {} }))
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
      learnOptions: { ...prev.learnOptions, ...options },
    }))
  }, [])

  const value = useMemo<ProgressContextValue>(
    () => ({
      ...state,
      toggleStar,
      isStarred,
      setMastery,
      getMastery,
      setLearnLevel,
      getLearnLevel,
      resetLearn,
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
      setMastery,
      getMastery,
      setLearnLevel,
      getLearnLevel,
      resetLearn,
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
