import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { localMusic } from '../server/music.mjs'
import { frameIndex } from '../server/frames.mjs'
import { cues, Rotation } from '../src/music/cues.ts'
import { MusicDirector } from '../src/music/director.ts'
import { blockAt, lobbyMusic } from '../src/music/lobby.ts'
import { cuePosition, Soundtrack } from '../src/music/player.ts'
import { advanceCharge, secondsToStrike } from '../src/worm.ts'
import { newWar, siegeLength } from '../src/campaign/state.ts'
import { city, burrows } from '../src/landmarks.ts'

// Only container headers and inert padding. No recordings required in CI.
function fixture() {
  const data = Buffer.alloc(10 + 7 + 417 + 627 + 417 + 626)
  data.write('ID3')
  data[9] = 7
  for (const [pos, header] of [
    [17, 0x90],
    [17 + 417, 0xb2],
    [17 + 417 + 627, 0x90],
    [17 + 417 + 627 + 417, 0xb0],
  ]) {
    data.set([255, 251, header, 0], pos)
  }
  data.write('Xing', 17 + 36)
  return data
}
test('the variable rate index skips ID3 and Xing and counts padded frames by samples', () => {
  const seek = frameIndex(fixture())
  assert.equal(seek(0), 434)
  assert.equal(seek(26), 1061)
  assert.equal(seek(52), 1478)
  assert.equal(seek(79), undefined)
  assert.equal(frameIndex(Buffer.alloc(40)), undefined)
})

