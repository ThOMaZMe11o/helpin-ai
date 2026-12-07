import {
  MIN_CANCELLATION_DETAILS_LENGTH, readCancellationFeedback, type CancellationFeedback
} from '../../../src/shared/cancellation.ts'
import {
  applySubscription, billingResponse, BillingError, currentBilling, findCheckout, findSubscription,
  paidPeriodEnd, paidPlan, PRICE, provider, providerLink, setup, validateCheckout, validateProduct,
  type BillingConfig, type BillingRow, type Checkout, type PaidPlan, type Subscription
} from '../_shared/billing.ts'

async function syncBilling(config: BillingConfig, row: BillingRow) {
  if (row.status === 'ending' && !config.devMode) {
    if (row.expires_at && Date.parse(row.expires_at) <= Date.now()) {
      const { error } = await config.db.from('billing_subscriptions').update({ status: 'cancelled' })
        .eq('id', row.id).eq('status', 'ending')
      if (error) throw error
    }
    return
  }

  const subscription = await findSubscription(config, row)
  if (subscription) {
    const keepAppAccess = Boolean(row.app_cancel_access_until) && !subscription.cancelledDueTo
    const policy = subscription.status === 'CANCELLED' ? subscription.cancelPolicy ?? (keepAppAccess ? 'NOW' : null) : null
    await applySubscription(config, row, subscription, policy ? { policy, keepAppAccess } : undefined)
    return
  }
  if (row.status !== 'pending') return

  const checkout = await findCheckout(config, row)
  if ((checkout && ['EXPIRED', 'CANCELLED', 'REFUNDED'].includes(checkout.status)) || (!checkout && row.checkout_id)) {
    const { error } = await config.db.from('billing_subscriptions').update({ status: 'expired' })
      .eq('id', row.id).eq('status', 'pending')
    if (error) throw error
  }
}

async function openCheckout(config: BillingConfig, userId: string, plan: PaidPlan, row: BillingRow | null) {
  if (!row) {
    await validateProduct(config, plan)
    const { data, error } = await config.db.from('billing_subscriptions')
      .insert({ user_id: userId, initial_plan: plan, product_id: config.products[plan], dev_mode: config.devMode })
      .select('*').single<BillingRow>()
    if (error && error.code !== '23505') throw error
    row = data ?? await currentBilling(config, userId)
  }
  if (!row || row.status !== 'pending' || row.initial_plan !== plan) {
    throw new BillingError('Atualize o status antes de iniciar outro pagamento.', 409)
  }

  let checkout = await findCheckout(config, row)
  if (!checkout) {
    await validateProduct(config, plan, row.product_id)
    // AbacatePay returns the same checkout when externalId is reused after a retry.
    checkout = await provider<Checkout>(config, '/subscriptions/create', {
      items: [{ id: row.product_id, quantity: 1 }], externalId: row.id, methods: ['CARD']
    })
  }
  if (!checkout) throw new BillingError('Não foi possível obter o checkout.')
  validateCheckout(row, checkout)
  if (checkout.status !== 'PENDING') throw new BillingError('O checkout mudou de status. Atualize para continuar.', 409)
  const url = providerLink(checkout.url)
  const { error } = await config.db.from('billing_subscriptions').update({ checkout_id: checkout.id })
    .eq('id', row.id).eq('status', 'pending')
  if (error) throw error
  return url
}

async function schedulePlan(config: BillingConfig, row: BillingRow, plan: PaidPlan) {
  if (row.status !== 'active' || !row.subscription_id || row.paid_plan === plan) {
    throw new BillingError('Este plano não está disponível para troca agora.', 409)
  }
  if (row.next_plan === plan) return
  await validateProduct(config, plan)
  const result = await provider<{ status: string; newAmount: number; requestedAt: string }>(config, '/subscriptions/change-plan', {
    id: row.subscription_id, productId: config.products[plan], quantity: 1
  })
  if (result?.status !== 'PENDING' || result.newAmount !== PRICE[plan] || !Number.isFinite(Date.parse(result.requestedAt))) {
    throw new BillingError('A troca de plano ainda precisa ser confirmada.')
  }
  const requestedAt = new Date(result.requestedAt).toISOString()
  const { error } = await config.db.from('billing_subscriptions').update({ next_plan: plan, next_plan_requested_at: requestedAt })
    .eq('id', row.id).eq('status', 'active').neq('paid_plan', plan)
    .or(`next_plan_requested_at.is.null,next_plan_requested_at.lte.${requestedAt}`)
  if (error) throw error
}

async function openPortal(config: BillingConfig, row: BillingRow | null) {
  if (!row?.subscription_id || !row.checkout_id) throw new BillingError('Nenhuma assinatura disponível para gerenciar.', 409)
  const subscription = await findSubscription(config, row)
  if (!subscription || subscription.id !== row.subscription_id || subscription.checkoutId !== row.checkout_id ||
    subscription.devMode !== row.dev_mode || !subscription.customerId?.startsWith('cust_')) {
    throw new BillingError('Não foi possível localizar a assinatura na AbacatePay.')
  }
  const data = await provider<{ url: string }>(config, '/customer-portal/create', {
    customerId: subscription.customerId, checkoutId: row.checkout_id
  })
  if (!data?.url) throw new BillingError('Não foi possível abrir o portal da assinatura.')
  return providerLink(data.url)
}

