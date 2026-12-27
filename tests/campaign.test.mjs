import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Room } from '../server/room.ts'
import { Snapshot } from '../server/snapshot.ts'
import { act } from '../server/commands.ts'
import { exposure, checkBurners } from '../server/equipment.ts'
import { award, has, draw } from '../src/journey.ts'
import { STEP_SECONDS } from '../src/online/protocol.ts'
import { DAY, START, heavens } from '../src/cycle.ts'
import { burrows, city, under } from '../src/landmarks.ts'
import { frontAt, stormAt, stormExposure } from '../src/storm.ts'
import { haul } from '../src/riding.ts'
import { welcome, dispatches } from '../src/campaign/talk.ts'
import {
  scouts,
  siegeUnderway,
  castGuide,
  objective,
  newWar,
  approach,
  chapter,
  cityAge,
  elapsedAt,
  orderReady,
  rally,
  strength,
  blindness,
  fuse,
  siegeLength,
  invasionLength,
} from '../src/campaign/state.ts'
import {
  battleClock,
  flightLine,
  infantry,
  pairs,
  aircraftCount,
  barrage,
  shotInterval,
  stationFall,
  cliffTargets,
  siegeShot,
  muzzle,
} from '../src/campaign/battle.ts'
import {
  belt,
  headwind,
  trail,
  council,
  crossing,
  landing,
  inSouth,
  passage,
  latitude,
} from '../src/campaign/atlas.ts'
import { machinery } from '../src/works/machinery.ts'
import { haulCycle } from '../src/works/operation.ts'
import { bombardment, missilePosition } from '../src/campaign/bombardment.ts'
import { emplacements, defenceId } from '../src/campaign/cover.ts'
import { fieldSound } from '../src/campaign/acoustics.ts'
import { rehearsal } from '../src/campaign/rehearsal.ts'

const here = (room, t, { x, z }, yaw = 0) => {
  Object.assign(t.p, {
    x,
    z,
    y: room.field.floor(x, z),
    pitch: 0,
    yaw,
    vx: 0,
    vy: 0,
    vz: 0,
    airborne: false,
    mounted: false,
    floating: false,
  })
  t.syncTarget()
}
function world(seed = 7109) {
  const room = new Room(seed)
  const a = room.join('a', 'woman', 0),
    b = room.join('b', 'man', 0)
  here(room, a, { x: -4, z: 101 })
  here(room, b, { x: -5, z: 99 })
  return { room, w: room.war, a, b }
}
function at(room, time) {
  room.time = time - STEP_SECONDS
  room.tick(50)
}

test('the assault falls on the first night and a shorter peace usually buys more time', () => {
  const delays = [[], []],
    orders = new Set()
  for (let i = 0; i < 512; i++) {
    const w = newWar(i)
    assert.deepEqual(w, newWar(i))
    assert.equal(chapter(w, START), 'peace')
    assert.equal(chapter(w, w.invasion), 'invasion')
    const peace = (w.invasion - START) / DAY
    const delay = (w.nextSiege - w.occupied) / DAY
    assert.ok(peace >= 13.5 / 24 - 1e-6 && peace < 20.5 / 24)
    assert.ok(delay >= 1 - 1e-6 && delay <= 3 + 1e-6)
    assert.ok(heavens(w.invasion, 0).solar.y < 0)
    assert.ok(heavens(w.occupied, 0).solar.y < 0)
    assert.equal(w.occupied, w.invasion + invasionLength)
    assert.equal(chapter(w, w.occupied), 'occupation')
    assert.equal(new Set(w.sieges).size, burrows.filter((b) => !b.vault).length)
    assert.ok(w.sieges.every((k) => !burrows[k].vault))
    assert.ok(w.nextPatrol > w.occupied && w.nextAmbush > w.occupied)
    delays[Number(peace >= 17 / 24)].push(delay)
    orders.add(w.sieges.join())
  }
  const avg = (a) => a.reduce((x, y) => x + y) / a.length
  assert.ok(avg(delays[0]) > avg(delays[1]) + 0.5)
  assert.ok(orders.size > 12)
})

test('a world from before the campaign keeps its calendar and gets a complete opening phase once', () => {
  const original = new Room(47)
  for (let hour = 0; hour < 24; hour++) {
    const saved = structuredClone(original.save())
    saved.time = (13 + hour / 24) * DAY
    delete saved.war
    const r = new Room(47, saved)
    assert.equal(r.time, saved.time)
    assert.ok(r.war.invasion - r.time >= 240 && r.war.invasion - r.time < 240 + DAY)
    assert.ok(heavens(r.war.invasion, r.calendar).solar.y < 0)
    const start = r.war.invasion
    r.time = r.war.occupied + 12
    const resumed = new Room(47, structuredClone(r.save()))
    assert.equal(resumed.war.invasion, start)
    assert.equal(chapter(resumed.war, resumed.time), 'occupation')
  }
})

test('roaming storms keep returning at irregular intervals independently of the crossing', () => {
  const dates = []
  for (let t = 0; t < 24000; t++)
    if (frontAt(729, t, 10) <= 10 && frontAt(729, t - 1, 10) > 10) dates.push(t)
  assert.ok(dates.length >= 9)
  assert.ok(new Set(dates.slice(1).map((t, i) => t - dates[i])).size >= 7)
  for (const t of dates) {
    const { x, z } = crossing
    assert.equal(stormExposure(stormAt(729, t, 10, undefined, 0), 10, 0).wind, 1)
    assert.equal(stormExposure(stormAt(729, t, z, undefined, x), z, x).wind, 1)
  }
})

