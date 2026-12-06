import { desktopCapturer, screen, type BrowserWindow } from 'electron'

export interface CapturedImage {
  base64: string
  mimeType: 'image/jpeg'
}

const MAX_WIDTH = 1600
const JPEG_QUALITY = 80

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Captura só o monitor onde a janela do helpin.ai está, reduzida e em JPEG
 * (menos tokens e envio mais rápido). Retorna null se falhar.
 */
export async function captureActiveDisplay(
  win: BrowserWindow,
  hiddenFromCapture: boolean
): Promise<CapturedImage | null> {
  // Se a janela não está protegida contra captura, esconde por um instante
  // para a IA não ver o próprio chat.
  const needsHide = !hiddenFromCapture && win.isVisible()
  if (needsHide) {
    win.setOpacity(0)
    await sleep(120)
  }

  try {
    const display = screen.getDisplayMatching(win.getBounds())
    const scale = display.scaleFactor || 1
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: {
        width: Math.round(display.size.width * scale),
        height: Math.round(display.size.height * scale)
      }
    })
    const source = sources.find((s) => s.display_id === String(display.id)) ?? sources[0]
    if (!source || source.thumbnail.isEmpty()) return null

    let img = source.thumbnail
    const { width } = img.getSize()
    if (width > MAX_WIDTH) img = img.resize({ width: MAX_WIDTH, quality: 'good' })

    return { base64: img.toJPEG(JPEG_QUALITY).toString('base64'), mimeType: 'image/jpeg' }
  } catch (err) {
    console.error('[capture] falhou:', err)
    return null
  } finally {
    if (needsHide) win.setOpacity(1)
  }
}
