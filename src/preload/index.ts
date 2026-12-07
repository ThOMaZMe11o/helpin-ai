import { contextBridge, ipcRenderer } from 'electron'
import type { AiDiagnostics } from '@shared/diagnostics'
import {
  IPC,
  type AccountUpdateResult,
  type AuthAccount,
  type AuthCredentials,
  type AuthOperationResult,
  type AuthResult,
  type BillingRequest,
  type BillingResult,
  type Settings,
  type SecretsStatus,
  type SendRequest,
  type StreamEvent,
  type SupportListResult,
  type SupportSendResult,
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
  getAccount: (): Promise<AuthAccount | null> => ipcRenderer.invoke(IPC.getAccount),
  signIn: (credentials: AuthCredentials): Promise<AuthResult> => ipcRenderer.invoke(IPC.signIn, credentials),
  signUp: (credentials: AuthCredentials): Promise<AuthResult> => ipcRenderer.invoke(IPC.signUp, credentials),
  signOut: (): Promise<void> => ipcRenderer.invoke(IPC.signOut),
  onAccountChanged: (cb: (account: AuthAccount | null) => void): Unsubscribe => on(IPC.accountChanged, cb),
  billing: (request: BillingRequest): Promise<BillingResult> => ipcRenderer.invoke(IPC.billing, request),
  listSupportRequests: (): Promise<SupportListResult> => ipcRenderer.invoke(IPC.listSupportRequests),
  sendSupportRequest: (id: string, message: string): Promise<SupportSendResult> => ipcRenderer.invoke(IPC.sendSupportRequest, id, message),
  getAiDiagnostics: (): Promise<AiDiagnostics> => ipcRenderer.invoke(IPC.getAiDiagnostics),
  sendPasswordReset: (email: string): Promise<AuthOperationResult> => ipcRenderer.invoke(IPC.sendPasswordReset, email),
  verifyRecoveryCode: (email: string, token: string): Promise<AuthOperationResult> => ipcRenderer.invoke(IPC.verifyRecoveryCode, email, token),
  resetPassword: (password: string): Promise<AuthOperationResult> => ipcRenderer.invoke(IPC.resetPassword, password),
  cancelPasswordReset: (): Promise<AuthOperationResult> => ipcRenderer.invoke(IPC.cancelPasswordReset),
  updateDisplayName: (name: string): Promise<AccountUpdateResult> => ipcRenderer.invoke(IPC.updateDisplayName, name),
  getProfilePhoto: (): Promise<string | null> => ipcRenderer.invoke(IPC.getProfilePhoto),
  setProfilePhoto: (photo: string | null): Promise<string | null> => ipcRenderer.invoke(IPC.setProfilePhoto, photo),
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
