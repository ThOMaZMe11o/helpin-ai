import darkPreview from './assets/app-preview.png'
import lightPreview from './assets/app-preview-light.png'

const examples = [
  {
    id: 'terminal',
    title: 'Depurar um erro',
    question: 'O que essa mensagem no terminal quer dizer e por onde começo?',
    context: 'Inclua o terminal na pergunta para discutir o erro que apareceu.'
  },
  {
    id: 'docs',
    title: 'Entender documentação',
    question: 'Como aplico esse exemplo ao que estou construindo?',
    context: 'Abra a documentação ao lado do projeto e peça uma explicação do trecho em que travou.'
  },
  {
    id: 'interface',
    title: 'Ajustar uma interface',
    question: 'Por que esse botão está desalinhado e qual CSS eu devo revisar?',
    context: 'Compartilhe a prévia para apontar o detalhe da tela que está tentando ajustar.'
  }
]

function CasePreview({ id }) {
  if (id === 'terminal') {
    return (
      <div className="case-preview terminal-preview" aria-hidden="true">
        <div className="case-window">
          <span>Terminal</span>
          <code><b>›</b> npm run dev<br /><em>Erro: porta em uso</em></code>
        </div>
      </div>
    )
  }

  if (id === 'docs') {
    return (
      <div className="case-preview docs-preview" aria-hidden="true">
        <div className="case-window">
          <span>Documentação</span>
          <strong>Trabalhando com Flexbox</strong>
          <code>display: flex;</code>
        </div>
      </div>
    )
  }

  return (
    <div className="case-preview interface-preview" aria-hidden="true">
      <div className="case-window"><span>Prévia da interface</span><i>Continuar</i></div>
    </div>
  )
}

export function DesktopDetails() {
  return (
    <section className="section container desktop-details" id="app-desktop" aria-labelledby="desktop-title">
      <div className="section-intro">
        <h2 id="desktop-title">Cabe ao lado do seu trabalho.</h2>
        <p>O helpin.ai é um aplicativo de desktop para Windows. Mantenha a janela flutuante ao lado do editor, do navegador ou da documentação que você está usando.</p>
      </div>
      <div className="desktop-grid">
        <article className="desktop-card">
          <h3>Compacta quando precisa, ampla quando quiser.</h3>
          <p>Use a janela compacta para consultas rápidas ou amplie para ler respostas e blocos de código com mais espaço.</p>
          <div className="window-sizes" aria-hidden="true">
            <div><span className="window-sketch compact-sketch"><i /><i /></span>Compacta</div>
            <div><span className="window-sketch wide-sketch"><i /><i /></span>Ampliada</div>
          </div>
        </article>
        <article className="desktop-card theme-card">
          <h3>Claro ou escuro, na mesma janela.</h3>
          <p>Troque o tema pela barra superior. O app guarda a sua escolha para a próxima vez.</p>
          <div className="theme-strip" aria-hidden="true">
            <img src={lightPreview} alt="" width="370" height="450" loading="lazy" />
            <img src={darkPreview} alt="" width="370" height="450" loading="lazy" />
          </div>
        </article>
      </div>
    </section>
  )
}

export function UseCases() {
  return (
    <section className="section container use-cases" aria-labelledby="cases-title">
      <div className="section-intro">
        <h2 id="cases-title">O que dá para perguntar?</h2>
        <p>Três exemplos para testar com o app aberto ao lado do seu trabalho.</p>
      </div>
      <div className="case-grid">
        {examples.map(({ id, title, question, context }) => (
          <article className="case-card" key={title}>
            <CasePreview id={id} />
            <div className="case-copy">
              <h3>{title}</h3>
              <blockquote>{question}</blockquote>
              <p>{context}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}

export function SharingDetails() {
  return (
    <section className="section container sharing" id="privacidade" aria-labelledby="sharing-title">
      <div className="sharing-panel">
        <div>
          <h2 id="sharing-title">Você escolhe o que compartilhar.</h2>
          <p>Os controles de tela e de voz ficam no próprio app.</p>
        </div>
        <dl className="sharing-list">
          <div>
            <dt>Captura de tela</dt>
            <dd>Quando o envio está ativo, a pergunta leva uma captura do monitor onde a janela está. Pause ou retome com <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>P</kbd>.</dd>
          </div>
          <div>
            <dt>Ditado</dt>
            <dd>Você inicia a gravação pelo microfone. Ao terminar, o áudio vai ao Gemini para transcrição, e o texto fica como rascunho.</dd>
          </div>
          <div>
            <dt>Chave e histórico</dt>
            <dd>A chave da API é armazenada com a criptografia do Windows. O histórico de texto fica em memória durante a sessão.</dd>
          </div>
        </dl>
      </div>
    </section>
  )
}
