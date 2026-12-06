import { useEffect, useRef, useState } from 'react'
import { AUDIO_MIME_TYPE, MAX_AUDIO_BYTES } from '@shared/types'

const RECORDING_TYPE = `${AUDIO_MIME_TYPE};codecs=opus`
const MAX_RECORDING_MS = 60_000

type Phase = 'idle' | 'opening' | 'recording' | 'transcribing'

interface Dictation {
  controller: AbortController
  stop?: () => void
}

async function recordAudio(signal: AbortSignal, onStart: (stop: () => void) => void): Promise<Blob> {
  if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder?.isTypeSupported(RECORDING_TYPE)) {
    throw new Error('A gravação de áudio não está disponível neste dispositivo.')
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  try {
    signal.throwIfAborted()
    const recorder = new MediaRecorder(stream, { mimeType: RECORDING_TYPE, audioBitsPerSecond: 32_000 })
    const chunks: Blob[] = []
    let timer: number | undefined
    const stop = () => {
      if (recorder.state !== 'inactive') recorder.stop()
    }

    try {
      return await new Promise<Blob>((resolve, reject) => {
        recorder.ondataavailable = (event) => chunks.push(event.data)
        recorder.onerror = () => reject(new Error('Não foi possível gravar o áudio.'))
        recorder.onstop = () => resolve(new Blob(chunks, { type: AUDIO_MIME_TYPE }))
        signal.addEventListener('abort', stop, { once: true })
        recorder.start()
        timer = window.setTimeout(stop, MAX_RECORDING_MS)
        onStart(stop)
      })
    } finally {
      window.clearTimeout(timer)
      signal.removeEventListener('abort', stop)
    }
  } finally {
    stream.getTracks().forEach((track) => track.stop())
  }
}

function dictationError(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return 'Permita o acesso ao microfone nas configurações do sistema.'
    if (error.name === 'NotFoundError') return 'Nenhum microfone foi encontrado.'
    if (error.name === 'NotReadableError') return 'O microfone está indisponível. Verifique sua conexão.'
  }
  return error instanceof Error ? error.message : 'Não foi possível transcrever o áudio.'
}

export function useDictation(enabled: boolean, onTranscript: (text: string) => void) {
  const active = useRef<Dictation | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState('')

  useEffect(() => {
    const cancel = () => {
      active.current?.controller.abort()
      active.current = null
    }
    const onVisibilityChange = () => {
      if (document.hidden && active.current) {
        cancel()
        setPhase('idle')
      }
    }

    if (!enabled) {
      setPhase('idle')
      setError('')
      return
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      cancel()
    }
  }, [enabled])

  const toggle = async () => {
    if (!enabled) return
    if (active.current) {
      active.current.stop?.()
      return
    }

    const recording: Dictation = { controller: new AbortController() }
    const { signal } = recording.controller
    active.current = recording
    setError('')
    setPhase('opening')

    try {
      const audio = await recordAudio(signal, (stop) => {
        recording.stop = stop
        setPhase('recording')
      })
      signal.throwIfAborted()
      recording.stop = undefined
      if (!audio.size) throw new Error('Áudio vazio. Tente gravar novamente.')
      if (audio.size > MAX_AUDIO_BYTES) throw new Error('Áudio muito grande. Tente uma gravação mais curta.')

      setPhase('transcribing')
      const data = await audio.arrayBuffer()
      signal.throwIfAborted()
      const result = await window.api.transcribe(data)
      signal.throwIfAborted()
      if (!result.ok) throw new Error(result.error)
      onTranscript(result.text)
    } catch (err) {
      if (!signal.aborted) setError(dictationError(err))
    } finally {
      if (active.current === recording) {
        active.current = null
        setPhase('idle')
      }
    }
  }

  return { phase, error, toggle }
}
