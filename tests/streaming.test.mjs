import assert from 'node:assert/strict'
import test from 'node:test'
import { METRES, STEP, Terrain } from '../src/terrain.ts'
import { CORNER_HORIZON, coverage, GUARD, HORIZON, nextCenter, tileId, TRIGGER } from '../src/stream.ts'
import { meshBuilder } from '../src/mesh.ts'

test('travel across 16 km retains a bounded set and covers the visible terrain even during a delayed load', () => {
  let old = coverage(-8000, 0)
  const count = old.size
  assert.equal(count, 184)
  for (let cx = -8000 + METRES; cx <= 8000; cx += METRES) {
    const next = coverage(cx, 0)
    assert.equal(next.size, count)
    assert.equal([...next.keys()].filter((id) => !old.has(id)).length, 14)
    old = next
  }
  const tiles = coverage(0, 0)
  // Closest possible approach to each missing tile at maximum flight speed,
  // including a final 60 ms simulation step before the guard engages.
  for (let i = -9; i < 9; i++)
    for (let j = -9; j < 9; j++) {
      if (tiles.has(tileId(i * METRES, j * METRES))) continue
      const gap = (k) => Math.max(0, (Math.abs(k + 0.5) - 0.5) * METRES - GUARD - 44 * 0.06)
      assert.ok(Math.max(gap(i), gap(j)) > HORIZON || Math.hypot(gap(i), gap(j)) > CORNER_HORIZON)
    }
})

test('both directions preload before reaching an edge and resist oscillation', () => {
  for (const sign of [-1, 1]) {
    const center = sign * 5 * METRES
    const moved = nextCenter(center + sign * (TRIGGER + 1), center)
    assert.equal(moved, center + sign * METRES)
    assert.equal(nextCenter(center + sign * (TRIGGER - 1), moved), moved)
    assert.equal(nextCenter(center, moved), center)
    assert.equal(nextCenter(0, moved), 0)
  }
})

function edge(terrain, x, z, seam) {
  const { i, j } = coverage(terrain.cx, terrain.cz).get(tileId(x, z))
  const { positions: p, normals: n } = meshBuilder(terrain)(i, j)
  const values = []
  for (let k = 0; k < p.length; k += 3) {
    if (p[k] === seam) values.push([p[k + 2], p[k + 1], n[k], n[k + 2]])
  }
  return values.sort((a, b) => a[0] - b[0])
}

test('a retained tile matches every vertex on its newly streamed neighbour', () => {
  const terrain = new Terrain()
  const seam = 7 * METRES
  const before = edge(terrain, seam - METRES, 0, seam)
  terrain.shift(METRES, -METRES)
  const after = edge(terrain, seam, 0, seam)
  assert.ok(before.length >= METRES / STEP + 1)
  assert.deepEqual(after, before)
})

test('streaming diagonal strips, eviction and revisiting agree with cold generation far from spawn', () => {
  const terrain = new Terrain(42)
  const x = -8000,
    z = 8000
  terrain.shift(x - METRES, z + METRES)
  terrain.shift(x, z)
  terrain.illuminate(0.18)
  const { height, light, shadows } = terrain
  const y = terrain.sample(x + 83.2, z - 18.1)
  terrain.shift(0, 0)
  terrain.shift(x, z)
  terrain.illuminate(0.18)
  assert.equal(terrain.sample(x + 83.2, z - 18.1), y)
  assert.ok(height.every((h, i) => h === terrain.height[i]))
  assert.ok(shadows.every((s, i) => s === terrain.shadows[i]))
  assert.ok(light.some((v, i) => i % 4 === 2 && v > 0))
  assert.ok(light.every((v, i) => v === terrain.light[i]))
})

test('long-range wormsign samples real dunes, flats and rock shelves before tiles arrive', () => {
  const terrain = new Terrain(7109, undefined, 0, 320)
  const probes = []
  for (let x = -2560; x <= -1360; x += 55) {
    for (let z = 0; z < 1440; z += 40) {
      const { worm, flat } = terrain.conditions(x, z)
      probes.push({ x, z, worm, flat, h: terrain.sample(x, z) })
    }
  }
  terrain.shift(-1920, 640)
  let sand = 0,
    shelf = 0,
    basin = 0
  for (const { x, z, worm, flat, h } of probes) {
    const actual = terrain.conditions(x, z)
    if (worm === 0) {
      assert.ok(actual.worm < 0.02)
      shelf++
    }
    if (actual.rock || !worm) continue
    assert.ok(Math.abs(h - terrain.sample(x, z)) < 0.0001)
    assert.ok(Math.abs(worm - actual.worm) < 0.012)
    if (flat > 0) basin++
    sand++
  }
  assert.ok(sand > 50 && shelf && basin, JSON.stringify({ sand, shelf, basin }))
})
