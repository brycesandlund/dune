import test from 'node:test'
import assert from 'node:assert/strict'
import { runStore } from '../runs.mjs'
import { Worm, validWorm, disturbance, wormView } from '../src/worm.ts'
import { carapace, ejecta } from '../src/leviathan.ts'

const sand = { worm: 1, drum: 0, rock: false }
const drum = { ...sand, drum: 1 }
const rock = { ...sand, worm: 0, rock: true }
const person = () => ({ x: 0, z: 0, yaw: 0, free: false, airborne: false })
const ground = { conditions: () => sand, sample: () => 0 }
function setup(seed = 7109) {
  const p = person(),
    worm = new Worm(seed)
  worm.summon(ground, p)
  return { p, worm, w: worm.state.charge }
}

test('the same movement builds pressure according to substrate, pace and impacts', () => {
  const walk = disturbance(sand, 3, 0, 1)
  assert.ok(Math.abs(44 * walk - 1) < 1e-6)
  assert.ok(disturbance(sand, 6.6, 0, 1) > walk)
  assert.ok(disturbance(sand, 1.55, 0, 1) < walk / 4)
  assert.ok(disturbance(drum, 3, 0, 1) > walk * 10)
  assert.ok(disturbance(drum, 0, 3.65, 0.01) > 0.9)
  assert.ok(disturbance(sand, 0, 0, 1) < 0)
  for (const bed of [rock, { ...sand, worm: 0.54 }]) assert.ok(disturbance(bed, 6, 4, 1) < 0)
})
test('standing still breaks the rhythm, flight and airtime do not count, landings do', () => {
  const worm = new Worm(100),
    p = person()
  const move = (seconds, speed) => {
    for (let i = 0; i < seconds * 30; i++) worm.advance(1 / 30, ground, p, speed)
  }
  move(20, 3)
  assert.ok(worm.state.pressure > 0.45)
  move(8, 0)
  assert.equal(worm.state.pressure, 0)
  p.free = true
  move(90, 14)
  p.free = false
  p.airborne = true
  move(1, 6.6)
  assert.equal(worm.state.pressure, 0)
  assert.equal(worm.state.charge, null)
  p.airborne = false
  const crust = { ...ground, conditions: () => drum }
  worm.advance(1 / 60, crust, p, 0, 3.65)
  for (let i = 0; i < 25; i++) worm.advance(1 / 60, crust, p, 3)
  assert.ok(worm.state.charge)
})
test('distant, buried wormsign precedes the breach, shake and fatal contact at different frame rates', () => {
  const sizes = new Set()
  for (const seed of [114, 231, 7109, 721, 7211, 345, 221, 2099, 120]) {
    for (const fps of [20, 60, 120]) {
      const { worm, w, p } = setup(seed)
      sizes.add(Math.floor(w.radius / 5))
      assert.ok(w.radius >= 9 && w.radius < 25 && w.remaining >= 340)
      const dt = 1 / fps
      for (let i = 0; i < 2 * fps; i++) worm.advance(dt, ground, p, 0)
      const sign = wormView(w, ground, p)
      assert.ok(sign.range > 270 && sign.fade === 1 && sign.lift === 0)
      while (w.remaining > 40) worm.advance(dt, ground, p, 0)
      const breach = wormView(w, ground, p)
      assert.ok(breach.shake > sign.shake * 10 && breach.lift > 0.9)
      p.airborne = true
      for (let i = 0; i < 4 * fps; i++) worm.advance(dt, ground, p, 3)
      assert.equal(worm.caught, true)
      assert.ok(validWorm(worm.state))
    }
  }
  assert.ok(sizes.size >= 3)
})
test('a committed charge can be sidestepped, then dives and clears before the cooldown', () => {
  for (let seed = 1; seed < 28; seed++) {
    const { worm, w, p } = setup(seed)
    for (let n = 0; n < 35 * 30 && worm.state.charge; n++) {
      const speed = w.locked ? 6.6 : 0
      p.x += (w.dz * speed) / 30
      p.z -= (w.dx * speed) / 30
      worm.advance(1 / 30, ground, p, speed)
    }
    assert.ok(!worm.caught)
    assert.equal(worm.state.charge, null)
    assert.equal(worm.state.cooldown, 24)
    for (let n = 0; n < 90; n++) worm.advance(1 / 30, { ...ground, conditions: () => drum }, p, 5)
    assert.equal(worm.state.pressure, 0)
  }
})
test('loud footfalls redirect the pursuit until commitment, running straight away is fatal', () => {
  const { worm, p, w } = setup()
  const { dx, dz } = w
  for (let i = 0; i < 120; i++) {
    p.x += dz * 0.2
    p.z -= dx * 0.2
    worm.advance(1 / 30, ground, p, 6)
  }
  assert.ok(Math.abs(w.dx - dx) + Math.abs(w.dz - dz) > 0.05)
  for (let i = 0; i < 30 * 30; i++) {
    p.x += w.dx * 0.21
    p.z += w.dz * 0.21
    worm.advance(1 / 30, ground, p, 6.3)
  }
  assert.ok(worm.caught)
})
test('a shelf across the course turns the worm away and bedrock prevents attacks', () => {
  const { worm, p, w } = setup()
  const sheltered = { ...ground, conditions: (x, z) => (Math.hypot(x, z) < 56 ? rock : sand) }
  for (let i = 0; i < 30 * 30; i++) worm.advance(1 / 30, sheltered, p, 6.6)
  assert.ok(w.dive > 0 && !worm.caught)
  assert.equal(worm.state.charge, null)
  worm.summon(sheltered, p)
  assert.equal(worm.state.charge, null)
})
test('anonymous saves preserve the same attack, reject broken state and retire even a full reservoir', (t) => {
  const store = runStore(':memory:')
  t.after(() => store.close())
  const save = (change) => store.update('worm', change)
  const run = save()
  const p = { ...person(), x: run.x, z: run.z }
  const worm = new Worm(run.seed)
  worm.summon(ground, p)
  for (let n = 0; n < 240; n++) worm.advance(1 / 30, ground, p, 0)
  const progress = { ...run, seq: 1, worm: worm.state }
  for (const bad of [
    null,
    { ...worm.state, pressure: 2 },
    { ...worm.state, charge: { ...worm.state.charge, dx: 70 } },
  ]) {
    assert.equal(save({ ...progress, worm: bad }), null)
  }
  assert.ok(save(progress))
  const loaded = new Worm(run.seed, save().worm)
  for (let i = 0; i < 18 * 30; i++) {
    worm.advance(1 / 30, ground, p, 0)
    loaded.advance(1 / 30, ground, p, 0)
  }
  assert.deepEqual(worm.state, loaded.state)
  assert.ok(worm.caught && loaded.caught)
  assert.ok(save({ ...progress, seq: 2, swallowed: true }))
  assert.equal(save().water, 1)
  assert.ok(save().swallowed)
  assert.equal(save({ ...progress, seq: 3 }), null)
  const fresh = save({ id: run.id, restart: true })
  assert.notEqual(fresh.id, run.id)
  assert.ok(!fresh.swallowed && !fresh.worm)
  assert.equal(save({ ...progress, seq: 4 }), null)
})
test('creature and spray have finite vertex data and complete indexed triangles', () => {
  for (const mesh of [carapace(), ejecta()]) {
    const vertices = mesh.positions.length / 3
    assert.ok(mesh.positions.every(Number.isFinite) && mesh.colors.every(Number.isFinite))
    assert.equal(mesh.colors.length, vertices * 4)
    assert.equal(mesh.indices.length % 3, 0)
    assert.ok(mesh.indices.every((i) => Number.isInteger(i) && i >= 0 && i < vertices))
  }
})

test('steady sprinting triggers sooner than walking regardless of the frame rate', () => {
  for (const fps of [20, 60, 120]) {
    for (const [speed, expected] of [
      [3.05, 44],
      [6.6, 44 / 1.92],
    ]) {
      const p = person()
      const worm = new Worm(7109)
      let frames = 0
      while (!worm.state.charge && frames < 46 * fps) {
        p.z += speed / fps
        worm.advance(1 / fps, ground, p, speed)
        frames++
      }
      assert.ok(Math.abs(frames / fps - expected) <= 1.01 / fps)
    }
  }
})

test('quiet lateral movement on loose sand leaves the worm headed for the last impact', () => {
  const { p, w, worm } = setup()
  const { dx, dz } = w
  for (let i = 0; i < 180; i++) {
    p.x += (dz * 1.55) / 30
    p.z -= (dx * 1.55) / 30
    worm.advance(1 / 30, ground, p, 1.55)
  }
  assert.equal(w.dx, dx)
  assert.equal(w.dz, dz)
  worm.advance(1 / 30, { ...ground, conditions: () => drum }, p, 1.55)
  assert.notEqual(w.dx, dx)
})
