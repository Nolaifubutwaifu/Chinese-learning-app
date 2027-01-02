import type { Flashcard, StudyDirection } from '../types'
import { hanziCharCount } from './hanzi'

const TONE_MAP: Record<string, string> = {
  ā: 'a',
  á: 'a',
  ǎ: 'a',
  à: 'a',
  ē: 'e',
  é: 'e',
  ě: 'e',
  è: 'e',
  ī: 'i',
  í: 'i',
  ǐ: 'i',
  ì: 'i',
  ō: 'o',
  ó: 'o',
  ǒ: 'o',
  ò: 'o',
  ū: 'u',
  ú: 'u',
  ǔ: 'u',
  ù: 'u',
  ǖ: 'v',
  ǘ: 'v',
  ǚ: 'v',
  ǜ: 'v',
  ü: 'v',
}

export function normalizeAnswer(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[。．.!?？！,，、；;：:"""''「」『』（）()]/g, '')
    .replace(/\s+/g, ' ')
}

export function stripTones(value: string): string {
  return normalizeAnswer(value)
    .split('')
    .map((char) => TONE_MAP[char] ?? char)
    .join('')
    .replace(/u:/g, 'v')
    .replace(/ü/g, 'v')
    .replace(/\s+/g, '')
}

export function compactPinyin(value: string): string {
  return stripTones(value)
    .replace(/[1-5]/g, '')
    .replace(/v/g, 'u')
}

export function matchesMandarinAnswer(input: string, card: Flashcard): boolean {
  const normalized = normalizeAnswer(input)
  if (!normalized) return false

  const hanzi = normalizeAnswer(card.hanzi).replace(/\s+/g, '')
  if (normalized.replace(/\s+/g, '') === hanzi) return true

  const typed = compactPinyin(input)
  const expected = compactPinyin(card.pinyinPlain || card.pinyin)
  return Boolean(typed) && typed === expected
}

function stripEnglishFillers(value: string): string {
  return value
    .replace(/^(to|a|an|the)\s+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function englishVariants(english: string): string[] {
  const parts = english
    .split(/[/|,;]/)
    .map((part) => normalizeAnswer(part.replace(/\([^)]*\)/g, ' ')))
    .filter(Boolean)
  const variants = new Set<string>()
  for (const part of parts) {
    variants.add(part)
    const stripped = stripEnglishFillers(part)
    if (stripped) variants.add(stripped)
  }
  const whole = normalizeAnswer(english.replace(/\([^)]*\)/g, ' '))
  if (whole) {
    variants.add(whole)
    const strippedWhole = stripEnglishFillers(whole)
    if (strippedWhole) variants.add(strippedWhole)
  }
  return [...variants]
}

export function englishChoiceKeys(english: string): string[] {
  return englishVariants(english).map((variant) => variant.replace(/\s+/g, ''))
}

export function promptFor(card: Flashcard, direction: StudyDirection): string {
  return direction === 'zh-en' ? card.hanzi : card.english
}

export function expectedAnswer(card: Flashcard, direction: StudyDirection): string {
  return direction === 'zh-en' ? card.english : `${card.hanzi} · ${card.pinyin}`
}

export function matchesEnglishAnswer(input: string, card: Flashcard): boolean {
  const normalized = normalizeAnswer(input)
  if (!normalized) return false
  const typed = new Set(
    [normalized, stripEnglishFillers(normalized), normalized.replace(/\s+/g, '')].filter(Boolean),
  )
  const variants = englishVariants(card.english)
  if (variants.some((variant) => typed.has(variant) || typed.has(variant.replace(/\s+/g, '')))) {
    return true
  }
  return variants.some((variant) => variant.replace(/\s+/g, '') === normalized.replace(/\s+/g, ''))
}

export function matchesPinyinAnswer(input: string, card: Flashcard): boolean {
  const typed = compactPinyin(input)
  const expected = compactPinyin(card.pinyinPlain || card.pinyin)
  return Boolean(typed) && typed === expected
}

export function matchesHanziOnly(input: string, card: Flashcard): boolean {
  const typed = normalizeAnswer(input).replace(/\s+/g, '')
  const expected = normalizeAnswer(card.hanzi).replace(/\s+/g, '')
  return Boolean(typed) && typed === expected
}

export function matchesCharacterRecognition(input: string, card: Flashcard): boolean {
  return matchesEnglishAnswer(input, card) || matchesPinyinAnswer(input, card)
}

export function matchesWrittenAnswer(
  input: string,
  card: Flashcard,
  direction: StudyDirection,
): boolean {
  const normalized = normalizeAnswer(input)
  if (!normalized) return false

  if (direction === 'zh-en') {
    return matchesEnglishAnswer(input, card)
  }

  return matchesMandarinAnswer(input, card)
}

export function choiceLabel(card: Flashcard, direction: StudyDirection): string {
  return direction === 'zh-en' ? card.english : `${card.hanzi}  ${card.pinyin}`
}

export function recallHint(card: Flashcard): string {
  const chars = hanziCharCount(card.hanzi)
  const first = (card.pinyinPlain || card.pinyin).trim().charAt(0).toLowerCase()
  const charLabel = chars === 1 ? 'character' : 'characters'
  return `${chars} ${charLabel} · starts with ${first}`
}
