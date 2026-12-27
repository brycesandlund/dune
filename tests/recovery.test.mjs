import test from 'node:test'
import assert from 'node:assert/strict'
import { Aftermath } from '../src/aftermath.ts'
import { lookingAtPack, nearbyDrop } from '../src/drops.ts'
import { decodeFrame } from '../src/online/protocol.ts'
import { act, rescueTarget } from '../server/commands.ts'
import { Room } from '../server/room.ts'
import { Snapshot } from '../server/snapshot.ts'
import { draw, has, inHand, ownsHooks } from '../src/journey.ts'
import { canTake, pickupPrompt } from '../src/loot.ts'
import { Person } from '../src/people/patrol.ts'
import { equipment } from '../src/sites.ts'

const copy = (x) => JSON.parse(JSON.stringify(x))
function stand(room, t, x, z = 100) {
  Object.assign(t.p, { x, y: room.field.floor(x, z), z, yaw: 0, pitch: 0, airborne: false })
  t.syncTarget()
}
function group() {
  const r = new Room(7109)
  const a = r.join('a', 'woman', 0),
    b = r.join('b', 'man', 0)
  stand(r, a, 0)
  stand(r, b, 1.05)
  r.tick(40)
  return { r, a, b }
}

test('the camera pulls back from the fallen player, avoids a wall, and resets on a new life', () => {
  const spot = Object.freeze({ x: 2, y: 0, z: 3, yaw: 0 })
  const world = { sample: () => 0, trace: (_, dir, d) => (dir.x < 0 ? 0.64 : d) }
  const shot = new Aftermath()
  const range = ({ x, y, z }) => Math.hypot(x - spot.x, y - 0.39, z - spot.z)
  let prev = 0
  for (let i = 0; i < 100; i++) {
    const eye = shot.view(world, spot, 1.7, 1 / 60, true)
    assert.ok(eye.x > spot.x && eye.y > spot.y)
    assert.ok(range(eye) >= prev - 1e-8)
    prev = range(eye)
  }
  assert.ok(prev > 8 && prev < 9)
  shot.reset()
  assert.ok(range(shot.view(world, spot, 1.7, 0, true)) < 2)
  assert.ok(range(shot.view(world, spot, 1.7, 0, false)) > 8)
  const cave = { sample: () => 0, trace: () => 2.3 }
  const tight = shot.view(cave, spot, 0.46, 0.08, true)
  assert.ok(range(tight) < 2 && range(tight) > 1.7)
  assert.ok(tight.pitch < 1.56)
  shot.reset()
  const dune = { sample: (x) => (x < spot.x - 0.5 ? 12 : 0), trace: (_, v, d) => d }
  assert.ok(shot.view(dune, spot, 1.7, 0, false).x > spot.x)
})

test('a deliberate look at a pack distinguishes looting from a rescue even among overlapping prompts', () => {
  const ground = { floor: () => 0 }
  const world = { sample: () => 0, trace: (_, v, d) => d }
  const pack = { item: 'pack', contents: [{ item: 'sword' }], x: 0.88, z: 1.1 }
  const other = { item: 'maula', x: 0, z: 0.9 }
  const p = { x: 0, y: 0, z: 0, eye: 1.7, yaw: 0, pitch: 0 }
  assert.ok(!lookingAtPack(p, pack, ground))
  p.pitch = Math.atan2(1.52, 1.1)
  assert.ok(!lookingAtPack(p, pack, ground))
  p.yaw = Math.atan2(pack.x, pack.z)
  p.pitch = Math.atan2(1.52, Math.hypot(pack.x, pack.z))
  assert.ok(lookingAtPack(p, pack, ground))
  assert.equal(nearbyDrop(p, [other, pack], ground, world), pack)
  assert.equal(nearbyDrop(p, [pack], ground, { ...world, trace: () => 0.4 }), undefined)
})

