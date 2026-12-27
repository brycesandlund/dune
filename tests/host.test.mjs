import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import WebSocket from 'ws'
import { generateName, travellerName } from '../src/people/names.ts'
import { openingTime } from '../src/cycle.ts'
import { multiplayer, onHost } from '../server/hub.mjs'
import { playParams } from '../src/visits.ts'
import { meeting } from '../server/meeting.ts'
import { trial } from '../src/trial/duel.ts'
import { openStore } from '../server/store.mjs'
import { PROTOCOL, decodeFrame, GRACE_MS, REVIVE_MS } from '../src/online/protocol.ts'

const timeout = () => AbortSignal.timeout(4000)
async function host(t, filename = ':memory:', start = 100, voices = null, single = false) {
  let now = start
  const store = openStore(filename)
  const server = createServer((req, res) => game.accounts(req, res, () => res.writeHead(404).end()))
  const game = multiplayer(server, { store, voices, single, automatic: false, clock: () => now })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  const clients = new Set()
  const url = origin.replace('http', 'ws') + '/api/world'
  function stop() {
    if (!server.listening) return
    game.close()
    for (const ws of clients) ws.terminate()
    server.close()
    server.closeAllConnections()
  }
  t.after(stop)
  async function visit(cookie = '', path = '', data, from = origin) {
    const r = await fetch(origin + '/api/traveller' + path, {
      method: data ? 'POST' : 'GET',
      headers: { Cookie: cookie, Origin: from, 'Content-Type': 'application/json' },
      body: data ? JSON.stringify(data) : undefined,
      signal: timeout(),
    })
    return {
      data: await r.json(),
      status: r.status,
      cookie: r.headers.get('set-cookie')?.split(';')[0] ?? cookie,
    }
  }
  async function enter(cookie, seed, sex = 'woman', details = {}, autoStart = true) {
    const ws = new WebSocket(url, { headers: { Origin: origin, Cookie: cookie } })
    clients.add(ws)
    const first = next(ws, autoStart)
    await once(ws, 'open', { signal: timeout() })
    ws.send(JSON.stringify({ type: 'join', protocol: PROTOCOL, seed, sex, ...details }))
    const packet = await first
    const peer = game.worlds.get(seed)?.peers.get(store.owner(cookie.split('=')[1]))
    return { ws, packet, serverSocket: peer?.ws }
  }
  return {
    game,
    store,
    stop,
    enter,
    visit,
    origin,
    url,
    advance(ms) {
      now += ms
      game.tick(now)
    },
    room(seed) {
      return game.worlds.get(seed)?.room
    },
  }
}
const previous = new WeakMap()
async function next(ws, autoStart = false) {
  let started = false
  const raw = await new Promise((resolve, reject) => {
    const signal = timeout()
    const receive = (data) => {
      const packet = JSON.parse(data.toString())
      if (autoStart && packet.type === 'gathering') {
        if (packet.host && !started) ws.send(JSON.stringify({ type: 'start' }))
        started ||= packet.host
        return
      }
      ws.off('message', receive)
      resolve(data)
    }
    signal.addEventListener('abort', () => {
      ws.off('message', receive)
      reject(signal.reason)
    })
    ws.on('message', receive)
  })
  const p = JSON.parse(raw.toString())
  if (p.type === 'joined') previous.set(ws, (p.frame = decodeFrame(p.frame)))
  if (p.type === 'frame') {
    const frame = decodeFrame(p, previous.get(ws))
    previous.set(ws, frame)
    return frame
  }
  return p
}
async function disconnect({ ws, serverSocket }) {
  const closed = Promise.all([ws, serverSocket].map((s) => once(s, 'close', { signal: timeout() })))
  ws.close()
  await closed
}

test('a rescuer connecting just before a heartbeat still gets time to join', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const h = await host(t)
  const { cookie } = await h.visit()
  const open = async () => {
    const ws = new WebSocket(h.url, { headers: { Origin: h.origin, Cookie: cookie } })
    await once(ws, 'open', { signal: timeout() })
    return ws
  }
  const rescuer = await open(),
    idle = await open()
  const idleClosed = once(idle, 'close', { signal: timeout() })
  const advance = (ms) => {
    h.advance(ms)
    t.mock.timers.tick(ms)
  }
  // The global timer can fire only milliseconds after the handshake.
  t.mock.timers.tick(4999)
  advance(1)
  const joined = next(rescuer)
  rescuer.send(JSON.stringify({ type: 'join', protocol: PROTOCOL, seed: 72, sex: 'woman' }))
  assert.equal((await joined).type, 'gathering')
  const ready = next(rescuer)
  rescuer.send(JSON.stringify({ type: 'start' }))
  assert.equal((await ready).type, 'joined')
  advance(5000)
  await idleClosed
  assert.equal(rescuer.readyState, WebSocket.OPEN)
  rescuer.close()
})

test('a gathering has no world or clock, transfers the start button and admits the whole party at the same hour', async (t) => {
  const h = await host(t)
  const [a, b, c, d] = await Promise.all(Array.from({ length: 4 }, () => h.visit()))
  const wait = (who, seed = 607) => h.enter(who.cookie, seed, 'man', {}, false)
  const first = await wait(a)
  assert.deepEqual(first.packet, { type: 'gathering', host: true, count: 1 })
  const arrival = next(first.ws)
  const second = await wait(b)
  assert.deepEqual(second.packet, { type: 'gathering', host: false, count: 2 })
  assert.equal((await arrival).count, 2)
  const other = await wait(d, 608)
  assert.equal(other.packet.count, 1)
  h.advance(120000)
  assert.equal(h.game.worlds.size, 0)
  assert.equal(h.store.exists(607), false)
  assert.equal((await h.visit(a.cookie)).data.worlds.length, 0)
  const audio = (url, cookie) => h.game.connected({ url, headers: { cookie } })
  assert.equal(audio('/api/music/lobby', a.cookie), true)
  assert.equal(audio('/api/music/lobby', ''), false)
  assert.equal(audio('/api/music/205', b.cookie), false)
  const promoted = next(second.ws)
  first.ws.close()
  assert.deepEqual(await promoted, { type: 'gathering', host: true, count: 1 })
  const roster = next(second.ws)
  const third = await wait(c)
  assert.equal((await roster).count, 2)
  const begin = Promise.all([next(second.ws), next(third.ws)])
  second.ws.send(JSON.stringify({ type: 'start' }))
  for (const joined of await begin) {
    assert.equal(joined.type, 'joined')
    assert.equal(joined.frame.time, openingTime(607))
  }
  assert.equal(h.room(607).party.size, 2)
  assert.ok(h.store.exists(607))
  assert.ok(!h.store.exists(608))
  assert.equal((await wait(a)).packet.type, 'joined')
  assert.equal(audio('/api/music/205', b.cookie), true)
})

const fit = (sex, outfit, inspiration) => ({
  sex,
  appearance: { outfit, nameCode: generateName(sex, inspiration) },
})

