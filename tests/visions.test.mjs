import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { Room } from '../server/room.ts'
import { Snapshot } from '../server/snapshot.ts'
import { act, validInput } from '../server/commands.ts'
import { rememberSight, waypoint } from '../src/visionMap.ts'
import { Spice, disturbance, glimpses } from '../src/spice.ts'
import { STEP_SECONDS } from '../src/online/protocol.ts'
import { stormSpeed, frontAt } from '../src/storm.ts'
import { burrows, under } from '../src/landmarks.ts'
import { iron } from '../src/campaign/house.ts'
import { rehearsal } from '../src/campaign/rehearsal.ts'

const p = { x: -171, y: 1, z: 301, free: false }
const still = {
  wind: 0,
  waves: [],
  engines: [],
  flashes: [],
  flight: { ship: { ...p, piloted: false }, sentry: { ...p, live: false } },
}
const sightings = (t) => t.notes.filter((n) => n.type === 'vision').map((n) => n.vision)
const visit = (r, t, at) => {
  Object.assign(t.p, { x: at.x, z: at.z, y: r.field.floor(at.x, at.z), vx: 0, vy: 0, vz: 0 })
  t.syncTarget()
}
function players() {
  const r = new Room(7109)
  const a = r.join('a', 'woman', 0),
    b = r.join('b', 'man', 0)
  a.spice = new Spice({}, () => 0.2)
  b.spice = new Spice({}, () => 0.91)
  return { r, a, b }
}
const ticks = (r, n) => {
  for (let i = 0; i < n; i++) r.tick((i + 1) * 1000 * STEP_SECONDS)
}

test('spice needs moving sand at the player, not just a storm anywhere in the room', () => {
  const s = new Spice(),
    dust = { ...still, wind: 1 }
  assert.equal(s.breathe(1, 3, p, 1, 1, still), undefined)
  assert.equal(s.breathe(2, 3, p, 0.05, 1, dust), undefined)
  assert.equal(s.breathe(3, 3, p, 1, -20, dust), undefined)
  assert.equal(s.breathe(4, 3, { ...p, free: true }, 1, 1, dust), undefined)
  assert.equal(s.breathe(5, 3, { ...burrows[0], y: 2 }, 1, 2, dust), undefined)
  assert.equal(s.breathe(6, 0.1, p, 1, 1, dust), undefined)
  assert.equal(s.breathe(7, 1, p, 1, 1, dust)?.source, 'storm')
  // A continuous cloud cannot replay, even through a save and reconnect.
  const back = new Spice(JSON.parse(JSON.stringify(s.memory)))
  assert.equal(back.breathe(100, 3, p, 1, 1, dust), undefined)
  back.breathe(102, 1, p, 1, 1, still)
  assert.equal(back.breathe(104, 3, p, 1, 1, dust), undefined)
  back.breathe(112, 7, p, 1, 1, still)
  assert.equal(back.breathe(115, 3, p, 1, 1, dust)?.source, 'storm')
})

test('worm wakes leave the view clear while low flight, storms, cutting and ground impacts still give visions', () => {
  const wave = { ...p, r: 26, dx: 1, dz: 0, lift: 0.5, fade: 1, elapsed: 0 }
  const check = (effect, source) => assert.equal(disturbance(p, { ...still, ...effect }), source)
  check({ waves: [{ ...wave, x: 2000 }] }, undefined)
  check({ waves: [{ ...wave, fade: 0 }] }, undefined)
  check({ waves: [wave] }, undefined)
  check({ waves: [wave], wind: 1 }, 'storm')
  const s = new Spice()
  assert.equal(s.breathe(110, 3, p, 1, 1, { ...still, waves: [wave] }), undefined)
  assert.equal(s.breathe(113, 3, p, 1, 1, { ...still, wind: 1 })?.source, 'storm')
  check({ waves: [{ ...wave, radial: true, x: p.x + 26 }] }, undefined)
  const ship = { ...p, piloted: true }
  check({ flight: { ...still.flight, ship } }, 'wings')
  check({ flight: { ...still.flight, ship, wrecked: true } }, undefined)
  check({ flight: { ...still.flight, ship: { ...ship, y: 89 } } }, undefined)
  check({ flight: { ...still.flight, sentry: { ...p, y: 18, live: true } } }, 'wings')
  check({ engines: [{ ...p, cut: 1, stopped: true }] }, undefined)
  check({ engines: [{ ...p, cut: 0 }] }, undefined)
  check({ engines: [{ ...p, cut: 0.9 }] }, 'harvester')
  const impact = { kind: 'blast', duration: 3, remaining: 3, to: p }
  check({ flashes: [impact] }, 'blast')
  for (const change of [
    { kind: 'impact' },
    { kind: 'rocket' },
    { remaining: 1 },
    { to: { ...p, y: 22 } },
    { to: { ...p, z: 350 } },
  ])
    check({ flashes: [{ ...impact, ...change }] }, undefined)
})