test('the host accepts fist attacks, replicates their motion and only drops the defeated player’s equipment once', () => {
  const { r, a, b } = group()
  stand(r, b, 0, 101.1)
  Object.assign(b.j, { marks: ['maula', 'shield'], shield: true, equipped: 'maula' })
  let tick = 1
  for (let i = 0; i < 12; i++) {
    act(r, a, { kind: 'punch' })
    act(r, a, { kind: 'punch' })
    if (!i) {
      assert.ok(a.self().punching)
      const seen = decodeFrame(new Snapshot().frame(r, b))
      assert.ok(seen.players.find((q) => q.id === a.identity.id).punching)
      assert.equal(b.battle.injury, 0)
    }
    for (let k = 0; k < 14; k++) r.tick(++tick * 40)
    if (i < 11) assert.ok(!b.down)
  }
  assert.equal(b.down.cause, 'combat')
  assert.equal(r.drops.length, 1)
  assert.equal(inHand(b.j), undefined)
  assert.ok(r.drops[0].contents.some((q) => q.item === 'maula'))
  act(r, b, { kind: 'punch' })
  assert.equal(b.battle.punching, false)
})

test('one dropped pack per casualty preserves exact stores and can be reclaimed after a revival', () => {
  const { r, a, b } = group()
  Object.assign(a.j, {
    marks: [
      'lasgun',
      'maula',
      'shield',
      'suspensor',
      'stillsuit',
      'handbook',
      'notes',
      'extractor',
      'ride',
      'passage/1',
      'voice',
    ],
    ammo: { lasgun: { loaded: 0, spare: 0 }, maula: { loaded: 3, spare: 11 } },
    fuel: 0.19,
    flasks: 2,
    shield: true,
    solari: 31,
  })
  a.found.push('0,0', 'chronometer:2', 'paracompass:0', 'scope:carried', 'thumper:1', 'hydration:market')
  draw(a.j, 'maula')
  const kit = equipment(a.found)
  r.down(a, 'combat', 100)
  r.down(a, 'thirst', 120)
  assert.equal(r.drops.length, 1)
  const pack = r.drops[0]
  assert.equal(pack.item, 'pack')
  assert.equal(inHand(a.j), undefined)
  assert.equal(ownsHooks(a.j), false)
  assert.equal(a.j.shield, false)
  assert.ok(!has(a.j, 'stillsuit') && !has(a.j, 'shield'))
  assert.ok(has(a.j, 'voice') && has(a.j, 'step') && has(a.j, 'ride'))
  assert.ok(a.j.marks.includes('passage/1'))
  assert.equal(a.j.solari, 31)
  assert.deepEqual(a.found, [])
  assert.ok(!a.j.ammo)
  const take = { kind: 'take', id: pack.id }
  act(r, a, take)
  assert.equal(inHand(a.j), undefined)
  assert.equal(rescueTarget(r, b), a.identity.id)
  assert.deepEqual(new Snapshot().frame(r, b).ledger.drops, [pack])
  act(r, b, { kind: 'revive', id: a.identity.id })
  assert.ok(!a.down)
  assert.ok(!has(a.j, 'maula'))
  assert.match(pickupPrompt(a.j, equipment(a.found), pack), /Maula pistol/)
  act(r, a, take)
  assert.equal(r.drops.length, 0)
  assert.equal(inHand(a.j), 'maula')
  assert.deepEqual(a.j.ammo, { lasgun: { loaded: 0, spare: 0 }, maula: { loaded: 3, spare: 11 } })
  assert.equal(a.j.fuel, 0.19)
  assert.equal(a.j.flasks, 2)
  assert.deepEqual(equipment(a.found), kit)
  assert.ok(ownsHooks(a.j) && has(a.j, 'notes') && has(a.j, 'shield') && has(a.j, 'stillsuit'))
  assert.equal(a.j.shield, false)
  assert.equal(a.life.stillsuit, true)
  act(r, b, take)
  assert.ok(!has(b.j, 'maula'))
})

