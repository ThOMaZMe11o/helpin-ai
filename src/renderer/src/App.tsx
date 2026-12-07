import { useCallback, useEffect, useRef, useState } from 'react'
import { isOnboardingStep, type OnboardingStep } from '@shared/onboarding'
import {
  APP_NAME,
  DEFAULT_SETTINGS,
  type AuthAccount,
  type ChatMessage,
  type SecretsStatus,
  type Settings,
  type StreamEvent
} from '@shared/types'
import TitleBar from './components/TitleBar'
import MessageList, { type PendingResponse } from './components/MessageList'
import Composer from './components/Composer'
import SettingsPanel from './components/SettingsPanel'
import PlansPanel from './components/PlansPanel'
import SupportPanel from './components/SupportPanel'
import LoginScreen from './components/LoginScreen'
import OnboardingPanel from './components/OnboardingPanel'
import Documentation from './documentation/Documentation'

let counter = 0
const newId = () => `${Date.now().toString(36)}-${(counter++).toString(36)}`

export default function App() {
  const [account, setAccount] = useState<AuthAccount | null>()
  const [restoreFailed, setRestoreFailed] = useState(false)
  const [accountAttempt, setAccountAttempt] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [showDocumentation, setShowDocumentation] = useState(false)
  const [shortcutProblems, setShortcutProblems] = useState<string[]>([])

  useEffect(() => {
    let mounted = true
    void window.api.getAccount().then((currentAccount) => {
      if (mounted) setAccount(currentAccount)
    }, () => {
      if (mounted) {
        setAccount(null)
        setRestoreFailed(true)
      }
    })
    return () => { mounted = false }
  }, [accountAttempt])

  useEffect(() => {
    const offWindowState = window.api.onWindowState((s) => setExpanded(s.expanded))
    const offShortcutStatus = window.api.onShortcutStatus(setShortcutProblems)
    const offAccountChanged = window.api.onAccountChanged(setAccount)
    return () => {
      offWindowState()
      offShortcutStatus()
      offAccountChanged()
    }
  }, [])

  if (account) {
    return (
      <Assistant
        key={account.email}
        account={account}
        expanded={expanded}
        shortcutProblems={shortcutProblems}
      />
    )
  }

  return (
    <div className="app">
      <TitleBar expanded={expanded} onOpenSupport={() => setShowDocumentation(true)} />
      {restoreFailed && (
        <div className="banner warn restore-session" role="status">
          <span>Não foi possível restaurar sua sessão. Aguarde um pouco e tente novamente.</span>
          <button className="link" type="button" onClick={() => {
            setRestoreFailed(false)
            setAccount(undefined)
            setAccountAttempt((attempt) => attempt + 1)
          }}>Tentar novamente</button>
        </div>
      )}
      <div className="documentation-background" hidden={showDocumentation}>
        {account === undefined
          ? <p className="login-status" role="status">Carregando…</p>
          : <LoginScreen onSignIn={(currentAccount) => {
            setRestoreFailed(false)
            setAccount(currentAccount)
          }} />}
      </div>
      {showDocumentation && (
        <Documentation onBack={() => setShowDocumentation(false)}
          renderSupport={(active) => <SupportPanel signedIn={false} active={active} />} />
      )}
    </div>
  )
}

interface AssistantProps {
  account: AuthAccount
  expanded: boolean
  shortcutProblems: string[]
}

