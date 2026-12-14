import type { Role } from '@shared/types'

export interface HistoryItem {
  role: Role
  text: string
  screenSent: boolean
  attachmentNames?: string[]
}

/** Quando o prompt passa disso (tokens reais informados pela API), compacta. */
export const COMPACT_THRESHOLD_TOKENS = 25_000
/** Quantas mensagens recentes continuam completas após compactar. */
export const KEEP_RECENT = 6
/** Segurança extra caso a API não informe os tokens. */
export const MAX_ITEMS_WITHOUT_USAGE = 60

/**
 * Histórico só de texto. Capturas e arquivos não são guardados; os nomes dos anexos permanecem.
 * Cresce sempre no fim, o que mantém o começo do prompt estável e deixa o
 * cache automático do Gemini funcionar.
 */
export class History {
  items: HistoryItem[] = []
  summary = ''
  lastPromptTokens = 0

  clear(): void {
    this.items = []
    this.summary = ''
    this.lastPromptTokens = 0
  }

  push(item: HistoryItem): void {
    this.items.push(item)
  }

  needsCompaction(): boolean {
    if (this.items.length <= KEEP_RECENT + 1) return false
    return (
      this.lastPromptTokens > COMPACT_THRESHOLD_TOKENS ||
      this.items.length > MAX_ITEMS_WITHOUT_USAGE
    )
  }

  /** Índice de corte: tudo antes vira resumo; o resto fica. Começa sempre numa fala do usuário. */
  cutIndex(): number {
    let cut = this.items.length - KEEP_RECENT
    if (cut < 1) return 0
    while (cut < this.items.length && this.items[cut].role !== 'user') cut++
    return cut >= this.items.length ? 0 : cut
  }

  /** Texto de uma mensagem como o modelo a vê (com a marca de que havia print). */
  static render(item: HistoryItem): string {
    const context = [item.text]
    if (item.screenSent) context.push('(um print da tela foi enviado com esta pergunta)')
    if (item.attachmentNames?.length) context.push(`(anexos enviados: ${item.attachmentNames.join(', ')})`)
    return context.join('\n\n')
  }
}
