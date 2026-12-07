import type { ChatErrorCode, ChatProvider } from '@shared/diagnostics'
import { errorMessage, isRateLimit } from './providers'

export class ChatError extends Error {
  constructor(readonly code: ChatErrorCode, message: string) {
    super(message)
  }
}

export function chatErrorCode(err: unknown): ChatErrorCode {
  if (err instanceof ChatError) return err.code
  const error = err as { status?: number; code?: number; name?: string; message?: string }
  if (error?.name === 'AbortError') return 'CANCELLED'
  for (const status of [error?.status, error?.code]) {
    if (typeof status === 'number' && Number.isInteger(status) && status >= 400 && status < 600) {
      return `HTTP_${status}`
    }
  }
  if (isRateLimit(err)) return 'RATE_LIMIT'
  if (error?.name === 'TypeError' && /fetch failed|networkerror|network request failed/i.test(error.message ?? '')) {
    return 'NETWORK_ERROR'
  }
  return 'UNKNOWN_ERROR'
}

export function chatErrorMessage(err: unknown, code: ChatErrorCode, provider: ChatProvider): string {
  if (code === 'HTTP_429' || code === 'RATE_LIMIT') {
    const status = code === 'HTTP_429' ? ' (429)' : ''
    const dashboard = provider === 'Gemini' ? 'Google AI Studio' : 'painel do OpenRouter'
    return `O ${provider} atingiu um limite de uso${status}. Confira a cota no ${dashboard}.`
  }
  if (code === 'HTTP_503') {
    return `O ${provider} está temporariamente indisponível (503). Tente novamente em instantes.`
  }
  if (code === 'NETWORK_ERROR') {
    return `Falha na conexão com o ${provider}. Confira sua conexão com a internet e tente novamente.`
  }
  return errorMessage(err)
}
