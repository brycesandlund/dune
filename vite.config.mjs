import { narration } from './narrator.mjs'
import { defineConfig } from 'vite'
import { multiplayer } from './server/hub.mjs'
import { localMusic } from './server/music.mjs'

function mount(server) {
  const host = multiplayer(server.httpServer)
  server.middlewares.use(localMusic())
  server.middlewares.use(host.accounts)
  server.middlewares.use(narration())
}
export default defineConfig({
  plugins: [{ name: 'shared-desert', configureServer: mount, configurePreviewServer: mount }],
})
