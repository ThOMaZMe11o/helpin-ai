import type { Plan } from './types'

export const GEMINI_FLASH = { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', plan: 'free' } as const
export const GEMINI_FLASH_LITE = { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', plan: 'free' } as const

export const GEMINI_MODELS = [
  GEMINI_FLASH,
  GEMINI_FLASH_LITE,
  { id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen', plan: 'standard' },
  { id: 'gemini-4-neon', name: 'Gemini 4 Neon', plan: 'premium' },
  { id: 'gemini-4-carbon', name: 'Gemini 4 Carbon', plan: 'premium' }
] as const

export const DEFAULT_GEMINI_MODEL = GEMINI_MODELS[0].id

const PLAN_LEVEL: Record<Plan, number> = { free: 0, standard: 1, premium: 2 }

export function canSelectGeminiModel(id: unknown, plan: Plan): boolean {
  return GEMINI_MODELS.some((model) => model.id === id && PLAN_LEVEL[model.plan] <= PLAN_LEVEL[plan])
}
