import test from 'node:test'
import assert from 'node:assert/strict'
import { airEndurance, sweptContact, fatalSpeed, turbulence } from '../src/airspace.ts'
import { Flight, validAirframe } from '../src/flight.ts'
import { Player } from '../src/player.ts'
import { frontAt } from '../src/storm.ts'
import { newJourney } from '../src/journey.ts'
import { Room } from '../server/room.ts'
import { board, disembark } from '../server/crew.ts'
import { Snapshot } from '../server/snapshot.ts'

const clear = (_p, _v, d) => d
function scene(y = 100) {
  const ground = { sample: () => 0, canopy: () => 0 }
  const f = new Flight(newJourney(), ground)
  const p = new Player(ground)
  Object.assign(f.ship, { x: 0, z: 0, y, yaw: 0 })
  f.attach(p)
  f.blades = 1
  return { p, f }
}

test('flared descent is safe, a boosted dive and a dry fall cause a lethal impact', () => {
  for (const mode of ['normal', 'dive', 'dry']) {
    const { p, f } = scene()
    if (mode === 'dry') f.ship.tank = 0
    let impact = 0
    for (let i = 0; i < 500 && f.above > 0; i++)
      impact = Math.max(
        impact,
        f.fly(
          0.04,
          p,
          new Set(mode === 'normal' ? ['KeyC'] : mode === 'dive' ? ['ShiftLeft', 'KeyC'] : ['Space']),
          clear,
        ),
      )
    assert.equal(f.ship.y, 0)
    assert.equal(impact >= fatalSpeed, mode !== 'normal', mode)
    if (mode === 'normal') assert(impact < 10)
  }
})

test('swept static contact catches a wing, a low ceiling, a cliff and a stopped craft', () => {
  for (const obstacle of ['wing', 'overhang', 'cliff', 'dock']) {
    const { p, f } = scene()
    p.vz = 65
    if (obstacle === 'cliff') f.terrain.sample = () => 200
    if (obstacle === 'overhang') f.climb = 32
    const impact = f.fly(0.04, p, new Set(['KeyW']), (o, v, d) => {
      const blocked =
        obstacle === 'wing'
          ? o.x > 1
          : obstacle === 'overhang'
            ? v.y > 0
            : obstacle === 'dock'
              ? v.z > 0
              : false
      return blocked ? 0.16 : d
    })
    assert(impact > fatalSpeed, obstacle)
    if (obstacle !== 'overhang') assert.equal(p.z, 0)
  }
})

test('airframe range is finite, boost is costly and a parked tank is conserved', () => {
  const { p, f } = scene()
  for (let i = 0; i < 250; i++) f.fly(0.04, p, new Set(['KeyW']), clear)
  assert(Math.abs(f.fuel - (1 - 10 / airEndurance)) < 1e-8)
  const before = f.fuel
  for (let i = 0; i < 250; i++) f.fly(0.04, p, new Set(['ShiftLeft', 'KeyW']), clear)
  assert(before - f.fuel > 1.8 * (1 - before))
  const ship = { ...f.ship }
  assert(validAirframe(ship, ship, p, 1))
  assert(!validAirframe(ship, { ...ship, tank: 1.1 }, p, 1))
  const parked = scene(0)
  parked.f.ship.tank = 0.1
  parked.f.fly(1, parked.p, new Set(), clear)
  assert.equal(parked.f.fuel, 0.1)
})

test('storm controls fight changing lateral gusts and downdrafts without dragging parked craft', () => {
  const t = 300,
    x = 50,
    z = frontAt(44, t, 0) + 200
  const { p, f } = scene()
  Object.assign(f.ship, { x, z })
  let sink = 0,
    lean = 0
  for (let i = 0; i < 220; i++) {
    const gust = turbulence(44, t + 0.04 * i, f.ship)
    assert(gust?.strength > 0)
    f.fly(0.04, p, new Set(), clear, 1, gust)
    sink = Math.min(sink, f.climb)
    lean = Math.max(lean, Math.abs(f.bank))
  }
  assert(lean > 0.2 && sink < -13)
  assert(Math.hypot(p.x - x, p.z - z) > 15)
  const parked = scene(0)
  const before = { ...parked.f.ship }
  parked.f.fly(0.04, parked.p, new Set(), clear, 1, turbulence(44, t, { x, y: 0, z }))
  assert.deepEqual(parked.f.ship, before)
  assert.equal(turbulence(44, t, { x, y: 900, z }), undefined)
})

function launch(r, index, count = 1) {
  const f = r.field.fleet[index]
  const crew = Array.from({ length: count }, (_, i) => {
    const t = r.join('pilot' + index + '-' + i, 'woman', 0)
    Object.assign(t.p, { x: f.ship.x + 4, y: f.ship.y, z: f.ship.z, airborne: false })
    board(r, t)
    assert.equal(t.craft, f)
    return t
  })
  return { f, crew }
}

