import { setTimeout as delay } from 'node:timers/promises'
import type { ChatAttemptDiagnostic, ChatDiagnostic, ChatProvider } from '@shared/diagnostics'
import { findGeminiModel, GEMINI_FLASH, GEMINI_FLASH_LITE } from '@shared/geminiModels'
import type { OnboardingTest } from '@shared/onboarding'
import type { ChatProgressPhase, Settings, StreamEvent } from '@shared/types'
import { abortable } from './abortable'
import type { PreparedAttachment } from './attachments'
import type { CapturedImage } from './capture'
import { ChatError, chatErrorCode, chatErrorMessage } from './chatErrors'
import { History, KEEP_RECENT } from './history'
import { buildSummaryRequest, buildSystemPrompt } from './prompt'
import {
  errorMessage,
  generateGeminiText,
  streamGemini,
  streamOpenRouter,
  type ChatInput
} from './providers'

export interface ChatDeps {
  getSettings: () => Settings
  getKey: (kind: 'gemini' | 'openrouter') => Promise<string | null>
  capture: (signal: AbortSignal) => Promise<CapturedImage | null>
  signal: AbortSignal
}

const FIRST_TEXT_TIMEOUT_MS = 15_000
const STREAM_IDLE_TIMEOUT_MS = 30_000
const FIRST_RESPONSE_DEADLINE_MS = 35_000
const RETRY_DELAY_MS = 1500
const RETRY_JITTER_MS = 500
const SUMMARY_TIMEOUT_MS = 12_000
const DIAGNOSTIC_HISTORY_LIMIT = 3

const elapsedMs = (since: number) => Math.round(performance.now() - since)

async function readResponse(
  provider: ChatProvider,
  input: ChatInput,
  { onText, onProgress }: { onText: (text: string) => void; onProgress: (phase: ChatProgressPhase) => void },
  attempts: ChatAttemptDiagnostic[]
): Promise<{ text: string; promptTokens: number }> {
  const startedAt = performance.now()
  const attempt: ChatAttemptDiagnostic = {
    provider,
    model: provider === 'Gemini' ? findGeminiModel(input.model)?.id ?? null : null,
    firstTextMs: null,
    durationMs: 0,
    errorCode: null
  }
  const firstText = new AbortController()
  const signal = AbortSignal.any([input.signal, firstText.signal])
  const timeout = setTimeout(() => firstText.abort(new ChatError(
    'FIRST_TEXT_TIMEOUT',
    `O ${provider} ficou ${FIRST_TEXT_TIMEOUT_MS / 1000} segundos sem enviar o primeiro trecho. Tente novamente.`
  )), FIRST_TEXT_TIMEOUT_MS)
  const stream = (provider === 'Gemini' ? streamGemini : streamOpenRouter)({ ...input, signal })
  let text = ''
  let idleTimeout: NodeJS.Timeout | undefined
  let promptTokens = 0

  try {
    signal.throwIfAborted()
    onProgress(input.attachments.length ? 'sending-attachments' : input.image ? 'sending-image' : 'sending-text')
    while (true) {
      const { done, value } = await abortable(signal, () => stream.next())
      if (done) break
      if (value.type === 'opened') {
        onProgress(input.attachments.length ? 'awaiting-attachments' : input.image ? 'awaiting-image' : 'awaiting-text')
        continue
      }
      if (value.promptTokens) promptTokens = value.promptTokens
      if (!value.text) continue
      text += value.text
      if (idleTimeout) {
        idleTimeout.refresh()
        onText(value.text)
      } else if (text.trim()) {
        attempt.firstTextMs = elapsedMs(startedAt)
        clearTimeout(timeout)
        idleTimeout = setTimeout(() => firstText.abort(new ChatError(
          'STREAM_IDLE_TIMEOUT',
          `O ${provider} ficou ${STREAM_IDLE_TIMEOUT_MS / 1000} segundos sem enviar novos trechos. Tente novamente.`
        )), STREAM_IDLE_TIMEOUT_MS)
        onText(text)
      }
    }
    if (!idleTimeout) throw new ChatError('EMPTY_RESPONSE', `O ${provider} terminou sem enviar uma resposta. Tente novamente.`)
    return { text, promptTokens }
  } catch (err) {
    const failure = signal.aborted ? signal.reason : err
    attempt.errorCode = chatErrorCode(failure)
    throw failure
  } finally {
    attempt.durationMs = elapsedMs(startedAt)
    attempts.push(attempt)
    clearTimeout(timeout)
    clearTimeout(idleTimeout)
    void stream.return(undefined).catch(() => {})
  }
}

