import type { Flashcard, StudyDirection } from '../types'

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
    .replace(/\s+/g, '')
}

function englishVariants(english: string): string[] {
  return english
    .split(/[/|,]/)
    .map((part) => normalizeAnswer(part))
    .filter(Boolean)
}

export function promptFor(card: Flashcard, direction: StudyDirection): string {
  return direction === 'zh-en' ? card.hanzi : card.english
}

export function expectedAnswer(card: Flashcard, direction: StudyDirection): string {
  return direction === 'zh-en' ? card.english : `${card.hanzi} · ${card.pinyin}`
}

export function matchesWrittenAnswer(
  input: string,
  card: Flashcard,
  direction: StudyDirection,
): boolean {
  const normalized = normalizeAnswer(input)
  if (!normalized) return false

  if (direction === 'zh-en') {
    const variants = englishVariants(card.english)
    if (variants.includes(normalized) || normalizeAnswer(card.english) === normalized) {
      return true
    }
    return variants.some((variant) => variant.replace(/\s+/g, '') === normalized.replace(/\s+/g, ''))
  }

  const hanzi = normalizeAnswer(card.hanzi)
  if (normalized === hanzi || normalized.replace(/\s+/g, '') === hanzi.replace(/\s+/g, '')) {
    return true
  }

  const pinyin = normalizeAnswer(card.pinyin)
  if (normalized === pinyin || normalized.replace(/\s+/g, '') === pinyin.replace(/\s+/g, '')) {
    return true
  }

  const plain = stripTones(card.pinyinPlain || card.pinyin)
  const typedPlain = stripTones(input)
  return typedPlain === plain
}

export function choiceLabel(card: Flashcard, direction: StudyDirection): string {
  return direction === 'zh-en' ? card.english : `${card.hanzi}  ${card.pinyin}`
}
