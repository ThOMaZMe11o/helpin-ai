import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { ONBOARDING_QUESTIONS, ONBOARDING_STEPS, type OnboardingStep, type OnboardingTest } from '@shared/onboarding'
import type { SecretsStatus, StreamEvent } from '@shared/types'
import penguin from '../assets/penguin.png'
import { IconArrowRight, IconCheck, IconStop } from './Icons'
import Markdown from './Markdown'
import { WaitingIndicator, type PendingResponse } from './MessageList'
import './onboarding.css'

const stepLabels: Record<OnboardingStep, string> = { connect: 'Conexão', text: 'Texto', screen: 'Tela' }
const stepTitles: Record<OnboardingStep, string> = {
  connect: 'Conecte o Gemini',
  text: 'Teste uma pergunta por texto',
  screen: 'Experimente a captura da tela'
}

type Trial =
  | { status: 'running'; text: string; pending: PendingResponse; notice?: string }
  | { status: 'done'; text: string }
  | { status: 'error'; text: string; error: string }

interface Props {
  initialStep: OnboardingStep
  secrets: SecretsStatus
  onSecretsChange: (status: SecretsStatus) => void
  onClose: () => void
}

export default function OnboardingPanel({ initialStep, secrets, onSecretsChange, onClose }: Props) {
  const [step, setStep] = useState(initialStep)
  const [key, setKey] = useState('')
  const [trial, setTrial] = useState<Trial | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const active = useRef<{ id: string; mode: OnboardingTest } | null>(null)
  const writing = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const running = trial?.status === 'running'
  const ready = trial?.status === 'done'
  const disabled = saving || running
  const stepIndex = ONBOARDING_STEPS.indexOf(step)

  useEffect(() => heading.current?.focus(), [step])

  const onEvent = useCallback((event: StreamEvent) => {
    const request = active.current
    if (!request || request.id !== event.requestId) return
    if (event.type === 'done' || event.type === 'error') active.current = null

    setTrial((current) => {
      if (current?.status !== 'running') return current
      switch (event.type) {
        case 'progress': return { ...current, pending: { ...current.pending, phase: event.phase } }
        case 'chunk': return { ...current, text: current.text + event.text }
        case 'notice': return { ...current, notice: event.text }
        case 'error': return { status: 'error', text: current.text, error: event.message }
        case 'done': return request.mode === 'screen' && !event.screenSent
          ? { status: 'error', text: current.text, error: 'A captura da tela ficou indisponível. Tente novamente.' }
          : { status: 'done', text: current.text }
      }
    })
  }, [])

  useEffect(() => {
    const off = window.api.onStream(onEvent)
    return () => {
      off()
      const request = active.current
      active.current = null
      if (request) void window.api.stop(request.id).catch(() => {})
    }
  }, [onEvent])

  const save = async (operation: () => Promise<void>) => {
    if (writing.current || active.current) return
    writing.current = true
    setSaving(true)
    setError('')
    try {
      await operation()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar o progresso. Tente novamente.')
    } finally {
      writing.current = false
      setSaving(false)
    }
  }

  const advance = async (next: OnboardingStep | 'done', textOnly = false) => {
    await window.api.setSettings(textOnly ? { onboardingStep: next, sendScreen: false } : { onboardingStep: next })
    if (next === 'done') onClose()
    else {
      setTrial(null)
      setStep(next)
    }
  }

  const connect = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = key.trim()
    if (!value && !secrets.hasGeminiKey) return
    void save(async () => {
      if (value) {
        await window.api.setSettings({ onboardingStep: 'connect' })
        const result = await window.api.setSecret('gemini', value)
        if (!result.ok) throw new Error(result.error)
        onSecretsChange(result.status)
        setKey('')
      }
      await advance('text')
    })
  }

  const runTest = (mode: OnboardingTest) => {
    if (writing.current || active.current) return
    const id = crypto.randomUUID()
    active.current = { id, mode }
    setError('')
    setTrial({ status: 'running', text: '', pending: { id, startedAt: performance.now(), phase: 'preparing' } })
    void window.api.send({ requestId: id, onboardingTest: mode }).catch(() => {
      onEvent({ requestId: id, type: 'error', message: 'Não foi possível iniciar o teste. Tente novamente.' })
    })
  }

  const stopTest = () => {
    const request = active.current
    if (request) void window.api.stop(request.id).catch(() => setError('Não foi possível parar o teste. Tente novamente.'))
  }

  return (
    <main className="onboarding" aria-labelledby="onboarding-title">
      <div className="onboarding-content">
        <header className="onboarding-header">
          <img src={penguin} width="42" height="42" alt="" />
          <h1 id="onboarding-title">Primeiro acesso</h1>
        </header>
        <ol className="onboarding-steps" aria-label="Etapas do primeiro acesso">
          {ONBOARDING_STEPS.map((item, index) => (
            <li key={item} aria-current={item === step ? 'step' : undefined} data-complete={index < stepIndex || undefined}>
              {index < stepIndex ? <span aria-hidden="true"><IconCheck /></span> : <span aria-hidden="true">{index + 1}</span>}
              {stepLabels[item]}
            </li>
          ))}
        </ol>

        <section className="onboarding-card" aria-labelledby="onboarding-step-title">
          <h2 id="onboarding-step-title" tabIndex={-1} ref={heading}>{stepTitles[step]}</h2>
          {step === 'connect' ? (
            <form onSubmit={connect}>
              <p>{secrets.hasGeminiKey ? 'Sua chave está salva neste computador. Use-a para continuar ou cole outra chave.'
                : 'Crie uma chave da API no Google AI Studio para conectar o helpin.ai ao Gemini.'}</p>
              <a className="onboarding-external" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                Abrir Google AI Studio <IconArrowRight />
              </a>
              <label className="onboarding-label">
                {secrets.hasGeminiKey ? 'Nova chave do Gemini (opcional)' : 'Chave da API do Gemini'}
                <input type="password" value={key} onChange={(event) => setKey(event.target.value)}
                  required={!secrets.hasGeminiKey} autoComplete="off" spellCheck={false}
                  placeholder="Cole a chave do Google AI Studio" readOnly={saving} />
              </label>
              <small>A chave fica criptografada neste computador.</small>
              <div className="onboarding-actions">
                <button className="primary" type="submit"
                  disabled={saving || (!key.trim() && !secrets.hasGeminiKey)}>
                  {saving ? 'Salvando…' : key.trim() || !secrets.hasGeminiKey ? 'Salvar e continuar' : 'Continuar com a chave salva'}
                </button>
                <button className="link" type="button" disabled={saving} onClick={() => void save(() => advance('done'))}>Fazer depois</button>
              </div>
            </form>
          ) : (
            <>
              <p>{step === 'text' ? 'Envie uma pergunta de exemplo para confirmar a conexão com o Gemini.'
                : 'Abra algo que você queira analisar no monitor do helpin.ai. Ao iniciar o teste, o app envia uma captura desse monitor ao Gemini.'}</p>
              <div className="onboarding-question">{ONBOARDING_QUESTIONS[step]}</div>

              {trial && (
                <div className="onboarding-response">
                  {trial.status === 'running' && !trial.text && <WaitingIndicator {...trial.pending} />}
                  {trial.text && <div className="bubble"><Markdown text={trial.text} /></div>}
                  {trial.status === 'running' && trial.notice && <p className="onboarding-muted" role="status">{trial.notice}</p>}
                  {trial.status === 'done' && <p className="ok" role="status">
                    {step === 'text' ? 'Conexão com o Gemini confirmada.' : 'Captura enviada e resposta recebida.'}
                  </p>}
                  {trial.status === 'error' && <p className="bad" role="alert">{trial.error}</p>}
                </div>
              )}

              <div className="onboarding-actions">
                {running ? (
                  <button className="onboarding-secondary" type="button" onClick={stopTest}><IconStop /> Parar teste</button>
                ) : ready ? (
                  <button className="primary" type="button" disabled={disabled}
                    onClick={() => void save(() => advance(step === 'text' ? 'screen' : 'done'))}>
                    {step === 'text' ? 'Continuar' : 'Abrir o chat'}
                  </button>
                ) : (
                  <button className="primary" type="button" disabled={disabled} onClick={() => runTest(step)}>
                    {trial?.status === 'error' ? 'Tentar novamente' : step === 'text' ? 'Testar por texto' : 'Testar com a tela'}
                  </button>
                )}
                <button className="link" type="button" disabled={disabled}
                  onClick={() => void save(() => advance(step === 'text' ? 'connect' : 'text'))}>Voltar</button>
                <button className="link" type="button" disabled={disabled}
                  onClick={() => void save(() => advance('done', step === 'screen'))}>
                  {step === 'screen' ? 'Usar só texto' : 'Fazer depois'}
                </button>
              </div>
            </>
          )}
          {error && <p className="bad" role="alert">{error}</p>}
        </section>
      </div>
    </main>
  )
}
