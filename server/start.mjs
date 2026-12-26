import { createServer } from 'node:http'
import { createReadStream, stat } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { narration } from '../narrator.mjs'
import { multiplayer } from './hub.mjs'
import { localMusic } from './music.mjs'

const base = fileURLToPath(new URL('../dist/', import.meta.url))
const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || 5173)
const voice = narration()
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.json': 'application/json',
}
function serve(req, res) {
  const miss = () => {
    res.writeHead(404)
    res.end('Not found')
  }
  if (!['GET', 'HEAD'].includes(req.method)) return miss()
  let name
  try {
    name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
  } catch {
    return miss()
  }
  if (name === '/') name = '/index.html'
  const path = resolve(base, '.' + name)
  if (!path.startsWith(base) || path.includes('\0') || path.split(sep).includes('..')) return miss()
  stat(path, (err, file) => {
    if (err || !file.isFile()) return miss()
    res.setHeader('Content-Type', types[extname(path)] || 'application/octet-stream')
    res.setHeader('Content-Length', file.size)
    res.setHeader(
      'Cache-Control',
      name.startsWith('/assets/') ? 'public,max-age=31536000,immutable' : 'no-cache',
    )
    if (req.method === 'HEAD') return res.end()
    createReadStream(path)
      .on('error', () => res.destroy())
      .pipe(res)
  })
}
const server = createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'same-origin')
  music(req, res, () => game.accounts(req, res, () => voice(req, res, () => serve(req, res))))
})
const game = multiplayer(server, { single: true })
const music = localMusic(undefined, game.connected)
server.on('upgrade', (req, socket) => {
  if (req.url !== '/api/world') socket.destroy()
})
server.listen(port, host, () => console.log('Dune World listening on http://' + host + ':' + port))
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    game.close()
    server.close()
  })