test('an unbroken hold never freezes a shell or skips the next order', () => {
  const w = newWar(951),
    start = (w.rallyAt = w.occupied + 589)
  assert.equal(cityAge(w, start + 72), 66)
  const a = battleClock(w, start + 453),
    b = battleClock(w, start + 453.4)
  assert.ok(orderReady(w, start + 453))
  assert.notEqual(flightLine(a, 131).x, flightLine(b, 131).x)
  assert.equal(elapsedAt(w, 69), Infinity)
  const launch = Math.floor(a.now / shotInterval)
  const shots = Array.from({ length: 14 }, (_, i) => barrage(a, launch - i)).filter(Boolean)
  assert.ok(shots.length > 3)
  for (const shot of shots) {
    assert.ok(shot.start > 448 && shot.start <= 453)
    assert.deepEqual(shot, barrage(b, shot.index))
  }
  w.orders.push(start + 470)
  assert.equal(cityAge(w, start + 460), 66)
  assert.equal(cityAge(w, start + 473), 69)
  assert.equal(elapsedAt(w, 69), 473)
  assert.equal(orderReady(w, start + 473), false)
  w.orders.push(start + 550)
  assert.equal(cityAge(w, start + 552), 136)
  assert.equal(elapsedAt(w, 136), 552)
  assert.equal(cityAge(w, start + 1000), 245)
})

test('battle formations are deterministic, split across the houses and remember player kills', () => {
  const w = newWar(7109)
  const t = w.invasion + 92,
    c = battleClock(w, t)
  const planes = Array.from({ length: aircraftCount }, (_, i) => flightLine(c, i)).filter(Boolean)
  assert.ok(planes.length > 200)
  assert.deepEqual(new Set(planes.map((m) => m.team)), new Set(['iron', 'hawk', 'legion']))
  const army = []
  for (let i = 0; i < pairs; i++)
    for (const inv of [true, false]) {
      const f = infantry(c, w, i, inv, t)
      if (f) army.push(f)
    }
  assert.ok(army.length > 1000)
  assert.equal(new Set(army.map((f) => f.id)).size, army.length)
  assert.ok(army.some((f) => f.swing > 0 && f.fall === 0))
  const live = army.find((f) => f.team === 'iron' && f.fall === 0)
  const id = Number(live.id.split('-').at(-1))
  w.casualties[live.id] = t
  assert.equal(infantry(c, w, Math.floor(id / 2), true, t + 2).fall, 1)
  assert.equal(infantry(c, w, Math.floor(id / 2), true, t + 22), undefined)
})

test('the stone burner uses distance, facing, pitch, physical cover and previous scars', () => {
  const burner = { x: 0, z: 0, y: 1, at: 95 }
  const world = { trace: (_, __, d) => d, sample: () => 0 }
  const face = (z, yaw = 0, pitch = 0, last) =>
    exposure(burner, { x: 0, z: -z, y: 1 }, yaw, pitch, world, last)
  const near = face(7),
    mid = face(130),
    far = face(291)
  assert.equal(near.scar, 1)
  assert.equal(blindness(near, 10000), 1)
  assert.equal(blindness(near, 89), 0)
  assert.ok(mid.scar > 0 && mid.scar < 1)
  assert.equal(blindness(mid, 10000), mid.scar)
  assert.equal(far.scar, 0)
  assert.equal(blindness(far, 95), 1)
  assert.equal(blindness(far, 150), 0)
  assert.equal(face(1, Math.PI).scar, 0)
  assert.ok(face(90, 0, 1.4).white < 0.15)
  assert.equal(face(700), undefined)
  assert.equal(face(200, 0, 0, near).scar, 1)
  world.trace = () => 3
  assert.equal(face(9), undefined)
  world.trace = (_, __, d) => d
  world.sample = (_, z) => (z < -5 && z > -7 ? 10 : 0)
  assert.equal(face(20), undefined)
})

test('a host countdown is spent once, seen by both players, and persists across a restart', () => {
  const { room, w, a, b } = world()
  const first = new Snapshot(),
    second = new Snapshot()
  const place = { x: city.x + 276, z: city.z }
  here(room, a, place, Math.PI / 2)
  here(room, b, { x: place.x - 2, z: place.z }, -Math.PI / 2)
  act(room, a, { kind: 'burner' })
  assert.equal(w.burners.length, 0)
  award(a.j, 'burner')
  act(room, a, { kind: 'burner' })
  assert.equal(w.burners.length, 0)
  act(room, a, { kind: 'cycle' })
  act(room, a, { kind: 'burner' })
  assert.equal(w.burners.length, 1)
  assert.equal(w.burners[0].at, room.time + fuse)
  assert.equal(has(a.j, 'burner'), false)
  assert.deepEqual(first.frame(room, a).ledger.war, second.frame(room, b).ledger.war)
  room.time += fuse - 0.001
  checkBurners(room)
  assert.equal(a.sight, undefined)
  const saved = JSON.parse(JSON.stringify(room.save()))
  assert.equal(new Room(room.seed, saved).war.burners[0].at, w.burners[0].at)
  room.time += 0.01
  checkBurners(room)
  assert.ok(a.sight?.scar > 0.75)
  assert.equal(b.sight?.scar ?? 0, 0)
  b.p.yaw = Math.PI / 2
  checkBurners(room)
  assert.equal(b.sight?.scar ?? 0, 0)
  assert.ok(first.frame(room, a).self.sight.scar > 0.75)
  assert.deepEqual(a.save().sight, a.sight)
})

