import { createHash } from 'node:crypto'
import { createClient, FunctionsHttpError, isAuthRetryableFetchError, type AuthError, type Session, type SupabaseClient, type User } from '@supabase/supabase-js'
import {
  DISPLAY_NAME_MAX_LENGTH, MAX_SUPPORT_MESSAGE_LENGTH, type AuthAccount, type AuthCredentials, type AuthFailure,
  type AuthOperationResult, type BillingRequest, type BillingResult, type SupportListResult, type SupportRequest,
  type SupportSendResult
} from '@shared/types'
import { SESSION_DURATION_MS, SessionStore } from './sessionStore'

export interface VerifiedAccount extends AuthAccount {
  profileKey: string
  planExpiresAt: number | null
}

type AuthAction = 'signIn' | 'signUp'
type VerifiedResult = AuthFailure | { ok: true; account: VerifiedAccount | null }
type VerifiedUpdate = AuthFailure | { ok: true; account: VerifiedAccount }

const MISSING_CONFIG: AuthFailure = { ok: false, error: 'O Supabase ainda precisa ser configurado para habilitar o acesso.' }
const SUPPORT_SIGN_IN: AuthFailure = { ok: false, error: 'Entre na sua conta para falar com o suporte.' }
const SUPPORT_FIELDS = 'id,message,response,created_at'

function readEmail(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const email = input.trim()
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null
}

function getConfiguration() {
  const projectUrl = import.meta.env.MAIN_VITE_SUPABASE_URL?.trim()
  const key = import.meta.env.MAIN_VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!projectUrl || !key?.startsWith('sb_publishable_')) return null

  try {
    const url = new URL(projectUrl)
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null
    return { url: url.origin, key }
  } catch {
    return null
  }
}

function readCredentials(input: unknown, action: AuthAction): AuthCredentials | null {
  if (!input || typeof input !== 'object' || !('email' in input) || !('password' in input)) return null
  const email = readEmail(input.email)
  const password = input.password
  const minLength = action === 'signUp' ? 8 : 1
  if (!email || typeof password !== 'string' || password.length < minLength || password.length > 256) return null
  return { email, password }
}

function authError(error: AuthError): string {
  if (error.code === 'invalid_credentials') return 'E-mail ou senha incorretos.'
  if (error.code === 'email_not_confirmed') return 'Confirme seu e-mail antes de entrar.'
  if (error.code === 'email_address_not_authorized') return 'Este e-mail ainda não está autorizado a receber a confirmação do cadastro.'
  if (error.code === 'weak_password') return 'Escolha uma senha mais forte e tente novamente.'
  if (error.code === 'signup_disabled') return 'A criação de contas está indisponível no momento.'
  if (error.status === 429) return 'Muitas tentativas. Aguarde um pouco e tente novamente.'
  if (!error.status || error.status >= 500) return 'Não foi possível conectar ao serviço de autenticação. Tente novamente.'
  return 'Não foi possível autenticar com esses dados. Confira seu e-mail e sua senha.'
}

export class SupabaseAuth {
  private readonly configuration = getConfiguration()
  private readonly storage = this.configuration ? new SessionStore(this.configuration.url) : null
  private client?: SupabaseClient
  private recovery?: { client: SupabaseClient; expiresAt: number }
  private active?: { expiresAt: number }
  private expiryTimer?: NodeJS.Timeout

  constructor(
    private readonly onSessionEnded: () => void,
    private readonly onAccountRefreshed: (account: VerifiedAccount) => void
  ) {}

  async restore(): Promise<VerifiedAccount | null> {
    const config = this.configuration
    const saved = await this.storage?.read()
    if (!config || !saved) return null

    const client = this.client ??= this.createClient(config)
    const { data, error } = await client.auth.refreshSession({ refresh_token: saved.refreshToken })
    if (error && (isAuthRetryableFetchError(error) || error.status === 429 || (error.status ?? 0) >= 500)) {
      throw new Error('Não foi possível restaurar a sessão agora.')
    }

    const account = this.verifiedAccount(data.session?.user)
    if (!account || !data.session || saved.expiresAt <= Date.now()) {
      await this.signOut()
      return null
    }

    await this.startSession(data.session, saved.expiresAt)
    return this.isActive() ? account : null
  }

