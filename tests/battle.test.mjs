import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle, traceShot } from '../src/combat.ts'
import { Person } from '../src/people/patrol.ts'
import { newJourney, fallen } from '../src/journey.ts'
import { Flight, pad, flightFloor } from '../src/flight.ts'
import { Player } from '../src/player.ts'
import { burrows } from '../src/landmarks.ts'

function scene() {
  const j = newJourney()
  const map = {
    people: new Map(),
    sample: () => 0,
    canopy: () => 0,
    hulls: [],
    trace: (_origin, _aim, d) => d,
    collide: () => {},
  }
  const p = new Player(map)
  Object.assign(p, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, eye: 1.7 })
  const listener = [],
    logs = []
  const battle = new Battle(
    map,
    j,
    () => logs.push(j.marks.slice()),
    () => {},
    (f) => listener.push(f.kind),
  )
  const guard = new Person({
    id: '1,2/watch',
    role: 'guard',
    variant: 0,
    x: 0,
    z: 18,
    yaw: Math.PI,
    weapon: 'lasgun',
    route: [],
  })
  map.people.set(guard.post.id, guard)
  const run = (frames, engage = false) => {
    for (let i = 0; i < frames; i++) {
      guard.update(1 / 60, p, map, map, false)
      battle.step(1 / 60, p, engage)
    }
  }
  return { j, p, map, battle, listener, logs, guard, run }
}
test('the muzzle respects hard cover, terrain and weapon range before registering a hit', () => {
  const { j, p, map, battle, guard, run, logs } = scene()
  const o = { x: 0, y: 1.7, z: 0 },
    d = { x: 0, y: 0, z: 1 }
  assert.equal(traceShot(map, o, d, 100).person, guard)
  const saved = map.trace
  map.trace = () => 10
  assert.equal(traceShot(map, o, d, 100).person, undefined)
  map.trace = saved
  map.sample = (_x, z) => (z >= 5 && z <= 10 ? 2 : 0)
  assert.ok(Math.abs(traceShot(map, o, d, 100).range - 5) < 0.01)
  map.sample = () => 0
  guard.z = 42
  battle.shoot(p, 'maula')
  assert.equal(guard.hp, 1)
  battle.shoot(p, 'lasgun')
  assert.equal(guard.hp, 1)
  run(20)
  battle.shoot(p, 'lasgun')
  assert.ok(guard.hp <= 0)
  assert.equal(logs.length, 1)
  assert.deepEqual(fallen(j.marks, guard.post.id), { x: 0, z: 42 })
  run(70)
  assert.equal(guard.fall, 1)
  assert.equal(traceShot(map, o, d, 100).person, undefined)
})
test('a fist connects once at arm’s length, even with blade training, and cannot hit through cover', () => {
  const { j, p, map, guard, battle, run } = scene()
  j.marks.push('blade')
  guard.z = 1.05
  battle.punch(p)
  run(10)
  assert.equal(guard.hp, 1)
  battle.punch(p)
  run(6)
  assert.ok(guard.hp > 0.9 && guard.hp < 0.95)
  const after = guard.hp
  run(17)
  assert.equal(guard.hp, after)
  assert.equal(battle.punching, false)
  guard.z = 2.2
  battle.punch(p)
  run(32)
  assert.equal(guard.hp, after)
  guard.z = 1.05
  map.trace = () => 0.25
  battle.punch(p)
  run(32)
  assert.equal(guard.hp, after)
  map.trace = (_o, _d, r) => r
  battle.punch(p)
  run(6)
  battle.cancelAttack()
  run(26)
  assert.equal(guard.hp, after)
  p.mounted = true
  battle.punch(p)
  assert.equal(battle.punching, false)
})

