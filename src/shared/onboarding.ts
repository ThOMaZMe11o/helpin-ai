export const ONBOARDING_STEPS = ['connect', 'text', 'screen'] as const
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number]
export type OnboardingTest = Exclude<OnboardingStep, 'connect'>

export const ONBOARDING_QUESTIONS: Record<OnboardingTest, string> = {
  text: 'Responda em uma frase para confirmar que o assistente está funcionando.',
  screen: 'Descreva em uma frase o que está visível na minha tela.'
}

export function isOnboardingStep(value: unknown): value is OnboardingStep {
  return ONBOARDING_STEPS.some((step) => step === value)
}
