let voicesReady = false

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

export function chineseVoiceAvailable(): boolean {
  return loadVoices().some((voice) => voice.lang.toLowerCase().startsWith('zh'))
}

export function speakChinese(text: string, rate = 1): boolean {
  if (typeof window === 'undefined' || !window.speechSynthesis) return false
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'zh-CN'
  utterance.rate = rate
  const voices = loadVoices()
  const voice =
    voices.find((item) => item.lang === 'zh-CN') ??
    voices.find((item) => item.lang.toLowerCase().startsWith('zh'))
  if (voice) utterance.voice = voice
  window.speechSynthesis.speak(utterance)
  return Boolean(voice) || voicesReady || voices.length === 0
}

export function stopSpeech(): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return
  window.speechSynthesis.cancel()
}
