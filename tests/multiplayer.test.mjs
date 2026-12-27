import test from 'node:test'
import assert from 'node:assert/strict'
import { disturbance, sandwalkNoise } from '../src/worm.ts'
import { attraction } from '../server/wildlife.ts'
import { Room } from '../server/room.ts'
import { Snapshot } from '../server/snapshot.ts'
import { validInput } from '../server/commands.ts'
import {
  decodeFrame,
  GRACE_MS,
  REVIVE_MS,
  RESUPPLY,
  STEP_SECONDS,
  CAPACITY,
  buttons,
  unpack,
  rackId,
} from '../src/online/protocol.ts'
import { ShockWave } from '../src/reserve.ts'
import { aircraft, approach, peer, Timeline, Playback } from '../src/online/motion.ts'
import { pad } from '../src/landmarks.ts'
import { atBasin, operation, pickupVisit, extractionLead } from '../src/works/operation.ts'
import { targetAt, sweepSeconds } from '../src/strikes.ts'
import { has, award, launch } from '../src/journey.ts'
import { distance } from '../src/combat.ts'
import { district } from '../src/sites.ts'

const seq = (t, actions, mask = 0) => ({
  type: 'input',
  mask,
  seq: t.seen + 1,
  yaw: t.p.yaw,
  pitch: t.p.pitch,
  actions,
})
const queue = (room, t, action, mask = 0, now = 0) =>
  assert.ok(room.input(t, seq(t, action ? [action] : [], mask), now))
function place(room, t, x, z, yaw = 0) {
  const y = room.field.floor(x, z)
  Object.assign(t.p, { x, y, z, yaw, vx: 0, vz: 0, pitch: 0, vy: 0, airborne: false })
  t.syncTarget()
}
function pair() {
  const room = new Room(7109)
  const a = room.join('first', 'man', 0),
    b = room.join('second', 'woman', 0)
  place(room, a, -1, 101)
  place(room, b, -1, 103)
  return { room, a, b }
}

test('one life per seed and owner, 16 distinct arrivals, no 17th slot during grace', () => {
  const room = new Room(0)
  for (let i = 0; i < CAPACITY; i++) {
    const t = room.join('key' + i, i % 2 ? 'woman' : 'man', 0)
    assert.ok(t)
    assert.ok(Math.hypot(t.p.x - room.startingFlag().x, t.p.z - room.startingFlag().z) <= 139)
    assert.equal(t.identity.sex, i % 2 ? 'woman' : 'man')
    assert.ok(t.identity.outfit >= 0 && t.identity.outfit < 96)
    assert.ok(t.identity.name.match(/^[A-Z][a-z]+$/))
  }
  assert.equal(new Set([...room.party.values()].map((t) => t.identity.name)).size, 16)
  assert.equal(new Set([...room.party.values()].map((t) => t.p.x + ',' + t.p.z)).size, 16)
  const a = room.party.get('key0')
  assert.equal(room.join('key0', 'woman', 1), a)
  assert.equal(a.identity.sex, 'man')
  room.leave('key0', 2)
  assert.equal(room.join('extra', 'woman', 3), undefined)
  room.expire(GRACE_MS + 2)
  assert.ok(room.join('extra', 'woman', GRACE_MS + 3))
})

test('pause drains movement and actions, and ownership survives respawn and reload', () => {
  const { room, a, b } = pair()
  const run = buttons(new Set(['KeyW', 'ShiftLeft']))
  queue(room, b, { kind: 'cycle' }, run, 10)
  assert.ok(b.pending.length)
  room.setPaused('first', true, 30)
  assert.equal(b.pending.length, 0)
  queue(room, b, { kind: 'cycle' }, run, 45)
  assert.equal(b.ack, b.seen)
  assert.equal(b.pending.length, 0)
  room.setPaused('first', false, 2000)
  room.tick(2010)
  assert.equal(b.keys.size, 0)
  room.down(a, 'combat', 2100)
  const again = room.respawn('first', a.identity.id, 2200)
  assert.ok(again && room.isHost(again))
  room.setPaused('first', true, 2300)
  const saved = JSON.parse(JSON.stringify(room.save()))
  const reloaded = new Room(room.seed, saved)
  assert.equal(reloaded.paused, false)
  const other = reloaded.join('second', 'woman', 3000)
  const starter = reloaded.join('first', 'man', 3000)
  assert.ok(!reloaded.isHost(other) && reloaded.isHost(starter))
})

