import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Room } from '../server/room.ts'
import { Snapshot } from '../server/snapshot.ts'
import { act } from '../server/commands.ts'
import { relocate, signal } from '../server/campaign.ts'
import { openStore } from '../server/store.mjs'
import { meeting } from '../server/meeting.ts'
import { remnant, iron, prefect, writ, enlisted } from '../src/campaign/house.ts'
import { groups, sector } from '../src/campaign/resistance.ts'
import { council, trail } from '../src/campaign/atlas.ts'
import { chapter, siegeEnds, objective } from '../src/campaign/state.ts'
import { burrows, under, riderPost } from '../src/landmarks.ts'
import { sweepSeconds, targetAt } from '../src/strikes.ts'
import { award, draw, has, recordFall, releaseReserve } from '../src/journey.ts'
import { buttons, GRACE_MS, STEP_SECONDS } from '../src/online/protocol.ts'
import { pit, trial, interlude, duelAction, duelStep } from '../src/trial/duel.ts'

function setup(owner = 'p') {
  const r = new Room(7109)
  const t = r.join(owner, 'man', 0)
  meeting(r, t, 'ordan')
  award(t.j, writ)
  return { r, t }
}
function input(r, t, actions = [], keys = [], arena = true) {
  const v = {
    type: 'input',
    seq: t.seen + 1,
    mask: buttons(new Set(keys)),
    yaw: t.trial?.yaw ?? t.p.yaw,
    pitch: 0,
    arena,
    actions,
  }
  const at = v.seq * STEP_SECONDS * 1000
  assert.ok(r.input(t, v, at))
  r.tick(at)
}
function begin(r, t, drop = true) {
  signal(r, t)
  assert.equal(t.trial.stage, 'entry')
  input(r, t, [{ kind: 'signal' }, ...(drop ? [{ kind: 'shield' }] : [])])
  assert.equal(t.trial.stage, 'fight')
}
function fight(r, t) {
  const cues = new Set()
  for (let k = 0; k < 1200 && t.trial?.stage !== 'won' && t.trial?.stage !== 'dead'; k++) {
    const m = t.trial,
      f = m.foe,
      d = Math.hypot(f.x - m.x, f.z - m.z)
    m.yaw = Math.atan2(f.x - m.x, f.z - m.z)
    const actions = []
    if (f.wind > 0 && f.wind < 0.28) actions.push({ kind: 'jump' })
    else if (d <= 2.5 && (m.round < 2 || f.recovery > 0)) actions.push({ kind: 'fire', stab: true })
    input(r, t, actions, m.round === 2 && d > 2.3 ? ['KeyW'] : [])
    cues.add(m.cue)
  }
  return cues
}

test('only an unarmed traveller beside the living sponsor in occupied Arrakeen may spend a seal', () => {
  const r = new Room(7109),
    t = r.join('first', 'woman', 0)
  relocate(r, t, { x: prefect.x + 2, z: prefect.z }, -1.57)
  award(t.j, writ)
  r.tick(40)
  assert.ok(!r.people.has('prefect'))
  signal(r, t)
  assert.equal(t.trial, undefined)
  meeting(r, t, 'ordan')
  t.p.x += 5
  signal(r, t)
  t.p.x -= 5
  t.j.shield = true
  signal(r, t)
  t.j.shield = false
  assert.equal(t.trial, undefined)
  // Travellers from an older world have hooks out by default.
  award(t.j, 'ride')
  signal(r, t)
  assert.equal(t.trial, undefined)
  draw(t.j)
  const guard = r.people.get('prefect')
  guard.hp = 0
  signal(r, t)
  assert.equal(t.trial, undefined)
  guard.hp = 1
  input(r, t, [{ kind: 'signal' }, { kind: 'signal' }, { kind: 'shield' }], [], false)
  assert.equal(t.trial.stage, 'entry')
  assert.ok(!t.j.marks.includes(writ))
  // Old world inputs and accidental double activation never start a bout.
  input(r, t, [{ kind: 'signal' }], [], false)
  assert.equal(t.trial.stage, 'entry')
  assert.equal(t.trial.dropped, undefined)
})

