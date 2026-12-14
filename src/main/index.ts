import { app, globalShortcut, ipcMain, powerMonitor, shell, type IpcMainInvokeEvent } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { AiDiagnostics } from '@shared/diagnostics'
import { findGeminiModel } from '@shared/geminiModels'
import { ONBOARDING_QUESTIONS } from '@shared/onboarding'
import {
  APP_NAME,
  IPC,
  MAX_AUDIO_BYTES,
  SHORTCUTS,
  type AccountUpdateResult,
  type AuthAccount,
  type AuthOperationResult,
  type AuthResult,
  type BillingRequest,
  type BillingResult,
  type Settings,
  type SendRequest,
  type StreamEvent,
  type TranscriptionResult,
  type WindowAction
} from '@shared/types'
import { SettingsStore, SecretStore, accountDirectory, type SecretKind } from './store'
import { AppWindow, isAbacatePayUrl } from './window'
import { prepareAttachments } from './attachments'
import { captureActiveDisplay } from './capture'
import { ChatService } from './chat'
import { errorMessage, isRateLimit, transcribeGemini } from './providers'
import { SupabaseAuth, type VerifiedAccount } from './auth'
import { ProfilePhotoStore } from './profilePhoto'

// Mantém as configurações e as chaves existentes após a mudança de nome.
const appData = app.getPath('appData')
if (app.getPath('userData') === join(appData, APP_NAME)) {
  const profile = join(appData, 'help.ai')
  mkdirSync(profile, { recursive: true })
  app.setPath('userData', profile)
}

if (process.platform === 'win32' && app.isPackaged) app.setAppUserModelId('ai.help.app')

if (!app.requestSingleInstanceLock()) {
  app.quit()
}

let appWindow: AppWindow | null = null
const shortcutProblems: string[] = []

interface ActiveProfile {
  account: VerifiedAccount
  settings: SettingsStore
  secrets: SecretStore
  photo: ProfilePhotoStore
  chat: ChatService
  lifetime: AbortController
}