test('a host and guest can finish new looks in the same seats, even after the host sets out', async (t) => {
  const h = await host(t)
  const [a, b] = await Promise.all([h.visit(), h.visit()])
  const seed = 762
  const look = { ...fit('man', 12, 'light'), confirmLook: true }
  const leader = await h.enter(a.cookie, seed, 'man', look, false)
  const arrival = next(leader.ws)
  const guest = await h.enter(b.cookie, seed, 'man', look, false)
  assert.deepEqual(await arrival, { type: 'gathering', host: true, count: 2 })
  assert.equal(h.store.exists(seed), false)
  const leaderLook = fit('woman', 79, 'night')
  const guestLook = fit('man', 54, 'thunder')
  const before = next(leader.ws),
    launch = next(guest.ws)
  leader.ws.send(JSON.stringify({ type: 'start', ...leaderLook }))
  assert.deepEqual(await launch, { type: 'launch' })
  const first = await before
  assert.equal(first.frame.time, openingTime(seed))
  assert.equal(first.identity.name, travellerName(leaderLook.sex, leaderLook.appearance.nameCode))
  assert.equal(first.identity.sex, 'woman')
  assert.equal(first.identity.outfit, 79)
  h.advance(20000)
  assert.equal(h.room(seed).party.size, 1)
  assert.equal((await h.visit(b.cookie)).data.worlds.length, 0)
  const final = next(guest.ws)
  guest.ws.send(
    JSON.stringify({
      type: 'ready',
      ...guestLook,
      seed: 11,
      visit: 'sura',
      resume: first.identity.id,
      solari: 10000,
    }),
  )
  const second = await final
  assert.equal(second.seed, seed)
  assert.equal(second.identity.outfit, 54)
  assert.equal(second.identity.name, travellerName(guestLook.sex, guestLook.appearance.nameCode))
  assert.notEqual(second.identity.id, first.identity.id)
  assert.equal(second.frame.time, h.room(seed).time)
  assert.notEqual(second.frame.inventory.solari, 10000)
  assert.equal(h.room(seed).party.size, 2)
  assert.equal((await h.visit(b.cookie)).data.worlds[0].name, second.identity.name)
})

test('the final look is validated and a promoted host can still edit before starting', async (t) => {
  const h = await host(t)
  const [a, b] = await Promise.all([h.visit(), h.visit()])
  const first = await h.enter(a.cookie, 71, 'woman', { confirmLook: true }, false)
  const arrival = next(first.ws)
  const other = await h.enter(b.cookie, 71, 'woman', { confirmLook: true }, false)
  await arrival
  const invalid = next(first.ws),
    promote = next(other.ws)
  first.ws.send(
    JSON.stringify({
      type: 'start',
      sex: 'man',
      appearance: { name: 'Arbitrary', nameCode: 4, outfit: 0 },
    }),
  )
  assert.equal((await invalid).type, 'error')
  assert.equal((await promote).host, true)
  assert.equal(h.store.exists(71), false)
  const joined = next(other.ws)
  other.ws.send(JSON.stringify({ type: 'start', ...fit('man', 95, 'wind') }))
  const data = await joined
  assert.equal(data.identity.outfit, 95)
  assert.equal(data.identity.sex, 'man')
})

test('a guest in the wardrobe retains the sixteenth seat until they enter or leave', async (t) => {
  const h = await host(t)
  const seed = 71
  const all = await Promise.all(Array.from({ length: 17 }, () => h.visit()))
  const first = await h.enter(
    all[0].cookie,
    seed,
    'woman',
    { appearance: { nameCode: 0, outfit: 2 } },
    false,
  )
  const arrived = next(first.ws)
  const guest = await h.enter(all[1].cookie, seed, 'woman', { confirmLook: true }, false)
  await arrived
  const launch = next(guest.ws),
    firstIn = next(first.ws)
  first.ws.send(JSON.stringify({ type: 'start' }))
  await Promise.all([launch, firstIn])
  for (const [i, a] of all.slice(2, 16).entries()) {
    const { packet } = await h.enter(a.cookie, seed, 'woman', {
      appearance: { nameCode: i + 1, outfit: 2 },
    })
    assert.equal(packet.type, 'joined')
  }
  // Another tab that failed a reconnect or tried an already taken name
  // must not evict the same owner's valid reservation.
  assert.equal((await h.enter(all[1].cookie, seed, 'woman', { resume: 'stale' })).packet.type, 'expired')
  assert.match(
    (await h.enter(all[1].cookie, seed, 'woman', { appearance: { nameCode: 0, outfit: 2 } })).packet
      .message,
    /taken/,
  )
  assert.match((await h.enter(all[16].cookie, seed)).packet.message, /full/)
  const lastIn = next(guest.ws)
  guest.ws.send(JSON.stringify({ type: 'ready', ...fit('woman', 0, 'desert') }))
  assert.equal((await lastIn).type, 'joined')
  assert.equal(h.room(seed).party.size, 16)
})

test('only the server machine can archive a live world before a wipe, and stale confirmations are harmless', async (t) => {
  const h = await host(t, ':memory:', 100, null, true)
  const [a, b, c] = await Promise.all([h.visit(), h.visit(), h.visit()])
  const seed = a.data.current
  const archive = (who, current = seed) => h.visit(who.cookie, '/fresh', { current })
  assert.equal((await archive(a)).status, 409)
  const leader = await h.enter(a.cookie, seed, 'man', {}, false)
  const more = next(leader.ws)
  const guest = await h.enter(b.cookie, seed, 'man', { confirmLook: true }, false)
  await more
  assert.equal((await h.visit(b.cookie)).data.stage, 'gathering')
  assert.equal((await archive(a)).status, 409)
  const begin = next(leader.ws),
    launch = next(guest.ws)
  leader.ws.send(JSON.stringify({ type: 'start' }))
  const before = await begin
  await launch
  assert.equal((await h.visit(c.cookie)).data.stage, 'live')
  assert.equal((await h.visit('', '/fresh', { current: seed })).status, 403)
  assert.equal((await h.visit(a.cookie, '/fresh', { current: seed }, 'https://example.com')).status, 403)
  const remote = await fetch(h.origin + '/api/traveller/fresh', {
    method: 'POST',
    headers: {
      Origin: h.origin,
      Cookie: c.cookie,
      'Content-Type': 'application/json',
      'X-Forwarded-For': '192.168.1.37',
    },
    body: JSON.stringify({ current: seed }),
  })
  assert.equal(remote.status, 403)
  assert.equal((await archive(a, seed + 1)).status, 409)
  const [life] = h.room(seed).party.values()
  life.j.solari = 27
  const moved = next(leader.ws),
    pending = next(guest.ws)
  const attempts = await Promise.all([archive(a), archive(c)])
  assert.deepEqual(attempts.map((x) => x.status).sort(), [200, 409])
  const dest = attempts.find((x) => x.status === 200).data.current
  assert.notEqual(dest, seed)
  for (const msg of await Promise.all([moved, pending]))
    assert.deepEqual(msg, { type: 'regroup', fresh: true, nextSeed: dest })
  assert.equal(h.room(seed), undefined)
  assert.equal(h.store.exists(seed), true)
  const old = h.store.character(seed, h.store.owner(a.cookie.split('=')[1]))
  assert.equal(old.identity.id, before.identity.id)
  assert.equal(old.inventory.solari, 27)
  assert.equal(h.store.exists(dest), false)
  assert.deepEqual((await h.visit(a.cookie)).data, { current: dest, worlds: [] })
  assert.equal((await h.enter(b.cookie, seed, 'woman', { confirmLook: true })).packet.type, 'regroup')
  const fresh = await h.enter(a.cookie, dest)
  assert.equal(fresh.packet.frame.time, openingTime(dest))
  assert.notEqual(fresh.packet.identity.id, before.identity.id)
  assert.equal((await archive(c)).status, 409)
  assert.equal((await h.visit(c.cookie)).data.current, dest)
})

