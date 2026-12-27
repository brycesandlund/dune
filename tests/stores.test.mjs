import test from 'node:test'
import assert from 'node:assert/strict'
import { Room } from '../server/room.ts'
import { Snapshot } from '../server/snapshot.ts'
import { act, validInput } from '../server/commands.ts'
import { award, draw, has, newJourney } from '../src/journey.ts'
import { magazine, magazines, burnFuel, drinkStored, packFlask, refitId } from '../src/stores.ts'
import { equipment, district, reserve } from '../src/sites.ts'
import { rackSupply, supply } from '../src/provisions.ts'
import {
  BEACON_SECONDS,
  decodeFrame,
  STEP_SECONDS,
  GRACE_MS,
  REVIVE_MS,
  rackId,
  RESUPPLY,
} from '../src/online/protocol.ts'
import { pad, burrows, fountain, fixturePoint, mentors, localBasins, camp } from '../src/landmarks.ts'
import { alertWitnesses, alarmSeconds, pursuing, pursue } from '../src/people/alarm.ts'
import { Person } from '../src/people/patrol.ts'
import { traceShot, toward } from '../src/combat.ts'
import { northRotation, rescuePin } from '../src/paracompass.ts'

const copy = (x) => JSON.parse(JSON.stringify(x))
const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' vs ' + expected)
function position(room, t, x, z) {
  const y = room.field.floor(x, z)
  Object.assign(t.p, { x, y, z, airborne: false, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0 })
  t.syncTarget()
}
function pair() {
  const room = new Room(7109)
  const a = room.join('one', 'woman', 0),
    b = room.join('two', 'man', 0)
  position(room, a, 0, 100)
  position(room, b, 5, 100)
  room.tick(40)
  return { room, a, b }
}
function equip(t, id) {
  award(t.j, id)
  draw(t.j, id)
}
const ticks = (room, n) => {
  for (let i = 1; i <= n; i++) room.tick(i * 40)
}
function restore(room, t) {
  const next = new Room(room.seed, copy(room.save()))
  const back = next.join('one', 'woman', 1, copy(t.save()))
  return { next, back }
}

test('flasks preserve the whole drink across the exact threshold, including a large step', () => {
  const j = newJourney(),
    life = { water: 1 }
  for (let i = 0; i < 3; i++) assert.ok(packFlask(j, life))
  assert.equal(packFlask(j, life), undefined)
  assert.equal(j.flasks, 3)
  life.water = 1 - reserve + 1e-7
  assert.equal(drinkStored(j, life), 0)
  life.water = 1 - reserve
  assert.equal(drinkStored(j, life), 1)
  near(life.water, 1)
  life.water = 0.37
  assert.equal(drinkStored(j, life), 2)
  near(life.water, 0.37 + 2 * reserve)
  assert.equal(j.flasks, 0)
  assert.equal(drinkStored(j, life), 0)
  assert.ok(packFlask(j, life))
  assert.equal(j.flasks, 1)
})

test('extra water stays on the shared post, auto-drink and reserves survive a save', () => {
  const { room, a, b } = pair()
  const site = district(room.seed, 0, 0)[0]
  position(room, a, site.x, site.z - 1.7)
  position(room, b, site.x, site.z + 1.7)
  room.tick(80)
  const take = { kind: 'take', id: site.id }
  for (let i = 0; i < 5; i++) act(room, a, take)
  assert.equal(a.j.flasks, 3)
  assert.equal(supply(room, site.id, true).count, 2)
  assert.ok(equipment(a.found).thermometer)
  act(room, b, take)
  assert.equal(b.j.flasks, 1)
  assert.equal(supply(room, site.id, true).count, 1)
  const { next, back } = restore(room, a)
  assert.equal(back.j.flasks, 3)
  back.life.water = 1 - reserve + 0.000001
  next.tick(120)
  near(back.life.water, 1 + 0.000001 - STEP_SECONDS * back.life.rate)
  assert.equal(back.j.flasks, 2)
  assert.equal(new Snapshot().frame(next, back).inventory.flasks, 2)
  assert.equal(b.j.flasks, 1)
  next.down(back, 'blast', 160)
  back.life.water = 0.4
  next.tick(200)
  assert.equal(back.life.water, 0.4)
  assert.equal(back.j.flasks, 0)
  assert.equal(next.drops[0].contents.filter((q) => q.item === 'flask').length, 2)
})

