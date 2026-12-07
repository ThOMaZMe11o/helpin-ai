import { GoogleGenAI } from '@google/genai'
import { APP_NAME, AUDIO_MIME_TYPE } from '@shared/types'
import type { CapturedImage } from './capture'
import { History, type HistoryItem } from './history'

export interface ProviderChunk {
  text?: string
  promptTokens?: number
}

export interface ChatInput {
  apiKey: string
  model: string
  system: string
  history: HistoryItem[]
  userText: string
  image: CapturedImage | null
  signal: AbortSignal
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

export async function* streamGemini(input: ChatInput): AsyncGenerator<ProviderChunk> {
  const ai = new GoogleGenAI({ apiKey: input.apiKey })

  const contents = input.history.map((h) => ({
    role: h.role === 'user' ? 'user' : 'model',
    parts: [{ text: History.render(h) }]
  }))

  const lastParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = []
  if (input.image) {
    lastParts.push({ inlineData: { mimeType: input.image.mimeType, data: input.image.base64 } })
  }
  lastParts.push({ text: input.userText })
  contents.push({ role: 'user', parts: lastParts as never })

  const stream = await ai.models.generateContentStream({
    model: input.model,
    contents,
    config: { systemInstruction: input.system, abortSignal: input.signal }
  })

  for await (const chunk of stream) {
    const tokens = chunk.usageMetadata?.promptTokenCount
    const text = chunk.text
    if (text || tokens) yield { text: text || undefined, promptTokens: tokens }
  }
}

/** Resumo (sem streaming) usado na compactação do histórico. */
export async function generateGeminiText(
  apiKey: string,
  model: string,
  prompt: string,
  signal?: AbortSignal
): Promise<string> {
  const ai = new GoogleGenAI({ apiKey })
  const res = await ai.models.generateContent({
    model,
    contents: prompt,
    config: { abortSignal: signal }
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

/** Provedor reserva (OpenRouter, formato compatível com OpenAI), sem streaming. */
export async function askOpenRouter(input: ChatInput): Promise<string> {
  const messages: unknown[] = [{ role: 'system', content: input.system }]
  for (const h of input.history) messages.push({ role: h.role, content: History.render(h) })

  const userContent: unknown[] = []
  if (input.image) {
    userContent.push({
      type: 'image_url',
      image_url: { url: `data:${input.image.mimeType};base64,${input.image.base64}` }
    })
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
    body: JSON.stringify({ model: input.model, messages }),
    signal: input.signal
  })
  const body = (await res.json().catch(() => ({}))) as {
    choices?: Array<{ message?: { content?: string } }>
    error?: { message?: string }
  }
  if (!res.ok) throw new Error(body.error?.message ?? `OpenRouter respondeu ${res.status}`)
  const text = body.choices?.[0]?.message?.content?.trim()
  if (!text) throw new Error('O provedor reserva não devolveu texto.')
  return text
}
