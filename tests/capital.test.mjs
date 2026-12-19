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
