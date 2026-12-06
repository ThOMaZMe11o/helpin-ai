import { app, globalShortcut, ipcMain } from 'electron'
import {
  IPC,
  SHORTCUTS,
  type Settings,
  type SendRequest,
  type StreamEvent,
  type WindowAction
} from '@shared/types'
import { SettingsStore, SecretStore, type SecretKind } from './store'
import { AppWindow } from './window'
import { captureActiveDisplay } from './capture'
import { ChatService } from './chat'

if (!app.requestSingleInstanceLock()) {
  app.quit()
}

let appWindow: AppWindow | null = null
const shortcutProblems: string[] = []

app.whenReady().then(() => {
  const settings = new SettingsStore()
  const secrets = new SecretStore()
  const win = new AppWindow(settings.get().hideFromCapture)
  appWindow = win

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
  ipcMain.handle(IPC.stop, (_e, id: string) => chat.stop(String(id)))
  ipcMain.handle(IPC.newSession, () => chat.reset())

  ipcMain.handle(IPC.getSettings, () => settings.get())
  ipcMain.handle(IPC.setSettings, (_e, patch: Partial<Settings>) => {
    const next = settings.update(patch ?? {})
    win.setHideFromCapture(next.hideFromCapture)
    broadcastSettings(next)
    return next
  })

  ipcMain.handle(IPC.getSecretsStatus, () => secrets.status())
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