function Assistant({ account, expanded, shortcutProblems }: AssistantProps) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [secrets, setSecrets] = useState<SecretsStatus>({
    hasGeminiKey: true,
    hasOpenRouterKey: false,
    encryptionAvailable: true
  })
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [pendingResponse, setPendingResponse] = useState<PendingResponse | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [page, setPage] = useState<'loading' | 'onboarding' | 'chat' | 'settings' | 'plans'>('loading')
  const [onboardingStep, setOnboardingStep] = useState<OnboardingStep>('connect')
  const [loadFailed, setLoadFailed] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [showDocumentation, setShowDocumentation] = useState(false)
  const [changingTheme, setChangingTheme] = useState(false)
  const [themeError, setThemeError] = useState('')
  const busyRef = useRef<string | null>(null)

  // Estado inicial
  useEffect(() => {
    let mounted = true
    const off = window.api.onSettingsChanged(setSettings)
    void Promise.all([window.api.getSettings(), window.api.getSecretsStatus()]).then(([s, sec]) => {
      if (!mounted) return
      setSettings(s)
      setSecrets(sec)
      const savedStep = s.onboardingStep
      if (isOnboardingStep(savedStep) || (!sec.hasGeminiKey && savedStep !== 'done')) {
        setOnboardingStep(sec.hasGeminiKey && isOnboardingStep(savedStep) ? savedStep : 'connect')
        setPage('onboarding')
      } else {
        setPage('chat')
      }
    }, () => {
      if (mounted) setLoadFailed(true)
    })
    return () => { mounted = false; off() }
  }, [loadAttempt])

  // Eventos de streaming vindos do processo principal
  const onStream = useCallback((e: StreamEvent) => {
    if (e.requestId !== busyRef.current) return
    if (e.type === 'chunk') {
      setMessages((ms) => ms.map((m) => (m.id === e.requestId ? { ...m, text: m.text + e.text } : m)))
    } else if (e.type === 'progress') {
      setPendingResponse((pending) => pending?.id === e.requestId ? { ...pending, phase: e.phase } : pending)
    } else if (e.type === 'notice') {
      setNotice(e.text)
    } else if (e.type === 'done') {
      setMessages((ms) =>
        ms.map((m) => (m.id === `u-${e.requestId}` ? { ...m, screenSent: e.screenSent } : m))
      )
      busyRef.current = null
      setPendingResponse(null)
      setNotice(null)
    } else if (e.type === 'error') {
      setMessages((ms) =>
        ms.map((m) =>
          m.id === e.requestId
            ? { ...m, error: true, text: m.text ? `${m.text}\n\n⚠ ${e.message}` : e.message }
            : m
        )
      )
      busyRef.current = null
      setPendingResponse(null)
      setNotice(null)
    }
  }, [])

  useEffect(() => window.api.onStream(onStream), [onStream])

  const send = useCallback(
    (text: string) => {
      if (busyRef.current) return
      if (!secrets.hasGeminiKey) {
        setPage('settings')
        return
      }
      const requestId = newId()
      busyRef.current = requestId
      setPendingResponse({ id: requestId, startedAt: performance.now(), phase: 'preparing' })
      setNotice(null)
      setMessages((ms) => [
        ...ms,
        { id: `u-${requestId}`, role: 'user', text },
        { id: requestId, role: 'assistant', text: '' }
      ])
      void window.api.send({ requestId, text }).catch(() => {
        onStream({ requestId, type: 'error', message: 'Não foi possível enviar a pergunta. Tente novamente.' })
      })
    },
    [onStream, secrets.hasGeminiKey]
  )

  const stop = () => {
    if (busyRef.current) void window.api.stop(busyRef.current)
  }

  const newSession = async () => {
    await window.api.newSession()
    busyRef.current = null
    setPendingResponse(null)
    setNotice(null)
    setMessages([])
  }

  const toggleScreen = async () => {
    setSettings(await window.api.setSettings({ sendScreen: !settings.sendScreen }))
  }

  const toggleTheme = async () => {
    const theme = settings.theme === 'light' ? 'dark' : 'light'
    setChangingTheme(true)
    setThemeError('')
    try {
      const saved = await window.api.setSettings({ theme })
      if (saved.theme !== theme) setThemeError(`Reabra o ${APP_NAME} para trocar o tema.`)
    } catch {
      setThemeError('Não foi possível salvar o tema.')
    } finally {
      setChangingTheme(false)
    }
  }

  return (
    <div className="app">
      <TitleBar
        expanded={expanded}
        onOpenSupport={() => setShowDocumentation(true)}
        assistant={page === 'onboarding' || page === 'loading' ? undefined : {
          settings,
          changingTheme,
          onToggleScreen: toggleScreen,
          onToggleTheme: toggleTheme,
          onNewSession: newSession,
          onOpenSettings: () => {
            setShowDocumentation(false)
            setPage('settings')
          }
        }}
      />

      {themeError && <div className="banner warn" role="alert">{themeError}</div>}

      {shortcutProblems.length > 0 && (
        <div className="banner warn">
          Atalho indisponível (outro app já usa): {shortcutProblems.join('; ')}
        </div>
      )}

      <div className="documentation-background" hidden={showDocumentation}>
        {page === 'loading' ? (
          <div className="login-status" role="status">
            <p>{loadFailed ? 'Não foi possível carregar suas configurações.' : 'Carregando…'}</p>
            {loadFailed && <button className="link" type="button" onClick={() => {
              setLoadFailed(false)
              setLoadAttempt((attempt) => attempt + 1)
            }}>Tentar novamente</button>}
          </div>
        ) : page === 'onboarding' ? (
          <OnboardingPanel initialStep={onboardingStep} secrets={secrets}
            onSecretsChange={setSecrets} onClose={() => setPage('chat')} />
        ) : page === 'plans' ? (
          <PlansPanel account={account} onClose={() => { if (!showDocumentation) setPage('settings') }} />
        ) : page === 'settings' ? (
          <SettingsPanel
            account={account}
            settings={settings}
            secrets={secrets}
            onSecretsChange={setSecrets}
            onOpenPlans={() => setPage('plans')}
            onOpenOnboarding={pendingResponse ? undefined : () => { setOnboardingStep('connect'); setPage('onboarding') }}
            onClose={() => { if (!showDocumentation) setPage('chat') }}
          />
        ) : (
          <>
            <MessageList messages={messages} pendingResponse={pendingResponse} />
            {notice && <div className="banner info">{notice}</div>}
            <Composer
              busy={pendingResponse !== null}
              screenOn={settings.sendScreen}
              voiceInput={settings.voiceInput}
              onSend={send}
              onStop={stop}
            />
          </>
        )}
      </div>
      {showDocumentation && (
        <Documentation onBack={() => setShowDocumentation(false)}
          renderSupport={(active) => <SupportPanel signedIn active={active} />} />
      )}
    </div>
  )
}
