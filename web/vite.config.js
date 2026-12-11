import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'node:path'
import { writeTokensCss } from './scripts/tokens-css.mjs'

// Icons, fonts and app icons live in ../public and are copied into the build as they are.
// /api and /files go to the braindump server (BRAINDUMP_API, default the real one on 4173).
const api = process.env.BRAINDUMP_API || 'http://127.0.0.1:4173'

// Design tokens: src/design/tokens.json -> src/styles/tokens.css, on every build and on every change in dev.
const tokens = () => ({
  name: 'braindump-tokens',
  buildStart() { writeTokensCss(process.cwd()) },
  configureServer(server) {
    const file = path.resolve('src/design/tokens.json')
    server.watcher.add(file)
    server.watcher.on('change', (f) => { if (path.resolve(f) === file) writeTokensCss(process.cwd()) })
  },
})

export default defineConfig({
  plugins: [tokens(), react()],
  publicDir: '../public',
  server: { port: 5180, strictPort: true, proxy: { '/api': api, '/files': api } },
  build: { outDir: 'dist', emptyOutDir: true },
})
