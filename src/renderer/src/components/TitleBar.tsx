import type { Settings } from '@shared/types'
import { SHORTCUTS } from '@shared/types'
import {
  IconClose,
  IconExpand,
  IconGear,
  IconMin,
  IconNew,
  IconScreen,
  IconScreenOff,
  IconShrink
} from './Icons'

interface Props {
  settings: Settings
  expanded: boolean
  onToggleScreen: () => void
  onNewSession: () => void
  onOpenSettings: () => void
}

const pretty = (s: string) => s.replace('CommandOrControl', 'Ctrl')

export default function TitleBar({
  settings,
  expanded,
  onToggleScreen,
  onNewSession,
  onOpenSettings
}: Props) {
  const screenOn = settings.sendScreen
  return (
    <header className="titlebar">
      <div className="title">
        <span className="dot" />
        help.ai
      </div>
      <div className="controls">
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
        <button className="icon-btn" onClick={onOpenSettings} title="Configurações">
          <IconGear />
        </button>
        <span className="sep" />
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