test('each life cycles every film before repeating, with both a movie and a still on disk', () => {
  const s = new Spice({}, () => 0.41)
  const scenes = []
  for (let i = 0; i < glimpses.length * 2; i++) {
    const time = i * 85
    scenes.push(s.breathe(time, 2, p, 1, 1, { ...still, wind: 1 }).scene)
    s.breathe(time + 9, 8, p, 1, 1, still)
    assert.equal(s.breathe(time + 65, 2, p, 1, 1, { ...still, wind: 1 }), undefined)
  }
  for (const at of [0, glimpses.length])
    assert.deepEqual(new Set(scenes.slice(at, at + glimpses.length)), new Set(glimpses))
  assert.notEqual(scenes[glimpses.length - 1], scenes[glimpses.length])
  for (const scene of glimpses) {
    const file = (ext) => readFileSync(new URL('../public/visions/' + scene + ext, import.meta.url))
    assert.equal(file('.mp4').toString('ascii', 4, 8), 'ftyp')
    assert.equal(file('.jpg').readUInt16BE(0), 0xffd8)
  }
})

test('the same roaming storm gives a vision only to the traveller standing on spice', () => {
  const { r, a, b } = players()
  visit(r, a, p)
  visit(r, b, { x: 0, z: 0 })
  r.time = 2400 // Choose the next storm band after the initial sunrise.
  r.time += (frontAt(r.seed, r.time, p.z) - p.z + 380) / stormSpeed
  ticks(r, 75)
  assert.deepEqual(
    sightings(a).map((v) => v.source),
    ['storm'],
  )
  assert.deepEqual(sightings(b), [])
  const pin = new Snapshot().frame(r, a).inventory.sights[0]
  assert.equal(pin.scene, sightings(a)[0].scene)
  assert.equal(new Snapshot().frame(r, b).inventory.sights, undefined)
  const back = new Room(r.seed, structuredClone(r.save()))
  const q = back.join('a', 'woman', 3500, structuredClone(a.save()))
  assert.deepEqual(q.spice.memory.seen, [sightings(a)[0].scene])
  assert.deepEqual(q.j.sights, [pin])
  ticks(back, 50)
  assert.equal(sightings(q).length, 0)
})

test('a vision routes through an intact entrance, then points to the source on the local map', () => {
  const { r, a } = players()
  const goal = rememberSight(a.j, 'pool', burrows[0], r.field.ground, [0])
  assert.ok(goal.hall > 0 && !burrows[goal.hall].vault)
  const hall = burrows[goal.hall]
  const gate = waypoint(goal, { x: 40, z: 0 })
  assert.equal(gate.z, under(hall, 0, -148).z)
  const inside = waypoint(goal, under(hall, 0, 0))
  assert.equal(inside.z, under(hall, 0, 27).z)
  const sand = rememberSight(a.j, 'jaws', p, r.field.ground)
  assert.ok(r.field.ground.conditions(sand.x, sand.z).wormTerritory)
  rememberSight(a.j, 'jaws', { x: p.x + 200, z: p.z }, r.field.ground)
  assert.equal(a.j.sights.length, 2)
})
test('travellers can re-pin a remembered scene without inventing a location or sharing private discoveries', () => {
  const { r, a, b } = players()
  const point = rememberSight(a.j, 'palace', a.p, r.field.ground)
  const second = rememberSight(a.j, 'night', a.p, r.field.ground)
  const packet = {
    type: 'input',
    seq: 1,
    mask: 0,
    yaw: 0,
    pitch: 0,
    actions: [{ kind: 'pin', scene: 'palace' }],
  }
  assert.ok(validInput(packet))
  assert.ok(!validInput({ ...packet, actions: [{ kind: 'pin', scene: 'forged' }] }))
  act(r, b, packet.actions[0])
  assert.equal(b.j.sights, undefined)
  act(r, a, { kind: 'pin', scene: 'pool' })
  assert.equal(a.j.sights.at(-1).scene, 'night')
  act(r, a, { ...packet.actions[0], x: 9999 })
  assert.deepEqual(new Snapshot().frame(r, a).inventory.sights, [second, point])
  assert.equal(a.save().inventory.sights.at(-1).scene, 'palace')
  assert.equal(new Snapshot().frame(r, b).inventory.sights, undefined)
})
test('another player can raise the dust, but cannot pick a scene or send a vision', () => {
  const { r, a, b } = players()
  visit(r, a, { x: -260, z: 309 })
  visit(r, b, { x: 0, z: 0 })
  b.battle.flashes.push({
    kind: 'blast',
    from: b.p,
    to: { ...a.p },
    remaining: 0.8,
    duration: 0.8,
    mine: true,
  })
  ticks(r, 6)
  assert.equal(sightings(a)[0]?.source, 'blast')
  assert.deepEqual(sightings(b), [])
  const input = { type: 'input', seq: 1, mask: 0, yaw: 0, pitch: 0 }
  assert.equal(validInput({ ...input, actions: [{ kind: 'vision', scene: 'pool' }] }), false)
  assert.equal(validInput({ ...input, actions: [{ kind: 'eat' }] }), false)
})

