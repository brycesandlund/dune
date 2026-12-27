import test from 'node:test'
import assert from 'node:assert/strict'
import { Room } from '../server/room.ts'
import { Snapshot } from '../server/snapshot.ts'
import { shaderHooks } from './shader-hooks.mjs'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { buttons, STEP_SECONDS, decodeFrame } from '../src/online/protocol.ts'
import { basinsIn, noiseSeed } from '../src/geography.ts'
import { Player } from '../src/player.ts'
import { ladderAt, crawlerDeck, platform, firstRung, rungPitch } from '../src/works/access.ts'
import { resolve, obstruction } from '../src/works/space.ts'
import { START } from '../src/cycle.ts'
import { Pose } from '../src/pose.ts'
import { atBasin, haulCycle } from '../src/works/operation.ts'
import { industrialFloor } from '../src/works/yards.ts'

const anchor = { x: 360, z: -100, cos: Math.cos(0.8), sin: Math.sin(0.8) }
function player(structure) {
  return new Player(
    { sample: () => 0 },
    (p) => resolve(p, structure),
    (p, v, d) => obstruction(p, v, d, structure),
    (p) => ladderAt(p, [structure]),
  )
}
const advance = (p, key = '', dt = 0.04) => p.move(dt, new Set([key]), () => {}, 1)
test('the gap between adjacent refinery drums admits people and projectiles, not shots through steel', () => {
  const works = { site: anchor, reach: 200, boxes: industrialFloor(0, 'tower') }
  const dir = { x: -anchor.sin, y: 0, z: anchor.cos }
  for (let z = 27; z < 70; z += 0.21) {
    const p = { ...atBasin(anchor, -63.5, z), y: 0 }
    assert.ok(!resolve(p, works))
  }
  const from = (x) => ({ ...atBasin(anchor, x, 27), y: 1.5 })
  assert.equal(obstruction(from(-63.5), dir, 43, works), 43)
  assert.ok(obstruction(from(-54), dir, 43, works) < 12)
  assert.ok(obstruction(from(-61.5), dir, 43, works) > 14)
  assert.ok(resolve(from(-54), works) === false)
  assert.ok(resolve({ ...atBasin(anchor, -54, 45), y: 1.5 }, works))
})
test('ground and rooftop refinery ladders have a usable ascent, landing, hold and descent', () => {
  const works = { site: anchor, reach: 200, boxes: industrialFloor(0, 'tower') }
  let n = 0
  for (const deck of works.boxes.filter((q) => q.ladder)) {
    n++
    const p = player(works)
    const side = deck.ladder.side
    const foot = Math.max(0, deck.high - deck.ladder.height + 0.03)
    Object.assign(p, atBasin(anchor, deck.x + 0.7, deck.z + side * (deck.b + 1.54)), {
      yaw: -0.8 + (side === 1 ? Math.PI : 0),
      y: foot,
    })
    for (let i = 0; i < 30; i++) advance(p, 'KeyW')
    assert.ok(p.climbing && p.y > foot + 1.6)
    const height = p.y
    for (let i = 0; i < 40; i++) advance(p)
    assert.equal(p.y, height)
    for (let i = 0; i < 850 && p.climbing; i++) {
      const { x, y, z } = p
      advance(p, 'KeyW')
      assert.ok(Math.hypot(x - p.x, y - p.y, z - p.z) < 0.21)
    }
    for (let i = 0; i < 30; i++) advance(p)
    assert.ok(!p.airborne && !p.climbing && Math.abs(p.y - deck.high) < 0.05)
    assert.ok(p.nearLadder())
    advance(p, 'KeyS')
    assert.ok(p.climbing)
    for (let i = 0; i < 850 && p.climbing; i++) assert.equal(advance(p, 'KeyS'), 0)
    assert.equal(p.y, foot)
    assert.ok(!p.airborne && !p.climbing)
  }
  assert.equal(n, 8)
})
test('a moving ladder carries a stationary climber and drops them if its support is destroyed', () => {
  for (const heavy of [false, true])
    for (const s of [-1, 1]) {
      const deck = platform(crawlerDeck(heavy, s))
      const ship = { site: anchor, boxes: [deck], reach: 200 }
      const p = player(ship)
      Object.assign(p, atBasin(anchor, deck.x, deck.z + s * (deck.b + 1)), {
        yaw: -0.8 + (s === 1 ? Math.PI : 0),
      })
      for (let i = 0; i < 170; i++) {
        deck.x += 0.06
        advance(p, 'KeyW')
      }
      assert.ok(p.climbing && p.y > 16)
      for (let i = 0; i < 30; i++) {
        deck.x += 0.06
        advance(p)
        assert.ok(Math.abs(ladderAt(p, [ship]).along) < 0.0001)
      }
      ship.boxes.length = 0
      let damage = 0
      for (let i = 0; i < 80; i++) damage += advance(p)
      assert.equal(damage, 1)
      assert.equal(p.y, 0)
      assert.ok(!p.climbing && !p.airborne)
    }
})

