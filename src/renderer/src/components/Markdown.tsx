import { useState, type ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import { IconCopy } from './Icons'

function CodeBlock({ lang, text }: { lang: string; text: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1200)
    } catch {
      /* clipboard indisponível */
    }
  }
  return (
    <div className="codeblock">
      <div className="codebar">
        <span>{lang || 'código'}</span>
        <button onClick={copy} className="copy">
          <IconCopy /> {copied ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      <pre>
        <code>{text}</code>
      </pre>
    </div>
  )
}

const components: Components = {
  pre: ({ children }) => <>{children}</>,
  code({ className, children }) {
    const text = String(children ?? '')
    const match = /language-(\w+)/.exec(className ?? '')
    if (match || text.includes('\n')) {
      return <CodeBlock lang={match?.[1] ?? ''} text={text.replace(/\n$/, '')} />
    }
    return <code className="inline">{children as ReactNode}</code>
  },
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

export default function Markdown({ text }: { text: string }) {
  return <ReactMarkdown components={components}>{text}</ReactMarkdown>
}