test('the tank follows the plane across seats, saves and off-pad landings, and refills at a pad', () => {
  const r = new Room(123456)
  const {
    f,
    crew: [a, b],
  } = launch(r, 0, 2)
  f.ship.tank = 0.44
  assert.equal(new Snapshot().frame(r, b).plane.tank, 0.44)
  disembark(r, a)
  assert.equal(b.seat, 0)
  assert.equal(f.fuel, 0.44)
  const back = new Room(r.seed, structuredClone(r.save()))
  assert.equal(back.field.plane.fuel, 0.44)
  disembark(r, b)
  assert.equal(f.ship.piloted, false)
  assert.equal(f.fuel, 1)
  const off = scene(0)
  off.f.ship.tank = 0.12
  assert.equal(off.f.exit(off.p, clear), '')
  off.f.attach(off.p)
  assert.equal(off.f.fuel, 0.12)
})

test('head-on impact takes out both aircraft and their crews in one tick, a flyover does not', () => {
  for (const clearance of [0, 30]) {
    const room = new Room(123456)
    const both = [launch(room, 0, 2), launch(room, 1, 2)]
    for (const [
      i,
      {
        f,
        crew: [t],
      },
    ] of both.entries()) {
      const sign = i ? 1 : -1
      Object.assign(f.ship, { x: 100, y: 500 + i * clearance, z: sign * 5.9, yaw: 0 })
      f.attach(t.p)
      f.blades = 1
      t.p.vz = -sign * 76
    }
    room.tick(40)
    for (const { f, crew } of both) {
      assert.equal(f.wrecked, !clearance)
      for (const q of crew) {
        if (clearance) assert.ok(!q.down && q.craft)
        else {
          assert.equal(q.down?.cause, 'crash')
          assert(!q.craft && !q.p.mounted)
        }
      }
    }
    if (!clearance) assert(new Room(room.seed, structuredClone(room.save())).field.fleet[1].wrecked)
  }
})

test('a moving hull can strike a hovering cockpit between samples and misses above it', () => {
  const hull = {
    site: { x: 12, z: 0, cos: 1, sin: 0 },
    reach: 3,
    boxes: [{ x: 0, z: 0, a: 2, b: 1, low: 3, high: 5 }],
  }
  const box = { x: 0, z: 0, a: 1, b: 1, low: 3, high: 5 }
  const scout = { site: { x: 0, z: 0, cos: 1, sin: 0 }, reach: 2, boxes: [box] }
  const idle = { x: 0, y: 0, z: 0 }
  const velocity = { x: 22, y: 0, z: 0 }
  assert.equal(sweptContact(scout, idle, hull, velocity), 22)
  assert.equal(sweptContact(hull, velocity, scout, idle), 22)
  box.low = 6
  box.high = 8
  assert.equal(sweptContact(scout, idle, hull, velocity), 0)
})
test('a full speed harness collision injures through the suit, glancing motion stays safe', () => {
  for (const direct of [true, false]) {
    const p = new Player({ sample: () => 0 }, (q) => {
      q.x = Math.min(0, q.x)
    })
    Object.assign(p, {
      x: 0,
      z: 0,
      y: 50,
      floating: true,
      vx: direct ? 29 : 0,
      vz: direct ? 0 : 29,
      yaw: 0,
    })
    const damage = p.move(0.04, new Set([direct ? 'KeyD' : 'KeyW', 'ShiftLeft']), () => {}, 1)
    assert.equal(damage, direct ? 1 : 0)
  }
})

test('empty tanks allow escape from a stranded landing, never from a midair stall', () => {
  const { p, f } = scene(24)
  f.ship.tank = 0
  assert.match(f.exit(p, clear), /land/)
  const roof = (_p, v, d) => (v.y < 0 ? Math.min(0.2, d) : d)
  assert.equal(f.exit(p, roof), '')
  assert.equal(p.mounted, false)
  assert.equal(p.airborne, true)
  assert.ok(p.y > 24)
  assert.equal(f.fuel, 0)
})

test('extended wings can collide even if the cabins miss, folded wings clear the gap', () => {
  for (const extended of [false, true]) {
    const room = new Room(123456)
    const pilots = []
    for (let i = 0; i < 2; i++) {
      const {
        f,
        crew: [t],
      } = launch(room, i)
      Object.assign(f.ship, { x: 100 + i * 16, y: 500, z: (i ? 1 : -1) * 3.9, yaw: 0 })
      f.attach(t.p)
      f.blades = Number(extended)
      t.p.vz = (i ? -1 : 1) * 76
      pilots.push(t)
    }
    room.tick(40)
    for (const t of pilots) assert.equal(t.down?.cause, extended ? 'crash' : undefined)
  }
})

