import { PartyScore } from './score.ts'
import { catalog } from './music.mjs'
import { randomInt } from 'node:crypto'
import { WebSocket, WebSocketServer } from 'ws'
import {
  appearanceName,
  cleanName,
  restoredName,
  travellerName,
  validAppearance,
} from '../src/people/names.ts'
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
  if (!origin) return (req.method === 'GET' || req.method === 'HEAD') && !req.headers.upgrade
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

// A browser on the host can use localhost or the same LAN link as the
// party. A matching Host header alone says nothing about the peer. Never
// grant practice access through a forwarding proxy.
export function onHost(req) {
  const { headers, socket } = req
  if ('forwarded' in headers || 'x-forwarded-for' in headers || 'x-real-ip' in headers) return false
  const ip = (addr) => addr?.replace(/^::ffff:/, '')
  const peer = ip(socket.remoteAddress)
  const host = (headers.host ?? '').replace(/:\d+$/, '')
  if (peer === '127.0.0.1' || peer === '::1') return ['localhost', '127.0.0.1', '[::1]'].includes(host)
  return !!peer && peer === ip(socket.localAddress) && (host === peer || host === '[' + peer + ']')
}

// Practice scenes simulate a disposable Room in the host browser.
async function rehearsal(req, res, voices) {
  const end = (code, result = {}) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json')
    res.statusCode = code
    res.end(JSON.stringify(result))
  }
  if (!onHost(req) || !sameSite(req)) return end(403)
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

// Keep the chosen display name on reconnect. For legacy profiles with
// invalid text fall back to a generated suggestion.
const savedName = ({ sex, name }) => cleanName(name) || travellerName(sex, restoredName(sex, name))

function accounts(store, worlds, voices, local) {
  return async (req, res, next) => {
    if (req.url === '/api/access') {
      res.setHeader('Cache-Control', 'private, no-store')
      res.setHeader('Content-Type', 'application/json')
      return res.end(
        JSON.stringify({ diagnostics: req.method === 'GET' && sameSite(req) && onHost(req) }),
      )
    }
    if (req.url === '/api/dialogue' && (!onHost(req) || !sameSite(req))) {
      res.statusCode = 403
      return res.end()
    }
    if (req.url === '/api/rehearsal') return rehearsal(req, res, voices)
    if (
      ![
        '/api/traveller',
        '/api/traveller/key',
        '/api/traveller/recover',
        '/api/traveller/new',
        '/api/traveller/fresh',
      ].includes(req.url)
    )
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
        const data = JSON.parse(raw)
        if (req.url.endsWith('/fresh')) {
          // A deliberate archive from the server Mac is separate from the
          // party's existing, shared invitation after a wipe.
          if (!local || !owner || !onHost(req)) return reply(403)
          if (!local.fresh(data?.current)) return reply(409)
          return reply(200, { current: local.seed, worlds: [] })
        }
        if (req.url.endsWith('/new')) {
          if (!local || !owner || !local.advance(data?.next)) return reply(409)
          return reply(200, {})
        }
        const code = data?.key
        const recovery = typeof code === 'string' && store.recover(code)
        if (!recovery) return reply(400)
        owner = identify(recovery)
      }
      // A traveller can return to the lobby before the next checkpoint.
      // Never round their remaining revival time back up to the last save.
      const entries = store.list(owner).filter((w) => !local || w.seed === local.seed)
      for (const entry of entries) {
        entry.name = savedName(entry)
        const live = worlds.get(entry.seed)?.room.party.get(owner)
        if (live) {
          entry.down = !!live.down
          entry.left = live.down?.left ?? 0
        }
      }
      reply(200, { worlds: entries, current: local?.seed, stage: local?.stage() })
    } catch (error) {
      if (error instanceof SyntaxError) return reply(400)
      console.error('Account store failed', error)
      reply(500)
    }
  }
}