test('the rescue clock follows connected real time, including in menus, across multiple logouts', () => {
  const { room, a, b } = pair()
  room.down(a, 'combat', 100)
  room.tick(6100)
  assert.equal(a.down.left, REVIVE_MS - 6000)
  room.leave('first', 7100)
  room.tick(17600)
  assert.equal(a.down.left, REVIVE_MS - 7000)
  assert.equal(room.join('first', 'man', 17700), a)
  room.leave('first', 19700)
  room.expire(19700 + GRACE_MS)
  assert.ok(!room.party.has('first'))
  assert.ok(room.party.has('second'))
  const saved = JSON.parse(JSON.stringify(room.departures.get('first')))
  const resume = 86400000
  const returned = room.join('first', 'woman', resume, saved)
  assert.deepEqual(returned.identity, a.identity)
  assert.equal(returned.down.left, REVIVE_MS - 9000)
  room.expire(resume + REVIVE_MS - 9001)
  assert.equal(returned.down.left, 1)
  room.expire(resume + REVIVE_MS - 9000)
  assert.equal(room.departures.get('first'), null)
  assert.equal(room.party.has('first'), false)
  assert.notEqual(room.join('first', 'woman', resume + REVIVE_MS).identity.id, a.identity.id)
  assert.ok(!b.down)
})

test('distant or incapacitated players cannot revive. A nearby helper can save a thirsty player', () => {
  const { room, a, b } = pair()
  a.life.water = 0
  room.tick(40)
  assert.equal(a.down.cause, 'thirst')
  const rescue = { kind: 'revive', id: a.identity.id }
  place(room, b, -1, 109)
  const cursor = new Snapshot()
  assert.equal(cursor.frame(room, b).self.rescue, undefined)
  queue(room, b, rescue)
  queue(room, a, rescue)
  room.tick(80)
  assert.ok(a.down)
  place(room, b, -1, 102.8)
  assert.equal(cursor.frame(room, b).self.rescue, a.identity.id)
  assert.equal(cursor.frame(room, a).self.rescue, undefined)
  queue(room, b, rescue)
  room.tick(120)
  assert.equal(a.down, undefined)
  assert.ok(a.life.water > 0.19)
  assert.equal(a.p.footing.down, false)
  assert.equal(a.target.hp, 1)
})

test('a player is vulnerable for 30 seconds after leaving, but rescue time does not drain', () => {
  const { room, a, b } = pair()
  room.leave('first', 0)
  a.battle.wound(1.2, a.p)
  room.tick(100)
  assert.equal(a.down.cause, 'combat')
  room.tick(29999)
  assert.equal(a.down.left, REVIVE_MS)
  assert.equal(room.party.get('first'), a)
  room.tick(30000)
  assert.equal(room.party.has('first'), false)
  assert.equal(room.departures.get('first').down.left, REVIVE_MS)
  assert.ok(!b.down)
})