test('the blue lamp fills water and all flasks, even when already hydrated, only within reach', () => {
  const { room, a } = pair()
  const well = fixturePoint(burrows[0], fountain.section)
  act(room, a, { kind: 'refill' })
  assert.ok(!a.j.flasks)
  position(room, a, well.x + 1.5, well.z)
  a.life.water = 1
  act(room, a, { kind: 'refill' })
  assert.equal(a.j.flasks, 3)
  a.life.water = 0.3
  act(room, a, { kind: 'refill' })
  assert.equal(a.life.water, 1)
  assert.equal(a.j.flasks, 3)
})

test('harness consumes fuel while hovering, pays for boost and lift, and cannot restart empty', () => {
  const base = newJourney(),
    boost = newJourney(),
    climb = newJourney()
  burnFuel(base, new Set(), 1)
  burnFuel(boost, new Set(['ShiftLeft']), 1)
  burnFuel(climb, new Set(['Space']), 1)
  assert.ok(base.fuel > climb.fuel && climb.fuel > boost.fuel)
  burnFuel(base, new Set(), 119)
  near(base.fuel, 0.5)
  for (let i = 0; i < 120 / STEP_SECONDS; i++) burnFuel(base, new Set(), STEP_SECONDS)
  assert.equal(base.fuel, 0)
  near(boost.fuel, 1 - 2.6 / 240)
  near(climb.fuel, 1 - 1.6 / 240)
  const { room, a } = pair()
  act(room, a, { kind: 'float' })
  assert.ok(!a.p.floating)
  award(a.j, 'suspensor')
  a.j.fuel = 0.005
  act(room, a, { kind: 'float' })
  a.p.y += 10
  room.tick(80)
  assert.ok(a.p.floating)
  const { next, back } = restore(room, a)
  assert.ok(back.p.floating)
  near(back.j.fuel, 0.005 - STEP_SECONDS / 240)
  ticks(next, 30)
  assert.equal(back.j.fuel, 0)
  assert.ok(!back.p.floating && back.p.vy < 0)
  act(next, back, { kind: 'float' })
  assert.equal(back.p.floating, false)
  assert.equal(new Snapshot().frame(next, back).self.fuel, 0)
  ticks(next, 70)
  assert.equal(back.p.airborne, false)
})

test('guns are one per case, separate from reserve packs and harnesses', () => {
  const { room, a, b } = pair()
  const pos = mentors().guide
  const yard = localBasins(room.seed, pos.x, pos.z).find((s) => !s.rich)
  for (const id of ['suspensor', 'maula']) {
    const rack = camp(yard).find((q) => q.id === id)
    const key = rackId(rack)
    const take = { kind: 'take', id: key }
    position(room, a, rack.x + 1.6, rack.z)
    room.field.update(room.time, [a.p], room.worm, 0)
    act(room, a, take)
    assert.ok(has(a.j, id))
    act(room, a, take)
    assert.ok(!room.spent.has(refitId(key)))
    if (id === 'suspensor') a.j.fuel = 0
    else a.j.ammo = { maula: { loaded: 0, spare: 0 } }
    act(room, a, take)
    assert.equal(room.spent.get(refitId(key)), room.time + RESUPPLY)
    if (id === 'suspensor') assert.equal(a.j.fuel, 1)
    else {
      assert.equal(a.j.ammo.maula.spare, magazines.maula.spare)
      assert.ok(a.battle.reloading)
    }
    assert.equal(rackSupply(room, key, id).count, id === 'maula' ? 0 : 1)
    position(room, b, rack.x - 1.6, rack.z)
    act(room, b, take)
    assert.equal(has(b.j, id), id === 'suspensor')
  }
})

