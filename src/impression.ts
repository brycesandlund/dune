import { STEP, clamp, smooth } from './terrain.ts'
import { type Stamp, exposureLife, trailCapacity } from './sole.ts'
export interface Surface {
  positions: Float32Array
  normals: Float32Array
  indices: Uint16Array | Uint32Array
}

// Both triangles sharing an edge make the same split decision. One boot
// length from the contact, tessellation falls back to the ripple mesh.
function split(x: number, z: number, dx: number, dz: number, mark: Pick<Stamp, 'x' | 'z'>) {
  const len = dx * dx + dz * dz
  if (len < 0.00495 ** 2) return false
  const a = x + 0.5 * dx - mark.x,
    b = z + 0.5 * dz - mark.z
  const r = 0.25 + 0.59 * Math.sqrt(len)
  return a * a + b * b < r * r
}
export function touches(base: Surface, k: number, mark: Pick<Stamp, 'x' | 'z'>) {
  const { positions: p, indices: t } = base
  for (let j = 0; j < 3; j++) {
    const a = t[k + j] * 3,
      b = t[k + ((j + 1) % 3)] * 3
    if (split(p[a], p[a + 2], p[b] - p[a], p[b + 2] - p[a + 2], mark)) return true
  }
  return false
}

// A patch replaces exactly one parent triangle. Interpolate its attributes
// first and layer the sand offsets on top, even across a tile boundary.
export function patch(base: Surface, k: number, marks: Stamp[]) {
  const pos: number[] = [],
    normal: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  // Only vertices touched by several boots need a list of contributions.
  const overlaps: number[] = []
  const cache = new Map<number, number>()
  const result = new Float32Array(4)
  function vertex(x: number, y: number, z: number, nx: number, nz: number) {
    const id = pos.length / 3
    pos.push(x, y, z)
    normal.push(nx, 1, nz)
    let hits = 0
    for (const mark of marks) {
      if (!mark.read(x - mark.x, z - mark.z, result)) continue
      if (++hits === 1) {
        uv.push(result[1], result[2])
        colors.push(result[0], result[3], mark.born, mark.sequence)
      } else {
        if (hits === 2)
          overlaps.push(
            id,
            colors[4 * id],
            uv[2 * id],
            uv[2 * id + 1],
            colors[4 * id + 1],
            colors[4 * id + 2],
            colors[4 * id + 3],
          )
        overlaps.push(id, result[0], result[1], result[2], result[3], mark.born, mark.sequence)
      }
    }
    if (!hits) {
      uv.push(0, 0)
      colors.push(0, 0, 0, 0)
    }
    return id
  }
  function edge(i: number, j: number) {
    const a = i * 3,
      b = j * 3,
      dx = pos[b] - pos[a],
      dz = pos[b + 2] - pos[a + 2]
    // Also used without stamps to build the terrain instance templates.
    if (
      Math.max(Math.abs(dx), Math.abs(dz)) <= STEP / 64 &&
      !marks.some((mark) => split(pos[a], pos[a + 2], dx, dz, mark))
    )
      return -1
    const key = Math.min(i, j) * 1e7 + Math.max(i, j)
    const existing = cache.get(key)
    if (existing !== undefined) return existing
    const id = vertex(
      pos[a] + dx * 0.5,
      (pos[a + 1] + pos[b + 1]) * 0.5,
      pos[a + 2] + dz * 0.5,
      (normal[a] + normal[b]) * 0.5,
      (normal[a + 2] + normal[b + 2]) * 0.5,
    )
    cache.set(key, id)
    return id
  }
  function divide(a: number, b: number, c: number) {
    const d = edge(a, b),
      e = edge(b, c),
      f = edge(c, a)
    if (d >= 0 && e >= 0 && f >= 0) {
      divide(a, d, f)
      divide(d, b, e)
      divide(f, e, c)
      divide(d, e, f)
    } else if (d >= 0 && e >= 0) {
      divide(a, d, c)
      divide(d, b, e)
      divide(d, e, c)
    } else if (e >= 0 && f >= 0) {
      divide(b, e, a)
      divide(e, c, f)
      divide(e, f, a)
    } else if (f >= 0 && d >= 0) {
      divide(c, f, b)
      divide(f, a, d)
      divide(f, d, b)
    } else if (d >= 0) {
      divide(a, d, c)
      divide(d, b, c)
    } else if (e >= 0) {
      divide(b, e, a)
      divide(e, c, a)
    } else if (f >= 0) {
      divide(c, f, b)
      divide(f, a, b)
    } else indices.push(a, b, c)
  }
  for (let j = k; j < k + 3; j++) {
    const i = base.indices[j] * 3,
      p = base.positions,
      n = base.normals
    vertex(p[i], p[i + 1], p[i + 2], n[i], n[i + 2])
  }
  divide(0, 1, 2)
  return {
    overlaps: new Float32Array(overlaps),
    positions: new Float32Array(pos),
    normals: new Float32Array(normal),
    uvs: new Float32Array(uv),
    colors: new Float32Array(colors),
    indices: pos.length < 65536 * 3 ? new Uint16Array(indices) : new Uint32Array(indices),
  }
}

// Express the refined vertices as weights on the three parent corners. All
// translations of this triangle can share the same GPU vertex/index buffers.
export function rippleTemplate(base: Surface, k: number) {
  const { positions: p, indices } = patch(base, k, [])
  const x = p[0],
    z = p[2],
    bx = p[3] - x,
    bz = p[5] - z,
    cx = p[6] - x,
    cz = p[8] - z
  const det = bx * cz - bz * cx
  for (let i = 0; i < p.length; i += 3) {
    const dx = p[i] - x,
      dz = p[i + 2] - z
    const b = (dx * cz - dz * cx) / det,
      c = (dz * bx - dx * bz) / det
    p[i] = 1 - b - c
    p[i + 1] = b
    p[i + 2] = c
  }
  return { positions: p, indices }
}

// A shared vertex cannot use one boot's age. Sum independently eroded
// heights and derivatives before lighting. Ordinary vertices fade on the GPU.
export function combineOverlaps(
  { overlaps: o, colors, uvs }: ReturnType<typeof patch>,
  time: number,
  progress: number,
) {
  let last = -1
  for (let i = 0; i < o.length; i += 7) {
    const id = o[i],
      c = id * 4,
      u = id * 2
    if (id !== last) {
      colors[c] = colors[c + 1] = uvs[u] = uvs[u + 1] = 0
      colors[c + 3] = -1 // already eroded
      last = id
    }
    const start = trailCapacity * 0.56
    const wind = smooth(clamp((time - o[i + 5]) / exposureLife))
    const steps = smooth(clamp((progress - o[i + 6] - start) / (trailCapacity - 1 - start)))
    const strength = (1 - wind) * (1 - steps)
    colors[c] += o[i + 1] * strength
    uvs[u] += o[i + 2] * strength
    uvs[u + 1] += o[i + 3] * strength
    colors[c + 1] = Math.max(colors[c + 1], o[i + 4] * strength)
  }
}
