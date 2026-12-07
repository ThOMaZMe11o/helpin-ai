import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { MAX_SUPPORT_MESSAGE_LENGTH, type SupportRequest } from '@shared/types'
import { IconSend } from './Icons'
import SupportDiagnostics from './SupportDiagnostics'

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

interface Props {
  signedIn: boolean
  active: boolean
}

export default function SupportPanel({ signedIn, active }: Props) {
  const inFlight = useRef(false)
  const draftRequest = useRef<{ id: string; message: string } | null>(null)
  const [message, setMessage] = useState('')
  const [requests, setRequests] = useState<SupportRequest[]>([])
  const [action, setAction] = useState<'loading' | 'sending' | null>(null)
  const [loadError, setLoadError] = useState('')
  const [sendError, setSendError] = useState('')
  const [sent, setSent] = useState(false)

  const loadRequests = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    setAction('loading')
    setLoadError('')
    try {
      const result = await window.api.listSupportRequests()
      if (result.ok) setRequests(result.requests)
      else setLoadError(result.error)
    } catch {
      setLoadError('Não foi possível carregar suas solicitações. Tente novamente.')
    } finally {
      inFlight.current = false
      setAction(null)
    }
  }, [])

  useEffect(() => {
    if (signedIn && active) void loadRequests()
  }, [active, signedIn, loadRequests])

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const text = message.trim()
    if (!signedIn || !text || inFlight.current) return
    const pending = draftRequest.current?.message === text ? draftRequest.current : { id: crypto.randomUUID(), message: text }
    draftRequest.current = pending
    inFlight.current = true
    setAction('sending')
    setSendError('')
    setSent(false)
    try {
      const result = await window.api.sendSupportRequest(pending.id, pending.message)
      if (!result.ok) {
        setSendError(result.error)
        return
      }
      setRequests((previous) => [result.request, ...previous.filter(({ id }) => id !== result.request.id)])
      draftRequest.current = null
      setMessage('')
      setSent(true)
    } catch {
      setSendError('Não foi possível enviar sua dúvida. Tente novamente.')
    } finally {
      inFlight.current = false
      setAction(null)
    }
  }

  if (!signedIn) {
    return (
      <>
        <p className="support-muted">Entre na sua conta para enviar uma dúvida ao suporte.</p>
        <SupportDiagnostics />
      </>
    )
  }

  return (
    <>
      <form className="support-form" onSubmit={send}>
        <label htmlFor="support-message">Enviar uma dúvida</label>
        <textarea
          id="support-message"
          rows={4}
          value={message}
          maxLength={MAX_SUPPORT_MESSAGE_LENGTH}
          readOnly={action === 'sending'}
          onChange={(event) => { setMessage(event.target.value); setSent(false); setSendError('') }}
          required
        />
        <div className="support-send">
          <button className="primary" type="submit" disabled={action !== null || !message.trim()}>
            <IconSend /> {action === 'sending' ? 'Enviando…' : 'Enviar dúvida'}
          </button>
          {sent && <span className="ok" role="status">Dúvida enviada.</span>}
          {sendError && <p className="bad" role="alert">{sendError}</p>}
        </div>
      </form>

      <SupportDiagnostics />

      <section aria-labelledby="support-requests">
        <header className="support-requests-header">
          <h2 id="support-requests">Solicitações recentes</h2>
          <button className="link" type="button" disabled={action !== null} onClick={() => void loadRequests()}>
            {action === 'loading' ? 'Carregando…' : 'Atualizar'}
          </button>
        </header>
        {loadError && <p className="bad" role="alert">{loadError}</p>}
        {!requests.length && !loadError && action !== 'loading' && <p className="support-muted">Nenhuma dúvida enviada.</p>}
        {requests.length > 0 && (
          <ul className="support-requests">
            {requests.map(({ id, message: question, response, created_at }) => (
              <li key={id}>
                <header>
                  <time dateTime={created_at}>{dateFormat.format(new Date(created_at))}</time>
                  <span className={response ? 'ok' : 'support-muted'}>{response ? 'Respondida' : 'Aguardando resposta'}</span>
                </header>
                <p>{question}</p>
                {response && <div className="support-answer"><strong>Resposta do suporte</strong><p>{response}</p></div>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