test('replayed, malformed and forged commands never set the pose, time or inventory', () => {
  const { room, a } = pair()
  const packet = seq(a, [])
  for (const bad of [
    { mask: 256 },
    { mask: -1 },
    { pitch: 8 },
    { yaw: Infinity },
    { seq: 0 },
    { seq: 0.5 },
    { seq: '4' },
    { actions: [{ kind: 'award', item: 'sword' }] },
    { actions: [{ kind: 'take', id: 8 }] },
    { actions: [{ kind: 'equip', item: 'lasgun' }] },
    { actions: [{ kind: 'drop', item: 'toString' }] },
    { actions: [{ kind: 'drop' }] },
    { actions: [{ kind: 'strike', target: 'invalid' }] },
    { actions: [{ kind: 'thumper', diameter: 1e5 }] },
    { actions: [{ kind: 'say', line: 'x'.repeat(321) }] },
  ])
    assert.equal(validInput({ ...packet, ...bad }), false)
  assert.ok(
    room.input(
      a,
      {
        ...packet,
        x: 10000,
        water: 100,
        equipped: 'cutter',
        actions: [
          { kind: 'drop', item: 'cutter' },
          { kind: 'thumper', diameter: 100 },
          { kind: 'shield' },
        ],
      },
      0,
    ),
  )
  assert.equal(room.input(a, packet, 0), false)
  room.tick(40)
  assert.equal(a.p.x, -1)
  assert.ok(a.life.water < 1)
  assert.ok(!a.j.equipped && !a.j.shield && !room.worm.state.charges.length)
  assert.equal(a.ack, 1)
  for (let mask = 0; mask < 256; mask++) assert.equal(buttons(unpack(mask)), mask)
})

test('separate flasks on a shared post, private inventory and exploration, then replenishment', () => {
  const { room, a, b } = pair()
  const s = district(room.seed, 0, 0)[0]
  place(room, a, s.x - 1.4, s.z)
  place(room, b, s.x + 1.4, s.z)
  const ca = new Snapshot(),
    cb = new Snapshot()
  assert.ok(ca.frame(room, a).inventory)
  cb.frame(room, b)
  for (const t of [a, b]) {
    assert.equal(t.life.water, 1)
    t.life.water = 0.4
    queue(room, t, { kind: 'take', id: s.id })
  }
  room.tick(40)
  const first = ca.frame(room, a),
    second = cb.frame(room, b)
  assert.deepEqual(first.inventory.found, [s.id])
  assert.deepEqual(second.inventory.found, [s.id])
  assert.deepEqual(first.ledger.spent, second.ledger.spent)
  assert.equal(first.ledger.provisions, 2)
  assert.deepEqual(second.ledger.spent, [s.id, s.id + '#1'])
  for (const t of [a, b]) assert.ok(t.life.water > 0.67 && t.life.water <= 0.68)
  assert.deepEqual(second.visits, b.route.route)
  const delta = ca.frame(room, a)
  assert.equal(delta.ledger, undefined)
  assert.equal(delta.visits, undefined)
  assert.equal(delta.inventory, undefined)
  room.time += RESUPPLY
  queue(room, b, { kind: 'take', id: s.id })
  room.tick(80)
  assert.deepEqual(b.found, [s.id])
  assert.deepEqual([...room.spent.keys()], [s.id])
  assert.ok(b.life.water > 0.95)
  const rack = Array.from(room.field.racks.values()).find((r) => r.id === 'stillsuit')
  place(room, b, rack.x + 1.45, rack.z)
  queue(room, b, { kind: 'take', id: rackId(rack) })
  room.tick(120)
  assert.ok(b.life.stillsuit && has(b.j, 'stillsuit'))
  assert.ok(!a.life.stillsuit)
})

test('the first shot after joining hits another player. Their belt blocks ranged fire', () => {
  const { room, a, b } = pair()
  a.j.equipped = 'lasgun'
  award(a.j, 'lasgun')
  a.p.pitch = Math.atan2(a.p.y + 1.7 - b.p.y - 1.32, 2)
  const fire = { kind: 'fire' }
  queue(room, a, fire)
  room.tick(40)
  assert.ok(b.battle.injury > 0.5)
  const hurt = b.battle.injury
  award(b.j, 'shield')
  b.j.shield = true
  a.battle.cooldown = 0
  queue(room, a, fire)
  room.tick(80)
  assert.equal(b.battle.injury, hurt)
  assert.ok(b.battle.flashes.some((f) => f.field?.direction))
  const pulse = (t) => new Snapshot().frame(room, t).flashes.find((f) => f.kind === 'shield').field
  assert.equal(pulse(a).holder, b.identity.id)
  assert.equal(pulse(b).holder, undefined)
  b.j.shield = false
  a.battle.cooldown = 0
  queue(room, a, fire)
  room.tick(120)
  assert.equal(b.down.cause, 'combat')
  assert.ok(!room.history.marks.some((k) => k.startsWith('fall/')))
})

