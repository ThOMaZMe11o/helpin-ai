const MIB = 1024 * 1024

export const MAX_CHAT_ATTACHMENTS = 4
export const MAX_CHAT_ATTACHMENT_BYTES = 10 * MIB
const MAX_TEXT_ATTACHMENT_BYTES = 256 * 1024

export type AttachmentKind = 'image' | 'document'

export interface AttachmentInfo {
  name: string
  kind: AttachmentKind
}

export interface ChatAttachment {
  name: string
  data: ArrayBuffer
}

const IMAGE_TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp'
} as const

const DOCUMENT_TYPES = {
  pdf: 'application/pdf',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv'
} as const

export function chatAttachmentType(name: string): { kind: AttachmentKind; mimeType: string } | undefined {
  const extension = name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase()
  if (!extension) return
  if (Object.hasOwn(IMAGE_TYPES, extension)) {
    return { kind: 'image', mimeType: IMAGE_TYPES[extension as keyof typeof IMAGE_TYPES] }
  }
  if (Object.hasOwn(DOCUMENT_TYPES, extension)) {
    return { kind: 'document', mimeType: DOCUMENT_TYPES[extension as keyof typeof DOCUMENT_TYPES] }
  }
}

export function chatAttachmentAccept(kind?: AttachmentKind): string {
  const images = kind !== 'document' ? Object.keys(IMAGE_TYPES) : []
  const documents = kind !== 'image' ? Object.keys(DOCUMENT_TYPES) : []
  return [...images, ...documents].map((extension) => '.' + extension).join(',')
}

export function chatAttachmentError(name: string, bytes: number): string | undefined {
  const type = chatAttachmentType(name)
  if (!type) return 'Selecione uma imagem PNG, JPG ou WebP, ou um documento PDF, TXT, MD ou CSV.'
  if (!Number.isSafeInteger(bytes) || bytes <= 0) return 'Este arquivo está vazio.'
  if (type.mimeType.startsWith('text/') && bytes > MAX_TEXT_ATTACHMENT_BYTES) {
    return 'Arquivos de texto podem ter até 256 KB.'
  }
  if (bytes > MAX_CHAT_ATTACHMENT_BYTES) return 'Os anexos podem somar até 10 MB por pergunta.'
}
