import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Room } from '../server/room.ts'
import { Snapshot } from '../server/snapshot.ts'
import { act } from '../server/commands.ts'
import { relocate, signal } from '../server/campaign.ts'
import { DAY } from '../src/cycle.ts'
import { basinsIn, noiseSeed } from '../src/geography.ts'
import { launch, award, recordFall } from '../src/journey.ts'
import { city, armory } from '../src/landmarks.ts'
import { STEP_SECONDS, rackId, decodeFrame } from '../src/online/protocol.ts'
import { Person, guardPost } from '../src/people/patrol.ts'
import { sweepSeconds } from '../src/strikes.ts'
import { chapter, occupationDay, strength, standard } from '../src/campaign/state.ts'
import { cityGuards, reliefPost, reliefSize, dropPost } from '../src/campaign/people.ts'
import { iron, trialPost } from '../src/campaign/house.ts'
import { council } from '../src/campaign/atlas.ts'
import { enemyPositions } from '../src/campaign/resistance.ts'
import { descending, crewMember } from '../src/campaign/population.ts'
import { rehearsal } from '../src/campaign/rehearsal.ts'
import { deployment } from '../src/works/machinery.ts'

const clone = (s) => JSON.parse(JSON.stringify(s))
const strengthOf = (w) => w.garrison.harkonnen + w.garrison.sardaukar
const fallen = (r, p) => award(r.history, recordFall(p.id, p))
const at = (r, time) => {
  r.time = time - STEP_SECONDS
  r.tick(100)
}
function world() {
  const r = new Room(7109),
    w = r.war
  const a = r.join('a', 'woman', 0)
  w.nextPatrol = w.nextAmbush = w.nextSiege = 1e7
  relocate(r, a, launch(), 0)
  at(r, w.occupied + 20)
  return { r, a, w }
}
function clear(r, except = '') {
  const day = occupationDay(r.war, r.time)
  const defeat = (p) => {
    if (p.id !== except) fallen(r, p)
  }
  defeat(trialPost)
  for (const post of cityGuards) defeat(post)
  for (let i = 0; i < reliefSize(day); i++) defeat(reliefPost(day, i))
  for (const site of r.field.outposts.values()) {
    for (const post of guardPost(site)) if (post.role === 'guard') defeat(post)
    if (site.rich) {
      const current = deployment(site, r.seed).shift(r.history, r.time, r.war.occupied, Infinity)
      if (current.id !== except) award(r.history, 'wreck/' + current.id + '@' + r.time.toFixed(3))
    }
  }
}

test('occupation recruits at sunrise for the whole seed, without duplicating on join or reload', () => {
  const { r, a, w } = world()
  const dawn = (Math.floor(w.occupied / DAY - 0.25) + 1.25) * DAY
  const b = r.join('b', 'man', 0)
  const post = reliefPost(1, 0)
  relocate(r, a, post, 0)
  at(r, dawn - 3)
  assert.equal(w.garrison.day, 1)
  assert.equal(w.garrison.sardaukar, 3)
  assert.ok(r.people.get(post.id).hp > 1)
  assert.equal(r.people.get(post.id).label, 'Sardaukar')
  assert.ok(a.foes.has(post.id))
  const before = strengthOf(w)
  const signal = reliefPost(1, 4)
  fallen(r, signal)
  r.tick(101)
  assert.equal(strengthOf(w), before - 1)
  at(r, dawn)
  assert.equal(w.garrison.day, 2)
  assert.equal(strengthOf(w), before + 14)
  assert.ok(!r.people.has(post.id))
  assert.ok(r.people.has(reliefPost(2, 0).id))
  for (const guest of [a, b]) {
    const snap = new Snapshot().frame(r, guest)
    assert.deepEqual(snap.ledger.war.garrison, w.garrison)
    assert.equal(guest.notes.filter((n) => n.text?.includes('fresh troops')).length, 1)
  }
  const saved = clone(r.save()),
    reloaded = new Room(r.seed, saved)
  const returned = reloaded.join('a', 'woman', 500, clone(a.save()))
  reloaded.tick(540)
  assert.deepEqual(reloaded.war.garrison, w.garrison)
  assert.equal(returned.notes.filter((n) => n.text?.includes('fresh troops')).length, 0)
  assert.ok(!reloaded.save().actors.some(([id]) => id.startsWith('relief/1/')))
  at(reloaded, dawn + DAY)
  assert.equal(reloaded.war.garrison.day, 3)
  assert.equal(reloaded.war.garrison.sardaukar, 11)
  assert.ok(strengthOf(reloaded.war) > strengthOf(w))
  assert.ok(strength(w, dawn + DAY) > strength(w, dawn))
})

