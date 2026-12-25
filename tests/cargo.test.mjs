import test from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { Player } from '../src/player.ts'
import { slots } from '../src/arms.ts'
import { placeDrop, nearbyDrop } from '../src/drops.ts'
import { newJourney, award } from '../src/journey.ts'
import { burrows, buriedLoot, under } from '../src/landmarks.ts'
import { District } from '../src/structures.ts'
import { gallery, precinct } from '../src/works/caverns.ts'
import { Lockers } from '../src/works/lockers.ts'
import { derelict, condenser } from '../src/works/salvage.ts'
import { Works } from '../src/works/scene.ts'
import { resolve, obstruction } from '../src/works/space.ts'
import { industrialFloor } from '../src/works/yards.ts'

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' differs from ' + b)
const room = (b) => ({ site: { x: b.x, z: b.z, cos: b.turn, sin: 0 }, boxes: precinct(b), reach: 215 })

test('cargo solids match the rendered crates including lids, straps and tilted wreckage', () => {
  function check(m, boxes, level, count) {
    const cargo = boxes.filter((q) => q.part >= 100)
    assert.equal(cargo.length, count)
    for (const q of cargo) {
      const i = m.sections.findIndex((s) => s.part === q.part)
      assert.ok(i >= 0)
      const vertices = m.positions.slice(m.sections[i].start, m.sections[i + 1]?.start)
      for (const [axis, low, high] of [
        [0, q.x - q.a, q.x + q.a],
        [1, q.low - level, q.high - level],
        [2, q.z - q.b, q.z + q.b],
      ]) {
        const coords = vertices.filter((_, k) => k % 3 === axis)
        close(Math.min(...coords), low)
        close(Math.max(...coords), high)
      }
    }
  }
  for (const b of burrows) check(gallery(b), precinct(b), b.level, 24)
  check(derelict(), industrialFloor(4, 'derelict'), 4, 7)
  check(condenser(), industrialFloor(7, 'traps'), 7, 7)
})

test('crate rows stop sprinting, allow sliding and leave the aisles open in either orientation', () => {
  for (const b of burrows) {
    const hall = room(b)
    for (const sign of [-1, 1]) {
      for (const z of [-16, -15.38, -2, 15]) {
        const p = new Player({ sample: () => b.level }, (p) => resolve(p, hall))
        Object.assign(p, under(b, sign * 24.5, z), { yaw: (sign * b.turn * Math.PI) / 2 })
        const keys = new Set(['KeyW', 'ShiftLeft'])
        for (let i = 0; i < 24; i++) p.move(0.06, keys, () => {}, 1)
        const x = (p.x - b.x) * b.turn * sign
        assert.ok(x > 25 && x < 26.5, b.name + ' at ' + z)
        const phase = p.phase
        for (let i = 0; i < 24; i++) p.move(1 / 60, keys, () => assert.fail('walking in place'), 1)
        close(p.phase, phase)
        close(Math.hypot(p.vx, p.vz), 0)
      }
      const p = new Player({ sample: () => b.level }, (p) => resolve(p, hall))
      Object.assign(p, under(b, sign * 24.6, -16), { yaw: (sign * b.turn * Math.PI) / 2 })
      const keys = new Set(['KeyW', sign > 0 ? 'KeyD' : 'KeyA'])
      for (let i = 0; i < 60; i++) p.move(1 / 60, keys, () => {}, 1)
      assert.ok((p.z - b.z) * b.turn < -17.5)
      for (let x = 24.5; x < 31; x += 0.1)
        assert.equal(resolve({ ...under(b, x * sign, 8), y: b.level }, hall), false)
    }
  }
})

