import { createHmac, timingSafeEqual } from 'node:crypto'
import { Buffer } from 'node:buffer'
import { applySubscription, billingResponse, BillingError, provider, setup, type BillingRow, type Subscription } from '../_shared/billing.ts'

// Public verification key published in the AbacatePay v2 webhook documentation.
const PUBLIC_KEY = 't9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9'
const EVENTS = ['subscription.completed', 'subscription.renewed', 'subscription.plan_changed', 'subscription.cancelled']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function same(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

export async function handleWebhook(request: Request): Promise<Response> {
  try {
    if (request.method !== 'POST') throw new BillingError('Método inválido.', 405)
    const config = setup()
    const secret = request.headers.get('X-Webhook-Secret') ?? new URL(request.url).searchParams.get('webhookSecret') ?? ''
    if (!same(secret, config.webhookSecret)) throw new BillingError('Webhook não autorizado.', 401)

    const raw = Buffer.from(await request.arrayBuffer())
    const expected = createHmac('sha256', PUBLIC_KEY).update(raw).digest('base64')
    if (!same(request.headers.get('X-Webhook-Signature') ?? '', expected)) {
      throw new BillingError('Assinatura do webhook inválida.', 401)
    }
    const event = JSON.parse(raw.toString('utf8'))
    if (event.devMode !== config.devMode || !EVENTS.includes(event.event) ||
      (event.event === 'subscription.plan_changed' && event.data?.status === 'PENDING')) {
      return Response.json({ ok: true })
    }

    const checkout = event.data?.checkout
    const payload = event.data?.subscription
    if (typeof checkout?.id !== 'string' || !checkout.id.startsWith('bill_') ||
      typeof payload?.id !== 'string' || !payload.id.startsWith('subs_')) {
      throw new BillingError('Evento de assinatura inválido.', 400)
    }

    const rows = () => config.db.from('billing_subscriptions').select('*').eq('dev_mode', config.devMode)
    const byCheckout = await rows().eq('checkout_id', checkout.id).maybeSingle<BillingRow>()
    if (byCheckout.error) throw byCheckout.error
    let row = byCheckout.data
    if (!row && typeof checkout.externalId === 'string' && UUID.test(checkout.externalId)) {
      const byReference = await rows().eq('id', checkout.externalId).maybeSingle<BillingRow>()
      if (byReference.error) throw byReference.error
      row = byReference.data
    }
    if (!row || row.status === 'cancelled' || row.status === 'expired') return Response.json({ ok: true })

    const subscription = await provider<Subscription>(config, `/subscriptions/get?id=${encodeURIComponent(payload.id)}`)
    if (!subscription || subscription.id !== payload.id || subscription.checkoutId !== checkout.id) {
      throw new BillingError('A assinatura ainda está sendo confirmada.')
    }
    const policy = payload.cancelPolicy
    if (event.event === 'subscription.cancelled' && policy !== 'NOW' && policy !== 'NEXT_CYCLE') {
      throw new BillingError('A política de cancelamento ainda não foi confirmada.')
    }
    await applySubscription(config, row, subscription, event.event === 'subscription.cancelled'
      ? { policy, keepAppAccess: payload.cancelledDueTo == null }
      : undefined)
    return Response.json({ ok: true })
  } catch (error) {
    return billingResponse(error)
  }
}

Deno.serve(handleWebhook)