export class ChatService {
  private history = new History()
  private compacting: AbortController | null = null
  private active = new Map<string, AbortController>()
  private diagnostics: ChatDiagnostic[] = []

  constructor(private deps: ChatDeps) {}

  getDiagnostics(): ChatDiagnostic[] {
    return this.diagnostics.slice()
  }

  reset(): void {
    for (const c of this.active.values()) c.abort()
    this.active.clear()
    this.compacting?.abort()
    this.compacting = null
    this.history.clear()
  }

  stop(requestId: string): void {
    this.active.get(requestId)?.abort()
  }

  async send(
    requestId: string,
    text: string,
    emit: (e: StreamEvent) => void,
    test?: OnboardingTest,
    attachments: readonly PreparedAttachment[] = []
  ): Promise<void> {
    const settings = this.deps.getSettings()
    const sendScreen = test ? test === 'screen' : settings.sendScreen
    const startedAt = performance.now()
    const diagnostic: ChatDiagnostic = {
      capture: sendScreen ? 'skipped' : 'off',
      captureMs: null,
      firstTextMs: null,
      durationMs: 0,
      errorCode: null,
      attempts: []
    }
    const controller = new AbortController()
    const deadline = new AbortController()
    const startTimeout = setTimeout(() => deadline.abort(new ChatError(
      'REQUEST_TIMEOUT', 'O tempo para iniciar a resposta foi atingido. Tente novamente.'
    )), FIRST_RESPONSE_DEADLINE_MS)
    const signal = AbortSignal.any([controller.signal, this.deps.signal, deadline.signal])
    const onProgress = (phase: ChatProgressPhase) => emit({ requestId, type: 'progress', phase })
    this.active.set(requestId, controller)

    try {
      const geminiKey = await abortable(signal, () => this.deps.getKey('gemini'))
      if (!geminiKey) {
        throw new ChatError('MISSING_GEMINI_KEY', 'Falta a chave da API do Gemini. Abra as configurações (⚙) e cole a chave do AI Studio.')
      }

      // O print é tirado só agora, depois da pergunta enviada.
      let image: CapturedImage | null = null
      if (sendScreen) {
        onProgress('capturing')
        const captureStartedAt = performance.now()
        diagnostic.capture = 'interrupted'
        try {
          image = await abortable(signal, () => this.deps.capture(signal))
          diagnostic.capture = image ? 'ready' : 'unavailable'
        } finally {
          diagnostic.captureMs = elapsedMs(captureStartedAt)
        }
        if (!image) {
          if (test === 'screen') {
            throw new ChatError('CAPTURE_UNAVAILABLE', 'A tela ficou indisponível para o teste. Confira o monitor e tente novamente.')
          }
          emit({ requestId, type: 'notice', text: 'A captura da tela ficou indisponível. Vou enviar a pergunta sem a captura.' })
        }
      }

      const system = test ? buildSystemPrompt('', '') : buildSystemPrompt(settings.userContext, this.history.summary)
      const base: Omit<ChatInput, 'apiKey' | 'model'> = {
        system,
        history: test ? [] : [...this.history.items],
        userText: text,
        attachments,
        image,
        signal
      }

      const input = { ...base, apiKey: geminiKey, model: settings.model }
      const onText = (text: string) => {
        if (diagnostic.firstTextMs === null) {
          diagnostic.firstTextMs = elapsedMs(startedAt)
          clearTimeout(startTimeout)
        }
        emit({ requestId, type: 'chunk', text })
      }
      const ask = (provider: ChatProvider, input: ChatInput) => readResponse(provider, input, { onText, onProgress }, diagnostic.attempts)

      let result: Awaited<ReturnType<typeof readResponse>>
      try {
        result = await ask('Gemini', input)
      } catch (err) {
        signal.throwIfAborted()
        if (diagnostic.firstTextMs !== null) throw err
        const code = chatErrorCode(err)
        const unavailable = code === 'HTTP_503'
        const timedOut = code === 'FIRST_TEXT_TIMEOUT'
        const useFlashLite = input.model === GEMINI_FLASH.id && (unavailable || timedOut)
        const limited = code === 'HTTP_429' || code === 'RATE_LIMIT'
        if (!useFlashLite && !unavailable && !limited) throw err
        onProgress('retrying')
        const orKey = !test && limited && settings.fallbackModel
          ? await abortable(signal, () => this.deps.getKey('openrouter'))
          : null
        if (orKey) {
          const fallbackFiles = [image && 'a captura da tela', attachments.length > 0 && 'os anexos'].filter(Boolean)
          const fallbackNotice = 'Limite do Gemini atingido. Usando o provedor reserva (OpenRouter).'
          emit({
            requestId,
            type: 'notice',
            text: fallbackFiles.length ? `${fallbackNotice} O envio inclui ${fallbackFiles.join(' e ')}.` : fallbackNotice
          })
          result = await ask('OpenRouter', { ...base, apiKey: orKey, model: settings.fallbackModel })
          result.promptTokens ||= Math.round((system.length + base.history.reduce((n, h) => n + h.text.length, 0)) / 4)
        } else {
          const reason = timedOut ? 'O Gemini demorou para começar a responder.' : unavailable
            ? 'O Gemini está temporariamente indisponível (503).'
            : 'Limite do Gemini atingido.'
          const retry = useFlashLite ? `Tentando com o ${GEMINI_FLASH_LITE.name} nesta pergunta…` : 'Tentando mais uma vez…'
          emit({ requestId, type: 'notice', text: `${reason} ${retry}` })
          if (!timedOut) await delay(RETRY_DELAY_MS + Math.random() * RETRY_JITTER_MS, undefined, { signal })
          const retryInput = useFlashLite ? { ...input, model: GEMINI_FLASH_LITE.id } : input
          result = await ask('Gemini', retryInput)
        }
      }

      // Só grava no histórico quando a resposta completa chegou (evita turnos pela metade).
      signal.throwIfAborted()
      if (!test) {
        this.history.push({
          role: 'user', text, screenSent: Boolean(image),
          attachmentNames: attachments.length ? attachments.map(({ name }) => name) : undefined
        })
        this.history.push({ role: 'assistant', text: result.text, screenSent: false })
        if (result.promptTokens) this.history.lastPromptTokens = result.promptTokens
      }

      emit({ requestId, type: 'done', screenSent: Boolean(image) })

      if (!test && !this.compacting && this.history.needsCompaction()) {
        void this.compact(geminiKey, settings.model)
      }
    } catch (err) {
      if (controller.signal.aborted || this.deps.signal.aborted) {
        diagnostic.errorCode = 'CANCELLED'
        emit({ requestId, type: 'error', message: 'Interrompido.' })
      } else {
        const failure = deadline.signal.aborted ? deadline.signal.reason : err
        const code = chatErrorCode(failure)
        diagnostic.errorCode = code
        const provider = diagnostic.attempts.at(-1)?.provider ?? 'Gemini'
        emit({ requestId, type: 'error', message: chatErrorMessage(failure, code, provider) })
      }
    } finally {
      clearTimeout(startTimeout)
      this.active.delete(requestId)
      if (!this.deps.signal.aborted) {
        diagnostic.durationMs = elapsedMs(startedAt)
        this.diagnostics.unshift(diagnostic)
        this.diagnostics.length = Math.min(this.diagnostics.length, DIAGNOSTIC_HISTORY_LIMIT)
      }
    }
  }