for (const [gun, spec] of Object.entries(magazines))
  test(gun + ' consumes only accepted shots and automatically loads the final partial magazine', () => {
    const { room, a } = pair()
    equip(a, gun)
    a.j.ammo = { [gun]: { loaded: 1, spare: Math.min(3, spec.size) } }
    const rounds = a.j.ammo[gun],
      count = rounds.spare
    a.p.pitch = -1
    act(room, a, { kind: 'fire' })
    assert.equal(rounds.loaded, 0)
    assert.equal(a.battle.reloading.gun, gun)
    act(room, a, { kind: 'reload' })
    act(room, a, { kind: 'fire' })
    assert.equal(rounds.spare, count)
    const n = Math.ceil(spec.seconds / STEP_SECONDS)
    ticks(room, n - 1)
    assert.equal(rounds.loaded, 0)
    act(room, a, { kind: 'fire' })
    ticks(room, 1)
    assert.deepEqual(rounds, { loaded: count, spare: 0 })
    assert.equal(a.battle.reloading, undefined)
    for (let k = 0; k < count; k++) {
      act(room, a, { kind: 'fire' })
      assert.equal(rounds.loaded, count - k - 1)
      ticks(room, 52)
    }
    assert.equal(a.battle.cooldown, 0)
    act(room, a, { kind: 'fire' })
    act(room, a, { kind: 'reload' })
    assert.equal(a.battle.cooldown, 0)
    assert.equal(a.battle.reloading, undefined)
    assert.deepEqual(rounds, { loaded: 0, spare: 0 })
    const { back } = restore(room, a)
    assert.deepEqual(back.j.ammo[gun], rounds)
  })

test('cycling a lone weapon or attempting an invalid drop does not cancel its reload', () => {
  const { room, a } = pair()
  equip(a, 'maula')
  a.j.ammo = { maula: { loaded: 0, spare: 13 } }
  act(room, a, { kind: 'reload' })
  ticks(room, 10)
  const loading = a.battle.reloading
  assert.ok(loading)
  act(room, a, { kind: 'cycle' })
  act(room, a, { kind: 'drop', item: 'lasgun' })
  assert.equal(a.battle.reloading, loading)
  ticks(room, 24)
  assert.deepEqual(a.j.ammo.maula, { loaded: 12, spare: 1 })
})

test('reload conserves ammunition, cancels on switch and does not leak to another player or a blade', () => {
  const { room, a, b } = pair()
  award(a.j, 'sword')
  equip(a, 'maula')
  a.p.pitch = -1
  act(room, a, { kind: 'fire' })
  act(room, a, { kind: 'fire' })
  assert.equal(a.j.ammo.maula.loaded, 11)
  act(room, a, { kind: 'reload' })
  ticks(room, 15)
  const cursor = new Snapshot()
  assert.ok(cursor.frame(room, a).self.reloading.left > 0)
  assert.ok(!new Snapshot().frame(room, b).inventory.ammo)
  act(room, a, { kind: 'cycle' })
  assert.equal(a.j.equipped, 'sword')
  assert.ok(!a.battle.reloading)
  act(room, a, { kind: 'fire' })
  assert.ok(a.battle.cooldown > 0)
  ticks(room, 34)
  assert.deepEqual(a.j.ammo, { maula: { loaded: 11, spare: 48 } })
  act(room, a, { kind: 'cycle' })
  act(room, a, { kind: 'reload' })
  ticks(room, 34)
  assert.deepEqual(a.j.ammo.maula, { loaded: 12, spare: 47 })
  assert.equal(cursor.frame(room, a).inventory.ammo.maula.spare, 47)
  const packet = (rocket) => ({
    type: 'input',
    seq: 1,
    mask: 0,
    pitch: 0,
    yaw: 0,
    actions: [{ kind: 'reload', rocket }],
  })
  assert.ok(validInput(packet(false)))
  assert.ok(!validInput(packet('yes')))
})