for (const drop of [true, false]) {
  test(
    'three victories ' +
      (drop ? 'without the shield earn allegiance' : 'with the shield return the traveller free'),
    () => {
      const { r, t } = setup()
      const other = r.join('second', 'woman', 0)
      relocate(r, other, { x: prefect.x + 4, z: prefect.z }, -1.57)
      const water = t.life.water
      begin(r, t, drop)
      assert.equal(!!t.trial.dropped, drop)
      if (drop) input(r, t, [{ kind: 'shield' }])
      assert.equal(!!t.trial.dropped, drop)
      const world = new Snapshot().frame(r, other),
        arena = new Snapshot().frame(r, t)
      assert.equal(world.players.length, 0)
      assert.equal(world.self.trial, undefined)
      assert.equal(arena.players.length, 0)
      assert.equal(arena.actors.length, 0)
      assert.ok(!other.foes.has(t.identity.id))
      assert.ok(!enlisted(t.j))
      const cues = fight(r, t)
      assert.ok(cues.has('parry'))
      assert.equal(t.trial.stage, 'won')
      assert.equal(t.trial.fallen.length, 3)
      assert.equal(t.life.water, water)
      assert.equal(enlisted(t.j), drop)
      assert.equal(has(t.j, 'sword'), drop)
      assert.equal(enlisted(other.j), false)
      for (let i = 0; i < 130; i++) input(r, t, [])
      assert.equal(t.trial, undefined)
      assert.ok(Math.hypot(t.p.x - prefect.x, t.p.z - prefect.z) < 3.5)
      assert.equal(new Snapshot().frame(r, other).players.length, 1)
      assert.equal(t.foes.has('prefect'), !drop)
      assert.ok(other.foes.has('prefect'))
      assert.equal(!!r.war.resistance, drop)
      assert.ok(!r.war.conquest)
    },
  )
}
test('the expanded arena keeps first contact close and the next opponent inside every wall', () => {
  const retreat = new Set(['KeyS', 'ShiftLeft'])
  for (const yaw of [0, Math.PI / 4, Math.PI / 2, Math.PI * 0.75, Math.PI]) {
    const m = trial()
    assert.equal(Math.hypot(m.foe.x - m.x, m.foe.z - m.z), 15)
    duelAction(m, { kind: 'signal' })
    m.yaw = yaw
    for (let i = 0; i < 1900; i++) duelStep(m, STEP_SECONDS, retreat)
    const radius = ({ x, z }) => (x / pit.x) ** 4 + (z / pit.z) ** 4
    assert.ok(radius(m) < 1 && radius(m) > 0.97)
    assert.ok(Math.hypot(m.x, m.z) > 200)
    m.stage = 'interlude'
    m.since = m.age - interlude
    duelStep(m, STEP_SECONDS, new Set())
    assert.equal(m.round, 1)
    assert.ok(radius(m.foe) < radius(m))
    assert.ok(Math.abs(Math.hypot(m.foe.x - m.x, m.foe.z - m.z) - 12) < 0.01)
  }
})

test('blade only, finite ring, shield discarded once and a sober opponent who blocks a reckless thrust', () => {
  const m = trial()
  duelAction(m, { kind: 'signal' })
  const retreat = new Set(['KeyS', 'ShiftLeft'])
  for (let i = 0; i < 1600; i++) duelStep(m, STEP_SECONDS, retreat)
  assert.ok(-m.z > pit.z - 1 && -m.z < pit.z)
  duelAction(m, { kind: 'fire', rocket: true })
  assert.ok(m.swing <= 0)
  m.round = 2
  Object.assign(m.foe, { x: m.x, z: m.z + 1.5, yaw: Math.PI, wind: 0, swing: 0, hp: 1, recovery: 0 })
  duelAction(m, { kind: 'fire', stab: true })
  for (let i = 0; i < 8; i++) duelStep(m, STEP_SECONDS, new Set())
  assert.equal(m.foe.hp, 1)
  assert.ok(m.foe.deflect > 0)
  duelAction(m, { kind: 'shield' })
  const when = m.dropped.at
  duelStep(m, STEP_SECONDS, new Set())
  duelAction(m, { kind: 'shield' })
  assert.equal(m.dropped.at, when)
})

