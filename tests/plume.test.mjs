import test from 'node:test'
import assert from 'node:assert/strict'
import { DustLight, Plume, dustResolution } from '../src/plume.ts'
import { Wake } from '../src/wake.ts'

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
const view = { age: 30, x: 0, z: 600, r: 75, height: 0, dx: 0, dz: -1, lift: 0, impact: 0, fade: 1 }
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
  for (const r of [8, 75]) {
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