test('noise changes both arrival odds and size bias, independent of tick length', () => {
  const walk = attraction(0.02 * 0.04, 0.04, 0)
  const run = attraction(0.05 * 0.04, 0.04, 0)
  assert.ok(Math.abs((1 - run.chance) ** 25 - Math.exp(-0.18 * 0.05)) < 1e-10)
  assert.equal(attraction(0, 0.04, 0).chance, 0)
  assert.ok(run.chance > walk.chance && run.strength > walk.strength)
  assert.ok(Math.abs((1 - run.chance) ** 25 - (1 - attraction(0.05, 1, 0).chance)) < 1e-10)
  assert.ok(attraction(0.05, 0.5, 6).chance < attraction(0.05, 0.5, 0).chance)
})

test('a party sprinting away from seed 123456’s survey flag draws a shared, moving worm', (t) => {
  t.mock.method(Math, 'random', () => 0.00001)
  const room = new Room(123456)
  const { x, z } = room.startingFlag()
  const walkers = Array.from({ length: 7 }, (_, i) => {
    const t = room.join(String(i), 'man', 0)
    place(room, t, x + i * 2, z, Math.atan2(-x, -z))
    return t
  })
  const mask = buttons(new Set(['KeyW', 'ShiftLeft']))
  let ms = 0
  while (!room.worm.state.charges.length && ms < 28000) {
    if (ms % 200 === 0) for (const t of walkers) queue(room, t, undefined, mask, ms)
    room.tick((ms += 40))
  }
  const [w] = room.worm.state.charges
  assert.ok(w && w.remaining > 0)
  const distance = w.remaining
  for (let i = 0; i < 25; i++) room.tick((ms += 40))
  assert.ok(w.remaining < distance)
  const id = room.id(w)
  for (const t of walkers) {
    const frame = decodeFrame(new Snapshot().frame(room, t))
    assert.ok(frame.worms.some((q) => q.id === id))
  }
})

test('a companion can board and inherits the controls on pilot loss. The last departure parks the craft', () => {
  const { room, a, b } = pair()
  place(room, a, pad.x - 3.5, pad.z)
  place(room, b, pad.x + 3.5, pad.z)
  const mount = { kind: 'mount' }
  queue(room, a, mount)
  queue(room, b, mount)
  room.tick(40)
  assert.equal(room.pilot, a)
  assert.ok(a.p.mounted && b.p.mounted)
  const frame = new Snapshot().frame(room, b)
  assert.equal(frame.plane.driver, a.identity.id)
  assert.equal(aircraft(frame.plane, frame.plane, 0.5).piloted, true)
  const heading = room.field.plane.ship.yaw
  assert.ok(room.input(a, { ...seq(a), yaw: heading + 1 }, 50))
  room.tick(80)
  assert.equal(room.field.plane.ship.yaw, heading)
  assert.ok(room.input(a, { ...seq(a), aboard: true, yaw: -0.3, pitch: 0 }, 90))
  room.tick(120)
  assert.equal(room.field.plane.ship.yaw, heading - 0.3)
  room.leave('first', 125)
  assert.equal(room.pilot, b)
  assert.equal(a.seat, 1)
  room.expire(125 + GRACE_MS)
  assert.equal(room.pilot, b)
  room.leave('second', 126 + GRACE_MS)
  room.expire(127 + 2 * GRACE_MS)
  assert.equal(room.pilot, undefined)
  assert.equal(room.field.plane.ship.piloted, false)
  assert.equal(room.departures.get('first').pose.mounted, false)
})

