import { useSyncExternalStore, type MouseEvent, type PointerEvent } from 'react'
import { getPlaybackState, playCardAudio, subscribePlayback } from '../lib/speech'
import { SpeakerIcon } from './Icons'

function stopCardGesture(event: MouseEvent | PointerEvent) {
  event.stopPropagation()
}

export function AudioButtons({
  cardId,
  hanzi,
  enabled = true,
}: {
  cardId: string
  hanzi: string
  enabled?: boolean
}) {
  const playback = useSyncExternalStore(subscribePlayback, getPlaybackState, getPlaybackState)
  if (!enabled) return null

  const playingNormal = playback.cardId === cardId && playback.rate === 1
  const playingSlow = playback.cardId === cardId && playback.rate === 0.7

  return (
    <div
      className="audio-controls"
      onClick={stopCardGesture}
      onPointerDown={stopCardGesture}
      onPointerUp={stopCardGesture}
      onPointerCancel={stopCardGesture}
    >
      <button
        type="button"
        className={`btn btn-listen ${playingNormal ? 'is-playing' : ''}`}
        onClick={(event) => {
          stopCardGesture(event)
          playCardAudio(cardId, hanzi, 1)
        }}
        aria-label="Listen"
        title="Listen"
      >
        <SpeakerIcon />
        Listen
      </button>
      <button
        type="button"
        className={`btn btn-listen-slow ${playingSlow ? 'is-playing' : ''}`}
        onClick={(event) => {
          stopCardGesture(event)
          playCardAudio(cardId, hanzi, 0.7)
        }}
        aria-label="Listen slowly"
        title="Listen slowly"
      >
        Slow
      </button>
    </div>
  )
}
