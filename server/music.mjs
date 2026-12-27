import { readdir, lstat, open } from 'node:fs/promises'
import { frameIndex } from './frames.mjs'
import { homedir } from 'node:os'
import { join } from 'node:path'

// Keep host-only practice available without a session. Other browsers
// need a live game socket for the library. Only the opening track can
// play in the lobby with a valid traveller cookie.
function allowed(req, connected) {
  const { host, origin } = req.headers
  const site = req.headers['sec-fetch-site']
  return (
    ((['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) &&
      /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host ?? '')) ||
      connected(req)) &&
    (!origin || origin === 'http://' + host || origin === 'https://' + host) &&
    (!site || site === 'same-origin')
  )
}

export async function catalog(root = process.env.ERG_MUSIC_ROOT ?? join(homedir(), 'Downloads')) {
  const files = new Map()
  if (!root || root === 'off') return files
  const entries = (path) => readdir(path, { withFileTypes: true }).catch(() => [])
  for (const [i, count] of [22, 25, 16].entries()) {
    const album = join(root, i ? 'Hans Zimmer ' + (i + 1) : 'Hans Zimmer')
    if (!(await lstat(album).catch(() => null))?.isDirectory()) continue
    // Some exports put the tracks inside an album subfolder.
    const children = await entries(album)
    const subfolders = children.filter((f) => f.isDirectory() && !f.name.startsWith('.'))
    for (const f of [
      ...children,
      ...(await Promise.all(subfolders.map((d) => entries(join(album, d.name))))).flat(),
    ]) {
      if (!f.isFile()) continue
      const match = /^(\d\d) - (.+)\.mp3$/i.exec(f.name)
      if (!match || +match[1] < 1 || +match[1] > count) continue
      const id = 100 * (i + 1) + Number(match[1])
      files.set(id, {
        path: join(f.parentPath, f.name),
        title: match[2].replace(/\s+/g, ' ').replace(/ \(from _.*_\)$/, ''),
      })
    }
  }
  return files
}

// HTMLMediaElement seeks directly to a cue. Serve a single byte range so a
// late strike doesn't require decoding the preceding minutes into Web Audio.
function bytes(header, size) {
  if (!header) return [0, size - 1]
  const match = /^bytes=(\d*)-(\d*)$/.exec(header)
  if (!match || (!match[1] && !match[2])) return
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  if (start <= end) return [start, end]
}

export function localMusic(
  root = process.env.ERG_MUSIC_ROOT ?? join(homedir(), 'Downloads'),
  connected = () => false,
  clock = () => performance.now(),
) {
  let library, lobbyStart
  return async function music(req, res, next) {
    if (req.url !== '/api/music' && !req.url?.startsWith('/api/music/')) return next()
    const fail = (code) => {
      res.writeHead(code)
      res.end()
    }
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405)
    const list = req.url === '/api/music'
    if (!allowed(req, connected)) {
      if (!list) return fail(404)
      res.setHeader('Content-Type', 'application/json')
      return res.end('{}')
    }
    const opening = req.url === '/api/music/lobby'
    const timing = opening && req.headers.accept === 'application/json'
    const requested = timing ? clock() : 0
    let file
    try {
      if (list || !library) {
        const nextLibrary = await catalog(root)
        for (const [key, entry] of nextLibrary) {
          const prior = library?.get(key)
          if (prior?.path === entry.path) nextLibrary.set(key, prior)
        }
        library = nextLibrary
      }
      if (list) {
        res.setHeader('Content-Type', 'application/json')
        return res.end(
          JSON.stringify(Object.fromEntries(Array.from(library, ([id, f]) => [id, f.title]))),
        )
      }
      if (opening) res.setHeader('Vary', 'Accept')
      const id = /^\/api\/music\/(\d{3})(?:\?from=(\d{1,7}))?$/.exec(req.url)
      const fromMs = opening ? 28000 : Number(id?.[2] ?? 0)
      const track = opening
        ? (library?.get(205) ?? library?.get(102) ?? library?.get(315))
        : id && library?.get(Number(id[1]))
      if (!track || !(await lstat(track.path)).isFile()) return fail(404)
      file = await open(track.path, 'r')
      const { size: total, mtimeMs: modified } = await file.stat()
      if (!total) return fail(404)
      let offset = 0
      if (fromMs > 0) {
        // Expose the requested suffix as its own seekable media resource.
        // Byte ranges are relative to that stream, including Safari probes.
        if (track.size !== total || track.modified !== modified) {
          track.size = total
          track.modified = modified
          track.index = file.readFile().then(frameIndex)
        }
        const seek = await track.index
        offset = seek?.(fromMs)
        if (timing) {
          const loop = seek?.loop(fromMs)
          if (!loop) return fail(416)
          // One presentation clock even before a player or world exists.
          // Muting, joining and re-reading the library never rewind it.
          const now = clock()
          lobbyStart ??= now
          res.setHeader('Content-Type', 'application/json')
          return res.end(
            JSON.stringify({
              ...loop,
              elapsed: (now - lobbyStart) / 1000,
              processing: (now - requested) / 1000,
            }),
          )
        }
        if (offset === undefined || offset >= total) return fail(416)
      }
      const size = total - offset
      res.setHeader('Content-Type', 'audio/mpeg')
      res.setHeader('Accept-Ranges', 'bytes')
      const range = bytes(req.headers.range, size)
      if (!range) {
        res.setHeader('Content-Range', 'bytes */' + size)
        return fail(416)
      }
      const [start, end] = range
      res.setHeader('Content-Length', end - start + 1)
      if (req.headers.range) {
        res.statusCode = 206
        res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size)
      }
      if (req.method === 'HEAD' || res.destroyed) return res.end()
      const stream = file.createReadStream({ start: offset + start, end: offset + end })
      file = undefined // the stream now owns the file descriptor
      res.on('close', () => stream.destroy())
      stream.on('error', () => res.destroy())
      stream.pipe(res)
    } catch {
      if (!res.headersSent) fail(404)
      else res.destroy()
    } finally {
      await file?.close().catch(() => {})
    }
  }
}
