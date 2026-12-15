import { HALF, N, SIZE, STEP, TILE, Terrain } from './terrain.ts'

export { TILE } from './terrain.ts'
const F = 4,
  span = TILE * F + 1,
  fine = STEP / F

// Every parent triangle lies in one terrain cell. The bilinear rock mask
// stays above the shader's 0.94 cutoff only if all four corners do.
export function solidRock(light: Uint8Array, x: number, z: number) {
  const i = Math.floor((x + HALF) / STEP),
    j = Math.floor((z + HALF) / STEP)
  const k = 4 * (i + N * j) + 2
  return light[k] >= 240 && light[k + 4] >= 240 && light[k + 4 * N] >= 240 && light[k + 4 * N + 4] >= 240
}

// A single world-space mask keeps refinement decisions identical at tile boundaries.
// Only subdivide sand around ridges. Rock samples are not analytic dune heights.
export function refinement(terrain: Terrain) {
  const mask = new Uint8Array(N * N)
  const h = terrain.height
  for (let j = 1; j < SIZE - 1; j++)
    for (let i = 1; i < SIZE - 1; i++) {
      const k = j * N + i
      if (terrain.light[4 * k + 2]) continue
      if (4 * h[k] - h[k - 1] - h[k + 1] - h[k - N] - h[k + N] > 0.14) {
        mask[k] = mask[k - 1] = mask[k - N] = mask[k - N - 1] = 1
      }
    }
  for (let k = 0; k < h.length; k++)
    if (terrain.light[k * 4 + 2]) {
      mask[k] = mask[k - 1] = mask[k - N] = mask[k - N - 1] = 0
    }
  return mask
}

// Reuse temporary buffers across tiles. Smooth slopes still use one quad per cell.
export function meshBuilder(terrain: Terrain) {
  const mask = refinement(terrain)
  const ids = new Int32Array(span * span)
  const heights = new Float32Array((span + 2) ** 2)
  const pos = new Float32Array(span * span * 3),
    normals = new Float32Array(pos.length)
  const indices = new Uint32Array(6 * (span - 1) ** 2)
  return (x0: number, z0: number) => {
    ids.fill(-1)
    heights.fill(NaN)
    let count = 0,
      t = 0
    function sample(x: number, z: number) {
      const k = (z + 1) * (span + 2) + x + 1
      if (Number.isNaN(heights[k]))
        heights[k] = terrain.sand(
          terrain.cx + x0 * STEP - HALF + x * fine,
          terrain.cz + z0 * STEP - HALF + z * fine,
        )
      return heights[k]
    }
    function vertex(x: number, z: number) {
      const offset = z * span + x
      if (ids[offset] !== -1) return ids[offset]
      const id = count++,
        v = 3 * id
      ids[offset] = id
      pos[v] = terrain.cx + x0 * STEP - HALF + x * fine
      pos[v + 2] = terrain.cz + z0 * STEP - HALF + z * fine
      const i = x0 + x / F,
        j = z0 + z / F,
        k = j * N + i,
        h = terrain.height
      const grid = x % F === 0 && z % F === 0
      pos[v + 1] = grid ? h[k] : sample(x, z)
      if (!grid || mask[k] || mask[k - 1] || mask[k - N] || mask[k - N - 1]) {
        normals[v] = (sample(x - 1, z) - sample(x + 1, z)) / (2 * fine)
        normals[v + 2] = (sample(x, z - 1) - sample(x, z + 1)) / (2 * fine)
      } else {
        normals[v] = (h[k - (i > 0 ? 1 : 0)] - h[k + (i < SIZE ? 1 : 0)]) / (2 * STEP)
        normals[v + 2] = (h[k - (j > 0 ? N : 0)] - h[k + (j < SIZE ? N : 0)]) / (2 * STEP)
      }
      normals[v + 1] = 1
      return id
    }
    function tri(a: number, b: number, c: number) {
      indices[t++] = a
      indices[t++] = b
      indices[t++] = c
    }
    function quad(x: number, z: number, d: number) {
      const a = vertex(x, z),
        b = vertex(x + d, z),
        c = vertex(x, z + d),
        e = vertex(x + d, z + d)
      tri(a, b, c)
      tri(c, b, e)
    }
    // Fan the coarse cell to exactly the same edge vertices as the fine cell.
    function edge(center: number, x: number, z: number, dx: number, dz: number, split: number) {
      let a = vertex(x, z)
      for (let l = split ? 1 : F; l <= F; l += split ? 1 : F) {
        const b = vertex(x + dx * l, z + dz * l)
        tri(center, a, b)
        a = b
      }
    }
    for (let j = 0; j < TILE; j++)
      for (let i = 0; i < TILE; i++) {
        const k = (j + z0) * N + i + x0,
          x = i * F,
          z = j * F
        if (mask[k]) {
          for (let b = 0; b < F; b++) for (let a = 0; a < F; a++) quad(x + a, z + b, 1)
        } else if (mask[k - N] || mask[k + 1] || mask[k + N] || mask[k - 1]) {
          // The fan centre must retain the original height on rocks.
          const center = vertex(x + F / 2, z + F / 2)
          if (
            terrain.light[4 * k + 2] ||
            terrain.light[4 * (k + 1) + 2] ||
            terrain.light[4 * (k + N) + 2] ||
            terrain.light[4 * (k + N + 1) + 2]
          ) {
            const h = terrain.height
            pos[center * 3 + 1] = (h[k] + h[k + 1] + h[k + N] + h[k + N + 1]) * 0.25
          }
          edge(center, x, z, 1, 0, mask[k - N])
          edge(center, x + F, z, 0, 1, mask[k + 1])
          edge(center, x + F, z + F, -1, 0, mask[k + N])
          edge(center, x, z + F, 0, -1, mask[k - 1])
        } else quad(x, z, F)
      }
    return {
      positions: pos.slice(0, count * 3),
      normals: normals.slice(0, count * 3),
      indices: count < 65536 ? new Uint16Array(indices.subarray(0, t)) : indices.slice(0, t),
    }
  }
}
