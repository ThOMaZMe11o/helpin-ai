import { GEMINI_MODELS } from '../../../shared/geminiModels'
import { chapters, faqId, questionId, questions } from './content'

const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const commonWords = new Set(['o', 'a', 'de', 'do', 'da', 'e', 'em', 'no', 'na', 'com', 'para', 'por', 'como', 'que', 'meu', 'minha', 'uma', 'um'])

function plainText(markdown: string) {
  return markdown.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s*(?:#{1,6} |```\w*|- |\d+\. )/gm, '')
    .replace(/[*`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function indexEntry(id: string, title: string, label: string, text: string) {
  const body = plainText(text)
  return { id, title, label, body, titleText: normalize(title), bodyText: normalize(body) }
}

const entries = [
  ...chapters.map(({ id, title, text }) => {
    if (id === faqId) return indexEntry(id, title, 'Tópico', 'Respostas sobre instalação, uso do app, conta e assinatura.')
    const content = id === 'planos-e-cobranca'
      ? `${GEMINI_MODELS.map(({ name }) => name).join(', ')}. ${text}`
      : text ?? ''
    return indexEntry(id, title, 'Guia', content)
  }),
  ...questions.map(([title, answer], index) => indexEntry(questionId(index), title, 'Dúvidas frequentes', answer))
]

export function searchDocumentation(query: string) {
  const words = normalize(query).match(/[\p{L}\p{N}]+/gu) ?? []
  const meaningful = words.filter((word) => !commonWords.has(word))
  const terms = meaningful.length ? meaningful : words
  if (!terms.length) return []

  return entries.flatMap(({ id, title, label, body, titleText, bodyText }) => {
    if (!terms.every((term) => titleText.includes(term) || bodyText.includes(term))) return []

    const titleMatches = terms.filter((term) => titleText.includes(term)).length
    const firstMatch = bodyText.indexOf(terms.find((term) => bodyText.includes(term)) ?? '')
    const offset = firstMatch > 48 ? body.lastIndexOf(' ', firstMatch - 32) + 1 : 0
    const limit = offset + 135
    const wordEnd = body.lastIndexOf(' ', limit)
    const end = body.length > limit && wordEnd > offset ? wordEnd : Math.min(body.length, limit)
    const preview = `${offset ? '… ' : ''}${body.slice(offset, end)}${end < body.length ? '…' : ''}`
    return [{ id, title, label, preview, score: titleMatches }]
  }).sort((a, b) => b.score - a.score)
}
