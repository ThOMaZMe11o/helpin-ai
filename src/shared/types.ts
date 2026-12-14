import type { AttachmentInfo, ChatAttachment } from './attachments'
import type { CancellationFeedback } from './cancellation'
import { DEFAULT_GEMINI_MODEL } from './geminiModels'
import type { OnboardingStep, OnboardingTest } from './onboarding'

export const APP_NAME = 'helpin.ai'

export type Theme = 'light' | 'dark'
export type Role = 'user' | 'assistant'

export interface ChatMessage {
  id: string
  role: Role
  text: string
  attachments?: AttachmentInfo[]
  /** true se um print da tela foi enviado junto com esta pergunta */
  screenSent?: boolean
  error?: boolean
}

export interface Settings {
  onboardingStep: OnboardingStep | 'done' | null
  theme: Theme
  model: string
  /** Contexto manual: fica fixo no início do prompt */
  userContext: string
  /** Enviar print da tela junto de cada pergunta */
  sendScreen: boolean
  /** Ativa o ditado pelo microfone no campo de mensagem. */
  voiceInput: boolean
  /** Esconde a janela do aplicativo das capturas de tela (recomendado) */
  hideFromCapture: boolean
  /** Provedor reserva usado quando o Gemini estoura o limite (opcional) */
  fallbackModel: string
}

export interface SecretsStatus {
  hasGeminiKey: boolean
  hasOpenRouterKey: boolean
  encryptionAvailable: boolean
}

export type SendRequest = { requestId: string } & (
  | { text: string; attachments?: ChatAttachment[]; onboardingTest?: undefined }
  | { onboardingTest: OnboardingTest }
)

export type TranscriptionResult = { ok: true; text: string } | { ok: false; error: string }

export const PLAN_LABELS = { free: 'Free', standard: 'Standard', premium: 'Premium' } as const
export type Plan = keyof typeof PLAN_LABELS
export const DISPLAY_NAME_MAX_LENGTH = 60

export interface AuthAccount {
  email: string
  displayName: string
  plan: Plan
}

export type PaidPlan = Exclude<Plan, 'free'>
export type BillingRequest =
  | { action: 'status' | 'portal' | 'discard' }
  | { action: 'subscribe'; plan: PaidPlan }
  | { action: 'cancel'; feedback: CancellationFeedback }
export type BillingState = {
  mode: 'test' | 'live'
  status: 'none' | 'pending' | 'active' | 'ending'
  pendingPlan: PaidPlan | null
  expiresAt: string | null
}
export type BillingResult = { ok: true; state: BillingState; url?: string } | AuthFailure

export const MAX_SUPPORT_MESSAGE_LENGTH = 3000

export interface SupportRequest {
  id: string
  message: string
  response: string | null
  created_at: string
}

export type SupportListResult = { ok: true; requests: SupportRequest[] } | AuthFailure
export type SupportSendResult = { ok: true; request: SupportRequest } | AuthFailure

export interface AuthCredentials {
  email: string
  password: string
}

export type AuthFailure = { ok: false; error: string }
export type AuthResult = { ok: true; account: AuthAccount | null } | AuthFailure
export type AccountUpdateResult = { ok: true; account: AuthAccount } | AuthFailure
export type AuthOperationResult = { ok: true } | AuthFailure

export const PROFILE_PHOTO_SIZE = 160

export const AUDIO_MIME_TYPE = 'audio/webm'
export const MAX_AUDIO_BYTES = 2 * 1024 * 1024

export type ChatProgressPhase =
  | 'preparing' | 'capturing' | 'sending-image' | 'sending-attachments' | 'sending-text'
  | 'awaiting-image' | 'awaiting-attachments' | 'awaiting-text' | 'retrying'

export type StreamEvent =
  | { requestId: string; type: 'progress'; phase: ChatProgressPhase }
  | { requestId: string; type: 'chunk'; text: string }
  | { requestId: string; type: 'notice'; text: string }
  | { requestId: string; type: 'done'; screenSent: boolean }
  | { requestId: string; type: 'error'; message: string }

export const DEFAULT_SETTINGS: Settings = {
  onboardingStep: null,
  theme: 'dark',
  model: DEFAULT_GEMINI_MODEL,
  userContext: '',
  sendScreen: true,
  voiceInput: false,
  hideFromCapture: true,
  fallbackModel: 'openrouter/free'
}

export const SHORTCUTS = {
  toggleWindow: 'CommandOrControl+Shift+Space',
  toggleScreen: 'CommandOrControl+Alt+P'
} as const

/** Canais IPC */
export const IPC = {
  getAccount: 'auth:account',
  signIn: 'auth:sign-in',
  signUp: 'auth:sign-up',
  signOut: 'auth:sign-out',
  accountChanged: 'auth:account-changed',
  billing: 'account:billing',
  listSupportRequests: 'support:list',
  sendSupportRequest: 'support:send',
  getAiDiagnostics: 'support:ai-diagnostics',
  sendPasswordReset: 'auth:send-password-reset',
  verifyRecoveryCode: 'auth:verify-recovery-code',
  resetPassword: 'auth:reset-password',
  cancelPasswordReset: 'auth:cancel-password-reset',
  updateDisplayName: 'profile:update-display-name',
  getProfilePhoto: 'profile:get-photo',
  setProfilePhoto: 'profile:set-photo',
  send: 'chat:send',
  transcribe: 'chat:transcribe',
  stop: 'chat:stop',
  stream: 'chat:stream',
  newSession: 'chat:new-session',
  getSettings: 'settings:get',
  setSettings: 'settings:set',
  settingsChanged: 'settings:changed',
  getSecretsStatus: 'secrets:status',
  revealGeminiKey: 'secrets:reveal-gemini-key',
  setSecret: 'secrets:set',
  windowAction: 'window:action',
  windowState: 'window:state',
  focusInput: 'ui:focus-input',
  shortcutStatus: 'ui:shortcut-status'
} as const

export type WindowAction = 'minimize' | 'toggle-size' | 'close'
