import { useEffect, useState } from 'react'
import { SHORTCUTS, type SecretsStatus, type Settings } from '@shared/types'

interface Props {
  settings: Settings
  secrets: SecretsStatus
  onSecretsChange: (s: SecretsStatus) => void
  onClose: () => void
}

const pretty = (s: string) => s.replace('CommandOrControl', 'Ctrl')

export default function SettingsPanel({ settings, secrets, onSecretsChange, onClose }: Props) {
  const [model, setModel] = useState(settings.model)
  const [fallbackModel, setFallbackModel] = useState(settings.fallbackModel)
  const [userContext, setUserContext] = useState(settings.userContext)
  const [hideFromCapture, setHideFromCapture] = useState(settings.hideFromCapture)
  const [geminiKey, setGeminiKey] = useState('')
  const [orKey, setOrKey] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const save = async () => {
    try {
      await window.api.setSettings({ model, fallbackModel, userContext, hideFromCapture })
      if (geminiKey.trim()) {
        const r = await window.api.setSecret('gemini', geminiKey)
        if (!r.ok) throw new Error(r.error)
        onSecretsChange(r.status)
        setGeminiKey('')
      }
      if (orKey.trim()) {
        const r = await window.api.setSecret('openrouter', orKey)
        if (!r.ok) throw new Error(r.error)
        onSecretsChange(r.status)
        setOrKey('')
      }
      setMsg({ ok: true, text: 'Salvo.' })
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message })
    }
  }

  const removeKey = async (kind: 'gemini' | 'openrouter') => {
    const r = await window.api.setSecret(kind, '')
    if (r.ok) onSecretsChange(r.status)
  }

  return (
    <div className="settings">
      <div className="settings-head">
        <h2>Configurações</h2>
        <button className="link" onClick={onClose}>
          Voltar
        </button>
      </div>

      {!secrets.encryptionAvailable && (
        <div className="banner warn">
          A criptografia do sistema não está disponível, então as chaves não podem ser salvas com segurança.
        </div>
      )}

      <label>
        Chave da API do Gemini {secrets.hasGeminiKey && <em>(salva)</em>}
        <input
          type="password"
          value={geminiKey}
          placeholder={secrets.hasGeminiKey ? '•••••••• (cole outra para trocar)' : 'Cole a chave do Google AI Studio'}
          onChange={(e) => setGeminiKey(e.target.value)}
          autoComplete="off"
        />
        {secrets.hasGeminiKey && (
          <button className="link danger" onClick={() => removeKey('gemini')}>
            remover chave
          </button>
        )}
      </label>

      <label>
        Modelo do Gemini
        <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="gemini-3.7-flash" />
        <small>Confirme no AI Studio um modelo Flash liberado no plano gratuito.</small>
      </label>

      <label>
        Contexto fixo (opcional)
        <textarea
          rows={4}
          value={userContext}
          onChange={(e) => setUserContext(e.target.value)}
          placeholder="Ex.: Estou desenvolvendo um app em React + TypeScript, uso Windows."
        />
      </label>

      <label className="check">
        <input
          type="checkbox"
          checked={hideFromCapture}
          onChange={(e) => setHideFromCapture(e.target.checked)}
        />
        Esconder a janela do help.ai das capturas de tela (recomendado)
      </label>

      <details>
        <summary>Provedor reserva (OpenRouter, opcional)</summary>
        <label>
          Chave do OpenRouter {secrets.hasOpenRouterKey && <em>(salva)</em>}
          <input
            type="password"
            value={orKey}
            placeholder={secrets.hasOpenRouterKey ? '••••••••' : 'sk-or-...'}
            onChange={(e) => setOrKey(e.target.value)}
            autoComplete="off"
          />
          {secrets.hasOpenRouterKey && (
            <button className="link danger" onClick={() => removeKey('openrouter')}>
              remover chave
            </button>
          )}
        </label>
        <label>
          Modelo reserva (precisa aceitar imagem)
          <input value={fallbackModel} onChange={(e) => setFallbackModel(e.target.value)} />
        </label>
        <small>
          Usado só quando o limite do Gemini estoura. Nesse caso a tela vai para o OpenRouter, e o app avisa
          no chat.
        </small>
      </details>

      <div className="shortcuts">
        <div>
          <kbd>{pretty(SHORTCUTS.toggleWindow)}</kbd> mostrar / esconder a janela
        </div>
        <div>
          <kbd>{pretty(SHORTCUTS.toggleScreen)}</kbd> pausar / retomar envio da tela
        </div>
      </div>

      <div className="actions">
        <button className="primary" onClick={save}>
          Salvar
        </button>
        {msg && <span className={msg.ok ? 'ok' : 'bad'}>{msg.text}</span>}
      </div>
    </div>
  )
}