test('only recovered harnesses hover and an active harness never doubles as a worm mount', () => {
  const { room, a } = world()
  act(room, a, { kind: 'float' })
  assert.equal(a.p.floating, false)
  award(a.j, 'suspensor')
  const floor = a.p.y
  act(room, a, { kind: 'float' })
  a.keys.add('Space')
  for (let i = 0; i < 40; i++) room.tick(100)
  assert.ok(a.p.floating && a.p.y > floor + 5)
  assert.ok(new Snapshot().frame(room, a).self.floating)
  act(room, a, { kind: 'mount' })
  assert.equal(a.p.mounted, false)
  act(room, a, { kind: 'float' })
  assert.equal(a.p.floating, false)
})

test('one tap launches one continuous jump and the down control dives and recovers', () => {
  const keys = new Set(['KeyW'])
  const h = { secured: true }
  let peak = 0
  for (let i = 0; i < 300; i++) {
    haul(h, 56, STEP_SECONDS, keys)
    peak = Math.max(h.heave, peak)
  }
  assert.ok(peak > 1 && peak < 2)
  assert.equal(h.heave, 0)
  keys.clear()
  keys.add('KeyS')
  for (let i = 0; i < 33; i++) haul(h, 56, STEP_SECONDS, keys)
  assert.ok(h.heave < -0.51)
  for (let i = 0; i < 80; i++) haul(h, 56, STEP_SECONDS, new Set())
  assert.ok(Math.abs(h.heave) < 0.002)
})

test('normal and occupied spice crews, drops, prevention and the shared delay ledger', () => {
  const { room, a, b, w } = world()
  here(room, a, { x: -186, z: 279 })
  at(room, START + 12)
  const defence = () => [...room.people.values()].filter((q) => q.post.role === 'guard')
  assert.ok(defence().length > 0 && defence().every((q) => q.local))
  assert.equal(room.field.sounds.find((m) => m.id === 'crawler').heavy, false)
  assert.equal(w.patrols.length, 0)
  w.nextPatrol = w.occupied + 3
  w.nextAmbush = w.occupied + 4000
  at(room, w.occupied + 4)
  assert.ok(defence().some((q) => !q.local))
  assert.ok(w.patrols.length === 1)
  const pin = w.patrols[0]
  assert.equal(
    defence().some((q) => q.post.id.startsWith('lance/')),
    false,
  )
  assert.ok(room.field.hulls.some((h) => h.id === pin.id))
  at(room, pin.at + 31)
  assert.equal(defence().filter((q) => q.post.id.startsWith('lance/')).length, pin.count)
  const deadline = w.nextSiege
  award(room.history, 'wreck/crawler@' + room.time.toFixed(3))
  room.tick(70)
  assert.ok(w.delay > 0)
  assert.equal(w.nextSiege - deadline, 440)
  assert.equal(new Snapshot().frame(room, b).ledger.war.delay, w.delay)
  const restored = new Room(room.seed, JSON.parse(JSON.stringify(room.save())))
  restored.join('a', 'woman', 0)
  restored.tick(100)
  assert.equal(restored.war.nextSiege, w.nextSiege)
  at(room, pin.at + 246)
  assert.equal(
    defence().some((q) => q.post.id.startsWith('lance/')),
    false,
  )
})

test('a ship down before the doors fall delays the siege, even after reload. The fleet eventually takes every hall', () => {
  const { room, w, a, b } = world()
  w.sieges = [0, 1, 3, 4]
  const hall = burrows[0]
  w.nextPatrol = w.nextAmbush = 100 * DAY
  here(room, a, under(hall, 1, -7))
  here(room, b, under(hall, 1, -209))
  for (let i = 1; i <= 3; i++) {
    at(room, w.nextSiege + 0.01)
    const s = w.siege
    assert.equal(s.index, 0)
    assert.equal(s.support, i === 3)
    assert.equal(w.attempts, i)
    assert.ok(room.field.hulls.some((h) => h.id === s.id))
    award(room.history, 'wreck/' + s.id + '@' + room.time.toFixed(3))
    room.tick(51)
    if (i < 3) assert.ok(s.stopped)
    else assert.ok(s.sunk)
    assert.deepEqual(w.lost, [])
  }
  const since = w.siege.at
  at(room, since + siegeLength + 1)
  assert.ok(!a.down && !b.down)
  assert.deepEqual(w.lost, [])
  const old = new Room(room.seed, JSON.parse(JSON.stringify(room.save())))
  const observer = old.join('first', 'man', 999)
  here(old, observer, under(hall, 1, -7))
  at(old, since + siegeLength + 33)
  assert.ok(observer.down)
  assert.deepEqual(old.war.lost, [0])
  at(room, since + siegeLength + 33)
  assert.ok(a.down && !b.down)
  assert.equal(room.field.dais(0), false)
  assert.ok(![...room.people.keys()].some((id) => id.startsWith(hall.name)))
  assert.ok(
    room.field.trace({ ...under(hall, 0, -172), y: hall.level + 2 }, { x: 0, y: 0, z: hall.turn }, 55) <
      26,
  )
  const force = strength(w, room.time)
  for (let i = 1; i < 4; i++) {
    at(room, w.nextSiege + 0.1)
    assert.equal(w.siege.index, w.sieges[i])
    at(room, w.siege.at + siegeLength + 0.1)
  }
  assert.deepEqual(w.lost, [0, 1, 3, 4])
  assert.ok(strength(w, room.time) > force)
  assert.ok(room.field.dais(2))
  const restored = new Room(room.seed, JSON.parse(JSON.stringify(room.save())))
  const newPlayer = restored.join('c', 'woman', 0)
  here(restored, newPlayer, under(hall, 0, -160))
  at(restored, restored.war.nextSiege + 3000)
  assert.equal(restored.war.siege, undefined)
  assert.equal(restored.field.dais(0), false)
  assert.ok(![...restored.people.keys()].some((id) => id.startsWith(hall.name)))
  here(restored, newPlayer, trail)
  act(restored, newPlayer, { kind: 'signal' })
  assert.ok(has(newPlayer.j, 'ride') && newPlayer.j.hooks)
  assert.ok(newPlayer.found.includes('thumper:pass'))
})

