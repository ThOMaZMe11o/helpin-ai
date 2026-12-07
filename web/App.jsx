import { useEffect, useState } from 'react'
import logo from '../src/main/assets/logotype.png'
import appPreview from './assets/app-preview.png'
import lightPreview from './assets/app-preview-light.png'
import { DesktopDetails, SharingDetails, UseCases } from './DesktopDetails.jsx'

const installerUrl = './downloads/helpin.ai-setup.exe'
const installerName = 'helpin.ai-setup.exe'

const features = [
  {
    id: 'screen',
    label: 'Contexto da tela',
    title: 'Mostre o contexto da pergunta.',
    text: 'Inclua uma captura ao perguntar sobre um erro, um trecho de código ou uma interface. Você pode pausar o envio da tela quando quiser.'
  },
  {
    id: 'voice',
    label: 'Ditado por voz',
    title: 'Fale como você explicaria a um colega.',
    text: 'Ative o ditado e grave sua pergunta. O texto aparece no campo de mensagem para você revisar antes de enviar.'
  },
  {
    id: 'shortcut',
    label: 'Atalhos do Windows',
    title: 'Abra o assistente sem trocar de janela.',
    text: 'Use Ctrl + Shift + Espaço para mostrar ou esconder o helpin.ai enquanto continua no seu aplicativo.'
  }
]

const steps = [
  ['Instale no Windows', 'Baixe o instalador de 64 bits e abra o helpin.ai depois da instalação.'],
  ['Conecte o Gemini', 'Crie sua chave da API no Google AI Studio e cole-a nas configurações do app.'],
  ['Faça a primeira pergunta', 'Abra a janela com Ctrl + Shift + Espaço. Escolha se quer incluir a tela e envie sua pergunta.']
]

function Brand() {
  return (
    <a className="brand" href="#inicio" aria-label="helpin.ai, início">
      <img src={logo} alt="" width="34" height="34" />
      <span>helpin.ai</span>
    </a>
  )
}

function WorkspacePreview() {
  const [theme, setTheme] = useState('dark')
  const isLight = theme === 'light'

  return (
    <figure className="workspace-preview" id="demo" aria-labelledby="demo-caption">
      <div className="workspace-stage" data-preview-theme={theme}>
        <div className="editor" aria-hidden="true">
          <div className="editor-bar">
            <span className="editor-tab">CSS</span>
            <span>estilos.css</span>
            <span className="editor-controls"><i /><i /><i /></span>
          </div>
          <div className="editor-content">
            <div className="editor-code">
              <span className="source-label">estilos.css</span>
              <pre><code><span className="selector">.container</span>{' {\n  '}<span className="property">display</span>{': flex;\n  '}<span className="property">height</span>{': '}<span className="value">100vh</span>{';\n}'}</code></pre>
            </div>
            <div className="editor-result">
              <span className="source-label">Prévia</span>
              <div className="result-window"><span>Continuar</span></div>
            </div>
          </div>
        </div>
        <img
          className="app-preview"
          src={isLight ? lightPreview : appPreview}
          alt={`Janela do helpin.ai em tema ${isLight ? 'claro' : 'escuro'}, explicando como centralizar um botão com CSS.`}
          width="370"
          height="450"
          fetchPriority="high"
        />
      </div>
      <figcaption className="demo-caption">
        <span id="demo-caption">O helpin.ai explicando um problema de CSS ao lado do editor.</span>
        <div className="preview-options" role="group" aria-label="Tema da demonstração">
          <button type="button" aria-pressed={!isLight} onClick={() => setTheme('dark')}>Escuro</button>
          <button type="button" aria-pressed={isLight} onClick={() => setTheme('light')}>Claro</button>
        </div>
      </figcaption>
    </figure>
  )
}

function FeatureExample({ id }) {
  if (id === 'screen') {
    return (
      <div className="feature-visual screen-visual" aria-hidden="true">
        <div className="sample-window">
          <div className="sample-window-bar"><i /><i /><i /><span>estilos.css</span></div>
          <div className="sample-selection">
            <code><span>.container</span> {'{'}<br />&nbsp; display: flex;<br />{'}'}</code>
          </div>
        </div>
      </div>
    )
  }

  if (id === 'voice') {
    return (
      <div className="feature-visual voice-visual" aria-hidden="true">
        <div className="voice-example">
          <span className="recording-label"><i /> Gravando áudio</span>
          <div className="waveform">
            {[15, 24, 34, 20, 44, 55, 30, 42, 60, 34, 49, 26, 40, 30, 18].map((height, index) => (
              <i key={index} style={{ height }} />
            ))}
          </div>
          <p>Como centralizo esse botão?</p>
        </div>
      </div>
    )
  }

  return (
    <div className="feature-visual shortcut-visual" aria-hidden="true">
      <kbd>Ctrl</kbd><span>+</span><kbd>Shift</kbd><span>+</span><kbd>Espaço</kbd>
    </div>
  )
}

function Features() {
  const [selected, setSelected] = useState(features[0])

  return (
    <section className="section container" id="recursos" aria-labelledby="features-title">
      <div className="section-intro">
        <h2 id="features-title">Ajuda no seu fluxo de trabalho.</h2>
        <p>Inclua a tela na pergunta, dite uma mensagem ou abra o assistente com um atalho.</p>
      </div>
      <div className="feature-panel">
        <div className="feature-copy">
          <div className="feature-options" role="group" aria-label="Recursos do helpin.ai">
            {features.map((feature) => (
              <button
                type="button"
                key={feature.id}
                aria-pressed={selected.id === feature.id}
                aria-controls="feature-description"
                onClick={() => setSelected(feature)}
              >
                {feature.label}
              </button>
            ))}
          </div>
          <div className="feature-description" id="feature-description" aria-live="polite">
            <h3>{selected.title}</h3>
            <p>{selected.text}</p>
          </div>
        </div>
        <FeatureExample id={selected.id} />
      </div>
    </section>
  )
}

