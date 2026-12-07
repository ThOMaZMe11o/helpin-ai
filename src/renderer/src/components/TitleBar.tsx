import type { Settings } from '@shared/types'
import { APP_NAME, SHORTCUTS } from '@shared/types'
import penguin from '../assets/penguin.png'
import {
  IconClose,
  IconExpand,
  IconGear,
  IconMin,
  IconMoon,
  IconNew,
  IconScreen,
  IconScreenOff,
  IconShrink,
  IconSun,
  IconSupport
} from './Icons'

interface AssistantControls {
  settings: Settings
  changingTheme: boolean
  onToggleScreen: () => void
  onToggleTheme: () => void
  onNewSession: () => void
  onOpenSettings: () => void
}

interface Props {
  expanded: boolean
  assistant?: AssistantControls
  onOpenSupport?: () => void
}

const pretty = (s: string) => s.replace('CommandOrControl', 'Ctrl')

function ChatControls({
  settings,
  changingTheme,
  onToggleScreen,
  onToggleTheme,
  onNewSession,
  onOpenSettings
}: AssistantControls) {
  const screenOn = settings.sendScreen
  const isLight = settings.theme === 'light'
  const themeLabel = isLight ? 'Ativar modo escuro' : 'Ativar modo claro'
  return (
    <>
      <button
        className={`icon-btn ${screenOn ? 'on' : 'off'}`}
        onClick={onToggleScreen}
        title={
          screenOn
            ? `Enviando a tela a cada pergunta (clique ou ${pretty(SHORTCUTS.toggleScreen)} para pausar)`
            : `Tela PAUSADA: só o texto é enviado (clique ou ${pretty(SHORTCUTS.toggleScreen)} para retomar)`
        }
      >
        {screenOn ? <IconScreen /> : <IconScreenOff />}
      </button>
      <button className="icon-btn" onClick={onNewSession} title="Nova sessão (apaga a conversa)">
        <IconNew />
      </button>
      <button
        type="button"
        className="icon-btn"
        onClick={onToggleTheme}
        title={themeLabel}
        aria-label={themeLabel}
        disabled={changingTheme}
      >
        {isLight ? <IconMoon /> : <IconSun />}
      </button>
      <button className="icon-btn" onClick={onOpenSettings} title="Configurações">
        <IconGear />
      </button>
    </>
  )
}

export default function TitleBar({ expanded, assistant, onOpenSupport }: Props) {
  return (
    <header className="titlebar">
      <div className="title">
        <img className="title-logo" src={penguin} alt="" />
        {APP_NAME}
      </div>
      <div className="controls">
        {assistant && <ChatControls {...assistant} />}
        {onOpenSupport && (
          <button className="icon-btn" type="button" aria-label="Suporte" title="Suporte" onClick={onOpenSupport}>
            <IconSupport />
          </button>
        )}
        {(assistant || onOpenSupport) && <span className="sep" />}
        <button className="icon-btn" onClick={() => window.api.windowAction('minimize')} title="Minimizar">
          <IconMin />
        </button>
        <button
          className="icon-btn"
          onClick={() => window.api.windowAction('toggle-size')}
          title={expanded ? 'Diminuir' : 'Aumentar'}
        >
          {expanded ? <IconShrink /> : <IconExpand />}
        </button>
        <button className="icon-btn close" onClick={() => window.api.windowAction('close')} title="Fechar">
          <IconClose />
        </button>
      </div>
    </header>
  )
}