test('a mounted crossing delivers only the rider, council brings the party back, each order requires presence', () => {
  const { room, w, a, b } = world()
  room.time = w.occupied + 5
  here(room, a, crossing)
  here(room, b, crossing)
  assert.ok(latitude(a.p.x, a.p.z) > passage)
  room.tick(25)
  assert.ok(!inSouth(a.p))
  const worm = {
    x: a.p.x,
    z: a.p.z,
    dx: -1,
    dz: 0,
    age: 30,
    speed: 34,
    radius: 29,
    remaining: -25,
    below: false,
    dive: 0,
    locked: true,
  }
  room.worm.state.charges.push(worm)
  a.p.x += 17
  a.p.z += 30
  a.p.airborne = true
  award(a.j, 'ride')
  draw(a.j, 'hooks')
  assert.ok(a.riding.use(room.worm, a.p))
  room.campaign.finish(room)
  assert.equal(a.p.x, landing.x)
  assert.equal(a.p.mounted, false)
  assert.equal(a.riding.active, undefined)
  assert.ok(!inSouth(b.p))
  act(room, a, { kind: 'signal' })
  assert.equal(w.rallyAt, undefined)
  here(room, a, { x: council.x + 8, z: council.z })
  here(room, b, landing)
  act(room, a, { kind: 'signal' })
  assert.equal(chapter(w, room.time), 'liberation')
  assert.ok(!inSouth(a.p) && !inSouth(b.p))
  assert.notDeepEqual([a.p.x, a.p.z], [b.p.x, b.p.z])
  const epoch = w.rallyAt
  for (const [i, age] of [66, 134, 245].entries()) {
    here(room, a, rally[i])
    act(room, a, { kind: 'signal' })
    assert.equal(w.orders.length, i)
    at(room, epoch + age)
    act(room, b, { kind: 'signal' })
    assert.equal(w.orders.length, i)
    assert.ok(orderReady(w, room.time))
    act(room, a, { kind: 'signal' })
    assert.equal(w.orders.length, i + 1)
  }
  assert.equal(chapter(w, room.time), 'free')
  assert.equal(new Snapshot().frame(room, b).ledger.war.victory, room.time)
  at(room, room.time + DAY * 8)
  assert.equal(room.war.patrols.length, 0)
  assert.equal(room.war.siege, undefined)
  assert.ok([...room.people.values()].every((q) => q.local))
  const other = new Room(room.seed, JSON.parse(JSON.stringify(room.save())))
  assert.equal(chapter(other.war, other.time), 'free')
})

test('the first occupied cut changes the collision hull, clears the hoist and can be ambushed', () => {
  const { room, w, a } = world()
  const start = START + Math.ceil((w.occupied - START) / haulCycle) * haulCycle
  w.nextAmbush = start + 14
  w.nextPatrol = w.nextSiege = start + 1600
  here(room, a, { x: -164, z: 146 })
  at(room, start + 15)
  const engine = room.field.sounds.find((m) => m.id === 'crawler')
  assert.ok(engine.heavy)
  const machine = machinery(engine.site, room.field.ground, room.history, () => w.occupied)
  for (let k = 0; k < haulCycle; k += 2) {
    machine.step(start + k, [])
    const max = Math.max(...machine.truck.boxes.map((b) => b.high))
    const min = Math.min(...machine.aircraft.boxes.map((b) => b.low))
    assert.ok(max > engine.site.level + 49)
    assert.ok(max < min)
  }
  assert.equal(w.ambush?.id, 'crawler')
  at(room, w.ambush.at + 16.1)
  assert.ok(room.history.marks.some((k) => k.startsWith('wreck/crawler@')))
  at(room, w.ambush.at + 31)
  assert.equal(w.ambush, undefined)
  assert.ok(room.field.sounds.find((m) => m.id === 'crawler').stopped)
})

