import { app, BrowserWindow, Menu, nativeTheme, screen, shell } from 'electron'
import { randomUUID } from 'node:crypto'
import { join } from 'path'
import { APP_NAME, IPC, type Settings, type Theme } from '@shared/types'
import appIcon from './assets/logotype.png?asset'
import windowsIcon from './assets/logotype.ico?asset'

const COMPACT = { width: 420, height: 680 }
const LARGE = { width: 820, height: 820 }
const MARGIN = 16
const WINDOW_BACKGROUND = { light: '#f4f6fb', dark: '#14161a' }

export function isAbacatePayUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.port && !url.username && !url.password &&
      ['app.abacatepay.com', 'pay.abacatepay.com', 'portal.abacatepay.com'].includes(url.hostname)
  } catch {
    return false
  }
}

export class AppWindow {
  readonly win: BrowserWindow
  private expanded = false
  private checkout: BrowserWindow | null = null

  constructor({ hideFromCapture, theme }: Pick<Settings, 'hideFromCapture' | 'theme'>) {
    nativeTheme.themeSource = theme
    const area = screen.getPrimaryDisplay().workArea
    const isWindowsDev = process.platform === 'win32' && !app.isPackaged
    this.win = new BrowserWindow({
      ...COMPACT,
      x: area.x + area.width - COMPACT.width - MARGIN,
      y: area.y + area.height - COMPACT.height - MARGIN,
      minWidth: 340,
      minHeight: 420,
      frame: false,
      backgroundColor: WINDOW_BACKGROUND[theme],
      show: false,
      alwaysOnTop: true,
      title: APP_NAME,
      icon: isWindowsDev ? windowsIcon : appIcon,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })

    if (isWindowsDev) {
      this.win.setAppDetails({ appId: 'ai.help.app.dev', appIconPath: windowsIcon })
    }

    // Fica acima de tudo, inclusive de apps em tela cheia.
    this.win.setAlwaysOnTop(true, 'screen-saver')
    this.win.setContentProtection(hideFromCapture)

    // Links externos abrem no navegador padrão; a janela nunca navega para fora.
    this.win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
      return { action: 'deny' }
    })
    this.win.webContents.on('will-navigate', (e, url) => {
      if (url !== this.win.webContents.getURL()) e.preventDefault()
    })

    this.win.once('ready-to-show', () => this.win.show())

    const devUrl = process.env['ELECTRON_RENDERER_URL']
    if (devUrl) void this.win.loadURL(devUrl)
    else void this.win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  setHideFromCapture(value: boolean): void {
    this.win.setContentProtection(value)
  }

  setTheme(theme: Theme): void {
    if (nativeTheme.themeSource === theme) return
    nativeTheme.themeSource = theme
    this.win.setBackgroundColor(WINDOW_BACKGROUND[theme])
  }

  async openCheckout(url: string, hideFromCapture: boolean): Promise<void> {
    if (!isAbacatePayUrl(url)) throw new Error('Endereço de pagamento inválido.')
    if (this.checkout && !this.checkout.isDestroyed()) {
      this.checkout.show()
      this.checkout.focus()
      return
    }

    const area = screen.getDisplayMatching(this.win.getBounds()).workAreaSize
    const checkout = new BrowserWindow({
      parent: this.win,
      modal: true,
      show: false,
      width: Math.min(area.width, 890),
      height: Math.min(area.height, 750),
      title: 'Pagamento · AbacatePay',
      icon: process.platform === 'win32' ? windowsIcon : appIcon,
      webPreferences: {
        partition: `abacatepay-${randomUUID()}`,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        devTools: false
      }
    })
    this.checkout = checkout
    checkout.setContentProtection(hideFromCapture)
    checkout.setMenu(Menu.buildFromTemplate([
      { label: 'Pagamento', submenu: [
        { label: 'Abrir no navegador', click: () => {
          void shell.openExternal(url).then(() => { if (!checkout.isDestroyed()) checkout.close() }).catch(() => {})
        } },
        { role: 'close', label: 'Fechar' }
      ] }
    ]))

    const contents = checkout.webContents
    contents.session.setPermissionCheckHandler(() => false)
    contents.session.setPermissionRequestHandler((_contents, _permission, allow) => allow(false))
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
    contents.on('will-navigate', (event) => { if (!isAbacatePayUrl(event.url)) event.preventDefault() })
    contents.on('will-redirect', (event) => {
      if (event.isMainFrame && !isAbacatePayUrl(event.url)) event.preventDefault()
    })
    contents.on('will-prevent-unload', (event) => event.preventDefault())
    checkout.on('page-title-updated', (event) => event.preventDefault())
    checkout.once('ready-to-show', () => checkout.show())
    checkout.once('closed', () => { this.checkout = null })

    try {
      await checkout.loadURL(url)
    } catch (error) {
      if (checkout.isDestroyed()) return
      checkout.destroy()
      throw error
    }
  }

  closeCheckout(): void {
    if (this.checkout && !this.checkout.isDestroyed()) this.checkout.destroy()
  }

  /** Alterna entre o tamanho compacto e o grande (botão "aumentar/diminuir"). */
  toggleSize(): void {
    this.expanded = !this.expanded
    const target = this.expanded ? LARGE : COMPACT
    const b = this.win.getBounds()
    const area = screen.getDisplayMatching(b).workArea
    // Mantém o canto inferior direito no lugar e garante que cabe na tela.
    const width = Math.min(target.width, area.width)
    const height = Math.min(target.height, area.height)
    const x = Math.max(area.x, Math.min(b.x + b.width - width, area.x + area.width - width))
    const y = Math.max(area.y, Math.min(b.y + b.height - height, area.y + area.height - height))
    this.win.setBounds({ x, y, width, height }, true)
    this.win.webContents.send(IPC.windowState, { expanded: this.expanded })
  }

  /** Atalho global: mostra/foca a janela, ou esconde se já está em foco. */
  toggleVisibility(): void {
    const w = this.win
    if (w.isVisible() && w.isFocused() && !w.isMinimized()) {
      w.hide()
      return
    }
    if (w.isMinimized()) w.restore()
    w.show()
    w.focus()
    w.webContents.send(IPC.focusInput)
  }
}
