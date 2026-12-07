import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)
export const publicInstaller = new URL('../public/downloads/helpin.ai-setup.exe', import.meta.url)

const signatureCommand = `
  $ErrorActionPreference = 'Stop'
  [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
  $signature = Get-AuthenticodeSignature -LiteralPath $env:HELPIN_AUTHENTICODE_FILE
  [pscustomobject]@{
    status = [string]$signature.Status
    publisher = $signature.SignerCertificate.Subject
  } | ConvertTo-Json -Compress
`

export async function verifyInstaller(file) {
  if (process.platform !== 'win32') {
    throw new Error('Use o Windows para validar a assinatura Authenticode do instalador.')
  }

  const { stdout } = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', signatureCommand], {
    env: { ...process.env, HELPIN_AUTHENTICODE_FILE: fileURLToPath(file) },
    windowsHide: true,
    timeout: 60_000
  })
  const { status, publisher } = JSON.parse(stdout)

  if (status !== 'Valid' || !publisher) {
    throw new Error(`A assinatura Authenticode do instalador não é válida (${status}). Gere a versão com npm run dist:release.`)
  }

  return publisher
}