test('a full trip from the pass carries a rider across streamed tiles after the wild worm timeout', () => {
  const room = new Room(7109),
    a = room.join('rider', 'woman', 0)
  const yaw = Math.atan2(crossing.x - trail.x, crossing.z - trail.z)
  const worm = {
    x: trail.x - 120,
    z: trail.z,
    dx: Math.sin(yaw),
    dz: Math.cos(yaw),
    age: 255,
    speed: 34,
    radius: 29,
    remaining: -25,
    below: false,
    dive: 0,
    locked: true,
  }
  room.worm.state.charges.push(worm)
  room.worm.state.count++
  award(a.j, 'ride')
  draw(a.j, 'hooks')
  Object.assign(a.p, {
    x: worm.x + worm.dz * 30 - worm.dx * 17,
    z: worm.z - worm.dx * 30 - worm.dz * 17,
    yaw,
    airborne: true,
  })
  assert(a.riding.use(room.worm, a.p))
  Object.assign(worm.hooks, { time: 6, secured: true, roll: 0, speed: 0 })
  let throughWind = false
  for (let step = 0; step < 4000 && a.riding.active; step++) {
    a.inputAt = STEP_SECONDS * 1000 * step
    a.keys.clear()
    const h = worm.hooks
    const heading = Math.atan2(crossing.x - worm.x, crossing.z - worm.z) - Math.atan2(worm.dx, worm.dz)
    const lean = Math.max(-0.38, Math.min(0.38, 1.8 * heading)) - h.roll - 0.46 * h.speed
    if (Math.abs(lean) > 0.04) a.keys.add(lean < 0 ? 'KeyA' : 'KeyD')
    room.tick(a.inputAt)
    const { x, z } = a.p
    if (!inSouth(a.p) && latitude(x, z) > belt + 101) {
      assert.equal(stormExposure(stormAt(room.seed, room.time, z, undefined, x), z, x).wind, 1)
      throughWind = true
    }
  }
  assert(throughWind)
  assert.equal(a.down, undefined)
  assert.equal(a.riding.active, undefined)
  assert(inSouth(a.p))
  assert.equal(a.p.x, landing.x)
  assert(!worm.hooks)
})

test('South Pass is traversable from the cache with ordinary controls and a 60 m call', () => {
  const r = new Room(7109),
    a = r.join('pass', 'woman', 0),
    p = a.p
  const yaw = Math.atan2(crossing.x - trail.x, crossing.z - trail.z)
  here(r, a, { x: trail.x + 4, z: trail.z - 1 }, yaw)
  award(a.j, 'ride')
  act(r, a, { kind: 'signal' }, 0)
  assert(a.j.hooks)
  act(r, a, { kind: 'cycle' })
  assert.equal(a.j.tool, 'thumper')
  act(r, a, { kind: 'thumper', diameter: 60 }, 0)
  assert(a.j.hooks)
  const [w] = r.worm.state.charges
  assert(w?.thumper && !w.below)
  const hint = () => castGuide([w], p)
  assert.match(hint().heading, /Reach the flank/)
  let braced = false,
    cast = false,
    secured = false,
    leap = false
  for (let k = 1; k <= 9600 && !inSouth(p); k++) {
    const ms = STEP_SECONDS * 1000 * k
    a.inputAt = ms
    a.keys.clear()
    const h = w.hooks
    if (!cast) {
      const side = (p.x - w.x) * w.dz - (p.z - w.z) * w.dx
      if (!braced && side < 1.129 * w.radius) {
        a.keys.add('ShiftLeft')
        a.keys.add('KeyD')
      } else braced = true
      assert(!p.footing.down)
      if (hint()?.heading === 'Cast now') {
        act(r, a, { kind: 'jump' }, ms)
        act(r, a, { kind: 'mount' }, ms)
        assert.equal(a.riding.active, w)
        cast = true
      }
    } else {
      assert(h)
      if (h.secured) {
        secured = true
        if (!leap) {
          act(r, a, { kind: 'jump' }, ms)
          leap = true
        }
      }
      const edge = Math.atan2(crossing.x - p.x, crossing.z - p.z) - Math.atan2(w.dx, w.dz)
      const turn = secured
        ? Math.max(-0.4, Math.min(0.4, Math.atan2(Math.sin(edge), Math.cos(edge)) * 1.8))
        : 0
      const correct = turn - (h.roll + 0.46 * h.speed)
      if (Math.abs(correct) > 0.023) a.keys.add(correct < 0 ? 'KeyA' : 'KeyD')
    }
    r.tick(ms)
    assert(!a.down)
  }
  assert(cast && secured && leap)
  assert(inSouth(p))
  assert(!a.riding.active)
  assert.equal(p.x, landing.x)
})

test('even boosted aircraft cannot fly through the belt, but the headwind never blocks retreat', () => {
  const p = { x: -4900, z: -3100 }
  for (let i = 0; i < 500; i++) {
    p.vx = -156
    p.vz = (-0.18 * 156) / 0.983666610188635
    headwind(p)
    p.x += p.vx * 0.04
    p.z += p.vz * 0.04
  }
  assert(latitude(p.x, p.z) > belt && latitude(p.x, p.z) < passage)
  p.vx = 117
  p.vz = -12
  headwind(p)
  assert.equal(p.vx, 117)
  assert.equal(p.vz, -12)
})

test('the defensive line holds between orders and the second and third orders bring fresh attackers', () => {
  const w = newWar(7514)
  const start = (w.rallyAt = w.occupied + 60)
  const columns = (t) => {
    const c = battleClock(w, t)
    return [0, 1, 2, 3].map((wave) => !!infantry(c, w, 256 * wave, true, t))
  }
  assert.deepEqual(columns(start + 500).slice(1), [false, false, false])
  w.orders.push(start + 514)
  assert.deepEqual(columns(start + 534).slice(1), [true, false, false])
  assert.deepEqual(columns(start + 650).slice(2), [false, false])
  w.orders.push(start + 671)
  assert.deepEqual(columns(start + 686).slice(2), [true, false])
  assert.equal(columns(start + 728)[3], true)
})

test('bringing down an inbound lander prevents its infantry from arriving', () => {
  const w = newWar(15260)
  const t = w.invasion + 80,
    c = battleClock(w, t)
  assert.ok(infantry(c, w, 71, true, t))
  w.casualties['inv-air-0'] = w.invasion + 31
  assert.equal(infantry(c, w, 71, true, t), undefined)
  assert.ok(infantry(c, w, 71, false, t))
})