test('one local world survives restart, rejects stale links and rolls over once on a wipe', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'single-world-'))
  const file = join(dir, 'one.db')
  try {
    const h = await host(t, file, 100, null, true)
    const a = await h.visit(),
      b = await h.visit()
    const seed = a.data.current
    assert.equal(b.data.current, seed)
    const c = await h.enter(a.cookie, seed)
    const d = await h.enter(b.cookie, seed)
    const nextWorld = (cookie, next) => h.visit(cookie, '/new', { next })
    assert.equal((await nextWorld(a.cookie, seed + 1)).status, 409)
    const room = h.room(seed)
    for (const p of room.party.values()) room.down(p, 'combat', 100)
    const frame = next(c.ws),
      second = next(d.ws)
    h.advance(80)
    const dest = (await frame).nextSeed
    assert.ok(dest && dest === (await second).nextSeed)
    const swapped = next(d.ws)
    const responses = await Promise.all([nextWorld(a.cookie, dest), nextWorld(b.cookie, dest)])
    assert.deepEqual(
      responses.map((x) => x.status),
      [200, 200],
    )
    assert.equal((await swapped).nextSeed, dest)
    assert.equal(h.room(seed), undefined)
    assert.equal((await h.enter(a.cookie, seed)).packet.type, 'error')
    assert.equal(h.store.exists(dest), false)
    h.stop()
    const reboot = await host(t, file, 800, null, true)
    const profile = await reboot.visit(a.cookie)
    assert.deepEqual(profile.data, { current: dest, worlds: [] })
    reboot.stop()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('a wiped party can regroup in one fresh lobby without starting it or forfeiting rescue', async (t) => {
  const h = await host(t)
  const origin = 407
  const accounts = await Promise.all([h.visit(), h.visit(), h.visit()])
  const group = await Promise.all(accounts.map(({ cookie }) => h.enter(cookie, origin)))
  const room = h.room(origin)
  const players = Array.from(room.party.values())
  async function tick(ms = 80) {
    const frames = Promise.all(group.map((client) => next(client.ws)))
    h.advance(ms)
    return frames
  }
  room.down(players[0], 'combat', 100)
  room.down(players[1], 'thirst', 100)
  assert.ok((await tick()).every((f) => f.nextSeed === undefined))
  room.down(players[2], 'worm', 180)
  const wipe = await tick()
  const dest = wipe[0].nextSeed
  assert.ok(Number.isInteger(dest) && dest !== origin)
  assert.ok(wipe.every((f) => f.nextSeed === dest && f.self.down))
  assert.equal(h.store.exists(dest), false)
  assert.ok((await tick()).every((f) => f.nextSeed === dest))

  const first = group.shift()
  await disconnect(first)
  const wait = ({ cookie }) => h.enter(cookie, dest, 'woman', {}, false)
  const leader = await wait(accounts[0])
  assert.deepEqual(leader.packet, { type: 'gathering', host: true, count: 1 })
  assert.ok((await tick()).every((f) => f.nextSeed === dest))
  const arrival = next(leader.ws)
  const guest = await wait(accounts[1])
  assert.equal((await arrival).count, 2)
  assert.equal(guest.packet.host, false)
  assert.equal(h.store.exists(dest), false)
  const joined = Promise.all([next(leader.ws), next(guest.ws)])
  leader.ws.send(JSON.stringify({ type: 'start' }))
  for (const f of await joined) {
    assert.equal(f.seed, dest)
    assert.equal(f.frame.time, openingTime(dest))
    assert.equal(f.frame.self.down, undefined)
    assert.equal(f.frame.nextSeed, undefined)
  }
  // The final player can still follow after the new host starts.
  assert.ok((await tick()).every((f) => f.nextSeed === dest))
  const late = await wait(accounts[2])
  assert.equal(late.packet.type, 'joined')
  assert.equal(h.room(dest).party.size, 3)
  assert.equal(players[0].down.left, REVIVE_MS - 240)
  const rescue = await h.enter(accounts[0].cookie, origin)
  assert.equal(rescue.packet.identity.id, first.packet.identity.id)
  assert.equal(rescue.packet.frame.self.down.left, players[0].down.left)
  assert.equal(rescue.packet.frame.nextSeed, dest)
  // A living rescuer on the original seed clears the offer for everyone.
  const helper = await h.enter((await h.visit()).cookie, origin)
  assert.equal(helper.packet.frame.nextSeed, undefined)
  assert.ok((await tick()).every((f) => f.nextSeed === undefined))
})

test('an expired life can follow the party when the last survivor falls later', async (t) => {
  const h = await host(t)
  const { cookie } = await h.visit()
  const early = await h.enter(cookie, 121)
  const survivor = await h.enter((await h.visit()).cookie, 121)
  const room = h.room(121)
  const [a, b] = room.party.values()
  room.down(a, 'combat', 100)
  const expired = next(early.ws)
  const live = next(survivor.ws)
  h.advance(REVIVE_MS)
  assert.deepEqual(await expired, { type: 'expired' })
  assert.equal((await live).nextSeed, undefined)
  assert.equal(room.party.size, 1)
  assert.equal((await h.visit(cookie)).data.worlds.length, 0)
  assert.equal(h.game.connected({ headers: { cookie } }), false)
  room.down(b, 'worm', 100 + REVIVE_MS)
  const follow = next(early.ws)
  const final = next(survivor.ws)
  const end = once(early.ws, 'close', { signal: timeout() })
  h.advance(80)
  const { nextSeed } = await final
  assert.ok(nextSeed)
  assert.deepEqual(await follow, { type: 'regroup', nextSeed })
  await end
  assert.equal(room.party.size, 1)
  assert.equal(h.store.exists(nextSeed), false)
})

test('a disconnected survivor does not block a fresh invitation and a reconnect restores the rescue window', async (t) => {
  const h = await host(t)
  const { cookie } = await h.visit()
  const survivor = await h.enter(cookie, 570)
  const stranded = await h.enter((await h.visit()).cookie, 570)
  const room = h.room(570)
  const [, p] = room.party.values()
  room.down(p, 'worm', 100)
  await disconnect(survivor)
  const frame = next(stranded.ws)
  h.advance(80)
  assert.ok((await frame).nextSeed)
  await h.enter(cookie, 570)
  const back = next(stranded.ws)
  h.advance(80)
  assert.equal((await back).nextSeed, undefined)
  assert.ok(p.down)
})

test('waiting out revival or reloading the server keeps the same regroup seed', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dune-regroup-'))
  const file = join(dir, 'desert.sqlite')
  try {
    const h = await host(t, file)
    const { cookie } = await h.visit()
    const first = await h.enter(cookie, 705)
    const room = h.room(705)
    room.down(room.party.values().next().value, 'thirst', 100)
    const frame = next(first.ws)
    h.advance(80)
    const { nextSeed } = await frame
    assert.ok(nextSeed)
    h.stop()
    const again = await host(t, file, 1500)
    const joined = await again.enter(cookie, 705)
    assert.equal(joined.packet.frame.nextSeed, nextSeed)
    const expires = next(joined.ws)
    again.advance(REVIVE_MS)
    assert.deepEqual(await expires, { type: 'expired', nextSeed })
    assert.equal(again.store.exists(nextSeed), false)
    const fresh = await again.enter(cookie, 705)
    assert.equal(fresh.packet.frame.nextSeed, undefined)
    again.stop()
  } finally {
    await rm(dir, { force: true, recursive: true })
  }
})