test('a private sietch invitation can be accepted once, by its recipient, with a saved cooldown', () => {
  const { r, a, b } = players()
  const seat = under(burrows[0], 7.6, -2.25)
  for (const t of [a, b]) visit(r, t, seat)
  ticks(r, 2)
  const meal = new Snapshot().frame(r, a).self.meal
  assert.ok(meal?.id.startsWith('Sietch Tabr/steward/'))
  assert.equal(new Snapshot().frame(r, b).self.meal, undefined)
  const eat = { kind: 'eat', id: meal.id }
  act(r, b, eat)
  act(r, a, { kind: 'eat', id: 'tribe/0' })
  assert.deepEqual(sightings(b), [])
  assert.deepEqual(sightings(a), [])
  assert.ok(r.input(a, { type: 'input', seq: 1, mask: 0, yaw: 1.6, pitch: 0, actions: [eat, eat] }, 100))
  r.tick(100)
  assert.deepEqual(
    sightings(a).map((v) => v.source),
    ['meal'],
  )
  assert.equal(a.spice.offer, undefined)
  const next = a.save().spice.nextMeal
  assert.ok(next >= r.time + 239)
  r.time = next - 1
  r.tick(125)
  assert.equal(a.spice.offer, undefined)
  r.time = next + 1
  r.tick(150)
  assert.ok(a.spice.offer)
})

test('the host rejects expired meals, hostile or fallen keepers, lost halls and a diner who walks away', () => {
  for (const problem of ['expired', 'away', 'dead', 'hostile', 'destroyed', 'wall', 'down']) {
    const { r, a } = players()
    visit(r, a, under(burrows[0], 7.6, -2.25))
    r.tick(40)
    const id = a.spice.offer.id
    if (problem === 'expired') r.time += 15
    if (problem === 'away') a.p.x -= 6
    if (problem === 'dead') r.people.get(id).hp = 0
    if (problem === 'hostile') a.j.marks.push(iron)
    if (problem === 'destroyed') r.war.lost.push(0)
    if (problem === 'wall') a.battle.world.trace = () => 0.25
    if (problem === 'down') a.p.footing.topple(1)
    act(r, a, { kind: 'eat', id })
    assert.equal(sightings(a).length, 0, problem)
    a.spice.visit(r.time, a.p, a.battle, r.people)
    assert.equal(a.spice.offer, undefined, problem)
  }
})

test('diagnostics work over plain LAN HTTP without randomUUID', (t) => {
  const lan = { getRandomValues: crypto.getRandomValues.bind(crypto) }
  t.mock.getter(globalThis, 'crypto', () => lan)
  const a = rehearsal('visions', new URLSearchParams())
  const b = rehearsal('meal', new URLSearchParams())
  assert.ok(a.identity.id && b.identity.id)
  assert.notEqual(a.identity.id, b.identity.id)
  assert.ok(b.start.self.meal)
})

test('both practice links use ordinary exposure and offer actions', () => {
  const tour = rehearsal('visions', new URLSearchParams('scene=jaws'))
  tour.advance(1.5)
  assert.deepEqual(sightings(tour), [{ source: 'harvester', scene: 'jaws' }])
  const dinner = rehearsal('meal', new URLSearchParams('scene=pool'))
  assert.ok(dinner.start.self.meal)
  assert.equal(sightings(dinner).length, 0)
  dinner.input({
    type: 'input',
    seq: 1,
    mask: 0,
    yaw: 1.6,
    pitch: 0.08,
    actions: [{ kind: 'eat', id: dinner.start.self.meal.id }],
  })
  dinner.advance(0.08)
  assert.deepEqual(sightings(dinner), [{ source: 'meal', scene: 'pool' }])
})