function GettingStarted() {
  return (
    <section className="section container setup" id="como-funciona" aria-labelledby="setup-title">
      <h2 id="setup-title">Da instalação à<br /> primeira pergunta.</h2>
      <ol className="steps">
        {steps.map(([title, text]) => (
          <li key={title}><div><h3>{title}</h3><p>{text}</p></div></li>
        ))}
      </ol>
    </section>
  )
}

function Faq() {
  return (
    <section className="section container faq" id="duvidas" aria-labelledby="faq-title">
      <h2 id="faq-title">Dúvidas frequentes</h2>
      <div className="faq-list">
        <details>
          <summary>Preciso de uma chave do Gemini?</summary>
          <p>Sim. Acesse o <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google AI Studio</a>, crie uma chave da API e salve-a nas configurações do helpin.ai.</p>
        </details>
        <details>
          <summary>A janela do assistente aparece na captura?</summary>
          <p>Por padrão, a janela do helpin.ai fica protegida contra capturas de tela. Você pode mudar essa opção nas configurações do app.</p>
        </details>
        <details>
          <summary>Em qual sistema posso instalar?</summary>
          <p>O instalador desta versão é para Windows de 64 bits.</p>
        </details>
        <details>
          <summary>Posso conversar só por texto?</summary>
          <p>Sim. Pause o envio da tela e digite normalmente. O ditado é opcional e pode ser ativado nas configurações.</p>
        </details>
        <details>
          <summary>O que acontece se o Gemini atingir o limite?</summary>
          <p>O app tenta novamente. Se você tiver configurado o OpenRouter como provedor reserva, ele pode receber a pergunta e a captura que você incluiu.</p>
        </details>
      </div>
    </section>
  )
}

export default function App() {
  const [installerStatus, setInstallerStatus] = useState('checking')

  useEffect(() => {
    const request = new AbortController()
    fetch(installerUrl, { method: 'HEAD', signal: request.signal })
      .then((response) => {
        if (request.signal.aborted) return
        const type = response.headers.get('content-type') ?? ''
        setInstallerStatus(response.ok && !type.startsWith('text/html') ? 'available' : 'unavailable')
      })
      .catch(() => {
        if (!request.signal.aborted) setInstallerStatus('unavailable')
      })
    return () => request.abort()
  }, [])

  const installerAvailable = installerStatus === 'available'

  return (
    <>
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <header className="site-header" id="inicio">
        <div className="container navigation">
          <Brand />
          <nav aria-label="Navegação principal">
            <a href="#app-desktop">App desktop</a>
            <a href="#recursos">Recursos</a>
            <a href="#como-funciona">Instalação</a>
            <a href="#duvidas">Dúvidas</a>
          </nav>
          <a className="button button-header" href="#download">Baixar</a>
        </div>
      </header>

      <main id="conteudo">
        <section className="hero container" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="platform"><span className="windows-mark" aria-hidden="true" /> Assistente para Windows</p>
            <h1 id="hero-title">Ajuda sem sair <em>da sua tela.</em></h1>
            <p className="hero-description">Um assistente de IA para o seu desktop. Mostre sua tela, fale ou escreva e receba ajuda do Gemini em uma janela flutuante.</p>
            <div className="hero-actions">
              <a
                className="button button-primary"
                href={installerAvailable ? installerUrl : '#download'}
                download={installerAvailable ? installerName : undefined}
              >
                {installerStatus === 'unavailable' ? 'Ver disponibilidade' : 'Baixar para Windows'}
              </a>
              <a className="button button-secondary" href="#demo">Ver o app em ação</a>
            </div>
          </div>
          <WorkspacePreview />
        </section>

        <Features />
        <DesktopDetails />
        <UseCases />
        <SharingDetails />
        <GettingStarted />
        <Faq />

        <section className="section container download-section" id="download" aria-labelledby="download-title">
          <div className="download-panel">
            <img className="download-logo" src={logo} alt="" width="76" height="76" loading="lazy" />
            <h2 id="download-title">O helpin.ai no seu desktop.</h2>
            <p>Windows de 64 bits. Use sua chave do Gemini para começar.</p>
            {installerAvailable ? (
              <a className="button button-download" href={installerUrl} download={installerName}>Baixar instalador</a>
            ) : (
              <p className="download-status" role="status">
              {installerStatus === 'checking' ? 'Verificando o instalador…' : 'O instalador assinado está em preparação.'}
              </p>
            )}
          </div>
        </section>
      </main>

      <footer className="container site-footer">
        <div className="footer-brand">
          <Brand />
          <p>Assistente de IA para Windows.</p>
        </div>
        <nav aria-label="Produto">
          <h2>Produto</h2>
          <a href="#recursos">Recursos</a>
          <a href="#app-desktop">App desktop</a>
          <a href="#privacidade">Privacidade</a>
        </nav>
        <nav aria-label="Primeiros passos">
          <h2>Primeiros passos</h2>
          <a href="#como-funciona">Instalação</a>
          <a href="#duvidas">Dúvidas</a>
          <a href="#download">Baixar</a>
        </nav>
      </footer>
    </>
  )
}
