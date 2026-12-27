import { test } from 'node:test'
import assert from 'node:assert/strict'
import { START } from '../src/cycle.ts'
import { haulCycle } from '../src/works/operation.ts'
import { deckId } from '../src/campaign/population.ts'
import { disarmed } from '../src/campaign/house.ts'
import { decodeFrame, GRACE_MS, rackId } from '../src/online/protocol.ts'
import { loadout, passiveKit } from '../src/loadout.ts'
import { district, equipment } from '../src/sites.ts'
import { bodyPose, yields } from '../src/campaign/fieldLife.ts'
import { Room } from '../server/room.ts'
import { Snapshot } from '../server/snapshot.ts'
import { act } from '../server/commands.ts'
import { has, draw, award, inHand } from '../src/journey.ts'
import { toward, traceShot, distance } from '../src/combat.ts'
import { city, burrows, localBasins, mentors, under, buriedLoot } from '../src/landmarks.ts'
import { waterStores, supply } from '../src/provisions.ts'
import { south } from '../src/campaign/atlas.ts'
function place(r, t, x, z) {
  Object.assign(t.p, {
    x,
    z,
    y: r.field.floor(x, z),
    vx: 0,
    vy: 0,
    vz: 0,
    airborne: false,
    pitch: 0,
    yaw: 0,
  })
  t.syncTarget()
}
function aim(t, target) {
  const { p } = t
  const eye = { x: p.x, y: p.y + p.eye + p.bob, z: p.z }
  const v = toward(eye, target)
  p.yaw = Math.atan2(v.x, v.z)
  p.pitch = -Math.asin(v.y)
  return traceShot(t.battle.world, eye, v, 610)
}

function snapshot(r, t) {
  return new Snapshot().frame(r, t)
}
function packet(r, t, ...actions) {
  assert.ok(
    r.input(t, { type: 'input', seq: t.seen + 1, yaw: t.p.yaw, pitch: t.p.pitch, mask: 0, actions }, 0),
  )
}
const copy = (x) => JSON.parse(JSON.stringify(x))
function fixture() {
  const r = new Room(7109),
    t = r.join('one', 'man', 0)
  return { r, t }
}

test('joining opens real gear slots even at a previously empty case, reconnecting never duplicates them', () => {
  const { r, t } = fixture()
  const rack = buriedLoot()[0],
    id = rackId(rack)
  place(r, t, rack.x + 1.3, rack.z)
  r.tick(40)
  act(r, t, { kind: 'take', id })
  assert.ok(has(t.j, 'stillsuit'))
  assert.equal(supply(r, id).count, 0)
  const b = r.join('friend', 'woman', 50)
  assert.equal(supply(r, id).count, 1)
  act(r, t, { kind: 'take', id })
  assert.equal(supply(r, id).count, 1)
  place(r, b, rack.x - 1.3, rack.z)
  act(r, b, { kind: 'take', id })
  assert.ok(b.life.stillsuit)
  assert.deepEqual([...r.spent.keys()], [id, id + '#1'])
  r.leave('friend', 60)
  r.expire(GRACE_MS + 60)
  assert.equal(r.party.size, 1)
  r.join('friend', 'woman', GRACE_MS + 80, r.departures.get('friend'))
  assert.equal(supply(r, id).count, 0)
  const saved = copy(r.save())
  const restored = new Room(7109, saved)
  assert.equal(restored.provisions, 2)
  assert.equal(supply(restored, id).count, 0)
  restored.join('one', 'man', 0, copy(t.save()))
  assert.equal(supply(restored, id).count, 0)
  restored.join('two', 'man', 0)
  restored.join('three', 'woman', 0)
  assert.equal(supply(restored, id).count, 1)
  assert.equal(supply(restored, 'faraway', true).count, 6)
  const legacy = { ...saved, provisions: undefined, fieldLife: undefined }
  assert.equal(new Room(7109, legacy).provisions, 1)
})

