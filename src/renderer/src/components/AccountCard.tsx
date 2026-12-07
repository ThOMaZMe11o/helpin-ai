import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { PROFILE_PHOTO_SIZE, type AuthAccount } from '@shared/types'
import { IconNew } from './Icons'

const MAX_FILE_BYTES = 10 * 1024 * 1024
const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp']

async function preparePhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  try {
    const side = Math.min(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = PROFILE_PHOTO_SIZE
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Não foi possível preparar a foto.')
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side,
      0, 0, PROFILE_PHOTO_SIZE, PROFILE_PHOTO_SIZE)
    return canvas.toDataURL('image/png')
  } finally {
    bitmap.close()
  }
}

interface Props {
  account: AuthAccount
  settingsPending: boolean
  onSignOut: () => void
}

export default function AccountCard({ account, settingsPending, onSignOut }: Props) {
  const [photo, setPhoto] = useState<string | null>(null)
  const [pending, setPending] = useState(true)
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const lifetime = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    void window.api.getProfilePhoto().then((saved) => {
      if (!controller.signal.aborted) setPhoto(saved)
    }).catch(() => {
      if (!controller.signal.aborted) setError('Não foi possível carregar a foto do perfil.')
    }).finally(() => {
      if (!controller.signal.aborted) setPending(false)
    })
    return () => controller.abort()
  }, [])

  const updatePhoto = async (file: File | null) => {
    const signal = lifetime.current?.signal
    if (!signal || signal.aborted) return
    setPending(true)
    setError('')
    try {
      const value = file ? await preparePhoto(file) : null
      if (signal.aborted) return
      const saved = await window.api.setProfilePhoto(value)
      if (!signal.aborted) setPhoto(saved)
    } catch {
      if (!signal.aborted) {
        setError(file ? 'Não foi possível salvar a foto. Tente outra imagem.' : 'Não foi possível remover a foto.')
      }
    } finally {
      if (!signal.aborted) setPending(false)
    }
  }

  const choosePhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    if (!PHOTO_TYPES.includes(file.type) || file.size > MAX_FILE_BYTES) {
      setError('Escolha uma imagem PNG, JPG ou WebP de até 10 MB.')
      return
    }
    void updatePhoto(file)
  }

  const photoAction = photo ? 'Trocar foto do perfil' : 'Adicionar foto ao perfil'
  const disabled = pending || settingsPending

  return (
    <div className="account-settings">
      <button
        type="button"
        className="account-avatar"
        aria-label={photoAction}
        title={photoAction}
        onClick={() => fileInput.current?.click()}
        disabled={disabled}
      >
        {photo ? <img src={photo} alt="" /> : <span aria-hidden="true">{account.email[0]?.toLocaleUpperCase('pt-BR')}</span>}
        <span className="account-avatar-action" aria-hidden="true"><IconNew /></span>
      </button>
      <input ref={fileInput} type="file" accept={PHOTO_TYPES.join(',')} onChange={choosePhoto} hidden />
      <div>
        <strong>Conta</strong>
        <p>{account.email}</p>
        {photo && <button className="link account-photo-remove" type="button" disabled={disabled} onClick={() => void updatePhoto(null)}>Remover foto</button>}
      </div>
      <button className="link account-sign-out" type="button" disabled={disabled} onClick={onSignOut}>Sair</button>
      {error && <p className="account-photo-error" role="alert">{error}</p>}
    </div>
  )
}