test('a guest cannot launch a new world and cancelling leaves the seed unused', async (t) => {
  const h = await host(t)
  const a = await h.enter((await h.visit()).cookie, 712, 'man', {}, false)
  const more = next(a.ws)
  const b = await h.enter((await h.visit()).cookie, 712, 'woman', {}, false)
  assert.equal((await more).count, 2)
  const denied = next(b.ws),
    fewer = next(a.ws)
  b.ws.send(JSON.stringify({ type: 'start' }))
  assert.match((await denied).message, /only the host/i)
  assert.deepEqual(await fewer, { type: 'gathering', host: true, count: 1 })
  const closed = once(a.ws, 'close', { signal: timeout() })
  a.ws.close()
  await closed
  assert.equal(h.game.worlds.size, 0)
  assert.equal(h.store.exists(712), false)
  const c = await h.enter((await h.visit()).cookie, 712, 'woman', {}, false)
  assert.deepEqual(c.packet, { type: 'gathering', host: true, count: 1 })
})

test('one full crew, an eighth walker and a second pilot share aircraft snapshots over real sockets', async (t) => {
  const h = await host(t),
    seed = 123456
  const clients = await Promise.all(
    Array.from({ length: 9 }, async () => h.enter((await h.visit()).cookie, seed)),
  )
  const room = h.room(seed)
  const crew = clients.map((c) =>
    [...room.party.values()].find((q) => q.identity.id === c.packet.identity.id),
  )
  async function act(i, seq, actions, mask = 0) {
    const { ws } = clients[i]
    const pong = once(ws, 'pong', { signal: timeout() })
    ws.send(JSON.stringify({ type: 'input', seq, mask, yaw: 0, pitch: 0, aboard: seq > 1, actions }))
    ws.ping()
    await pong
  }
  const frames = () => {
    const all = Promise.all(clients.map((c) => next(c.ws)))
    h.advance(80)
    return all
  }
  for (const [i, q] of crew.entries()) {
    const s = room.field.fleet[i === 8 ? 1 : 0].ship
    Object.assign(q.p, { x: s.x + 3.8, y: s.y, z: s.z, airborne: false })
    await act(i, 1, [{ kind: 'mount' }])
  }
  const first = await frames()
  const ids = [...room.party.values()]
    .filter((q) => q.craft === room.field.plane)
    .map((q) => q.identity.id)
  assert.equal(ids.length, 7)
  assert.equal(crew.filter((q) => !q.craft).length, 1)
  for (const frame of first) {
    assert.deepEqual(frame.plane.crew, ids)
    assert.equal(frame.airfield[0].driver, crew[8].identity.id)
    assert.equal(frame.airfield.length, 4)
  }
  const index = (seat) => crew.findIndex((q) => q.craft === room.field.plane && q.seat === seat)
  await act(index(3), 2, [{ kind: 'fire' }])
  await act(index(1), 2, [{ kind: 'fire' }])
  const second = await frames()
  for (const [i, frame] of second.entries()) {
    if (crew[i].craft === room.field.plane) {
      assert.ok(frame.plane.waypoint)
      assert.equal(frame.self.ordnance.lasgun.loaded, 35)
    } else {
      assert.equal(frame.plane.waypoint, undefined)
      assert.equal(frame.self.ordnance, undefined)
    }
  }
})

test('an outdated tab gets a refresh notice before the host opens a world', async (t) => {
  const h = await host(t)
  const { cookie } = await h.visit()
  for (const protocol of [undefined, PROTOCOL - 1]) {
    const old = await h.enter(cookie, 333, 'woman', { protocol })
    assert.equal(old.packet.type, 'error')
    assert.match(old.packet.message, /refresh/i)
  }
  assert.equal(h.game.worlds.size, 0)
  assert.equal((await h.enter(cookie, 333)).packet.type, 'joined')
})

test('real WebSockets create one shared seed, isolate other seeds and unload empty rooms', async (t) => {
  const h = await host(t)
  const [a, b, c] = await Promise.all([h.visit(), h.visit(), h.visit()])
  const [left, right, far] = await Promise.all([
    h.enter(a.cookie, 0),
    h.enter(b.cookie, 0, 'man'),
    h.enter(c.cookie, 1),
  ])
  assert.equal(h.game.worlds.size, 2)
  for (const client of [left, right, far]) assert.equal(client.packet.type, 'joined')
  assert.equal(h.room(0).party.size, 2)
  assert.equal(h.room(1).party.size, 1)
  const frames = [left, right, far].map((c) => next(c.ws))
  h.advance(80)
  const [one, two, three] = await Promise.all(frames)
  assert.equal(one.time, two.time)
  assert.equal(one.players[0].id, right.packet.identity.id)
  assert.equal(two.players[0].id, left.packet.identity.id)
  assert.equal(three.players.length, 0)
  assert.equal(one.inventory, undefined)
  // Only the first socket needs a stock update when the second arrives.
  for (const [frame, client] of [
    [one, left],
    [two, right],
    [three, far],
  ]) {
    const start = client.packet.frame.ledger.provisions
    const slots = client === far ? 1 : 2
    assert.equal(frame.ledger?.provisions ?? start, slots)
    assert.equal(!!frame.ledger, start !== slots)
  }
  assert.equal(one.players[0].name, right.packet.identity.name)
  assert.ok(!JSON.stringify(one).includes(a.cookie.split('=')[1]))
  assert.equal((await h.visit(a.cookie)).data.worlds.length, 1)
  await disconnect(right)
  await disconnect(left)
  h.advance(GRACE_MS - 1)
  assert.ok(h.room(0))
  const before = h.room(0).time
  h.advance(41)
  assert.ok(!h.room(0))
  h.advance(9999999)
  const again = await h.enter(a.cookie, 0)
  assert.equal(again.packet.frame.time, before)
  assert.deepEqual(again.packet.identity, left.packet.identity)
  assert.equal(again.packet.frame.players.length, 0)
})

