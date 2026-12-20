import { Mesh } from '@babylonjs/core/Meshes/mesh.js'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js'
import type { Material } from '@babylonjs/core/Materials/material'
import type { Scene } from '@babylonjs/core/scene'

export type V = [number, number, number]
export type Paint = [number, number, number, number?]
export const sides = [-1, 1] as const
export const tau = Math.PI * 2
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k]
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const unit = (a: V) => mul(a, 1 / (Math.hypot(...a) || 1))
export const shade = (c: Paint, k: number): Paint => [c[0] * k, c[1] * k, c[2] * k, c[3]]
export const steel: Paint = [0.31, 0.293, 0.268]
export const iron: Paint = [0.157, 0.151, 0.146]
export const rubber: Paint = [0.048, 0.046, 0.044]
export const shell: Paint = [0.546, 0.47, 0.354]
export const rust: Paint = [0.4, 0.193, 0.093, 1]
export const brass: Paint = [0.77, 0.403, 0.086]
export const glass: Paint = [0.032, 0.071, 0.091, 2]
export const beacon: Paint = [1.67, 0.39, 0.07, 3]
export const lamp: Paint = [1.38, 1.06, 0.66, 3]
export const hazard: Paint = [0.84, 0.5, 0.114, 6]
export const basalt: Paint = [0.38, 0.266, 0.19, 5]