test('survey instruments, full reservoirs and individually replenishing water containers', () => {
  const { r, t } = fixture()
  const [water, tool] = district(r.seed, 0, 0)
  place(r, t, water.x + 1.45, water.z)
  r.field.update(r.time, [t.p], r.worm, 0)
  assert.equal(t.life.water, 1)
  const drink = () => act(r, t, { kind: 'take', id: water.id })
  drink()
  assert.equal(t.j.flasks, 1)
  assert.equal(t.life.water, 1)
  assert.equal(r.spent.size, 1)
  assert.ok(equipment(t.found).thermometer)
  t.life.water = 0.12
  r.tick(40)
  assert.equal(t.j.flasks, 0)
  assert.ok(Math.abs(t.life.water - 0.4) < 0.001)
  r.time += 12
  for (let i = 3; i > 0; i--) {
    assert.equal(supply(r, water.id, true).count, i)
    drink()
    r.time += 12
  }
  assert.equal(supply(r, water.id, true).count, 0)
  assert.ok(Math.abs(t.life.water - 0.96) < 0.001)
  drink()
  assert.ok(t.life.water < 0.97)
  r.time += 132
  r.tick(40)
  assert.equal(supply(r, water.id, true).count, 1)
  place(r, t, tool.x - 1.4, tool.z)
  act(r, t, { kind: 'take', id: tool.id })
  assert.ok(equipment(t.found)[tool.item])
  assert.equal(supply(r, tool.id).count, 0)
  const guest = r.join('two', 'man', 40)
  place(r, guest, tool.x + 1.4, tool.z)
  act(r, guest, { kind: 'take', id: tool.id })
  assert.ok(equipment(guest.found)[tool.item])
  assert.equal(supply(r, water.id, true).count, 2)
})

test('water in every inhabited hall, by workplaces and along the streets can be reached on foot', () => {
  const { r, t } = fixture()
  const sites = [...localBasins(r.seed, -111, 240), ...localBasins(r.seed, 212, -200)]
  assert.ok(sites.some((p) => p.rich) && sites.some((p) => !p.rich))
  const stores = waterStores(sites)
  for (const b of burrows.filter((b) => !b.vault)) {
    const spot = under(b, 0, -25)
    assert.ok(stores.some((x) => Math.hypot(x.x - spot.x, x.z - spot.z) < 10))
  }
  assert.ok(stores.some((q) => Math.hypot(q.x - south.x, q.z - south.z) < 30))
  assert.ok(stores.some((q) => Math.hypot(q.x - city.x, q.z - city.z) < 90))
  for (const post of stores) {
    const { x, z, id } = post
    r.field.update(r.time, [post], r.worm, 0)
    assert.ok(r.field.stations.has(id), id)
    let clear = false
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      place(r, t, x + 1.45 * Math.sin(a), z + 1.45 * Math.cos(a))
      const at = { x: t.p.x, y: t.p.y, z: t.p.z }
      r.field.collide(at)
      if (distance(at, t.p) < 0.01 && Math.abs(at.y - r.field.floor(x, z)) < 0.48) {
        clear = true
        break
      }
    }
    assert.ok(clear, id)
    t.life.water = 0.31
    act(r, t, { kind: 'take', id })
    assert.ok(t.life.water > 0.58, id)
    assert.equal(supply(r, id, true).count, 3)
  }
})

test('the active hand is checked on the server and survives saving while automatic gear stays on', () => {
  const { r, t } = fixture()
  packet(r, t, { kind: 'cycle' })
  r.tick(40)
  assert.equal(inHand(t.j), undefined)
  t.found.push('1,1', 'scope:1', 'chronometer:1', 'thumper:1')
  const g = equipment(t.found)
  for (const id of ['ride', 'extractor', 'stillsuit', 'maula', 'shield', 'burner']) award(t.j, id)
  assert.deepEqual(passiveKit(t.j, g), ['Stillsuit', 'Thermometer', 'Chronometer'])
  assert.deepEqual(
    loadout(t.j, g, true).map((o) => o.id),
    ['maula', 'extractor', 'hooks', 'thumper', 'scope', 'burner'],
  )
  const partner = r.join('observer', 'woman', 40)
  const feed = new Snapshot()
  let previous
  draw(t.j)
  for (const item of [
    'maula',
    'extractor',
    'hooks',
    'thumper',
    'scope',
    'burner',
    'maula',
    'extractor',
  ]) {
    act(r, t, { kind: 'cycle' })
    assert.equal(inHand(t.j), item)
    assert.equal(t.j.equipped, item === 'maula' ? item : undefined)
    assert.equal(t.j.hooks, item === 'hooks')
    assert.equal(snapshot(r, t).self.tool, t.j.tool)
    previous = decodeFrame(feed.frame(r, partner), previous)
    const peer = previous.players[0]
    assert.equal(peer.tool, t.j.tool)
    assert.equal(peer.equipped, t.j.equipped)
    assert.equal(disarmed(t.j), ['extractor', 'thumper', 'scope'].includes(item))
  }
  act(r, t, { kind: 'fire' })
  assert.equal(t.battle.cooldown, 0)
  const again = new Room(r.seed, copy(r.save()))
  const player = again.join('one', 'man', 80, copy(t.save()))
  assert.equal(inHand(player.j), 'extractor')
  for (let i = 0; i < 4; i++) act(again, player, { kind: 'cycle' })
  assert.equal(inHand(player.j), 'burner')
  assert.equal(again.war.burners.length, 0)
  act(again, player, { kind: 'burner' })
  assert.equal(again.war.burners.length, 1)
  assert.equal(inHand(player.j), 'maula')
})