test('a saved bout and conversation survive an offline interval and restore only when the player can see the arena', () => {
  const db = openStore(':memory:')
  try {
    const { owner } = db.create()
    const { r, t } = setup(owner)
    db.acquire(r.seed, 0)
    begin(r, t)
    t.threads.prefect = { memory: 'Wagered a life.', turns: [['I dare.', 'Then fight.']] }
    for (let i = 0; i < 104; i++) input(r, t)
    const state = JSON.stringify(t.trial)
    r.leave(owner, 5200)
    r.tick(7000)
    assert.equal(JSON.stringify(t.trial), state)
    r.expire(5200 + GRACE_MS)
    db.commit(r, 51000, true)
    const b = new Room(r.seed, db.acquire(r.seed, 63400))
    const q = b.join(owner, 'man', 63400, db.character(b.seed, owner))
    assert.equal(q.threads.prefect.memory, t.threads.prefect.memory)
    for (let i = 0; i < 200; i++) b.tick(63400 + i * 40)
    assert.equal(JSON.stringify(q.trial), state)
    input(b, q)
    assert.ok(q.trial.age > t.trial.age)
  } finally {
    db.close()
  }
})

test('losing the Trial retires the life permanently without consuming a revive window, even on disconnect', () => {
  for (const quit of [true, false]) {
    const { r, t } = setup()
    award(t.j, 'lasgun')
    begin(r, t)
    for (let i = 0; i < 2000 && t.trial.stage !== 'dead'; i++) input(r, t)
    assert.equal(t.trial.stage, 'dead')
    assert.equal(t.down, undefined)
    if (quit) r.leave('p', 80500)
    for (let i = 0; i < (quit ? 1 : 100); i++) r.tick(80501 + i * 40)
    assert.ok(r.trialLosses.has('p'))
    const packs = r.drops.filter((d) => d.item === 'pack' && d.contents.some((k) => k.item === 'lasgun'))
    assert.equal(packs.length, 1)
    assert.ok(Math.hypot(packs[0].x - t.p.x, packs[0].z - t.p.z) < 2)
    assert.ok(!has(t.j, 'lasgun'))
    assert.equal(r.party.size, 0)
    assert.equal(r.departures.get('p'), null)
    const q = r.join('p', 'man', 91000)
    assert.notEqual(t.identity.id, q.identity.id)
    assert.equal(q.trial, undefined)
    assert.ok(!enlisted(q.j))
  }
})

test('one party, two allegiances. The same guard attacks a provoker, then the remnant attacks only the defector', () => {
  const { r, t } = setup()
  const friend = r.join('friend', 'woman', 0)
  award(friend.j, iron)
  relocate(r, friend, { x: prefect.x + 1, z: prefect.z }, -1.57)
  const hostileMark = (t, id) => !!(new Snapshot().frame(r, t).actors.find((a) => a[0] === id)[13] & 4)
  r.tick(0)
  assert.equal(hostileMark(t, 'prefect'), false)
  t.provokedUntil = r.time + 60
  r.tick(40)
  assert.equal(hostileMark(t, 'prefect'), true)
  assert.equal(hostileMark(friend, 'prefect'), false)
  assert.ok(t.battle.injury > 0)
  for (let i = 2; i < 136; i++) r.tick(i * 40)
  assert.ok(t.battle.injury > 0)
  assert.equal(friend.battle.injury, 0)
  assert.ok(!friend.foes.has('prefect'))
  assert.ok(t.foes.has('prefect'))
  // At the new sight range an unrelated Harkonnen patrol can see this
  // position from 125 m. Isolate the Atreides remnant for this check.
  const post = remnant[0]
  award(r.history, recordFall('224,-193/patrol', { x: 224, z: -193 }))
  relocate(r, t, { x: post.x + 1, z: post.z }, -1.57)
  relocate(r, friend, { x: post.x + 2, z: post.z }, -1.57)
  t.battle.injury = 0
  for (let i = 136; i < 260; i++) r.tick(i * 40)
  assert.equal(t.battle.injury, 0)
  assert.ok(friend.battle.injury > 0)
  assert.ok(friend.foes.has(post.id) && !t.foes.has(post.id))
  assert.ok(hostileMark(friend, post.id) && !hostileMark(t, post.id))
})

