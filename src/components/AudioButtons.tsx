import { speakChinese } from '../lib/speech'
import { SpeakerIcon } from './Icons'

export function AudioButtons({
  text,
  enabled = true,
}: {
  text: string
  enabled?: boolean
}) {
  if (!enabled) return null
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className="btn btn-ghost"
        style={{ padding: '0.45rem 0.7rem' }}
        onClick={(event) => {
          event.stopPropagation()
          speakChinese(text, 1)
        }}
        aria-label="Play pronunciation"
        title="Play pronunciation"
      >
        <SpeakerIcon />
      </button>
      <button
        type="button"
        className="btn btn-ghost"
        style={{ padding: '0.45rem 0.7rem', fontSize: '0.78rem' }}
        onClick={(event) => {
          event.stopPropagation()
          speakChinese(text, 0.7)
        }}
        aria-label="Play slow pronunciation"
        title="Slow 0.7x"
      >
        0.7x
      </button>
    </div>
  )
}