test('the same moving harvester is swallowed before pickup and clears the jaw after lift', () => {
  for (const rescued of [false, true]) {
    const room = new Room(7109)
    room.join('A', 'woman', 0)
    room.time = pickupVisit(rescued) + extractionLead
    const f = room.field
    f.update(room.time, [{ x: 0, z: 0 }], room.worm, 0)
    const cutter = f.sounds.find((m) => m.id === 'crawler')
    const pos = atBasin(cutter.site, operation(room.time).x, 0)
    f.waves = [{ ...pos, bites: true, r: 88, radial: true }]
    f.bite()
    f.bite()
    assert.equal(
      room.history.marks.filter((k) => k.startsWith('swallowed/crawler@')).length,
      Number(!rescued),
    )
  }
})

test('a shared release reaches remote spectators and affects the desert only once', () => {
  const { room, a, b } = pair()
  const desk = launch()
  place(room, a, desk.x, desk.z + 1.75)
  const target = targetAt(0, 0)
  const other = targetAt(6000, 6000)
  queue(room, b, { kind: 'strike', target: other })
  queue(room, a, { kind: 'strike', target })
  room.tick(40)
  assert.equal(room.history.marks[0], 'strike/' + target)
  assert.equal(
    a.notes.some((n) => n.type === 'relay'),
    true,
  )
  assert.ok(new Snapshot().frame(room, b).ledger.marks.includes('strike/' + target))
  place(room, b, desk.x, desk.z + 1.6)
  queue(room, b, { kind: 'strike', target: other })
  room.tick(80)
  assert.ok(!room.history.marks.includes('strike/' + other))
  room.time += sweepSeconds
  room.tick(120)
  assert.ok(room.field.destroyed(0, 0))
})

test('a remote standing player is not a source of footsteps; chat is limited by distance', () => {
  const { room, a, b } = pair()
  const speak = { kind: 'say', line: '  hello  \n  traveller ' }
  queue(room, a, speak)
  room.tick(40)
  assert.deepEqual(b.notes[0], { type: 'chat', name: a.identity.name, text: 'hello traveller' })
  place(room, b, -1, 160)
  room.time += 1
  queue(room, a, speak)
  room.tick(80)
  assert.equal(b.notes.length, 1)
  assert.equal(b.pressure, 0)
  assert.ok(distance(a.p, b.p) > 45)
})

test('the renderer interpolates across wraparound, preserves worm identity and resets on reconnect', () => {
  const { room, a, b } = pair()
  // Stream the district after placing both players by the old ridge.
  room.tick(40)
  const other = b.other()
  const start = { ...other, yaw: Math.PI - 0.01, x: 5 }
  const end = { ...other, yaw: -Math.PI + 0.01, x: 9 }
  const halfway = peer(start, end, 0.5)
  assert.ok(Math.abs(halfway.yaw - Math.PI) < 1e-5)
  assert.equal(halfway.x, 7)
  const timeline = new Timeline()
  const frame = new Snapshot().frame(room, a)
  const earlier = { ...frame, time: frame.time - STEP_SECONDS * 2 }
  const { a: from, b: to, k } = timeline.sample([earlier, frame], 1, 0.073, 0.008)
  assert.equal(from, earlier)
  assert.equal(to, frame)
  assert.ok(Math.abs(k - 0.5) < 1e-6)
  timeline.sample([earlier], 2, 0, 0.01)
  assert.equal(timeline.time, earlier.time)
  const w = { id: 4, dx: 0, dz: 1, x: 0, z: 0, speed: 20, age: 0, remaining: 80, dive: 0 }
  const output = { ...w }
  approach(output, w, { ...w, z: 20, age: 1, remaining: 60 }, 0.5)
  assert.equal(output.z, 10)
  assert.equal(output.id, 4)
  assert.equal(output.remaining, 70)
  assert.deepEqual(district(7109, 0, 0)[0], room.field.stations.get('0,0'))
})

