import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scour, maxCuts } from '../src/scour.ts'

function charge(radial = false) {
  const worm = { locked: true, dive: 0 }
  const view = {
    x: 183.25,
    z: -115.5,
    r: 50,
    dx: 1,
    dz: 0,
    lift: 1,
    elapsed: 0.5,
    stroke: 0.5,
    fade: 1,
    radial,
  }
  const waves = new Map([[worm, view]])
  return { worm, view, waves }
}

test('a submerged approach and a missed breach cannot leave a trench', () => {
  const s = new Scour()
  const { worm, view, waves } = charge()
  worm.locked = false
  s.update(waves, 0, 0)
  worm.locked = true
  view.lift = 0.33
  s.update(waves, 1, 1)
  view.lift = 1
  worm.dive = 0.2
  s.update(waves, 2, 2)
  assert.equal(s.count, 0)
  assert.equal(s.extent(0, 0, 1550), 0)
})

test('the banks and trough remain in world coordinates after the worm leaves', () => {
  const s = new Scour()
  const { view, waves } = charge()
  const { x, z, r } = view
  s.update(waves, 0, 0)
  view.x += r * 6
  s.update(waves, 6, 6)
  const depth = s.sample(x, z)
  assert.ok(depth < -3)
  assert.ok(s.sample(x, z + r) > 1)
  assert.equal(s.sample(x, z + 2 * r), 0)
  assert.equal(s.sample(x - r * 4, z), 0)
  assert.ok(s.extent(x, z, 14) >= -depth)
  assert.equal(s.extent(x, z + 3 * r, 14), 0)
  s.update(new Map(), 7, 7)
  assert.equal(s.sample(x, z), depth)
  s.update(new Map(), 36, 36)
  assert.ok(s.sample(x, z) > depth && s.sample(x, z) < 0)
  s.update(new Map(), 83, 83)
  assert.equal(s.count, 0)
  assert.equal(s.sample(x, z), 0)
})
test('a vertical strike leaves one crater, with overlapping centres excavated only once', () => {
  const s = new Scour()
  const { view, waves } = charge(true)
  const { x, z, r } = view
  s.update(waves, -1, 0)
  assert.equal(s.count, 0, 'the rising mouth still supports the sand')
  view.stroke = 1.2
  waves.set({ locked: true, dive: 0 }, { ...view })
  s.update(waves, 0, 0)
  s.update(waves, 3, 0)
  assert.equal(s.count, 2)
  assert.ok(Math.abs(s.sample(x, z) + r * 0.144) < 1e-6)
  assert.ok(s.sample(x + r, z) > 0 && s.sample(x - r, z) > 0)
  assert.ok(s.sample(x, z + r) > 0 && s.sample(x, z - r) > 0)
  s.update(new Map(), 90, 0)
  assert.ok(s.sample(x, z) < 0)
  s.clear()
  assert.equal(s.sample(x, z), 0)
})
test('frustum expansion contains the disturbed bed for oblique tracks at every size', () => {
  const s = new Scour()
  for (let i = 0; i < maxCuts + 6; i++) {
    const { view, waves } = charge()
    const r = [9, 64, 225][i % 3]
    Object.assign(view, { x: i * 1400, r, dx: Math.cos(i), dz: Math.sin(i) })
    s.update(waves, 2 * i, 0)
    view.x += 5 * r * view.dx
    view.z += 5 * r * view.dz
    s.update(waves, 2 * i + 2, 0)
    for (let j = -12; j < 12; j++) {
      const x = view.x - 2 * r * view.dx
      const z = view.z - 2 * r * view.dz + j * r * 0.13
      assert.ok(s.extent(x, z, 0) >= Math.abs(s.sample(x, z)))
    }
  }
  assert.equal(s.count, maxCuts)
  assert.equal(s.extent(183, -115, 180), 0)
})