test('a guard fires on sight, then loses the intruder behind cover', () => {
  const { j, battle, listener, map, run, guard } = scene()
  run(1, true)
  assert.equal(listener[0], 'order')
  assert.ok(listener.includes('lasgun'))
  assert.ok(battle.injury > 0)
  const injury = battle.injury
  map.trace = () => 0.5
  run(160, true)
  assert.equal(guard.alert, 0)
  assert.equal(battle.injury, injury)
  run(400, true)
  assert.equal(battle.injury, 0)
  assert.ok(!j.defeat)
})
test('a shield stops ranged hits but guards advance to blade range and can kill a shielded player', () => {
  const { j, battle, p, guard, run, listener } = scene()
  j.shield = true
  guard.alert = 1
  run(127, true)
  assert.equal(battle.injury, 0)
  assert.ok(listener.includes('shield'))
  assert.ok(guard.z < 14)
  run(455, true)
  assert.ok(listener.includes('sword'))
  assert.equal(j.defeat, 'combat')
  const duel = scene()
  duel.guard.z = 1.3
  duel.battle.shoot(p, 'sword')
  duel.run(19)
  assert.ok(duel.guard.hp > 0 && duel.guard.hp < 1)
  const trained = scene()
  trained.guard.z = 1.3
  trained.j.marks.push('blade')
  trained.battle.shoot(p, 'crysknife')
  assert.equal(trained.guard.hp, 1)
  trained.run(10)
  assert.ok(trained.guard.hp <= 0)
})
test('the personal field points to the attacker even after turning, and never flashes for a blade', () => {
  const { j, battle, p, run } = scene()
  j.shield = true
  const source = { x: -3, y: 1.35, z: 4 }
  battle.wound(0.25, p, false, j.shield, source)
  const flash = battle.flashes[0]
  source.x = 13
  p.yaw = Math.PI
  run(12)
  assert.deepEqual(flash.field.direction, { x: -0.6, y: 0, z: 0.8 })
  assert.equal(battle.injury, 0)
  battle.wound(0.25, p, true)
  assert.equal(battle.injury, 0.25)
  assert.equal(battle.flashes.length, 1)
  run(36)
  assert.equal(battle.flashes.length, 0)
  j.shield = false
  battle.wound(0.25, p)
  assert.equal(battle.injury, 0.5)
  assert.equal(battle.flashes.length, 0)
})

test('hits land on the moving shield, keep separate centres and expire independently', () => {
  const { j, p, map, battle, listener, run } = scene()
  map.people.clear()
  const flight = new Flight(j, map)
  const { hull, sentry } = flight
  map.hulls = [hull]
  Object.assign(hull.site, { x: 0, z: 84, sin: 0, cos: 1 })
  Object.assign(hull.boxes[0], { low: -1, high: 5 })
  Object.assign(sentry, { y: 0, bank: 0 })
  const origin = { x: 0, y: 1.7, z: 0 },
    dir = { x: 0, y: 0, z: 1 }
  hull.fieldTrace = () => undefined
  assert.equal(traceShot(map, origin, dir, 300).hull, undefined)
  const wing = { part: 7, local: { x: 9, y: 0.23, z: -0.43 } }
  const body = { part: 0, local: { x: -2, y: 1.7, z: -3 } }
  hull.fieldTrace = () => ({ range: 81, contact: hull.site.x ? body : wing })
  map.trace = () => 52
  assert.equal(traceShot(map, origin, dir, 300).hull, undefined)
  assert.equal(traceShot(map, origin, dir, 300).contact, undefined)
  map.trace = (_p, _v, d) => d
  battle.shoot(p, 'lasgun')
  run(25)
  hull.site.x = 2
  battle.shoot(p, 'lasgun')
  assert.deepEqual(listener, ['lasgun', 'shield', 'lasgun', 'shield'])
  const hits = battle.flashes.filter((f) => f.field)
  assert.deepEqual(
    hits.map((f) => f.field.contact),
    [wing, body],
  )
  assert.ok(hits.every((f) => f.field.hull === 'gunship' && !f.field.pierced))
  assert.equal(battle.hitMarker, 0)
  run(32)
  assert.deepEqual(battle.flashes, [hits[1]])
  run(25)
  assert.equal(battle.flashes.length, 0)
})