test('per-socket delta rosters survive departures, loadout changes, movement and reconnects', () => {
  const { room, a, b } = pair()
  const c = room.join('third', 'woman', 0)
  place(room, c, 2, 101)
  const cursor = new Snapshot()
  let last
  const read = () => {
    const wire = JSON.parse(JSON.stringify(cursor.frame(room, a)))
    last = decodeFrame(wire, last)
    return wire
  }
  const fresh = read()
  assert.equal(fresh.players.length, 2)
  assert.ok(fresh.actors.length > 0)
  const unchanged = read()
  assert.deepEqual(unchanged.players, [0, 1])
  assert.ok(unchanged.actors.every(Number.isInteger))
  const stationary = last
  b.j.shield = true
  b.j.equipped = 'lasgun'
  b.p.x += 0.123456
  b.p.vz = 4.7777
  b.p.footing.height = 3.6
  c.p.airborne = true
  c.j.hooks = true
  c.life.stillsuit = true
  c.p.mounted = true
  read()
  assert.equal(stationary.players[0].shield, false)
  const [left, right] = last.players
  assert.equal(left.shield, true)
  assert.equal(left.equipped, 'lasgun')
  assert.ok(Math.abs(left.x - b.p.x) <= 0.0005)
  assert.equal(left.vz, 4.778)
  assert.equal(left.slip.height, 3.6)
  assert(right.airborne && right.hooks && right.suited && right.mounted)
  assert.equal(right.outfit, c.identity.outfit)
  assert.equal(right.sex, 'woman')
  c.p.mounted = false
  room.down(c, 'combat', 0)
  room.leave('second', 1)
  room.expire(GRACE_MS + 2)
  read()
  assert.equal(last.players.length, 1)
  assert.equal(last.players[0].id, c.identity.id)
  assert.ok(last.players[0].down && !last.players[0].slip)
  const copy = decodeFrame(JSON.parse(JSON.stringify(new Snapshot().frame(room, a))))
  assert.deepEqual(copy.players, last.players)
  assert.deepEqual(copy.actors, last.actors)
})

test('a shared thumper stays on the same course through a late join and an empty-world checkpoint', () => {
  const { room, a, b } = pair()
  place(room, a, 60, 0)
  a.found.push('thumper:1,0')
  queue(room, a, { kind: 'cycle' })
  queue(room, a, { kind: 'thumper', diameter: 60 })
  room.tick(40)
  const w = room.worm.state.charges.find((w) => w.thumper)
  assert(w)
  const start = w.remaining
  for (let i = 2; i <= 25; i++) room.tick(i * 40)
  const late = room.join('late', 'woman', 1000)
  const snapshot = (t) => decodeFrame(new Snapshot().frame(room, t)).worms
  assert.deepEqual(snapshot(late), snapshot(a))
  assert.ok(w.remaining < start)
  room.leave('first', 1000)
  room.leave('second', 1000)
  room.leave('late', 1000)
  room.expire(1000 + GRACE_MS)
  const frozen = new Room(7109, JSON.parse(JSON.stringify(room.save())))
  const again = frozen.join('first', 'man', 5e6, room.departures.get('first'))
  const path = decodeFrame(new Snapshot().frame(frozen, again)).worms[0]
  assert(path.thumper)
  assert.ok(Math.abs(path.remaining - w.remaining) < 0.001)
  assert.ok(Math.abs(path.dx - w.dx) < 1e-7)
  assert.ok(Math.abs(path.dz - w.dz) < 1e-7)
  frozen.tick(5e6 + 40)
  assert.ok(frozen.worm.state.charges[0].remaining < path.remaining)
})

