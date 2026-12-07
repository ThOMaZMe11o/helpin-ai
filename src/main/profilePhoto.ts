import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { nativeImage } from 'electron'
import { PROFILE_PHOTO_SIZE } from '@shared/types'

const DATA_URL_PREFIX = 'data:image/png;base64,'
const PNG_HEADER = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
const MAX_DATA_URL_LENGTH = 180_000

function decodePhoto(value: unknown): Buffer {
  if (typeof value === 'string' && value.length <= MAX_DATA_URL_LENGTH && value.startsWith(DATA_URL_PREFIX)) {
    const buffer = Buffer.from(value.slice(DATA_URL_PREFIX.length), 'base64')
    if (buffer.length >= 24 && buffer.subarray(0, 16).equals(PNG_HEADER) &&
        buffer.readUInt32BE(16) === PROFILE_PHOTO_SIZE && buffer.readUInt32BE(20) === PROFILE_PHOTO_SIZE) {
      const image = nativeImage.createFromBuffer(buffer)
      if (!image.isEmpty()) return image.toPNG()
    }
  }
  throw new Error('A foto do perfil é inválida.')
}

export class ProfilePhotoStore {
  private readonly file: string

  constructor(directory: string) {
    this.file = join(directory, 'profile-photo.png')
  }

  get(): string | null {
    try {
      return DATA_URL_PREFIX + readFileSync(this.file).toString('base64')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  }

  set(value: unknown): string | null {
    if (value === null) {
      rmSync(this.file, { force: true })
      return null
    }

    const buffer = decodePhoto(value)
    const temporary = `${this.file}.tmp`
    try {
      writeFileSync(temporary, buffer, { mode: 0o600 })
      renameSync(temporary, this.file)
    } finally {
      rmSync(temporary, { force: true })
    }
    return DATA_URL_PREFIX + buffer.toString('base64')
  }
}