test('a friendly teacher can be struck, dies for everyone and supplies only one siphon', () => {
  const { r, t } = fixture()
  const b = r.join('friend', 'woman', 0)
  const pos = mentors().guide
  place(r, t, pos.x, pos.z - 2)
  place(r, b, pos.x + 1.6, pos.z)
  r.tick(40)
  const guide = [...r.people.values()].find((q) => q.post.role === 'guide')
  const id = guide.post.id
  assert.equal(t.foes.has(id), false)
  assert.equal(t.battle.world.people.get(id), guide)
  assert.equal(aim(t, guide.target(1.68)).person, guide)
  for (const player of [t, b]) {
    player.life.water = 0.45
    award(player.j, 'extractor')
  }
  act(r, t, { kind: 'extract', id })
  assert.equal(t.life.water, 0.45)
  award(t.j, 'lasgun')
  packet(r, t, { kind: 'cycle' }, { kind: 'fire' })
  r.tick(80)
  assert.ok(guide.hp <= 0)
  assert.ok(!t.foes.has(id))
  const dead = snapshot(r, b).actors.find((q) => q[0] === id)
  assert.ok(dead[10] <= 0)
  for (const player of [t, b]) packet(r, player, { kind: 'extract', id })
  r.tick(120)
  assert.ok(Math.abs(t.life.water - 0.75) < 0.002)
  assert.ok(Math.abs(b.life.water - 0.45) < 0.002)
  const again = new Room(r.seed, copy(r.save()))
  const friend = again.join('friend', 'woman', 400, copy(b.save()))
  assert.ok(again.people.get(id).hp <= 0)
  const old = friend.life.water
  act(again, friend, { kind: 'extract', id })
  assert.equal(friend.life.water, old)
})