test('battle rumble pans with the listener, drops with distance and falls silent after the battle', () => {
  const w = newWar(1122),
    t = w.invasion + 80,
    j = { marks: [] }
  const listen = (x, yaw, at = t) =>
    fieldSound(
      j,
      w,
      { position: { x: city.x + x, y: 80, z: city.z }, rotation: { y: yaw } },
      at,
      at - 0.035,
    )
  const near = listen(0, 0)
  assert(near.pan > 0.7 && near.power > 0)
  assert(listen(0, Math.PI).pan < -0.7)
  assert(listen(-1450, 0).power < near.power * 0.36)
  assert.equal(listen(0, 0, w.occupied + 66).power, 0)
  w.rallyAt = w.occupied + 300
  w.victory = w.rallyAt + 245
  const over = (t) => listen(0, 0, w.victory + t)
  assert.ok(over(3.2).pitch > 1 && over(5.8).pitch < 1)
  assert.ok(over(5.8).power > over(23).power && over(5.8).pan > 0)
  assert.equal(over(26).power, 0)
})

test('a flash disables exposed swords on the avenue and survives a snapshot without another flash', () => {
  const { room, a, w } = world()
  here(room, a, { x: city.x + 421, z: city.z })
  at(room, w.invasion + 99)
  const t = room.time
  const c = battleClock(w, t)
  w.burners.push({ x: city.x + 420, z: city.z, y: 9.65, at: t })
  const before = Array.from({ length: pairs }, (_, i) => infantry(c, w, i, true, t))
  checkBurners(room)
  const ledger = new Snapshot().frame(room, a).ledger.war
  assert.equal(ledger.dazzled.battle, 'inv')
  const affected = before.filter((f, i) => f?.swing > 0.7 && ledger.dazzled.until[i * 2 + 1] > c.now)
  assert(affected.length > 0)
  for (const f of affected) {
    const i = Math.floor(Number(f.id.split('-').at(-1)) / 2)
    assert.equal(infantry(c, ledger, i, true, t).swing, 0)
  }
  const until = [...ledger.dazzled.until]
  checkBurners(room)
  assert.deepEqual(w.dazzled.until, until)
  at(room, w.occupied + 100)
  assert.equal(w.dazzled, undefined)
})

test('campaign rehearsals start isolated, with the requested milestone and correct equipment', () => {
  const play = (scene, age) =>
    rehearsal(scene, new URLSearchParams(age !== undefined ? 'at=' + age : '')).start
  const w = play('invasion', 80)
  assert.equal(w.time - w.ledger.war.invasion, 80)
  const f = play('retake', 150)
  assert.equal(f.ledger.war.orders.length, 2)
  assert.equal(f.ledger.war.victory, undefined)
  const v = play('victory')
  assert.equal(chapter(v.ledger.war, v.time), 'free')
  const b = play('burner')
  assert(b.inventory.marks.includes('burner'))
  assert(b.inventory.marks.includes('suspensor'))
  assert(!b.self.hooks)
  assert.equal(b.ledger.war.orders.length, 0)
})

test('scouts warn of the next moving deadline and a relief column never points to a lost hall', () => {
  const w = newWar(31)
  assert.equal(scouts(w, w.invasion - 241), undefined)
  const arrival = scouts(w, w.invasion - 211)
  assert.equal(arrival.left, 211)
  assert.equal(arrival.point, rally[0])
  assert.equal(scouts(w, w.invasion + 4), undefined)
  w.lost.push(w.sieges[0])
  const soon = w.nextSiege - 71
  assert.ok(scouts(w, soon).name.includes(burrows[w.sieges[1]].name))
  w.nextSiege += 440
  assert.equal(scouts(w, soon), undefined)
  w.rallyAt = soon + 44
  assert.ok(scouts(w, w.nextSiege - 31))
  w.victory = w.rallyAt + 245
  assert.equal(scouts(w, w.nextSiege - 31), undefined)
})

test('the southern council gives campaign advice and a later crossing cannot recall other players', () => {
  const { w, room, a, b } = world()
  const elder = { local: true, post: { id: 'tribe/2', variant: 0 } }
  assert.match(welcome(elder, w, w.invasion - 1), /hawk/)
  assert.match(dispatches(elder, w, w.occupied + 1, 'Will your army join me?').words, /cistern/)
  assert.equal(dispatches(elder, w, w.occupied + 1, 'V: Join me'), undefined)
  const soldier = { allied: true, local: true, post: { id: 'gate/1', role: 'guard' } }
  assert.match(welcome(soldier, w, START), /avenue/)
  assert.match(dispatches(soldier, w, START, 'How do I use a stone burner?').words, /twelve/)
  here(room, a, { ...council, x: council.x + 7 })
  here(room, b, { ...council, x: council.x + 16 })
  at(room, w.occupied + 4)
  act(room, a, { kind: 'signal' })
  assert(!inSouth(a.p) && !inSouth(b.p))
  here(room, a, { ...council, x: council.x + 7 })
  here(room, b, { ...council, x: council.x + 16 })
  act(room, a, { kind: 'signal' })
  assert(!inSouth(a.p) && inSouth(b.p))
})

