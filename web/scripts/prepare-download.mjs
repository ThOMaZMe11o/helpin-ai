import { existsSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, rmdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { publicInstaller, verifyInstaller } from './verify-installer.mjs'

async function prepareDownload() {
  const project = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'))
  const installer = `${project.productName} Setup ${project.version}.exe`
  const releaseDir = new URL('../../dist/', import.meta.url)
  const source = new URL(encodeURIComponent(installer), releaseDir)

  if (!existsSync(source)) {
    throw new Error(`Instalador ausente em dist/${installer}. Gere-o com npm run dist:release.`)
  }

  const temporaryDir = await mkdtemp(new URL('.web-release-', releaseDir))
  const temporaryFile = pathToFileURL(join(temporaryDir, 'helpin.ai-setup.exe'))

  try {
    await copyFile(source, temporaryFile)
    const publisher = await verifyInstaller(temporaryFile)
    await mkdir(new URL('.', publicInstaller), { recursive: true })
    await rename(temporaryFile, publicInstaller)
    console.log(`Instalador assinado por ${publisher} disponível em web/public/downloads/.`)
  } finally {
    await rm(temporaryFile, { force: true })
    await rmdir(temporaryDir)
  }
}

try {
  await prepareDownload()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