for (const [kind, x, z, id, offset] of [
  ['mouse', -4, 107.16, 'lookout/mouse', 0.11],
  ['fox', 1800, -50, 'den/35,-2/0', 0.28],
  ['hawk', 1800, -560, 'sky/5,-1', 0],
]) {
  test('hunt a ' + kind + ' with a real ray and recover its water once across the room', () => {
    const { r, t } = fixture()
    place(r, t, x, z)
    r.tick(40)
    const animal = r.fieldLife.wildlife.visible.get(id)
    assert.equal(animal.kind, kind)
    assert.equal(aim(t, { ...animal, y: animal.y + offset }).quarry.id, id)
    const gun = kind === 'mouse' ? 'maula' : 'lasgun'
    award(t.j, gun)
    draw(t.j, gun)
    act(r, t, { kind: 'fire' })
    const body = r.fieldLife.state.bodies[id]
    assert.equal(body.kind, kind)
    assert.ok(!r.fieldLife.wildlife.visible.has(id))
    if (kind === 'hawk') {
      assert.equal(bodyPose(body, r.time).landed, false)
      assert.equal(r.fieldLife.remains(id), undefined)
    }
    const b = r.join('observer', 'woman', 40)
    const socket = new Snapshot()
    assert.equal(socket.frame(r, b).ledger.fieldLife.bodies[id].kind, kind)
    r.time += 8
    place(r, t, animal.x - 1.5, animal.z)
    place(r, b, animal.x + 5, animal.z)
    r.tick(80)
    assert.ok(!r.fieldLife.wildlife.visible.has(id))
    assert.ok(r.fieldLife.remains(id))
    t.life.water = b.life.water = 0.41
    const extract = (player) => act(r, player, { kind: 'extract', id })
    award(b.j, 'extractor')
    extract(b)
    extract(t)
    assert.equal(b.life.water, 0.41)
    assert.equal(t.life.water, 0.41)
    award(t.j, 'extractor')
    t.life.water = 1
    extract(t)
    assert.ok(!body.drained)
    t.life.water = 0.41
    extract(t)
    assert.equal(t.life.water, 0.41 + yields[kind])
    assert.equal(socket.frame(r, b).ledger.fieldLife.bodies[id].drained, true)
    place(r, b, animal.x + 0.75, animal.z)
    extract(b)
    extract(t)
    assert.equal(b.life.water, 0.41)
    assert.equal(t.life.water, 0.41 + yields[kind])
    const again = new Room(r.seed, copy(r.save()))
    again.join('one', 'man', 0, copy(t.save()))
    assert.ok(again.fieldLife.state.bodies[id].drained)
    again.time += 605
    again.tick(40)
    assert.ok(!again.fieldLife.state.bodies[id])
    assert.ok(again.fieldLife.wildlife.visible.has(id))
  })
}
for (const [where, x, z] of [
  ['market', city.x + 332, city.z - 19],
  ['southern camp', south.x, south.z],
]) {
  test('the ' + where + ' crowd shares hit detection, death and extraction', () => {
    const { r, t } = fixture()
    place(r, t, x, z)
    r.tick(40)
    const residents = []
    r.fieldLife.visit(t.p, 18, (q) => {
      if (q.kind === 'human') residents.push(q)
    })
    const target = residents.find((q) => {
      const shot = aim(t, { ...q, y: q.y + 1.69 * q.scale })
      return shot.quarry?.id === q.id && shot.head
    })
    assert.ok(target)
    award(t.j, 'lasgun')
    draw(t.j, 'lasgun')
    act(r, t, { kind: 'fire' })
    assert.ok(r.fieldLife.state.bodies[target.id])
    assert.ok(Object.keys(t.j.alarms).length > 0, 'defenders respond to an attack on the crowd')
    place(r, t, target.x, target.z + 1)
    for (let i = 2; i <= 21; i++) r.tick(40 * i)
    r.fieldLife.visit(t.p, 10, (q) => assert.notEqual(q.id, target.id))
    t.life.water = 0.33
    award(t.j, 'extractor')
    act(r, t, { kind: 'extract', id: target.id })
    assert.equal(t.life.water, 0.33 + yields.human)
  })
}

for (const heavy of [false, true]) {
  test(
    'a ' +
      (heavy ? 'heavy' : 'standard') +
      ' harvester exposes the crew on its catwalk and shields the far side',
    () => {
      const { r, t } = fixture()
      if (heavy) r.time = START + Math.ceil((r.war.occupied - START) / haulCycle) * haulCycle + 16
      place(r, t, -124, 274)
      r.tick(40)
      const engine = r.field.sounds.find((m) => m.id === 'crawler')
      assert.equal(engine.heavy, heavy)
      const crew = []
      r.fieldLife.visit(t.p, 300, (q) => {
        if (q.id.startsWith('deck/crawler/')) crew.push(q)
      })
      assert.equal(crew.length, 2)
      const q = crew.find((q) => q.id === deckId(engine.id, 1, heavy ? 'Harkonnen' : 'Atreides'))
      assert.ok(q)
      const side = crew.find((member) => member !== q)
      place(r, t, q.x - engine.site.sin * 52, q.z + engine.site.cos * 52)
      const head = (q) => ({ ...q, y: q.y + 1.69 * q.scale })
      assert.notEqual(aim(t, head(side)).quarry?.id, side.id)
      assert.equal(aim(t, head(q)).quarry?.id, q.id)
      award(t.j, 'lasgun')
      draw(t.j, 'lasgun')
      act(r, t, { kind: 'fire' })
      const remains = r.fieldLife.state.bodies[q.id]
      assert.ok(remains)
      assert.equal(bodyPose(remains, r.time).landed, false)
      assert.equal(r.fieldLife.remains(q.id), undefined)
      r.time += 4
      r.tick(80)
      const at = r.fieldLife.remains(q.id)
      assert.ok(at)
      place(r, t, at.x, at.z)
      const loc = { x: at.x, z: at.z, y: at.y }
      r.field.collide(loc)
      assert.ok(distance(loc, t.p) < 0.01)
      award(t.j, 'extractor')
      t.life.water = 0.33
      act(r, t, { kind: 'extract', id: q.id })
      assert.equal(t.life.water, 0.33 + yields.human)
    },
  )
}

