import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { DISPLAY_NAME_MAX_LENGTH, PLAN_LABELS, PROFILE_PHOTO_SIZE, type AuthAccount } from '@shared/types'
import { IconEdit } from './Icons'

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
  onOpenPlans: () => void
}

export default function AccountCard({ account, settingsPending, onSignOut, onOpenPlans }: Props) {
  const [photo, setPhoto] = useState<string | null>(null)
  const [draftName, setDraftName] = useState<string | null>(null)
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

  const saveName = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (draftName === null || pending || settingsPending) return
    const signal = lifetime.current?.signal
    if (!signal || signal.aborted) return
    setPending(true)
    setError('')
    try {
      const result = await window.api.updateDisplayName(draftName)
      if (signal.aborted) return
      if (result.ok) setDraftName(null)
      else setError(result.error)
    } catch {
      if (!signal.aborted) setError('Não foi possível salvar seu nome.')
    } finally {
      if (!signal.aborted) setPending(false)
    }
  }

  const photoAction = photo ? 'Trocar foto do perfil' : 'Adicionar foto ao perfil'
  const disabled = pending || settingsPending

  return (
    <section className="account-settings" aria-label="Conta">
      <button
        type="button"
        className="account-avatar"
        aria-label={photoAction}
        title={photoAction}
        onClick={() => fileInput.current?.click()}
        disabled={disabled}
      >
        {photo ? <img src={photo} alt="" /> : (
          <span aria-hidden="true">{Array.from(account.displayName || account.email)[0]?.toLocaleUpperCase('pt-BR')}</span>
        )}
        <span className="account-avatar-action" aria-hidden="true"><IconEdit /></span>
      </button>
      <input ref={fileInput} type="file" accept={PHOTO_TYPES.join(',')} onChange={choosePhoto} hidden />
      <div className="account-identity">
        {draftName === null ? (
          <div className="account-name">
            <strong>{account.displayName || 'Seu perfil'}</strong>
            <button className="icon-btn" type="button" aria-label="Editar nome" title="Editar nome" disabled={disabled}
              onClick={() => { setError(''); setDraftName(account.displayName) }}><IconEdit /></button>
          </div>
        ) : (
          <form className="account-name-form" onSubmit={saveName}>
            <input type="text" aria-label="Nome de exibição" placeholder="Seu nome" autoComplete="nickname" autoFocus
              maxLength={DISPLAY_NAME_MAX_LENGTH} value={draftName}
              onChange={(event) => setDraftName(event.target.value)} readOnly={disabled} />
            <button className="primary" type="submit" disabled={disabled}>Salvar nome</button>
            <button className="link" type="button" disabled={disabled}
              onClick={() => { setError(''); setDraftName(null) }}>Cancelar</button>
          </form>
        )}
        <p className="account-email">{account.email}</p>
        {photo && <button className="link account-photo-remove" type="button" disabled={disabled} onClick={() => void updatePhoto(null)}>Remover foto</button>}
      </div>
      <button className="link account-sign-out" type="button" disabled={disabled} onClick={onSignOut}>Sair</button>
      <div className="account-plan">
        <div><span>Plano atual</span><strong>{PLAN_LABELS[account.plan]}</strong></div>
        <button className="link" type="button" onClick={onOpenPlans} disabled={settingsPending}>Ver planos</button>
      </div>
      {error && <p className="account-error" role="alert">{error}</p>}
    </section>
  )
}
