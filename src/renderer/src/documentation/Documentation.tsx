import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { GEMINI_MODELS } from '../../../shared/geminiModels'
import { PLAN_LABELS, type Plan } from '../../../shared/types'
import penguin from '../assets/penguin.png'
import {
  IconArrowLeft, IconArrowRight, IconBook, IconChevronDown, IconClose, IconDownload,
  IconList, IconSearch, IconSupport, IconTerminal
} from '../components/Icons'
import Markdown from '../components/Markdown'
import { chapterGroups, chapters, faqId, overviewId, questionId, questions, supportId } from './content'
import { searchDocumentation } from './search'
import './documentation.css'

const planPrices: Record<Plan, string> = { free: 'Gratuito', standard: 'R$ 49/mês', premium: 'R$ 99/mês' }

function PlanModels() {
  return (
    <>
      <p>Cada assinatura dá acesso aos modelos do seu nível e aos dos planos anteriores.</p>
      <dl className="docs-models">
        {(Object.keys(PLAN_LABELS) as Plan[]).map((plan) => (
          <div key={plan}>
            <dt><strong>{PLAN_LABELS[plan]}</strong><span>{planPrices[plan]}</span></dt>
            <dd>{GEMINI_MODELS.filter((model) => model.plan === plan).map((model) => model.name).join(', ')}</dd>
          </div>
        ))}
      </dl>
      <p>Em <strong>Configurações → Modelo do Gemini</strong>, o seletor mostra quais modelos seu plano libera. A cota, o acesso e os custos da API dependem do projeto Google da sua chave.</p>
    </>
  )
}

function FrequentlyAskedQuestions() {
  return (
    <div className="docs-faq">
      {questions.map(([question, answer], index) => (
        <details key={question} id={questionId(index)}>
          <summary><span>{question}</span><IconChevronDown /></summary>
          <div><Markdown text={answer} /></div>
        </details>
      ))}
    </div>
  )
}

const questionIds = questions.map((_, index) => questionId(index))
const documentIds = new Set([overviewId, ...chapters.map(({ id }) => id), ...questionIds])
const quickLinks = [
  { id: 'instalacao-pelo-site', label: 'Instalação pelo site', description: 'Baixe e instale o app no Windows.', Icon: IconDownload },
  { id: 'instalacao-pelo-codigo', label: 'Instalação pelo código', description: 'Execute o projeto no PowerShell.', Icon: IconTerminal },
  { id: 'primeiro-acesso', label: 'Primeiro acesso', description: 'Configure o Gemini e envie sua primeira pergunta.', Icon: IconBook },
  { id: faqId, label: 'Dúvidas frequentes', description: 'Encontre respostas sobre o app, sua conta e assinatura.', Icon: IconSupport }
]

function locationTopic() {
  const id = window.location.hash.slice(1)
  if (documentIds.has(id)) return id
  return id ? null : overviewId
}

interface Props {
  downloadHref?: string
  onBack?: () => void
  renderSupport?: (active: boolean) => ReactNode
}