test('16 concurrent sockets, a full room, recovery substitution and safe replacement of a live socket', async (t) => {
  const h = await host(t)
  const users = await Promise.all(Array.from({ length: 17 }, () => h.visit()))
  const peers = await Promise.all(users.slice(0, 16).map((c) => h.enter(c.cookie, 29)))
  assert.ok(peers.every((c) => c.packet.type === 'joined'))
  assert.equal(h.room(29).party.size, 16)
  const blocked = await h.enter(users[16].cookie, 29)
  assert.match(blocked.packet.message, /full/)
  const old = peers[0]
  const oldMessage = next(old.ws)
  const key = await h.visit(users[0].cookie, '/key', {})
  const restored = await h.visit('', '/recover', { key: key.data.key.toLowerCase() })
  assert.notEqual(restored.cookie, users[0].cookie)
  const recovered = await h.enter(restored.cookie, 29)
  assert.deepEqual(recovered.packet.identity, old.packet.identity)
  assert.match((await oldMessage).message, /another device/)
  assert.equal(h.room(29).party.size, 16)
  const frame = next(recovered.ws)
  h.advance(80)
  const result = await frame
  assert.equal(result.players.length, 15)
  assert.ok(h.room(29).party.get(h.store.owner(restored.cookie.split('=')[1])).online)
})

test('an automatic reconnect can resume its own life but never steal a newer session or resurrect a dead one', async (t) => {
  const h = await host(t)
  const { cookie } = await h.visit()
  const player = await h.enter(cookie, 75, 'man', { session: 'old' })
  const resume = player.packet.identity.id
  await disconnect(player)
  const retry = await h.enter(cookie, 75, 'man', { session: 'old', resume })
  assert.equal(retry.packet.identity.id, resume)
  const out = next(retry.ws)
  const other = await h.enter(cookie, 75, 'woman', { session: 'new' })
  assert.match((await out).message, /another device/)
  const stale = await h.enter(cookie, 75, 'man', { session: 'old', resume })
  assert.equal(stale.packet.type, 'error')
  const room = h.room(75)
  room.down(room.party.values().next().value, 'combat', 100)
  const expired = next(other.ws)
  h.advance(REVIVE_MS)
  assert.equal((await expired).type, 'expired')
  const dead = await h.enter(cookie, 75, 'woman', { session: 'new', resume })
  assert.equal(dead.packet.type, 'expired')
  assert.equal((await h.visit(cookie)).data.worlds.length, 0)
})

test('keys rotate, malformed joins and cross-origin changes fail, and a stale input closes only its sender', async (t) => {
  const h = await host(t)
  const a = await h.visit()
  const first = await h.visit(a.cookie, '/key', {})
  const second = await h.visit(a.cookie, '/key', {})
  assert.equal((await h.visit('', '/recover', first.data)).status, 400)
  assert.equal((await h.visit('', '/recover', second.data, 'http://elsewhere.invalid')).status, 403)
  assert.equal((await h.visit('', '/recover', second.data)).status, 200)
  for (const seed of [-1, 1.5, 2 ** 32, '7109']) {
    const { packet } = await h.enter(a.cookie, seed)
    assert.equal(packet.type, 'error')
  }
  assert.equal(h.game.worlds.size, 0)
  const { ws } = await h.enter(a.cookie, 7109)
  const b = await h.enter((await h.visit()).cookie, 7109)
  const fail = next(ws)
  const packet = JSON.stringify({ type: 'input', seq: 1, mask: 1, yaw: 0, pitch: 0 })
  ws.send(packet)
  ws.send(packet)
  assert.match((await fail).message, /Invalid input/)
  const other = next(b.ws)
  h.advance(80)
  assert.equal((await other).type, 'frame')
  const denied = new WebSocket(h.url, { headers: { Cookie: a.cookie, Origin: 'https://other.invalid' } })
  const [err] = await once(denied, 'error', { signal: timeout() })
  assert.match(err.message, /403/)
})

test('SQLite restart keeps separate characters, shared losses and connected-time death', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'sirocco-'))
  const filename = join(folder, 'world.sqlite')
  try {
    const h = await host(t, filename)
    const a = await h.visit(),
      b = await h.visit()
    const key = await h.visit(a.cookie, '/key', {})
    const { packet } = await h.enter(a.cookie, 42)
    const friend = await h.enter(b.cookie, 42)
    const room = h.room(42)
    const p = room.party.get(h.store.owner(a.cookie.slice('sirocco='.length)))
    p.j.marks.push('handbook')
    p.life.water = 0.52
    p.route.visit(p.p.x, p.p.z)
    room.history.damage = { 'w0.3': 75 }
    room.spent.set('0,0', room.time + 90)
    room.down(p, 'worm', 100)
    h.advance(15000)
    const time = room.time
    h.stop()
    const again = await host(t, filename, 99999999)
    const nextDevice = await again.visit('', '/recover', key.data)
    assert.equal(nextDevice.data.worlds[0].left, REVIVE_MS - 15000)
    const resumed = await again.enter(nextDevice.cookie, 42)
    const self = resumed.packet.frame
    assert.deepEqual(resumed.packet.identity, packet.identity)
    assert.equal(self.time, time)
    assert.equal(self.self.down.left, REVIVE_MS - 15000)
    assert.deepEqual(self.inventory.marks, ['step'])
    assert.deepEqual(
      self.ledger.drops.map((d) => d.contents),
      [[{ item: 'handbook' }]],
    )
    assert.equal(self.visits.length, 1)
    assert.equal(self.self.water, 0.52)
    assert.deepEqual(self.ledger.damage, { 'w0.3': 75 })
    assert.deepEqual(self.ledger.spent, ['0,0'])
    const helper = await again.enter(b.cookie, 42)
    assert.deepEqual(helper.packet.identity, friend.packet.identity)
    assert.equal(helper.packet.frame.players[0].down, true)
    assert.ok(!helper.packet.frame.inventory.marks.includes('handbook'))
    const expired = next(resumed.ws)
    again.advance(REVIVE_MS - 15000)
    assert.equal((await expired).type, 'expired')
    assert.equal((await again.visit(a.cookie)).data.worlds.length, 0)
    const fresh = await again.enter(a.cookie, 42, 'man')
    assert.notEqual(fresh.packet.identity.id, packet.identity.id)
    assert.equal(fresh.packet.frame.self.down, undefined)
    assert.deepEqual(fresh.packet.frame.inventory.marks, [])
    assert.deepEqual(fresh.packet.frame.ledger.damage, { 'w0.3': 75 })
    assert.equal(fresh.packet.frame.players.length, 1)
    again.stop()
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
})

