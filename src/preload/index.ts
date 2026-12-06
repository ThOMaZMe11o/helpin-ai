import { contextBridge, ipcRenderer } from 'electron'
import {
  IPC,
  type Settings,
  type SecretsStatus,
  type SendRequest,
  type StreamEvent,
  type TranscriptionResult,
  type WindowAction
} from '@shared/types'

type Unsubscribe = () => void

function on<T>(channel: string, cb: (payload: T) => void): Unsubscribe {
  const handler = (_: unknown, payload: T) => cb(payload)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

const api = {
  send: (req: SendRequest): Promise<void> => ipcRenderer.invoke(IPC.send, req),
  transcribe: (audio: ArrayBuffer): Promise<TranscriptionResult> => ipcRenderer.invoke(IPC.transcribe, audio),
  stop: (requestId: string): Promise<void> => ipcRenderer.invoke(IPC.stop, requestId),
  newSession: (): Promise<void> => ipcRenderer.invoke(IPC.newSession),
  getSettings: (): Promise<Settings> => ipcRenderer.invoke(IPC.getSettings),
  setSettings: (patch: Partial<Settings>): Promise<Settings> => ipcRenderer.invoke(IPC.setSettings, patch),
  getSecretsStatus: (): Promise<SecretsStatus> => ipcRenderer.invoke(IPC.getSecretsStatus),
  revealGeminiKey: (): Promise<string | null> => ipcRenderer.invoke(IPC.revealGeminiKey),
  setSecret: (
    kind: 'gemini' | 'openrouter',
    value: string
  ): Promise<{ ok: true; status: SecretsStatus } | { ok: false; error: string }> =>
    ipcRenderer.invoke(IPC.setSecret, kind, value),
  windowAction: (action: WindowAction): Promise<void> => ipcRenderer.invoke(IPC.windowAction, action),
  onStream: (cb: (e: StreamEvent) => void): Unsubscribe => on(IPC.stream, cb),
  onSettingsChanged: (cb: (s: Settings) => void): Unsubscribe => on(IPC.settingsChanged, cb),
  onWindowState: (cb: (s: { expanded: boolean }) => void): Unsubscribe => on(IPC.windowState, cb),
  onFocusInput: (cb: () => void): Unsubscribe => on(IPC.focusInput, cb),
  onShortcutStatus: (cb: (problems: string[]) => void): Unsubscribe => on(IPC.shortcutStatus, cb)
}

contextBridge.exposeInMainWorld('api', api)

export type Api = typeof api