test('only the local listener can stream numbered tracks, with ranges relative to a cue', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'sirocco-music-'))
  const dir = join(root, 'Hans Zimmer 2', 'album')
  await mkdir(dir, { recursive: true })
  const data = fixture()
  await writeFile(join(dir, '06 - A test.mp3'), data)
  await writeFile(join(dir, '99 - Not an album track.mp3'), data)
  await writeFile(join(dir, 'cover.jpg'), 'no')
  await symlink(join(dir, 'cover.jpg'), join(dir, '04 - Skip.mp3'))
  let now = 12_300
  const music = localMusic(root, undefined, () => now)
  const server = createServer((req, res) => music(req, res, () => res.end('fallback')))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(async () => {
    server.closeAllConnections()
    server.close()
    await rm(root, { force: true, recursive: true })
  })
  const read = (key = '', headers = {}, method = 'GET') =>
    fetch('http://127.0.0.1:' + server.address().port + '/api/music' + key, { headers, method })
  assert.deepEqual(await (await read()).json(), { 206: 'A test' })
  assert.equal(
    (await read('/206?from=26', {}, 'HEAD')).headers.get('content-length'),
    String(data.length - 1061),
  )
  const part = await read('/206?from=26', { range: 'bytes=0-1' })
  assert.equal(part.status, 206)
  assert.equal(part.headers.get('content-range'), 'bytes 0-1/' + (data.length - 1061))
  assert.deepEqual(Buffer.from(await part.arrayBuffer()), data.subarray(1061, 1063))
  const end = await read('/206', { range: 'bytes=-4' })
  assert.deepEqual(Buffer.from(await end.arrayBuffer()), data.subarray(-4))
  for (const range of ['bytes=8-4', 'bytes=8000-', 'bytes=0-1,5-9', 'bytes=-0'])
    assert.equal((await read('/206', { range })).status, 416)
  for (const key of ['/206%2F..', '/204', '/299', '/206?from=-6', '/206.mp3'])
    assert.equal((await read(key)).status, 404)
  assert.equal((await read('/206?from=999')).status, 416)
  // Only a designated title can be heard before joining a world. A lobby
  // player cannot request another track or offset via a query string.
  assert.equal((await read('/lobby')).status, 404)
  const title = Buffer.concat([data, ...Array(1024).fill(data.subarray(434))])
  const offset = frameIndex(title)(28000)
  assert.ok(offset > 0)
  await writeFile(join(dir, '05 - Opening.mp3'), title)
  await read()
  const lobby = await read('/lobby', { range: 'bytes=0-15' })
  assert.equal(lobby.status, 206)
  assert.equal(lobby.headers.get('content-range'), 'bytes 0-15/' + (title.length - offset))
  assert.deepEqual(Buffer.from(await lobby.arrayBuffer()), title.subarray(offset, offset + 16))
  assert.equal((await read('/lobby?from=0')).status, 404)
  // Everyone with lobby access gets one common timeline. Checking the
  // full library in the meantime doesn't reset that clock.
  const clock = () => read('/lobby', { accept: 'application/json' })
  const response = await clock()
  assert.equal(response.headers.get('vary'), 'Accept')
  const loop = await response.json()
  assert.equal(loop.elapsed, 0)
  assert.equal(loop.parts[0].from, 0)
  assert.equal(loop.parts.at(-1).to, title.length - offset - 1)
  assert.ok(loop.parts.length > 3)
  const seek = frameIndex(title)
  for (const [i, part] of loop.parts.entries()) {
    const { from, to, skip } = part
    const packet = await read('/lobby', { range: 'bytes=' + from + '-' + to })
    assert.equal(packet.status, 206)
    assert.equal(packet.headers.get('vary'), 'Accept')
    const bytes = Buffer.from(await packet.arrayBuffer())
    assert.deepEqual(bytes, title.subarray(offset + from, offset + to + 1))
    // Skip decoder lead-in frames. The first audible sample of each
    // block must hit its intended time even with varying bitrates.
    const subIndex = frameIndex(bytes)
    assert.equal(subIndex(skip * 1000) + from + offset, seek(28000 + i * loop.stride * 1000))
    if (i) assert.ok(loop.parts[i - 1].to > from)
  }
  now += 13_550
  await read()
  const later = await (await clock()).json()
  assert.deepEqual(later, { ...loop, elapsed: 13.55 })
  assert.deepEqual(blockAt(loop, later.elapsed), blockAt(later, later.elapsed))
  assert.equal(blockAt(loop, later.elapsed).part, loop.parts[1])
  assert.equal(blockAt(loop, loop.duration - 0.001).end, loop.duration)
  assert.equal(blockAt(loop, loop.duration).part, loop.parts[0])
  assert.equal(blockAt(loop, loop.duration * 2 + 1).at, loop.duration * 2)
  assert.equal((await read('/206', {}, 'POST')).status, 405)
  assert.equal((await read('/206', { origin: 'https://unrelated.example' })).status, 404)
  for (const [remoteAddress, host, site] of [
    ['10.0.0.2', 'localhost', 'same-origin'],
    ['127.0.0.1', 'rebound.example', 'same-origin'],
    ['::1', 'localhost', 'cross-site'],
  ]) {
    const res = {
      setHeader() {},
      writeHead(code) {
        this.status = code
      },
      end(body) {
        this.body = body
      },
    }
    const req = {
      url: '/api/music',
      method: 'GET',
      headers: { host, 'sec-fetch-site': site },
      socket: { remoteAddress },
    }
    await music(req, res)
    assert.equal(res.body, '{}')
    await music({ ...req, url: '/api/music/206' }, res)
    assert.equal(res.status, 404)
    res.status = undefined
    await music(
      { ...req, url: '/api/music/lobby', headers: { ...req.headers, accept: 'application/json' } },
      res,
    )
    assert.equal(res.status, 404)
  }
})

test('all three cue sheets are playable, with alternate passages for a partial library', () => {
  const ids = new Set()
  for (const group of Object.values(cues))
    for (const c of group) {
      assert.ok(c.start >= 0 && c.end > c.start && c.gain > 0)
      if (c.accent !== undefined) assert.ok(c.accent > c.start && c.accent < c.end)
      ids.add(c.id)
    }
  assert.equal(ids.size, 63)
  const r = new Rotation(),
    third = new Map([[305, 'Heartbeat']])
  assert.equal(r.pick('thirst', third).id, 305)
  assert.equal(r.pick('thirst', third).id, 305)
  assert.equal(r.pick('arena', third), undefined)
  const full = new Rotation()
  const both = new Map([
    [101, 'A'],
    [107, 'B'],
  ])
  assert.equal(full.pick('thirst', both).id, 101)
  assert.equal(full.pick('thirst', both).id, 107)
  assert.equal(full.pick('thirst', both).id, 101)
})

