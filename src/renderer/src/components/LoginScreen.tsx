import { useRef, useState, type FormEvent } from 'react'
import type { AuthAccount } from '@shared/types'
import penguin from '../assets/penguin.png'
import { IconEye, IconEyeOff } from './Icons'
import PasswordRecovery from './PasswordRecovery'

interface Props {
  onSignIn: (account: AuthAccount) => void
}

export default function LoginScreen({ onSignIn }: Props) {
  const [creatingAccount, setCreatingAccount] = useState(false)
  const [recovering, setRecovering] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [pending, setPending] = useState(false)
  const [feedback, setFeedback] = useState<{ error: boolean; message: string } | null>(null)
  const emailInput = useRef<HTMLInputElement>(null)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending) return

    setPending(true)
    setFeedback(null)
    try {
      const authenticate = creatingAccount ? window.api.signUp : window.api.signIn
      const result = await authenticate({ email, password })
      if (!result.ok) {
        setFeedback({ error: true, message: result.error })
      } else if (result.account) {
        onSignIn(result.account)
      } else {
        setCreatingAccount(false)
        setPassword('')
        setShowPassword(false)
        setFeedback({ error: false, message: 'Confira seu e-mail para confirmar a conta e depois entre no app.' })
        emailInput.current?.focus()
      }
    } catch {
      setFeedback({ error: true, message: 'Não foi possível entrar agora. Tente novamente.' })
    } finally {
      setPending(false)
    }
  }

  const toggleMode = () => {
    setCreatingAccount(!creatingAccount)
    setPassword('')
    setShowPassword(false)
    setFeedback(null)
    emailInput.current?.focus()
  }

  const title = creatingAccount ? 'Criar conta' : 'Entrar no helpin.ai'
  const visibilityLabel = showPassword ? 'Ocultar senha' : 'Mostrar senha'

  if (recovering) {
    return <PasswordRecovery initialEmail={email} onReturn={(recoveryEmail, changed) => {
      setEmail(recoveryEmail)
      setRecovering(false)
      setFeedback(changed ? { error: false, message: 'Senha atualizada. Entre com sua nova senha.' } : null)
    }} />
  }

  return (
    <main className="login" aria-labelledby="login-title">
      <div className="login-content">
        <div className="login-intro">
          <div className="login-mark"><img src={penguin} alt="" width="48" height="48" /></div>
          <h1 id="login-title">{title}</h1>
          <p>{creatingAccount ? 'Use seu e-mail e escolha uma senha.' : 'Acesse sua conta para usar o assistente de tela.'}</p>
        </div>

        <form className="login-form" onSubmit={submit} aria-busy={pending}>
          <label htmlFor="login-email">E-mail</label>
          <input
            id="login-email"
            ref={emailInput}
            type="email"
            autoComplete="username"
            placeholder="voce@exemplo.com"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            readOnly={pending}
          />

          <label htmlFor="login-password">Senha</label>
          <div className="login-password">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={creatingAccount ? 'new-password' : 'current-password'}
              required
              minLength={creatingAccount ? 8 : undefined}
              maxLength={256}
              aria-describedby={creatingAccount ? 'login-password-help' : undefined}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              readOnly={pending}
            />
            <button type="button" className="icon-btn" title={visibilityLabel} aria-label={visibilityLabel} onClick={() => setShowPassword(!showPassword)}>
              {showPassword ? <IconEyeOff /> : <IconEye />}
            </button>
          </div>
          {creatingAccount && <small id="login-password-help">Use pelo menos 8 caracteres.</small>}
          {!creatingAccount && (
            <button type="button" className="link login-forgot" disabled={pending} onClick={() => {
              setPassword('')
              setShowPassword(false)
              setFeedback(null)
              setRecovering(true)
            }}>Esqueci minha senha</button>
          )}

          {feedback && <p className={feedback.error ? 'bad' : 'ok'} role={feedback.error ? 'alert' : 'status'}>{feedback.message}</p>}

          <button className="primary" type="submit" disabled={pending}>
            {pending ? 'Aguarde…' : creatingAccount ? 'Criar conta' : 'Entrar'}
          </button>
        </form>

        <p className="login-switch">
          {creatingAccount ? 'Já tem uma conta?' : 'Ainda não tem uma conta?'}{' '}
          <button type="button" className="link" onClick={toggleMode} disabled={pending}>
            {creatingAccount ? 'Entrar' : 'Criar conta'}
          </button>
        </p>
      </div>
    </main>
  )
}
