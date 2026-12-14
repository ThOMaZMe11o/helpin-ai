import type { Settings } from '@shared/types'
import { APP_NAME } from '@shared/types'
import penguin from '../assets/penguin.png'
import {
  IconArrowLeft, IconClose, IconExpand, IconGear, IconLogout, IconMin, IconMoon, IconNew,
  IconPanel, IconShrink, IconSun, IconSupport, IconUser
} from './Icons'

interface SidebarProps {
  theme: Settings['theme']
  active: 'chat' | 'settings' | 'account' | 'support' | 'other'
  changingTheme: boolean
  signingOut: boolean
  onCollapse: () => void
  onOpenSupport: () => void
  onOpenSettings: () => void
  onToggleTheme: () => void
  onNewSession: () => void
  onOpenAccount: () => void
  onSignOut: () => void
}

export function AssistantSidebar({
  theme, active, changingTheme, signingOut, onCollapse, onOpenSupport,
  onOpenSettings, onToggleTheme, onNewSession, onOpenAccount, onSignOut
}: SidebarProps) {
  const themeLabel = theme === 'light' ? 'Ativar modo escuro' : 'Ativar modo claro'

  return (
    <nav className="assistant-sidebar" aria-label="Navegação do helpin.ai">
      <button className="icon-btn" id="assistant-menu-collapse" type="button" onClick={onCollapse}
        aria-label="Recolher menu lateral" title="Recolher menu lateral"
        aria-expanded={true} aria-controls="assistant-menu">
        <IconPanel />
      </button>
      <div className="sidebar-divider" />
      <button className="icon-btn" type="button" onClick={onOpenSupport}
        aria-label="Ajuda e suporte" title="Ajuda e suporte" aria-current={active === 'support' ? 'page' : undefined}>
        <IconSupport />
      </button>
      <button className="icon-btn" type="button" onClick={onOpenSettings}
        aria-label="Configurações" title="Configurações" aria-current={active === 'settings' ? 'page' : undefined}>
        <IconGear />
      </button>
      <button className="icon-btn" type="button" onClick={onToggleTheme} disabled={changingTheme}
        aria-label={themeLabel} title={themeLabel}>
        {theme === 'light' ? <IconMoon /> : <IconSun />}
      </button>
      <div className="sidebar-divider" />
      <button className="icon-btn" type="button" onClick={onNewSession}
        aria-label="Nova conversa" title="Nova conversa">
        <IconNew />
      </button>
      <div className="sidebar-spacer" />
      <button className="icon-btn" type="button" onClick={onOpenAccount}
        aria-label="Minha conta" title="Minha conta" aria-current={active === 'account' ? 'page' : undefined}>
        <IconUser />
      </button>
      <button className="icon-btn" type="button" onClick={onSignOut} disabled={signingOut}
        aria-label="Sair da conta" title="Sair da conta">
        <IconLogout />
      </button>
    </nav>
  )
}

interface Props {
  expanded: boolean
  onOpenSupport?: () => void
  sidebarOpen?: boolean
  onOpenSidebar?: () => void
  onBack?: () => void
}

export default function TitleBar({ expanded, onOpenSupport, sidebarOpen, onOpenSidebar, onBack }: Props) {
  return (
    <header className="titlebar">
      {onOpenSidebar ? (
        <div className="controls">
          {!sidebarOpen && (
            <button className="icon-btn sidebar-toggle" id="assistant-menu-expand" type="button" onClick={onOpenSidebar}
              aria-label="Abrir menu" title="Abrir menu" aria-expanded={false} aria-controls="assistant-menu">
              <IconPanel />
            </button>
          )}
          {onBack && (
            <button className="icon-btn" type="button" onClick={onBack}
              aria-label="Voltar à conversa" title="Voltar à conversa"><IconArrowLeft /></button>
          )}
        </div>
      ) : (
        <div className="title">
          <img className="title-logo" src={penguin} alt="" />
          {APP_NAME}
        </div>
      )}
      <div className="controls">
        {onOpenSupport && (
          <button className="icon-btn" type="button" aria-label="Suporte" title="Suporte" onClick={onOpenSupport}>
            <IconSupport />
          </button>
        )}
        <button className="icon-btn" type="button" onClick={() => window.api.windowAction('minimize')}
          aria-label="Minimizar" title="Minimizar">
          <IconMin />
        </button>
        <button className="icon-btn" type="button" onClick={() => window.api.windowAction('toggle-size')}
          aria-label={expanded ? 'Diminuir' : 'Aumentar'} title={expanded ? 'Diminuir' : 'Aumentar'}>
          {expanded ? <IconShrink /> : <IconExpand />}
        </button>
        <button className="icon-btn close" type="button" onClick={() => window.api.windowAction('close')}
          aria-label="Fechar" title="Fechar">
          <IconClose />
        </button>
      </div>
    </header>
  )
}
