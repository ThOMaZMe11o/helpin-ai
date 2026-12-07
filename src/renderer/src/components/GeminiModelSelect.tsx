import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { canSelectGeminiModel, GEMINI_MODELS } from '@shared/geminiModels'
import { PLAN_LABELS, type Plan } from '@shared/types'
import { IconCheck, IconChevronDown, IconLock } from './Icons'

interface Props {
  model: string
  plan: Plan
}

export default function GeminiModelSelect({ model, plan }: Props) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [activeId, setActiveId] = useState(model)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  const available = GEMINI_MODELS.filter((item) => canSelectGeminiModel(item.id, plan))
  const selected = available.find((item) => item.id === model) ?? GEMINI_MODELS[0]
  const active = available.findIndex((item) => item.id === activeId)
  const activeIndex = active >= 0 ? active : 0

  const close = () => {
    list.current?.hidePopover()
    trigger.current?.focus({ preventScroll: true })
  }

  const choose = async (next: string) => {
    if (pending || !canSelectGeminiModel(next, plan)) return
    close()
    if (next === selected.id) return

    setPending(true)
    setError('')
    try {
      await window.api.setSettings({ model: next })
    } catch {
      setError('Não foi possível trocar o modelo. Confira seu plano e tente novamente.')
    } finally {
      setPending(false)
    }
  }

  const handleListKey = (event: KeyboardEvent<HTMLDivElement>) => {
    let next = activeIndex
    switch (event.key) {
      case 'ArrowDown':
        next = Math.min(activeIndex + 1, available.length - 1)
        break
      case 'ArrowUp':
        next = Math.max(activeIndex - 1, 0)
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = available.length - 1
        break
      case 'Enter':
      case ' ':
        void choose(available[activeIndex].id)
        break
      case 'Escape':
        close()
        break
      case 'Tab':
        close()
        return
      default:
        return
    }

    event.preventDefault()
    event.stopPropagation()
    if (next !== activeIndex) {
      const nextId = available[next].id
      setActiveId(nextId)
      document.getElementById(`${id}-${nextId}`)?.scrollIntoView({ block: 'nearest' })
    }
  }

  return (
    <div className="gemini-model-field">
      <span id={`${id}-label`}>Modelo do Gemini</span>
      <button
        ref={trigger}
        className="gemini-model-trigger"
        type="button"
        popoverTarget={`${id}-list`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-labelledby={`${id}-label ${id}-value`}
        aria-disabled={pending || undefined}
        onClick={(event) => { if (pending) event.preventDefault() }}
        onKeyDown={(event) => {
          if (pending || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return
          event.preventDefault()
          list.current?.showPopover({ source: event.currentTarget })
        }}
      >
        <span id={`${id}-value`}>{selected.name}</span>
        <span className="gemini-model-trigger-icon" aria-hidden="true"><IconChevronDown /></span>
      </button>
      <div
        ref={list}
        className="gemini-model-options"
        id={`${id}-list`}
        popover="auto"
        role="listbox"
        tabIndex={-1}
        aria-labelledby={`${id}-label`}
        aria-activedescendant={`${id}-${available[activeIndex].id}`}
        onToggle={(event) => {
          const expanded = event.newState === 'open'
          setOpen(expanded)
          if (expanded) {
            setActiveId(selected.id)
            event.currentTarget.focus({ preventScroll: true })
            document.getElementById(`${id}-${selected.id}`)?.scrollIntoView({ block: 'nearest' })
          }
        }}
        onKeyDown={handleListKey}
        onBlur={(event) => {
          if (event.relatedTarget !== trigger.current) event.currentTarget.hidePopover()
        }}
      >
        {GEMINI_MODELS.map((item) => {
          const enabled = canSelectGeminiModel(item.id, plan)
          const checked = item.id === selected.id
          const planLabel = PLAN_LABELS[item.plan]
          return (
            <div
              className="gemini-model-option"
              id={`${id}-${item.id}`}
              key={item.id}
              role="option"
              aria-selected={checked}
              aria-disabled={!enabled}
              data-active={item.id === available[activeIndex].id || undefined}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => void choose(item.id)}
            >
              <span className="gemini-model-option-label">
                {item.name}
                {!enabled && <small>Só no plano {planLabel}</small>}
              </span>
              <span className="gemini-model-plan" aria-hidden={!enabled || undefined}>{planLabel}</span>
              <span className="gemini-model-option-icon" aria-hidden="true">
                {checked && <IconCheck />}
                {!enabled && <IconLock />}
              </span>
            </div>
          )
        })}
      </div>
      {error && <small className="gemini-model-error" role="alert">{error}</small>}
    </div>
  )
}
