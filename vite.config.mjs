import { narration } from './narrator.mjs'
import { defineConfig } from 'vite'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { api, runStore } from './runs.mjs'

function mount(server) {
  const store = runStore(process.env.ERG_DB || join(homedir(), '.sirocco-runs.sqlite'))
  server.middlewares.use(api(store))
  server.middlewares.use(narration())
  server.httpServer?.once('close', store.close)
}
export default defineConfig({
  plugins: [{ name: 'anonymous-runs', configureServer: mount, configurePreviewServer: mount }],
})