test('an old save inside a crate clears its neighbours, and destroying one opens just its gap', () => {
  const b = burrows[2],
    hall = room(b)
  const j = newJourney()
  const district = new District('g2', hall.site, hall.boxes, b.level, j)
  const cargo = hall.boxes.filter((q) => q.part >= 100)
  const at = (q) => ({ ...under(b, q.x, q.z), y: b.level })
  for (const q of cargo) {
    const p = at(q)
    assert.equal(resolve(p, hall), true)
    assert.equal(resolve(p, hall), false)
    assert.ok(Math.hypot(p.x - at(q).x, p.z - at(q).z) < 1.7)
  }
  const target = at(cargo[1])
  const from = { ...target, x: target.x - 2, y: b.level + 0.5 }
  const ray = { x: 1, y: 0, z: 0 }
  assert.ok(obstruction(from, ray, 4, hall) < 2)
  district.impact({ ...target, y: b.level + 0.5 }, 'cutter', 1, { hits: 0, lost: 0 })
  district.step(5)
  const reload = new District('g2', hall.site, precinct(b), b.level, j)
  for (const { boxes } of [district, reload]) {
    const after = { ...hall, boxes }
    assert.equal(obstruction(from, ray, 4, after), 4)
    assert.equal(resolve({ ...target }, after), false)
    assert.equal(resolve(at(cargo[0]), after), true)
    assert.equal(resolve(at(cargo[2]), after), true)
  }
})

test('loot stays reachable, the empty case stays solid, and a destroyed case stops blocking', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  try {
    const ground = { sample: () => 2, sites: [] }
    const j = newJourney()
    const works = new Works(scene, { setArray4() {} }, ground, j)
    const lockers = new Lockers(ground, works)
    for (const item of buriedLoot().slice(0, 2)) {
      const inside = { x: item.x, y: 2, z: item.z }
      const refresh = () => {
        lockers.update(inside, j)
        works.done()
      }
      const p = { ...inside }
      refresh()
      works.collide(p)
      assert.ok(Math.hypot(p.x - inside.x, p.z - inside.z) > 0.8)
      assert.equal(lockers.contact(p, j)?.id, item.id)
      award(j, item.id)
      refresh()
      assert.equal(lockers.contact(p, j), undefined)
      const empty = { ...inside }
      works.collide(empty)
      assert.deepEqual(empty, p)
      assert.equal(works.hit(inside, 'cutter').lost, 1)
      refresh()
      const clear = { ...inside }
      works.collide(clear)
      assert.deepEqual(clear, inside)
    }
  } finally {
    engine.dispose()
  }
})
test('drops favour open ground in front, follow the slope and cannot be reached through walls', () => {
  const p = { x: 0, y: 0, z: 0, yaw: 0 }
  const slope = (x, z) => 0.1 * x + 0.24 * z
  const ground = { floor: slope },
    world = { sample: slope, trace: (p, v, d) => d }
  const first = placeDrop(p, [], ground, world)
  const second = placeDrop(p, [first], ground, world)
  assert.ok(first.z > 0 && first.x === 0)
  assert.ok(Math.abs(second.x) > 0.6)
  assert.equal(nearbyDrop(p, [second, first], ground, world), first)
  p.yaw = Math.atan2(second.x, second.z)
  assert.equal(nearbyDrop(p, [first, second], ground, world), second)
  world.trace = () => 0.08
  assert.equal(nearbyDrop(p, [first], ground, world), undefined)
  assert.equal(placeDrop(p, [], ground, world), undefined)
})
test('every handheld item has a visible case that follows the terrain and is removed on pickup', () => {
  const engine = new NullEngine(),
    scene = new Scene(engine)
  try {
    const ground = { sample: () => 4, sites: [] }
    const j = newJourney(),
      works = new Works(scene, { setArray4() {} }, ground, j)
    const lockers = new Lockers(ground, works)
    lockers.drops = [...slots, 'scope', 'extractor', 'thumper', 'hooks', 'burner'].map((item, i) => ({
      id: 'drop/' + i,
      x: i,
      yaw: 0,
      z: 0,
      item,
    }))
    const eye = { x: 0, z: 0, y: 5 }
    lockers.update(eye, j)
    const cases = lockers.drops.map((d) => scene.getMeshByName('dropped ' + d.item))
    for (const mesh of cases) {
      assert.ok(mesh?.isEnabled())
      assert.ok(mesh.getVerticesData('position').every(Number.isFinite))
      assert.equal(mesh.position.y, 4)
    }
    ground.sample = () => 2
    lockers.update(eye, j)
    assert.ok(cases.every((mesh) => mesh.position.y === 2))
    lockers.drops = []
    lockers.update(eye, j)
    assert.ok(cases.every((mesh) => mesh.isDisposed()))
  } finally {
    scene.dispose()
    engine.dispose()
  }
})
