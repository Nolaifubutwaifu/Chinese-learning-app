export type CardType = 'word' | 'phrase'

export type ReviewTier =
  | 'new'
  | 'learning'
  | 'daily1'
  | 'daily2'
  | 'daily3'
  | 'known'
  | 'strong'
  | 'mastered'

export type CharacterTier = 'locked' | 'new' | 'review2' | 'review3' | 'mastered'

export type ReviewTrack = 'pinyin' | 'characters'

export type CharacterExercise = 'recognition' | 'production'

export type StudyDirection = 'zh-en' | 'en-zh'

export type FrontFace = 'hanzi-pinyin' | 'hanzi' | 'english'

export type DeckFilterKind = 'all' | 'starred' | 'category'

export type TypeFilter = 'all' | 'words' | 'phrases'

export type HskFilter = 'all' | '1' | '2' | '3' | 'none'

export type HskLevel = 1 | 2 | 3

export type ReviewSource = 'learn' | 'flashcards'

export interface Flashcard {
  id: string
  type: CardType
  hanzi: string
  pinyin: string
  pinyinPlain: string
  english: string
  notes?: string
  category: string
  phraseId?: string
  wordIds?: string[]
  addedAt: string
  hskLevel?: HskLevel
}

export interface DeckFilter {
  kind: DeckFilterKind
  category?: string
  type: TypeFilter
  hsk: HskFilter
}

export interface FlashcardOptions {
  frontFace: FrontFace
  showPinyin: boolean
  shuffle: boolean
  autoPlay: boolean
  starredOnly: boolean
  trackProgress: boolean
  audioEnabled: boolean
}

export interface LearnOptions {
  direction: StudyDirection
  multipleChoice: boolean
  written: boolean
  starredOnly: boolean
  dailyNewLimit: number
}

export interface DailyLearnState {
  day: string
  introducedIds: string[]
  missedIds: string[]
}

export interface TestOptions {
  questionCount: number
  trueFalse: boolean
  multipleChoice: boolean
  matching: boolean
  written: boolean
  direction: StudyDirection
  filter: DeckFilterKind
}

export interface CardReview {
  tier: ReviewTier
  dueAt: number
  lastReviewedAt: number | null
  lastCountedOn: string | null
  lastPromotedOn: string | null
  lastDemotedOn: string | null
  reviewCount: number
  correctCount: number
  lapseCount: number
  hadWrittenEnZh: boolean
  maintenanceStep: number
}

export interface CharacterReview {
  tier: CharacterTier
  dueAt: number
  unlockedAt: number | null
  lastReviewedAt: number | null
  lastCountedOn: string | null
  lastPromotedOn: string | null
  lastDemotedOn: string | null
  reviewCount: number
  correctCount: number
  lapseCount: number
  maintenanceStep: number
  lastExercise: CharacterExercise | null
}

export interface CardProgress {
  pinyin: CardReview
  characters: CharacterReview
}

export interface ProgressState {
  version: 5
  starred: string[]
  reviews: Record<string, CardProgress>
  snoozedUntil: Record<string, number>
  dailyLearn: DailyLearnState
  matchBestMs: number | null
  theme: 'dark' | 'light'
  flashcardOptions: FlashcardOptions
  learnOptions: LearnOptions
}
