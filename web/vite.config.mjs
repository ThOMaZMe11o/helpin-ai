import { existsSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { publicInstaller, verifyInstaller } from './scripts/verify-installer.mjs'

export default defineConfig(async ({ command }) => {
  if (command === 'build' && existsSync(publicInstaller)) {
    await verifyInstaller(publicInstaller)
  }

  return { plugins: [react()] }
})