test('capacity and range checks leave the rest of a pack available through save, respawn and a racing pickup', () => {
  const { r, a, b } = group()
  Object.assign(a.j, { marks: ['suspensor', 'sword'], fuel: 0, flasks: 3 })
  r.down(a, 'worm', 100)
  const pack = r.drops[0],
    take = { kind: 'take', id: pack.id }
  stand(r, b, 11)
  act(r, b, take)
  assert.ok(!has(b.j, 'sword'))
  stand(r, b, 0)
  Object.assign(b.j, { marks: ['sword', 'crysknife'], flasks: 2 })
  draw(b.j, 'crysknife')
  act(r, b, take)
  assert.equal(inHand(b.j), 'crysknife')
  assert.equal(b.j.fuel, 0)
  assert.equal(b.j.flasks, 3)
  assert.deepEqual(
    pack.contents.map((i) => i.item),
    ['sword', 'flask', 'flask'],
  )
  assert.ok(!canTake(b.j, equipment(b.found), pack))
  act(r, b, take)
  assert.equal(pack.contents.length, 3)
  const restored = new Room(r.seed, copy(r.save()))
  const down = restored.join('a', 'woman', 200, copy(a.save()))
  const fresh = restored.respawn('a', down.identity.id, 240)
  assert.equal(restored.drops.length, 1)
  stand(restored, fresh, pack.x, pack.z)
  const other = restored.join('other', 'man', 250)
  stand(restored, other, pack.x, pack.z)
  act(restored, fresh, take)
  act(restored, other, take)
  assert.equal(fresh.j.flasks, 2)
  assert.equal(inHand(fresh.j), 'sword')
  assert.equal(inHand(other.j), undefined)
  assert.equal(restored.drops.length, 0)
})

test('a fallen guard drops their own weapon once. Unarmed people and animals have no phantom weapon', () => {
  const { r, a } = group()
  const person = new Person({
    id: '4,3/flight',
    role: 'guard',
    variant: 0,
    weapon: 'lasgun',
    route: [],
    x: 0,
    z: 101,
    yaw: 0,
  })
  person.y = r.field.floor(person.x, person.z)
  a.battle.sting(person, person)
  a.battle.sting(person, person)
  assert.equal(r.drops.length, 1)
  assert.deepEqual(r.drops[0].contents, [{ item: 'lasgun' }])
  act(r, a, { kind: 'take', id: r.drops[0].id })
  assert.equal(inHand(a.j), 'lasgun')
  const unarmed = new Person({ ...person.post, id: '5,4/watch', role: 'artisan' })
  a.battle.sting(unarmed, unarmed)
  const animal = { id: 'tiny', x: 0, y: 1, z: 100, kind: 'mouse', scale: 1, yaw: 0 }
  a.battle.sting(animal, animal)
  assert.equal(r.drops.length, 0)
  const deck = { ...animal, id: 'deck/sample/0', kind: 'human', team: 'hawk', landing: { x: 3, z: 97 } }
  a.battle.sting(deck, deck)
  a.battle.sting(deck, deck)
  assert.equal(r.drops.length, 1)
  assert.ok(Math.hypot(r.drops[0].x - 3, r.drops[0].z - 97) < 2)
  assert.equal(r.drops[0].contents[0].item, 'maula')
})
test('a second cause of death cannot duplicate gear, and an empty traveller leaves no bag', () => {
  const { r, a, b } = group()
  const guard = new Person({
    id: '4,5/sand',
    role: 'guard',
    variant: 0,
    weapon: 'maula',
    route: [],
    x: 0,
    z: 101,
    yaw: 0,
  })
  r.people.set(guard.post.id, guard)
  a.battle.sting(guard, guard)
  assert.equal(r.drops.length, 1)
  r.losePerson(guard)
  assert.equal(r.drops.length, 1)
  assert.equal(r.people.has(guard.post.id), false)
  const scout = new Person({ ...guard.post, id: '4,6/wave', weapon: 'crysknife' })
  r.people.set(scout.post.id, scout)
  r.losePerson(scout)
  r.losePerson(scout)
  assert.deepEqual(
    r.drops.map((q) => q.contents[0].item),
    ['maula', 'crysknife'],
  )
  r.down(b, 'worm', 80)
  assert.equal(r.drops.length, 2)
})
