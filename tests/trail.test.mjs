import test from 'node:test'
import assert from 'node:assert/strict'
import { Stamp, exposureLife } from '../src/sole.ts'
import { combineOverlaps, patch, touches } from '../src/impression.ts'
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
    step: { args: [t === 5 ? -0.26 : 0, -0.1, 0, -1, 3, t], faces: [{ tile: 6, k: 9, surface: base }] },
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

test('a print retains its original stride number when a shared patch is rebuilt', () => {
  const trail = new Trail()
  const add = (x, sequence) =>
    trail.update({
      time: sequence,
      step: {
        args: [x, -0.24, 0, 1, 3, sequence, 0, 0, sequence],
        faces: [{ tile: 1, k: 0, surface: base }],
      },
    })
  add(-0.23, 1)
  const colors = add(0.1, 2)[0].data.colors
  const ids = new Set()
  for (let i = 0; i < colors.length; i += 4) if (colors[i] < -0.01) ids.add(colors[i + 3])
  assert.deepEqual(ids, new Set([1, 2]))
})

test('offset landings add height and slope, then erode independently without erasing the older heel', () => {
  const trail = new Trail()
  const add = (x, t) =>
    trail.update({
      time: t,
      step: { args: [x, -0.18, 0, 1, 3, t, 0, 0, t], faces: [{ tile: 1, k: 0, surface: base }] },
    })
  add(0, 1)
  const data = add(0.025, 2)[0].data
  const a = new Stamp(0, -0.18, 0, 1, 3, 1),
    b = new Stamp(0.025, -0.18, 0, 1, 3, 2)
  const old = new Float32Array(4),
    fresh = new Float32Array(4)
  let tested = 0,
    edges = 0
  for (const time of [2, 1 + exposureLife]) {
    combineOverlaps(data, time)
    const fade = (born) => {
      const u = (time - born) / exposureLife
      return 1 - u * u * (3 - 2 * u)
    }
    for (let i = 0; i < data.positions.length; i += 3) {
      const x = data.positions[i],
        z = data.positions[i + 2] + 0.18
      if (!a.read(x, z, old) || !b.read(x - 0.025, z, fresh)) continue
      if (old[0] < -0.005 && Math.abs(fresh[0]) < 0.001) edges++
      const v = i / 3
      const actual = [data.colors[4 * v], data.uvs[2 * v], data.uvs[2 * v + 1]]
      for (let j = 0; j < 3; j++)
        assert.ok(Math.abs(actual[j] - old[j] * fade(1) - fresh[j] * fade(2)) < 0.00001)
      tested++
    }
  }
  assert.ok(tested > 100 && edges > 0)
})

test('still air preserves the trail past 32 steps and a trip outside drawing range', () => {
  const trail = new Trail()
  const first = trail.update({
    time: 0,
    step: { args: [0, 0, 0, 1, 3, 0], faces: [{ tile: 1, k: 0, surface: base }] },
  })
  for (let i = 1; i <= 35; i++) {
    assert.deepEqual(trail.update({ time: 0, step: { args: [i, 0, 0, 1, 3, 0], faces: [] } }), [])
  }
  const far = { x: 50, z: 0 },
    near = { x: 0, z: 0 }
  assert.deepEqual(trail.update({ time: 0, center: far }), [{ tile: 1, k: 0, data: null }])
  assert.deepEqual(trail.update({ time: 0, center: near }), first)
  trail.update({ time: 0, center: far })
  assert.deepEqual(trail.update({ time: exposureLife, center: near }), [])
})
