import { useCallback, useEffect, useImperativeHandle, useRef, useState, type ChangeEvent, type Ref } from 'react'
import {
  MAX_CHAT_ATTACHMENTS, MAX_CHAT_ATTACHMENT_BYTES, chatAttachmentAccept, chatAttachmentError, chatAttachmentType,
  type AttachmentKind, type ChatAttachment
} from '@shared/attachments'
import { useDictation } from '../useDictation'
import { IconClose, IconDocument, IconImage, IconMic, IconPaperclip, IconScreen, IconScreenOff, IconSend, IconStop } from './Icons'

export interface ComposerHandle {
  dictate: () => void
  attach: (kind?: AttachmentKind) => void
}

interface DraftAttachment {
  id: number
  file: File
  kind: AttachmentKind
}

function DraftFile({ item, disabled, onRemove }: { item: DraftAttachment; disabled: boolean; onRemove: () => void }) {
  const [preview, setPreview] = useState<string>()

  useEffect(() => {
    if (item.kind !== 'image') return
    const url = URL.createObjectURL(item.file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [item])

  return (
    <li className="draft-attachment">
      {preview ? (
        <img className="attachment-preview" src={preview} alt="" onError={() => setPreview(undefined)} />
      ) : item.kind === 'image' ? <IconImage /> : <IconDocument />}
      <span className="attachment-name" title={item.file.name}>{item.file.name}</span>
      <button className="icon-btn" type="button" aria-label={`Remover ${item.file.name}`}
        disabled={disabled} onClick={onRemove}><IconClose /></button>
    </li>
  )
}

interface Props {
  ref: Ref<ComposerHandle>
  busy: boolean
  screenOn: boolean
  voiceInput: boolean
  onToggleScreen: () => void
  onSend: (text: string, attachments: ChatAttachment[]) => boolean
  onStop: () => void
}

const DICTATION_STATUS = {
  idle: '',
  opening: 'Abrindo o microfone…',
  recording: 'Gravando… Clique no botão de parar para transcrever.',
  transcribing: 'Transcrevendo o áudio…'
}

export default function Composer({ ref, busy, screenOn, voiceInput, onToggleScreen, onSend, onStop }: Props) {
  const [text, setText] = useState('')
  const [files, setFiles] = useState<DraftAttachment[]>([])
  const [attachmentError, setAttachmentError] = useState('')
  const [readingFiles, setReadingFiles] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const pickerRef = useRef<HTMLInputElement>(null)
  const nextFileId = useRef(0)
  const reading = useRef(false)
  const mounted = useRef(false)
  const dictation = useDictation(voiceInput, (transcript) => {
    setText((draft) => [draft.trimEnd(), transcript].filter(Boolean).join(' '))
    inputRef.current?.focus()
  })

  const attach = useCallback((kind?: AttachmentKind) => {
    const picker = pickerRef.current
    if (!picker || reading.current) return
    picker.accept = chatAttachmentAccept(kind)
    picker.click()
  }, [])

  useImperativeHandle(ref, () => ({ dictate: dictation.toggle, attach }), [attach, dictation.toggle])
  const recording = dictation.phase === 'recording'
  const canSend = !readingFiles && dictation.phase === 'idle' && Boolean(text.trim())
  const micLabel = recording ? 'Parar e transcrever' : 'Gravar áudio'
  const voiceMessage = dictation.error || DICTATION_STATUS[dictation.phase]

  useEffect(() => window.api.onFocusInput(() => inputRef.current?.focus()), [])
  useEffect(() => {
    mounted.current = true
    inputRef.current?.focus()
    return () => { mounted.current = false }
  }, [])

  const addFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ''
    if (!selected.length || reading.current) return

    const next = [...files]
    let total = next.reduce((bytes, item) => bytes + item.file.size, 0)
    let error = ''
    for (const file of selected) {
      const type = chatAttachmentType(file.name)
      const invalid = chatAttachmentError(file.name, file.size)
      if (!type || invalid) {
        error ||= invalid ?? 'Formato de anexo inválido.'
        continue
      }
      if (next.length >= MAX_CHAT_ATTACHMENTS) {
        error ||= `Você pode anexar até ${MAX_CHAT_ATTACHMENTS} arquivos por pergunta.`
        break
      }
      if (total + file.size > MAX_CHAT_ATTACHMENT_BYTES) {
        error ||= 'Os anexos podem somar até 10 MB por pergunta.'
        continue
      }
      total += file.size
      next.push({ id: nextFileId.current++, file, kind: type.kind })
    }
    setFiles(next)
    setAttachmentError(error)
    inputRef.current?.focus()
  }

  const submit = async () => {
    if (!canSend || busy || reading.current) return
    const question = text.trim()
    if (!files.length) {
      if (onSend(question, [])) setText('')
      return
    }

    reading.current = true
    setReadingFiles(true)
    setAttachmentError('')
    try {
      const attachments = await Promise.all(files.map(async ({ file }) => ({
        name: file.name,
        data: await file.arrayBuffer()
      })))
      if (mounted.current && onSend(question, attachments)) {
        setText('')
        setFiles([])
      }
    } catch {
      if (mounted.current) setAttachmentError('Não foi possível ler um dos anexos. Selecione o arquivo novamente.')
    } finally {
      reading.current = false
      if (mounted.current) setReadingFiles(false)
    }
  }

  return (
    <>
      {voiceInput && voiceMessage && (
        <p className={`voice-status${dictation.error ? ' bad' : ''}`} role={dictation.error ? 'alert' : 'status'}>
          {voiceMessage}
        </p>
      )}
      <div className="composer">
        <input ref={pickerRef} type="file" multiple hidden onChange={addFiles} />
        {files.length > 0 && (
          <ul className="draft-attachments" aria-label="Anexos da pergunta">
            {files.map((item) => (
              <DraftFile key={item.id} item={item} disabled={readingFiles} onRemove={() => {
                setFiles((current) => current.filter(({ id }) => id !== item.id))
                setAttachmentError('')
              }} />
            ))}
          </ul>
        )}
        {attachmentError && <p className="attachment-error" role="alert">{attachmentError}</p>}
        {readingFiles && <p className="attachment-status" role="status">Lendo anexos…</p>}
        <span className="visually-hidden" id="composer-screen-status" role="status">
          {screenOn ? 'A tela será enviada com a pergunta.' : 'Envio de tela pausado.'}
        </span>
        <textarea
          ref={inputRef}
          value={text}
          rows={1}
          readOnly={readingFiles}
          aria-label="Pergunta"
          aria-describedby="composer-screen-status"
          placeholder="Escreva um prompt aqui…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void submit()
            }
          }}
        />
        <div className="composer-toolbar">
          <button
            type="button"
            className={`icon-btn voice${recording ? ' stop' : ''}`}
            aria-label={micLabel}
            title={micLabel}
            disabled={readingFiles || !voiceInput || dictation.phase === 'opening' || dictation.phase === 'transcribing'}
            onClick={dictation.toggle}
          >
            {recording ? <IconStop /> : <IconMic />}
          </button>
          <button className="icon-btn" type="button" aria-label="Anexar arquivo" title="Anexar arquivo"
            disabled={readingFiles} onClick={() => attach()}><IconPaperclip /></button>
          <div className="composer-toolbar-end">
            <button className="icon-btn composer-screen" type="button" aria-label="Enviar a tela com a pergunta"
              aria-pressed={screenOn} title={screenOn ? 'Pausar envio de tela' : 'Retomar envio de tela'} onClick={onToggleScreen}>
              {screenOn ? <IconScreen /> : <IconScreenOff />}
              <span>{screenOn ? 'Tela ativa' : 'Tela pausada'}</span>
            </button>
            {busy ? (
              <button className="icon-btn send stop" type="button" onClick={onStop} aria-label="Parar" title="Parar"><IconStop /></button>
            ) : (
              <button className="icon-btn send" type="button" onClick={() => void submit()} disabled={!canSend}
                aria-label="Enviar" title="Enviar (Enter)"><IconSend /></button>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
