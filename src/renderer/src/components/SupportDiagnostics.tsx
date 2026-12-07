import { useState } from 'react'
import type { AiDiagnostics, ChatDiagnostic } from '@shared/diagnostics'
import { findGeminiModel } from '@shared/geminiModels'
import { IconCopy } from './Icons'

const captureLabel: Record<ChatDiagnostic['capture'], string> = {
  off: 'desativada',
  skipped: 'dispensada antes de iniciar',
  ready: 'pronta',
  unavailable: 'indisponível',
  interrupted: 'interrompida'
}

const time = (ms: number | null) => ms === null ? '—' : `${ms} ms`

function formatDiagnostics({ appVersion, selectedModel, requests }: AiDiagnostics): string {
  const lines = [`Diagnóstico do helpin.ai · versão ${appVersion}`]
  const model = selectedModel && findGeminiModel(selectedModel)
  if (model) lines.push(`Modelo selecionado: ${model.name}`)
  if (!requests.length) lines.push('Sem perguntas registradas nesta sessão.')

  requests.forEach((request, index) => {
    const status = request.errorCode ?? 'Concluída'
    const label = index === 0 ? 'Mais recente' : `Anterior ${index}`
    const capture = captureLabel[request.capture]
    const captureTime = request.captureMs === null ? '' : ` (${time(request.captureMs)})`
    lines.push(
      '',
      `${label} · ${status}`,
      `Captura: ${capture}${captureTime}`,
      `Primeiro trecho: ${time(request.firstTextMs)} · Total: ${time(request.durationMs)}`
    )
    request.attempts.forEach((attempt, attemptIndex) => {
      const model = attempt.model && findGeminiModel(attempt.model)
      const service = model ? model.name : attempt.provider
      const timing = `primeiro trecho ${time(attempt.firstTextMs)}, total ${time(attempt.durationMs)}`
      lines.push(`Tentativa ${attemptIndex + 1} · ${service} · ${timing} · ${attempt.errorCode ?? 'OK'}`)
    })
  })

  return lines.join('\n')
}

export default function SupportDiagnostics() {
  const [copyState, setCopyState] = useState<'idle' | 'copying' | 'copied' | 'error'>('idle')

  const copy = async () => {
    setCopyState('copying')
    try {
      const diagnostics = await window.api.getAiDiagnostics()
      await navigator.clipboard.writeText(formatDiagnostics(diagnostics))
      setCopyState('copied')
    } catch {
      setCopyState('error')
    }
  }

  return (
    <section className="support-diagnostics" aria-labelledby="support-diagnostics-title">
      <h2 id="support-diagnostics-title">Diagnóstico da IA</h2>
      <p className="support-muted">Inclui versão do app, modelo, tempos e códigos de erro das últimas perguntas.</p>
      <button className="docs-action" type="button" disabled={copyState === 'copying'} onClick={() => void copy()}>
        <IconCopy /> {copyState === 'copying' ? 'Copiando…' : 'Copiar diagnóstico'}
      </button>
      {copyState === 'copied' && <p className="ok" role="status">Diagnóstico copiado. Você pode colar na mensagem ao suporte.</p>}
      {copyState === 'error' && <p className="bad" role="alert">Não foi possível copiar o diagnóstico. Tente novamente.</p>}
    </section>
  )
}
