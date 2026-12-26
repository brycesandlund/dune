import test from 'node:test'
import assert from 'node:assert/strict'
import { Room } from '../server/room.ts'
import { act } from '../server/commands.ts'
import { Snapshot } from '../server/snapshot.ts'
import { landingPads, stations } from '../src/flight.ts'
import { GRACE_MS, buttons } from '../src/online/protocol.ts'

const mount = (room, t) => act(room, t, { kind: 'mount' })
const fire = (room, t, rocket = false) => act(room, t, { kind: 'fire', rocket })
function arrive(room, index, count = 7) {
  const f = room.field.fleet[index]
  const team = Array.from({ length: count }, (_, i) => {
    const t = room.join(index + '-' + i, 'woman', 0)
    const s = f.ship
    Object.assign(t.p, {
      x: s.x + 3.9 * Math.cos(s.yaw),
      z: s.z - 3.9 * Math.sin(s.yaw),
      y: s.y,
      airborne: false,
    })
    mount(room, t)
    return t
  })
  return { f, team }
}
function control(room, t, now, keys = [], yaw = 0) {
  assert.equal(
    room.input(
      t,
      { type: 'input', seq: t.seen + 1, mask: buttons(new Set(keys)), yaw, pitch: 0, aboard: true },
      now,
    ),
    true,
  )
}

test('all five pads have room to board, transfer control and disembark seven travellers', () => {
  assert.equal(landingPads.length, 5)
  for (let i = 0; i < landingPads.length; i++) {
    const room = new Room(123456)
    const { f, team } = arrive(room, i)
    room.tick(40)
    assert.equal(f.count, 7)
    assert.equal(f.ship.piloted, true)
    for (const [j, t] of team.entries()) {
      assert.equal(t.seat, 0, 'next pilot on pad ' + i)
      mount(room, t)
      assert.equal(t.craft, undefined)
      assert.equal(t.p.mounted, false)
      assert.equal(f.count, 6 - j)
      assert.equal(f.ship.piloted, j !== 6)
      assert.ok(team.slice(0, j).every((q) => Math.hypot(q.p.x - t.p.x, q.p.z - t.p.z) > 0.8))
    }
  }
})

test('crew aim independently, one ship shares magazines and an engineer services both mounts from reserves', () => {
  const room = new Room(123456)
  const { f, team } = arrive(room, 2)
  const {
    team: [other],
  } = arrive(room, 1, 1)
  const [pilot, gunner, bomber, nav, engineer, port, starboard] = team
  room.tick(40)
  assert.deepEqual(
    team.map((t) => t.seat),
    stations.map((_, i) => i),
  )
  assert.ok(Math.abs(port.p.yaw - starboard.p.yaw + Math.PI) < 1e-6)
  assert.ok(!pilot.battle.world.people.has(gunner.identity.id))
  assert.ok(pilot.battle.world.people.has(other.identity.id))
  const heading = pilot.p.yaw
  for (let now = 80; now < 2060; now += 40) {
    control(room, pilot, now, ['Space'])
    if (now === 80) control(room, gunner, now, ['KeyW'], 0.72)
    room.tick(now)
  }
  assert.ok(f.above > 20)
  assert.equal(gunner.p.yaw, heading + 0.72)
  assert.equal(f.ship.yaw, heading)
  assert.ok(team.every((t) => Math.hypot(t.p.x - pilot.p.x, t.p.z - pilot.p.z) < 3.8))
  mount(room, gunner)
  assert.equal(gunner.seat, 1)
  fire(room, gunner, true)
  fire(room, bomber, false)
  fire(room, port, true)
  fire(room, starboard, true)
  fire(room, nav)
  assert.equal(f.stores.ordnance.lasgun.loaded, 33)
  assert.equal(f.stores.ordnance.launcher.loaded, 5)
  assert.ok(!other.craft.stores.ordnance)
  assert.ok(f.waypoint.until > room.time)
  const snap = new Snapshot()
  assert.deepEqual(snap.frame(room, nav).airfield[1].waypoint, f.waypoint)
  assert.equal(snap.frame(room, other).airfield[1].waypoint, undefined)
  fire(room, engineer)
  assert.deepEqual(f.stores.ordnance, {
    lasgun: { loaded: 36, spare: 105 },
    launcher: { loaded: 6, spare: 11 },
  })
  fire(room, pilot)
  fire(room, engineer)
  assert.equal(f.stores.ordnance.lasgun.loaded, 35)
  room.down(pilot, 'combat', 2080)
  assert.equal(gunner.seat, 0)
  assert.equal(f.count, 6)
  assert.equal(f.ship.piloted, true)
  assert.equal(f.stores.ordnance.lasgun.loaded, 35)
  assert.equal(other.seat, 0)
})

test('boarding during pilot grace puts an online person in charge. An empty ship persists on the ground', () => {
  const room = new Room(7109)
  const {
    f,
    team: [a],
  } = arrive(room, 1, 1)
  room.leave('1-0', 200)
  const b = room.join('new', 'man', 201)
  Object.assign(b.p, { x: f.ship.x + 4, y: f.ship.y, z: f.ship.z, airborne: false })
  mount(room, b)
  assert.equal(b.seat, 0)
  assert.equal(a.seat, 1)
  room.leave('new', 300)
  assert.equal(room.join('1-0', 'woman', 400), a)
  assert.equal(a.seat, 0)
  room.join('new', 'man', 401)
  for (let i = 0; i < 60; i++) {
    control(room, a, 440 + 40 * i, ['Space'])
    room.tick(440 + 40 * i)
  }
  assert.ok(f.above > 25)
  const reboot = new Room(room.seed, structuredClone(room.save()))
  assert.equal(reboot.field.fleet[1].ship.piloted, false)
  assert.equal(reboot.field.fleet[1].count, 0)
  room.leave('new', 3100)
  room.leave('1-0', 3300)
  room.expire(GRACE_MS + 3400)
  assert.equal(f.count, 0)
  assert.equal(f.ship.piloted, false)
  assert.ok(f.stopped)
  for (const field of [room.field, reboot.field]) {
    const landed = field.fleet[1]
    assert.equal(landed.ship.y, field.floor(landed.ship.x, landed.ship.z))
  }
})