test('all relief and permanent sentries occupy distinct, reachable positions on the street grid', () => {
  const r = new Room(7109),
    { field } = r
  const posts = [...cityGuards, ...Array.from({ length: reliefSize(40) }, (_, i) => reliefPost(40, i))]
  field.update(r.war.occupied + 36, [city, { x: city.x - 2300, z: city.z }], r.worm, 0)
  const unique = new Set()
  for (const p of posts) {
    const q = { x: p.x, y: field.floor(p.x, p.z), z: p.z }
    field.collide(q)
    assert.ok(Math.hypot(q.x - p.x, q.z - p.z) < 0.01, p.id)
    const key = p.x + ',' + p.z
    assert.ok(!unique.has(key), p.id)
    unique.add(key)
    if (p.id.startsWith('relief/')) {
      assert.deepEqual(dropPost(r.war, p.id), p)
      assert.ok(new Person(p).hp >= 1)
    }
  }
})

test('a real strike from the vault liberates the north as it reaches distant positions, and stays won', () => {
  const { r, w, a } = world()
  const b = r.join('b', 'man', 0)
  const start = strengthOf(w)
  act(r, a, { kind: 'strike', target: 'city' })
  const fired = r.history.releasedAt
  assert.equal(fired, r.time)
  at(r, fired + 2)
  assert.ok(strengthOf(w) < start && strengthOf(w) > 0)
  assert.equal(w.victory, undefined)
  const mid = new Room(r.seed, clone(r.save()))
  mid.join('a', 'woman', 0, clone(a.save()))
  for (const room of [r, mid]) {
    at(room, fired + sweepSeconds)
    assert.equal(chapter(room.war, room.time), 'free')
    assert.equal(standard(room.war, room.time), 'Fremen')
    assert.equal(room.war.rallyAt, undefined)
    assert.deepEqual(room.war.orders, [])
    assert.equal(room.war.garrison, undefined)
    assert.deepEqual(room.war.patrols, [])
    const atVictory = room.war.victory
    const loaded = new Room(room.seed, clone(room.save()))
    loaded.join('other', 'man', 0)
    at(loaded, atVictory + DAY * 3)
    assert.equal(loaded.war.victory, atVictory)
    assert.equal(loaded.war.garrison, undefined)
    assert.ok(![...loaded.people.keys()].some((id) => id.startsWith('relief/')))
  }
  for (const guest of [a, b])
    assert.equal(guest.notes.filter((v) => v.text?.includes('last occupier')).length, 1)
})

test('a distant deployed spice field still holds out after the capital falls and the server reloads', () => {
  const { r, w, a } = world()
  const out = basinsIn(r.seed, 5600, 0, 1200, noiseSeed(r.seed)).find((p) => p.x > 5000 && p.rich)
  const local = r.field.outposts.size
  relocate(r, a, { x: out.x + 34, z: out.z + 64 }, 0)
  r.tick(150)
  assert.ok(r.field.outposts.size > local)
  relocate(r, a, launch(), 0)
  r.tick(200)
  act(r, a, { kind: 'strike', target: 'city' })
  at(r, r.time + sweepSeconds + 1)
  assert.equal(w.victory, undefined)
  assert.ok(w.garrison.units.every((g) => g.x > 2500))
  const after = new Room(r.seed, clone(r.save()))
  after.join('a', 'woman', 0, clone(a.save()))
  after.tick(50)
  assert.deepEqual(after.war.garrison, w.garrison)
  clear(after)
  after.tick(100)
  assert.equal(after.war.victory, after.time)
})

test('an unloaded surviving Sardaukar prevents liberation even after the council falls', () => {
  const { r, w, a } = world()
  const last = reliefPost(1, 8)
  w.resistance = [1, 0, 0, 0, 0, 0, 0]
  clear(r, last.id)
  r.tick(100)
  assert.equal(w.victory, undefined)
  assert.equal(w.garrison.sardaukar, 1)
  assert.equal(w.garrison.harkonnen, 0)
  assert.ok(!r.people.has(last.id))
  assert.equal(enemyPositions(w, a.p)[0].id, last.id)
  relocate(r, a, { x: last.x + 12, z: last.z }, -Math.PI / 2)
  r.tick(150)
  const actor = r.people.get(last.id)
  assert.ok(actor && a.foes.has(last.id))
  const point = enemyPositions(w, a.p, new Snapshot().frame(r, a).actors)[0]
  assert.ok(Math.abs(point.x - actor.x) < 0.01)
  award(r.history, 'lost/' + last.id)
  r.tick(180)
  assert.equal(w.victory, r.time)
  assert.equal(w.rallyAt, undefined)
})

