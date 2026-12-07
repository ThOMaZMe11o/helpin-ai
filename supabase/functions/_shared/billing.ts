import { createClient } from 'npm:@supabase/supabase-js@2.120.0'

export const PRICE = { standard: 4900, premium: 9900 } as const
export type PaidPlan = keyof typeof PRICE
export type BillingRow = {
  id: string
  user_id: string
  dev_mode: boolean
  initial_plan: PaidPlan
  product_id: string
  status: 'pending' | 'active' | 'ending' | 'cancelled' | 'expired'
  checkout_id: string | null
  subscription_id: string | null
  paid_plan: PaidPlan | null
  next_plan: PaidPlan | null
  next_plan_requested_at: string | null
  expires_at: string | null
  app_cancel_access_until: string | null
}

export type Checkout = {
  id: string
  externalId: string
  status: string
  url: string
  devMode: boolean
  amount: number
  paidAmount: number | null
  items: { id: string; quantity: number }[]
}

export type Subscription = {
  id: string
  checkoutId: string
  customerId: string
  devMode: boolean
  status: string
  amount: number
  method: string
  updatedAt: string
  currentPeriodEnd?: string
  nextChargeAt?: string | null
  trialEndsAt?: string | null
  cancelPolicy?: 'NOW' | 'NEXT_CYCLE' | null
  cancelledDueTo?: string | null
}

type Cancellation = { policy: 'NOW' | 'NEXT_CYCLE'; keepAppAccess?: boolean }

export class BillingError extends Error {
  constructor(message: string, readonly status = 502) { super(message) }
}

export function paidPlan(value: unknown): value is PaidPlan {
  return value === 'standard' || value === 'premium'
}

export function setup() {
  const mode = Deno.env.get('ABACATEPAY_MODE')
  const key = Deno.env.get('ABACATEPAY_API_KEY')
  const standard = Deno.env.get('ABACATEPAY_STANDARD_PRODUCT_ID')
  const premium = Deno.env.get('ABACATEPAY_PREMIUM_PRODUCT_ID')
  const webhookSecret = Deno.env.get('ABACATEPAY_WEBHOOK_SECRET')
  if ((mode !== 'test' && mode !== 'live') || !key || !standard || !premium || standard === premium || !webhookSecret || webhookSecret.length < 32) {
    throw new BillingError('A cobrança dos planos ainda precisa ser configurada.', 503)
  }

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) throw new BillingError('A cobrança dos planos ainda precisa ser configurada.', 503)
  const db = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
  return { db, key, products: { standard, premium }, devMode: mode === 'test', webhookSecret }
}

export type BillingConfig = ReturnType<typeof setup>

const missingProviderResource: Record<string, string> = {
  '/products/get': 'product not found',
  '/subscriptions/get': 'subscription not found',
  '/subscriptions/checkouts/get': 'billing not found'
}

