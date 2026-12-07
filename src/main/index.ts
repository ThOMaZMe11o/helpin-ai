import { app, globalShortcut, ipcMain } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  APP_NAME,
  IPC,
  MAX_AUDIO_BYTES,
  SHORTCUTS,
  type Settings,
  type SendRequest,
  type StreamEvent,
  type TranscriptionResult,
  type WindowAction
} from '@shared/types'
import { SettingsStore, SecretStore, type SecretKind } from './store'
import { AppWindow } from './window'
import { captureActiveDisplay } from './capture'
import { ChatService } from './chat'
import { errorMessage, isRateLimit, transcribeGemini } from './providers'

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

app.whenReady().then(() => {
  const settings = new SettingsStore()
  const secrets = new SecretStore()
  const win = new AppWindow(settings.get())
  appWindow = win

  const { webContents } = win.win
  webContents.session.setPermissionCheckHandler((sender, permission, _origin, details) => {
    if (sender !== webContents || !details.isMainFrame) return false
    if (permission === 'media') return settings.get().voiceInput && details.mediaType === 'audio'
    return permission === 'clipboard-sanitized-write'
  })
  webContents.session.setPermissionRequestHandler((sender, permission, allow, details) => {
    if (sender !== webContents || !details.isMainFrame) return allow(false)
    if (permission === 'media' && 'mediaTypes' in details) {
      return allow(settings.get().voiceInput && details.mediaTypes?.length === 1 && details.mediaTypes[0] === 'audio')
    }
    allow(permission === 'clipboard-sanitized-write')
  })

  const chat = new ChatService({
    getSettings: () => settings.get(),
    getKey: (kind) => secrets.get(kind),
    capture: () => captureActiveDisplay(win.win, settings.get().hideFromCapture)
  })

  const broadcastSettings = (s: Settings) => win.win.webContents.send(IPC.settingsChanged, s)

  // --- IPC ---
  ipcMain.handle(IPC.send, async (_e, req: SendRequest) => {
    if (typeof req?.requestId !== 'string' || typeof req?.text !== 'string') return
    const text = req.text.trim().slice(0, 50_000)
    if (!text) return
    const emit = (ev: StreamEvent) => {
      if (!win.win.isDestroyed()) win.win.webContents.send(IPC.stream, ev)
    }
    await chat.send(req.requestId, text, emit)
  })
  ipcMain.handle(IPC.transcribe, async (event, audio: unknown): Promise<TranscriptionResult> => {
    if (event.sender !== webContents || event.senderFrame !== webContents.mainFrame || !settings.get().voiceInput) {
      return { ok: false, error: 'Ative o ditado por voz nas configurações.' }
    }
    if (!(audio instanceof ArrayBuffer) || !audio.byteLength || audio.byteLength > MAX_AUDIO_BYTES) {
      return { ok: false, error: 'Grave um áudio mais curto e tente novamente.' }
    }

    try {
      const apiKey = await secrets.get('gemini')
      if (!apiKey) return { ok: false, error: 'Adicione uma chave do Gemini nas configurações para transcrever.' }
      if (!settings.get().voiceInput) return { ok: false, error: 'O ditado por voz foi desativado.' }

      const text = await transcribeGemini(apiKey, audio)
      if (!text) return { ok: false, error: 'Nenhuma fala detectada. Tente gravar novamente.' }
      return { ok: true, text }
    } catch (err) {
      const message = isRateLimit(err) ? 'Limite do Gemini atingido. Tente novamente em instantes.' : errorMessage(err)
      return { ok: false, error: message }
    }
  })
  ipcMain.handle(IPC.stop, (_e, id: string) => chat.stop(String(id)))
  ipcMain.handle(IPC.newSession, () => chat.reset())

  ipcMain.handle(IPC.getSettings, () => settings.get())
  ipcMain.handle(IPC.setSettings, (_e, patch: Partial<Settings>) => {
    const next = settings.update(patch ?? {})
    win.setHideFromCapture(next.hideFromCapture)
    win.setTheme(next.theme)
    broadcastSettings(next)
    return next
  })

  ipcMain.handle(IPC.getSecretsStatus, () => secrets.status())
  ipcMain.handle(IPC.revealGeminiKey, (event) => {
    if (event.sender !== webContents || event.senderFrame !== webContents.mainFrame) return null
    return secrets.get('gemini')
  })
  ipcMain.handle(IPC.setSecret, async (_e, kind: SecretKind, value: string) => {
    if (kind !== 'gemini' && kind !== 'openrouter') return { ok: false, error: 'Tipo de chave inválido.' }
    try {
      await secrets.set(kind, String(value ?? ''))
      return { ok: true, status: await secrets.status() }
    } catch (err) {
      return { ok: false, error: (err as Error).message }
    }
  })

  ipcMain.handle(IPC.windowAction, (_e, action: WindowAction) => {
    if (action === 'minimize') win.win.minimize()
    else if (action === 'toggle-size') win.toggleSize()
    else if (action === 'close') app.quit()
  })

  // --- Atalhos globais ---
  const okToggle = globalShortcut.register(SHORTCUTS.toggleWindow, () => win.toggleVisibility())
  if (!okToggle) shortcutProblems.push(`${SHORTCUTS.toggleWindow} (mostrar/esconder)`)

  const okScreen = globalShortcut.register(SHORTCUTS.toggleScreen, () => {
    const next = settings.update({ sendScreen: !settings.get().sendScreen })
    broadcastSettings(next)
  })
  if (!okScreen) shortcutProblems.push(`${SHORTCUTS.toggleScreen} (pausar tela)`)

  win.win.webContents.on('did-finish-load', () => {
    win.win.webContents.send(IPC.shortcutStatus, shortcutProblems)
  })
})

app.on('second-instance', () => appWindow?.toggleVisibility())
app.on('will-quit', () => globalShortcut.unregisterAll())
app.on('window-all-closed', () => app.quit())