test('a sword strike can finish the campaign through the normal combat path', () => {
  const trip = rehearsal('laststand', new URLSearchParams())
  assert.equal(strengthOf(trip.start.ledger.war), 1)
  trip.input({
    type: 'input',
    seq: 1,
    mask: 0,
    yaw: -Math.PI / 2,
    pitch: 0.16,
    actions: [{ kind: 'fire', stab: true }],
  })
  let ledger = trip.start.ledger
  for (let i = 0; i < 12; i++) ledger = trip.advance(0.05)?.ledger ?? ledger
  assert.ok(ledger.war.victory)
  assert.equal(ledger.war.rallyAt, undefined)
  assert.ok(ledger.marks.some((mark) => mark.startsWith('fall/prefect@')))
})

test('troops aboard an incoming patrol count once and landing survives a later transport kill', () => {
  const { r, w } = world()
  const start = r.time
  const carrier = { id: 'drop-5', x: 164, z: 10, y: r.field.floor(164, 10), yaw: 0, count: 8, at: start }
  w.patrols.push(carrier)
  clear(r)
  r.tick(200)
  assert.equal(strengthOf(w), 8)
  at(r, start + 19)
  const dropping = descending(carrier, 1, r.time, (x, z) => r.field.floor(x, z))
  assert.ok(r.fieldLife.hurt(dropping, 2))
  r.tick(250)
  assert.equal(strengthOf(w), 7)
  at(r, start + 22.8)
  assert.equal(strengthOf(w), 7)
  assert.ok(r.people.has('lance/5/0'))
  assert.ok(!r.people.has('lance/5/1'))
  award(r.history, 'wreck/drop-5@' + (start + 22.8))
  r.tick(300)
  assert.equal(strengthOf(w), 2)
  assert.ok(!w.victory)
  for (const i of [0, 2]) fallen(r, dropPost(w, 'lance/5/' + i))
  r.tick(350)
  assert.equal(w.victory, r.time)
  assert.equal(w.patrols.length, 0)
})

test('only live catwalk crew count, with replacement shifts drawn from the machinery schedule', () => {
  const { r, w } = world()
  const m = r.field.sounds.find((m) => m.id === 'crawler')
  const current = deployment(m.site, r.seed)
  // There must still be a soldier alive when the replacement arrives.
  const start = strengthOf(w)
  assert.ok(r.fieldLife.hurt(crewMember(w, r.time, m, 1), 2))
  r.tick(120)
  assert.equal(strengthOf(w), start - 1)
  award(r.history, 'wreck/crawler@' + r.time)
  r.tick(160)
  assert.equal(strengthOf(w), start - 2)
  const shift = current.shift(r.history, r.time, w.occupied, Infinity)
  assert.ok(shift.next > r.time + 1600)
  at(r, shift.next - 0.1)
  const base = strengthOf(w)
  at(r, shift.next + 0.1)
  assert.equal(strengthOf(w), base + 2)
  assert.notEqual(m.id, 'crawler')
  assert.ok(!r.fieldLife.state.bodies['deck/' + m.id + '/1'])
  clear(r, m.id)
  r.tick(220)
  assert.equal(strengthOf(w), 2)
  assert.equal(w.garrison.units[0].name, 'Harvester crews')
  for (const k of [-1, 1]) r.fieldLife.hurt(crewMember(w, r.time, m, k), 2)
  r.tick(280)
  assert.equal(w.victory, r.time)
  assert.ok(!w.rallyAt)
})

test('the regular southern campaign retains its standards and cannot auto-win on an empty roster', () => {
  const { r, w, a } = world()
  clear(r)
  relocate(r, a, council, 0)
  signal(r, a)
  r.tick(110)
  assert.ok(w.rallyAt)
  assert.equal(w.garrison, undefined)
  assert.equal(chapter(w, r.time), 'liberation')
  assert.deepEqual(w.orders, [])
  assert.ok(!w.victory)
})

test('nearby moving guards take precedence over a distant survivor in the same district', () => {
  const { r, w, a } = world()
  const point = reliefPost(1, 8)
  relocate(r, a, { x: point.x + 1.4, z: point.z }, 0)
  r.tick(120)
  const snap = new Snapshot().frame(r, a)
  const next = enemyPositions(w, a.p, snap.actors)[0]
  assert.equal(next.id, point.id)
  assert.ok(Math.hypot(next.x - a.p.x, next.z - a.p.z) < 2)
})

