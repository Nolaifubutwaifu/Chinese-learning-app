import type { Flashcard, FrontFace } from '../types'
import { AudioButtons } from './AudioButtons'

function FaceContent({
  card,
  face,
  showPinyin,
  audioEnabled,
}: {
  card: Flashcard
  face: FrontFace
  showPinyin: boolean
  audioEnabled: boolean
}) {
  if (face === 'english') {
    return (
      <>
        <p className="muted mb-3 text-sm uppercase tracking-[0.16em]">English</p>
        <p className="text-center text-3xl font-bold md:text-4xl">{card.english}</p>
        {card.notes ? <p className="muted mt-4 max-w-md text-center text-sm">{card.notes}</p> : null}
      </>
    )
  }

  return (
    <>
      <p className="muted mb-3 text-sm uppercase tracking-[0.16em]">Mandarin</p>
      <p className="hanzi text-center text-5xl md:text-6xl">{card.hanzi}</p>
      {showPinyin || face === 'hanzi-pinyin' ? (
        <p className="pinyin mt-3 text-xl">{card.pinyin}</p>
      ) : null}
      {card.notes ? <p className="muted mt-4 max-w-md text-center text-sm">{card.notes}</p> : null}
      <div className="mt-5">
        <AudioButtons text={card.hanzi} enabled={audioEnabled} />
      </div>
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
        <div className="flip-face">
          <FaceContent
            card={card}
            face={frontFace}
            showPinyin={showPinyin}
            audioEnabled={audioEnabled}
          />
        </div>
        <div className="flip-face flip-back">
          <FaceContent
            card={card}
            face={backFace}
            showPinyin={showPinyin || backFace === 'hanzi-pinyin'}
            audioEnabled={audioEnabled}
          />
        </div>
      </div>
    </div>
  )
}
