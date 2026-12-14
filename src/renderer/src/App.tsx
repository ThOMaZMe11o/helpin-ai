import { useCallback, useEffect, useRef, useState } from 'react'
import { chatAttachmentType, type ChatAttachment } from '@shared/attachments'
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
import TitleBar, { AssistantSidebar } from './components/TitleBar'
import AccountCard from './components/AccountCard'
import MessageList, { type PendingResponse } from './components/MessageList'
import Composer, { type ComposerHandle } from './components/Composer'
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
    <div className="app entry-window">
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
  const [page, setPage] = useState<'loading' | 'onboarding' | 'chat' | 'settings' | 'account' | 'plans'>('loading')
  const [onboardingStep, setOnboardingStep] = useState<OnboardingStep>('connect')
  const [loadFailed, setLoadFailed] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [showDocumentation, setShowDocumentation] = useState(false)
  const [changingTheme, setChangingTheme] = useState(false)
  const [themeError, setThemeError] = useState('')
  const [navigationError, setNavigationError] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [signingOut, setSigningOut] = useState(false)
  const [conversationKey, setConversationKey] = useState(0)
  const busyRef = useRef<string | null>(null)
  const composerRef = useRef<ComposerHandle>(null)
  const showMenuControl = page !== 'onboarding' && page !== 'loading'
  const showSidebar = showMenuControl && sidebarOpen

  const toggleSidebar = (open: boolean) => {
    setSidebarOpen(open)
    requestAnimationFrame(() => {
      const buttonId = open ? 'assistant-menu-collapse' : 'assistant-menu-expand'
      document.getElementById(buttonId)?.focus({ preventScroll: true })
    })
  }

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
    (text: string, attachments: ChatAttachment[]) => {
      if (busyRef.current) return false
      if (!secrets.hasGeminiKey) {
        setPage('settings')
        return false
      }
      const requestId = newId()
      busyRef.current = requestId
      setPendingResponse({ id: requestId, startedAt: performance.now(), phase: 'preparing' })
      setNotice(null)
      setMessages((ms) => [
        ...ms,
        {
          id: `u-${requestId}`, role: 'user', text,
          attachments: attachments.map(({ name }) => ({ name, kind: chatAttachmentType(name)?.kind ?? 'document' }))
        },
        { id: requestId, role: 'assistant', text: '' }
      ])
      void window.api.send({ requestId, text, attachments }).catch(() => {
        onStream({ requestId, type: 'error', message: 'Não foi possível enviar a pergunta. Tente novamente.' })
      })
      return true
    },
    [onStream, secrets.hasGeminiKey]
  )

  const stop = () => {
    if (busyRef.current) void window.api.stop(busyRef.current)
  }

  const openPage = (next: 'chat' | 'settings' | 'account' | 'plans') => {
    setShowDocumentation(false)
    setNavigationError('')
    setPage(next)
  }

  const newSession = async () => {
    try {
      await window.api.newSession()
      busyRef.current = null
      setPendingResponse(null)
      setNotice(null)
      setMessages([])
      setConversationKey((key) => key + 1)
      openPage('chat')
    } catch {
      setNavigationError('Não foi possível abrir uma nova conversa.')
    }
  }

  const signOut = async () => {
    setSigningOut(true)
    setNavigationError('')
    try {
      await window.api.signOut()
    } catch {
      setNavigationError('Não foi possível sair da conta. Tente novamente.')
    } finally {
      setSigningOut(false)
    }
  }

  const toggleScreen = async () => {
    setNavigationError('')
    try {
      setSettings(await window.api.setSettings({ sendScreen: !settings.sendScreen }))
    } catch {
      setNavigationError('Não foi possível alterar o envio da tela.')
    }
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

  const sidebarActive = showDocumentation ? 'support' : page === 'loading' || page === 'onboarding'
    ? 'other' : page === 'plans' ? 'account' : page
  const goBackToChat = !showDocumentation && (page === 'settings' || page === 'account')
    ? () => openPage('chat') : undefined

  return (
    <div className={showSidebar ? 'app workspace sidebar-open' : 'app workspace'}>
      <div className="sidebar-frame" id="assistant-menu" inert={!showSidebar}>
        <AssistantSidebar
          active={sidebarActive}
          theme={settings.theme}
          changingTheme={changingTheme}
          signingOut={signingOut}
          onCollapse={() => toggleSidebar(false)}
          onOpenSupport={() => setShowDocumentation(true)}
          onOpenSettings={() => openPage('settings')}
          onToggleTheme={toggleTheme}
          onNewSession={newSession}
          onOpenAccount={() => openPage('account')}
          onSignOut={signOut}
        />
      </div>
      <div className="desktop-panel">
        <TitleBar
          expanded={expanded}
          onOpenSupport={showMenuControl ? undefined : () => setShowDocumentation(true)}
          sidebarOpen={showSidebar}
          onOpenSidebar={showMenuControl ? () => toggleSidebar(true) : undefined}
          onBack={goBackToChat}
        />

        {themeError && <div className="banner warn" role="alert">{themeError}</div>}
        {navigationError && <div className="banner warn" role="alert">{navigationError}</div>}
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
              onSecretsChange={setSecrets} onClose={() => openPage('chat')} />
          ) : page === 'plans' ? (
            <PlansPanel account={account} onClose={() => { if (!showDocumentation) openPage('account') }} />
          ) : page === 'account' ? (
            <main className="profile-page" aria-labelledby="profile-heading">
              <h1 id="profile-heading">Minha conta</h1>
              <AccountCard account={account} settingsPending={signingOut}
                onSignOut={signOut} onOpenPlans={() => openPage('plans')} />
            </main>
          ) : page === 'settings' ? (
            <SettingsPanel
              plan={account.plan}
              settings={settings}
              secrets={secrets}
              onSecretsChange={setSecrets}
              onOpenOnboarding={pendingResponse ? undefined : () => { setOnboardingStep('connect'); setPage('onboarding') }}
              onClose={() => { if (!showDocumentation) openPage('chat') }}
            />
          ) : (
            <>
              <MessageList key={conversationKey} messages={messages} pendingResponse={pendingResponse} voiceInput={settings.voiceInput}
                onDictate={() => composerRef.current?.dictate()} onAttach={(kind) => composerRef.current?.attach(kind)} />
              {notice && <div className="banner info">{notice}</div>}
              <Composer
                key={conversationKey}
                ref={composerRef}
                busy={pendingResponse !== null}
                screenOn={settings.sendScreen}
                voiceInput={settings.voiceInput}
                onToggleScreen={toggleScreen}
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
    </div>
  )
}