test('the open end and side bays of the derelict stay traversable up to the intact hull', () => {
  const derelict = { site: anchor, reach: 200, boxes: industrialFloor(0, 'derelict') }
  for (let x = 85; x >= 48; x -= 0.1) assert.ok(!resolve({ ...atBasin(anchor, x, 58), y: 0 }, derelict))
  assert.ok(resolve({ ...atBasin(anchor, 47, 58), y: 0 }, derelict))
  for (const x of [49.1, 57.3, 70.3, 78.5]) {
    for (let z = 45; z <= 72; z += 0.12)
      assert.ok(!resolve({ ...atBasin(anchor, x, z), y: 0 }, derelict), x + ' ' + z)
  }
})

test('a network climber survives a mid-rung save and can walk from the top onto the roof', () => {
  const seed = 7109
  const b = basinsIn(seed, 0, 0, 2000, noiseSeed(seed)).find((b) => b.x === 224)
  let room = new Room(seed)
  let t = room.join('climber', 'man', 0)
  const point = atBasin(b, -30.8, 48)
  Object.assign(t.p, point, { yaw: Math.PI - b.angle, y: room.field.floor(point.x, point.z) })
  let now = 0
  function tick(key) {
    const mask = buttons(new Set(key ? ['ShiftLeft', key] : []))
    assert.ok(
      room.input(t, { type: 'input', seq: t.seen + 1, mask, yaw: t.p.yaw, pitch: 0, actions: [] }, now),
    )
    now += STEP_SECONDS * 1000
    room.tick(now)
  }
  while (now < 5200) tick('KeyW')
  assert.ok(new Snapshot().frame(room, t).self.climbing)
  const before = t.p.y
  assert.ok(before > b.level + 12 && before < b.level + 28, before)
  const character = JSON.parse(JSON.stringify(t.save()))
  room = new Room(seed, JSON.parse(JSON.stringify(room.save())))
  t = room.join('climber', 'man', now, character)
  for (let i = 0; i < 12; i++) tick('')
  assert.ok(t.p.climbing)
  assert.ok(Math.abs(t.p.y - before) < 0.05)
  while (t.p.climbing && now < 25000) tick('KeyW')
  assert.ok(!t.p.airborne && !t.p.climbing)
  assert.ok(Math.abs(t.p.y - b.level - 75.18) < 0.06, t.p.y)
  const lip = { x: t.p.x, z: t.p.z }
  while (Math.hypot(t.p.x - lip.x, t.p.z - lip.z) < 12 && now < 28000) tick('KeyW')
  for (let i = 0; i < 50; i++) tick('')
  assert.ok(Math.hypot(t.p.x - lip.x, t.p.z - lip.z) > 12)
  assert.ok(Math.abs(t.p.y - b.level - 75.18) < 0.06, t.p.y)
})

test('looking around keeps hands on the rungs and stopping silences the climb', () => {
  const deck = platform(crawlerDeck(false, 1))
  const p = player({ site: anchor, boxes: [deck], reach: 200 })
  Object.assign(p, atBasin(anchor, deck.x, deck.z + deck.b + 0.64), { yaw: Math.PI - 0.8 })
  const pose = new Pose(),
    hits = []
  const climb = (moving) =>
    p.move(0.01, new Set(moving ? ['KeyW'] : []), (_x, _z, _yaw, side) => hits.push(side), 1)
  for (let i = 0; i < 120; i++) climb(true)
  assert.ok(p.climbing)
  const holds = [0, 0]
  for (let i = 0; i < 150; i++) {
    p.yaw += 0.02
    climb(true)
    pose.update(p, 0, 0)
    for (const [sign, idx] of [
      [-1, 9],
      [1, 16],
    ]) {
      const [x, y, z] = pose.joints.slice(idx * 4, idx * 4 + 3)
      const forward = (p.z - z) * anchor.cos - (p.x - x) * anchor.sin
      if (Math.abs(forward - 0.45) < 1e-6) {
        const rung = (y - firstRung - 0.041) / rungPitch
        assert.ok(Math.abs(rung - Math.round(rung)) < 1e-5)
        holds[sign === 1 ? 1 : 0]++
      }
    }
  }
  assert.ok(holds.every((n) => n > 45))
  assert.ok(hits.length >= 7 && hits.every((s, i) => s && s !== hits[i - 1]))
  const count = hits.length
  const joints = [...pose.joints]
  for (let i = 0; i < 200; i++) climb(false)
  pose.update(p, 8, 0)
  assert.ok(pose.joints.every((x, i) => Math.abs(x - joints[i]) < 1e-6))
  assert.equal(hits.length, count)
})