export async function provider<T>(config: BillingConfig, path: string, body?: object): Promise<T | null> {
  const route = path.split('?')[0]
  const response = await fetch(`https://api.abacatepay.com/v2${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${config.key}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(10_000)
  })
  if (!body && response.status === 404) return null
  const payload = await response.json() as { success?: boolean; data?: T; error?: unknown }
  // AbacatePay also reports missing resources as 400 even when the endpoint documents 404.
  if (!body && response.status === 400 && typeof payload.error === 'string' &&
    payload.error.trim().toLowerCase().replace(/\.$/, '') === missingProviderResource[route]) {
    return null
  }
  if (!response.ok || payload.success !== true) {
    console.warn('AbacatePay:', route, response.status)
    throw new BillingError('A AbacatePay não conseguiu concluir a operação. Tente novamente.')
  }
  return payload.data ?? null
}

export function providerLink(raw: string): string {
  const url = new URL(raw)
  if (url.protocol !== 'https:' || url.port || url.username || url.password ||
    !['app.abacatepay.com', 'pay.abacatepay.com', 'portal.abacatepay.com'].includes(url.hostname)) {
    throw new BillingError('A AbacatePay retornou um endereço inválido.')
  }
  return url.href
}

export async function validateProduct(config: BillingConfig, plan: PaidPlan, id = config.products[plan]) {
  const product = await provider<{
    id: string; price: number; currency: string; cycle: string; status: string; devMode: boolean; trialDays?: number
  }>(config, `/products/get?id=${encodeURIComponent(id)}`)
  if (!product || product.id !== id || product.price !== PRICE[plan] || product.currency !== 'BRL' ||
    product.cycle !== 'MONTHLY' || product.status !== 'ACTIVE' || product.devMode !== config.devMode || product.trialDays) {
    throw new BillingError('O produto deste plano precisa estar ativo, com o preço e o ciclo mensal configurados.', 503)
  }
}

export function validateCheckout(row: BillingRow, checkout: Checkout): void {
  if (!checkout.id?.startsWith('bill_') || checkout.externalId !== row.id || checkout.devMode !== row.dev_mode ||
    checkout.amount !== PRICE[row.initial_plan] || checkout.items?.length !== 1 ||
    checkout.items[0].id !== row.product_id || checkout.items[0].quantity !== 1 ||
    (row.checkout_id && row.checkout_id !== checkout.id)) {
    throw new BillingError('Não foi possível confirmar os dados do checkout.')
  }
}

export async function currentBilling(config: BillingConfig, userId: string): Promise<BillingRow | null> {
  const { data, error } = await config.db.from('billing_subscriptions').select('*')
    .eq('user_id', userId).eq('dev_mode', config.devMode).in('status', ['pending', 'active', 'ending']).maybeSingle<BillingRow>()
  if (error) throw error
  return data
}

export async function findCheckout(config: BillingConfig, row: BillingRow) {
  const checkout = await provider<Checkout>(config, `/subscriptions/checkouts/get?externalId=${row.id}`)
  if (checkout) validateCheckout(row, checkout)
  return checkout
}

export async function findSubscription(config: BillingConfig, row: BillingRow) {
  const filter = row.subscription_id ? `id=${encodeURIComponent(row.subscription_id)}` : `externalId=${row.id}`
  return provider<Subscription>(config, `/subscriptions/get?${filter}`)
}

export function paidPeriodEnd(subscription: Subscription): string | null {
  const endAt = subscription.currentPeriodEnd ?? subscription.nextChargeAt
  return endAt && Number.isFinite(Date.parse(endAt)) ? new Date(endAt).toISOString() : null
}

export async function applySubscription(
  config: BillingConfig,
  row: BillingRow,
  subscription: Subscription,
  cancellation?: Cancellation
) {
  const { id, checkoutId, devMode, status, amount, updatedAt } = subscription
  const plan = amount === PRICE.standard ? 'standard' : amount === PRICE.premium ? 'premium' : null
  if (!id?.startsWith('subs_') || devMode !== row.dev_mode || !plan || !Number.isFinite(Date.parse(updatedAt)) ||
    subscription.method !== 'CARD' || (row.checkout_id && row.checkout_id !== checkoutId) ||
    (row.subscription_id && row.subscription_id !== id) || (!row.subscription_id && plan !== row.initial_plan)) {
    throw new BillingError('Não foi possível confirmar os dados da assinatura.')
  }

  // Bind the first payment even if the webhook wins the race to save the checkout ID.
  if (!row.checkout_id) {
    const checkout = await findCheckout(config, row)
    if (!checkout || checkout.id !== checkoutId ||
      (status === 'ACTIVE' && (!['PAID', 'APPROVED'].includes(checkout.status) || checkout.paidAmount !== PRICE[plan]))) {
      throw new BillingError('O primeiro pagamento ainda não foi confirmado.')
    }
  }
  if (status === 'ACTIVE' && subscription.trialEndsAt && Date.parse(subscription.trialEndsAt) > Date.now()) {
    throw new BillingError('O primeiro pagamento ainda não foi confirmado.')
  }

  if (status === 'ACTIVE' && cancellation) throw new BillingError('O cancelamento ainda está sendo confirmado.')
  if (status !== 'ACTIVE' && status !== 'CANCELLED') return
  if (status === 'CANCELLED' && !config.devMode && !cancellation) return

  const keepPaidPeriod = !config.devMode && cancellation?.policy === 'NEXT_CYCLE'
  const providerEnd = keepPaidPeriod || cancellation?.keepAppAccess ? paidPeriodEnd(subscription) : null
  const savedEnd = !config.devMode && cancellation?.keepAppAccess ? row.app_cancel_access_until : null
  const endAt = keepPaidPeriod ? providerEnd :
    savedEnd && providerEnd && Date.parse(providerEnd) > Date.parse(savedEnd) ? providerEnd : savedEnd
  if (keepPaidPeriod && !endAt) {
    throw new BillingError('O fim do ciclo pago ainda não foi confirmado.')
  }
  const nextStatus = status === 'ACTIVE' ? 'active' : endAt && Date.parse(endAt) > Date.now() ? 'ending' : 'cancelled'
  const { error } = await config.db.rpc('apply_billing_subscription', {
    bill_id: row.id, checkout: checkoutId, subscription: id, new_status: nextStatus, new_plan: plan,
    end_at: nextStatus === 'ending' ? endAt : null, provider_time: updatedAt
  })
  if (error) throw error
}

export function billingResponse(error: unknown): Response {
  if (error instanceof BillingError) return Response.json({ ok: false, error: error.message }, { status: error.status })
  console.error('Billing operation failed:', error instanceof Error ? error.name : 'database error')
  return Response.json({ ok: false, error: 'Não foi possível atualizar a cobrança. Tente novamente.' }, { status: 503 })
}
