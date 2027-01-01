import type { CardProgress, Flashcard, ReviewTrack } from '../types'
import { NEW_BATCH_SIZE, remainingNewQuota } from './learnDay'
import { isCharacterDue, isCharacterUnlocked, isDue, isNewCard } from './srs'
import { shuffle } from './shuffle'

export interface LearnItem {
  card: Flashcard
  track: ReviewTrack
}

export function itemKey(item: LearnItem): string {
  return `${item.card.id}:${item.track}`
}

export function selectDueItems(
  cards: Flashcard[],
  getProgress: (id: string) => CardProgress,
  now: Date,
): LearnItem[] {
  const due: Array<LearnItem & { dueAt: number }> = []
  for (const card of cards) {
    const progress = getProgress(card.id)
    if (!isNewCard(progress.pinyin) && isDue(progress.pinyin, now)) {
      due.push({ card, track: 'pinyin', dueAt: progress.pinyin.dueAt })
    }
    if (isCharacterDue(progress.characters, now)) {
      due.push({ card, track: 'characters', dueAt: progress.characters.dueAt })
    }
  }
  due.sort((a, b) => a.dueAt - b.dueAt)
  return due.map(({ card, track }) => ({ card, track }))
}

export function selectNewCards(
  cards: Flashcard[],
  getProgress: (id: string) => CardProgress,
): Flashcard[] {
  return cards.filter((card) => isNewCard(getProgress(card.id).pinyin))
}

export function nextNewBatch(
  cards: Flashcard[],
  getProgress: (id: string) => CardProgress,
  introducedIds: string[],
  dailyNewLimit: number,
  batchSize: number = NEW_BATCH_SIZE,
): Flashcard[] {
  const introduced = new Set(introducedIds)
  const unfinished = selectNewCards(cards, getProgress).filter((card) => introduced.has(card.id))
  const remaining = remainingNewQuota(introducedIds.length, dailyNewLimit)
  const fresh = selectNewCards(cards, getProgress).filter((card) => !introduced.has(card.id))
  const nextFresh = remaining <= 0 ? [] : shuffle(fresh).slice(0, Math.min(batchSize, remaining, fresh.length))
  return [...shuffle(unfinished), ...nextFresh].slice(0, Math.max(batchSize, unfinished.length))
}

export function nextDueBatch(
  dueItems: LearnItem[],
  completedKeys: string[],
  batchSize: number = NEW_BATCH_SIZE,
): LearnItem[] {
  const completed = new Set(completedKeys)
  return dueItems.filter((item) => !completed.has(itemKey(item))).slice(0, batchSize)
}

export function batchGraduated(cardIds: string[], streaks: Record<string, number>): boolean {
  return cardIds.length > 0 && cardIds.every((id) => (streaks[id] ?? 0) >= 2)
}

export function nextBatchStreak(current: number, correct: boolean): number {
  return correct ? current + 1 : 0
}

function avoidImmediateRepeat<T>(
  ordered: T[],
  previousKey: string | undefined,
  keyOf: (item: T) => string,
): T[] {
  if (!previousKey || ordered.length <= 1 || keyOf(ordered[0] as T) !== previousKey) {
    return ordered
  }
  const swapWith = ordered.findIndex((item) => keyOf(item) !== previousKey)
  if (swapWith > 0) {
    const first = ordered[0]
    const other = ordered[swapWith]
    if (first && other) {
      ordered[0] = other
      ordered[swapWith] = first
    }
  }
  return ordered
}

export function cycleBatchQueue(
  batch: Flashcard[],
  streaks: Record<string, number>,
  previousId?: string,
): LearnItem[] {
  const pending = batch.filter((card) => (streaks[card.id] ?? 0) < 2)
  const ordered = avoidImmediateRepeat(shuffle(pending), previousId, (card) => card.id)
  return ordered.map((card) => ({ card, track: 'pinyin' as const }))
}

export function cycleDueBatchQueue(
  batch: LearnItem[],
  streaks: Record<string, number>,
  previousKey?: string,
): LearnItem[] {
  const pending = batch.filter((item) => (streaks[itemKey(item)] ?? 0) < 2)
  return avoidImmediateRepeat(shuffle(pending), previousKey, itemKey)
}

export function practiceWeight(
  progress: CardProgress,
  missedToday: boolean,
): number {
  const lapses = progress.pinyin.lapseCount + progress.characters.lapseCount
  return 1 + lapses * 2 + (missedToday ? 6 : 0)
}

export function selectPracticeItems(
  cards: Flashcard[],
  getProgress: (id: string) => CardProgress,
  introducedIds: string[],
  now: Date,
): LearnItem[] {
  const introduced = new Set(introducedIds)
  const items: LearnItem[] = []
  for (const card of cards) {
    const progress = getProgress(card.id)
    const studiedToday =
      introduced.has(card.id) ||
      isSameLocalDay(progress.pinyin.lastReviewedAt, now) ||
      isSameLocalDay(progress.characters.lastReviewedAt, now)
    const pinyinPractice =
      studiedToday || (!isNewCard(progress.pinyin) && !isDue(progress.pinyin, now))
    const characterPractice =
      isCharacterUnlocked(progress.characters) &&
      (studiedToday || !isCharacterDue(progress.characters, now))
    if (pinyinPractice) items.push({ card, track: 'pinyin' })
    if (characterPractice) items.push({ card, track: 'characters' })
  }
  return items
}

export function pickPracticeItem(
  items: LearnItem[],
  getProgress: (id: string) => CardProgress,
  missedIds: string[],
  previousCardId?: string,
): LearnItem | null {
  if (items.length === 0) return null
  const missed = new Set(missedIds)
  const pool =
    previousCardId && items.some((item) => item.card.id !== previousCardId)
      ? items.filter((item) => item.card.id !== previousCardId)
      : items
  const weighted = pool.map((item) => ({
    item,
    weight: practiceWeight(getProgress(item.card.id), missed.has(item.card.id)),
  }))
  const total = weighted.reduce((sum, entry) => sum + entry.weight, 0)
  let ticket = Math.random() * total
  for (const entry of weighted) {
    ticket -= entry.weight
    if (ticket <= 0) return entry.item
  }
  return weighted[weighted.length - 1]?.item ?? null
}

function isSameLocalDay(timestamp: number | null, now: Date): boolean {
  if (timestamp == null) return false
  const date = new Date(timestamp)
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  )
}
