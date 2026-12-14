import test from 'node:test'
import assert from 'node:assert/strict'
import { Stamp, exposureLife } from '../src/sole.ts'
import { patch, touches } from '../src/impression.ts'
import { Trail } from '../src/trail.ts'
import { Terrain, N, LANES } from '../src/terrain.ts'

test('a straight occluder casts along the same light-space lane between rows', () => {
  const terrain = new Terrain()
  terrain.height.fill(0)
  terrain.light.fill(0)
  const j = 1050,
    i = 620
  terrain.height.fill(60, j * N + i, j * N + i + 24)
  terrain.illuminate(0.19)
  const lane = i * 2 + j
  for (let z = j - 10; z > j - 150; z--) {
    const k = z * LANES + lane
    assert.equal(terrain.shadows[k - 4], 255)
    assert.equal(terrain.shadows[k + 4], 0)
    assert.ok(terrain.shadows[k - 2] > terrain.shadows[k])
  }
})

test('impressions have depressed tread, a raised lip and occlusion that varies with depth', () => {
  const stamp = new Stamp(0, 0, 0, 1, 3, 0)
  const result = new Float32Array(4)
  assert.ok(stamp.read(0, -0.11, result))
  assert.ok(result[0] < -0.014 && result[3] > 0.05)
  assert.ok(stamp.read(0.088, 0.036, result))
  assert.ok(result[0] > 0)
  assert.ok(!stamp.read(0.28, 0.33, result))
  let min = 0,
    max = 0
  for (const y of stamp.surface) {
    min = Math.min(y, min)
    max = Math.max(y, max)
  }
  assert.ok(min < -0.023 && max > 0.008)
})

const base = {
  positions: new Float32Array([-0.5, 0, -0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5]),
  normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
  indices: new Uint16Array([0, 1, 2, 2, 1, 3]),
}
test('patches meeting across a diagonal have identical edge displacement and preserve projected area', () => {
  const stamp = new Stamp(0, 0, 0.15, -1, 3, 1)
  const edges = [0, 3].map((k) => {
    assert.ok(touches(base, k, stamp))
    const { positions: p, colors, indices: t } = patch(base, k, [stamp])
    const seam = []
    for (let i = 0; i < p.length; i += 3) {
      if (p[i] + p[i + 2] === 0) seam.push([p[i], colors[(i / 3) * 4]])
    }
    let area = 0
    for (let i = 0; i < t.length; i += 3) {
      const a = t[i] * 3,
        b = t[i + 1] * 3,
        c = t[i + 2] * 3
      const twice = (p[b] - p[a]) * (p[c + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[c] - p[a])
      assert.ok(twice > 0)
      area += twice * 0.5
    }
    assert.equal(area, 0.5)
    return seam.sort((a, b) => a[0] - b[0])
  })
  assert.ok(edges[0].some(([, depth]) => depth < -0.01))
  assert.deepEqual(edges[0], edges[1])
})

test('a shared face persists until its last print fills, then returns to its original mesh', () => {
  const trail = new Trail()
  const step = (t) => ({
    time: t,
    step: { args: [0, 0, 0, -1, 3, t], faces: [{ tile: 6, k: 9, surface: base }] },
  })
  trail.update(step(0))
  trail.update(step(5))
  assert.ok(trail.update({ time: exposureLife })[0].data)
  assert.deepEqual(trail.update({ time: exposureLife + 5 }), [{ tile: 6, k: 9, data: null }])
  trail.update(step(60))
  assert.equal(trail.update({ time: 61, clear: true })[0].data, null)
})

test('loose sand falls to the downhill side of a print without building a high rim', () => {
  for (const slope of [-0.6, 0.6]) {
    const stamp = new Stamp(0, 0, 0, 1, 3, 0, slope, 0)
    const result = new Float32Array(4)
    let uphill = 0,
      downhill = 0
    for (let i = -48; i <= 48; i++)
      for (let j = -68; j <= 68; j++) {
        if (!stamp.read(i * 0.003, j * 0.003, result) || result[0] <= 0) continue
        if (i * slope > 0) uphill += result[0]
        else downhill += result[0]
      }
    assert.ok(downhill > uphill * 1.2)
    assert.ok(Math.max(...stamp.surface) < 0.011)
    assert.ok(Math.min(...stamp.surface) < -0.02)
  }
})
