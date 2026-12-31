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
}

export interface ProgressState {
  version: 2
  starred: string[]
  reviews: Record<string, CardReview>
  matchBestMs: number | null
  theme: 'dark' | 'light'
  flashcardOptions: FlashcardOptions
  learnOptions: LearnOptions
}
