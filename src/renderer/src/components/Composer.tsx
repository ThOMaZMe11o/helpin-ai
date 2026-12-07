import { useEffect, useRef, useState } from 'react'
import { useDictation } from '../useDictation'
import { IconMic, IconSend, IconStop } from './Icons'

interface Props {
  busy: boolean
  screenOn: boolean
  voiceInput: boolean
  onSend: (text: string) => void
  onStop: () => void
}

const DICTATION_STATUS = {
  idle: '',
  opening: 'Abrindo o microfone…',
  recording: 'Gravando… Clique no botão de parar para transcrever.',
  transcribing: 'Transcrevendo o áudio…'
}

export default function Composer({ busy, screenOn, voiceInput, onSend, onStop }: Props) {
  const [text, setText] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)
  const dictation = useDictation(voiceInput, (transcript) => {
    setText((draft) => [draft.trimEnd(), transcript].filter(Boolean).join(' '))
    ref.current?.focus()
  })
  const recording = dictation.phase === 'recording'
  const canSend = dictation.phase === 'idle' && Boolean(text.trim())
  const micLabel = recording ? 'Parar e transcrever' : 'Gravar áudio'
  const voiceMessage = dictation.error || DICTATION_STATUS[dictation.phase]

  useEffect(() => window.api.onFocusInput(() => ref.current?.focus()), [])
  useEffect(() => ref.current?.focus(), [])

  const submit = () => {
    if (!canSend || busy) return
    onSend(text.trim())
    setText('')
  }

  return (
    <>
      {voiceInput && voiceMessage && (
        <p className={`voice-status${dictation.error ? ' bad' : ''}`} role={dictation.error ? 'alert' : 'status'}>
          {voiceMessage}
        </p>
      )}
      <div className="composer">
        <p className="composer-screen-status" id="composer-screen-status" role="status">
          {screenOn ? 'A tela será enviada com a pergunta.' : 'Envio de tela pausado.'}
        </p>
        <textarea
          ref={ref}
          value={text}
          rows={1}
          aria-label="Pergunta"
          aria-describedby="composer-screen-status"
          placeholder="Pergunte…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
        />
        {voiceInput && (
          <button
            type="button"
            className={`send voice${recording ? ' stop' : ''}`}
            aria-label={micLabel}
            title={micLabel}
            disabled={dictation.phase === 'opening' || dictation.phase === 'transcribing'}
            onClick={dictation.toggle}
          >
            {recording ? <IconStop /> : <IconMic />}
          </button>
        )}
        {busy ? (
          <button className="send stop" onClick={onStop} title="Parar">
            <IconStop />
          </button>
        ) : (
          <button className="send" onClick={submit} disabled={!canSend} title="Enviar (Enter)">
            <IconSend />
          </button>
        )}
      </div>
    </>
  )
}
