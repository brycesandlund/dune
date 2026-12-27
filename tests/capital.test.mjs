import { test } from 'node:test'
import assert from 'node:assert/strict'
import { city, urbanFoundation } from '../src/landmarks.ts'
import { wards } from '../src/plateau.ts'
import { boroughs, parcels, citadelX } from '../src/boroughs.ts'
import { basinsIn, noiseSeed } from '../src/geography.ts'
test('Arrakeen preserves the old training court with ten times its urban footprint and no buried mining sites', () => {
  assert.ok((wards.right - wards.left) * 2 * wards.side >= 1004 * 630 * 10)
  for (const seed of [7109, 4419, 234, 123477]) {
    for (const b of basinsIn(seed, city.x - 1100, city.z, 3270, noiseSeed(seed))) {
      for (let i = 0; i < 16; i++)
        assert.equal(
          urbanFoundation(b.x + b.length * Math.cos(i * 0.393), b.z + b.length * Math.sin(i * 0.393)),
          0,
        )
    }
  }
  assert.equal(urbanFoundation(city.x + 529, city.z), 1)
  assert.equal(urbanFoundation(city.x + citadelX, city.z), 1)
  assert.equal(urbanFoundation(city.x - 2900, city.z), 0)
  assert.equal(urbanFoundation(city.x, city.z - 1250), 0)
})
test('the streamed lots keep their facades, the processional avenue and gateways clear', () => {
  let count = 0
  for (const block of boroughs) {
    const houses = parcels(block)
    assert.deepEqual(houses, parcels({ ...block }))
    count += houses.length
    for (const { x, z, w, d } of houses) {
      const u = block.x + x,
        v = block.z + z
      assert.ok(w > 12 && d > 14)
      assert.ok(Math.abs(v) - d * 0.5 > 21)
      assert.ok(Math.abs(v) - d * 0.5 > 337 || u + w * 0.5 < -540)
      for (const s of [1, -1])
        assert.equal(urbanFoundation(city.x + u + s * w * 0.5, city.z + v + s * d * 0.5), 1)
    }
  }
  assert.ok(count >= 1800)
})

import { walls, streets, nightLights } from '../src/works/boroughs.ts'
import { districtPlan, quarterRoofs } from '../src/works/metropolis.ts'
test('four outer approaches are clear to walkers and both side streets reach the inner gates', () => {
  const solids = [...walls().boxes, ...districtPlan(0).boxes]
  for (const ward of boroughs) {
    if (Math.abs(ward.x) > 145 && ward.i !== 11) continue
    for (const box of streets(ward).boxes) solids.push({ ...box, x: box.x + ward.x, z: box.z + ward.z })
  }
  const check = (x, z) => {
    assert.equal(urbanFoundation(city.x + x, city.z + z), 1)
    const hit = solids.find(
      (b) => b.low <= 11 && b.high > 9 && Math.abs(b.x - x) < b.a + 0.4 && Math.abs(b.z - z) < b.b + 0.4,
    )
    assert.ok(!hit, JSON.stringify({ x, z, hit }))
  }
  for (const s of [-1, 1]) {
    for (let v = 272; v <= wards.side + 53; v += 2) check(0, s * v)
    for (let u = -50; u < 125; u++) check((s > 0 ? wards.right : wards.left) - s * u, 0)
  }
})
test('the light proxy for each inner lot retains its physical damage section', () => {
  for (let q = 0; q < 4; q++) {
    const boxes = districtPlan(q + 2).boxes
    const roofs = quarterRoofs(q)
    assert.deepEqual(
      [...new Set(boxes.map((b) => b.part))],
      roofs.map((b) => b.part),
    )
    for (const r of roofs)
      assert.ok(
        boxes.some((b) => b.part === r.part && Math.abs(b.x - r.x) <= r.a && Math.abs(b.z - r.z) <= r.b),
      )
  }
})

test('night lights track real roofs and disappear from destroyed blocks', () => {
  const lights = nightLights()
  assert.ok(lights.positions.length > 12000)
  assert.ok(lights.positions.every(Number.isFinite))
  const damage = Object.fromEntries(parcels(boroughs[0]).map((_, i) => ['b0.' + (i + 1), 100]))
  assert.equal(lights.indices.length - nightLights({ 'a1.0': 100, 'a6.21': 100 }).indices.length, 16 * 6)
  const reduced = nightLights(damage)
  assert.ok(reduced.indices.length < lights.indices.length)
})
