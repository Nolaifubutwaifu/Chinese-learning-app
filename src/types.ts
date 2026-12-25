export type CardType = 'word' | 'phrase'

export type MasteryStatus = 'not_started' | 'still_learning' | 'mastered'

export type LearnLevel = 'unseen' | 'familiar' | 'mastered'

export type StudyDirection = 'zh-en' | 'en-zh'

export type FrontFace = 'hanzi-pinyin' | 'hanzi' | 'english'

export type DeckFilterKind = 'all' | 'words' | 'phrases' | 'starred' | 'category'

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
}

export interface DeckFilter {
  kind: DeckFilterKind
  category?: string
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

export interface ProgressState {
  starred: string[]
  mastery: Record<string, MasteryStatus>
  learn: Record<string, LearnLevel>
  matchBestMs: number | null
  theme: 'dark' | 'light'
  flashcardOptions: FlashcardOptions
  learnOptions: LearnOptions
}
