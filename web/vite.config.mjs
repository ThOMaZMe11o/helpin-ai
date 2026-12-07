import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { publicInstaller, verifyInstaller } from './scripts/verify-installer.mjs'

export default defineConfig(async ({ command }) => {
  if (command === 'build' && existsSync(publicInstaller)) {
    await verifyInstaller(publicInstaller)
  }

  return {
    appType: 'mpa',
    plugins: [react()],
    build: {
      rolldownOptions: {
        input: {
          home: fileURLToPath(new URL('./index.html', import.meta.url)),
          plans: fileURLToPath(new URL('./planos/index.html', import.meta.url)),
          documentation: fileURLToPath(new URL('./documentacao/index.html', import.meta.url))
        }
      }
    }
  }
})
