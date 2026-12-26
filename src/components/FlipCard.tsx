import { hanziPromptClass } from '../lib/hanzi'
import type { Flashcard, FrontFace } from '../types'
import { AudioButtons } from './AudioButtons'

function FaceContent({
  card,
  face,
  showPinyin,
}: {
  card: Flashcard
  face: FrontFace
  showPinyin: boolean
}) {
  if (face === 'english') {
    return (
      <>
        <p className="muted mb-3 text-sm uppercase tracking-[0.16em]">English</p>
        <p className="english-prompt text-center">{card.english}</p>
        {card.notes ? <p className="muted mt-4 max-w-md text-center text-sm">{card.notes}</p> : null}
      </>
    )
  }

  return (
    <>
      <p className="muted mb-3 text-sm uppercase tracking-[0.16em]">Mandarin</p>
      <p className={`hanzi hanzi-prompt text-center ${hanziPromptClass(card.hanzi)}`}>{card.hanzi}</p>
      {showPinyin || face === 'hanzi-pinyin' ? (
        <p className="pinyin prompt-pinyin text-center">{card.pinyin}</p>
      ) : null}
      {card.notes ? <p className="muted mt-4 max-w-md text-center text-sm">{card.notes}</p> : null}
    </>
  )
}

export function FlipCard({
  card,
  flipped,
  frontFace,
  showPinyin,
  audioEnabled,
  onFlip,
}: {
  card: Flashcard
  flipped: boolean
  frontFace: FrontFace
  showPinyin: boolean
  audioEnabled: boolean
  onFlip: () => void
}) {
  const backFace: FrontFace = frontFace === 'english' ? 'hanzi-pinyin' : 'english'

  return (
    <div className="flip-scene w-full">
      <div
        role="button"
        tabIndex={0}
        className={`flip-card ${flipped ? 'is-flipped' : ''}`}
        onClick={onFlip}
        onKeyDown={(event) => {
          if (event.key === 'Enter') onFlip()
        }}
        aria-label="Flip card"
      >
        <div className={`flip-face ${audioEnabled ? 'has-audio' : ''}`}>
          <FaceContent card={card} face={frontFace} showPinyin={showPinyin} />
        </div>
        <div className={`flip-face flip-back ${audioEnabled ? 'has-audio' : ''}`}>
          <FaceContent
            card={card}
            face={backFace}
            showPinyin={showPinyin || backFace === 'hanzi-pinyin'}
          />
        </div>
      </div>
      {audioEnabled ? (
        <div className="flip-audio">
          <AudioButtons cardId={card.id} hanzi={card.hanzi} />
        </div>
      ) : null}
    </div>
  )
}
