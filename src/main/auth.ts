import { createHash } from 'node:crypto'
import { createClient, isAuthRetryableFetchError, type AuthError, type Session, type SupabaseClient } from '@supabase/supabase-js'
import type { AuthAccount, AuthCredentials, AuthResult } from '@shared/types'
import { SESSION_DURATION_MS, SessionStore } from './sessionStore'

export interface VerifiedAccount extends AuthAccount {
  profileKey: string
}

type AuthAction = 'signIn' | 'signUp'
type VerifiedResult = Extract<AuthResult, { ok: false }> | { ok: true; account: VerifiedAccount | null }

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
  if (typeof input.email !== 'string' || typeof input.password !== 'string') return null

  const email = input.email.trim()
  const password = input.password
  const minLength = action === 'signUp' ? 8 : 1
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null
  if (password.length < minLength || password.length > 256) return null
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
  private active?: { expiresAt: number }
  private expiryTimer?: NodeJS.Timeout

  constructor(private readonly onSessionEnded: () => void) {}

  async restore(): Promise<VerifiedAccount | null> {
    const config = this.configuration
    const saved = await this.storage?.read()
    if (!config || !saved) return null

    const client = this.client ??= this.createClient(config)
    const { data, error } = await client.auth.refreshSession({ refresh_token: saved.refreshToken })
    if (error && (isAuthRetryableFetchError(error) || error.status === 429 || (error.status ?? 0) >= 500)) {
      throw new Error('Não foi possível restaurar a sessão agora.')
    }

    const account = this.verifiedAccount(data.session)
    if (!account || !data.session || saved.expiresAt <= Date.now()) {
      await this.signOut()
      return null
    }

    await this.startSession(data.session, saved.expiresAt)
    return this.isActive() ? account : null
  }

  async authenticate(input: unknown, action: AuthAction): Promise<VerifiedResult> {
    const config = this.configuration
    if (!config) {
      return { ok: false, error: 'O Supabase ainda precisa ser configurado para habilitar o acesso.' }
    }

    const credentials = readCredentials(input, action)
    if (!credentials) return { ok: false, error: 'Confira o e-mail e o tamanho da senha.' }

    const client = this.client ??= this.createClient(config)
    const { data, error } = action === 'signUp'
      ? await client.auth.signUp(credentials)
      : await client.auth.signInWithPassword(credentials)

    if (error) return { ok: false, error: authError(error) }
    if (!data.session && action === 'signUp') return { ok: true, account: null }

    const account = this.verifiedAccount(data.session)
    if (!account || !data.session) {
      return { ok: false, error: 'O serviço de autenticação não retornou uma conta válida.' }
    }

    await this.startSession(data.session, Date.now() + SESSION_DURATION_MS)
    return { ok: true, account }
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

  private verifiedAccount(session: Session | null): VerifiedAccount | null {
    const user = session?.user
    if (!this.configuration || !user?.id || !user.email) return null
    const profileKey = createHash('sha256').update(`${this.configuration.url}\n${user.id}`).digest('hex')
    return { profileKey, email: user.email }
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
    if (!client) return

    try {
      await client.auth.signOut({ scope: 'local' })
    } catch {
      // A sessão local já foi descartada.
    }
    await client.auth.dispose().catch(() => {})
  }

  private createClient(config: NonNullable<ReturnType<typeof getConfiguration>>): SupabaseClient {
    const client = createClient(config.url, config.key, {
      auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false },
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
      if (event === 'TOKEN_REFRESHED' && session && this.active) return this.saveRefreshToken(session)
      if (event === 'SIGNED_OUT' && this.active) {
        this.resetExpiry()
        this.discardSavedSession()
        this.onSessionEnded()
      }
    })
    return client
  }
}
