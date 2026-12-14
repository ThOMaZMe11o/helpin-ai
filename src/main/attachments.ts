import {
  MAX_CHAT_ATTACHMENTS,
  MAX_CHAT_ATTACHMENT_BYTES,
  chatAttachmentError,
  chatAttachmentType,
  type ChatAttachment
} from '@shared/attachments'

export type PreparedAttachment =
  | { name: string; kind: 'text'; text: string }
  | { name: string; kind: 'image' | 'pdf'; mimeType: string; base64: string }

const PNG_HEADER = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
const JPEG_HEADER = Buffer.from([255, 216, 255])

function hasFileSignature(bytes: Buffer, mimeType: string): boolean {
  switch (mimeType) {
    case 'image/png': return bytes.subarray(0, 8).equals(PNG_HEADER)
    case 'image/jpeg': return bytes.subarray(0, 3).equals(JPEG_HEADER)
    case 'image/webp': return bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP'
    case 'application/pdf': return bytes.subarray(0, 1024).includes('%PDF-')
    default: return false
  }
}

function readText(bytes: Buffer, name: string): string {
  const bom = bytes.length >= 2 ? bytes.readUInt16BE(0) : 0
  const encoding = bom === 0xfffe ? 'utf-16le' : bom === 0xfeff ? 'utf-16be' : 'utf-8'
  let text: string
  try {
    text = new TextDecoder(encoding, { fatal: true }).decode(bytes)
  } catch {
    throw new Error(`“${name}” não pôde ser lido como texto. Salve-o em UTF-8 e tente novamente.`)
  }
  if (!text.trim() || text.includes('\0')) throw new Error(`“${name}” não contém texto legível.`)
  return text
}

export function prepareAttachments(value: unknown): PreparedAttachment[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > MAX_CHAT_ATTACHMENTS) {
    throw new Error(`Você pode enviar até ${MAX_CHAT_ATTACHMENTS} anexos por pergunta.`)
  }

  let total = 0
  return Array.from(value, (item: unknown) => {
    const { name, data } = (item ?? {}) as Partial<ChatAttachment>
    if (typeof name !== 'string' || !name || name.length > 255 ||
        /[\\/\u0000-\u001f]/.test(name) || !(data instanceof ArrayBuffer)) {
      throw new Error('Anexo inválido. Selecione o arquivo novamente.')
    }
    total += data.byteLength
    if (total > MAX_CHAT_ATTACHMENT_BYTES) throw new Error('Os anexos podem somar até 10 MB por pergunta.')
    const type = chatAttachmentType(name)
    const error = chatAttachmentError(name, data.byteLength)
    if (error || !type) throw new Error(error ?? 'Formato de anexo inválido.')

    const bytes = Buffer.from(data)
    if (type.mimeType.startsWith('text/')) return { name, kind: 'text', text: readText(bytes, name) }
    if (!hasFileSignature(bytes, type.mimeType)) {
      throw new Error(`O conteúdo de “${name}” não corresponde ao formato do arquivo.`)
    }

    return {
      name,
      kind: type.kind === 'image' ? 'image' : 'pdf',
      mimeType: type.mimeType,
      base64: bytes.toString('base64')
    }
  })
}
