import { useEffect, useRef, useState } from 'react'
import { IconSend, IconStop } from './Icons'

interface Props {
  busy: boolean
  screenOn: boolean
  onSend: (text: string) => void
  onStop: () => void
}

export default function Composer({ busy, screenOn, onSend, onStop }: Props) {
  const [text, setText] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => window.api.onFocusInput(() => ref.current?.focus()), [])
  useEffect(() => ref.current?.focus(), [])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }, [text])

  const submit = () => {
    const t = text.trim()
    if (!t || busy) return
    onSend(t)
    setText('')
  }

  return (
    <div className="composer">
      <textarea
        ref={ref}
        value={text}
        rows={1}
        placeholder={screenOn ? 'Pergunte (a tela será enviada)…' : 'Pergunte (tela pausada)…'}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            submit()
          }
        }}
      />
      {busy ? (
        <button className="send stop" onClick={onStop} title="Parar">
          <IconStop />
        </button>
      ) : (
        <button className="send" onClick={submit} disabled={!text.trim()} title="Enviar (Enter)">
          <IconSend />
        </button>
      )}
    </div>
  )
}
