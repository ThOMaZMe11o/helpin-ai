import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { useDictation } from '../useDictation'
import { IconMic, IconPaperclip, IconScreen, IconScreenOff, IconSend, IconStop } from './Icons'

export interface ComposerHandle {
  dictate: () => void
}

interface Props {
  ref: Ref<ComposerHandle>
  busy: boolean
  screenOn: boolean
  voiceInput: boolean
  onToggleScreen: () => void
  onSend: (text: string) => void
  onStop: () => void
}

const DICTATION_STATUS = {
  idle: '',
  opening: 'Abrindo o microfone…',
  recording: 'Gravando… Clique no botão de parar para transcrever.',
  transcribing: 'Transcrevendo o áudio…'
}

export default function Composer({ ref, busy, screenOn, voiceInput, onToggleScreen, onSend, onStop }: Props) {
  const [text, setText] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const dictation = useDictation(voiceInput, (transcript) => {
    setText((draft) => [draft.trimEnd(), transcript].filter(Boolean).join(' '))
    inputRef.current?.focus()
  })

  useImperativeHandle(ref, () => ({ dictate: dictation.toggle }), [dictation.toggle])
  const recording = dictation.phase === 'recording'
  const canSend = dictation.phase === 'idle' && Boolean(text.trim())
  const micLabel = recording ? 'Parar e transcrever' : 'Gravar áudio'
  const voiceMessage = dictation.error || DICTATION_STATUS[dictation.phase]

  useEffect(() => window.api.onFocusInput(() => inputRef.current?.focus()), [])
  useEffect(() => inputRef.current?.focus(), [])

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
        <span className="visually-hidden" id="composer-screen-status" role="status">
          {screenOn ? 'A tela será enviada com a pergunta.' : 'Envio de tela pausado.'}
        </span>
        <textarea
          ref={inputRef}
          value={text}
          rows={1}
          aria-label="Pergunta"
          aria-describedby="composer-screen-status"
          placeholder="Escreva um prompt aqui…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
        />
        <div className="composer-toolbar">
          <button
            type="button"
            className={`icon-btn voice${recording ? ' stop' : ''}`}
            aria-label={micLabel}
            title={micLabel}
            disabled={!voiceInput || dictation.phase === 'opening' || dictation.phase === 'transcribing'}
            onClick={dictation.toggle}
          >
            {recording ? <IconStop /> : <IconMic />}
          </button>
          <button className="icon-btn" type="button" aria-label="Anexar arquivo" disabled><IconPaperclip /></button>
          <div className="composer-toolbar-end">
            <button className="icon-btn composer-screen" type="button" aria-label="Enviar a tela com a pergunta"
              aria-pressed={screenOn} title={screenOn ? 'Pausar envio de tela' : 'Retomar envio de tela'} onClick={onToggleScreen}>
              {screenOn ? <IconScreen /> : <IconScreenOff />}
              <span>{screenOn ? 'Tela ativa' : 'Tela pausada'}</span>
            </button>
            {busy ? (
              <button className="icon-btn send stop" type="button" onClick={onStop} aria-label="Parar" title="Parar"><IconStop /></button>
            ) : (
              <button className="icon-btn send" type="button" onClick={submit} disabled={!canSend}
                aria-label="Enviar" title="Enviar (Enter)"><IconSend /></button>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