test('sealed doors never strand a returning character or make the active casualties unreachable', () => {
  for (const index of [0, 1, 3, 4]) {
    const { room, w, a, b } = world(index + 145)
    const hall = burrows[index]
    here(room, a, under(hall, 2, -7))
    here(room, b, under(hall, -2, -12))
    const away = a.save()
    room.party.delete('a')
    w.sieges = [index, ...w.sieges.filter((n) => n !== index)]
    at(room, w.nextSiege + 0.01)
    at(room, w.siege.at + siegeLength + 0.01)
    assert.equal(b.down?.cause, 'blast')
    assert((b.p.z - hall.z) * hall.turn < -160)
    const salvaged = room.drops.filter(
      (d) => d.item === 'pack' && Math.hypot(d.x - b.p.x, d.z - b.p.z) < 16,
    )
    assert.ok(salvaged.length > 0, 'the armed occupants leave equipment at the recovery point')
    assert.ok(salvaged.every((d) => (d.z - hall.z) * hall.turn < -160))
    const restored = new Room(room.seed, JSON.parse(JSON.stringify(room.save())))
    const returned = restored.join('a', 'woman', 5000, away)
    assert(!returned.down)
    assert((returned.p.z - hall.z) * hall.turn < -160)
    assert.equal(returned.identity.name, a.identity.name)
    assert(!restored.field.posts.has(hall.name + '1'))
  }
})

test('a monitor uses its actual ports and cliff profile, and a shot in flight survives the ship', () => {
  const { room } = world()
  for (const index of [0, 1, 3, 4]) {
    const s = { at: 1200, index, id: 'main' }
    s.faces = cliffTargets(s, (x, z) => room.field.floor(x, z))
    for (let i = 0; i < 84; i++) {
      const v = siegeShot(s, i)
      const ship = approach(s, s.at + v.start)
      const dx = v.from.x - ship.x,
        dz = v.from.z - ship.z
      const port = muzzle((i % 7) % 2 ? 1 : -1, ((i % 7) * 3 + Math.floor(i / 7)) % 7)
      assert.ok(Math.abs(dx * Math.cos(ship.yaw) - dz * Math.sin(ship.yaw) - port.x) < 1e-7)
      assert.ok(Math.abs(dz * Math.cos(ship.yaw) + dx * Math.sin(ship.yaw) - port.z) < 1e-7)
      assert.equal(v.from.y, ship.y + port.y)
      assert.deepEqual(siegeShot(structuredClone(s), i), v)
    }
    const v = siegeShot(s, 0)
    s.stopped = s.at + v.start + 0.07
    assert.deepEqual(siegeShot(s, 0), v)
    assert.equal(siegeShot(s, 1), undefined)
  }
})

test('a destroyed riding school before the occupation unlocks the last hooks for a fresh arrival', () => {
  const { room, w, a } = world()
  here(room, a, trail)
  act(room, a, { kind: 'signal' })
  assert.equal(has(a.j, 'ride'), false)
  assert.equal(objective(w, room.time, a.p, false).name, 'Sietch Tabr')
  award(room.history, 'strike/harvester')
  room.history.releasedAt = room.time
  at(room, room.time + 14)
  assert.equal(w.lost.length, 0)
  const restored = new Room(room.seed, JSON.parse(JSON.stringify(room.save())))
  const fresh = restored.join('arriving', 'woman', 0)
  assert.equal(objective(restored.war, restored.time, fresh.p, false).name, 'South pass')
  here(restored, fresh, trail)
  act(restored, fresh, { kind: 'signal' })
  assert.ok(has(fresh.j, 'ride'))
  assert.ok(fresh.found.includes('thumper:pass'))
})

test('the siege clock survives recruitment and orders, until taking the palace recalls the fleet', () => {
  const { room, w, a, b } = world()
  w.nextPatrol = w.nextAmbush = DAY * 100
  const [first, second] = w.sieges
  here(room, a, council)
  here(room, b, under(burrows[first], 0, -1))
  at(room, w.nextSiege)
  const raid = siegeUnderway(w)
  assert.ok(raid)
  act(room, a, { kind: 'signal' })
  assert.equal(chapter(w, room.time), 'liberation')
  assert.equal(siegeUnderway(w), raid)
  at(room, raid.at + siegeLength + 0.5)
  assert.ok(b.down)
  assert.deepEqual(w.lost, [first])
  for (let i = 0; i < 2; i++) {
    here(room, a, rally[i])
    act(room, a, { kind: 'signal' })
    assert.equal(w.orders.length, i + 1)
    at(room, room.time + 72)
  }
  at(room, w.nextSiege)
  const ship = siegeUnderway(w)
  assert.equal(ship.index, second)
  assert.ok(siegeShot(ship, 14))
  at(room, ship.at + 15)
  const now = room.time
  const pose = approach(ship, now)
  here(room, a, rally[2])
  act(room, a, { kind: 'signal' })
  assert.equal(w.victory, now)
  assert.equal(siegeUnderway(w), undefined)
  assert.equal(siegeShot(ship, 14), undefined)
  assert.deepEqual(approach(ship, now), pose)
  assert.ok(approach(ship, now + 29).y > pose.y + 75)
  at(room, now + 120)
  assert.deepEqual(w.lost, [first])
  assert.equal(w.siege, undefined)
})

