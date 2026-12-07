import { app, safeStorage } from 'electron'
import { join } from 'path'
import { constants, copyFileSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs'
import { canSelectGeminiModel } from '@shared/geminiModels'
import { isOnboardingStep } from '@shared/onboarding'
import { DEFAULT_SETTINGS, type Plan, type Settings, type SecretsStatus } from '@shared/types'

export type SecretKind = 'gemini' | 'openrouter'

const SETTINGS_FILE = 'settings.json'
const SECRETS_FILE = 'secrets.bin.json'

export function accountDirectory(profileKey: string): string {
  const root = app.getPath('userData')
  const directory = join(root, 'accounts', profileKey)
  mkdirSync(directory, { recursive: true })

  const legacyFiles = [SETTINGS_FILE, SECRETS_FILE].filter((name) => existsSync(join(root, name)))
  if (!legacyFiles.length) return directory

  // Os dados anteriores ao login pertencem à primeira conta deste perfil do Windows.
  const owner = join(root, 'legacy-profile-owner')
  if (!existsSync(owner)) writeFileSync(owner, profileKey, { encoding: 'utf8', flag: 'wx' })
  if (readFileSync(owner, 'utf8') === profileKey) {
    for (const name of legacyFiles) {
      const destination = join(directory, name)
      if (!existsSync(destination)) copyFileSync(join(root, name), destination, constants.COPYFILE_EXCL)
    }
  }
  return directory
}

function readJson<T>(file: string, fallback: T): T {
  try {
    if (!existsSync(file)) return fallback
    return JSON.parse(readFileSync(file, 'utf8')) as T
  } catch {
    return fallback
  }
}

/** Configurações comuns (sem segredos) em settings.json */
export class SettingsStore {
  private data: Settings
  private readonly file: string

  constructor(directory = app.getPath('userData'), private plan: Plan = 'free') {
    this.file = join(directory, SETTINGS_FILE)
    const saved = readJson<Partial<Settings>>(this.file, {})
    const step = saved?.onboardingStep
    this.data = {
      ...DEFAULT_SETTINGS,
      ...saved,
      theme: saved?.theme === 'light' ? 'light' : 'dark',
      onboardingStep: isOnboardingStep(step) || step === 'done' ? step : null
    }
  }

  get(): Settings {
    const settings = { ...this.data }
    if (!canSelectGeminiModel(settings.model, this.plan)) settings.model = DEFAULT_SETTINGS.model
    return settings
  }

  setPlan(plan: Plan): Settings {
    this.plan = plan
    return this.get()
  }

  update(patch: Partial<Settings>): Settings {
    const next: Settings = { ...this.data }
    if (isOnboardingStep(patch.onboardingStep) || patch.onboardingStep === 'done') next.onboardingStep = patch.onboardingStep
    if (patch.theme === 'light' || patch.theme === 'dark') next.theme = patch.theme
    if (patch.model !== undefined) {
      if (!canSelectGeminiModel(patch.model, this.plan)) {
        throw new Error('Este modelo do Gemini não está disponível no seu plano.')
      }
      next.model = patch.model
    }
    if (typeof patch.fallbackModel === 'string') next.fallbackModel = patch.fallbackModel.trim()
    if (typeof patch.userContext === 'string') next.userContext = patch.userContext.slice(0, 8000)
    if (typeof patch.sendScreen === 'boolean') next.sendScreen = patch.sendScreen
    if (typeof patch.voiceInput === 'boolean') next.voiceInput = patch.voiceInput
    if (typeof patch.hideFromCapture === 'boolean') next.hideFromCapture = patch.hideFromCapture
    writeFileSync(this.file, JSON.stringify(next, null, 2), 'utf8')
    this.data = next
    return this.get()
  }
}

/**
 * Chaves de API ficam criptografadas com safeStorage (no Windows usa DPAPI,
 * ligada ao seu usuário do Windows). Nunca são gravadas em texto puro:
 * se a criptografia não estiver disponível, a chave é recusada.
 */
export class SecretStore {
  private readonly file: string
  private data: Partial<Record<SecretKind, string>>

  constructor(directory: string) {
    this.file = join(directory, SECRETS_FILE)
    this.data = readJson(this.file, {})
  }

  async get(kind: SecretKind): Promise<string | null> {
    const enc = this.data[kind]
    if (!enc || !(await safeStorage.isAsyncEncryptionAvailable())) return null
    try {
      const { result } = await safeStorage.decryptStringAsync(Buffer.from(enc, 'base64'))
      return result
    } catch {
      return null
    }
  }

  async set(kind: SecretKind, value: string): Promise<void> {
    if (!(await safeStorage.isAsyncEncryptionAvailable())) {
      throw new Error('Criptografia do sistema indisponível: a chave não foi salva.')
    }
    const clean = value.trim()
    if (!clean) {
      delete this.data[kind]
    } else {
      this.data[kind] = (await safeStorage.encryptStringAsync(clean)).toString('base64')
    }
    writeFileSync(this.file, JSON.stringify(this.data), 'utf8')
  }

  async status(): Promise<SecretsStatus> {
    return {
      hasGeminiKey: Boolean(this.data.gemini),
      hasOpenRouterKey: Boolean(this.data.openrouter),
      encryptionAvailable: await safeStorage.isAsyncEncryptionAvailable()
    }
  }
}