type Ring = [number, number, number, number, number, number?]
// A batch is one rigid part in the world, regardless of the number of
// individual plates, joints and fasteners. +Y is up, dimensions are metres.
export class Model {
  // A single draw call may cover an entire district. Keep contiguous
  // ranges for the solids that can fail independently in the batch.
  readonly sections: { start: number; part: number }[] = []
  section(part: number) {
    this.sections.push({ start: this.positions.length, part })
  }
  positions: number[] = []
  colors: number[] = []
  normals: number[] = []
  uvs: number[] = []
  indices: number[] = []
  vertex(p: V, n: V, c: Paint, u: number, v: number) {
    this.positions.push(...p)
    this.normals.push(...n)
    this.colors.push(c[0], c[1], c[2], c[3] ?? 0)
    this.uvs.push(u, v)
  }
  face(c: Paint, a: V, b: V, d: V, e?: V) {
    const start = this.positions.length / 3
    const n = unit(cross(sub(b, a), sub(d, a)))
    this.vertex(a, n, c, 0, 0)
    this.vertex(b, n, c, 1, 0)
    this.vertex(d, n, c, 1, 1)
    this.indices.push(start, start + 1, start + 2)
    if (e) {
      this.vertex(e, n, c, 0, 1)
      this.indices.push(start, start + 2, start + 3)
    }
  }
  // Join polygonal sections. Hard normals retain facets on armour, smooth
  // ones carry continuous light around fabric and moulded parts.
  join(c: Paint, rings: V[][], smooth = false, capped = true) {
    const n = rings[0].length
    if (capped)
      for (const r of [rings[0], rings.at(-1)!]) {
        const k = this.positions.length / 3
        const normal = unit(cross(sub(r[1], r[0]), sub(r[2], r[0])))
        for (const p of r) this.vertex(p, normal, c, 0.5, 0.5)
        for (let j = 1; j < n - 1; j++) this.indices.push(k, k + j, k + j + 1)
      }
    const start = this.positions.length / 3
    for (let k = 0; k < rings.length; k++) {
      const r = rings[k],
        next = rings[k + 1]
      if (!smooth && !next) break
      for (let j = 0; j < n; j++) {
        const t = (j + 1) % n
        if (smooth) {
          const d = sub(r[t], r[(j + n - 1) % n])
          const f = sub((next ?? r)[j], (rings[k - 1] ?? r)[j])
          // Closed, smooth sections don't have a plate edge at the
          // meridian. Keep the procedural seam at the two actual ends.
          this.vertex(r[j], unit(cross(d, f)), c, 0.5, k / (rings.length - 1))
          if (next) {
            const a = start + k * n + j,
              b = start + k * n + t
            this.indices.push(a, b, b + n, a, b + n, a + n)
          }
        } else this.face(c, r[j], r[t], next[t], next[j])
      }
    }
  }
  // Each horizontal section is y, centre x/z, full length and beam, chamfer.
  hull(c: Paint, ...sections: Ring[]) {
    this.join(
      c,
      sections.map(([y, x, z, w, d, b = 0]) => {
        const a = w * 0.5,
          l = d * 0.5,
          v = Math.min(b, a * 0.98, l * 0.98)
        const contour = v
          ? [
              [a - v, l],
              [-a + v, l],
              [-a, l - v],
              [-a, -l + v],
              [-a + v, -l],
              [a - v, -l],
              [a, -l + v],
              [a, l - v],
            ]
          : [
              [a, l],
              [-a, l],
              [-a, -l],
              [a, -l],
            ]
        return contour.map(([u, t]) => [x + u, y, z + t] as V)
      }),
    )
  }
  box(c: Paint, x: number, y: number, z: number, w: number, h: number, d: number, cut = 0) {
    if (cut) {
      const b = Math.min(h * 0.44, cut * 0.28)
      this.hull(
        c,
        [y - h / 2, x, z, w - b, d - b, cut],
        [y - h / 2 + b, x, z, w, d, cut],
        [y + h / 2 - b, x, z, w, d, cut],
        [y + h / 2, x, z, w - b, d - b, cut],
      )
    } else this.hull(c, [y - h / 2, x, z, w, d], [y + h / 2, x, z, w, d])
  }
  rail(c: Paint, p: V, q: V, r: number, n = 8, end = r) {
    const axis = unit(sub(q, p))
    const a = unit(cross(axis, Math.abs(axis[1]) < 0.88 ? [0, 1, 0] : [1, 0, 0]))
    const b = cross(axis, a)
    const rings: [V[], V[]] = [[], []]
    for (let i = 0; i < n; i++) {
      const angle = (tau * (i + 0.5)) / n
      const v = add(mul(a, Math.cos(angle)), mul(b, Math.sin(angle)))
      rings[0].push(add(p, mul(v, r)))
      rings[1].push(add(q, mul(v, end)))
    }
    this.join(c, rings, n > 7)
  }
  post(c: Paint, x: number, y: number, z: number, r: number, h: number, n = 12, tip = r) {
    this.rail(c, [x, y, z], [x, y + h, z], r, n, tip)
  }
  oval(c: Paint, x: number, y: number, z: number, rx: number, ry: number, rz: number, n = 12) {
    const rings: V[][] = []
    for (let j = 0; j <= n / 2; j++) {
      const a = Math.PI * (j / (n / 2) - 0.5) * 0.997
      rings.push(
        Array.from({ length: n }, (_, i) => [
          x + rx * Math.cos(a) * Math.cos((tau * i) / n),
          y + ry * Math.sin(a),
          z + rz * Math.cos(a) * Math.sin((tau * i) / n),
        ]),
      )
    }
    this.join(c, rings, true)
  }
  // Rotate a subassembly about its own origin before placing it.
  place(offset: V, rotation: V, fn: () => void) {
    const start = this.positions.length
    fn()
    const [ax, ay, az] = rotation
    const sx = Math.sin(ax),
      cx = Math.cos(ax),
      sy = Math.sin(ay),
      cy = Math.cos(ay),
      sz = Math.sin(az),
      cz = Math.cos(az)
    for (const data of [this.positions, this.normals]) {
      const delta: V = data === this.positions ? offset : [0, 0, 0]
      for (let i = start; i < data.length; i += 3) {
        const x = data[i],
          y = data[i + 1],
          z = data[i + 2]
        const u = x * cz - y * sz,
          v = x * sz + y * cz
        const w = v * sx + z * cx
        data[i] = u * cy + w * sy + delta[0]
        data[i + 1] = v * cx - z * sx + delta[1]
        data[i + 2] = w * cy - u * sy + delta[2]
      }
    }
  }
  mesh(scene: Scene, material: Material, name: string, movable = false) {
    const mesh = new Mesh(name, scene)
    const data = new VertexData()
    data.positions = new Float32Array(this.positions)
    data.colors = new Float32Array(this.colors)
    data.normals = new Float32Array(this.normals)
    data.uvs = new Float32Array(this.uvs)
    data.indices =
      this.positions.length / 3 > 65535 ? new Uint32Array(this.indices) : new Uint16Array(this.indices)
    data.applyToMesh(mesh, movable)
    mesh.material = material
    mesh.isPickable = false
    return mesh
  }
}
