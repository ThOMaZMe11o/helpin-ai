import { setTimeout as delay } from 'node:timers/promises'
import { GEMINI_FLASH, GEMINI_FLASH_LITE } from '@shared/geminiModels'
import type { Settings, StreamEvent } from '@shared/types'
import { abortable } from './abortable'
import type { CapturedImage } from './capture'
import { History, KEEP_RECENT } from './history'
import { buildSummaryRequest, buildSystemPrompt } from './prompt'
import {
  errorMessage,
  generateGeminiText,
  isRateLimit,
  isServiceUnavailable,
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

class FirstTextTimeout extends Error {}

async function readResponse(
  provider: 'Gemini' | 'OpenRouter',
  input: ChatInput,
  onText: (text: string) => void
): Promise<{ text: string; promptTokens: number }> {
  const firstText = new AbortController()
  const signal = AbortSignal.any([input.signal, firstText.signal])
  const timeout = setTimeout(() => firstText.abort(new FirstTextTimeout(
    `O ${provider} demorou para começar a responder. Tente novamente.`
  )), FIRST_TEXT_TIMEOUT_MS)
  const stream = (provider === 'Gemini' ? streamGemini : streamOpenRouter)({ ...input, signal })
  let text = ''
  let idleTimeout: NodeJS.Timeout | undefined
  let promptTokens = 0

  try {
    while (true) {
      const { done, value } = await abortable(signal, () => stream.next())
      if (done) break
      if (value.promptTokens) promptTokens = value.promptTokens
      if (!value.text) continue
      text += value.text
      if (idleTimeout) {
        idleTimeout.refresh()
        onText(value.text)
      } else if (text.trim()) {
        clearTimeout(timeout)
        idleTimeout = setTimeout(() => firstText.abort(new Error(
          `O ${provider} parou de enviar a resposta. Tente novamente.`
        )), STREAM_IDLE_TIMEOUT_MS)
        onText(text)
      }
    }
    if (!idleTimeout) throw new Error(`O ${provider} terminou sem enviar uma resposta. Tente novamente.`)
    return { text, promptTokens }
  } catch (err) {
    signal.throwIfAborted()
    throw err
  } finally {
    clearTimeout(timeout)
    clearTimeout(idleTimeout)
    void stream.return(undefined).catch(() => {})
  }
}

export class ChatService {
  private history = new History()
  private compacting: AbortController | null = null
  private active = new Map<string, AbortController>()

  constructor(private deps: ChatDeps) {}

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

  async send(requestId: string, text: string, emit: (e: StreamEvent) => void): Promise<void> {
    const settings = this.deps.getSettings()
    const controller = new AbortController()
    const deadline = new AbortController()
    const startTimeout = setTimeout(() => deadline.abort(), FIRST_RESPONSE_DEADLINE_MS)
    const signal = AbortSignal.any([controller.signal, this.deps.signal, deadline.signal])
    this.active.set(requestId, controller)

    try {
      const geminiKey = await abortable(signal, () => this.deps.getKey('gemini'))
      if (!geminiKey) {
        emit({
          requestId,
          type: 'error',
          message: 'Falta a chave da API do Gemini. Abra as configurações (⚙) e cole a chave do AI Studio.'
        })
        return
      }

      // O print é tirado só agora, depois da pergunta enviada.
      let image: CapturedImage | null = null
      if (settings.sendScreen) {
        image = await abortable(signal, () => this.deps.capture(signal))
        if (!image) {
          emit({ requestId, type: 'notice', text: 'A captura da tela ficou indisponível. Vou enviar só o texto.' })
        }
      }

      const system = buildSystemPrompt(settings.userContext, this.history.summary)
      const base: Omit<ChatInput, 'apiKey' | 'model'> = {
        system,
        history: [...this.history.items],
        userText: text,
        image,
        signal
      }

      const input = { ...base, apiKey: geminiKey, model: settings.model }
      let started = false
      const onText = (text: string) => {
        started = true
        clearTimeout(startTimeout)
        emit({ requestId, type: 'chunk', text })
      }

      let result: Awaited<ReturnType<typeof readResponse>>
      try {
        result = await readResponse('Gemini', input, onText)
      } catch (err) {
        signal.throwIfAborted()
        if (started) throw err
        const unavailable = isServiceUnavailable(err)
        const timedOut = err instanceof FirstTextTimeout
        const useFlashLite = input.model === GEMINI_FLASH.id && (unavailable || timedOut)
        const limited = !useFlashLite && !unavailable && isRateLimit(err)
        if (!useFlashLite && !unavailable && !limited) throw err
        const orKey = limited && settings.fallbackModel
          ? await abortable(signal, () => this.deps.getKey('openrouter'))
          : null
        if (orKey) {
          emit({
            requestId,
            type: 'notice',
            text: image
              ? 'Limite do Gemini atingido. Usando o provedor reserva (OpenRouter): sua tela será enviada a ele.'
              : 'Limite do Gemini atingido. Usando o provedor reserva (OpenRouter).'
          })
          result = await readResponse('OpenRouter', { ...base, apiKey: orKey, model: settings.fallbackModel }, onText)
          result.promptTokens ||= Math.round((system.length + base.history.reduce((n, h) => n + h.text.length, 0)) / 4)
        } else {
          const reason = timedOut ? 'O Gemini demorou para começar a responder.' : unavailable
            ? 'O Gemini está temporariamente indisponível (503).'
            : 'Limite do Gemini atingido.'
          const retry = useFlashLite ? `Tentando com o ${GEMINI_FLASH_LITE.name} nesta pergunta…` : 'Tentando mais uma vez…'
          emit({ requestId, type: 'notice', text: `${reason} ${retry}` })
          if (!timedOut) await delay(RETRY_DELAY_MS + Math.random() * RETRY_JITTER_MS, undefined, { signal })
          const retryInput = useFlashLite ? { ...input, model: GEMINI_FLASH_LITE.id } : input
          result = await readResponse('Gemini', retryInput, onText)
        }
      }

      // Só grava no histórico quando a resposta completa chegou (evita turnos pela metade).
      signal.throwIfAborted()
      this.history.push({ role: 'user', text, screenSent: Boolean(image) })
      this.history.push({ role: 'assistant', text: result.text, screenSent: false })
      if (result.promptTokens) this.history.lastPromptTokens = result.promptTokens

      emit({ requestId, type: 'done', screenSent: Boolean(image) })

      if (!this.compacting && this.history.needsCompaction()) {
        void this.compact(geminiKey, settings.model)
      }
    } catch (err) {
      if (controller.signal.aborted || this.deps.signal.aborted) {
        emit({ requestId, type: 'error', message: 'Interrompido.' })
      } else if (deadline.signal.aborted) {
        emit({ requestId, type: 'error', message: 'O tempo para iniciar a resposta foi atingido. Tente novamente.' })
      } else if (isServiceUnavailable(err)) {
        emit({ requestId, type: 'error', message: 'O provedor de IA está temporariamente indisponível (503). Tente novamente em instantes.' })
      } else {
        emit({ requestId, type: 'error', message: errorMessage(err) })
      }
    } finally {
      clearTimeout(startTimeout)
      this.active.delete(requestId)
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
