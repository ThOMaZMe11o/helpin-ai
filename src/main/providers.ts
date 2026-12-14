import { GoogleGenAI, ThinkingLevel, type Content, type Part } from '@google/genai'
import { GEMINI_FLASH, GEMINI_FLASH_LITE } from '@shared/geminiModels'
import { APP_NAME, AUDIO_MIME_TYPE } from '@shared/types'
import type { PreparedAttachment } from './attachments'
import type { CapturedImage } from './capture'
import { History, type HistoryItem } from './history'

export type ProviderChunk =
  | { type: 'opened' }
  | { type: 'data'; text?: string; promptTokens?: number }

export interface ChatInput {
  apiKey: string
  model: string
  system: string
  history: HistoryItem[]
  userText: string
  attachments: readonly PreparedAttachment[]
  image: CapturedImage | null
  signal: AbortSignal
}

// O chat controla as novas tentativas para respeitar o prazo de resposta.
const CHAT_HTTP_OPTIONS = { retryOptions: { attempts: 1 } }

function fastThinking(model: string) {
  if (model === GEMINI_FLASH.id) return { thinkingLevel: ThinkingLevel.LOW }
  if (model === GEMINI_FLASH_LITE.id) return { thinkingLevel: ThinkingLevel.MINIMAL }
  return undefined
}

export function isRateLimit(err: unknown): boolean {
  const e = err as { status?: number; code?: number; message?: string }
  if (e?.status === 429 || e?.code === 429) return true
  return /\b429\b|RESOURCE_EXHAUSTED|rate.?limit|quota/i.test(e?.message ?? '')
}

export function errorMessage(err: unknown): string {
  const e = err as { message?: string }
  const raw = e?.message ?? String(err)
  // A API do Gemini às vezes devolve um JSON dentro da mensagem.
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } }
    if (parsed?.error?.message) return parsed.error.message
  } catch {
    /* não era JSON */
  }
  return raw
}

function attachmentLabel(name: string): string {
  return `Arquivo anexado: ${JSON.stringify(name)}`
}

export async function* streamGemini(input: ChatInput): AsyncGenerator<ProviderChunk> {
  const ai = new GoogleGenAI({ apiKey: input.apiKey, httpOptions: CHAT_HTTP_OPTIONS })

  const contents: Content[] = input.history.map((h) => ({
    role: h.role === 'user' ? 'user' : 'model',
    parts: [{ text: History.render(h) }]
  }))

  const lastParts: Part[] = []
  if (input.image) {
    lastParts.push({ inlineData: { mimeType: input.image.mimeType, data: input.image.base64 } })
  }
  for (const attachment of input.attachments) {
    const label = attachmentLabel(attachment.name)
    if (attachment.kind === 'text') {
      lastParts.push({ text: `${label}\n\n${attachment.text}` })
    } else {
      lastParts.push({ text: label }, { inlineData: { mimeType: attachment.mimeType, data: attachment.base64 } })
    }
  }
  lastParts.push({ text: input.userText })
  contents.push({ role: 'user', parts: lastParts })

  const stream = await ai.models.generateContentStream({
    model: input.model,
    contents,
    config: {
      systemInstruction: input.system,
      abortSignal: input.signal,
      thinkingConfig: fastThinking(input.model)
    }
  })

  yield { type: 'opened' }
  for await (const chunk of stream) {
    const tokens = chunk.usageMetadata?.promptTokenCount
    const text = chunk.text
    if (text || tokens) yield { type: 'data', text: text || undefined, promptTokens: tokens }
  }
}

/** Resumo (sem streaming) usado na compactação do histórico. */
export async function generateGeminiText(
  apiKey: string,
  model: string,
  prompt: string,
  signal?: AbortSignal
): Promise<string> {
  const ai = new GoogleGenAI({ apiKey, httpOptions: CHAT_HTTP_OPTIONS })
  const res = await ai.models.generateContent({
    model,
    contents: prompt,
    config: { abortSignal: signal, thinkingConfig: fastThinking(model) }
  })
  return (res.text ?? '').trim()
}

export async function transcribeGemini(apiKey: string, audio: ArrayBuffer, signal: AbortSignal): Promise<string> {
  const ai = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } })
  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: [{ inlineData: { mimeType: AUDIO_MIME_TYPE, data: Buffer.from(audio).toString('base64') } }],
    config: { abortSignal: AbortSignal.any([signal, AbortSignal.timeout(45_000)]) }
  })

  const transcript = response.candidates?.[0]?.content?.parts
    ?.map((part) => part.audioTranscription?.text)
    .filter(Boolean)
    .join(' ')
    .trim()

  return transcript || response.text?.trim() || ''
}

interface OpenRouterEvent {
  choices?: Array<{ delta?: { content?: string }; finish_reason?: string | null }>
  usage?: { prompt_tokens?: number }
  error?: { code?: number; message?: string }
}

/** Provedor reserva. O OpenRouter envia comentários de espera e eventos SSE com JSON por linha. */
export async function* streamOpenRouter(input: ChatInput): AsyncGenerator<ProviderChunk> {
  const messages: unknown[] = [{ role: 'system', content: input.system }]
  for (const h of input.history) messages.push({ role: h.role, content: History.render(h) })

  const userContent: unknown[] = []
  if (input.image) {
    userContent.push({
      type: 'image_url',
      image_url: { url: `data:${input.image.mimeType};base64,${input.image.base64}` }
    })
  }
  for (const attachment of input.attachments) {
    const label = attachmentLabel(attachment.name)
    if (attachment.kind === 'text') {
      userContent.push({ type: 'text', text: `${label}\n\n${attachment.text}` })
      continue
    }

    const url = `data:${attachment.mimeType};base64,${attachment.base64}`
    if (attachment.kind === 'pdf') {
      userContent.push({ type: 'file', file: { filename: attachment.name, file_data: url } })
    } else {
      userContent.push({ type: 'text', text: label }, { type: 'image_url', image_url: { url } })
    }
  }
  userContent.push({ type: 'text', text: input.userText })
  messages.push({ role: 'user', content: userContent })

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      'Content-Type': 'application/json',
      'X-Title': APP_NAME
    },
    body: JSON.stringify({ model: input.model, messages, stream: true }),
    signal: input.signal
  })
  if (!res.ok || !res.body || !res.headers.get('content-type')?.includes('text/event-stream')) {
    const body = (await res.json().catch(() => ({}))) as OpenRouterEvent
    const message = body?.error?.message ?? `O OpenRouter não iniciou a resposta (HTTP ${res.status}).`
    throw Object.assign(new Error(message), { status: res.status, code: body?.error?.code })
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  let finished = false
  try {
    yield { type: 'opened' }
    while (true) {
      const { done, value } = await reader.read()
      pending += decoder.decode(value, { stream: !done })
      const lines = pending.split('\n')
      pending = done ? '' : lines.pop() ?? ''

      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        const data = line.slice(5).trim()
        if (!data) continue
        if (data === '[DONE]') return

        const event = JSON.parse(data) as OpenRouterEvent
        const choice = event.choices?.[0]
        if (event.error || choice?.finish_reason === 'error') {
          const message = event.error?.message ?? 'O OpenRouter interrompeu a resposta.'
          throw Object.assign(new Error(message), { code: event.error?.code })
        }
        if (choice?.finish_reason) finished = true
        const text = choice?.delta?.content
        const promptTokens = event.usage?.prompt_tokens
        if (text || promptTokens) yield { type: 'data', text, promptTokens }
      }

      if (done) {
        if (!finished) throw new Error('A conexão com o OpenRouter caiu durante a resposta.')
        return
      }
    }
  } finally {
    void reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
