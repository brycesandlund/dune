import test from 'node:test'
import assert from 'node:assert/strict'
import { Terrain, STEP, SIZE, N } from '../src/terrain.ts'
import { meshBuilder, TILE, solidRock } from '../src/mesh.ts'
import { renderSize } from '../src/resolution.ts'

test('resolution follows the backing pixels, requested size and device cap', () => {
  const size = (mode, auto = 4320, maxSide = 8192) => renderSize(mode, 3360, 1890, 2, auto, maxSide)
  assert.deepEqual(size('native'), { width: 6720, height: 3780 })
  assert.deepEqual(size('0'), size('native'))
  assert.deepEqual(size('0', 2160), { width: 3840, height: 2160 })
  assert.deepEqual(size('2160', 1080), { width: 3840, height: 2160 })
  assert.deepEqual(size('4320'), { width: 7680, height: 4320 })
  assert.deepEqual(size('4320', 4320, 4096), { width: 4096, height: 2304 })
  assert.equal(renderSize('4320', 3000, 1000, 2, 4320, 8192).width <= 8192, true)
})

test('crest geometry samples the dune function and stitches across tiles', () => {
  const terrain = new Terrain()
  const build = meshBuilder(terrain)
  const left = build(SIZE / 2 - TILE, SIZE / 2)
  const right = build(SIZE / 2, SIZE / 2)
  function seam({ positions, normals }) {
    const vertices = []
    for (let i = 0; i < positions.length; i += 3) {
      if (positions[i] === 0)
        vertices.push([positions[i + 2], positions[i + 1], normals[i], normals[i + 2]])
    }
    return vertices.sort((a, b) => a[0] - b[0])
  }
  const edge = seam(left)
  assert.deepEqual(edge, seam(right))
  assert.ok(edge.length > TILE + 1)
  for (const [z, y] of edge) assert.ok(Math.abs(terrain.sand(0, z) - y) < 1e-5)
  // On a stitched tile every interior edge belongs to exactly two triangles.
  const uses = new Map(),
    p = left.positions,
    stride = p.length / 3
  for (let i = 0; i < left.indices.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = left.indices[i + j],
        b = left.indices[i + ((j + 1) % 3)]
      assert.ok(a < stride && b < stride && a !== b)
      const key = Math.min(a, b) * stride + Math.max(a, b)
      uses.set(key, (uses.get(key) || 0) + 1)
    }
  }
  const length = TILE * STEP
  for (const [key, count] of uses) {
    if (count === 2) continue
    const a = Math.floor(key / stride) * 3,
      b = (key % stride) * 3
    assert.equal(count, 1)
    assert.ok(
      (p[a] === p[b] && (p[a] === 0 || p[a] === -length)) ||
        (p[a + 2] === p[b + 2] && (p[a + 2] === 0 || p[a + 2] === length)),
    )
  }
})

test('solid stone skips ripple geometry while mixed cells retain it', () => {
  const light = new Uint8Array(4 * N * N)
  const k = (SIZE / 2 - 1) * (N + 1)
  const sample = () => solidRock(light, -0.1, -0.7)
  for (const offset of [0, 1, N, N + 1]) {
    assert.equal(sample(), false)
    light[(k + offset) * 4 + 2] = 240
  }
  assert.equal(sample(), true)
  light[4 * k + 2] = 239
  assert.equal(sample(), false)
})
