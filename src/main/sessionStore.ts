import { createHash } from 'node:crypto'
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app, safeStorage } from 'electron'

export const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000

export interface SavedSession {
  refreshToken: string
  expiresAt: number
}

async function canEncrypt(): Promise<boolean> {
  return await safeStorage.isAsyncEncryptionAvailable() &&
    (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text')
}

export class SessionStore {
  private readonly file: string

  constructor(projectUrl: string) {
    const project = createHash('sha256').update(projectUrl).digest('hex')
    this.file = join(app.getPath('userData'), `auth-session-${project}.bin`)
  }

  async read(): Promise<SavedSession | null> {
    let encrypted: Buffer
    try {
      encrypted = readFileSync(this.file)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }

    if (!(await canEncrypt())) return null

    let session: Partial<SavedSession> | null = null
    try {
      const { result } = await safeStorage.decryptStringAsync(encrypted)
      session = JSON.parse(result) as Partial<SavedSession> | null
    } catch {
      // A sessão local pode ter sido criada com outra chave do sistema.
    }

    const now = Date.now()
    if (typeof session?.refreshToken === 'string' && session.refreshToken &&
        typeof session.expiresAt === 'number' && session.expiresAt > now &&
        session.expiresAt <= now + SESSION_DURATION_MS) {
      return { refreshToken: session.refreshToken, expiresAt: session.expiresAt }
    }

    this.clear()
    return null
  }

  async save(session: SavedSession, isCurrent: () => boolean): Promise<void> {
    if (!(await canEncrypt())) {
      if (isCurrent()) this.clear()
      return
    }
    const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(session))
    if (!isCurrent()) return

    const temporary = `${this.file}.tmp`
    try {
      writeFileSync(temporary, encrypted, { mode: 0o600 })
      renameSync(temporary, this.file)
    } finally {
      rmSync(temporary, { force: true })
    }
  }

  clear(): void {
    rmSync(this.file, { force: true })
    rmSync(`${this.file}.tmp`, { force: true })
  }
}