  async authenticate(input: unknown, action: AuthAction): Promise<VerifiedResult> {
    const config = this.configuration
    if (!config) return MISSING_CONFIG

    const credentials = readCredentials(input, action)
    if (!credentials) return { ok: false, error: 'Confira o e-mail e o tamanho da senha.' }

    await this.cancelPasswordReset()
    const client = this.client ??= this.createClient(config)
    const { data, error } = action === 'signUp'
      ? await client.auth.signUp(credentials)
      : await client.auth.signInWithPassword(credentials)

    if (error) return { ok: false, error: authError(error) }
    if (!data.session && action === 'signUp') return { ok: true, account: null }

    const account = this.verifiedAccount(data.session?.user)
    if (!account || !data.session) {
      return { ok: false, error: 'O serviço de autenticação não retornou uma conta válida.' }
    }

    await this.startSession(data.session, Date.now() + SESSION_DURATION_MS)
    return { ok: true, account }
  }

  async updateDisplayName(name: unknown): Promise<VerifiedUpdate> {
    const client = this.client
    if (!client || !this.isActive()) return { ok: false, error: 'Entre na sua conta novamente.' }
    if (typeof name !== 'string' || name.trim().length > DISPLAY_NAME_MAX_LENGTH || /[\r\n]/.test(name)) {
      return { ok: false, error: `Use até ${DISPLAY_NAME_MAX_LENGTH} caracteres no nome.` }
    }

    const { data, error } = await client.auth.updateUser({ data: { display_name: name.trim() || null } })
    if (error) return { ok: false, error: 'Não foi possível salvar seu nome. Tente novamente.' }
    const account = this.verifiedAccount(data.user)
    return account && this.client === client && this.isActive()
      ? { ok: true, account }
      : { ok: false, error: 'Entre na sua conta novamente.' }
  }

