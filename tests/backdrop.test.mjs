import assert from 'node:assert/strict'
import test from 'node:test'
import { Backdrop, distantStep, distantWidth, distantRadius, ridgeShadows } from '../src/backdrop.ts'
import { Terrain, STEP, METRES, HALF, LANES, SIZE, N } from '../src/terrain.ts'
import { GUARD } from '../src/stream.ts'

test('the cliff grid stays aligned over both positive and negative streaming boundaries', () => {
  assert.equal(distantStep % STEP, 0)
  assert.equal(METRES % distantStep, 0)
  assert.ok(distantRadius * distantStep >= 3860 + Math.SQRT2 * (GUARD + 4))
  const ground = new Terrain(7109)
  const far = new Backdrop()
  const old = far.shift(ground)
  ground.shift(-METRES, METRES)
  const next = far.shift(ground)
  const cold = new Backdrop().shift(ground)
  assert.ok(next.every((y, k) => y === cold[k]))
  const stride = distantWidth
  for (let z = 2; z < stride - 20; z += 3)
    for (let x = 20; x < stride - 2; x += 3) {
      const k = 4 * (x + z * stride)
      const oldK = k + 4 * (METRES / distantStep) * (stride - 1)
      for (let i = 0; i < 4; i++) assert.equal(next[k + i], old[oldK + i])
    }
})

test('flat sand never shadows itself when rays skim the edge of a tile', () => {
  const bed = new Float32Array(4 * distantWidth * distantWidth)
  for (const shear of [0, 0.003, -0.012, 0.37, -1.2, 2]) {
    for (const reverse of [false, true]) {
      const { height, scan } = ridgeShadows(bed, { angle: 0.75, shear, swap: false, reverse })
      const drop = STEP * Math.hypot(1, shear / 2) * Math.tan(0.75)
      for (let row = 0; row <= SIZE; row++) {
        const j = reverse ? row : SIZE - row
        const shift = shear * (shear < 0 ? j - SIZE : j)
        for (const i of [Math.ceil(shift), Math.floor(shift + 2 * SIZE)]) {
          assert.ok(scan[i] < row)
          assert.ok(height[i] - row * drop < 0)
        }
      }
    }
  }
})

test('a distant ridge casts into the active bed across both sunward edges and never casts backwards', () => {
  const ground = new Terrain(7109, {
    cx: 0,
    cz: 0,
    height: new Float32Array(N * N),
    light: new Uint8Array(4 * N * N),
    shadows: new Uint8Array(LANES * N),
  })
  const bed = new Float32Array(4 * distantWidth * distantWidth)
  for (const [shear, swap, reverse, side] of [
    [0, false, false, false],
    [0.84, true, true, false],
    [-1.62, true, false, true],
    [1.59, false, true, true],
    [-0.73, true, false, false],
  ]) {
    const minor0 = side ? Math.sign((reverse ? 1 : -1) * shear) * 855 : 0
    const major0 = side ? (reverse ? 550 : -550) : 0
    const d = side ? 630 : HALF + 390
    const major = major0 + (reverse ? -1 : 1) * d
    const minor = minor0 + (reverse ? 1 : -1) * d * shear * 0.5
    // A high mesa outside the detailed grid. Nothing else can cast shade.
    assert.ok(Math.max(Math.abs(major), Math.abs(minor)) > HALF + 60)
    const u = Math.round((swap ? major : minor) / distantStep) + distantRadius
    const v = Math.round((swap ? minor : major) / distantStep) + distantRadius
    bed.fill(0)
    for (let j = v - 5; j <= v + 5; j++)
      for (let i = u - 5; i <= u + 5; i++) bed[(j * distantWidth + i) * 4] = 490
    const light = { angle: 0.14, shear, swap, reverse }
    const incident = ridgeShadows(bed, light)
    ground.illuminate(light.angle, light, incident)
    const x = swap ? major0 : minor0,
      z = swap ? minor0 : major0
    assert.ok(ground.visibility(x, z, light) < 0.01)
    const k =
      Math.round(x / distantStep) +
      distantRadius +
      (Math.round(z / distantStep) + distantRadius) * distantWidth
    assert.ok(incident.shadow[k] < 5)
    assert.ok(ground.visibility(swap ? x : x + 193, swap ? z + 193 : z, light) > 0.99)
    const other = { ...light, reverse: !reverse }
    ground.illuminate(light.angle, other, ridgeShadows(bed, other))
    assert.ok(ground.visibility(x, z, other) > 0.99)
  }
})