test('both sides of moving harvesters carry a network player up, across the field and down', () => {
  for (const heavy of [false, true])
    for (const side of [1, -1]) {
      const room = new Room(7109)
      room.time =
        START + (heavy ? Math.ceil((room.war.occupied - START) / haulCycle) * haulCycle : 0) + 15
      const t = room.join('pilot', 'woman', 0)
      if (heavy) t.j.marks.push('house/iron')
      const m = [...room.field.machines.values()].find((m) => m.engine.id === 'crawler')
      assert.equal(m.engine.heavy, heavy)
      const d = m.boxes.find((b) => b.ladder?.side === side)
      const p = t.p,
        b = m.site
      const foot = atBasin(b, d.x, d.z + side * (d.b + 1.48))
      Object.assign(p, foot, {
        yaw: -b.angle + (side === 1 ? Math.PI : 0),
        y: room.field.floor(foot.x, foot.z),
      })
      let i = 0
      const move = (key) => {
        const mask = buttons(new Set(key ? ['ShiftLeft', key] : []))
        const now = STEP_SECONDS * 1000 * ++i
        assert.ok(
          room.input(
            t,
            { type: 'input', mask, seq: t.seen + 1, yaw: p.yaw, pitch: 0, actions: [] },
            now,
          ),
        )
        room.tick(now)
      }
      while (i < 30 || (p.climbing && i < 204)) move('KeyW')
      assert.ok(!p.airborne && !p.climbing && Math.abs(p.y - d.high) < 0.05)
      const from = d.x
      while (i < 225) move('')
      assert.ok(Math.abs(from - d.x) > 0.5)
      assert.ok(Math.abs(room.field.ladder(p).along) < 0.001)
      while (i < 235 || (p.climbing && i < 480)) move('KeyS')
      assert.ok(!p.climbing && !t.down)
      assert.ok(Math.abs(p.y - room.field.floor(p.x, p.z)) < 0.04)
    }
})

test('a spectator sees the ladder grip, even while the climber looks away, then sees the arms release', async (t) => {
  const hooks = shaderHooks()
  const { Company } = await import('../src/people/company.ts').finally(() => hooks.deregister())
  const engine = new NullEngine()
  const scene = new Scene(engine)
  t.after(() => {
    scene.dispose()
    engine.dispose()
  })
  const room = new Room(7109)
  const visitor = room.join('visitor', 'man', 0),
    watch = room.join('watch', 'woman', 0)
  const d = platform(crawlerDeck(false, 1))
  const works = {
    casters: [],
    destroyed: () => false,
    floor: () => 0,
    instance: (id, m) => m().mesh(scene, null, id),
    ladder: (p) => ladderAt(p, [{ site: anchor, boxes: [d], reach: 200 }]),
  }
  const group = new Company({ cx: 0, cz: 0, sites: [] }, works, watch.j)
  Object.assign(visitor.p, atBasin(anchor, d.x, d.z + d.b + 0.64), {
    y: 6,
    yaw: 0,
    climbing: true,
    airborne: true,
  })
  Object.assign(watch.p, anchor)
  const cursor = new Snapshot()
  let frame
  function render(y) {
    visitor.p.y = y
    frame = decodeFrame(cursor.frame(room, watch), frame)
    group.replicate([], [], frame.players, 1, STEP_SECONDS, () => {})
    works.casters.length = 0
    group.render(1, watch.p, 1)
    const arm = works.casters.find((m) => m.name.endsWith('/shoulder1'))
    assert.ok(arm)
    if (visitor.p.climbing) assert.ok(Math.abs(arm.parent.rotation.y - (Math.PI - 0.8)) < 0.01)
    return arm.rotationQuaternion?.asArray()
  }
  const start = render(6)
  assert.ok(start?.every(Number.isFinite))
  assert.deepEqual(render(6), start)
  assert.notDeepEqual(render(6.22), start)
  assert.deepEqual(render(6), start)
  visitor.p.climbing = false
  assert.equal(render(6), undefined)
})
