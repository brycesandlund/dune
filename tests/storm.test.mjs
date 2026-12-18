import test from 'node:test'
import assert from 'node:assert/strict'
import { frontAt, stormAt, stormSpeed } from '../src/storm.ts'

test('a front travels across the world without following the camera or resetting at tile boundaries', () => {
  for (const z of [-9e5, -161, 0, 4900, 1e6]) {
    const seed = 7109
    const start = 2000
    const storm = frontAt(seed, start, z)
    for (const shift of [-1500, 0, 1200]) {
      assert.equal(frontAt(seed, start, storm + shift), storm)
      assert.ok(Math.abs(frontAt(seed, start + 10, storm + shift) - storm + stormSpeed * 10) < 1e-6)
    }
    assert.deepEqual(stormAt(seed, start, z), stormAt(seed, start, z))
  }
  assert.notEqual(frontAt(7109, 100, 0), frontAt(502, 100, 0))
})

test('storms are rare and irregular with a warning, a dense core and a clearing tail', () => {
  const hits = []
  let inside = false
  for (let t = 0; t < 24000; t++) {
    const { depth, wind, width } = stormAt(127, t, 120)
    const now = depth >= 0 && depth < width
    if (now && !inside) hits.push(t)
    if (now) assert.equal(wind, 1)
    inside = now
  }
  assert.ok(hits.length >= 9 && hits.length <= 11)
  const gaps = hits.slice(1).map((n, i) => n - hits[i])
  assert.ok(Math.min(...gaps) > 1000 && Math.max(...gaps) < 3800 && new Set(gaps).size > 1)
  const at = (t) => stormAt(127, hits[1] + t, 120)
  assert.equal(at(-120).strength, 0)
  assert.equal(at(-30).strength, 1)
  assert.equal(at(-30).wind, 0)
  assert.ok(at(-5).wind > 0 && at(-5).wind < 1)
  assert.equal(at(32).wind, 1)
  assert.equal(at(60).wind, 0)
  assert.equal(at(180).strength, 0)
})