function field() {
  return {
    player: { x: 0, z: 0 },
    time: 200,
    rate: 1,
    water: 1,
    night: 0,
    indoor: 0,
    spice: 0,
    front: 9000,
    rumble: 0,
    riding: false,
    flight: { active: false, threat: 0 },
    battle: { flashes: [], hot: 0, injury: 0, rockets: [] },
    charges: [],
    ritual: { active: false, drink: 0 },
  }
}
function worm(values = {}) {
  return {
    x: 0,
    z: -240,
    dx: 0,
    dz: 1,
    radius: 31,
    remaining: 240,
    speed: 20,
    age: 12,
    dive: 0,
    locked: false,
    ...values,
  }
}
test('music tracks the actual strike clock through cruise and lock for both paths', () => {
  for (const [below, remaining, speed, radius, seconds] of [
    [true, 705, 20, 52, 36],
    [false, 565, 21, 19, 29],
    [true, 285, 19, 88, undefined],
    [false, 200, 30, 40, 72],
  ]) {
    const w = worm({
      z: -remaining,
      remaining,
      radius,
      age: 0,
      below,
      speed,
      strikeAt: seconds,
      harvest: !seconds,
    })
    const desert = { conditions: () => ({ worm: 1, drum: 0, rock: false }) }
    const hero = { x: 0, z: 0, airborne: false, free: false }
    const step = 1 / 60
    let result, last
    for (let i = 0; i < 60 * 80 && !result; i++) {
      last = secondsToStrike(w)
      result = advanceCharge(w, step, desert, hero, desert.conditions(), 0, 0)
    }
    assert.equal(result, 'caught')
    assert.ok(Math.abs(last) < 0.04)
  }
  const f = field(),
    w = worm({ below: true, harvest: true })
  f.charges = [w]
  const d = new MusicDirector(),
    cue = cues.harvester[0]
  assert.equal(d.select(f, 0).lead, 12)
  f.rate = 4
  const call = d.select(f, 1)
  assert.equal(call.lead, 3)
  assert.equal(cuePosition(cue, call.lead) + call.lead, cue.accent)
  assert.equal(cuePosition(cue, 1000), cue.start)
  assert.equal(cuePosition(cue, -800), cue.end - 3)
})
test('the musical focus survives a swarm, ignores remote and diving worms and recognizes a ride', () => {
  const s = field(),
    d = new MusicDirector()
  const a = worm(),
    b = worm({ below: true, remaining: 230 })
  s.charges = [worm({ x: 4200 }), worm({ dive: 1 }), worm({ hooks: {} })]
  assert.equal(d.select(s, 0).scene, 'desert')
  s.charges.push(a)
  assert.equal(d.select(s, 2).scene, 'worm')
  s.charges.push(b)
  assert.equal(d.select(s, 3).event, a)
  b.remaining = 33
  assert.equal(d.select(s, 4).event, b)
  b.dive = 1
  a.hooks = {}
  s.riding = true
  assert.equal(d.select(s, 5).scene, 'ride')
  s.player = { x: -5280, z: -3420 }
  assert.equal(d.select(s, 6).scene, 'crossing')
})
test('water warnings and combat have release thresholds, not rapid retriggers', () => {
  const s = field(),
    d = new MusicDirector()
  s.water = 0.14
  assert.equal(d.select(s, 0).scene, 'thirst')
  s.water = 0.16
  assert.equal(d.select(s, 2).scene, 'thirst')
  s.water = 0.05
  assert.equal(d.select(s, 3).scene, 'critical')
  s.battle.flashes.push({ from: s.player, to: s.player, mine: true, kind: 'lasgun' })
  assert.equal(d.select(s, 4).scene, 'combat')
  s.battle.flashes = []
  assert.equal(d.select(s, 9).scene, 'combat')
  assert.equal(d.select(s, 14).scene, 'critical')
  s.water = 0.8
  assert.equal(d.select(s, 15).scene, 'critical')
  assert.equal(d.select(s, 18).scene, 'desert')
  s.night = 1
  assert.equal(d.select(s, 19).scene, 'desert')
  assert.equal(d.select(s, 29).scene, 'desert')
  assert.equal(d.select(s, 47).scene, 'night')
  s.flight.active = true
  s.flight.threat = 0.7
  assert.equal(d.select(s, 30).scene, 'dogfight')
})
test('an old injury is quiet on rejoin and only a fresh wound brings back combat', () => {
  const s = field(),
    d = new MusicDirector()
  s.battle.injury = 0.37
  assert.equal(d.select(s, 1).scene, 'desert')
  s.battle.injury = 0.6
  assert.equal(d.select(s, 5).scene, 'combat')
  assert.equal(d.select(s, 11).scene, 'combat')
  d.select(s, 13)
  assert.equal(d.select(s, 19).scene, 'desert')
  assert.equal(d.select(s, 70).scene, 'desert')
})

