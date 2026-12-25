import { WebSocket, WebSocketServer } from 'ws'
import { meeting } from './meeting.ts'
import { dialogue } from './voices.mjs'
import { Room } from './room.ts'
import { Snapshot } from './snapshot.ts'
import { openStore, WorldBusy } from './store.mjs'
import {
  PROTOCOL,
  meetings,
  CAPACITY,
  FRAME_TICKS,
  MAX_SEED,
  STEP_SECONDS,
} from '../src/online/protocol.ts'

const path = '/api/world'
const send = (ws, packet) => {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(packet))
}
const reject = (ws, message) => {
  send(ws, { type: 'error', message })
  ws.close(4000, 'World unavailable')
}
const cookie = (req) => req.headers.cookie?.match(/(?:^|;\s*)sirocco=([a-f0-9]{64})(?:;|$)/)?.[1]
function sameSite(req) {
  if (req.headers['sec-fetch-site'] === 'cross-site') return false
  const origin = req.headers.origin
  if (!origin) return req.method === 'GET' && !req.headers.upgrade
  try {
    const url = new URL(origin)
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.host === req.headers.host &&
      (!process.env.ERG_ORIGIN || url.origin === process.env.ERG_ORIGIN)
    )
  } catch {
    return false
  }
}

const loopback = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
// Practice scenes simulate a disposable Room in the host browser. Only
// loopback may ask for their dialogue. This route has no live world state
// or authority to award anything, and shares the host's inference limits.
async function rehearsal(req, res, voices) {
  const end = (code, result = {}) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json')
    res.statusCode = code
    res.end(JSON.stringify(result))
  }
  if (
    !loopback(req) ||
    !sameSite(req) ||
    !/^((localhost|127\.0\.0\.1)|\[::1\])(:\d+)?$/.test(req.headers.host)
  )
    return end(403)
  if (!voices) return end(204)
  if (req.method === 'GET') return end(200, { provider: voices.provider })
  if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return end(403)
  const abort = new AbortController()
  res.on('close', () => abort.abort())
  try {
    let body = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body += chunk
      if (body.length > 13500) return end(413)
    }
    const turn = JSON.parse(body)
    const short = (v, n) => typeof v === 'string' && v.length <= n
    const pair = (v) => Array.isArray(v) && v.length === 2 && short(v[0], 320) && short(v[1], 500)
    if (
      !short(turn.speaker, 14) ||
      !short(turn.first, 500) ||
      !short(turn.line, 320) ||
      !turn.line.trim() ||
      !short(turn.memory, 260) ||
      !short(turn.situation, 1000) ||
      !Array.isArray(turn.turns) ||
      turn.turns.length > 10 ||
      !turn.turns.every(pair) ||
      !Array.isArray(turn.choices) ||
      !turn.choices.length ||
      turn.choices.length > 5 ||
      !turn.choices.every((s) => short(s, 20) && /^[a-z_]+$/.test(s))
    )
      return end(400)
    const result = await voices(turn, abort.signal, 'local-practice')
    if (!abort.signal.aborted) end(result ? 200 : 204, result)
  } catch {
    if (!abort.signal.aborted) end(400)
  }
}

function accounts(store, worlds, voices) {
  return async (req, res, next) => {
    if (req.url === '/api/rehearsal') return rehearsal(req, res, voices)
    if (!['/api/traveller', '/api/traveller/key', '/api/traveller/recover'].includes(req.url))
      return next()
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    const reply = (status, data = {}) => {
      res.statusCode = status
      res.end(JSON.stringify(data))
    }
    if (!sameSite(req)) return reply(403)
    const identify = ({ token, owner }) => {
      const secure = req.socket.encrypted || process.env.ERG_ORIGIN?.startsWith('https://')
      res.setHeader(
        'Set-Cookie',
        'sirocco=' +
          token +
          '; HttpOnly; SameSite=Strict; Path=/api; Max-Age=31536000' +
          (secure ? '; Secure' : ''),
      )
      return owner
    }
    try {
      let owner = store.owner(cookie(req))
      if (req.url === '/api/traveller') {
        if (req.method !== 'GET') return reply(405)
        if (!owner) owner = identify(store.create())
      } else {
        if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json')
          return reply(405)
        let raw = ''
        for await (const part of req) {
          raw += part
          if (raw.length > 512) return reply(413)
        }
        if (req.url.endsWith('/key')) {
          if (!owner) return reply(401)
          return reply(200, { key: store.key(owner) })
        }
        const code = JSON.parse(raw)?.key
        const recovery = typeof code === 'string' && store.recover(code)
        if (!recovery) return reply(400)
        owner = identify(recovery)
      }
      // A traveller can return to the lobby before the next checkpoint.
      // Never round their remaining revival time back up to the last save.
      const entries = store.list(owner)
      for (const entry of entries) {
        const live = worlds.get(entry.seed)?.room.party.get(owner)
        if (live) {
          entry.down = !!live.down
          entry.left = live.down?.left ?? 0
        }
      }
      reply(200, { worlds: entries })
    } catch (error) {
      if (error instanceof SyntaxError) return reply(400)
      console.error('Account store failed', error)
      reply(500)
    }
  }
}