  /** Resume as mensagens antigas e mantém as últimas completas. */
  private async compact(apiKey: string, model: string): Promise<void> {
    const cut = this.history.cutIndex()
    if (cut <= 0) return
    const old = this.history.items.slice(0, cut)
    const transcript = old
      .map((h) => `${h.role === 'user' ? 'Usuário' : 'Assistente'}: ${History.render(h)}`)
      .join('\n\n')
    const controller = new AbortController()
    const signal = AbortSignal.any([this.deps.signal, controller.signal, AbortSignal.timeout(SUMMARY_TIMEOUT_MS)])
    const prompt = buildSummaryRequest(this.history.summary, transcript)
    this.compacting = controller
    try {
      const summary = await abortable(signal, () => generateGeminiText(apiKey, model, prompt, signal))
      if (!summary || signal.aborted) return
      this.history.summary = summary
      // Mensagens que chegaram durante a compactação ficam após o mesmo ponto de corte.
      this.history.items = this.history.items.slice(cut)
      this.history.lastPromptTokens = 0
    } catch (err) {
      // Se falhar (ex.: limite), tenta de novo na próxima resposta.
      if (!signal.aborted) {
        console.warn('[chat] compactação falhou:', errorMessage(err), `(mantendo ${KEEP_RECENT}+ mensagens)`)
      }
    } finally {
      if (this.compacting === controller) this.compacting = null
    }
  }
}