test('an airborne target remains hittable for the render delay, never through cover or after the buffer expires', () => {
  const { r, t } = fixture()
  r.time = START // Fixed hawk trajectory for the lag compensation check.
  place(r, t, 1800, -560)
  r.tick(40)
  const original = r.fieldLife.wildlife.visible.get('sky/5,-1')
  for (let i = 2; i <= 5; i++) r.tick(i * 40)
  const current = r.fieldLife.wildlife.visible.get(original.id)
  assert.ok(distance(original, current) > 1.5)
  assert.equal(aim(t, original).quarry?.id, original.id)
  const eye = { x: t.p.x, y: t.p.y + t.p.eye + t.p.bob, z: t.p.z }
  const v = toward(eye, original)
  assert.equal(traceShot(t.battle.world, eye, v, 610, 0, false).quarry, undefined)
  assert.equal(traceShot({ ...t.battle.world, trace: () => 12 }, eye, v, 610).quarry, undefined)
  r.tick(240)
  assert.equal(aim(t, original).quarry, undefined)
  assert.ok(aim(t, current).quarry)
  award(t.j, 'lasgun')
  draw(t.j, 'lasgun')
  act(r, t, { kind: 'fire' })
  assert.ok(r.fieldLife.state.bodies[current.id])
  assert.equal(aim(t, current).quarry, undefined)
})

test('a legacy empty grip activates owned gear, cycles forward, and drops only the expected item', () => {
  const { r, t } = fixture()
  for (const id of ['maula', 'launcher', 'shield', 'stillsuit', 'extractor']) award(t.j, id)
  draw(t.j)
  const world = new Room(r.seed, copy(r.save()))
  const a = world.join('one', 'man', 0, copy(t.save()))
  place(world, a, 0, 100)
  assert.equal(inHand(a.j), 'maula')
  act(world, a, { kind: 'cycle' })
  assert.equal(inHand(a.j), 'launcher')
  const drop = (item) => act(world, a, { kind: 'drop', item })
  drop('maula')
  a.p.airborne = true
  drop('launcher')
  a.p.airborne = false
  assert.equal(world.drops.length, 0)
  assert.equal(inHand(a.j), 'launcher')
  drop('launcher')
  assert.equal(inHand(a.j), 'extractor')
  drop('launcher')
  assert.equal(world.drops.length, 1)
  drop('extractor')
  assert.equal(inHand(a.j), 'maula')
  act(world, a, { kind: 'cycle' })
  assert.equal(inHand(a.j), 'maula')
  drop('maula')
  assert.equal(inHand(a.j), undefined)
  assert.equal(world.drops.length, 3)
  assert.equal(new Set(world.drops.map((d) => d.id)).size, 3)
  assert.deepEqual(a.j.marks, ['shield', 'stillsuit'])
  assert.ok(world.drops.every((d) => Math.hypot(d.x - a.p.x, d.z - a.p.z) < 2))
  assert.equal(world.spent.size, 0)
})

