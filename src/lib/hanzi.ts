const PUNCTUATION = /[\s。．.!?？！,，、；;：:"""''「」『』（）()]/g

export function hanziCharCount(hanzi: string): number {
  return [...hanzi.replace(PUNCTUATION, '')].length
}

export function hanziPromptClass(hanzi: string): string {
  const count = hanziCharCount(hanzi)
  if (count <= 4) return 'hanzi-prompt-lg'
  if (count <= 8) return 'hanzi-prompt-md'
  if (count <= 12) return 'hanzi-prompt-sm'
  return 'hanzi-prompt-xs'
}

export function hanziListClass(hanzi: string): string {
  const count = hanziCharCount(hanzi)
  if (count <= 6) return 'hanzi-list-lg'
  if (count <= 11) return 'hanzi-list-md'
  return 'hanzi-list-sm'
}