test('the final kill, not streaming distance, resolves the shared war and the outcome persists', () => {
  const { r, t } = setup()
  award(t.j, iron)
  r.tick(40)
  const roster = groups()
  assert.equal(new Set(roster.flatMap((g) => g.members.map((q) => q.id))).size, 96)
  assert.deepEqual(r.war.resistance, [6, 32, 14, 14, 14, 14, 2])
  assert.ok(!r.war.conquest)
  r.war.lost.push(0)
  const last = remnant[0]
  for (const g of roster)
    if (g.hall !== 0)
      for (const q of g.members) {
        if (q.id !== last.id) award(r.history, recordFall(q.id, q))
      }
  r.tick(80)
  assert.deepEqual(r.war.resistance, [1, 0, 0, 0, 0, 0, 0])
  assert.ok(!r.war.conquest)
  relocate(r, t, { x: last.x + 1.65, z: last.z }, -Math.PI / 2)
  r.tick(120)
  const target = sector(r.war, t.p, new Snapshot().frame(r, t).actors)
  assert.ok(Math.hypot(last.x - target.point.x, last.z - target.point.z) < 0.1)
  award(t.j, 'sword')
  draw(t.j, 'sword')
  t.p.pitch = 0.16
  act(r, t, { kind: 'fire', stab: true })
  for (let i = 0; i < 14; i++) r.tick(160 + i * 40)
  assert.equal(chapter(r.war, r.time), 'conquest')
  assert.ok(r.war.resistance.every((n) => n === 0))
  const after = new Room(r.seed, JSON.parse(JSON.stringify(r.save())))
  const q = after.join('p', 'man', 1000, JSON.parse(JSON.stringify(t.save())))
  after.tick(1040)
  assert.equal(chapter(after.war, after.time), 'conquest')
  assert.equal(after.war.conquest, r.war.conquest)
  assert.ok(enlisted(q.j))
  assert.equal(after.people.get(last.id)?.hp, 0)
})

test('every defender streams into the hunt outside solid cover, including the workshop halls', () => {
  const { r, t } = setup()
  award(t.j, iron)
  const snapshot = new Snapshot()
  let now = 0,
    count = 0
  for (const g of groups()) {
    relocate(r, t, g.point, 0)
    r.tick((now += 40))
    const actors = snapshot.frame(r, t).actors
    for (const q of g.members) {
      const live = r.people.get(q.id)
      assert.ok(live, q.id)
      assert.equal(t.foes.get(q.id), live)
      assert.ok(
        actors.some((a) => a[0] === q.id),
        q.id,
      )
      const p = { x: q.x, z: q.z, y: r.field.floor(q.x, q.z) }
      r.field.collide(p, 0.3)
      assert.ok(Math.hypot(q.x - p.x, q.z - p.z) < 0.01, q.id + ' embedded in scenery')
      count++
    }
  }
  assert.equal(count, 96)
})

test('a workshop sentry stuck in an old checkpoint returns to the aisle without healing', () => {
  const { r, t } = setup()
  const b = burrows[1],
    id = b.name + '1'
  relocate(r, t, under(b, 0, -1), 0)
  r.tick(40)
  const stored = JSON.parse(JSON.stringify(r.save()))
  const record = stored.actors.find(([key]) => key === id)[1]
  Object.assign(record, under(b, 15, 14), { hp: 0.54 })
  const loaded = new Room(r.seed, stored)
  loaded.join('first', 'man', 420, JSON.parse(JSON.stringify(t.save())))
  const sentry = loaded.people.get(id)
  assert.equal(sentry.hp, 0.54)
  assert.deepEqual({ x: sentry.x, z: sentry.z }, riderPost(b))
})

test('a complete siege removes an unvisited hall from the pursuit exactly once', () => {
  const { r, t } = setup()
  award(t.j, iron)
  r.war.nextSiege = r.time
  r.tick(40)
  const raid = r.war.siege
  const ix = groups().findIndex((g) => g.hall === raid.index)
  assert.equal(r.war.resistance[ix], 14)
  r.time = siegeEnds(raid)
  r.tick(80)
  assert.equal(r.war.resistance[ix], 0)
  relocate(r, t, groups()[ix].point, 0)
  r.tick(120)
  assert.equal(
    r.war.resistance.reduce((a, b) => a + b),
    82,
  )
  assert.ok(!groups()[ix].members.some((p) => r.people.has(p.id)))
})

