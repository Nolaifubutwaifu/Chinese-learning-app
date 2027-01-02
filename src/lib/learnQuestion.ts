import type {
  CardProgress,
  CharacterExercise,
  CharacterTier,
  LearnOptions,
  ReviewTier,
  ReviewTrack,
  StudyDirection,
} from '../types'
import { localDayKey } from './srs'

export type QuestionKind = 'choice' | 'written'

export interface LearnQuestion {
  kind: QuestionKind
  direction: StudyDirection
  characterExercise: CharacterExercise
}

export interface LearnQuestionInput {
  track: ReviewTrack
  progress: CardProgress
  options: Pick<LearnOptions, 'direction' | 'multipleChoice' | 'written'>
  missRetry: boolean
  now?: Date
}

function choiceAllowed(options: LearnQuestionInput['options']): boolean {
  return options.multipleChoice || !options.written
}

function writtenAllowed(options: LearnQuestionInput['options']): boolean {
  return options.written || !options.multipleChoice
}

function studiedToday(progress: CardProgress, now: Date): boolean {
  const today = localDayKey(now)
  return progress.pinyin.lastCountedOn === today || progress.pinyin.lastPromotedOn === today
}

function choiceQuestion(direction: StudyDirection): LearnQuestion {
  return { kind: 'choice', direction, characterExercise: 'recognition' }
}

function writtenQuestion(direction: StudyDirection, characterExercise: CharacterExercise = 'recognition'): LearnQuestion {
  return { kind: 'written', direction, characterExercise }
}

function pinyinChoiceDirection(
  tier: ReviewTier,
  progress: CardProgress,
  options: LearnQuestionInput['options'],
  now: Date,
  missRetry: boolean,
): StudyDirection {
  if (missRetry) return 'zh-en'
  if (options.direction === 'en-zh') return 'en-zh'
  if (tier === 'new' || (tier === 'learning' && studiedToday(progress, now))) return 'zh-en'
  if (tier === 'learning') return 'en-zh'
  return 'zh-en'
}

function pinyinWrittenDirection(
  tier: ReviewTier,
  progress: CardProgress,
  options: LearnQuestionInput['options'],
): StudyDirection {
  if (tier === 'daily3' && !progress.pinyin.hadWrittenEnZh) return 'en-zh'
  if (tier === 'strong' || tier === 'mastered') return 'en-zh'
  if (options.direction === 'en-zh') return 'en-zh'
  return 'zh-en'
}

function keepChoiceForPinyin(tier: ReviewTier): boolean {
  return tier === 'new' || tier === 'learning'
}

function pinyinQuestion(
  progress: CardProgress,
  options: LearnQuestionInput['options'],
  missRetry: boolean,
  now: Date,
): LearnQuestion {
  const tier = progress.pinyin.tier
  const canChoose = choiceAllowed(options)
  const canWrite = writtenAllowed(options)

  if (canChoose && (missRetry || !canWrite || keepChoiceForPinyin(tier))) {
    return choiceQuestion(pinyinChoiceDirection(tier, progress, options, now, missRetry))
  }

  if (!canWrite) {
    return choiceQuestion(pinyinChoiceDirection(tier, progress, options, now, missRetry))
  }

  return writtenQuestion(pinyinWrittenDirection(tier, progress, options))
}

function nextCharacterExercise(tier: CharacterTier, lastExercise: CharacterExercise | null): CharacterExercise {
  if (tier === 'review3' || tier === 'mastered') return 'production'
  if (lastExercise === 'recognition') return 'production'
  return 'recognition'
}

function characterQuestion(
  progress: CardProgress,
  options: LearnQuestionInput['options'],
  missRetry: boolean,
): LearnQuestion {
  const canChoose = choiceAllowed(options)
  const canWrite = writtenAllowed(options)
  const exercise = nextCharacterExercise(progress.characters.tier, progress.characters.lastExercise)

  if (canChoose && (missRetry || !canWrite || exercise === 'recognition')) {
    return {
      kind: 'choice',
      direction: missRetry || exercise === 'recognition' ? 'zh-en' : 'en-zh',
      characterExercise: missRetry ? 'recognition' : exercise,
    }
  }

  return writtenQuestion(exercise === 'production' ? 'en-zh' : 'zh-en', exercise)
}

export function chooseLearnQuestion(input: LearnQuestionInput): LearnQuestion {
  const now = input.now ?? new Date()
  if (input.track === 'characters') {
    return characterQuestion(input.progress, input.options, input.missRetry)
  }
  return pinyinQuestion(input.progress, input.options, input.missRetry, now)
}

export function missRetryKey(cardId: string, track: ReviewTrack): string {
  return `${cardId}:${track}`
}