test('dropping while reloading hands off exactly the rounds left, including a dry magazine', () => {
  const { room, a, b } = pair()
  equip(a, 'cutter')
  a.j.ammo = { cutter: { loaded: 0, spare: 3 } }
  act(room, a, { kind: 'reload' })
  act(room, a, { kind: 'drop', item: 'cutter' })
  assert.equal(a.j.ammo.cutter, undefined)
  assert.equal(a.battle.reloading, undefined)
  const { next } = restore(room, a)
  const drop = next.drops[0]
  assert.deepEqual(drop.ammo, { loaded: 0, spare: 3 })
  const other = next.join('two', 'man', 80, copy(b.save()))
  position(next, other, drop.x, drop.z - 1)
  act(next, other, { kind: 'take', id: drop.id })
  assert.equal(other.j.equipped, 'cutter')
  assert.deepEqual(other.j.ammo.cutter, drop.ammo)
  act(next, other, { kind: 'fire' })
  assert.ok(other.battle.reloading)
  assert.equal(other.battle.cooldown, 0)
  ticks(next, 70)
  assert.deepEqual(other.j.ammo.cutter, { loaded: 3, spare: 0 })
  assert.equal(next.drops.length, 0)
})

test('aircraft magazines belong to the ship and rearm on leaving at the pad', () => {
  const { room, a, b } = pair()
  equip(a, 'lasgun')
  a.j.ammo = { lasgun: { loaded: 4, spare: 7 } }
  position(room, a, pad.x + 4, pad.z)
  act(room, a, { kind: 'mount' })
  assert.ok(a.p.mounted)
  act(room, a, { kind: 'fire', rocket: true })
  assert.equal(room.history.ordnance.launcher.loaded, magazine('launcher', true).size - 1)
  assert.deepEqual(a.j.ammo.lasgun, { loaded: 4, spare: 7 })
  assert.ok(new Snapshot().frame(room, a).self.ordnance)
  assert.ok(!new Snapshot().frame(room, b).self.ordnance)
  room.field.plane.ship.x += 100
  room.field.plane.ship.y = room.field.ground.sample(room.field.plane.ship.x, pad.z)
  room.field.plane.above = 0
  act(room, a, { kind: 'mount' })
  assert.ok(!a.p.mounted)
  position(room, b, room.field.plane.ship.x + 3, pad.z)
  act(room, b, { kind: 'mount' })
  assert.equal(new Snapshot().frame(room, b).self.ordnance.launcher.loaded, 5)
  Object.assign(room.field.plane.ship, pad, { y: room.field.ground.sample(pad.x, pad.z) })
  act(room, b, { kind: 'mount' })
  assert.ok(!b.p.mounted)
  assert.equal(room.history.ordnance, undefined)
  assert.equal(a.j.ammo.lasgun.loaded, 4)
})

test('a handheld signal needs an equipped beacon and shares the original position across the world', () => {
  const { room, a, b } = pair()
  const ping = { kind: 'beacon', x: -300, z: 800, name: 'Spoof', until: 10000 }
  const view = new Snapshot()
  assert.ok(
    validInput({ type: 'input', mask: 0, yaw: 0, pitch: 0, seq: 1, actions: [{ kind: 'beacon' }] }),
  )
  act(room, a, ping)
  assert.equal(a.beacon, undefined)
  award(a.j, 'beacon')
  act(room, a, ping)
  assert.equal(a.beacon, undefined)
  draw(a.j, 'beacon')
  assert.equal(decodeFrame(new Snapshot().frame(room, b)).players[0].tool, 'beacon')
  position(room, a, 1800, 50)
  const { x, y, z } = a.p
  const { id, name } = a.identity
  act(room, a, ping)
  const until = room.time + BEACON_SECONDS
  const call = view.frame(room, b)
  assert.deepEqual(call.players, [])
  assert.deepEqual(call.ledger.signals, [{ id, name, x, y, z, until }])
  assert.deepEqual(call.ledger.beacons, [])
  assert.deepEqual(new Snapshot().frame(room, a).ledger.signals, call.ledger.signals)
  position(room, a, 1920, 780)
  assert.equal(view.frame(room, b).ledger, undefined)
  room.time = until - 0.001
  assert.deepEqual(new Snapshot().frame(room, b).ledger.signals, call.ledger.signals)
  room.time = until
  assert.deepEqual(view.frame(room, b).ledger.signals, [])
  act(room, a, { kind: 'beacon' })
  assert.equal(view.frame(room, b).ledger.signals[0].x, 1920)
})