test('a wounded prefect remembers the attacker after they put the pistol away', () => {
  const { r, t } = setup()
  const person = r.people.get('prefect')
  award(t.j, 'maula')
  draw(t.j, 'maula')
  t.p.pitch = 0.159
  act(r, t, { kind: 'fire' })
  assert.ok(person.hp < 1 && person.hp > 0)
  draw(t.j)
  assert.ok(t.provokedUntil > r.time)
  assert.ok(!t.j.marks.includes(writ))
  signal(r, t)
  assert.equal(t.trial, undefined)
})

test('a rival can still learn to ride after losing Stilgar, but cannot summon a lost council', () => {
  const { r, t } = setup()
  const q = r.join('free', 'woman', 1000)
  r.war.petition = true
  award(t.j, iron)
  const teacher = groups()
    .flatMap((g) => g.members)
    .find((p) => p.role === 'rider')
  award(r.history, recordFall(teacher.id, teacher))
  r.tick(1040)
  assert.ok(r.war.missingRider)
  assert.ok(!r.war.lost.length)
  relocate(r, q, trail, 0)
  signal(r, q)
  assert.ok(has(q.j, 'ride'))
  assert.ok(!enlisted(q.j))
  for (const post of groups()[1].members) award(r.history, recordFall(post.id, post))
  r.tick(1080)
  assert.ok(r.war.speakerLost)
  assert.equal(r.war.resistance[1], 0)
  assert.equal(r.war.conquest, undefined)
  relocate(r, q, { x: council.x, z: council.z + 5 }, 0)
  assert.match(objective(r.war, r.time, q.p, true).task, /Return/)
  signal(r, q)
  assert.equal(r.war.rallyAt, undefined)
  assert.equal(q.p.x, trail.x)
})

test('the southern council can be lost to a distant strike before anyone takes the Trial', () => {
  const { r, t } = setup()
  r.war.petition = true
  assert.ok(releaseReserve(r.history, targetAt(council.x, council.z), r.time))
  r.time += sweepSeconds
  r.tick(40)
  assert.equal(r.war.resistance[1], 0)
  assert.equal(r.war.speakerLost, true)
  assert.equal(r.war.conquest, undefined)
  assert.match(objective(r.war, r.time, council, true).task, /Return/)
  relocate(r, t, { x: council.x + 7, z: council.z }, 0)
  signal(r, t)
  assert.equal(t.p.x, trail.x)
  assert.equal(r.war.rallyAt, undefined)
})

test('the pursuit follows the expanding front until it settles, including the final tick', () => {
  const { r, t } = setup()
  award(t.j, iron)
  r.tick(40)
  const start = r.time
  // Keep an occupying detachment beyond the blast. The courier camp is
  // now entirely Fremen, so it cannot keep this hunt from ending early.
  r.war.patrols.push({
    id: 'drop-9',
    x: 760,
    z: 0,
    y: r.field.floor(760, 0),
    yaw: 0,
    count: 3,
    at: start,
  })
  assert.ok(releaseReserve(r.history, targetAt(remnant[0].x - 4029, remnant[0].z), start))
  r.time = start + sweepSeconds - 0.35
  r.tick(80)
  assert.equal(r.war.resistance[0], 6)
  r.time = start + sweepSeconds
  r.tick(120)
  assert.equal(r.war.resistance[0], 5)
  const restored = new Room(r.seed, JSON.parse(JSON.stringify(r.save())))
  restored.join('p', 'man', 500, JSON.parse(JSON.stringify(t.save())))
  restored.tick(540)
  assert.equal(restored.war.resistance[0], 5)
})

test('a reckless unshielded charge can beat both drugged fighters but loses to the veteran', () => {
  for (const stab of [false, true]) {
    const m = trial()
    const charge = new Set(['KeyW'])
    duelAction(m, { kind: 'signal' })
    duelAction(m, { kind: 'shield' })
    for (let i = 0; i < 30 / STEP_SECONDS && m.stage !== 'dead'; i++) {
      m.yaw = Math.atan2(m.foe.x - m.x, m.foe.z - m.z)
      duelAction(m, { kind: 'fire', stab })
      duelStep(m, STEP_SECONDS, m.stage === 'fight' ? charge : new Set())
    }
    assert.equal(m.fallen.length, 2)
    assert.equal(m.round, 2)
    assert.equal(m.stage, 'dead')
  }
})
