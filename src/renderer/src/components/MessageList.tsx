import { useEffect, useRef, useState } from 'react'
import { APP_NAME, type ChatMessage } from '@shared/types'
import Markdown from './Markdown'
import { IconScreen } from './Icons'

export interface PendingResponse {
  id: string
  startedAt: number
}

interface Props {
  messages: ChatMessage[]
  pendingResponse: PendingResponse | null
}

function WaitingIndicator({ startedAt }: { startedAt: number }) {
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
      <span role="status">Aguardando resposta</span>
      <span className="typing-timer" role="timer" aria-label="Tempo de espera">{minutes}:{remainder}</span>
    </span>
  )
}

export default function MessageList({ messages, pendingResponse }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const stick = useRef(true)

  const onScroll = () => {
    const el = ref.current
    if (!el) return
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }

  useEffect(() => {
    const el = ref.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [messages])

  if (messages.length === 0) {
    return (
      <div className="messages empty" ref={ref}>
        <div className="hint">
          <h2>Pergunte qualquer coisa</h2>
          <p>
            Ao enviar, o {APP_NAME} olha a sua tela e responde com base no que você está fazendo.
            Você pode pausar isso pelo ícone de tela.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="messages" ref={ref} onScroll={onScroll}>
      {messages.map((m) => (
        <div key={m.id} className={`msg ${m.role} ${m.error ? 'error' : ''}`}>
          {m.role === 'user' ? (
            <>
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
                <WaitingIndicator startedAt={pendingResponse.startedAt} />
              ) : null}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
