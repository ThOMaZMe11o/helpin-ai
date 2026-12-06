import { app, safeStorage } from 'electron'
import { join } from 'path'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs'
import { DEFAULT_SETTINGS, type Settings, type SecretsStatus } from '@shared/types'

export type SecretKind = 'gemini' | 'openrouter'

function userFile(name: string): string {
  const dir = app.getPath('userData')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return join(dir, name)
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
  private file = userFile('settings.json')

  constructor() {
    const saved = readJson<Partial<Settings>>(this.file, {})
    this.data = { ...DEFAULT_SETTINGS, ...saved, theme: saved?.theme === 'light' ? 'light' : 'dark' }
  }

  get(): Settings {
    return { ...this.data }
  }

  update(patch: Partial<Settings>): Settings {
    const next: Settings = { ...this.data }
    if (patch.theme === 'light' || patch.theme === 'dark') next.theme = patch.theme
    if (typeof patch.model === 'string' && patch.model.trim()) next.model = patch.model.trim()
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
  private file = userFile('secrets.bin.json')
  private data: Partial<Record<SecretKind, string>> = readJson(this.file, {})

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