test('geography, ritual, campaign and siege cues follow this player and the shared calendar', () => {
  const s = field(),
    scene = () => new MusicDirector().select(s, 0)
  s.indoor = 1
  s.player = burrows[0]
  assert.equal(scene().scene, 'sietch')
  s.ritual.active = true
  assert.equal(scene().scene, 'ritual')
  s.ritual.drink = 2
  assert.ok(Math.abs(scene().lead - 2.47) < 0.001)
  s.ritual.active = false
  s.indoor = 0
  const w = (s.war = newWar(1))
  s.player = city
  s.time = w.invasion + 25
  assert.equal(scene().scene, 'invasion')
  s.time = w.occupied + 15
  assert.equal(scene().scene, 'occupation')
  w.siege = { index: 0, at: s.time - 24, id: 'one' }
  s.player = burrows[0]
  assert.equal(scene().lead, siegeLength - 24)
  w.siege.razed = s.time
  assert.equal(scene().scene, 'loss')
  s.player = city
  w.rallyAt = s.time
  assert.equal(scene().scene, 'liberation')
  w.victory = s.time
  assert.equal(scene().scene, 'victory')
  w.burners.push({ ...city, at: s.time + 8 })
  assert.equal(scene().lead, 8)
})

test('the next approaching worm takes over once the first one has struck', () => {
  const a = worm({ locked: true, remaining: 5 }),
    b = worm({ below: true, remaining: 68 })
  const d = new MusicDirector(),
    s = field()
  s.charges = [a, b]
  assert.equal(d.select(s, 0).event, a)
  a.remaining = -24
  assert.equal(d.select(s, 1.45).event, b)
})

test('a stationary belt has no countdown, a moving storm has one', () => {
  const d = new MusicDirector(),
    s = field()
  s.rumble = 0.73
  s.front = undefined
  assert.deepEqual(d.select(s, 0), { scene: 'storm', lead: undefined })
  s.front = 594
  s.rate = 2
  assert.deepEqual(d.select(s, 1), { scene: 'storm', lead: 13.5 })
})

function saveGlobals(t, ...names) {
  const original = new Map(names.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]))
  t.after(() => {
    for (const [k, desc] of original) {
      if (desc) Object.defineProperty(globalThis, k, desc)
      else delete globalThis[k]
    }
  })
}

