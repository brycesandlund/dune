import test from 'node:test'
import assert from 'node:assert/strict'
import { patch, rippleTemplate } from '../src/impression.ts'
import { Stamp } from '../src/sole.ts'
import { STEP } from '../src/terrain.ts'

function triangle(a, b, c) {
  return {
    positions: new Float32Array([...a, ...b, ...c]),
    normals: new Float32Array([0.3, 1, 0.1, 0.2, 1, 0.2, 0.1, 1, 0.3]),
    indices: new Uint16Array([0, 1, 2]),
  }
}

function project(surface) {
  const { positions: w, indices } = rippleTemplate(surface, 0)
  const vertices = []
  for (let i = 0; i < w.length; i += 3) {
    assert.equal(w[i] + w[i + 1] + w[i + 2], 1)
    const p = surface.positions
    vertices.push([0, 1, 2].map((j) => p[j] * w[i] + p[j + 3] * w[i + 1] + p[j + 6] * w[i + 2]))
  }
  let area = 0
  for (let i = 0; i < indices.length; i += 3) {
    const a = vertices[indices[i]],
      b = vertices[indices[i + 1]],
      c = vertices[indices[i + 2]]
    const twice = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])
    assert.ok(twice > 0)
    area += twice * 0.5
  }
  return { vertices, area }
}

test('ripple triangles cover the dune and the transition fan without cracks', () => {
  const a = [-STEP, 12, 0],
    b = [0, 12.5, 0],
    c = [0, 13, STEP]
  const coarse = project(triangle(a, b, c))
  const fan = project(triangle([STEP / 2, 13, STEP / 2], c, b))
  assert.equal(coarse.area, STEP ** 2 / 2)
  assert.equal(fan.area, STEP ** 2 / 4)
  const seam = ({ vertices }) => vertices.filter(([x]) => x === 0).sort((a, b) => a[2] - b[2])
  assert.deepEqual(seam(coarse), seam(fan))
  assert.ok(seam(coarse).length >= 65)
})

test('a stamped triangle still matches its unstamped ripple neighbour down to the last vertex', () => {
  const a = [0, 0, 0],
    b = [STEP, 0, 0],
    c = [0, 0, STEP]
  const plain = project(triangle(c, b, [STEP, 0, STEP]))
  const boot = patch(triangle(a, b, c), 0, [new Stamp(0.23, 0.23, 0.45, 1, 3, 0)])
  const edge = []
  const p = boot.positions
  for (let i = 0; i < p.length; i += 3) {
    if (p[i] + p[i + 2] === STEP) edge.push(p[i])
  }
  const sort = (a, b) => a - b
  const other = plain.vertices.filter(([x, , z]) => x + z === STEP).map(([x]) => x)
  assert.deepEqual(edge.sort(sort), other.sort(sort))
  assert.ok(boot.colors.some((v, i) => i % 4 === 0 && v < -0.015))
})
