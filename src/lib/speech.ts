let voicesReady = false
let currentAudio: HTMLAudioElement | null = null
let playback = { cardId: null as string | null, rate: 1 }
const listeners = new Set<() => void>()

function emit(): void {
  listeners.forEach((listener) => listener())
}

function loadVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !window.speechSynthesis) return []
  return window.speechSynthesis.getVoices()
}

export function initSpeech(): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return
  const markReady = () => {
    voicesReady = loadVoices().length > 0
  }
  markReady()
  window.speechSynthesis.addEventListener('voiceschanged', markReady)
}

export function subscribePlayback(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getPlaybackState(): { cardId: string | null; rate: number } {
  return playback
}

function speakChineseFallback(text: string, rate: number, onDone: () => void): boolean {
  if (typeof window === 'undefined' || !window.speechSynthesis) {
    onDone()
    return false
  }
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'zh-CN'
  utterance.rate = rate
  const voices = loadVoices()
  const voice =
    voices.find((item) => item.lang === 'zh-CN') ??
    voices.find((item) => item.lang.toLowerCase().startsWith('zh'))
  if (voice) utterance.voice = voice
  utterance.onend = onDone
  utterance.onerror = onDone
  window.speechSynthesis.speak(utterance)
  return Boolean(voice) || voicesReady || voices.length === 0
}

export function stopPlayback(): void {
  if (currentAudio) {
    currentAudio.onended = null
    currentAudio.onerror = null
    currentAudio.pause()
    currentAudio.removeAttribute('src')
    currentAudio.load()
    currentAudio = null
  }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.cancel()
  }
  if (playback.cardId !== null) {
    playback = { cardId: null, rate: 1 }
    emit()
  }
}

export function playCardAudio(cardId: string, hanzi: string, rate = 1): void {
  if (typeof window === 'undefined') return
  stopPlayback()

  const audio = new Audio(`/audio/${encodeURIComponent(cardId)}.mp3`)
  currentAudio = audio
  playback = { cardId, rate }
  emit()

  let settled = false
  const finish = () => {
    if (currentAudio !== audio) return
    currentAudio = null
    playback = { cardId: null, rate: 1 }
    emit()
  }
  const fallback = () => {
    if (settled || currentAudio !== audio) return
    settled = true
    currentAudio = null
    speakChineseFallback(hanzi, rate, () => {
      if (playback.cardId === cardId) {
        playback = { cardId: null, rate: 1 }
        emit()
      }
    })
  }

  audio.playbackRate = rate
  audio.onended = () => {
    if (settled) return
    settled = true
    finish()
  }
  audio.onerror = fallback
  void audio.play().catch(fallback)
}

