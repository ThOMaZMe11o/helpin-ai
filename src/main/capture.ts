import { desktopCapturer, screen, type BrowserWindow } from 'electron'
import { setTimeout as delay } from 'node:timers/promises'
import { abortable } from './abortable'

export interface CapturedImage {
  base64: string
  mimeType: 'image/jpeg'
}

const MAX_WIDTH = 1600
const JPEG_QUALITY = 80
const CAPTURE_TIMEOUT_MS = 3000

/**
 * Captura só o monitor onde a janela do helpin.ai está, reduzida e em JPEG
 * (menos tokens e envio mais rápido). Retorna null se falhar.
 */
export async function captureActiveDisplay(
  win: BrowserWindow,
  hiddenFromCapture: boolean,
  signal: AbortSignal
): Promise<CapturedImage | null> {
  // Se a janela não está protegida contra captura, esconde por um instante
  // para a IA não ver o próprio chat.
  const needsHide = !hiddenFromCapture && win.isVisible()
  const captureSignal = AbortSignal.any([signal, AbortSignal.timeout(CAPTURE_TIMEOUT_MS)])
  try {
    captureSignal.throwIfAborted()
    if (needsHide) {
      win.setOpacity(0)
      await delay(120, undefined, { signal: captureSignal })
    }
    const display = screen.getDisplayMatching(win.getBounds())
    const scale = Math.min(display.scaleFactor || 1, MAX_WIDTH / display.size.width)
    const sources = await abortable(captureSignal, () => desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: {
        width: Math.round(display.size.width * scale),
        height: Math.round(display.size.height * scale)
      }
    }))
    const source = sources.find((s) => s.display_id === String(display.id)) ?? sources[0]
    if (!source || source.thumbnail.isEmpty()) return null

    let img = source.thumbnail
    const { width } = img.getSize()
    if (width > MAX_WIDTH) img = img.resize({ width: MAX_WIDTH, quality: 'good' })

    return { base64: img.toJPEG(JPEG_QUALITY).toString('base64'), mimeType: 'image/jpeg' }
  } catch (err) {
    signal.throwIfAborted()
    console.error('[capture] falhou:', err)
    return null
  } finally {
    if (needsHide && !win.isDestroyed()) win.setOpacity(1)
  }
}