test('signals can coexist, cancel and recharge, and getting downed replaces only your own with rescue', () => {
  const { room, a, b } = pair()
  const c = room.join('three', 'man', 41)
  const view = new Snapshot()
  const send = (t) => act(room, t, { kind: 'beacon' })
  equip(a, 'beacon')
  equip(b, 'beacon')
  send(a)
  send(b)
  assert.equal(view.frame(room, c).ledger.signals.length, 2)
  send(a)
  send(a)
  assert.deepEqual(view.frame(room, c).ledger.signals, [b.beacon])
  room.time += 5
  send(a)
  assert.equal(view.frame(room, c).ledger.signals.length, 2)
  room.down(b, 'fall', 60)
  send(b)
  const ledger = view.frame(room, c).ledger
  assert.deepEqual(ledger.signals, [a.beacon])
  assert.deepEqual(
    ledger.beacons.map((q) => q.id),
    [b.identity.id],
  )
  room.leave('one', 90)
  assert.deepEqual(view.frame(room, c).ledger.signals, [])
  const back = room.join('one', 'woman', 100)
  assert.ok(has(back.j, 'beacon'))
  assert.equal(back.beacon, undefined)
})

test('dropping a beacon ends the broadcast and a new owner can use it at once', () => {
  const { room, a, b } = pair()
  equip(a, 'beacon')
  act(room, a, { kind: 'beacon' })
  assert.ok(a.beacon)
  act(room, a, { kind: 'drop', item: 'beacon' })
  assert.equal(a.beacon, undefined)
  assert.ok(!has(a.j, 'beacon'))
  const drop = room.drops[0]
  position(room, b, drop.x, drop.z - 1)
  act(room, b, { kind: 'take', id: drop.id })
  assert.equal(b.j.tool, 'beacon')
  act(room, b, { kind: 'beacon' })
  assert.equal(b.beacon.id, b.identity.id)
})

test('a downed player broadcasts a rescue across streaming distance, never a distant live position', () => {
  const { room, a, b } = pair()
  const third = room.join('third', 'woman', 10)
  position(room, third, -1540, 91)
  position(room, a, 1580, 103)
  const view = new Snapshot()
  const before = view.frame(room, b)
  assert.deepEqual(before.players, [])
  assert.deepEqual(before.ledger.beacons, [])
  room.down(a, 'combat', 50)
  const call = view.frame(room, b)
  assert.ok(!call.self.rescue)
  const { x, y, z } = a.p
  assert.deepEqual(call.ledger.beacons, [{ id: a.identity.id, name: a.identity.name, x, y, z }])
  assert.deepEqual(new Snapshot().frame(room, a).ledger.beacons, [])
  assert.equal(view.frame(room, b).ledger, undefined)
  room.down(third, 'thirst', 50)
  assert.equal(view.frame(room, b).ledger.beacons.length, 2)
  const attempt = { kind: 'revive', id: a.identity.id }
  act(room, b, attempt)
  assert.ok(a.down)
  position(room, b, a.p.x + 1, a.p.z)
  assert.equal(view.frame(room, b).self.rescue, a.identity.id)
  act(room, b, attempt)
  assert.ok(!a.down)
  assert.deepEqual(
    view.frame(room, b).ledger.beacons.map((q) => q.id),
    [third.identity.id],
  )
  room.expire(50 + REVIVE_MS)
  assert.deepEqual(view.frame(room, b).ledger.beacons, [])
})