  async billing(request: BillingRequest): Promise<BillingResult> {
    const client = this.client
    if (!client || !this.isActive()) return { ok: false, error: 'Entre na sua conta para gerenciar o plano.' }
    const { data, error } = await client.functions.invoke<BillingResult>('billing', { body: request })
    if (!error && data && this.client === client && this.isActive()) return data
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null)
      if (body?.ok === false && typeof body.error === 'string') return { ok: false, error: body.error }
      if (error.context.status === 404) return { ok: false, error: 'A cobrança dos planos ainda precisa ser configurada.' }
    }
    return { ok: false, error: 'Não foi possível consultar a assinatura. Tente novamente.' }
  }

  async refreshAccount(): Promise<VerifiedAccount | null> {
    const client = this.client
    if (!client || !this.isActive()) return null
    const { data, error } = await client.auth.getUser()
    return !error && this.client === client && this.isActive() ? this.verifiedAccount(data.user) : null
  }

  async listSupportRequests(): Promise<SupportListResult> {
    const client = this.client
    if (!client || !this.isActive()) return SUPPORT_SIGN_IN
    const { data, error } = await client.from('support_requests').select(SUPPORT_FIELDS)
      .order('created_at', { ascending: false }).limit(20)
    if (client !== this.client || !this.isActive()) return SUPPORT_SIGN_IN
    if (error) return { ok: false, error: 'Não foi possível carregar suas solicitações. Tente novamente.' }
    return { ok: true, requests: data }
  }

  async sendSupportRequest(id: unknown, input: unknown): Promise<SupportSendResult> {
    const client = this.client
    if (!client || !this.isActive()) return SUPPORT_SIGN_IN
    if (typeof id !== 'string' || !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(id)) {
      return { ok: false, error: 'Não foi possível preparar a solicitação. Tente novamente.' }
    }
    const message = typeof input === 'string' ? input.trim() : ''
    if (!message || message.length > MAX_SUPPORT_MESSAGE_LENGTH) {
      return { ok: false, error: `Escreva uma dúvida de até ${MAX_SUPPORT_MESSAGE_LENGTH} caracteres.` }
    }

    let result = await client.from('support_requests').insert({ id, message }).select(SUPPORT_FIELDS).single<SupportRequest>()
    if (result.error?.code === '23505' && client === this.client && this.isActive()) {
      // A retry can arrive after the original insert succeeded but its response was lost.
      result = await client.from('support_requests').select(SUPPORT_FIELDS).eq('id', id).single<SupportRequest>()
    }
    if (client !== this.client || !this.isActive()) return SUPPORT_SIGN_IN
    if (result.error || result.data?.message !== message) {
      return { ok: false, error: 'Não foi possível enviar sua dúvida. Tente novamente.' }
    }
    return { ok: true, request: result.data }
  }

  async sendPasswordReset(input: unknown): Promise<AuthOperationResult> {
    const config = this.configuration
    if (!config) return MISSING_CONFIG
    const email = readEmail(input)
    if (!email) return { ok: false, error: 'Digite um e-mail válido.' }

    await this.cancelPasswordReset()
    const client = this.client ??= this.createClient(config)
    const { error } = await client.auth.resetPasswordForEmail(email)
    if (!error || error.code === 'user_not_found') return { ok: true }
    if (error.status === 429 || error.code === 'over_email_send_rate_limit') {
      return { ok: false, error: 'Aguarde um pouco antes de solicitar outro código.' }
    }
    if (error.code === 'email_address_not_authorized') {
      return { ok: false, error: 'Este e-mail ainda não está autorizado a receber mensagens deste projeto Supabase.' }
    }
    return { ok: false, error: 'Não foi possível enviar o código. Tente novamente.' }
  }

  async verifyRecoveryCode(input: unknown, token: unknown): Promise<AuthOperationResult> {
    const config = this.configuration
    if (!config) return MISSING_CONFIG
    const email = readEmail(input)
    if (!email || typeof token !== 'string' || !/^\d{6,10}$/.test(token)) {
      return { ok: false, error: 'Digite o código numérico que recebeu no e-mail.' }
    }

    await this.cancelPasswordReset()
    const client = this.createClient(config, false)
    try {
      const { data, error } = await client.auth.verifyOtp({ email, token, type: 'recovery' })
      if (error?.status === 429) return { ok: false, error: authError(error) }
      if (error && (isAuthRetryableFetchError(error) || (error.status ?? 0) >= 500)) {
        return { ok: false, error: 'Não foi possível verificar o código. Tente novamente.' }
      }
      if (error || !data.session || data.session.user.email?.toLowerCase() !== email.toLowerCase()) {
        return { ok: false, error: 'Código inválido ou expirado. Confira o e-mail ou solicite outro código.' }
      }
      const { expires_at, expires_in } = data.session
      this.recovery = { client, expiresAt: (expires_at ?? Date.now() / 1000 + expires_in) * 1000 }
      return { ok: true }
    } finally {
      if (this.recovery?.client !== client) await client.auth.dispose().catch(() => {})
    }
  }

  async resetPassword(password: unknown): Promise<AuthOperationResult> {
    const recovery = this.recovery
    if (!recovery || recovery.expiresAt <= Date.now()) {
      await this.cancelPasswordReset()
      return { ok: false, error: 'A recuperação expirou. Solicite outro código.' }
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 256) {
      return { ok: false, error: 'Use uma senha com pelo menos 8 caracteres.' }
    }

    const { error } = await recovery.client.auth.updateUser({ password })
    if (error?.code === 'same_password') return { ok: false, error: 'Escolha uma senha diferente da anterior.' }
    if (error?.code === 'weak_password') return { ok: false, error: authError(error) }
    if (error) return { ok: false, error: 'Não foi possível redefinir a senha. Tente novamente.' }

    this.discardSavedSession()
    await this.cancelPasswordReset()
    return { ok: true }
  }

  async cancelPasswordReset(): Promise<void> {
    const recovery = this.recovery
    this.recovery = undefined
    if (recovery) await this.disposeSession(recovery.client)
  }

  async signOut(): Promise<void> {
    this.storage?.clear()
    await this.endSession()
  }

  isActive(): boolean {
    if (!this.active) return false
    if (Date.now() < this.active.expiresAt) return true
    this.discardSavedSession()
    void this.endSession()
    return false
  }

  private verifiedAccount(user: User | null | undefined): VerifiedAccount | null {
    if (!this.configuration || !user?.id || !user.email) return null
    const profileKey = createHash('sha256').update(`${this.configuration.url}\n${user.id}`).digest('hex')
    const displayName = user.user_metadata?.display_name
    const plan = user.app_metadata?.plan
    const expiry = user.app_metadata?.plan_expires_at
    const expiresAt = typeof expiry === 'string' ? Date.parse(expiry) : NaN
    const planExpiresAt = Number.isFinite(expiresAt) ? expiresAt : null
    return {
      profileKey,
      email: user.email,
      displayName: typeof displayName === 'string' ? displayName.trim().slice(0, DISPLAY_NAME_MAX_LENGTH) : '',
      plan: (plan === 'standard' || plan === 'premium') && (planExpiresAt === null || planExpiresAt > Date.now()) ? plan : 'free',
      planExpiresAt
    }
  }

  private async startSession(session: Session, expiresAt: number): Promise<void> {
    this.resetExpiry()
    this.active = { expiresAt }
    this.scheduleExpiry()
    await this.saveRefreshToken(session)
  }

  private scheduleExpiry(): void {
    if (!this.active) return
    this.expiryTimer = setTimeout(() => {
      if (this.isActive()) this.scheduleExpiry()
    }, Math.max(0, this.active.expiresAt - Date.now()))
  }

  private resetExpiry(): void {
    this.active = undefined
    clearTimeout(this.expiryTimer)
    this.expiryTimer = undefined
  }

  private discardSavedSession(): void {
    try {
      this.storage?.clear()
    } catch {
      console.warn('[auth] Não foi possível remover a sessão salva.')
    }
  }

  private async saveRefreshToken(session: Session): Promise<void> {
    const active = this.active
    if (!active) return
    const isCurrent = () => this.active === active && Date.now() < active.expiresAt
    try {
      await this.storage?.save({ refreshToken: session.refresh_token, expiresAt: active.expiresAt }, isCurrent)
    } catch {
      if (isCurrent()) this.discardSavedSession()
      console.warn('[auth] Não foi possível salvar a sessão neste computador.')
    }
  }

  private async endSession(): Promise<void> {
    const client = this.client
    this.client = undefined
    this.resetExpiry()
    this.onSessionEnded()
    if (client) await this.disposeSession(client)
  }

  private async disposeSession(client: SupabaseClient): Promise<void> {
    try {
      await client.auth.signOut({ scope: 'local' })
    } catch {
      // A sessão local já foi descartada.
    }
    await client.auth.dispose().catch(() => {})
  }

  private createClient(config: NonNullable<ReturnType<typeof getConfiguration>>, autoRefreshToken = true): SupabaseClient {
    const client = createClient(config.url, config.key, {
      auth: { persistSession: false, autoRefreshToken, detectSessionInUrl: false },
      global: {
        fetch: (input, init) => fetch(input, {
          ...init,
          redirect: 'error',
          signal: init?.signal
            ? AbortSignal.any([init.signal, AbortSignal.timeout(10_000)])
            : AbortSignal.timeout(10_000)
        })
      }
    })
    client.auth.onAuthStateChange((event, session) => {
      if (this.client !== client) return
      if (event === 'TOKEN_REFRESHED' && session && this.isActive()) {
        const account = this.verifiedAccount(session.user)
        if (account) this.onAccountRefreshed(account)
        return this.saveRefreshToken(session)
      }
      if (event === 'SIGNED_OUT' && this.active) {
        this.resetExpiry()
        this.discardSavedSession()
        this.onSessionEnded()
      }
    })
    return client
  }
}
