import { useCallback, useEffect, useRef, useState } from 'react'
import { APP_NAME, DEFAULT_SETTINGS, SHORTCUTS, type AuthAccount, type SecretsStatus, type Settings } from '@shared/types'
import AccountCard from './AccountCard'
import GeminiModelSelect from './GeminiModelSelect'
import { IconEye, IconEyeOff, IconTrash } from './Icons'

interface Props {
  account: AuthAccount
  settings: Settings
  secrets: SecretsStatus
  onSecretsChange: (s: SecretsStatus) => void
  onOpenPlans: () => void
  onOpenOnboarding?: () => void
  onClose: () => void
}

const pretty = (s: string) => s.replace('CommandOrControl', 'Ctrl')
export default function SettingsPanel({ account, settings, secrets, onSecretsChange, onOpenPlans, onOpenOnboarding, onClose }: Props) {
  const [fallbackModel, setFallbackModel] = useState(settings.fallbackModel)
  const [userContext, setUserContext] = useState(settings.userContext)
  const [hideFromCapture, setHideFromCapture] = useState(settings.hideFromCapture)
  const [voiceInput, setVoiceInput] = useState(settings.voiceInput ?? DEFAULT_SETTINGS.voiceInput)
  const [geminiKey, setGeminiKey] = useState('')
  const [revealedGeminiKey, setRevealedGeminiKey] = useState<string | null>(null)
  const [geminiKeyError, setGeminiKeyError] = useState('')
  const [orKey, setOrKey] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, setPending] = useState(false)
  const revealRequest = useRef<AbortController | null>(null)

  const hideGeminiKey = useCallback(() => {
    revealRequest.current?.abort()
    setRevealedGeminiKey(null)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    const hideWhenWindowIsHidden = () => {
      if (document.hidden) hideGeminiKey()
    }
    document.addEventListener('visibilitychange', hideWhenWindowIsHidden)
    return () => {
      document.removeEventListener('visibilitychange', hideWhenWindowIsHidden)
      revealRequest.current?.abort()
    }
  }, [hideGeminiKey])

  const toggleGeminiKey = async () => {
    if (revealedGeminiKey) {
      hideGeminiKey()
      return
    }
    if (typeof window.api.revealGeminiKey !== 'function') {
      setGeminiKeyError(`Reabra o ${APP_NAME} para mostrar a chave salva.`)
      return
    }

    const request = new AbortController()
    revealRequest.current = request
    setPending(true)
    setGeminiKeyError('')
    try {
      const key = await window.api.revealGeminiKey()
      if (request.signal.aborted) return
      if (key) setRevealedGeminiKey(key)
      else setGeminiKeyError('Não foi possível ler a chave salva.')
    } catch {
      if (!request.signal.aborted) setGeminiKeyError('Não foi possível mostrar a chave salva.')
    } finally {
      revealRequest.current = null
      setPending(false)
    }
  }

  const save = async () => {
    setPending(true)
    try {
      const saved = await window.api.setSettings({ fallbackModel, userContext, hideFromCapture, voiceInput })
      if (geminiKey.trim()) {
        hideGeminiKey()
        setGeminiKeyError('')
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
      if (voiceInput && (saved.voiceInput !== true || typeof window.api.transcribe !== 'function')) {
        setMsg({ ok: false, text: `Reinicie o ${APP_NAME} e ative o ditado por voz novamente.` })
      } else {
        setMsg({ ok: true, text: 'Salvo.' })
      }
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message })
    } finally {
      setPending(false)
    }
  }

  const removeKey = async (kind: 'gemini' | 'openrouter') => {
    setPending(true)
    if (kind === 'gemini') {
      hideGeminiKey()
      setGeminiKeyError('')
    }
    try {
      const r = await window.api.setSecret(kind, '')
      if (!r.ok) throw new Error(r.error)
      onSecretsChange(r.status)
      setMsg(null)
    } catch (err) {
      const text = (err as Error).message
      if (kind === 'gemini') setGeminiKeyError(text)
      else setMsg({ ok: false, text })
    } finally {
      setPending(false)
    }
  }

  const geminiKeyVisibilityLabel = revealedGeminiKey ? 'Ocultar chave do Gemini' : 'Mostrar chave do Gemini'

  const signOut = async () => {
    setPending(true)
    setMsg(null)
    try {
      await window.api.signOut()
    } catch {
      setMsg({ ok: false, text: 'Não foi possível sair da conta. Tente novamente.' })
      setPending(false)
    }
  }

  return (
    <div className="settings">
      <div className="settings-head">
        <h2>Configurações</h2>
        <button className="link" onClick={onClose}>
          Voltar
        </button>
      </div>

      <AccountCard account={account} settingsPending={pending} onSignOut={signOut} onOpenPlans={onOpenPlans} />

      <button className="link" type="button" disabled={pending || !onOpenOnboarding} onClick={onOpenOnboarding}>Primeiro acesso</button>

      {!secrets.encryptionAvailable && (
        <div className="banner warn">
          A criptografia do sistema não está disponível, então as chaves não podem ser salvas com segurança.
        </div>
      )}

      {secrets.hasGeminiKey && (
        <section className="gemini-key-card" aria-label="Chave da API do Gemini salva">
          <div className="gemini-key-details">
            <h3>Chave de API</h3>
            <code className="gemini-key-value" aria-label={revealedGeminiKey ? undefined : 'Chave oculta'}>
              {revealedGeminiKey ?? '••••••••••••'}
            </code>
          </div>
          <div className="gemini-key-controls">
            <button
              type="button"
              className="icon-btn"
              title={geminiKeyVisibilityLabel}
              aria-label={geminiKeyVisibilityLabel}
              disabled={pending}
              onClick={toggleGeminiKey}
            >
              {revealedGeminiKey ? <IconEyeOff /> : <IconEye />}
            </button>
            <button
              type="button"
              className="icon-btn gemini-key-delete"
              title="Excluir chave do Gemini"
              aria-label="Excluir chave do Gemini"
              disabled={pending}
              onClick={() => removeKey('gemini')}
            >
              <IconTrash />
            </button>
            <span className="gemini-key-status" role="img" aria-label="Chave em uso" title="Chave em uso" />
          </div>
          {geminiKeyError && <p className="bad" role="alert">{geminiKeyError}</p>}
        </section>
      )}

      <label>
        {secrets.hasGeminiKey ? 'Trocar chave da API do Gemini' : 'Chave da API do Gemini'}
        <input
          type="password"
          value={geminiKey}
          placeholder={secrets.hasGeminiKey ? 'Cole uma nova chave' : 'Cole a chave do Google AI Studio'}
          onChange={(e) => setGeminiKey(e.target.value)}
          autoComplete="off"
        />
      </label>

      <GeminiModelSelect model={settings.model} plan={account.plan} />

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
        Esconder a janela do {APP_NAME} das capturas de tela (recomendado)
      </label>

      <div className="voice-setting">
        <label className="check">
          <input
            type="checkbox"
            checked={voiceInput}
            onChange={(e) => setVoiceInput(e.target.checked)}
            aria-describedby="voice-input-help"
          />
          Ativar ditado por voz
        </label>
        <small id="voice-input-help">Ao finalizar a gravação, o Gemini transcreve o áudio no campo de mensagem.</small>
      </div>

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
            <button className="link danger" disabled={pending} onClick={() => removeKey('openrouter')}>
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
        <button className="primary" disabled={pending} onClick={save}>
          Salvar
        </button>
        {msg && <span className={msg.ok ? 'ok' : 'bad'}>{msg.text}</span>}
      </div>
    </div>
  )
}
