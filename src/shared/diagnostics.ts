import type { GeminiModelId } from './geminiModels'

export type ChatProvider = 'Gemini' | 'OpenRouter'

export type ChatErrorCode =
  | `HTTP_${number}`
  | 'RATE_LIMIT'
  | 'FIRST_TEXT_TIMEOUT'
  | 'STREAM_IDLE_TIMEOUT'
  | 'REQUEST_TIMEOUT'
  | 'EMPTY_RESPONSE'
  | 'CAPTURE_UNAVAILABLE'
  | 'MISSING_GEMINI_KEY'
  | 'NETWORK_ERROR'
  | 'CANCELLED'
  | 'UNKNOWN_ERROR'

export interface ChatAttemptDiagnostic {
  provider: ChatProvider
  model: GeminiModelId | null
  firstTextMs: number | null
  durationMs: number
  errorCode: ChatErrorCode | null
}

export interface ChatDiagnostic {
  capture: 'off' | 'skipped' | 'ready' | 'unavailable' | 'interrupted'
  captureMs: number | null
  firstTextMs: number | null
  durationMs: number
  errorCode: ChatErrorCode | null
  attempts: ChatAttemptDiagnostic[]
}

export interface AiDiagnostics {
  appVersion: string
  selectedModel: GeminiModelId | null
  requests: ChatDiagnostic[]
}