test('drop squads retain injuries while out of sight, then leave the save when their patrol ends', () => {
  const { room, w, a, b } = world()
  w.nextPatrol = w.occupied + 4
  w.nextAmbush = 100 * DAY
  at(room, w.nextPatrol)
  const ship = w.patrols[0]
  at(room, ship.at + 36)
  const id = 'lance/' + ship.id.slice(5) + '/0'
  const guard = room.people.get(id)
  assert.ok(guard)
  guard.hp = 0.43
  const start = { x: a.p.x, z: a.p.z }
  here(room, a, council)
  here(room, b, landing)
  at(room, ship.at + 39)
  assert.equal(room.people.has(id), false)
  const saved = JSON.parse(JSON.stringify(room.save()))
  assert.equal(new Map(saved.actors).get(id).hp, 0.43)
  const back = new Room(room.seed, saved)
  const c = back.join('c', 'man', 0)
  here(back, c, start)
  at(back, ship.at + 55)
  assert.equal(back.people.get(id).hp, 0.43)
  for (const r of [back, room]) {
    at(r, ship.at + 216)
    assert.equal(
      r.save().actors.some(([key]) => key.startsWith('lance/')),
      false,
    )
  }
  saved.war.patrols = []
  assert.equal(
    new Room(room.seed, saved).save().actors.some(([key]) => key.startsWith('lance/')),
    false,
  )
})

test('captured fields receive a fresh airlift after a worm takes the first crew, including across reloads', () => {
  const { room, w, a, b } = world()
  const pan = { x: -164, z: 146 }
  here(room, a, pan)
  here(room, b, pan)
  award(room.history, 'swallowed/crawler@' + (START + 657.04))
  w.nextAmbush = w.nextPatrol = DAY * 100
  const first = START + 146 + Math.ceil((w.occupied + 36 - START - 146) / haulCycle) * haulCycle
  const machine = (r = room) => r.field.sounds.find((m) => m.site.x === -173)
  at(room, first - 1)
  assert.equal(machine().stopped, true)
  at(room, first + 16)
  const e = machine()
  assert.ok(e.y > e.site.level + 300 && e.carrierY > e.y + 50)
  assert.ok(!e.stopped && e.heavy)
  assert.equal(e.id, 'crawler/r1')
  const join = () => {
    const r = new Room(room.seed, JSON.parse(JSON.stringify(room.save())))
    const visitor = r.join('late', 'man', 50)
    here(r, visitor, pan)
    r.tick(90)
    return r
  }
  const reboot = join()
  assert.equal(machine(reboot).id, e.id)
  assert.ok(Math.abs(machine(reboot).y - e.y) < 6)
  const before = w.nextSiege
  w.nextAmbush = first + 138
  at(room, w.nextAmbush + 0.04)
  assert.equal(w.ambush?.id, e.id)
  at(room, first + 156)
  room.tick(90)
  assert.ok(machine().stopped)
  assert.equal(w.nextSiege, before + 440)
  const r = join()
  assert.equal(machine(r).stopped, true)
  assert.equal(r.war.nextSiege, before + 440)
  at(r, room.time + haulCycle * 6 - 2)
  assert.equal(machine(r).id, 'crawler/r1')
  assert.equal(machine(r).stopped, true)
  at(r, room.time + haulCycle * 7 + 1)
  assert.equal(machine(r).id, 'crawler/r2')
  assert.equal(machine(r).stopped, false)
  assert.ok(r.history.marks.includes('swallowed/crawler@' + (START + 657.04)))
  w.victory = room.time
  at(room, room.time + haulCycle * 8)
  assert.equal(machine().id, 'crawler/r1')
  assert.equal(machine().stopped, true)
})

test('the first night drops overlapping heavy salvos, braking at the shield above each battery', () => {
  assert.ok(bombardment.length >= 50)
  assert.equal(new Set(bombardment.map((m) => m.id)).size, bombardment.length)
  assert.equal(bombardment.filter((m) => m.primary).length, emplacements.length)
  for (const m of bombardment) {
    const t = -m.brake
    const sample = (r) => missilePosition(m, r)
    if (m.primary) {
      assert.equal(m.impact, stationFall(m.battery))
      const target = emplacements[m.battery][0]
      assert.equal(m.to.x, target.x)
      assert.equal(m.to.z, target.z)
    }
    assert.ok(sample(-m.duration).y > m.to.y + 600)
    assert.ok(sample(t).y > m.to.y + 17)
    assert.ok(sample(t - 1).y - sample(t).y > 3 * (sample(t).y - sample(t + 1).y))
    for (let s = -m.duration; s < 0; s += 0.1) assert.ok(sample(s).y >= sample(s + 0.1).y - 1e-6)
    assert.ok(Math.abs(sample(0).y - m.to.y) < 1e-6)
    assert.ok(bombardment.some((q) => q.id !== m.id && Math.abs(m.impact - q.impact) < 3))
  }
})
test('the impact on the parked skiff is shared by the audio, damage ledger and both players', () => {
  const { room, w, a, b } = world()
  const m = bombardment[0],
    hit = w.invasion + m.impact
  const effects = (when) =>
    fieldSound(a.j, w, { position: m.to, rotation: { y: 0 } }, when + 0.004, when - 0.01).effect
  assert.equal(effects(hit - m.brake).kind, 'shield')
  assert.equal(effects(hit).kind, 'blast')
  assert.deepEqual(effects(hit).at, m.to)
  for (const [player, s] of [
    [a, 1],
    [b, -1],
  ])
    here(room, player, { x: m.to.x, z: m.to.z + s * 7 })
  at(room, hit - STEP_SECONDS / 2)
  const skiff = defenceId(0, 0, 1)
  assert.ok(room.field.intact(skiff, m.to))
  assert.equal(a.battle.injury, 0)
  room.tick(100)
  assert.ok(!room.field.intact(skiff, m.to))
  assert.ok(a.battle.injury > 0 && b.battle.injury > 0)
  const left = a.battle.injury
  room.tick(150)
  assert.equal(a.battle.injury, left)
})