test('nearby players share a physical drop, claims survive saves and a stale take cannot claim a new item', () => {
  const { r, t } = fixture()
  const friend = r.join('two', 'woman', 0)
  place(r, t, 0, 100)
  place(r, friend, 1, 100)
  award(t.j, 'lasgun')
  draw(t.j, 'lasgun')
  packet(r, t, { kind: 'drop', item: 'lasgun' })
  r.tick(40)
  const [drop] = r.drops
  assert.ok(drop && !has(t.j, 'lasgun'))
  assert.deepEqual(snapshot(r, friend).ledger.drops, [drop])
  const w = new Room(r.seed, copy(r.save()))
  const pickers = [t, friend].map((player, i) =>
    w.join('player' + i, player.identity.sex, 80, copy(player.save())),
  )
  for (const p of pickers) packet(w, p, { kind: 'take', id: drop.id })
  w.tick(120)
  assert.equal(w.drops.length, 0)
  const winners = pickers.filter((p) => has(p.j, 'lasgun'))
  assert.equal(winners.length, 1)
  const [winner] = winners
  assert.equal(inHand(winner.j), 'lasgun')
  const other = pickers.find((p) => p !== winner)
  assert.equal(snapshot(w, other).ledger.drops.length, 0)
  act(w, winner, { kind: 'drop', item: 'lasgun' })
  assert.equal(w.drops.length, 1)
  assert.notEqual(w.drops[0].id, drop.id)
  act(w, other, { kind: 'take', id: drop.id })
  assert.equal(w.drops.length, 1)
  const id = w.drops[0].id
  place(w, other, 0, 395)
  assert.deepEqual(snapshot(w, other).ledger.drops, [])
  act(w, other, { kind: 'take', id })
  assert.equal(w.drops.length, 1)
  place(w, other, 0, 100)
  award(other.j, 'lasgun')
  act(w, other, { kind: 'take', id })
  assert.equal(w.drops.length, 1)
  act(w, winner, { kind: 'take', id })
  assert.equal(w.drops.length, 0)
})

test('trading maker hooks moves the pair without transferring the riding lesson or granting a second pair on reload', () => {
  const { r, t } = fixture()
  const b = r.join('two', 'woman', 0)
  for (const p of [t, b]) place(r, p, 0, 100)
  award(t.j, 'ride')
  draw(t.j, 'hooks')
  act(r, t, { kind: 'drop', item: 'hooks' })
  assert.ok(has(t.j, 'ride'))
  assert.equal(inHand(t.j), undefined)
  act(r, b, { kind: 'take', id: r.drops[0].id })
  assert.equal(inHand(b.j), 'hooks')
  assert.ok(!has(b.j, 'ride'))
  assert.equal(snapshot(r, t).inventory.hookPair, false)
  assert.equal(snapshot(r, b).inventory.hookPair, true)
  const w = new Room(r.seed, copy(r.save()))
  const teacher = w.join('one', 'man', 100, copy(t.save())),
    student = w.join('two', 'woman', 100, copy(b.save()))
  act(w, teacher, { kind: 'cycle' })
  assert.equal(inHand(teacher.j), undefined)
  assert.equal(inHand(student.j), 'hooks')
  act(w, student, { kind: 'drop', item: 'hooks' })
  act(w, teacher, { kind: 'take', id: w.drops[0].id })
  assert.equal(inHand(teacher.j), 'hooks')
  assert.equal(inHand(student.j), undefined)
})

test('instruments can be passed between players without duplicating a post, a thermometer or a thumper call', () => {
  const { r, t } = fixture(),
    b = r.join('two', 'woman', 0)
  place(r, t, 60, 0)
  place(r, b, 61, 0)
  t.found.push('thumper:1,0', 'scope:3,0', '0,0')
  act(r, t, { kind: 'cycle' })
  assert.equal(inHand(t.j), 'thumper')
  for (const item of ['thumper', 'scope']) {
    act(r, t, { kind: 'drop', item })
    const drop = r.drops[0]
    assert.equal(drop.item, item)
    assert.equal(equipment(t.found)[item], false)
    act(r, b, { kind: 'take', id: drop.id })
    assert.equal(inHand(b.j), item)
    assert.ok(equipment(b.found)[item])
    assert.equal(equipment(b.found).thermometer, false)
    assert.ok(equipment(t.found).thermometer)
  }
  assert.equal(inHand(t.j), undefined)
  for (const p of [t, b]) act(r, p, { kind: 'thumper', diameter: 60 })
  assert.equal(r.worm.state.charges.length, 0)
  act(r, b, { kind: 'cycle' })
  assert.equal(inHand(b.j), 'thumper')
  act(r, b, { kind: 'thumper', diameter: 60 })
  assert.equal(r.worm.state.charges.length, 1)
})