test('a disconnected casualty keeps a marker only during the grace period, then again on login', () => {
  const { room, a, b } = pair()
  const view = new Snapshot()
  room.down(a, 'combat', 50)
  room.leave('one', 90)
  assert.equal(view.frame(room, b).ledger.beacons.length, 1)
  room.expire(GRACE_MS + 90)
  assert.deepEqual(view.frame(room, b).ledger.beacons, [])
  const saved = room.departures.get('one')
  const back = room.join('one', 'woman', GRACE_MS + REVIVE_MS, saved)
  assert.equal(back.down.left, REVIVE_MS - 40)
  assert.equal(view.frame(room, b).ledger.beacons[0].id, a.identity.id)
})

test('rescue pins follow the chart at every zoom and stay inside the rim when out of view', () => {
  for (const radius of [45, 90, 270]) {
    for (const heading of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
      const mark = (range) => rescuePin(range * Math.sin(heading), range * Math.cos(heading), radius)
      const pin = mark(radius / 2)
      near(pin.left, 50 + 25 * Math.sin(heading + northRotation))
      near(pin.top, 50 - 25 * Math.cos(heading + northRotation))
      assert.equal(pin.edge, false)
      const far = mark(4000)
      near(Math.hypot(far.left - 50, far.top - 50), 39.5)
      // Near the needle and at the rim, the symbol must stay in the
      // same direction as the casualty rather than snapping north.
      const close = mark(1)
      near(close.left, 50 + 13 * Math.sin(heading + northRotation))
      near(close.top, 50 - 13 * Math.cos(heading + northRotation))
      assert.equal(far.edge, true)
    }
  }
})

test('a lethal shot brings the local watch after the shooter and spares a nearer uninvolved friend', () => {
  const { room, a, b } = pair()
  const here = mentors().guide
  position(room, a, here.x, here.z - 2)
  position(room, b, here.x + 1.6, here.z)
  room.tick(80)
  const guide = [...room.people.values()].find((q) => q.post.role === 'guide')
  const eye = { x: a.p.x, y: a.p.y + a.p.eye + a.p.bob, z: a.p.z }
  const direction = toward(eye, guide.target(1.68))
  assert.equal(traceShot(a.battle.world, eye, direction, 610).person, guide)
  a.p.yaw = Math.atan2(direction.x, direction.z)
  a.p.pitch = -Math.asin(direction.y)
  equip(a, 'lasgun')
  act(room, a, { kind: 'fire' })
  assert.ok(guide.hp <= 0)
  const ids = Object.keys(a.j.alarms)
  assert.ok(ids.some((id) => id.endsWith('/lookout')))
  assert.ok(!ids.includes(guide.post.id))
  assert.ok(!b.j.alarms)
  const { next, back } = restore(room, a)
  next.tick(200)
  assert.deepEqual(Object.keys(back.j.alarms), ids)
  ticks(room, 42)
  assert.ok(a.battle.injury > 0)
  assert.equal(b.battle.injury, 0)
  for (const id of ids) {
    assert.ok(a.foes.has(id))
    assert.ok(!b.foes.has(id))
  }
  room.time += alarmSeconds + 1
  ticks(room, 1)
  assert.equal(a.j.alarms, undefined)
  for (const id of ids) assert.ok(!a.foes.has(id))
})

