import test from 'node:test'
import assert from 'node:assert/strict'
import { DustLight, Plume, dustResolution } from '../src/plume.ts'
import { Wake } from '../src/wake.ts'
import { maxWormRadius } from '../src/worm.ts'

test('a moving splat rectangle leaves no stale shadow and preserves the back of every ray', () => {
  const light = new DustLight()
  const n = dustResolution
  for (const [u, v, w, r] of [
    [5, 17.4, 0, 1.9],
    [60.2, 4.3, 47.5, 1.65],
    [24.7, 62.7, 17.9, 2.8],
    [-1.1, 15, 6.4, 1.4],
    [30, 30, 6, 50],
  ]) {
    light.reset({ x: 0, y: 1, z: 0 })
    light.deposit(u, v, w, r, 0.87)
    const field = light.field.slice(),
      expected = new Uint8Array(field.length)
    for (let i = 0; i < field.length; i++) {
      if (i >= n * n) field[i] += field[i - n * n]
      expected[i] = Math.min(255, field[i] * 50 + 0.5)
    }
    light.integrate()
    assert.deepEqual(light.volume, expected)
  }
})

test('suspended sand shadows only the rays behind it, including overhead light', () => {
  const lamp = new DustLight()
  const n = dustResolution
  for (const sun of [
    { x: 1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
    { x: 0, y: 0, z: -1 },
  ]) {
    lamp.reset(sun)
    const depth = (p) => {
      const { u, v, w } = lamp.project(p)
      return lamp.volume[u + n * (v + n * w)]
    }
    const origin = { x: 0, y: 0, z: 0 }
    const { u, v, w } = lamp.project(origin)
    lamp.deposit(u, v, w, 0.6, 0.68)
    lamp.integrate()
    assert.equal(depth(sun), 0)
    const behind = { x: -sun.x, y: -sun.y, z: -sun.z }
    assert.ok(depth(behind) > 0)
    assert.equal(depth({ x: 1, y: 1, z: 1 }), 0)
    lamp.reset(sun)
    lamp.integrate()
    assert.equal(depth(behind), 0)
  }
})

const sun = { x: 0, y: 1, z: 0 }
const eye = { x: 0, y: 5, z: 0 }
const flat = { sample: () => 0 }
const view = {
  age: 30,
  near: 0.72,
  elapsed: -3,
  x: 0,
  z: 600,
  r: 75,
  height: 0,
  dx: 0,
  dz: -1,
  lift: 0,
  impact: 0,
  fade: 1,
}
const wake = new Wake()
for (let age = 10; age < 30; age += 0.25) wake.sample({ ...view, age, z: view.z + (30 - age) * 28 })
const trail = wake.sample(view)
function locations(cloud) {
  const xyz = new Map()
  for (let i = 0; i < cloud.positions.length; i += 12) {
    xyz.set(cloud.colors[(i / 12) * 16], cloud.positions.slice(i, i + 3))
  }
  return xyz
}
test('buried jets start together at the moving nose and fan out in flight', () => {
  const plume = new Plume()
  for (const r of [19, 75, maxWormRadius]) {
    const wake = new Wake()
    for (let age = 6; age <= 32; age += 0.25) {
      const head = { ...view, age, r, z: view.z + (32 - age) * 28 }
      const path = wake.sample(head)
      if (age < 30 || age % 1) continue
      plume.update(head, path, flat, sun, eye, 0, 1)
      let fresh = 0,
        airborne = 0
      for (const p of plume.cells) {
        if (!p.opacity) continue
        if (p.age < 0.065) {
          // Retrace this parcel to the actual position at release.
          const seconds = p.age * p.lifetime * (0.36 + 0.64 * Math.sqrt(r / 75))
          assert.ok(Math.abs(p.x) < 0.2)
          assert.ok(Math.abs(p.z - (28 * seconds) / r + 0.12) < 0.16)
          fresh++
        }
        if (p.age > 0.35 && Math.abs(p.x) > 0.5 && p.y > 0.4) airborne++
      }
      assert.ok(fresh > 20 && airborne > 45)
    }
  }
})

test('low dust follows the local slope and older suspended sand drifts independently', () => {
  const plume = new Plume()
  plume.update(view, trail, flat, sun, eye, 0, 1)
  const first = locations(plume)
  plume.update(view, trail, { sample: (x) => x * 0.2 }, sun, eye, 0, 0.5)
  let ground = 0,
    suspended = 0
  for (const [seed, [x, y, z]] of locations(plume)) {
    const [a, b, c] = first.get(seed)
    assert.equal(x, a)
    assert.equal(z, c)
    const lift = y - b
    if (Math.abs(x) < 10) continue
    if (Math.abs(lift - x * 0.2) < 1e-4) ground++
    if (Math.abs(lift) < Math.abs(x * 0.03)) suspended++
  }
  assert.ok(ground > 100 && suspended > 40)
  plume.update(view, trail, flat, sun, eye, 1, 0.5)
  assert.ok(Array.from(locations(plume)).some(([seed, [x]]) => x - first.get(seed)[0] > view.r))
})

test('plume stays finite through close passes and clears both dust and shade after a dive', () => {
  const plume = new Plume()
  for (const r of [8, 75, maxWormRadius]) {
    const head = { ...view, r, lift: 1 }
    plume.update(head, trail, flat, sun, { x: 0, y: 0, z: view.z }, 0.75, 1.1)
    for (const values of [plume.positions, plume.normals, plume.colors])
      assert.ok(values.every(Number.isFinite))
    assert.ok(plume.light.volume.some((v) => v > 0))
    plume.update({ ...head, fade: 0 }, trail, flat, sun, eye, 0.88, 1)
    assert.ok(plume.light.volume.every((v) => v === 0))
    for (let i = 3; i < plume.colors.length; i += 4) assert.equal(plume.colors[i], 0)
  }
})

test('the low burst enters ahead of the lip during a breach and clears after it passes', () => {
  const plume = new Plume()
  const bed = { sample: () => 0 }
  const clouds = (lift) => {
    plume.update({ ...view, lift }, trail, bed, sun, { x: 0, y: 5, z: 495 }, 0.8, 0.9)
    const seeds = new Set()
    for (let i = 0; i < plume.positions.length; i += 12) {
      const k = (i / 12) * 16
      const y = plume.positions[i + 1],
        z = plume.positions[i + 2]
      if (plume.colors[k + 3] > 0.04 && z < view.z && y < view.r * 0.36) seeds.add(plume.colors[k])
    }
    return seeds
  }
  const before = clouds(0)
  const raised = clouds(1)
  assert.ok([...raised].filter((seed) => !before.has(seed)).length > 60)
  assert.deepEqual(clouds(0), before)
})

test('a flyover keeps the same physical charge and shadow as a view from the sand', () => {
  const low = new Plume(),
    high = new Plume()
  const head = { ...view, lift: 1, impact: 0.65 }
  low.update(head, trail, flat, sun, { x: 0, y: 2, z: 490 }, 1, 0.8)
  high.update(head, trail, flat, sun, { x: 0, y: 205, z: 315 }, 1, 0.8)
  assert.deepEqual(locations(low), locations(high))
  assert.deepEqual(low.light.volume, high.light.volume)
})

test('the wake grows from a narrow distant trail into a wide wall of airborne sand', () => {
  const plume = new Plume()
  const sizeAt = (elapsed) => {
    plume.update({ ...view, elapsed }, trail, flat, sun, eye, 0, 1)
    let mass = 0,
      spread = 0
    for (let i = 0; i < plume.positions.length / 12; i++) {
      const weight = plume.colors[16 * i + 3] * plume.normals[12 * i] ** 2
      mass += weight
      spread += weight * Math.abs(plume.positions[12 * i])
    }
    return { mass, width: spread / mass }
  }
  const far = sizeAt(-45)
  const approaching = sizeAt(-12)
  const close = sizeAt(-3)
  assert.ok(far.mass > 0 && far.mass < approaching.mass && approaching.mass < close.mass)
  assert.ok(close.width > 1.35 * far.width)
})
