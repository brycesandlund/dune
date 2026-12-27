import test from 'node:test'
import assert from 'node:assert/strict'
import { Room } from '../server/room.ts'
import { act, validInput } from '../server/commands.ts'
import { Snapshot } from '../server/snapshot.ts'
import { award, draw, has } from '../src/journey.ts'
import { buttons } from '../src/online/protocol.ts'
import { cellSeconds, linkRadius, travel } from '../src/seeker.ts'
import { distance } from '../src/combat.ts'

function lane() {
  const room = new Room(7109)
  const a = room.join('pilot', 'woman', 0),
    b = room.join('other', 'man', 0)
  for (const [i, t] of [a, b].entries()) {
    const z = i * 8
    Object.assign(t.p, { x: 0, z, y: room.field.floor(0, z), yaw: 0, pitch: 0, airborne: false })
    t.syncTarget()
  }
  award(a.j, 'seeker')
  draw(a.j, 'seeker')
  room.tick(40)
  a.p.pitch = Math.atan2(a.p.y + a.p.eye - b.p.y - 1.24, 8)
  return { room, a, b }
}

function steer(room, t, now, keys = [], actions = [], pose = {}) {
  const aim = t.seeker ?? t.p
  const v = {
    type: 'input',
    seq: t.seen + 1,
    mask: buttons(new Set(keys)),
    actions,
    remote: !!t.seeker,
    yaw: aim.yaw,
    pitch: aim.pitch,
    ...pose,
  }
  assert.ok(room.input(t, v, now))
  return v
}

test('a planted operator steers a physical dart independently of their body and other travellers see it', () => {
  const { room, a, b } = lane()
  const snap = new Snapshot()
  const body = { x: a.p.x, z: a.p.z, yaw: a.p.yaw }
  act(room, b, { kind: 'seeker' })
  assert.equal(b.seeker, undefined)
  steer(room, a, 80, ['KeyW'], [{ kind: 'seeker' }, { kind: 'drop', item: 'seeker' }])
  room.tick(80)
  const mine = snap.frame(room, a)
  assert.ok(mine.self.seeker)
  assert.equal(mine.seekers, undefined)
  const peer = new Snapshot().frame(room, b)
  assert.equal(peer.seekers[0].owner, a.identity.id)
  assert.equal(peer.seekers[0].x, mine.self.seeker.x)
  assert.equal(peer.seekers[0].until, undefined)
  const message = steer(room, a, 120, ['KeyD', 'Space'], [{ kind: 'drop', item: 'seeker' }], {
    yaw: 0.3,
  })
  assert.equal(validInput({ ...message, aboard: true }), false)
  assert.equal(validInput({ ...message, remote: 1 }), false)
  room.tick(120)
  assert.ok(a.seeker.x > mine.self.seeker.x)
  assert.ok(a.seeker.y > mine.self.seeker.y)
  assert.equal(a.seeker.yaw, 0.3)
  assert.ok(has(a.j, 'seeker'))
  steer(room, a, 160, [], [{ kind: 'recall' }])
  steer(room, a, 160, ['KeyW'], [], { yaw: 1.2 })
  room.tick(160)
  assert.equal(a.seeker, undefined)
  assert.equal(new Snapshot().frame(room, b).seekers, undefined)
  assert.deepEqual({ x: a.p.x, z: a.p.z, yaw: a.p.yaw }, body)
  assert.equal(a.linkReady, room.time + 4)
  act(room, a, { kind: 'seeker' })
  assert.equal(a.seeker, undefined)
})

test('strikes take flight time, cannot turn mid-strike and an active belt stops the dart', () => {
  for (const shield of [false, true]) {
    const { room, a, b } = lane()
    b.j.shield = shield
    act(room, a, { kind: 'seeker' })
    steer(room, a, 80, [], [{ kind: 'sting' }])
    room.tick(80)
    assert.ok(a.seeker.dash > 0)
    assert.equal(b.down, undefined)
    steer(room, a, 120, ['KeyW'], [{ kind: 'recall' }], { yaw: 2 })
    room.tick(120)
    assert.equal(a.seeker.yaw, 0)
    for (let now = 160; now <= 240; now += 40) room.tick(now)
    assert.equal(a.seeker, undefined)
    assert.match(a.notes.at(-1).text, /Contact/)
    assert.ok(a.linkReady > room.time + 24)
    assert.equal(b.down?.cause, shield ? undefined : 'combat')
    if (shield) assert.equal(b.battle.injury, 0)
  }
})

test('launch is grounded, a wall stops flight and a blocked strike cannot hit through cover', () => {
  const { room, a, b } = lane()
  a.p.floating = true
  act(room, a, { kind: 'seeker' })
  assert.equal(a.seeker, undefined)
  a.p.floating = false
  const world = { sample: () => 0, hulls: [], trace: (p, v, d) => Math.min(1, d) }
  const start = { x: 0, y: 1, z: 0 }
  const forward = { x: 0, y: 0, z: 1 }
  assert.ok(Math.abs(travel(world, start, forward, 3).z - 0.82) < 0.001)
  assert.ok(travel({ ...world, sample: (_, z) => (z > 0.5 ? 1 : 0) }, start, forward, 3).z <= 0.5)
  act(room, a, { kind: 'seeker' })
  a.battle.world.trace = world.trace
  act(room, a, { kind: 'sting' })
  room.tick(80)
  assert.equal(a.seeker, undefined)
  assert.match(a.notes.at(-1).text, /Blocked/)
  assert.equal(b.battle.injury, 0)
})

test('link respects the range and battery, pilot casualty and disconnect both end control', () => {
  const { room, a } = lane()
  act(room, a, { kind: 'seeker' })
  const eye = { x: a.p.x, y: a.p.y + a.p.eye, z: a.p.z }
  assert.equal(a.seeker.until, room.time + cellSeconds)
  Object.assign(a.seeker, eye, { y: eye.y + linkRadius - 0.02 })
  steer(room, a, 80, ['Space'])
  room.tick(80)
  assert.ok(distance(eye, a.seeker) <= linkRadius)
  a.seeker.until = room.time + 0.01
  room.tick(120)
  assert.equal(a.seeker, undefined)
  assert.match(a.notes.at(-1).text, /depleted/)
  for (const down of [false, true]) {
    const { room, a } = lane()
    act(room, a, { kind: 'seeker' })
    if (down) room.down(a, 'combat', 80)
    else room.leave('pilot', 80)
    assert.equal(a.seeker, undefined)
    assert.equal(a.linkReady, room.time + 25)
    assert.equal(a.save().linkReady, a.linkReady)
  }
})