test('alerts respect distance, faction changes, disarmament and non-human wildlife', () => {
  const j = newJourney()
  const resident = (id, x, role = 'scout') =>
    new Person({ x, z: 0, route: [], id, role, yaw: 0, weapon: 'crysknife', variant: 1 })
  const near = resident('near', 4),
    far = resident('far', 390),
    foe = resident('guard', 5, 'guard')
  const keeper = resident('keeper', 1, 'keeper'),
    dropped = resident('dropped', 2)
  dropped.disarmed = dropped.dropped = true
  const people = [near, far, foe, keeper, dropped]
  const body = { x: 0, y: 0, z: 0, kind: 'mouse' }
  assert.equal(alertWitnesses(j, people, body, 20), false)
  assert.equal(j.alarms, undefined)
  assert.ok(alertWitnesses(j, people, { ...body, kind: 'human', team: 'tribes' }, 20))
  assert.deepEqual(Object.keys(j.alarms).sort(), ['keeper', 'near'])
  pursue(keeper)
  assert.equal(keeper.disarmed, false)
  assert.ok(keeper.alert > 3)
  pursue(dropped)
  assert.ok(dropped.disarmed)
  assert.equal(dropped.alert, 0)
  assert.equal(pursuing(j, foe), false)
  assert.equal(alertWitnesses(j, people, { ...body, kind: 'human', team: 'legion' }, 21), false)
  assert.equal(pursuing(j, foe), false)
  j.marks.push('house/iron')
  assert.equal(alertWitnesses(j, people, { ...body, kind: 'human', team: 'tribes' }, 22), false)
  assert.ok(alertWitnesses(j, people, { ...body, kind: 'human', team: 'legion' }, 23))
  assert.equal(pursuing(j, foe), true)
  foe.allied = true
  assert.equal(pursuing(j, foe), false)
})

test('hitting another player does not implicate nearby residents', () => {
  const { room, a, b } = pair()
  const here = mentors().guide
  position(room, a, here.x, here.z - 5)
  position(room, b, here.x, here.z - 3)
  room.tick(40)
  equip(a, 'maula')
  act(room, a, { kind: 'fire' })
  assert.ok(b.battle.injury > 0)
  assert.ok(!a.j.alarms)
})

test('an unpowered landing hurts through a shield, stacks with wounds and allows normal rescue', () => {
  const { room, a, b } = pair()
  award(a.j, 'shield')
  a.j.shield = true
  award(a.j, 'suspensor')
  act(room, a, { kind: 'float' })
  a.p.y += 10
  act(room, a, { kind: 'float' })
  ticks(room, 40)
  assert.equal(a.down, undefined)
  near(a.battle.injury, 0.5)
  near(new Snapshot().frame(room, a).self.injury, 0.5)
  assert.equal(b.battle.injury, 0)
  assert.ok(a.j.shield)
  assert.equal(a.notes.filter((n) => n.text?.includes('Hard landing')).length, 1)
  a.p.airborne = true
  a.p.y += 11
  ticks(room, 40)
  assert.equal(a.down.cause, 'fall')
  assert.equal(a.p.airborne, false)
  assert.ok(!a.j.shield)
  position(room, b, a.p.x + 1, a.p.z)
  act(room, b, { kind: 'revive', id: a.identity.id })
  assert.ok(!a.down)
  ticks(room, 2)
  near(a.battle.injury, 0.45)
})

test('a long fall survives a save, an empty harness drops you and engaging a fueled one catches you', () => {
  const { room, a, b } = pair()
  for (const t of [a, b]) {
    award(t.j, 'suspensor')
    act(room, t, { kind: 'float' })
    t.p.y += 25
    t.j.fuel = 0.0001
  }
  ticks(room, 28)
  assert.ok(a.p.vy < -10 && !a.p.floating)
  b.j.fuel = 1
  act(room, b, { kind: 'float' })
  const { next, back } = restore(room, a)
  ticks(next, 38)
  ticks(room, 38)
  assert.equal(back.down?.cause, 'fall')
  assert.equal(a.down?.cause, 'fall')
  assert.equal(b.down, undefined)
  assert.ok(b.p.floating)
  assert.equal(b.battle.injury, 0)
})

test('beacons enter the shared field on the second join, even without moving a map tile', () => {
  const room = new Room(7109)
  const a = room.join('one', 'woman', 0)
  position(room, a, 224, -193)
  room.tick(40)
  const beacon = () => [...room.field.racks.entries()].find(([, q]) => q.id === 'beacon')
  assert.equal(beacon(), undefined)
  room.join('two', 'man', 45)
  room.tick(80)
  const [id, p] = beacon()
  position(room, a, p.x, p.z - 1)
  act(room, a, { kind: 'take', id })
  assert.ok(has(a.j, 'beacon'))
  room.leave('two', 100)
  room.tick(140)
  assert.equal(beacon()[0], id)
})