test('returning to the lobby displays the stopped revival clock before the next save', async (t) => {
  const h = await host(t)
  const { cookie } = await h.visit()
  const client = await h.enter(cookie, 14)
  const room = h.room(14)
  room.down(room.party.values().next().value, 'combat', 100)
  h.advance(80)
  h.advance(1450)
  await disconnect(client)
  const lobby = await h.visit(cookie)
  assert.equal(lobby.data.worlds[0].left, REVIVE_MS - 1530)
  h.advance(2000)
  assert.deepEqual((await h.visit(cookie)).data, lobby.data)
})

test('a restarting host defers automatic reconnection until it owns the seed', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'sirocco-'))
  const db = join(folder, 'restart.sqlite')
  const first = await host(t, db)
  const second = await host(t, db)
  try {
    const { cookie } = await first.visit()
    const { packet } = await first.enter(cookie, 924)
    const denied = await second.enter(cookie, 924)
    assert.match(denied.packet.message, /already hosted/)
    const ws = new WebSocket(second.url, { headers: { Origin: second.origin, Cookie: cookie } })
    const end = once(ws, 'close', { signal: timeout() })
    await once(ws, 'open', { signal: timeout() })
    const resume = packet.identity.id
    ws.send(JSON.stringify({ type: 'join', protocol: PROTOCOL, seed: 924, sex: 'man', resume }))
    const [code] = await end
    assert.equal(code, 1013)
    assert.equal(second.room(924), undefined)
    second.advance(8200)
    const retry = await second.enter(cookie, 924, 'man', { resume })
    assert.equal(retry.packet.type, 'joined')
    assert.deepEqual(retry.packet.identity, packet.identity)
    assert.equal(retry.packet.frame.time, packet.frame.time)
  } finally {
    // The first process stopped ticking without releasing its lease.
    first.game.worlds.clear()
    first.stop()
    second.stop()
    await rm(folder, { recursive: true, force: true })
  }
})

test('two hosts cannot simulate and checkpoint the same world concurrently', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'sirocco-'))
  const filename = join(folder, 'world.sqlite')
  const a = openStore(filename),
    b = openStore(filename)
  try {
    a.acquire(42, 0)
    assert.throws(() => b.acquire(42, 100), /active/)
    b.acquire(42, 9000)
    assert.throws(
      () => a.commit({ seed: 42, departures: [], party: [], save: () => ({}) }, 9001),
      /another host/,
    )
  } finally {
    a.close()
    b.close()
    await rm(folder, { recursive: true, force: true })
  }
})

test('a local meeting with the same seed and browser never takes over a life or writes a test world', async (t) => {
  const h = await host(t)
  const { cookie } = await h.visit()
  const live = await h.enter(cookie, 7109)
  const rehearsal = await h.enter(cookie, 7109, 'woman', { visit: 'ordan' })
  assert.notEqual(live.packet.identity.id, rehearsal.packet.identity.id)
  assert.ok(rehearsal.packet.frame.actors.some((a) => a[0] === 'prefect'))
  assert.ok(!live.packet.frame.actors.some((a) => a[0] === 'prefect'))
  assert.equal(h.game.worlds.size, 2)
  const isolated = [...h.game.worlds.values()].find((w) => w.visit)
  const [peer] = isolated.peers.values()
  await disconnect({ ...rehearsal, serverSocket: peer.ws })
  assert.equal(h.game.worlds.size, 1)
  assert.ok(live.serverSocket.joined)
  h.advance(50)
  const lobby = await h.visit(cookie)
  assert.deepEqual(
    lobby.data.worlds.map((q) => q.id),
    [live.packet.identity.id],
  )
  const bad = await h.enter(cookie, 7109, 'woman', { visit: 'skip-to-victory' })
  assert.equal(bad.packet.type, 'error')
})

for (const speaker of ['guide', 'memory'])
  test('the host keeps ' + speaker + ' replies private across a reconnect', (t) =>
    privateConversation(t, speaker),
  )

async function privateConversation(t, speaker) {
  const content = 'whisper about the far gate'
  const voices = Object.assign(
    async (p) => ({
      words: 'Understood, ' + p.line,
      decision: p.speaker === 'memory' ? 'answer' : 'talk',
      memory: 'They whispered.',
      sources: p.speaker === 'memory' ? ['src/cycle.ts'] : undefined,
    }),
    { provider: 'Claude' },
  )
  const h = await host(t, ':memory:', 100, voices)
  const { cookie } = await h.visit()
  const { cookie: other } = await h.visit()
  const a = await h.enter(cookie, 334)
  const b = await h.enter(other, 334)
  assert.equal(a.packet.provider, 'Claude')
  const r = h.room(334)
  const [u] = r.party.values()
  if (speaker === 'memory') u.j.marks.push('memory')
  else meeting(r, u, 'nima')
  const received = once(a.serverSocket, 'message', { signal: timeout() })
  const event = {
    type: 'input',
    seq: 1,
    yaw: 0,
    pitch: 0,
    mask: 0,
    actions: [
      {
        kind: 'talk',
        id: speaker === 'memory' ? 'memory' : '224,-193/guide',
        line: content,
        turn: 10,
      },
    ],
  }
  a.ws.send(JSON.stringify(event))
  await received
  const answer = new Promise((resolve, reject) => {
    const stop = setTimeout(() => reject(Error('No reply')), 3500)
    a.ws.on('message', (raw) => {
      const data = JSON.parse(raw)
      if (data.type === 'reply') {
        clearTimeout(stop)
        resolve(data)
      }
    })
  })
  const heard = []
  b.ws.on('message', (raw) => heard.push(raw.toString()))
  h.advance(40)
  await new Promise((resolve) => setImmediate(resolve))
  h.advance(40)
  const response = await answer
  assert.equal(response.turn, 10)
  assert.ok(response.response.words.includes(content))
  if (speaker === 'memory') assert.deepEqual(response.response.sources, ['src/cycle.ts'])
  await disconnect(a)
  assert.ok(!heard.join('').includes(content))
  h.advance(GRACE_MS + 100)
  const again = await h.enter(cookie, 334)
  assert.deepEqual(again.packet.conversations, [[speaker, [[content, response.response.words]]]])
  assert.ok(!JSON.stringify(again.packet).includes('They whispered.'))
  await disconnect(b)
  const fresh = await h.enter(other, 334)
  assert.deepEqual(fresh.packet.conversations, [])
}

test('fatal arena result sends the Trial expiry event, then removes only that life from the lobby', async (t) => {
  const h = await host(t)
  const { cookie } = await h.visit()
  const { ws } = await h.enter(cookie, 63)
  const [u] = h.room(63).party.values()
  u.trial = trial()
  u.trial.stage = 'dead'
  u.trial.age = 3.4
  const ended = next(ws)
  h.advance(80)
  const expired = await ended
  assert.equal(expired.type, 'expired')
  assert.equal(expired.trial, true)
  assert.ok(Number.isInteger(expired.nextSeed))
  assert.equal(h.store.exists(expired.nextSeed), false)
  assert.equal((await h.visit(cookie)).data.worlds.length, 0)
  assert.equal(h.room(63), undefined)
})