test('staggered lobby arrivals, mute, late decoding and tab resume follow one clock', async (t) => {
  saveGlobals(t, 'window', 'document', 'AudioContext', 'fetch', 'performance')
  let elapsed = 1,
    delay = 0
  const clocks = [],
    fades = [],
    intervals = new Set()
  const flush = () => new Promise((resolve) => setImmediate(resolve))
  globalThis.performance = { now: () => elapsed * 1000 }
  globalThis.document = new EventTarget()
  globalThis.window = {
    setTimeout: (fn) => fades.push(fn),
    setInterval(fn) {
      intervals.add(fn)
      return fn
    },
    clearInterval: (fn) => intervals.delete(fn),
  }
  globalThis.fetch = async (_, { headers }) =>
    headers.Range
      ? new Response(new Uint8Array(1), { status: 206 })
      : Response.json({
          elapsed,
          processing: 0,
          duration: 18,
          stride: 9,
          parts: [
            { from: 0, to: 99, skip: 0 },
            { from: 94, to: 198, skip: 0.25 },
          ],
        })
  globalThis.AudioContext = class extends EventTarget {
    starts = []
    born = elapsed
    state = 'running'
    constructor() {
      super()
      clocks.push(this)
    }
    get currentTime() {
      return elapsed - this.born
    }
    async suspend() {
      this.state = 'suspended'
    }
    async resume() {
      this.state = 'running'
    }
    async close() {
      this.state = 'closed'
    }
    async decodeAudioData() {
      elapsed += delay
      delay = 0
      return {}
    }
    createGain() {
      const gain = {
        value: 0,
        setValueAtTime() {},
        linearRampToValueAtTime(v) {
          this.value = v
        },
      }
      this.volume ??= gain
      return { gain, connect: (dest) => dest }
    }
    createBufferSource() {
      return {
        connect: (dest) => dest,
        stop() {},
        start: (when, offset) => this.starts.push({ when, offset }),
      }
    }
  }
  async function join(level) {
    const button = Object.assign(new EventTarget(), { querySelector: () => ({}), setAttribute() {} })
    const music = lobbyMusic(button, level)
    await flush()
    return {
      click: async () => {
        button.dispatchEvent(new Event('click'))
        await flush()
      },
      ...music,
    }
  }
  const a = await join(0.42)
  elapsed = 4
  delay = 0.8
  const b = await join(0.175)
  const [first, second] = clocks
  const at = (ctx) => {
    const { when, offset } = ctx.starts.at(-1)
    return offset + ctx.currentTime - when
  }
  assert.ok(Math.abs(at(first) - 4.8) < 1e-6)
  assert.ok(Math.abs(at(first) - at(second)) < 1e-6)
  assert.deepEqual(
    clocks.map((ctx) => ctx.volume.value),
    [0.42, 0.175],
  )
  await a.click()
  assert.equal(first.state, 'suspended')
  assert.equal(second.state, 'running')
  elapsed = 11
  await a.click()
  // Two seconds into the second block, after its decoder lead-in.
  assert.ok(Math.abs(at(first) - 2.25) < 1e-6)
  await b.click()
  document.hidden = true
  document.dispatchEvent(new Event('visibilitychange'))
  await flush()
  elapsed = 21
  document.hidden = false
  document.dispatchEvent(new Event('visibilitychange'))
  await flush()
  assert.ok(Math.abs(at(first) - 3) < 1e-6)
  assert.equal(second.state, 'suspended')
  assert.equal(second.starts.length, 1)
  a.stop()
  b.stop()
  assert.equal(intervals.size, 0)
  assert.equal(first.volume.value, 0)
  for (const finish of fades) finish()
  assert.ok(clocks.every((ctx) => ctx.state === 'closed'))
})

async function player(t, library) {
  saveGlobals(t, 'window', 'Audio', 'fetch')
  let frozen
  globalThis.window = {
    setTimeout(fn) {
      frozen = fn
      return 1
    },
    clearTimeout() {
      frozen = undefined
    },
  }
  globalThis.Audio = class {
    currentTime = 0
    playbackRate = 1
    readyState = 4
    paused = true
    async play() {
      this.paused = false
    }
    pause() {
      this.paused = true
    }
    load() {
      this.currentTime = 0
    }
    removeAttribute() {
      this.src = ''
    }
  }
  globalThis.fetch = async () => ({ ok: true, json: async () => library })
  const ctx = {
    currentTime: 0,
    createGain() {
      return {
        gain: {
          value: 0,
          setTargetAtTime(value) {
            this.value = value
          },
        },
        connect(destination) {
          return destination
        },
      }
    },
    createMediaElementSource() {
      return this.createGain()
    },
  }
  const music = new Soundtrack(ctx, ctx.createGain())
  music.volume = 0.6
  await new Promise((resolve) => setImmediate(resolve))
  const at = (sec, scene, other = {}) => {
    ctx.currentTime = sec
    music.update({ scene, ...other })
    return music.current
  }
  return { at, music, freeze: () => frozen?.() }
}