app.whenReady().then(() => {
  const lockedSettings = { ...new SettingsStore().get(), hideFromCapture: true }
  const win = new AppWindow(lockedSettings)
  appWindow = win

  const { webContents } = win.win
  let profile: ActiveProfile | null = null
  let authPending = false
  let restoring: Promise<void> | null = null
  const accountView = ({ email, displayName, plan }: VerifiedAccount): AuthAccount => ({ email, displayName, plan })

  const trustedFrame = (event: IpcMainInvokeEvent) =>
    event.sender === webContents && event.senderFrame === webContents.mainFrame

  const requireProfile = (event: IpcMainInvokeEvent): ActiveProfile => {
    if (!trustedFrame(event) || !auth.isActive() || !profile) throw new Error('Entre na sua conta para usar o assistente.')
    const { account } = profile
    if (account.plan !== 'free' && account.planExpiresAt !== null && account.planExpiresAt <= Date.now()) {
      publishAccount(profile, { ...account, plan: 'free' })
    }
    return profile
  }

  const applyWindowSettings = (settings: Settings) => {
    win.setHideFromCapture(settings.hideFromCapture)
    win.setTheme(settings.theme)
  }

  const closeProfile = () => {
    if (!profile) return
    const previous = profile
    profile = null
    previous.lifetime.abort()
    previous.chat.reset()
    win.closeCheckout()
    if (!win.win.isDestroyed()) {
      applyWindowSettings(lockedSettings)
      webContents.send(IPC.accountChanged, null)
    }
  }

  const publishAccount = (current: ActiveProfile, account: VerifiedAccount): AuthAccount => {
    const planChanged = current.account.plan !== account.plan
    current.account = account
    const view = accountView(account)
    const settings = planChanged ? current.settings.setPlan(account.plan) : null
    if (!webContents.isDestroyed()) {
      if (settings) webContents.send(IPC.settingsChanged, settings)
      webContents.send(IPC.accountChanged, view)
    }
    return view
  }

  const auth = new SupabaseAuth(closeProfile, (account) => {
    if (profile?.account.profileKey === account.profileKey &&
      (profile.account.plan !== account.plan || profile.account.planExpiresAt !== account.planExpiresAt)) {
      publishAccount(profile, account)
    }
  })

  const openProfile = (account: VerifiedAccount) => {
    const directory = accountDirectory(account.profileKey)
    const settings = new SettingsStore(directory, account.plan)
    const secrets = new SecretStore(directory)
    const photo = new ProfilePhotoStore(directory)
    const lifetime = new AbortController()
    const chat = new ChatService({
      getSettings: () => settings.get(),
      getKey: (kind) => secrets.get(kind),
      capture: (signal) => captureActiveDisplay(win.win, settings.get().hideFromCapture, signal),
      signal: lifetime.signal
    })
    applyWindowSettings(settings.get())
    profile = { account, settings, secrets, photo, chat, lifetime }
  }

  const restoreProfile = async () => {
    const account = await auth.restore()
    if (!account) return
    try {
      openProfile(account)
    } catch (error) {
      await auth.signOut().catch(() => {})
      throw error
    }
  }

  const authenticate = async (
    event: IpcMainInvokeEvent,
    credentials: unknown,
    action: 'signIn' | 'signUp'
  ): Promise<AuthResult> => {
    if (!trustedFrame(event) || profile || authPending || restoring) {
      return { ok: false, error: 'Aguarde a operação atual ou saia da conta para entrar novamente.' }
    }

    authPending = true
    try {
      const result = await auth.authenticate(credentials, action)
      if (!result.ok) return result
      if (!result.account) return { ok: true, account: null }

      openProfile(result.account)
      return { ok: true, account: accountView(result.account) }
    } catch {
      await auth.signOut().catch(() => {})
      return { ok: false, error: 'Não foi possível abrir a conta. Tente novamente.' }
    } finally {
      authPending = false
    }
  }

  const recoverPassword = async (
    event: IpcMainInvokeEvent,
    operation: () => Promise<AuthOperationResult>
  ): Promise<AuthOperationResult> => {
    if (!trustedFrame(event) || profile || authPending || restoring) {
      return { ok: false, error: 'Aguarde a operação atual para continuar.' }
    }
    authPending = true
    try {
      return await operation()
    } catch {
      return { ok: false, error: 'Não foi possível continuar a recuperação. Tente novamente.' }
    } finally {
      authPending = false
    }
  }

  webContents.session.setPermissionCheckHandler((sender, permission, _origin, details) => {
    if (sender !== webContents || !details.isMainFrame) return false
    if (permission === 'media') return auth.isActive() && profile?.settings.get().voiceInput === true && details.mediaType === 'audio'
    return permission === 'clipboard-sanitized-write'
  })
  webContents.session.setPermissionRequestHandler((sender, permission, allow, details) => {
    if (sender !== webContents || !details.isMainFrame) return allow(false)
    if (permission === 'media' && 'mediaTypes' in details) {
      return allow(auth.isActive() && profile?.settings.get().voiceInput === true && details.mediaTypes?.length === 1 && details.mediaTypes[0] === 'audio')
    }
    allow(permission === 'clipboard-sanitized-write')
  })

  const broadcastSettings = (s: Settings) => webContents.send(IPC.settingsChanged, s)

  // --- IPC ---
  ipcMain.handle(IPC.getAccount, async (event) => {
    if (!trustedFrame(event)) return null
    auth.isActive()
    if (!profile && !authPending) {
      restoring ??= restoreProfile().finally(() => { restoring = null })
      await restoring
    }
    return profile ? accountView(profile.account) : null
  })
  ipcMain.handle(IPC.signIn, (event, credentials: unknown) => authenticate(event, credentials, 'signIn'))
  ipcMain.handle(IPC.signUp, (event, credentials: unknown) => authenticate(event, credentials, 'signUp'))
  ipcMain.handle(IPC.signOut, async (event) => {
    requireProfile(event)
    authPending = true
    try {
      await auth.signOut()
    } finally {
      authPending = false
    }
  })

  ipcMain.handle(IPC.billing, async (event, request: BillingRequest): Promise<BillingResult> => {
    const current = requireProfile(event)
    if (!request || !['status', 'subscribe', 'portal', 'discard', 'cancel'].includes(request.action) ||
      (request.action === 'subscribe' && request.plan !== 'standard' && request.plan !== 'premium')) {
      return { ok: false, error: 'Operação inválida.' }
    }

    const result = await auth.billing(request)
    if (current !== profile || !auth.isActive()) return { ok: false, error: 'Entre na sua conta novamente.' }
    if (!result.ok) return result

    const account = await auth.refreshAccount().catch(() => null)
    if (current !== profile || !auth.isActive()) return { ok: false, error: 'Entre na sua conta novamente.' }
    if (account?.profileKey === current.account.profileKey &&
      (account.plan !== current.account.plan || account.planExpiresAt !== current.account.planExpiresAt)) {
      publishAccount(current, account)
    }

    if (result.url && (request.action === 'subscribe' || request.action === 'portal')) {
      try {
        if (!isAbacatePayUrl(result.url)) throw new Error('Endereço de pagamento inválido.')
        if (request.action === 'subscribe') await win.openCheckout(result.url, current.settings.get().hideFromCapture)
        else await shell.openExternal(result.url)
      } catch {
        return { ok: false, error: 'Não foi possível abrir a AbacatePay. Tente novamente.' }
      }
    }
    return { ok: true, state: result.state }
  })

  ipcMain.handle(IPC.listSupportRequests, (event) => {
    requireProfile(event)
    return auth.listSupportRequests()
  })
  ipcMain.handle(IPC.sendSupportRequest, (event, id: unknown, message: unknown) => {
    requireProfile(event)
    return auth.sendSupportRequest(id, message)
  })
  ipcMain.handle(IPC.getAiDiagnostics, (event): AiDiagnostics => {
    if (!trustedFrame(event)) throw new Error('Diagnóstico indisponível.')
    const current = auth.isActive() ? profile : null
    return {
      appVersion: app.getVersion(),
      selectedModel: current ? findGeminiModel(current.settings.get().model)?.id ?? null : null,
      requests: current?.chat.getDiagnostics() ?? []
    }
  })

  ipcMain.handle(IPC.sendPasswordReset, (event, email: unknown) =>
    recoverPassword(event, () => auth.sendPasswordReset(email)))
  ipcMain.handle(IPC.verifyRecoveryCode, (event, email: unknown, token: unknown) =>
    recoverPassword(event, () => auth.verifyRecoveryCode(email, token)))
  ipcMain.handle(IPC.resetPassword, (event, password: unknown) =>
    recoverPassword(event, () => auth.resetPassword(password)))
  ipcMain.handle(IPC.cancelPasswordReset, (event) => recoverPassword(event, async () => {
    await auth.cancelPasswordReset()
    return { ok: true }
  }))
  ipcMain.handle(IPC.updateDisplayName, async (event, name: unknown): Promise<AccountUpdateResult> => {
    const current = requireProfile(event)
    const result = await auth.updateDisplayName(name)
    if (!result.ok) return result
    if (current !== profile || result.account.profileKey !== current.account.profileKey) {
      return { ok: false, error: 'Entre na sua conta novamente.' }
    }
    return { ok: true, account: publishAccount(current, result.account) }
  })

  ipcMain.handle(IPC.getProfilePhoto, (event) => requireProfile(event).photo.get())
  ipcMain.handle(IPC.setProfilePhoto, (event, value: unknown) => requireProfile(event).photo.set(value))

  ipcMain.handle(IPC.send, async (event, req: SendRequest) => {
    const { chat, lifetime } = requireProfile(event)
    if (typeof req?.requestId !== 'string') return
    const test = req.onboardingTest
    if (test !== undefined && test !== 'text' && test !== 'screen') throw new Error('Teste de primeiro acesso inválido.')
    const text = test ? ONBOARDING_QUESTIONS[test] : 'text' in req && typeof req.text === 'string' ? req.text.trim().slice(0, 50_000) : ''
    if (!text) return
    const emit = (ev: StreamEvent) => {
      if (!lifetime.signal.aborted && !win.win.isDestroyed()) webContents.send(IPC.stream, ev)
    }
    let attachments: ReturnType<typeof prepareAttachments>
    try {
      attachments = prepareAttachments(!test && 'attachments' in req ? req.attachments : undefined)
    } catch (error) {
      emit({ requestId: req.requestId, type: 'error', message: errorMessage(error) })
      return
    }
    await chat.send(req.requestId, text, emit, test, attachments)
  })
  ipcMain.handle(IPC.transcribe, async (event, audio: unknown): Promise<TranscriptionResult> => {
    const { settings, secrets, lifetime } = requireProfile(event)
    if (!settings.get().voiceInput) {
      return { ok: false, error: 'Ative o ditado por voz nas configurações.' }
    }
    if (!(audio instanceof ArrayBuffer) || !audio.byteLength || audio.byteLength > MAX_AUDIO_BYTES) {
      return { ok: false, error: 'Grave um áudio mais curto e tente novamente.' }
    }

    try {
      const apiKey = await secrets.get('gemini')
      lifetime.signal.throwIfAborted()
      if (!apiKey) return { ok: false, error: 'Adicione uma chave do Gemini nas configurações para transcrever.' }
      if (!settings.get().voiceInput) return { ok: false, error: 'O ditado por voz foi desativado.' }

      const text = await transcribeGemini(apiKey, audio, lifetime.signal)
      lifetime.signal.throwIfAborted()
      if (!text) return { ok: false, error: 'Nenhuma fala detectada. Tente gravar novamente.' }
      return { ok: true, text }
    } catch (err) {
      if (lifetime.signal.aborted) return { ok: false, error: 'A sessão foi encerrada.' }
      const message = isRateLimit(err) ? 'Limite do Gemini atingido. Tente novamente em instantes.' : errorMessage(err)
      return { ok: false, error: message }
    }
  })
  ipcMain.handle(IPC.stop, (event, id: string) => requireProfile(event).chat.stop(String(id)))
  ipcMain.handle(IPC.newSession, (event) => requireProfile(event).chat.reset())

  ipcMain.handle(IPC.getSettings, (event) => requireProfile(event).settings.get())
  ipcMain.handle(IPC.setSettings, (event, patch: Partial<Settings>) => {
    const { settings } = requireProfile(event)
    const next = settings.update(patch ?? {})
    applyWindowSettings(next)
    broadcastSettings(next)
    return next
  })

  ipcMain.handle(IPC.getSecretsStatus, (event) => requireProfile(event).secrets.status())
  ipcMain.handle(IPC.revealGeminiKey, async (event) => {
    const { secrets, lifetime } = requireProfile(event)
    const key = await secrets.get('gemini')
    return lifetime.signal.aborted ? null : key
  })
  ipcMain.handle(IPC.setSecret, async (event, kind: SecretKind, value: string) => {
    const { secrets } = requireProfile(event)
    if (kind !== 'gemini' && kind !== 'openrouter') return { ok: false, error: 'Tipo de chave inválido.' }
    try {
      await secrets.set(kind, String(value ?? ''))
      return { ok: true, status: await secrets.status() }
    } catch (err) {
      return { ok: false, error: (err as Error).message }
    }
  })

  ipcMain.handle(IPC.windowAction, (event, action: WindowAction) => {
    if (!trustedFrame(event)) return
    if (action === 'minimize') win.win.minimize()
    else if (action === 'toggle-size') win.toggleSize()
    else if (action === 'close') app.quit()
  })

  // --- Atalhos globais ---
  const okToggle = globalShortcut.register(SHORTCUTS.toggleWindow, () => win.toggleVisibility())
  if (!okToggle) shortcutProblems.push(`${SHORTCUTS.toggleWindow} (mostrar/esconder)`)

  const okScreen = globalShortcut.register(SHORTCUTS.toggleScreen, () => {
    if (!auth.isActive() || !profile) return
    const { settings } = profile
    const next = settings.update({ sendScreen: !settings.get().sendScreen })
    broadcastSettings(next)
  })
  if (!okScreen) shortcutProblems.push(`${SHORTCUTS.toggleScreen} (pausar tela)`)

  powerMonitor.on('resume', () => { auth.isActive() })

  win.win.webContents.on('did-finish-load', () => {
    win.win.webContents.send(IPC.shortcutStatus, shortcutProblems)
  })
})

app.on('second-instance', () => appWindow?.toggleVisibility())
app.on('will-quit', () => globalShortcut.unregisterAll())
app.on('window-all-closed', () => app.quit())