export function multiplayer(
  server,
  { store = openStore(), clock = Date.now, automatic = true, single = false, voices = dialogue() } = {},
) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false })
  const worlds = new Map()
  // A pending invitation is just a group of sockets. No world, character,
  // lease or simulation time exists until its first traveller confirms.
  const gatherings = new Map()
  const tracks = new Map()
  if (single)
    void catalog().then((files) => {
      for (const [id, f] of files) tracks.set(id, f.title)
    })
  function freshSeed() {
    let seed
    do {
      seed = randomInt(100000, 1000000)
    } while (
      worlds.has(seed) ||
      gatherings.has(seed) ||
      store.exists(seed) ||
      Array.from(worlds.values()).some((h) => h.room.nextSeed === seed)
    )
    return seed
  }
  const local = single
    ? {
        seed: store.currentWorld(freshSeed()),
        stage() {
          if (worlds.has(this.seed) || store.exists(this.seed)) return 'live'
          if (gatherings.has(this.seed)) return 'gathering'
        },
        fresh(current) {
          // A double click, retry or stale tab must never archive a second
          // world, or disband a group that is still choosing their clothes.
          if (current !== this.seed || this.stage() !== 'live') return false
          return this.move(freshSeed(), true)
        },
        advance(next) {
          if (!Number.isInteger(next)) return false
          if (next === this.seed) return true
          const host = worlds.get(this.seed)
          if (next !== (host ? host.room.nextSeed : store.destination(this.seed))) return false
          return this.move(next, false)
        },
        move(next, fresh) {
          const host = worlds.get(this.seed)
          if (host) {
            const now = clock()
            for (const owner of host.peers.keys()) host.room.leave(owner, now)
            save(host, now, true)
            worlds.delete(this.seed)
          }
          store.replaceWorld(next)
          const group = gatherings.get(this.seed)
          gatherings.delete(this.seed)
          this.seed = next
          const move = (ws) => {
            send(ws, { type: 'regroup', nextSeed: next, fresh: fresh || undefined })
            ws.close(4002, 'Next world')
          }
          if (host) {
            for (const { ws } of host.peers.values()) move(ws)
            for (const ws of host.retired.values()) move(ws)
            host.peers.clear()
            host.retired.clear()
          }
          if (group) {
            for (const { ws } of group.seats.values()) move(ws)
            group.seats.clear()
          }
          return true
        },
      }
    : undefined
  function announce({ seats }) {
    const first = seats.keys().next().value
    for (const [id, { ws }] of seats)
      send(ws, { type: 'gathering', host: first === id, count: seats.size })
  }
  const sessions = new WeakMap()
  const devices = new WeakMap()
  function connected(req) {
    const token = cookie(req)
    if (!token || closed) return false
    if (req.url === '/api/music/lobby') return !!store.owner(token)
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
  // One invitation per party wipe. This only chooses an unused address.
  // Moving is optional and the destination still needs a host to start it.
  function regroup({ room, visit, retired }) {
    if (visit) return
    let down = false
    for (const t of room.party.values()) {
      if (!t.online) continue
      if (!t.down && t.trial?.stage !== 'dead') {
        if (room.nextSeed !== undefined) {
          room.nextSeed = undefined
          room.dirty = true
        }
        return
      }
      down = true
    }
    if (room.nextSeed !== undefined) return
    // The final life can expire in the same step as the last casualty.
    if (!down && !retired.size && !Array.from(room.departures.values()).includes(null)) return
    room.nextSeed = freshSeed()
    room.dirty = true
  }
  function retire({ room, peers, retired, visit }) {
    const { nextSeed } = room
    // A traveller may have lost their life before the final survivor fell.
    // Keep the end screen eligible without keeping a body or a player slot.
    if (nextSeed !== undefined && retired.size) {
      for (const ws of retired.values()) {
        send(ws, { type: 'regroup', nextSeed })
        ws.close(4002, 'Life ended')
      }
      retired.clear()
    }
    for (const [owner, data] of room.departures) {
      if (data) continue
      const trial = room.trialLosses.delete(owner)
      const peer = peers.get(owner)
      if (!peer) continue
      peers.delete(owner)
      const { ws } = peer
      send(ws, { type: 'expired', trial: trial || undefined, nextSeed })
      if (visit || nextSeed !== undefined) ws.close(4002, 'Life ended')
      else {
        ws.joined = false
        ws.waiting = true
        retired.set(owner, ws)
      }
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
        regroup(host)
        retire(host)
        if (!room.party.size) {
          save(host, now, true)
          worlds.delete(seed)
          continue
        }
        if (room.dirty || now - host.saved >= 2000) save(host, now)
        if (!broadcast) continue
        const score = host.score?.sample(room, now / 1000, tracks)
        for (const [owner, { ws, cursor }] of peers) {
          const t = room.party.get(owner)
          if (!t || ws.readyState !== WebSocket.OPEN) continue
          if (ws.bufferedAmount > 512 * 1024) {
            ws.terminate()
            continue
          }
          if (ws.bufferedAmount > 96 * 1024) continue
          send(ws, { ...cursor.frame(room, t), score })
          for (const event of t.notes.splice(0)) send(ws, event)
        }
      } catch (error) {
        console.error('World paused', seed, error)
        worlds.delete(seed)
        for (const { ws } of peers.values()) reject(ws, 'World paused. Rejoin in a moment.')
        for (const ws of host.retired.values()) ws.close(4002, 'Life ended')
      }
    }
  }
  function connect(ws, owner, canVisit) {
    let host, traveller, waiting
    let count = 0,
      start = clock()
    ws.seen = start
    ws.on('pong', () => {
      if (ws.joined || ws.waiting) ws.seen = clock()
    })
    ws.on('error', () => ws.terminate())
    function releaseSeat() {
      if (!waiting) return
      const { group, seed } = waiting
      waiting = undefined
      ws.waiting = false
      if (group.seats.get(owner)?.ws !== ws) return
      group.seats.delete(owner)
      if (!group.seats.size) gatherings.delete(seed)
      else if (!group.started) announce(group)
    }
    ws.on('close', () => {
      if (closed) return
      releaseSeat()
      if (host?.retired.get(owner) === ws) host.retired.delete(owner)
      if (!host || host.peers.get(owner)?.ws !== ws) return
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
      if (waiting) {
        const { group, join } = waiting
        if (group.seats.get(owner)?.ws !== ws) return
        const starting = !group.started
        if (starting && (packet?.type !== 'start' || group.seats.keys().next().value !== owner))
          return reject(ws, 'Only the host can start this world.')
        if (!starting && packet?.type !== 'ready') return reject(ws, 'Already starting this world.')
        if (join.confirmLook) {
          if (!['man', 'woman'].includes(packet.sex) || !validAppearance(packet.appearance, packet.sex))
            return reject(ws, 'Choose a valid name and clothing before joining.')
          // Only take the final appearance. Keep the original session, world
          // and reserved seat, even if the player spent minutes in the editor.
          join.sex = packet.sex
          join.appearance = packet.appearance
        }
        if (!starting) return admit(join, now)
        group.started = true
        // The leader enters immediately. A guest can finish an open wardrobe
        // before submitting their final look, without holding up the party.
        for (const seat of group.seats.values()) {
          if (seat.ws.readyState !== WebSocket.OPEN) continue
          if (seat.ws !== ws && seat.confirmLook) send(seat.ws, { type: 'launch' })
          else seat.admit(now)
        }
        return
      }
      if (host) {
        if (host.peers.get(owner)?.ws !== ws) return
        if (packet?.type === 'menu') {
          if (typeof packet.open === 'boolean') host.room.setMenu(owner, packet.open, now)
          return
        }
        if (packet?.type === 'pause') {
          if (!host.visit && typeof packet.paused === 'boolean')
            host.room.setPaused(owner, packet.paused, now)
          return
        }
        if (packet?.type === 'respawn') {
          const next = !host.visit && host.room.respawn(owner, packet.id, now)
          if (!next) return send(ws, { type: 'respawned' })
          sessions.set(next, sessions.get(traveller))
          traveller = next
          const cursor = new Snapshot()
          host.peers.set(owner, { ws, cursor })
          regroup(host)
          try {
            save(host, now)
            send(ws, { type: 'respawned', life: welcome(host.room, cursor) })
          } catch (error) {
            console.error('Could not save the new life', error)
            reject(ws, 'Could not save this life. Return to the lobby and reconnect.')
          }
          return
        }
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
        (packet.confirmLook !== undefined && typeof packet.confirmLook !== 'boolean') ||
        (packet.session !== undefined &&
          (typeof packet.session !== 'string' || packet.session.length > 64)) ||
        !['man', 'woman'].includes(sex)
      )
        return reject(ws, 'Choose a valid world seed and traveller.')
      if (packet.protocol !== PROTOCOL)
        return reject(ws, 'Dune World has been updated. Refresh this tab to play the latest version.')
      if (packet.appearance !== undefined && !validAppearance(packet.appearance, sex))
        return reject(ws, 'Choose a valid name and clothing before joining.')
      if (local && packet.visit === undefined && seed !== local.seed) {
        if (packet.confirmLook && !packet.resume) {
          send(ws, { type: 'regroup', nextSeed: local.seed, fresh: true })
          return ws.close(4002, 'Next world')
        }
        return reject(ws, 'The party moved to a new world. Refresh to join.')
      }
      if (packet.visit === undefined && !worlds.has(seed) && !store.exists(seed)) {
        if (packet.resume !== undefined) return reject(ws, 'World unavailable.')
        const group = gatherings.get(seed) ?? { seats: new Map(), started: false }
        if (!group.seats.has(owner) && group.seats.size >= CAPACITY)
          return reject(ws, 'This world is full.')
        const old = group.seats.get(owner)
        if (old) reject(old.ws, 'This traveller continued on another device.')
        waiting = { group, seed, join: packet }
        ws.waiting = true
        gatherings.set(seed, group)
        group.seats.set(owner, { ws, confirmLook: packet.confirmLook, admit: (at) => admit(packet, at) })
        announce(group)
        return
      }
      admit(packet, now)
    })
    function welcome(room, cursor) {
      return {
        type: 'joined',
        seed: room.seed,
        identity: traveller.identity,
        calendar: room.calendar,
        dialogue: !!voices,
        provider: voices?.provider,
        conversations: Object.entries(traveller.threads).map(([name, thread]) => [
          name,
          thread.turns.slice(-5),
        ]),
        frame: cursor.frame(room, traveller),
      }
    }
    function admit(packet, now) {
      const { seed, sex } = packet
      releaseSeat()
      ws.seen = now
      try {
        if (
          packet.visit !== undefined &&
          (!canVisit || !meetings.includes(packet.visit) || packet.resume !== undefined)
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
          entry = {
            room,
            visit,
            score: single && !visit ? new PartyScore() : undefined,
            peers: new Map(),
            retired: new Map(),
            next: now + tickMs,
            saved: now,
            frame: 0,
          }
          worlds.set(key, entry)
        }
        const { room, peers } = entry
        room.expire(now)
        if (room.departures.size) {
          regroup(entry)
          retire(entry)
          save(entry, now)
        }
        const seats = visit ? undefined : gatherings.get(seed)?.seats
        const reserved = seats?.get(owner)
        // A late join cannot take a place held for someone still dressing.
        if (!reserved && !room.party.has(owner) && room.party.size + (seats?.size ?? 0) >= CAPACITY)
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
        // The lobby may edit cosmetics only. Reconnects never restore an
        // obsolete name or let a client supply an identity or inventory.
        const look = packet.resume === undefined && !visit ? packet.appearance : undefined
        const returning = (active ?? saved)?.identity
        if (look && returning && returning.sex !== sex)
          return reject(ws, 'Refresh to restore this traveller.')
        const name = look ? appearanceName(look, sex) : saved && savedName(saved.identity)
        const changed = name && name !== returning?.name
        const names = !visit && (!returning || changed) ? store.names(seed) : undefined
        if (
          changed &&
          Array.from(names).some((n) => n !== returning?.name && n.toLowerCase() === name.toLowerCase())
        )
          return reject(ws, 'That name is taken. Pick another name.')
        if (reserved) {
          seats.delete(owner)
          if (!seats.size) gatherings.delete(seed)
          reject(reserved.ws, 'This traveller continued on another device.')
        }
        entry.retired.get(owner)?.close(4002, 'New life started')
        entry.retired.delete(owner)
        traveller = room.join(owner, sex, now, saved, names)
        if (look || changed) {
          traveller.identity.name = name
          if (look) traveller.identity.outfit = look.outfit
          room.dirty = true
        }
        if (visit) meeting(room, traveller, packet.visit)
        regroup(entry)
        sessions.set(traveller, packet.session)
        const prior = peers.get(owner)
        const cursor = new Snapshot()
        save(entry, now)
        host = entry
        peers.set(owner, { ws, cursor })
        if (prior) reject(prior.ws, 'This traveller continued on another device.')
        ws.joined = true
        send(ws, welcome(room, cursor))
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
    }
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
      connect(ws, owner, onHost(req))
    })
  }
  server.on('upgrade', upgrade)
  const loop = automatic ? setInterval(() => tick(), tickMs / 2).unref() : undefined
  const ping = setInterval(() => {
    const now = clock()
    for (const ws of sockets.clients) {
      // A global heartbeat can fall between a successful upgrade and the
      // client's first message. Give each socket a full join interval.
      if (!ws.joined && !ws.waiting) {
        if (now - ws.seen >= 5000) ws.terminate()
        continue
      }
      if (now - ws.seen > 12000) {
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
      gatherings.clear()
      worlds.clear()
      store.close()
    }
  }
  server.once('close', close)
  return { accounts: accounts(store, worlds, voices, local), connected, close, worlds, tick }
}