test('music access follows the joined device and expires at disconnect', async (t) => {
  const h = await host(t)
  const a = await h.visit()
  const b = await h.visit()
  const allowed = (user) => h.game.connected({ headers: { cookie: user.cookie } })
  assert.equal(allowed(a), false)
  const { ws } = await h.enter(a.cookie, 19)
  assert.equal(allowed(a), true)
  assert.equal(allowed(b), false)
  const closed = once(ws, 'close')
  ws.close()
  await closed
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(allowed(a), false)
})

test('diagnostics check the socket, leave LAN players in the shared world and keep graphics settings', async (t) => {
  const address = '192.168.1.200'
  const req = (remoteAddress, host, localAddress = address) => ({
    headers: { host: host + ':5173' },
    socket: { remoteAddress, localAddress },
  })
  for (const address of ['127.0.0.1', '::1', '::ffff:127.0.0.1'])
    assert.ok(onHost(req(address, 'localhost', address)))
  assert.ok(onHost(req(address, address)))
  assert.ok(onHost(req('::ffff:' + address, address)))
  assert.ok(!onHost(req('192.168.1.34', address)))
  assert.ok(!onHost(req('192.168.1.34', 'localhost')))
  assert.ok(!onHost(req('::ffff:192.168.1.34', '127.0.0.1')))
  assert.ok(!onHost(req('127.0.0.1', 'example.com')))
  const query =
    '?seed=123&stream&region=gate&storm&instruments&hud&kit=1&campaign=trial&at=40&hour=23&water=1&webgl&noaa&res=720'
  assert.deepEqual([...playParams(query, false).keys()], ['webgl', 'noaa', 'res'])
  assert.equal(playParams(query, true).get('campaign'), 'trial')
  const h = await host(t)
  const endpoint = h.origin + '/api/access'
  const local = await fetch(endpoint)
  assert.match(local.headers.get('cache-control'), /no-store/)
  assert.deepEqual(await local.json(), { diagnostics: true })
  const headers = { 'X-Forwarded-For': '127.0.0.1' }
  assert.deepEqual(await (await fetch(endpoint, { headers })).json(), { diagnostics: false })
  const cross = await fetch(endpoint, { headers: { Origin: 'http://example.com' } })
  assert.deepEqual(await cross.json(), { diagnostics: false })
  for (const path of ['/api/rehearsal', '/api/dialogue'])
    assert.equal((await fetch(h.origin + path, { headers })).status, 403)

  const { cookie } = await h.visit()
  const ws = new WebSocket(h.url, { headers: { ...headers, Origin: h.origin, Cookie: cookie } })
  t.after(() => ws.terminate())
  await once(ws, 'open', { signal: timeout() })
  const reply = next(ws)
  ws.send(JSON.stringify({ type: 'join', protocol: PROTOCOL, seed: 7109, sex: 'woman', visit: 'nima' }))
  assert.match((await reply).message, /Unknown visit/)
  assert.equal(h.game.worlds.size, 0)
})

test('only local same-origin practice prompts can use the unsaved dialogue route', async (t) => {
  const turns = []
  const voices = Object.assign(
    async (p, signal, who) => {
      turns.push([p, who])
      return { decision: 'answer', words: 'On the left.', memory: '' }
    },
    { provider: 'Claude' },
  )
  const h = await host(t, ':memory:', 100, voices)
  const url = h.origin + '/api/rehearsal'
  const request = (turn, origin = h.origin) =>
    fetch(url, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(turn),
      signal: timeout(),
    })
  const prompt = {
    speaker: 'memory',
    turns: [],
    line: 'Where is the lamp?',
    first: 'Hello',
    memory: '',
    choices: ['answer'],
    situation: 'Awake',
  }
  assert.deepEqual(await (await fetch(url)).json(), { provider: 'Claude' })
  assert.equal((await request(prompt, 'http://example.com')).status, 403)
  assert.equal((await request({ ...prompt, line: ' '.repeat(321) })).status, 400)
  assert.equal((await request({ ...prompt, turns: Array(11).fill(['q', 'a']) })).status, 400)
  assert.equal((await request({ ...prompt, line: 'x'.repeat(14500) })).status, 413)
  assert.equal((await (await request(prompt)).json()).words, 'On the left.')
  assert.deepEqual(turns, [[prompt, 'local-practice']])
  assert.equal(h.game.worlds.size, 0)
})

test('chosen names survive reconnects and conflict case-insensitively within one world', async (t) => {
  const h = await host(t),
    a = await h.visit(),
    b = await h.visit()
  const appearance = { name: 'Mira al-7', outfit: 8 }
  const c = await h.enter(a.cookie, 509, 'woman', { appearance })
  assert.equal(c.packet.identity.name, appearance.name)
  assert.match(
    (await h.enter(b.cookie, 509, 'man', { appearance: { ...appearance, name: 'MIRA AL-7' } })).packet
      .message,
    /taken/i,
  )
  await disconnect(c)
  h.advance(GRACE_MS + 1)
  assert.equal((await h.visit(a.cookie)).data.worlds[0].name, appearance.name)
  const back = await h.enter(a.cookie, 509, 'woman')
  assert.equal(back.packet.identity.name, appearance.name)
  assert.equal(back.packet.identity.id, c.packet.identity.id)
})

test('the host derives a unique name from a generated code and keeps it across reconnects', async (t) => {
  const h = await host(t)
  const a = await h.visit(),
    b = await h.visit()
  const appearance = { nameCode: generateName('woman', 'fierce desert storm'), outfit: 95 }
  for (const invalid of [
    { name: '<invalid>', outfit: 95 },
    { ...appearance, name: 'Custom' },
    { ...appearance, nameCode: 99999 },
    { ...appearance, outfit: 96 },
    { ...appearance, outfit: 3.5 },
  ])
    assert.equal((await h.enter(b.cookie, 505, 'woman', { appearance: invalid })).packet.type, 'error')
  const c = await h.enter(a.cookie, 505, 'woman', { appearance })
  const { id } = c.packet.identity
  assert.deepEqual(c.packet.identity, {
    name: travellerName('woman', appearance.nameCode),
    outfit: 95,
    id,
    sex: 'woman',
  })
  const duplicate = { appearance: { ...appearance, outfit: 3 } }
  assert.match((await h.enter(b.cookie, 505, 'woman', duplicate)).packet.message, /taken/)
  const room = h.room(505)
  const life = room.party.values().next().value
  life.j.solari = 21
  await disconnect(c)
  h.advance(GRACE_MS + 1)
  assert.match((await h.enter(b.cookie, 505, 'woman', duplicate)).packet.message, /taken/)
  const edit = { nameCode: generateName('woman', 'river'), outfit: 6 }
  const back = await h.enter(a.cookie, 505, 'woman', { appearance: edit, session: 'mine' })
  assert.deepEqual(back.packet.identity, {
    name: travellerName('woman', edit.nameCode),
    outfit: 6,
    id,
    sex: 'woman',
  })
  assert.equal(back.packet.frame.inventory.solari, 21)
  await disconnect(back)
  const again = await h.enter(a.cookie, 505, 'woman', { appearance, resume: id, session: 'mine' })
  assert.deepEqual(again.packet.identity, back.packet.identity)
  assert.equal((await h.visit(a.cookie)).data.worlds[0].outfit, 6)
})