test('two simultaneous casts on a single worm grant one rider. No phantom rider survives a checkpoint', () => {
  const { room, a, b } = pair()
  const charge = {
    x: 60,
    z: 0,
    dx: 0,
    dz: 1,
    age: 22,
    speed: 22,
    radius: 16,
    remaining: 4,
    dive: 0,
    locked: true,
  }
  room.worm.state.charges.push(charge)
  for (const [t, x] of [
    [a, 78],
    [b, 42],
  ]) {
    place(room, t, x, -9)
    award(t.j, 'ride')
    for (const kind of ['cycle', 'jump', 'mount']) queue(room, t, { kind })
  }
  room.tick(40)
  assert.equal(a.riding.active, charge)
  assert.equal(b.riding.active, undefined)
  assert.ok(!b.p.mounted && a.p.mounted)
  assert.ok(charge.hooks)
  const viewer = decodeFrame(new Snapshot().frame(room, b))
  assert.equal(viewer.players[0].mounted, true)
  assert.equal(viewer.self.riding, undefined)
  assert.equal(viewer.worms[0].hooks.side, 1)
  const resumed = new Room(7109, JSON.parse(JSON.stringify(room.save())))
  assert.equal(resumed.worm.state.charges[0].hooks, undefined)
  room.down(a, 'combat', 60)
  assert.equal(charge.hooks, undefined)
  assert.equal(a.riding.active, undefined)
})

test('an engulfment is local to the victim while the charge continues past other observers', () => {
  const { room, a, b } = pair()
  place(room, a, 60, 0)
  place(room, b, 150, -15)
  assert(room.worm.extraction(room.field.ground, { x: 60, z: 0 }, 4, 46))
  for (let i = 1; i <= 110; i++) room.tick(i * 40)
  assert.equal(a.down.cause, 'worm')
  assert(!b.down && !room.worm.caught)
  const view = decodeFrame(new Snapshot().frame(room, a))
  assert.equal(view.self.engulf.worm, view.worms[0].id)
  assert.ok(view.self.engulf.duration > 2)
  const age = view.worms[0].age
  room.tick(4440)
  assert(room.worm.state.charges[0].age > age)
  room.leave('first', 4500)
  room.join('first', 'man', 4700)
  assert.equal(a.engulf, undefined)
  assert(a.down)
})

test('a short flash survives a skipped render, begins once and never replays on the next frame', () => {
  const play = new Playback()
  const fx = { id: 18, kind: 'lasgun', duration: 0.105, remaining: 0.025 }
  const frames = [
    { time: 10, flashes: [fx] },
    { time: 10.08, flashes: [] },
  ]
  let count = 0
  const see = (dt) => [...play.read(frames, dt, () => count++)]
  assert.equal(see(0.1)[0].remaining, fx.duration)
  assert.equal(count, 1)
  assert.ok(see(0.04)[0].remaining > 0.05)
  assert.equal(see(0.08).length, 0)
  assert.equal(see(0.08).length, 0)
  assert.equal(count, 1)
  play.reset()
  frames.push({ time: 21, flashes: [{ id: 18, kind: 'blast', duration: 3, remaining: 1.5 }] })
  assert.equal(see(0.04)[0].remaining, 1.5)
  assert.equal(count, 1)
})

test('the same shock arrives at each observer once. Joining the crater never replays it', () => {
  const near = new ShockWave(),
    far = new ShockWave(),
    late = new ShockWave()
  const hits = []
  const watch = (wave, age, x) =>
    wave.observe(age, { x: 0, z: 0 }, { x, z: 0 }, (f) => hits.push([x, f.kind]))
  watch(near, 0.03, 80)
  watch(far, 0.03, 4010)
  watch(near, 1, 80)
  watch(far, 1, 4010)
  watch(late, 1, 80)
  assert.deepEqual(hits, [[80, 'atomic']])
  watch(near, 11.58, 80)
  watch(far, 11.58, 4010)
  watch(late, 11.58, 80)
  assert.deepEqual(hits, [
    [80, 'atomic'],
    [4010, 'atomic'],
  ])
})

