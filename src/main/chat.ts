import type { Settings, StreamEvent } from '@shared/types'
import type { CapturedImage } from './capture'
import { History, KEEP_RECENT } from './history'
import { buildSummaryRequest, buildSystemPrompt } from './prompt'
import {
  askOpenRouter,
  errorMessage,
  generateGeminiText,
  isRateLimit,
  streamGemini,
  type ChatInput
} from './providers'

export interface ChatDeps {
  getSettings: () => Settings
  getKey: (kind: 'gemini' | 'openrouter') => Promise<string | null>
  capture: () => Promise<CapturedImage | null>
  signal: AbortSignal
}

const RETRY_DELAYS_MS = [2000, 5000]
const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      clearTimeout(t)
      reject(new Error('aborted'))
    })
  })

export class ChatService {
  private history = new History()
  private compacting: Promise<void> | null = null
  private active = new Map<string, AbortController>()

  constructor(private deps: ChatDeps) {}

  reset(): void {
    for (const c of this.active.values()) c.abort()
    this.active.clear()
    this.history.clear()
  }

  stop(requestId: string): void {
    this.active.get(requestId)?.abort()
  }

  async send(requestId: string, text: string, emit: (e: StreamEvent) => void): Promise<void> {
    const settings = this.deps.getSettings()
    const controller = new AbortController()
    this.active.set(requestId, controller)

    try {
      const geminiKey = await this.deps.getKey('gemini')
      controller.signal.throwIfAborted()
      if (!geminiKey) {
        emit({
          requestId,
          type: 'error',
          message: 'Falta a chave da API do Gemini. Abra as configurações (⚙) e cole a chave do AI Studio.'
        })
        return
      }

      // Se uma compactação do histórico está em andamento, espera ela terminar.
      if (this.compacting) await this.compacting
      controller.signal.throwIfAborted()

      // O print é tirado só agora, depois da pergunta enviada.
      let image: CapturedImage | null = null
      if (settings.sendScreen) {
        image = await this.deps.capture()
        controller.signal.throwIfAborted()
        if (!image) {
          emit({ requestId, type: 'notice', text: 'Não consegui capturar a tela; enviei só o texto.' })
        }
      }

      const system = buildSystemPrompt(settings.userContext, this.history.summary)
      const base: Omit<ChatInput, 'apiKey' | 'model'> = {
        system,
        history: [...this.history.items],
        userText: text,
        image,
        signal: controller.signal
      }

      let answer = ''
      let promptTokens = 0

      try {
        const result = await this.runGeminiWithRetry(
          { ...base, apiKey: geminiKey, model: settings.model },
          requestId,
          emit
        )
        answer = result.text
        promptTokens = result.promptTokens
      } catch (err) {
        if (controller.signal.aborted) throw err
        const orKey = await this.deps.getKey('openrouter')
        controller.signal.throwIfAborted()
        if (isRateLimit(err) && orKey && settings.fallbackModel) {
          emit({
            requestId,
            type: 'notice',
            text: image
              ? 'Limite do Gemini atingido. Usando o provedor reserva (OpenRouter): sua tela será enviada a ele.'
              : 'Limite do Gemini atingido. Usando o provedor reserva (OpenRouter).'
          })
          answer = await askOpenRouter({ ...base, apiKey: orKey, model: settings.fallbackModel })
          emit({ requestId, type: 'chunk', text: answer })
          promptTokens = Math.round((system.length + base.history.reduce((n, h) => n + h.text.length, 0)) / 4)
        } else {
          throw err
        }
      }

      // Só grava no histórico quando a resposta completa chegou (evita turnos pela metade).
      controller.signal.throwIfAborted()
      this.history.push({ role: 'user', text, screenSent: Boolean(image) })
      this.history.push({ role: 'assistant', text: answer, screenSent: false })
      if (promptTokens) this.history.lastPromptTokens = promptTokens

      emit({ requestId, type: 'done', screenSent: Boolean(image) })

      if (this.history.needsCompaction()) {
        this.compacting = this.compact(geminiKey, settings.model).finally(() => {
          this.compacting = null
        })
      }
    } catch (err) {
      if (controller.signal.aborted) {
        emit({ requestId, type: 'error', message: 'Interrompido.' })
      } else {
        emit({ requestId, type: 'error', message: errorMessage(err) })
      }
    } finally {
      this.active.delete(requestId)
    }
  }

  private async runGeminiWithRetry(
    input: ChatInput,
    requestId: string,
    emit: (e: StreamEvent) => void
  ): Promise<{ text: string; promptTokens: number }> {
    for (let attempt = 0; ; attempt++) {
      let text = ''
      let promptTokens = 0
      try {
        for await (const chunk of streamGemini(input)) {
          if (chunk.promptTokens) promptTokens = chunk.promptTokens
          if (chunk.text) {
            text += chunk.text
            emit({ requestId, type: 'chunk', text: chunk.text })
          }
        }
        return { text, promptTokens }
      } catch (err) {
        // Só repete em erro 429 e se nada foi mostrado ainda (senão duplicaria o texto).
        const canRetry = isRateLimit(err) && !text && attempt < RETRY_DELAYS_MS.length
        if (!canRetry) throw err
        emit({ requestId, type: 'notice', text: 'Limite do Gemini por minuto. Tentando de novo…' })
        await sleep(RETRY_DELAYS_MS[attempt], input.signal)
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
    try {
      const summary = await generateGeminiText(
        apiKey,
        model,
        buildSummaryRequest(this.history.summary, transcript),
        this.deps.signal
      )
      if (!summary || this.deps.signal.aborted) return
      this.history.summary = summary
      this.history.items = this.history.items.slice(cut)
      this.history.lastPromptTokens = 0
    } catch (err) {
      // Se falhar (ex.: limite), tenta de novo na próxima resposta.
      if (!this.deps.signal.aborted) {
        console.warn('[chat] compactação falhou:', errorMessage(err), `(mantendo ${KEEP_RECENT}+ mensagens)`)
      }
    }
  }
}
