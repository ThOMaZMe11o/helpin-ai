export type Role = 'user' | 'assistant'

export interface ChatMessage {
  id: string
  role: Role
  text: string
  /** true se um print da tela foi enviado junto com esta pergunta */
  screenSent?: boolean
  error?: boolean
}

export interface Settings {
  model: string
  /** Contexto manual: fica fixo no início do prompt */
  userContext: string
  /** Enviar print da tela junto de cada pergunta */
  sendScreen: boolean
  /** Esconde a janela do help.ai das capturas de tela (recomendado) */
  hideFromCapture: boolean
  /** Provedor reserva usado quando o Gemini estoura o limite (opcional) */
  fallbackModel: string
}

export interface SecretsStatus {
  hasGeminiKey: boolean
  hasOpenRouterKey: boolean
  encryptionAvailable: boolean
}

export interface SendRequest {
  requestId: string
  text: string
}

export type StreamEvent =
  | { requestId: string; type: 'chunk'; text: string }
  | { requestId: string; type: 'notice'; text: string }
  | { requestId: string; type: 'done'; screenSent: boolean }
  | { requestId: string; type: 'error'; message: string }

export const DEFAULT_SETTINGS: Settings = {
  model: 'gemini-3.7-flash',
  userContext: '',
  sendScreen: true,
  hideFromCapture: true,
  fallbackModel: 'openrouter/free'
}

export const SHORTCUTS = {
  toggleWindow: 'CommandOrControl+Shift+Space',
  toggleScreen: 'CommandOrControl+Alt+P'
} as const

/** Canais IPC */
export const IPC = {
  send: 'chat:send',
  stop: 'chat:stop',
  stream: 'chat:stream',
  newSession: 'chat:new-session',
  getSettings: 'settings:get',
  setSettings: 'settings:set',
  settingsChanged: 'settings:changed',
  getSecretsStatus: 'secrets:status',
  setSecret: 'secrets:set',
  windowAction: 'window:action',
  windowState: 'window:state',
  focusInput: 'ui:focus-input',
  shortcutStatus: 'ui:shortcut-status'
} as const

export type WindowAction = 'minimize' | 'toggle-size' | 'close'
