import type { Stamp } from './sole.ts'
export interface Surface {
  positions: Float32Array
  normals: Float32Array
  indices: Uint16Array | Uint32Array
}

// Both triangles sharing an edge make the same split decision. Outside a
// boot-length from the contact, tessellation falls back to the original mesh.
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
  const cache = new Map<number, number>()
  const result = new Float32Array(4)
  function vertex(x: number, y: number, z: number, nx: number, nz: number) {
    const id = pos.length / 3
    pos.push(x, y, z)
    normal.push(nx, 1, nz)
    for (let s = marks.length - 1; s >= 0; s--) {
      const mark = marks[s]
      if (!mark.read(x - mark.x, z - mark.z, result)) continue
      uv.push(result[1], result[2])
      colors.push(result[0], result[3], mark.born, 1)
      return id
    }
    uv.push(0, 0)
    colors.push(0, 0, 0, 0)
    return id
  }
  function edge(i: number, j: number) {
    const a = i * 3,
      b = j * 3,
      dx = pos[b] - pos[a],
      dz = pos[b + 2] - pos[a + 2]
    for (const mark of marks) {
      if (!split(pos[a], pos[a + 2], dx, dz, mark)) continue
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
    return -1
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
    positions: new Float32Array(pos),
    normals: new Float32Array(normal),
    uvs: new Float32Array(uv),
    colors: new Float32Array(colors),
    indices: pos.length < 65536 * 3 ? new Uint16Array(indices) : new Uint32Array(indices),
  }
}