test('returning travellers keep a valid chosen name, life and equipment', async (t) => {
  const h = await host(t)
  const a = await h.visit()
  const c = await h.enter(a.cookie, 707, 'man')
  const { id } = c.packet.identity
  const r = h.room(707)
  const [traveller] = r.party.values()
  const nickname = 'Custom Nickname 91'
  const name = nickname
  traveller.identity.name = nickname
  traveller.identity.outfit = 46
  traveller.j.solari = 18
  traveller.j.marks.push('maula')
  r.dirty = true
  await disconnect(c)
  h.advance(GRACE_MS + 1)
  assert.equal((await h.visit(a.cookie)).data.worlds[0].name, name)
  const back = await h.enter(a.cookie, 707, 'man', { resume: id })
  assert.deepEqual(back.packet.identity, { id, sex: 'man', name, outfit: 46 })
  assert.equal(back.packet.frame.inventory.solari, 18)
  assert.ok(back.packet.frame.inventory.marks.includes('maula'))
})

test('respawning after a wipe abandons one life, keeps the same world and invalidates its old rescue', async (t) => {
  const h = await host(t, ':memory:', 100, null, true)
  const a = await h.visit(),
    b = await h.visit(),
    seed = a.data.current
  const first = await h.enter(a.cookie, seed)
  const second = await h.enter(b.cookie, seed)
  const r = h.room(seed)
  const [old, friend] = r.party.values()
  const id = old.identity.id
  async function respawn(which) {
    const packet = next(first.ws)
    first.ws.send(JSON.stringify({ type: 'respawn', id: which }))
    return await packet
  }
  assert.deepEqual(await respawn(id), { type: 'respawned' })
  assert.equal(r.party.size, 2)
  const origin = { ...old.origin }
  old.p.x += 5
  old.p.z -= 8
  old.life.water = 0.07
  old.j.solari = 4
  old.j.flasks = 1
  old.j.marks.push('sword', 'ride')
  old.found.push('scope:19')
  old.salvaged.add('s123')
  old.threads.memory = { turns: [['me', 'you']], memory: 'our secret' }
  friend.j.solari = 67
  r.down(old, 'combat', 100)
  r.down(friend, 'thirst', 100)
  const frame = next(first.ws),
    sync = next(second.ws)
  h.advance(80)
  const dest = (await frame).nextSeed
  assert.ok(dest && dest === (await sync).nextSeed)
  const clock = r.time
  const { life } = await respawn(id)
  const fresh = Array.from(r.party.values()).find((v) => v !== friend)
  assert.ok(fresh)
  assert.equal(r.time, clock)
  assert.equal(r.nextSeed, undefined)
  assert.notEqual(life.identity.id, id)
  assert.deepEqual(life.identity, { ...old.identity, id: fresh.identity.id })
  assert.equal(life.frame.self.x, origin.x)
  assert.equal(life.frame.self.z, origin.z)
  assert.equal(life.frame.self.water, 1)
  assert.equal(life.frame.inventory.solari, 100)
  assert.deepEqual(life.frame.inventory.found, [])
  assert.deepEqual(life.frame.inventory.marks, [])
  assert.equal(fresh.salvaged.size, 0)
  assert.deepEqual(life.conversations, [])
  assert.equal(friend.j.solari, 67)
  assert.ok(friend.down)
  assert.equal((await h.visit(a.cookie, '/new', { next: dest })).status, 409)
  r.down(fresh, 'worm', 180)
  assert.deepEqual(await respawn(id), { type: 'respawned' })
  assert.ok(fresh.down)
  fresh.revive()
  assert.deepEqual(await respawn(fresh.identity.id), { type: 'respawned' })
  assert.equal((await h.visit(a.cookie)).data.worlds[0].id, fresh.identity.id)
})

test('only the starter pauses the world and disconnecting always releases the party', async (t) => {
  const h = await host(t)
  const seed = 431
  const [a, b, c] = await Promise.all([h.visit(), h.visit(), h.visit()])
  const lead = await h.enter(a.cookie, seed)
  const guest = await h.enter(b.cookie, seed)
  const room = h.room(seed)
  const request = async (peer, paused) => {
    const received = once(peer.serverSocket, 'message', { signal: timeout() })
    peer.ws.send(JSON.stringify({ type: 'pause', paused }))
    await received
  }
  assert.equal(lead.packet.frame.canPause, true)
  assert.ok(!guest.packet.frame.canPause)
  await request(guest, true)
  assert.equal(room.paused, false)
  const player = [...room.party.values()][1]
  player.incapacitate('fall', 100)
  await request(lead, true)
  const at = room.time
  const frozen = next(guest.ws)
  h.advance(120)
  const frame = await frozen
  assert.equal(frame.paused, true)
  assert.equal(frame.travelRate, 0)
  const late = await h.enter(c.cookie, seed)
  assert.equal(late.packet.frame.paused, true)
  assert.ok(!late.packet.frame.canPause)
  await request(guest, false)
  h.advance(90000)
  assert.equal(player.down.left, REVIVE_MS)
  assert.equal(room.time, at)
  assert.equal(room.respawn(h.store.owner(b.cookie.split('=')[1]), player.identity.id, 90220), undefined)
  await request(lead, false)
  h.advance(120)
  assert.ok(room.time > at)
  assert.equal(player.down.left, REVIVE_MS - 120)
  await request(lead, true)
  await disconnect(lead)
  assert.equal(room.paused, false)
  const back = await h.enter(a.cookie, seed)
  assert.equal(back.packet.frame.canPause, true)
})

test('Escape freezes solo play, never holds up a join or clears a deliberate host pause', async (t) => {
  const h = await host(t)
  const [a, b] = await Promise.all([h.visit(), h.visit()])
  const lead = await h.enter(a.cookie, 587)
  const room = h.room(587)
  async function menu(peer, open) {
    const got = once(peer.serverSocket, 'message', { signal: timeout() })
    peer.ws.send(JSON.stringify({ type: 'menu', open }))
    await got
  }
  await menu(lead, true)
  const at = room.time
  const f = next(lead.ws)
  h.advance(160)
  const snap = await f
  assert.ok(snap.paused && snap.menuPaused)
  assert.equal(room.time, at)
  await menu(lead, false)
  h.advance(160)
  assert.ok(room.time > at)
  await menu(lead, true)
  const guest = await h.enter(b.cookie, 587)
  assert.ok(!guest.packet.frame.paused && !room.paused)
  await menu(lead, true)
  assert.ok(!room.paused)
  const owner = [...room.party.keys()][0]
  room.setPaused(owner, true, 420)
  await menu(guest, false)
  await menu(lead, false)
  assert.ok(room.paused)
  await disconnect(lead)
  assert.ok(!room.paused)
  await menu(guest, true)
  assert.ok(room.paused)
  await disconnect(guest)
  assert.ok(!room.paused)
})