test('exploration leaves intentional silence, danger interrupts it and pausing keeps the playhead', async (t) => {
  const { at, music, freeze } = await player(t, { 102: 'A', 117: 'B', 101: 'Pulse', 221: 'Battle' })
  const first = at(0, 'desert')
  const title = music.label
  at(4, 'desert')
  first.media.currentTime = first.cue.end - first.offset
  at(100, 'desert')
  assert.equal(music.label, '4 tracks')
  assert.equal(at(109, 'desert').cue, undefined)
  assert.ok(at(128, 'desert').cue)
  assert.notEqual(music.label, title)
  const other = music.current
  other.media.currentTime = other.cue.end - other.offset
  at(250, 'desert')
  const pulse = at(251, 'thirst')
  pulse.media.currentTime = 2
  at(253, 'thirst')
  assert.equal(music.label, 'Pulse')
  assert.equal(music.heartbeat, 0.6)
  music.pause()
  freeze()
  assert.equal(pulse.media.paused, true)
  assert.equal(music.heartbeat, 0)
  at(400, 'thirst')
  assert.equal(pulse.media.currentTime, 2)
  assert.equal(pulse.media.paused, false)
  assert.equal(at(401, 'combat').cue.id, 221)
  assert.equal(music.heartbeat, 0)
  assert.equal(music.previous.cue.id, 101)
  at(403, 'combat')
  assert.equal(music.previous.cue, undefined)
})

test('an interrupted fade keeps the louder deck, and missing or broken tracks cannot loop', async (t) => {
  const { at, music } = await player(t, {
    221: 'Fight',
    101: 'Thirst',
    108: 'Charge',
    312: 'Alternative',
  })
  at(0, 'combat')
  at(4, 'combat')
  at(4.1, 'thirst')
  at(4.25, 'thirst')
  const head = at(4.3, 'worm', { lead: 25 })
  assert.equal(music.previous.cue.id, 221)
  assert.equal(head.position, 225.35 - 25)
  head.media.error = { code: 4 }
  assert.equal(at(4.4, 'worm', { lead: 24.9 }).cue.id, 312)
  head.media.error = undefined
  at(7, 'worm', { lead: 22.3 })
  at(8, 'arena')
  assert.equal(music.current.cue, undefined)
  assert.equal(music.previous.cue, undefined)
  assert.equal(music.label, '3 tracks')
  assert.equal(at(9, 'combat').cue.id, 221)
})

test('waiting for revival keeps the opening lament beyond 18 seconds and continues into a second selection', async (t) => {
  const { at, music } = await player(t, { 314: 'Lament', 313: 'Children', 102: 'Desert' })
  const loss = at(0, 'loss')
  assert.equal(loss.cue.id, 314)
  loss.media.currentTime = 28
  assert.equal(at(28, 'loss').cue.id, 314)
  assert.equal(loss.media.paused, false)
  loss.media.currentTime = loss.cue.end - loss.offset - 1.25
  assert.equal(at(45, 'loss').cue.id, 313)
  assert.equal(music.previous.cue.id, 314)
  music.pause(true)
  assert.ok(cues.desert.includes(at(45.1, 'desert').cue))
})

test('the closing passage releases both streams so revival starts a new phrase', async (t) => {
  const { at, music, freeze } = await player(t, { 314: 'Lament', 102: 'Desert' })
  const loss = at(0, 'loss')
  at(17, 'loss')
  music.pause(true)
  freeze()
  assert.equal(loss.media.src, '')
  assert.equal(music.previous.cue, undefined)
  assert.equal(at(300, 'desert').cue.id, 102)
  assert.equal(music.previous.cue, undefined)
})

import { PartyScore } from '../server/score.ts'
test('a world pause preserves the shared cue through a long break', () => {
  const score = new PartyScore()
  const library = new Map([[311, 'strike']])
  const room = { history: { releasedAt: 30 }, time: 31, paused: false }
  const start = score.sample(room, 10, library)
  room.paused = true
  const held = score.sample(room, 12, library)
  assert.equal(held.position, start.position + 2)
  assert.deepEqual(score.sample(room, 150, library), held)
  room.paused = false
  assert.deepEqual(score.sample(room, 200, library), held)
  assert.equal(score.sample(room, 203, library).position, held.position + 3)
})

test('party playhead advances for late arrivals and aligns a new event', () => {
  const score = new PartyScore()
  const library = new Map([
    [102, 'desert'],
    [311, 'strike'],
  ])
  const start = score.play({ scene: 'desert' }, 100, library)
  const late = score.play({ scene: 'desert' }, 108, library)
  assert.equal(late.serial, start.serial)
  assert.equal(late.position - start.position, 8)
  const strike = score.play({ scene: 'atomic', lead: 5 }, 110, library)
  assert.equal(strike.serial, start.serial + 1)
  assert.equal(strike.position, 184.95)
})