export default function Documentation({ downloadHref, onBack, renderSupport }: Props) {
  const isApp = Boolean(onBack)
  const [destination, setDestination] = useState(() => {
    const id = isApp ? overviewId : locationTopic() ?? overviewId
    return { id, move: isApp || id !== overviewId }
  })
  const [query, setQuery] = useState('')
  const [showTopics, setShowTopics] = useState(false)
  const topicsButton = useRef<HTMLButtonElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const resultsHeading = useRef<HTMLHeadingElement>(null)
  const topicId = questionIds.includes(destination.id) ? faqId : destination.id
  const topic = chapters.find(({ id }) => id === topicId)
  const searching = Boolean(query.trim())
  const results = searching ? searchDocumentation(query) : []
  const supportActive = topicId === supportId && !searching

  useEffect(() => {
    if (isApp) return
    const followHash = () => {
      const id = locationTopic()
      if (id) {
        setQuery('')
        setShowTopics(false)
        setDestination({ id, move: true })
      }
    }
    window.addEventListener('hashchange', followHash)
    return () => window.removeEventListener('hashchange', followHash)
  }, [isApp])

  useEffect(() => {
    if (!destination.move) return
    const target = document.getElementById(destination.id)
    if (target instanceof HTMLDetailsElement) target.open = true
    target?.scrollIntoView({ behavior: 'instant', block: 'start', inline: 'nearest' })
    const focus = target instanceof HTMLDetailsElement ? target.querySelector('summary') : target
    focus?.focus({ preventScroll: true })
  }, [destination])

  useEffect(() => {
    if (searching) resultsHeading.current?.scrollIntoView({ behavior: 'instant', block: 'start' })
  }, [searching])

  const followTopic = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    if (!isApp && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return
    event.preventDefault()
    setShowTopics(false)
    if (!isApp && window.location.hash !== `#${id}`) window.history.pushState(null, '', `#${id}`)
    setQuery('')
    setDestination({ id, move: true })
  }

  const topicLink = (id: string, title: string) => (
    <a href={`#${id}`} aria-current={!searching && topicId === id ? 'page' : undefined}
      onClick={(event) => followTopic(event, id)}>{title}</a>
  )

  const navigation = (
    <nav className="docs-index" aria-label="Tópicos da documentação">
      {topicLink(overviewId, 'Visão geral')}
      {chapterGroups.map(({ label, chapters: items }) => (
        <div className="docs-index-group" key={label}>
          <p>{label}</p>
          <ul>
            {items.map(({ id, title }) => <li key={id}>{topicLink(id, title)}</li>)}
          </ul>
        </div>
      ))}
    </nav>
  )

  return (
    <main className={`documentation ${isApp ? 'documentation-app' : 'documentation-web'}`} id={isApp ? undefined : 'conteudo'}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !showTopics) return
        event.stopPropagation()
        setShowTopics(false)
        topicsButton.current?.focus()
      }}>
      <div className="docs-toolbar">
        <div className="docs-toolbar-inner">
          <div className="docs-toolbar-nav">
            {onBack && <button type="button" className="docs-back" onClick={onBack}><IconArrowLeft /> Voltar</button>}
            <button className="docs-topics-toggle" ref={topicsButton} type="button"
              aria-expanded={showTopics} aria-controls="docs-topics-panel" onClick={() => setShowTopics((visible) => !visible)}>
              <IconList /> Tópicos <IconChevronDown />
            </button>
          </div>
          <div className="docs-search" role="search" aria-label="Documentação">
            <IconSearch />
            <input ref={search} type="search" aria-label="Buscar na documentação" placeholder="Buscar na documentação"
              value={query} onChange={(event) => { setShowTopics(false); setQuery(event.target.value) }} />
            {query && <button className="docs-search-clear" type="button" aria-label="Limpar busca" onClick={() => {
              setQuery('')
              search.current?.focus()
            }}><IconClose /></button>}
          </div>
        </div>
        <div className="docs-topics-panel" id="docs-topics-panel" hidden={!showTopics}>{navigation}</div>
      </div>

      <div className="docs-layout">
        <aside className="docs-sidebar">{navigation}</aside>
        <div className="docs-content">
          {searching ? (
            <section className="docs-results" aria-labelledby="docs-results-title">
              <h1 id="docs-results-title" ref={resultsHeading}>Resultados da busca</h1>
              <p role="status">{results.length === 0 ? 'Nenhum resultado. Tente um termo como senha, instalação ou assinatura.' :
                `${results.length} ${results.length === 1 ? 'resultado' : 'resultados'}`}</p>
              <ul>
                {results.map(({ id, title, label, preview }) => (
                  <li key={id}>
                    <a href={`#${id}`} onClick={(event) => followTopic(event, id)}>
                      <small>{label}</small>
                      <strong>{title}</strong>
                      <span>{preview}</span>
                      <IconArrowRight />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : topic ? (
            <article className="docs-article" key={topic.id}>
              <div className="docs-article-heading">
                <a href={`#${overviewId}`} onClick={(event) => followTopic(event, overviewId)}>Documentação</a>
                <h1 id={topic.id} tabIndex={-1}>{topic.title}</h1>
              </div>
              {topic.id === 'planos-e-cobranca' && <PlanModels />}
              {topic.text && <Markdown text={topic.text.replace(/^### /gm, '## ')} />}
              {topic.id === faqId && <FrequentlyAskedQuestions />}
              {topic.id === 'instalacao-pelo-site' && downloadHref && (
                <a className="docs-action" href={downloadHref}>Ir para o download <IconArrowRight /></a>
              )}
            </article>
          ) : (
            <div className="docs-overview">
              <header className="docs-hero">
                <div>
                  <h1 id={overviewId} tabIndex={-1}>Documentação do helpin.ai</h1>
                  <p>Instale o app, configure o assistente e encontre respostas sobre sua conta e assinatura.</p>
                </div>
                <img src={penguin} alt="" width="96" height="96" />
              </header>
              <div className="docs-quick-links">
                {quickLinks.map(({ id, label, description, Icon }) => (
                  <a className="docs-quick-link" href={`#${id}`} key={id} onClick={(event) => followTopic(event, id)}>
                    <span className="docs-card-icon"><Icon /></span>
                    <span><strong>{label}</strong><span>{description}</span></span>
                    <IconArrowRight />
                  </a>
                ))}
              </div>
              <a className="docs-contact" href={`#${supportId}`} onClick={(event) => followTopic(event, supportId)}>
                <IconSupport /> <span>Falar com o suporte</span> <IconArrowRight />
              </a>
            </div>
          )}
          {renderSupport && <div className="docs-support" hidden={!supportActive}>{renderSupport(supportActive)}</div>}
        </div>
      </div>
    </main>
  )
}