export function multiplayer(
  server,
  { store = openStore(), clock = Date.now, automatic = true, voices = dialogue() } = {},
) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false })
  const worlds = new Map()
  const sessions = new WeakMap()
  const devices = new WeakMap()
  function connected(req) {
    const token = cookie(req)
    if (!token || closed) return false
    for (const ws of sockets.clients) {
      if (ws.joined && ws.readyState === WebSocket.OPEN && devices.get(ws) === token) return true
    }
    return false
  }
  let closed = false
  const tickMs = STEP_SECONDS * 1000
  function save(host, now, unload = false) {
    if (host.visit) {
      host.room.dirty = false
      host.room.departures.clear()
    } else store.commit(host.room, now, unload)
    host.saved = now
  }
  function retire(host) {
    for (const [owner, data] of host.room.departures) {
      if (data) continue
      const trial = host.room.trialLosses.delete(owner)
      const peer = host.peers.get(owner)
      if (!peer) continue
      host.peers.delete(owner)
      send(peer.ws, { type: 'expired', trial: trial || undefined })
      peer.ws.close(4002, 'Life ended')
    }
  }
  function tick(now = clock()) {
    for (const [seed, host] of worlds) {
      const { room, peers } = host
      if (now < host.next) continue
      try {
        // Never run a huge burst of combat after host sleep. Presence and
        // revival still account for elapsed wall time, independently of dt.
        let steps = 0,
          broadcast = false
        while (now >= host.next && steps++ < 6) {
          room.tick(now)
          host.next += tickMs
          if (++host.frame % FRAME_TICKS === 0) broadcast = true
          if (!room.party.size) break
        }
        if (host.next <= now) host.next = now + tickMs
        retire(host)
        if (!room.party.size) {
          save(host, now, true)
          worlds.delete(seed)
          continue
        }
        if (room.dirty || now - host.saved >= 2000) save(host, now)
        if (!broadcast) continue
        for (const [owner, { ws, cursor }] of peers) {
          const t = room.party.get(owner)
          if (!t || ws.readyState !== WebSocket.OPEN) continue
          if (ws.bufferedAmount > 512 * 1024) {
            ws.terminate()
            continue
          }
          if (ws.bufferedAmount > 96 * 1024) continue
          send(ws, cursor.frame(room, t))
          for (const event of t.notes.splice(0)) send(ws, event)
        }
      } catch (error) {
        console.error('World paused', seed, error)
        worlds.delete(seed)
        for (const { ws } of peers.values()) reject(ws, 'World paused. Rejoin in a moment.')
      }
    }
  }
  function connect(ws, owner, local) {
    let host, traveller
    let count = 0,
      start = clock()
    ws.seen = start
    ws.on('pong', () => {
      ws.seen = clock()
    })
    ws.on('error', () => ws.terminate())
    ws.on('close', () => {
      if (closed || !host || host.peers.get(owner)?.ws !== ws) return
      host.peers.delete(owner)
      host.room.leave(owner, clock())
      if (host.visit) worlds.delete(host.visit)
    })
    ws.on('message', (raw, binary) => {
      if (closed || ws.readyState !== WebSocket.OPEN) return
      const now = clock()
      if (now - start >= 1000) {
        count = 0
        start = now
      }
      if (binary || ++count > 120) return reject(ws, 'Invalid input rate')
      let packet
      try {
        packet = JSON.parse(raw.toString())
      } catch {
        return reject(ws, 'Unreadable packet')
      }
      if (host) {
        if (host.peers.get(owner)?.ws !== ws) return
        if (!host.room.input(traveller, packet, now)) return reject(ws, 'Invalid input')
        return
      }
      const seed = packet?.seed,
        sex = packet?.sex
      if (
        packet?.type !== 'join' ||
        !Number.isInteger(seed) ||
        seed < 0 ||
        seed > MAX_SEED ||
        (packet.session !== undefined &&
          (typeof packet.session !== 'string' || packet.session.length > 64)) ||
        !['man', 'woman'].includes(sex)
      )
        return reject(ws, 'Choose a valid world seed and traveller.')
      if (packet.protocol !== PROTOCOL)
        return reject(ws, 'Dune World has been updated. Refresh this tab to play the latest version.')
      try {
        if (
          packet.visit !== undefined &&
          (!local || !meetings.includes(packet.visit) || packet.resume !== undefined)
        )
          return reject(ws, 'Unknown visit.')
        const visit = packet.visit ? Symbol(packet.visit) : undefined
        const key = visit ?? seed
        let entry = worlds.get(key)
        if (!entry) {
          const room = new Room(seed, visit ? undefined : store.acquire(seed, now))
          room.voices = voices
          // Changing providers or restarting without keys must never bypass
          // the southern leader. She has an authored fallback for outages.
          room.war.petition = true
          entry = { room, visit, peers: new Map(), next: now + tickMs, saved: now, frame: 0 }
          worlds.set(key, entry)
        }
        const { room, peers } = entry
        room.expire(now)
        if (room.departures.size) {
          retire(entry)
          save(entry, now)
        }
        if (!room.party.has(owner) && room.party.size >= CAPACITY)
          return reject(ws, 'This world is full. Try again when a traveller leaves.')
        const active = room.party.get(owner)
        const saved = active || visit ? undefined : store.character(seed, owner)
        // A reconnect names the already established life. A fresh, deliberate
        // join from the lobby is the only way to create or take over a life.
        if (packet.resume !== undefined) {
          if (packet.resume !== (active ?? saved)?.identity.id) {
            send(ws, { type: 'expired' })
            ws.close(4002, 'Life ended')
            return
          }
          if (active && sessions.has(active) && sessions.get(active) !== packet.session)
            return reject(ws, 'This traveller continued on another device.')
        }
        traveller = room.join(
          owner,
          sex,
          now,
          saved,
          active || saved || visit ? undefined : store.names(seed),
        )
        if (visit) meeting(room, traveller, packet.visit)
        sessions.set(traveller, packet.session)
        const prior = peers.get(owner)
        const cursor = new Snapshot()
        save(entry, now)
        host = entry
        peers.set(owner, { ws, cursor })
        if (prior) reject(prior.ws, 'This traveller continued on another device.')
        ws.joined = true
        send(ws, {
          type: 'joined',
          seed,
          identity: traveller.identity,
          calendar: room.calendar,
          dialogue: !!voices,
          provider: voices?.provider,
          conversations: Object.entries(traveller.threads).map(([name, thread]) => [
            name,
            thread.turns.slice(-5),
          ]),
          frame: cursor.frame(room, traveller),
        })
      } catch (error) {
        if (error instanceof WorldBusy) {
          // After a crash the previous lease can still have a few seconds
          // left. The client retries a lost connection but treats an explicit
          // rejection as final (especially a transfer to another device).
          if (packet.resume !== undefined) return ws.close(1013, 'Retry after host restart')
          return reject(ws, 'This world is already hosted. Try again in a few seconds.')
        }
        console.error('Could not open world', seed, error)
        reject(ws, 'This world is unavailable. Please try again shortly.')
      }
    })
  }
  function upgrade(req, socket, head) {
    if (req.url !== path) return
    const owner = store.owner(cookie(req))
    if (!owner || !sameSite(req) || closed) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    sockets.handleUpgrade(req, socket, head, (ws) => {
      devices.set(ws, cookie(req))
      connect(ws, owner, loopback(req))
    })
  }
  server.on('upgrade', upgrade)
  const loop = automatic ? setInterval(() => tick(), tickMs / 2).unref() : undefined
  const ping = setInterval(() => {
    const now = clock()
    for (const ws of sockets.clients) {
      if (now - ws.seen > 12000 || !ws.joined) {
        ws.terminate()
        continue
      }
      if (ws.readyState === WebSocket.OPEN) ws.ping()
    }
  }, 5000).unref()
  function close() {
    if (closed) return
    closed = true
    server.off('upgrade', upgrade)
    clearInterval(loop)
    clearInterval(ping)
    for (const ws of sockets.clients) ws.terminate()
    sockets.close()
    try {
      for (const host of worlds.values()) {
        for (const traveller of host.room.party.values()) traveller.silence()
        host.room.expire(clock())
        save(host, clock(), true)
      }
    } finally {
      worlds.clear()
      store.close()
    }
  }
  server.once('close', close)
  return { accounts: accounts(store, worlds, voices), connected, close, worlds, tick }
}