test('near-parallel contact is governed by closing speed, not cruise speed', () => {
  const wall = {
    site: { x: 0, z: 0, cos: 1, sin: 0 },
    reach: 40,
    boxes: [{ x: 0, z: 0, a: 5, b: 30, low: 40, high: 70 }],
  }
  const craft = {
    site: { x: 6.97, z: 4, cos: 0, sin: 1 },
    reach: 3,
    boxes: [{ x: 0, z: 0, a: 1, b: 2, low: 54, high: 57 }],
  }
  const idle = { x: 0, y: 0, z: 0 }
  const glancing = { x: -0.08, y: 0, z: 3 }
  assert.equal(sweptContact(wall, idle, craft, glancing), 0.08)
  assert.equal(sweptContact(craft, glancing, wall, idle), 0.08)
  assert.equal(sweptContact(craft, { ...glancing, x: 0.02 }, wall, idle), 0)
})

test('two harness flyers can collide, including between frame samples', () => {
  const room = new Room(123456)
  const both = [room.join('first', 'man', 0), room.join('second', 'woman', 0)]
  for (const [i, t] of both.entries()) {
    t.j.marks.push('suspensor')
    t.j.fuel = 1
    Object.assign(t.p, {
      x: 60,
      z: i ? 1 : -1,
      y: 500,
      yaw: 0,
      floating: true,
      airborne: true,
      vz: i ? -29 : 29,
    })
  }
  room.tick(40)
  assert.deepEqual(
    both.map((t) => t.down?.cause),
    ['crash', 'crash'],
  )
})

test('every pad is clear for an ordinary lift, controlled descent and disembarkation', () => {
  const room = new Room(7109)
  const pilots = room.field.fleet.map((_, i) => launch(room, i))
  for (let i = 1; i <= 210; i++) {
    for (const {
      crew: [t],
    } of pilots) {
      t.inputAt = i * 40
      t.keys = new Set(i < 62 ? ['Space'] : ['KeyC'])
    }
    room.tick(i * 40)
    if (i === 61) for (const { f } of pilots) assert(f.above > 28, f.dockId + ' cleared the pad')
  }
  for (const {
    f,
    crew: [t],
  } of pilots) {
    assert(f.stopped, f.dockId)
    assert(!t.down && !t.battle.injury, f.dockId)
    disembark(room, t)
    assert(!t.p.mounted)
    assert.equal(f.fuel, 1)
  }
})

test('a gunship ignores pilots behind cover and only warns the plane under fire', () => {
  const room = new Room(7109)
  const [covered, open] = [launch(room, 0), launch(room, 1)]
  room.war.occupied = room.time - 10
  const gun = room.field.plane
  gun.placeSentry(room.time)
  const { x, y, z } = gun.sentry
  for (const [
    i,
    {
      f,
      crew: [t],
    },
  ] of [covered, open].entries()) {
    Object.assign(f.ship, { x: x + 50 + i * 50, y: y + 30, z, yaw: 0 })
    f.attach(t.p)
    t.battle.world.sample = () => 0
    t.battle.world.trace = i ? clear : () => 10
  }
  room.combat(0.04)
  assert.equal(covered.f.threat, 0)
  assert(open.f.threat > 0)
  assert.equal(covered.crew[0].battle.injury, 0)
  assert(open.crew[0].battle.injury > 0)
  assert.equal(gun.hull.time, room.time)
})
test('a harness stops on top of a roof or under an overhang, without a sideways teleport', () => {
  for (const sign of [1, -1]) {
    const p = new Player({ sample: () => 0 }, undefined, (_o, v, d) =>
      v.y === sign ? Math.min(0.1, d) : d,
    )
    Object.assign(p, { x: 0, z: 0, y: 50, vy: sign * 30, floating: true })
    const damage = p.move(0.04, new Set(), () => {}, 1)
    assert.equal(damage, 1)
    assert.equal(p.vy, 0)
    assert(Math.abs(p.y - 50) < 0.1)
    assert.deepEqual([p.x, p.z], [0, 0])
  }
})

test('a wing clipping a tower at cruise downs the crew even when the cabin clears it', () => {
  const room = new Room(123456)
  const {
    f,
    crew: [a, b],
  } = launch(room, 0, 2)
  Object.assign(f.ship, { x: 80, y: 500, z: 0, yaw: 0 })
  f.attach(a.p)
  a.p.vz = 42
  f.blades = 1
  const tower = {
    site: { x: 90, z: 1, cos: 1, sin: 0 },
    reach: 8,
    boxes: [{ x: 0, z: 0, a: 0.6, b: 0.7, low: 480, high: 510 }],
  }
  room.field.plots.set('tower', tower)
  room.airspace.start(room, 0.04)
  room.airspace.fly(room, a, f, 0.04)
  room.airspace.resolve(room, 0.04, 40)
  assert.equal(a.down?.cause, 'crash')
  assert.equal(b.down?.cause, 'crash')
})