test('switching to peace calls off a siege and prevents a second rally at the cistern', () => {
  const { r, w, a } = world()
  w.nextSiege = r.time
  r.tick(110)
  assert.ok(w.siege)
  clear(r)
  r.tick(160)
  assert.equal(w.siege.recalled, w.victory)
  assert.ok(w.victory)
  relocate(r, a, council, 0)
  signal(r, a)
  assert.equal(w.rallyAt, undefined)
  assert.equal(chapter(w, r.time), 'free')
  assert.ok(a.p.x > -2000)
})

test('a new watch takes over occupied posts and stores, even with both players standing still', () => {
  const r = new Room(7109),
    w = r.war
  const a = r.join('a', 'woman', 0),
    b = r.join('b', 'man', 0)
  for (const t of [a, b]) relocate(r, t, { x: city.x + 39, z: city.z }, 0)
  const guard = cityGuards.find((q) => q.id === 'gate/0')
  const id = guard.id
  const inventory = (side) => armory(side).map((q) => r.field.racks.get(rackId(q))?.id)
  const goods = (side) => armory(side).map((q) => q.id)
  r.tick(70)
  const first = r.people.get(id + '~A')
  assert.ok(first?.local && !a.foes.has(first.post.id))
  assert.deepEqual(inventory('atreides'), goods('atreides'))
  first.hp = 0
  fallen(r, first.post)
  award(b.j, iron)
  at(r, w.occupied + 2)
  const replacement = r.people.get(id)
  assert.equal(r.people.has(first.post.id), false)
  assert.ok(replacement && !replacement.local && replacement.hp === 1)
  assert.ok(a.foes.has(id) && !b.foes.has(id))
  assert.deepEqual(inventory('harkonnen'), goods('harkonnen'))
  replacement.hp = 0.19
  replacement.drewBlade = true
  const resumed = new Room(r.seed, clone(r.save()))
  const t = resumed.join('a', 'woman', 100, clone(a.save()))
  resumed.tick(140)
  assert.ok(resumed.people.get(id).hp < 0.2)
  resumed.war.victory = resumed.time
  resumed.tick(180)
  const liberated = resumed.people.get(id + '~F')
  assert.ok(liberated && liberated.local && liberated.hp === 1)
  assert.ok(!t.foes.has(liberated.post.id) && !resumed.people.has(id))
  assert.deepEqual(
    armory('fremen').map((q) => resumed.field.racks.get(rackId(q))?.id),
    goods('fremen'),
  )
})

test('a captured harvester gets fresh crew even if the previous deck watch died', () => {
  const r = new Room(7109)
  r.join('pilot', 'woman', 0)
  const w = r.war
  const m = r.field.sounds.find((q) => q.id === 'crawler')
  const first = crewMember(w, w.invasion - 5, m, 1)
  assert.equal(first.team, 'hawk')
  assert.ok(r.fieldLife.hurt(first, 2))
  const second = crewMember(w, w.occupied + 1, m, 1)
  assert.equal(second.team, 'iron')
  assert.ok(!r.fieldLife.state.bodies[second.id])
  assert.ok(r.fieldLife.hurt(second, 2))
  w.victory = w.occupied + 100
  const third = crewMember(w, w.victory + 1, m, 1)
  assert.equal(third.team, 'tribes')
  assert.ok(!r.fieldLife.state.bodies[third.id])
})

test('both clients see a shield charge and the blade strike, with hostility local to the target', () => {
  const r = new Room(7109)
  const target = r.join('a', 'woman', 0),
    observer = r.join('b', 'man', 0)
  r.time = r.war.occupied + 5
  relocate(r, target, { x: city.x + 38, z: city.z + 19 }, 0)
  relocate(r, observer, { x: city.x + 38, z: city.z + 30 }, 0)
  award(target.j, 'shield')
  target.j.shield = true
  award(observer.j, iron)
  const snaps = [new Snapshot(), new Snapshot()],
    prev = []
  let charge = false
  for (let n = 1; n <= 90; n++) {
    r.tick(n * STEP_SECONDS * 1000)
    const [a, b] = [target, observer].map((p, i) => {
      prev[i] = decodeFrame(snaps[i].frame(r, p), prev[i])
      return prev[i].actors.find((q) => q[0] === 'gate/0')[13]
    })
    assert.equal(a ^ b, 4)
    assert.ok(a & 4)
    if ((a & 10) === 10) charge = true
    if (a >> 4) {
      assert.ok(charge && a & 8)
      assert.equal(r.people.get('gate/0').held, 'sword')
      assert.ok(target.j.shield && target.battle.injury > 0)
      assert.equal(observer.battle.injury, 0)
      return
    }
    assert.equal(target.battle.injury, 0)
  }
  assert.fail('expected a strike after the guard covered fifteen metres')
})
