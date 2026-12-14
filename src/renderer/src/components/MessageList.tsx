import { useEffect, useRef, useState } from 'react'
import type { AttachmentKind } from '@shared/attachments'
import type { ChatMessage, ChatProgressPhase } from '@shared/types'
import Markdown from './Markdown'
import penguin from '../assets/penguin.png'
import { IconDocument, IconImage, IconMic, IconScreen } from './Icons'

export interface PendingResponse {
  id: string
  startedAt: number
  phase: ChatProgressPhase
}

interface Props {
  messages: ChatMessage[]
  pendingResponse: PendingResponse | null
  voiceInput: boolean
  onDictate: () => void
  onAttach: (kind: AttachmentKind) => void
}

const PROGRESS_LABELS: Record<ChatProgressPhase, string> = {
  preparing: 'Preparando a pergunta',
  capturing: 'Capturando a tela',
  'sending-image': 'Enviando a imagem',
  'sending-attachments': 'Enviando os anexos',
  'sending-text': 'Enviando a pergunta',
  'awaiting-image': 'Aguardando a análise da imagem',
  'awaiting-attachments': 'Aguardando a análise dos anexos',
  'awaiting-text': 'Aguardando resposta',
  retrying: 'Tentando novamente'
}

export function WaitingIndicator({ startedAt, phase }: Pick<PendingResponse, 'startedAt' | 'phase'>) {
  const [seconds, setSeconds] = useState(() => Math.floor((performance.now() - startedAt) / 1000))

  useEffect(() => {
    let timeout: number
    const update = () => {
      const elapsed = performance.now() - startedAt
      setSeconds(Math.floor(elapsed / 1000))
      timeout = window.setTimeout(update, 1000 - (elapsed % 1000))
    }
    update()
    return () => window.clearTimeout(timeout)
  }, [startedAt])

  const minutes = String(Math.floor(seconds / 60)).padStart(2, '0')
  const remainder = String(seconds % 60).padStart(2, '0')

  return (
    <span className="typing">
      <span className="typing-dots" aria-hidden="true"><i /><i /><i /></span>
      <span role="status">{PROGRESS_LABELS[phase]}</span>
      <span className="typing-timer" role="timer" aria-label="Tempo de espera">{minutes}:{remainder}</span>
    </span>
  )
}

export default function MessageList({ messages, pendingResponse, voiceInput, onDictate, onAttach }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  const phase = pendingResponse?.phase

  const onScroll = () => {
    const el = ref.current
    if (!el) return
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }

  useEffect(() => {
    const el = ref.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [messages, phase])

  if (messages.length === 0) {
    return (
      <div className="messages empty" ref={ref}>
        <section className="conversation-welcome" aria-labelledby="conversation-heading">
          <img className="conversation-mark" src={penguin} alt="" width={46} height={46} />
          <h1 id="conversation-heading">Por onde devemos começar?</h1>
          <div className="conversation-actions">
            <button type="button" onClick={() => onAttach('image')}><IconImage /> Anexar imagem</button>
            <button type="button" disabled={!voiceInput} onClick={onDictate}><IconMic /> Transcrever áudio</button>
            <button type="button" onClick={() => onAttach('document')}><IconDocument /> Anexar documentos</button>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="messages" ref={ref} onScroll={onScroll}>
      {messages.map((m) => (
        <div key={m.id} className={`msg ${m.role} ${m.error ? 'error' : ''}`}>
          {m.role === 'user' ? (
            <>
              {m.attachments?.length ? (
                <ul className="sent-attachments" aria-label="Anexos da mensagem">
                  {m.attachments.map(({ name, kind }, index) => (
                    <li className="sent-attachment" key={`${index}-${name}`}>
                      {kind === 'image' ? <IconImage /> : <IconDocument />}
                      <span className="attachment-name" title={name}>{name}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="bubble">{m.text}</div>
              {m.screenSent && (
                <div className="chip" title="Um print da tela foi enviado com esta pergunta">
                  <IconScreen /> tela enviada
                </div>
              )}
            </>
          ) : (
            <div className="bubble">
              {m.text ? (
                m.error ? (
                  <span>{m.text}</span>
                ) : (
                  <Markdown text={m.text} />
                )
              ) : pendingResponse?.id === m.id ? (
                <WaitingIndicator startedAt={pendingResponse.startedAt} phase={pendingResponse.phase} />
              ) : null}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