test('rocket travel, blast radius, armoured and shielded hulls have distinct outcomes', () => {
  const { j, p, map, battle, listener, guard, run } = scene()
  guard.x = 3
  guard.z = 49
  const ship = {
    site: { x: 0, z: 54, sin: 0, cos: 1 },
    boxes: [{ x: 0, z: 0, a: 3, b: 5, low: 0, high: 4 }],
    reach: 20,
    id: 'gunship',
    time: 89,
    strength: 2,
    shield: true,
  }
  map.hulls = [ship]
  battle.shoot(p, 'cutter')
  assert.ok(listener.includes('shield'))
  run(91)
  battle.shoot(p, 'launcher')
  run(15)
  assert.equal(battle.rockets.length, 1)
  assert.equal(guard.hp, 1)
  run(10)
  assert.equal(battle.rockets.length, 0)
  assert.ok(battle.flashes.some((f) => f.field?.hull === 'gunship' && f.field.pierced))
  assert.ok(guard.hp <= 0 && !j.marks.some((m) => m.startsWith('wreck/')))
  run(100)
  battle.shoot(p, 'launcher')
  run(25)
  assert.ok(j.marks.includes('wreck/gunship@89.000'))
  assert.equal(battle.injury, 0)
  ship.id = 'crawler'
  ship.shield = false
  ship.strength = 1.5
  run(120)
  battle.shoot(p, 'lasgun')
  assert.ok(!j.marks.includes('wreck/crawler@89.000'))
  run(31)
  battle.shoot(p, 'cutter')
  assert.ok(j.marks.includes('wreck/crawler@89.000'))
})
test('flight takes off, avoids cave interiors and comes to rest for a safe dismount', () => {
  const { p, map, j } = scene(),
    f = new Flight(j, map)
  Object.assign(p, pad)
  assert.ok(f.nearby(p))
  j.shield = true
  f.attach(p)
  assert.ok(!j.shield && f.active && p.mounted)
  const fly = (frames, ...input) => {
    const keys = new Set(input)
    for (let frame = 0; frame < frames; frame++) f.fly(1 / 60, p, keys, map.trace)
  }
  fly(190, 'Space', 'KeyW')
  assert.ok(f.above > 38 && Math.hypot(p.x - pad.x, p.z - pad.z) > 63)
  assert.match(f.exit(p, map.trace), /land/)
  fly(300, 'KeyC')
  assert.equal(f.above, 0)
  assert.equal(
    f.exit(p, () => 0.1),
    'Find a clear landing site',
  )
  assert.equal(f.exit(p, map.trace), '')
  assert.ok(!p.mounted && !f.active && f.nearby(p))
  assert.ok(flightFloor(map, burrows[0].x, burrows[0].z) > 37)
})

test('cockpit turn, bank and reduced camera motion agree across frame rates', () => {
  const angles = []
  for (const hz of [24, 60, 120]) {
    const { p, j, map } = scene()
    const flight = new Flight(j, map)
    flight.attach(p)
    const keys = new Set(['KeyW', 'Space', 'ShiftLeft'])
    for (let i = 0; i < 3 * hz; i++) flight.fly(1 / hz, p, keys, map.trace)
    keys.add('ArrowRight')
    const start = p.yaw
    for (let i = 0; i < hz; i++) {
      p.arrowLook(1 / hz, keys)
      flight.fly(1 / hz, p, keys, map.trace)
    }
    assert.ok(Math.abs(p.yaw - start - 1.8) < 0.00001)
    assert.ok(flight.bank < -0.31 && p.roll < -0.13)
    angles.push(flight.bank)
    flight.fly(1 / hz, p, keys, map.trace, 0)
    assert.ok(p.roll === 0 && p.bob === 0 && flight.bank < -0.3)
  }
  assert.ok(Math.max(...angles) - Math.min(...angles) < 0.01)
})
test('landing gear moves with the wave without rewriting a parked aircraft checkpoint', () => {
  const { j, map, p } = scene()
  const f = new Flight(j, map)
  f.attach(p)
  f.settle(6)
  assert.equal(f.ship.y, 0)
  assert.equal(f.exit(p, map.trace), '')
  const saved = { ...j.flight }
  for (const craft of [f, new Flight(j, map)]) {
    craft.settle(-6)
    assert.equal(craft.dock.boxes[0].low, -6.3)
    assert.equal(craft.nearby(p), false)
    craft.settle(0.25)
    assert.ok(craft.nearby(p))
    assert.deepEqual(j.flight, saved)
  }
})

test('a fleeing sentinel lengthens their stride to keep plausible cadence across frame rates', () => {
  for (const hz of [24, 60, 120]) {
    const { p, map } = scene()
    const npc = new Person({ role: 'guard', x: 0, z: 4, yaw: 0, variant: 0, route: [] })
    for (let n = 0; n < hz * 4; n++) npc.update(1 / hz, p, map, map, false, { x: 0, z: 70 })
    assert.ok(npc.z > 24 && npc.z < 27)
    assert.ok(npc.stride > 12 && npc.stride < 16)
  }
})