test('a delayed batch applies one movement step, preserves ordered actions and does not disconnect', () => {
  const { room, a } = pair()
  const start = { ...a.p }
  award(a.j, 'shield')
  for (let i = 0; i < 40; i++) {
    const action = i === 3 || i === 27 ? { kind: 'shield' } : undefined
    queue(room, a, action, i < 39 ? 1 : 4, 1010)
  }
  assert.ok(a.pending.length <= 3)
  room.tick(1040)
  assert.equal(a.ack, 40)
  assert.equal(a.j.shield, false)
  assert.ok(a.keys.has('KeyS') && !a.keys.has('KeyW'))
  assert.ok(distance(start, a.p) < 0.4)
  room.tick(1400)
  assert.equal(a.keys.size, 0)
})

test('the teacher can speak across the low rail. A distant player cannot collect the lesson', () => {
  const { room, a, b } = pair()
  place(room, a, 287, 383.3)
  room.tick(40)
  const id = [...room.people].find(([, p]) => p.post.role === 'rider')[0]
  const ask = { kind: 'talk', id, turn: 7, line: 'Will you teach me how to ride sandworms?' }
  queue(room, a, ask)
  queue(room, b, ask)
  room.tick(80)
  const learned = a.notes.find((n) => n.type === 'reply')
  assert.equal(learned.turn, 7)
  assert.equal(learned.response.teach, 'ride')
  assert(has(a.j, 'ride') && a.j.hooks)
  assert(!has(b.j, 'ride') && !b.j.hooks)
  assert.equal(b.notes.find((n) => n.type === 'reply').response.teach, undefined)
  assert.equal(decodeFrame(new Snapshot().frame(room, b)).players[0].hooks, true)
  assert.equal(room.history.marks.includes('ride'), false)
})

test('shared travel needs sustained movement from both runners and ends on release', () => {
  const { room, a, b } = pair()
  const run = buttons(new Set(['ShiftLeft', 'KeyW', 'KeyX']))
  for (const t of [a, b]) award(t.j, 'step')
  for (let i = 0; i < 210; i++) {
    queue(room, a, null, run, i * 40)
    queue(room, b, null, i < 65 ? 0 : run, i * 40)
    room.tick(i * 40)
    if (i < 115) assert.equal(room.travelRate, 1)
  }
  assert.equal(room.travelRate, 2)
  assert.ok(room.time > 210 * STEP_SECONDS + 1)
  queue(room, b, null, 0, 8400)
  room.tick(8400)
  room.tick(8440)
  assert.equal(room.travelRate, 1)
})

test('restoring the wider grid drops obsolete outposts and preserves generated ones', () => {
  const room = new Room(7109)
  const saved = room.save()
  const count = saved.outposts.length
  assert.ok(count > 0)
  saved.outposts.push({ ...saved.outposts[0], x: 12345, z: 54321 })
  const restored = new Room(7109, saved)
  assert.equal(restored.field.outposts.size, count)
  assert.ok(!restored.field.outposts.has('12345,54321'))
})

test('the western hydration monitor can be collected at its widened survey grid position', () => {
  const room = new Room(238208)
  const t = room.join('monitor', 'man', 0)
  const [post] = district(room.seed, -1, 0)
  assert.equal(post.item, 'hydration')
  place(room, t, post.x + 1.5, post.z)
  queue(room, t, { kind: 'take', id: post.id })
  room.tick(40)
  assert.ok(t.found.includes(post.id))
})

test('sandwalking keeps one tenth of the footfall hazard on soft and drum sand', () => {
  for (const speed of [1.3, 3.2, 7.2])
    for (const drum of [0, 0.55, 1]) {
      const d = disturbance({ worm: 1, drum, rock: false }, speed, 0, STEP_SECONDS)
      const full = attraction(d, STEP_SECONDS, 0)
      const quiet = attraction(d, STEP_SECONDS, 0, sandwalkNoise)
      assert.ok(quiet.chance > 0 && quiet.strength < full.strength)
      assert.ok(Math.abs(Math.log1p(-quiet.chance) / Math.log1p(-full.chance) - 0.1) < 1e-8)
    }
})
