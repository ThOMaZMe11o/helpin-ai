import { useState, type FormEvent } from 'react'
import penguin from '../assets/penguin.png'
import { IconEye, IconEyeOff } from './Icons'

type Step = 'email' | 'code' | 'password'

const TITLES: Record<Step, string> = {
  email: 'Recuperar senha',
  code: 'Digite seu código',
  password: 'Escolha uma nova senha'
}

const ACTIONS: Record<Step, string> = {
  email: 'Enviar código',
  code: 'Verificar código',
  password: 'Salvar nova senha'
}

interface Props {
  initialEmail: string
  onReturn: (email: string, changed: boolean) => void
}

interface PasswordFieldProps {
  id: string
  label: string
  visibilityName: string
  value: string
  readOnly: boolean
  onChange: (value: string) => void
}

function PasswordField({ id, label, visibilityName, value, readOnly, onChange }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false)
  const visibilityLabel = `${visible ? 'Ocultar' : 'Mostrar'} ${visibilityName}`

  return (
    <>
      <label htmlFor={id}>{label}</label>
      <div className="login-password">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={256}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          readOnly={readOnly}
        />
        <button
          type="button"
          className="icon-btn"
          title={visibilityLabel}
          aria-label={visibilityLabel}
          disabled={readOnly}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <IconEyeOff /> : <IconEye />}
        </button>
      </div>
    </>
  )
}

export default function PasswordRecovery({ initialEmail, onReturn }: Props) {
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState(initialEmail)
  const [token, setToken] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending) return
    if (step === 'password' && password !== confirmation) {
      setError('As senhas precisam ser iguais.')
      return
    }

    setPending(true)
    setError('')
    try {
      if (step === 'email') {
        const result = await window.api.sendPasswordReset(email)
        if (result.ok) setStep('code')
        else setError(result.error)
      } else if (step === 'code') {
        const result = await window.api.verifyRecoveryCode(email, token)
        if (result.ok) {
          setToken('')
          setStep('password')
        } else setError(result.error)
      } else {
        const result = await window.api.resetPassword(password)
        if (result.ok) onReturn(email, true)
        else setError(result.error)
      }
    } catch {
      setError('Não foi possível continuar. Tente novamente.')
    } finally {
      setPending(false)
    }
  }

  const restart = async (returnToLogin: boolean) => {
    setPending(true)
    setError('')
    try {
      const result = await window.api.cancelPasswordReset()
      if (!result.ok) {
        setError(result.error)
        return
      }
      if (returnToLogin) onReturn(email, false)
      else {
        setToken('')
        setPassword('')
        setConfirmation('')
        setStep('email')
      }
    } catch {
      setError('Não foi possível voltar agora. Tente novamente.')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="login" aria-labelledby="recovery-title">
      <div className="login-content">
        <div className="login-intro">
          <div className="login-mark"><img src={penguin} alt="" width="48" height="48" /></div>
          <h1 id="recovery-title">{TITLES[step]}</h1>
          <p>{step === 'email'
            ? 'Informe o e-mail da sua conta para receber um código.'
            : step === 'code'
              ? 'Se houver uma conta com esse e-mail, você receberá um código de recuperação.'
              : 'Use pelo menos 8 caracteres.'}</p>
        </div>

        <form className="login-form" onSubmit={submit} aria-busy={pending} key={step}>
          {step === 'email' && (
            <>
              <label htmlFor="recovery-email">E-mail</label>
              <input id="recovery-email" type="email" autoComplete="username" required maxLength={254}
                value={email} onChange={(event) => setEmail(event.target.value)} readOnly={pending} />
            </>
          )}
          {step === 'code' && (
            <>
              <label htmlFor="recovery-code">Código de recuperação</label>
              <input id="recovery-code" type="text" inputMode="numeric" autoComplete="one-time-code"
                pattern="[0-9]{6,10}" required maxLength={10} value={token}
                onChange={(event) => setToken(event.target.value.replace(/\D/g, ''))} readOnly={pending} />
            </>
          )}
          {step === 'password' && (
            <>
              <PasswordField id="recovery-password" label="Nova senha" visibilityName="nova senha"
                value={password} readOnly={pending} onChange={setPassword} />
              <PasswordField id="recovery-confirmation" label="Confirme a nova senha" visibilityName="confirmação da senha"
                value={confirmation} readOnly={pending} onChange={setConfirmation} />
            </>
          )}
          {error && <p className="bad" role="alert">{error}</p>}
          <button className="primary" type="submit" disabled={pending}>{pending ? 'Aguarde…' : ACTIONS[step]}</button>
        </form>

        <div className="login-switch recovery-links">
          <button className="link" type="button" disabled={pending} onClick={() => void restart(true)}>Voltar para entrar</button>
          {step !== 'email' && (
            <button className="link" type="button" disabled={pending} onClick={() => void restart(false)}>Solicitar outro código</button>
          )}
        </div>
      </div>
    </main>
  )
}
