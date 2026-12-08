import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { CANCELLATION_REASONS, cancellationDetailsLength, MIN_CANCELLATION_DETAILS_LENGTH, readCancellationFeedback, type CancellationReason } from '@shared/cancellation'
import { GEMINI_MODELS } from '@shared/geminiModels'
import { PLAN_LABELS, type AuthAccount, type BillingRequest, type BillingState, type Plan } from '@shared/types'
import { IconCheck, IconChevronDown } from './Icons'

const PLANS: { id: Plan; price: string; includes?: Plan }[] = [
  { id: 'free', price: 'Gratuito' },
  { id: 'standard', price: 'R$ 49', includes: 'free' },
  { id: 'premium', price: 'R$ 99', includes: 'standard' }
]

const dateFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'long' })

interface Props {
  account: AuthAccount
  onClose: () => void
}

export default function PlansPanel({ account, onClose }: Props) {
  const [state, setState] = useState<BillingState | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [cancelReason, setCancelReason] = useState<CancellationReason | ''>('')
  const [cancelDetails, setCancelDetails] = useState('')
  const inFlight = useRef(false)
  const cancelDialog = useRef<HTMLDialogElement>(null)
  const awaitingPayment = state?.status === 'pending'
  const active = state?.status === 'active'
  const confirmingPlan = active && account.plan === 'free'
  const ending = state?.status === 'ending'
  const testMode = state?.mode === 'test'

  const run = useCallback(async (request: BillingRequest, quiet = false) => {
    if (inFlight.current) return false
    inFlight.current = true
    setBusy(true)
    if (!quiet) {
      setError('')
      setNotice('')
    }
    try {
      const result = await window.api.billing(request)
      if (!result.ok) {
        if (!quiet) setError(result.error)
        return false
      }
      setState(result.state)
      setError('')
      if (request.action === 'portal') setNotice('A assinatura foi aberta no navegador.')
      if (result.state.status === 'none') {
        if (request.action === 'cancel') setNotice('Assinatura cancelada.')
        if (request.action === 'discard') setNotice('Pagamento em aberto descartado.')
      }
      return true
    } catch {
      if (!quiet) setError('Não foi possível carregar a cobrança. Tente novamente.')
      return false
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    void run({ action: 'status' })
    const refresh = () => { void run({ action: 'status' }, true) }
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [run])

  useEffect(() => {
    if (!awaitingPayment && !confirmingPlan) return
    const timer = window.setInterval(() => { void run({ action: 'status' }, true) }, 8000)
    return () => window.clearInterval(timer)
  }, [awaitingPayment, confirmingPlan, run])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !cancelDialog.current?.open) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const checkoutPlan = awaitingPayment ? state.pendingPlan : null
  const expiration = Date.parse(state?.expiresAt ?? '')
  const endingAt = ending && Number.isFinite(expiration) ? dateFormat.format(expiration) : null
  const feedback = readCancellationFeedback({ reason: cancelReason, details: cancelDetails })

  const askToCancel = () => {
    setError('')
    setCancelReason('')
    setCancelDetails('')
    cancelDialog.current?.showModal()
  }

  const confirmCancellation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (feedback && await run({ action: 'cancel', feedback })) cancelDialog.current?.close()
  }

  return (
    <main className="plans-panel" aria-labelledby="plans-heading">
      <header className="plans-panel-header">
        <div className="plans-panel-title">
          <h2 id="plans-heading">Planos</h2>
          {testMode && <span className="plans-test-label">Modo teste</span>}
        </div>
        <button className="plans-back" type="button" onClick={onClose}>
          <span aria-hidden="true"><IconChevronDown /></span>Voltar
        </button>
      </header>

      <div className="plans-panel-grid">
        {PLANS.map(({ id, price, includes }) => {
          const current = id === account.plan
          const scheduled = active && state.pendingPlan === id
          const models = GEMINI_MODELS.filter((model) => model.plan === id)
          const canChoose = Boolean(state) && !busy && !current && !scheduled && !ending && !confirmingPlan &&
            (id === 'free' ? active : !checkoutPlan || checkoutPlan === id)
          const label = id === 'free' ? 'Voltar ao Free' :
            checkoutPlan === id ? 'Continuar pagamento' : active ? `Agendar ${PLAN_LABELS[id]}` : `Assinar ${PLAN_LABELS[id]}`

          return (
            <article className="plans-panel-card" data-plan={id} data-current={current || undefined} key={id}>
              <div className="plans-card-summary">
                <div className="plans-card-name">
                  <h3>{PLAN_LABELS[id]}</h3>
                  {current && <span className="plans-current-label">Plano atual</span>}
                  {scheduled && <span className="plans-current-label" role="status">Troca agendada</span>}
                </div>
                <p className="plans-panel-price"><strong>{price}</strong>{id !== 'free' && <span>/ mês</span>}</p>
              </div>
              <ul>
                {includes && <li><span aria-hidden="true"><IconCheck /></span>Inclui os modelos do {PLAN_LABELS[includes]}</li>}
                {models.map((model) => <li key={model.id}><span aria-hidden="true"><IconCheck /></span>{model.name}</li>)}
              </ul>
              {!current && !scheduled && (
                <button
                  className={`plans-choose ${id === 'free' ? 'plans-choose-secondary' : 'primary'}`}
                  type="button"
                  disabled={!canChoose}
                  onClick={() => id === 'free' ? askToCancel() : void run({ action: 'subscribe', plan: id })}
                >
                  {label}
                  <span aria-hidden="true"><IconChevronDown /></span>
                </button>
              )}
            </article>
          )
        })}
      </div>

      <section className="plans-billing" aria-labelledby="plans-billing-heading">
        <h3 id="plans-billing-heading">Assinatura</h3>
        <div role="status" aria-atomic="true">
          {!state && busy && <p>Consultando sua assinatura…</p>}
          {checkoutPlan && (
            <p className="plans-billing-message plans-billing-pending">
              <strong>Aguardando pagamento do {PLAN_LABELS[checkoutPlan]}</strong>
              Conclua na janela da AbacatePay. Esta tela é atualizada automaticamente.
            </p>
          )}
          {confirmingPlan && (
            <p className="plans-billing-message">
              <strong>{testMode ? 'Simulação confirmada' : 'Pagamento confirmado'}</strong>
              Estamos atualizando o plano na sua conta.
            </p>
          )}
          {active && !confirmingPlan && (
            <p className="plans-billing-message plans-billing-active">
              <strong>Plano {PLAN_LABELS[account.plan]} ativo</strong>
              Trocas de plano valem na próxima renovação.
            </p>
          )}
          {ending && (
            <p className="plans-billing-message">
              <strong>Renovação cancelada</strong>
              {endingAt ? `Seu plano vale até ${endingAt}. Depois, sua conta volta ao Free.` : 'Consulte o portal de cobrança para ver quando termina o acesso ao plano.'}
            </p>
          )}
          {state?.status === 'none' && <p>{testMode ? 'Simule uma assinatura pela AbacatePay.' : 'Standard e Premium têm cobrança mensal no cartão pela AbacatePay.'}</p>}
          {notice && <p className="plans-billing-message">{notice}</p>}
        </div>
        {error && <p className="plans-billing-message plans-billing-error" role="alert">{error}</p>}
        <div className="plans-billing-actions">
          <button type="button" disabled={busy} onClick={() => void run({ action: 'status' })}>
            {busy ? 'Aguarde…' : 'Atualizar status'}
          </button>
          {active && <button className="plans-cancel" type="button" disabled={busy} onClick={askToCancel}>Cancelar assinatura</button>}
          {(active || ending) && <button type="button" disabled={busy} onClick={() => void run({ action: 'portal' })}>Portal de cobrança</button>}
          {checkoutPlan && <button type="button" disabled={busy} onClick={() => void run({ action: 'discard' })}>Descartar checkout</button>}
        </div>
      </section>

      <dialog
        ref={cancelDialog}
        className="plans-cancel-dialog"
        aria-labelledby="plans-cancel-heading"
        aria-describedby="plans-cancel-details"
        onCancel={(event) => { if (busy) event.preventDefault() }}
      >
        <h3 id="plans-cancel-heading">Cancelar assinatura?</h3>
        <p id="plans-cancel-details">
          {testMode
            ? 'No Modo Teste, sua conta volta ao Free assim que o cancelamento for confirmado.'
            : 'A renovação será cancelada. Você mantém o plano até o fim do período já pago e depois volta ao Free.'}
        </p>
        <form onSubmit={confirmCancellation}>
          <fieldset className="plans-cancel-reasons" disabled={busy}>
            <legend>Por que você está cancelando?</legend>
            <div className="plans-cancel-options">
              {CANCELLATION_REASONS.map(({ id, label }) => (
                <label key={id}>
                  <input
                    type="radio"
                    name="cancellation-reason"
                    value={id}
                    checked={cancelReason === id}
                    onChange={() => setCancelReason(id)}
                    required
                  />
                  {label}
                </label>
              ))}
            </div>
            {cancelReason === 'other' && (
              <label className="plans-cancel-comment">
                Conte o motivo do cancelamento
                <textarea
                  rows={3}
                  value={cancelDetails}
                  onChange={(event) => setCancelDetails(event.target.value)}
                  aria-describedby="plans-cancel-count"
                  minLength={MIN_CANCELLATION_DETAILS_LENGTH}
                  required
                />
                <small id="plans-cancel-count">
                  Mínimo de {MIN_CANCELLATION_DETAILS_LENGTH} caracteres · {cancellationDetailsLength(cancelDetails)} digitados
                </small>
              </label>
            )}
          </fieldset>
          {error && <p className="plans-billing-message plans-billing-error" role="alert">{error}</p>}
          <div className="plans-cancel-actions">
            <button className="plans-choose-secondary" type="button" disabled={busy} onClick={() => cancelDialog.current?.close()}>Manter assinatura</button>
            <button className="plans-cancel-confirm" type="submit" disabled={busy || !feedback}>
              {busy ? 'Cancelando…' : 'Confirmar cancelamento'}
            </button>
          </div>
        </form>
      </dialog>
    </main>
  )
}