async function cancelSubscription(config: BillingConfig, row: BillingRow | null, feedback: CancellationFeedback) {
  if (!row || row.status === 'ending') return
  if (row.status !== 'active' || !row.subscription_id || !row.checkout_id) {
    throw new BillingError('Nenhuma assinatura ativa encontrada para cancelar.', 409)
  }

  const subscription = await findSubscription(config, row)
  if (!subscription || subscription.id !== row.subscription_id || subscription.checkoutId !== row.checkout_id ||
    subscription.devMode !== row.dev_mode) {
    throw new BillingError('Não foi possível localizar a assinatura na AbacatePay.')
  }
  if (subscription.status === 'CANCELLED') {
    const policy = subscription.cancelPolicy ?? (config.devMode || row.app_cancel_access_until ? 'NOW' : null)
    if (!policy) throw new BillingError('O cancelamento ainda está sendo confirmado. Atualize o status.')
    await applySubscription(config, row, subscription, { policy, keepAppAccess: !subscription.cancelledDueTo })
    return
  }
  if (subscription.status !== 'ACTIVE') throw new BillingError('A assinatura não está disponível para cancelar.', 409)
  const endAt = config.devMode ? null : paidPeriodEnd(subscription)
  if (!config.devMode && !endAt) {
    throw new BillingError('A data do fim do ciclo não está disponível. Você pode cancelar pelo portal de cobrança.', 409)
  }

  // Save feedback and the paid period before a cancellation webhook can arrive.
  const { data: cancellationRow, error } = await config.db.from('billing_subscriptions').update({
    app_cancel_access_until: endAt,
    cancellation_reason: feedback.reason,
    cancellation_details: feedback.details
  }).eq('id', row.id).eq('status', 'active').eq('subscription_id', subscription.id).select('*').maybeSingle<BillingRow>()
  if (error) throw error
  if (!cancellationRow) return

  let confirmed: Subscription | null
  try {
    confirmed = await provider<Subscription>(config, '/subscriptions/cancel', { id: subscription.id })
  } catch (error) {
    confirmed = await findSubscription(config, cancellationRow).catch(() => null)
    if (confirmed?.status !== 'CANCELLED') throw error
  }
  if (confirmed?.status !== 'CANCELLED') confirmed = await findSubscription(config, cancellationRow)
  if (confirmed?.status !== 'CANCELLED') {
    throw new BillingError('O cancelamento ainda está sendo confirmado. Atualize o status.')
  }

  await applySubscription(config, cancellationRow, confirmed, {
    policy: confirmed.cancelPolicy ?? 'NOW', keepAppAccess: !confirmed.cancelledDueTo
  })
}

async function discardCheckout(config: BillingConfig, row: BillingRow | null) {
  if (row?.status !== 'pending') throw new BillingError('Nenhum checkout pendente encontrado.', 409)
  const checkout = await findCheckout(config, row)
  if (!checkout || checkout.status !== 'PENDING') throw new BillingError('Atualize o status do pagamento para continuar.', 409)
  const { error: bindError } = await config.db.from('billing_subscriptions').update({ checkout_id: checkout.id })
    .eq('id', row.id).eq('status', 'pending')
  if (bindError) throw bindError
  await provider(config, `/subscriptions/checkouts/delete?id=${encodeURIComponent(checkout.id)}`, {})
  const subscription = await findSubscription(config, row)
  if (subscription) {
    await applySubscription(config, { ...row, checkout_id: checkout.id }, subscription)
    return
  }
  const { error } = await config.db.from('billing_subscriptions').update({ status: 'expired' })
    .eq('id', row.id).eq('status', 'pending')
  if (error) throw error
}

export async function handleBilling(request: Request): Promise<Response> {
  try {
    if (request.method !== 'POST') throw new BillingError('Método inválido.', 405)
    const jwt = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1]
    if (!jwt) throw new BillingError('Entre na sua conta para gerenciar o plano.', 401)
    const config = setup()
    const { data, error } = await config.db.auth.getUser(jwt)
    if (error || !data.user) throw new BillingError('Entre na sua conta para gerenciar o plano.', 401)
    const userId = data.user.id
    const body = await request.json().catch(() => null)
    const action = body?.action
    if (!['status', 'subscribe', 'portal', 'discard', 'cancel'].includes(action)) throw new BillingError('Operação inválida.', 400)
    if (action === 'subscribe' && !paidPlan(body.plan)) throw new BillingError('Plano inválido.', 400)
    const feedback = action === 'cancel' ? readCancellationFeedback(body.feedback) : null
    if (action === 'cancel' && !feedback) {
      throw new BillingError(`Selecione um motivo. Se escolher Outro, escreva pelo menos ${MIN_CANCELLATION_DETAILS_LENGTH} caracteres.`, 400)
    }

    let row = await currentBilling(config, userId)
    if (row && action !== 'portal' && action !== 'cancel') {
      await syncBilling(config, row)
      row = await currentBilling(config, userId)
    }

    let url: string | undefined
    if (action === 'subscribe') {
      if (row?.status === 'active' || row?.status === 'ending') await schedulePlan(config, row, body.plan)
      else url = await openCheckout(config, userId, body.plan, row)
    }
    if (action === 'portal') url = await openPortal(config, row)
    if (action === 'discard') await discardCheckout(config, row)
    if (feedback) await cancelSubscription(config, row, feedback)
    if (action !== 'status') row = await currentBilling(config, userId)

    return Response.json({ ok: true, url, state: {
      mode: config.devMode ? 'test' : 'live',
      status: row?.status ?? 'none',
      pendingPlan: row?.status === 'pending' ? row.initial_plan : row?.next_plan ?? null,
      expiresAt: row?.expires_at ?? null
    } })
  } catch (error) {
    return billingResponse(error)
  }
}

Deno.serve(handleBilling)
