import logo from '../src/main/assets/logotype.png'
import favicon from '../src/renderer/src/assets/penguin.png'
import './styles.css'

export const MICROSOFT_STORE_URL = 'https://apps.microsoft.com/detail/9MVZ1FG03CF7'

function Brand({ href }) {
  return (
    <a className="brand" href={href} aria-label="helpin.ai, início">
      <img src={logo} alt="" width="34" height="34" />
      <span>helpin.ai</span>
    </a>
  )
}

export default function SiteLayout({ children, page }) {
  const onPlansPage = page === 'plans'
  const onDocumentationPage = page === 'documentation'
  const home = page ? '../' : ''
  const plans = onPlansPage ? './' : `${home || './'}planos/`
  const docs = onDocumentationPage ? './' : `${home || './'}documentacao/`

  return (
    <>
      <link rel="icon" type="image/png" href={favicon} />
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <header className="site-header" id="inicio">
        <div className="container navigation">
          <Brand href={`${home}#inicio`} />
          <nav aria-label="Navegação principal">
            <a href={`${home}#app-desktop`}>App desktop</a>
            <a href={`${home}#recursos`}>Recursos</a>
            <a href={plans} aria-current={onPlansPage ? 'page' : undefined}>Planos</a>
            <a href={`${home}#como-funciona`}>Instalação</a>
            <a href={docs} aria-current={onDocumentationPage ? 'page' : undefined}>Documentação</a>
          </nav>
          <a className="button button-header" href={MICROSOFT_STORE_URL}>Baixar</a>
        </div>
      </header>

      {children}

      <footer className="container site-footer">
        <div className="footer-brand">
          <Brand href={`${home}#inicio`} />
          <p>Assistente de IA para Windows.</p>
        </div>
        <nav aria-label="Produto">
          <h2>Produto</h2>
          <a href={`${home}#recursos`}>Recursos</a>
          <a href={`${home}#app-desktop`}>App desktop</a>
          <a href={plans} aria-current={onPlansPage ? 'page' : undefined}>Planos</a>
          <a href={`${home}#privacidade`}>Privacidade</a>
        </nav>
        <nav aria-label="Primeiros passos">
          <h2>Primeiros passos</h2>
          <a href={`${home}#como-funciona`}>Instalação</a>
          <a href={docs} aria-current={onDocumentationPage ? 'page' : undefined}>Documentação</a>
          <a href={`${docs}#duvidas-frequentes`}>Dúvidas frequentes</a>
          <a href={MICROSOFT_STORE_URL}>Baixar</a>
        </nav>
      </footer>
    </>
  )
}