test('a live cutting beam tracks the aim and delivers only one pulse per target', () => {
  const { p, map, guard, battle, run, j } = scene()
  p.yaw = Math.PI * 0.5
  guard.z = 12
  map.hulls = [
    {
      site: { x: 0, z: 41, sin: 0, cos: 1 },
      boxes: [{ x: 0, z: 0, a: 3, b: 2, low: 0, high: 5 }],
      reach: 18,
      id: 'crawler',
      time: 12,
      strength: 2,
    },
  ]
  battle.shoot(p, 'cutter')
  const beam = battle.flashes[0]
  assert.ok(beam.to.x > 1450 && beam.duration > 0.8)
  run(8)
  p.yaw = 0
  run(3)
  assert.ok(guard.hp <= 0 && beam.to.z > 36)
  run(29)
  assert.ok(!j.marks.some((k) => k.startsWith('wreck/')))
  run(46)
  assert.ok(!battle.flashes.includes(beam))
  battle.shoot(p, 'cutter')
  assert.ok(j.marks.some((k) => k.startsWith('wreck/')))
})
test('a thrust reaches farther and resolves on contact, a holstered swing cancels', () => {
  const { p, battle, guard, run } = scene()
  guard.z = 2.7
  battle.shoot(p, 'crysknife')
  run(28)
  assert.equal(guard.hp, 1)
  battle.shoot(p, 'crysknife', undefined, true)
  battle.cancelAttack()
  run(28)
  assert.equal(guard.hp, 1)
  battle.shoot(p, 'crysknife', undefined, true)
  run(4)
  assert.equal(guard.hp, 1)
  run(9)
  assert.ok(guard.hp < 1)
})

test('a sustained beam counts one hit per moving hull, even when its box is rebuilt each tick', () => {
  const { j, p, map, battle, run } = scene()
  map.people.clear()
  const id = 'siege-1'
  const target = {
    id,
    title: 'Siege monitor',
    strength: 8.4,
    reach: 114,
    time: 12,
    site: { x: 0, z: 157, sin: 0, cos: 1 },
    boxes: [{ x: 0, z: 0, a: 79, b: 114, low: 0, high: 64 }],
  }
  map.hulls.push(target)
  for (let n = 0; n < 5; n++) {
    battle.shoot(p, 'cutter')
    for (let frame = 0; frame < 92; frame++) {
      map.hulls[0] = {
        ...target,
        time: 12 + (n * 92 + frame) / 60,
        site: { ...target.site, x: frame * 0.04 },
      }
      run(1)
    }
    assert.equal(j.marks.filter((k) => k.startsWith('wreck/' + id + '@')).length, n === 4 ? 1 : 0)
  }
})

test('a guard has to hit a live shield before swapping to a blade and running in', () => {
  const { j, guard, battle, listener, run, map } = scene()
  j.shield = true
  const clear = map.trace
  map.trace = () => 1
  run(120, true)
  assert.ok(!guard.drewBlade && !listener.includes('lasgun'))
  map.trace = clear
  run(36, true)
  assert.equal(guard.held, 'sword')
  assert.ok(guard.charging && guard.speed > 5)
  assert.equal(battle.injury, 0)
  for (let i = 0; i < 230 && !guard.strike; i++) run(1, true)
  assert.equal(listener.filter((x) => x === 'lasgun').length, 1)
  assert.ok(listener.includes('shield') && listener.includes('sword'))
  assert.ok(guard.strike > 0 && battle.injury > 0)
})
test('a shooter can resume fire after a shield drops and respects disarmament mid-charge', () => {
  const { j, guard, battle, listener, run } = scene()
  j.shield = true
  run(15, true)
  assert.equal(guard.held, 'sword')
  j.shield = false
  run(85, true)
  assert.equal(guard.held, 'lasgun')
  assert.ok(battle.injury > 0)
  j.shield = true
  run(60, true)
  assert.ok(guard.drewBlade)
  guard.dropped = guard.disarmed = true
  const count = listener.length
  run(360, true)
  assert.equal(listener.length, count)
  assert.ok(!guard.drewBlade)
})
test('a rifle tracks a strafing target through its reload and checks cover before firing again', () => {
  const { p, guard, battle, listener, run, map } = scene()
  guard.z = 36
  guard.cooldown = 0.93
  for (let i = 0; i < 63; i++) {
    p.x += 3.6 / 60
    run(1, true)
  }
  assert.ok(battle.injury > 0)
  assert.equal(listener.filter((q) => q === 'lasgun').length, 1)
  map.trace = () => 1
  run(90, true)
  assert.equal(listener.filter((q) => q === 'lasgun').length, 1)
})
