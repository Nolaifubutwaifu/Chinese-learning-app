import type { ReactNode } from 'react'
import { hanziPromptClass } from '../lib/hanzi'
import { AudioButtons } from './AudioButtons'

export function StudyPrompt({
  eyebrow,
  text,
  pinyin,
  cardId,
  hanzi,
  showAudio = false,
  isHanzi = true,
  notes,
  extra,
}: {
  eyebrow?: ReactNode
  text: string
  pinyin?: string
  cardId?: string
  hanzi?: string
  showAudio?: boolean
  isHanzi?: boolean
  notes?: string
  extra?: ReactNode
}) {
  const audioHanzi = hanzi ?? text
  const canPlay = Boolean(showAudio && cardId && audioHanzi)

  return (
    <div className="study-prompt">
      {eyebrow || canPlay ? (
        <div className="prompt-toolbar">
          {eyebrow ? <div className="prompt-eyebrow">{eyebrow}</div> : <span />}
          {canPlay && cardId ? <AudioButtons cardId={cardId} hanzi={audioHanzi} /> : null}
        </div>
      ) : null}
      {isHanzi ? (
        <p className={`hanzi hanzi-prompt ${hanziPromptClass(text)}`}>{text}</p>
      ) : (
        <p className="english-prompt">{text}</p>
      )}
      {pinyin ? <p className="pinyin prompt-pinyin">{pinyin}</p> : null}
      {notes ? <p className="muted mt-3 max-w-md text-sm">{notes}</p> : null}
      {extra}
    </div>
  )
}
