import { useEffect, useRef } from 'react'
import { APP_NAME, type ChatMessage } from '@shared/types'
import Markdown from './Markdown'
import { IconScreen } from './Icons'

interface Props {
  messages: ChatMessage[]
  busyId: string | null
}

export default function MessageList({ messages, busyId }: Props) {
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
              ) : busyId === m.id ? (
                <span className="typing">
                  <i />
                  <i />
                  <i />
                </span>
              ) : null}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
