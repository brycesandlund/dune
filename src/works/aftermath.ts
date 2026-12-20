import type { Scene } from '@babylonjs/core/scene'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Material } from '@babylonjs/core/Materials/material'
import type { Building, District, Rubble } from '../structures.ts'
import { Model, iron, shade, steel, rubber, brass, type V, type Paint } from './model.ts'
import { clamp, smooth, rand, cellSeed } from '../geography.ts'
import { foundation, type Block } from './space.ts'

// Deterministic remnants replace the active plant. Cut a central hollow
// and place the highest broken walls along the fringe of the apron.
export function remains(h: number) {
  const m = new Model(),
    random = rand(587)
  const { solid, boxes, section } = foundation(h)
  const char: Paint = [0.106, 0.085, 0.069, 5]
  const chalk: Paint = [0.304, 0.249, 0.226, 5]
  const embers: Paint = [1.08, 0.207, 0.026, 3]
  for (let i = 0; i < 122; i++) {
    section(m)
    const angle = random() * Math.PI * 2,
      radius = 0.14 + 0.84 * Math.sqrt(random())
    const x = 129 * radius * Math.sin(angle)
    const z = 97 * radius * Math.cos(angle)
    const w = 9 * (0.29 + random() * 0.94)
    const d = w * (0.49 + random() * 0.62)
    const high = radius ** 3 * 18 * random() ** 2 + 1.58
    const c = shade(random() < 0.6 ? char : chalk, 0.77 + 0.35 * random())
    m.hull(
      c,
      [-4, x, z, w, d, 0.77],
      [high * 0.34, x, z, w * 0.91, d * 0.98, 0.58],
      [high, x + w * 0.15, z + d * 0.086, w * 0.36, d * 0.68, 0.25],
    )
    solid(x, z, 0.89 * w, 0.91 * d, high)
    for (let j = 0; j < 5; j++) {
      const a: V = [x + w * (random() - 0.5), -1, z + d * (random() - 0.5)]
      const b: V = [
        a[0] + w * (random() - 0.38),
        1 + high * (random() + 0.34),
        a[2] + w * (random() - 0.43),
      ]
      m.rail(j === 2 ? iron : steel, a, b, 0.09 + w * 0.007, 5)
      if (j === 2 && random() < 0.67) m.rail(embers, b, [b[0] + 0.27, b[1] - 0.111, b[2] + 0.42], 0.074)
    }
  }
  // Loose, walkable chips are ground dressing and have no solids.
  m.section(0)
  for (let i = 0; i < 630; i++) {
    const a = random() * Math.PI * 2,
      d = Math.sqrt(random()),
      r = 0.14 + random() ** 2 * 2.7
    const x = d * Math.sin(a) * 143,
      z = d * Math.cos(a) * 119
    m.place([x, 0.022, z], [random() * 0.3, a, random() * 0.2], () => {
      m.box(i % 8 ? rubber : brass, 0, 0, 0, r, 0.088 + 0.14 * r, 0.61 * r)
      if (i % 3 === 0) m.box(embers, 0, 0.134 + 0.061 * r, 0, r * 0.62, 0.036, 0.15)
    })
  }
  return { model: m, boxes }
}

type Range = { start: number; end: number }
type Slab = Range & {
  x: number
  y: number
  z: number
  apex: number
  delay: number
  turn: number
  spin: number
}
type Batch = {
  mesh: Mesh
  ranges: Map<number, Range[]>
  rest?: Float32Array
  paint?: Float32Array
  positions: Float32Array
  colors: Float32Array
}

// Split at authored boundaries, never by proximity. A balcony, light
// and sign come down with their wall even if the next lot is closer.
function batch(model: Model, mesh: Mesh) {
  const ranges = new Map<number, Range[]>()
  const starts = [{ start: 0, part: 0 }, ...model.sections, { start: model.positions.length, part: -1 }]
  for (let i = 0; i < starts.length - 1; i++) {
    const { part, start } = starts[i],
      end = starts[i + 1].start
    if (start === end) continue
    if (!ranges.has(part)) ranges.set(part, [])
    ranges.get(part)!.push({ start, end })
  }
  const positions = mesh.getVerticesData('position') as Float32Array
  const colors = mesh.getVerticesData('color') as Float32Array
  return { mesh, ranges, positions, colors }
}

// Broken party walls and crushed storeys retain a little of the old
// street plan. The raised portions are inside the solid; scatter lying
// beyond it stays low enough to cross.
function shell(unit: Rubble, m: Model, h: number, random: () => number, stone: Paint, metal: Paint) {
  const { x, z, a, b } = unit.ruin
  const swap = random() < 0.5,
    span = swap ? b : a,
    side = swap ? a : b
  const yaw = (swap ? Math.PI / 2 : 0) + (random() < 0.5 ? Math.PI : 0)
  const chalk = shade(stone, 0.93 + 0.76 * random())
  const height = h * (0.78 + 0.25 * random())
  m.place([x, 0, z], [0, yaw, 0], () => {
    const depth = Math.min(2.84, side * (0.21 + 0.23 * random()))
    const run = side * 0.68
    const slant = (random() - 0.5) * depth * 0.72
    const n = 3 + Math.floor(random() * 4)
    // A sawtooth break below the former roof. Keep the faces joined,
    // with the lighter fracture plane facing up.
    let a: V = [-span * 0.94, height, run],
      b: V = [a[0], height * 0.91, run - depth]
    for (let i = 1; i <= n; i++) {
      const v = i / n
      const l = span * (v * 1.89 - 0.94)
      const y = height * (1 - v * (0.36 + 0.61 * random()) + random() * 0.08)
      const c: V = [l, y, run + slant * v],
        d: V = [l, y * (0.84 + 0.25 * random()), c[2] - depth]
      const p: V = [a[0], -0.41, run],
        q: V = [c[0], -0.41, run]
      const r: V = [p[0], -0.41, run - depth],
        s: V = [q[0], -0.41, run - depth]
      m.face(chalk, p, q, c, a)
      m.face(shade(chalk, 0.59), s, r, b, d)
      m.face(shade(chalk, 1.49), a, c, d, b)
      if (i === 1) m.face(chalk, p, a, b, r)
      if (i === n) m.face(chalk, q, s, d, c)
      a = c
      b = d
    }
    if (random() < 0.61) {
      m.hull(
        chalk,
        [-0.5, -span * 0.81, 0, depth, side * 1.34],
        [height * 0.81, -span * 0.82, side * 0.32, depth * 0.84, side * 0.73],
      )
    }
    // Strata of fallen floors with the edges still showing.
    const levels = Math.min(5, 1 + Math.floor(h / 2.63))
    const angle = random() * 0.37 - 0.19
    m.place([0, height * 0.51, 0], [angle, random() * 0.24 - 0.12, random() * 0.43 - 0.215], () => {
      const width = span * (1.19 + 0.65 * random())
      const dz = side * (1.16 + 0.57 * random())
      for (let j = 0; j < levels; j++) {
        const lift = (j - levels * 0.5) * Math.min(1.83, h * 0.23)
        m.box(
          j % 2 ? metal : shade(chalk, 0.84 + random() * 0.52),
          span * (random() - 0.5) * 0.17,
          lift,
          -side * 0.05,
          width * (0.81 + random() * 0.22),
          Math.min(0.82, height * 0.16),
          dz * (0.93 + random() * 0.13),
        )
      }
    })
  })
}

// A broken footing follows the actual surviving collision core. Buckled
// face plates land against it, with only shallow chips in the clear route.
function debris(unit: Rubble, m: Model) {
  const random = rand(cellSeed(44237, Math.floor(unit.center.x), Math.floor(unit.center.z)))
  const flights: Slab[] = []
  const { x, z, a, b } = unit.ruin
  const h = unit.ruin.high - unit.base
  const masonry = /^[abw]/.test(unit.id)
  const stone: Paint = [0.346, 0.264, 0.212, masonry ? 69 : 5]
  const metal: Paint = [0.183, 0.157, 0.141, masonry ? 64 : 0]
  const n = unit.masonry ? 15 : 11
  const foot: V[] = []
  const ring: V[] = [],
    crest: V[] = []
  const tip: V = [x + a * (random() - 0.5) * 0.42, h * 0.84, z + b * (random() - 0.5) * 0.49]
  const start = m.positions.length
  for (let i = 0; i < n; i++) {
    const t = ((i + random() * 0.43) * Math.PI * 2) / n
    const u = Math.sin(t),
      v = Math.cos(t)
    const s =
      (unit.masonry ? 0.94 + random() * 0.15 : 1.09 + random() * 0.49) /
      Math.max(Math.abs(u), Math.abs(v))
    if (unit.masonry) {
      const out = (1.04 + random() * 0.79 + unit.remnant * 0.16) / Math.max(Math.abs(u), Math.abs(v))
      foot.push([unit.x + unit.a * u * out, -0.27, unit.z + unit.b * v * out])
    }
    ring.push([x + a * u * s, unit.masonry ? 0.15 + random() * 0.43 : -0.25 - h * 0.06, z + b * v * s])
    crest.push([
      x + a * u * (0.52 + 0.54 * random()),
      h * (0.41 + random() * 0.68),
      z + b * v * (0.52 + 0.53 * random()),
    ])
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    if (unit.masonry) {
      const soot = shade(stone, 0.36 + random() * 0.81 + 0.47 * (1 - unit.remnant))
      m.face(soot, foot[i], foot[j], ring[j])
      m.face(shade(soot, 1.12), foot[i], ring[j], ring[i])
    }
    m.face(shade(stone, 0.45 + random() * 0.56), ring[i], ring[j], crest[j])
    m.face(shade(stone, 0.56 + random() * 0.51), ring[i], crest[j], crest[i])
    m.face(shade(stone, 0.81 + random() * 0.54), crest[i], crest[j], tip)
  }
  if (unit.masonry) {
    if (h > 1.82 && random() > 0.14) shell(unit, m, h, random, stone, metal)
    // Low fragments cross the margin of the foundation and break up
    // the outline from the air, with a few exposed slab ends.
    const n = Math.min(22, 4 + Math.floor(Math.sqrt(unit.a * unit.b) * 0.46))
    for (let i = 0; i < n; i++) {
      const t = random() * Math.PI * 2,
        d = 0.65 + random() * 0.61
      const cx = unit.x + unit.a * d * Math.cos(t),
        cz = unit.z + unit.b * d * Math.sin(t)
      const size = Math.min(11, Math.sqrt(unit.a * unit.b) * (0.052 + random() * 0.23))
      const high = Math.min(0.71, size * (0.14 + random() * 0.32))
      const x1 = Math.cos(t) * size,
        z1 = Math.sin(t) * size
      const a: V = [cx - x1, -0.24, cz - z1]
      const b: V = [cx + z1 * 0.46, -0.21, cz - x1 * 0.46]
      const c: V = [cx + x1, -0.32, cz + z1]
      const tip: V = [cx - z1 * 0.16, high, cz + x1 * 0.16]
      const grey = shade(i % 5 ? stone : metal, 0.48 + random() * 0.97)
      m.face(grey, a, b, tip)
      m.face(shade(grey, 0.64), b, c, tip)
      m.face(shade(grey, 1.19), c, a, tip)
    }
  }
  flights.push({ start, end: m.positions.length, x, y: 0, z, apex: 0, turn: 0, spin: 0, delay: 0.43 })
  const count = Math.floor(clamp(4 + Math.sqrt(a * b) * 0.73, 4, 19))
  for (let i = 0; i < count; i++) {
    const start = m.positions.length
    const angle = ((i + random() * 0.82) * Math.PI * 2) / count
    const d = unit.masonry ? 0.23 + random() * 0.734 : 0.49 + random() * 0.71
    const beam = i % 4 === 2
    const sx = x + a * d * Math.sin(angle),
      sz = z + b * d * Math.cos(angle)
    const size = clamp(
      Math.sqrt(a * b) * (0.307 + random() * 0.63),
      0.125,
      unit.masonry ? Math.max(1, Math.min(9.8, h * 0.85)) : 9.8,
    )
    const sy = h * (unit.masonry ? 0.73 - 0.59 * d : 0.93 - 0.64 * d) * (0.53 + 0.781 * random())
    const w = beam ? size * 0.13 : size * (0.49 + random() * 0.72)
    const thick = Math.min(h * 0.71, size * (0.084 + random() * 0.28))
    const length = Math.min(size * (beam ? 2.54 : 1.45), Math.min(a, b) * 1.84)
    const c = shade(beam ? metal : stone, 0.54 + random() * 1.083)
    m.place([sx, sy, sz], [(random() - 0.5) * 1.41, angle + random() * 1.9, random() - 0.5], () => {
      m.hull(
        c,
        [-thick, 0, 0, w, length],
        [
          thick,
          w * (random() - 0.5) * 0.42,
          length * (random() - 0.5) * 0.36,
          w * (0.52 + random() * 0.41),
          length * (0.49 + random() * 0.44),
        ],
      )
      if (beam) m.box(shade(metal, 0.64), 0, thick, 0.014, w * 1.9, thick * 0.152, length)
    })
    // Keep fallen beams anchored. No corner of a tilted slab should
    // hang in the walkable gap outside the surviving obstruction.
    if (unit.masonry) {
      for (let j = start; j < m.positions.length; j += 3) {
        const edge = Math.max(Math.abs(m.positions[j] - x) / a, Math.abs(m.positions[j + 2] - z) / b)
        const cap = 0.47 + h * smooth(clamp((1.14 - edge) * 3.1))
        m.positions[j + 1] = Math.min(cap, m.positions[j + 1])
      }
    }
    flights.push({
      start,
      end: m.positions.length,
      x: sx,
      y: sy,
      z: sz,
      apex: Math.min(52, unit.height * (0.17 + random() * 0.51)),
      turn: (random() - 0.5) * 6.1,
      spin: (random() - 0.5) * 7.8,
      delay: random() * 0.31,
    })
  }
  return flights
}

// Add gravel, twisted ties and the torn edges of floors only when the
// player is on the street. These never extend a solid into an opening.
function splinters(u: Rubble, m: Model) {
  const rng = rand(cellSeed(7387, Math.floor(u.center.x), Math.floor(u.center.z)))
  const q = u.ruin
  const h = q.high - u.base
  const count = clamp(17 + Math.sqrt(u.a * u.b) * 5.4, 19, 266)
  const core: Paint = [0.36, 0.298, 0.251, 5],
    rim: Paint = [0.531, 0.434, 0.372, 5]
  for (let i = 0; i < count; i++) {
    const a = Math.PI * 2 * rng(),
      d = 0.74 + rng() ** 1.46 * 1.82
    const x = q.x + Math.sin(a) * d * q.a,
      z = q.z + Math.cos(a) * d * q.b
    const y = Math.max(0, 1.19 - d) * h
    const size =
      Math.min(1.72, h, 0.23 + q.a * 0.204, 0.23 + q.b * 0.204) *
      (0.145 + rng() ** 2) *
      Math.min(1, 1.52 / d)
    const tone = shade(i % 5 === 2 ? iron : rng() < 0.66 ? core : rim, 0.46 + 0.93 * rng())
    if (i % 8 === 3 && d < 1.27 && size > 0.42) {
      // A ragged edge with a few bent lengths of reinforcing iron.
      const run = 1.3 + 1.7 * rng(),
        l = size * run
      m.place([x, y, z], [-0.39 - rng() * 0.46, a, rng() - 0.5], () => {
        m.hull(
          tone,
          [-size * 0.13, 0, 0, size * 1.81, l],
          [size * 0.12, 0.13 * size, 0.17 * size, size * 1.57, l * 0.93],
        )
        for (let j = 0; j < 4; j++) {
          const u = size * (-0.67 + j * 0.39)
          const p: V = [u, 0, -0.43 * l],
            b: V = [u, 0, -0.59 * l]
          m.rail(iron, p, b, size * 0.026, 4)
          m.rail(
            steel,
            b,
            [u + size * (rng() - 0.5) * 0.36, size * (rng() - 0.4), -(0.6 + 0.25 * rng()) * l],
            size * 0.024,
            4,
          )
        }
      })
    } else {
      m.place([x, y - 0.028, z], [0.83 * (rng() - 0.5), a + 1.74 * rng(), rng() - 0.54], () => {
        m.hull(
          tone,
          [-0.3 * size, 0, 0, size, 1.39 * size],
          [size * (0.07 + 0.47 * rng()), size * 0.16, -size * 0.13, size * (0.29 + 0.62 * rng()), size],
        )
      })
    }
  }
}

// All motion is written to the real mesh. The light and collision passes
// see a falling facade from the same frame as the camera. Each district
// has at most one additional draw for flying stone and resting rubble.
export class Breakup {
  private batches: Batch[] = []
  private pile?: { mesh: Mesh; rest: Float32Array; positions: Float32Array; slabs: Map<Rubble, Slab[]> }
  private level: number
  private scene: Scene
  private mat: Material
  private district: District
  private meshes: Mesh[]
  constructor(scene: Scene, mat: Material, district: District, level: number, meshes: Mesh[]) {
    this.scene = scene
    this.mat = mat
    this.district = district
    this.level = level
    this.meshes = meshes
  }
  private mount(m: Model, label: string, movable = true) {
    const mesh = m.mesh(this.scene, this.mat, label, movable)
    const site = this.district.site
    mesh.position.set(site.x, this.level, site.z)
    mesh.rotation.y = Math.atan2(-site.sin, site.cos)
    this.meshes.push(mesh)
    return mesh
  }
  add(model: Model, label: string) {
    if (!model.positions.length) return
    const mesh = this.mount(model, label)
    const b = batch(model, mesh)
    this.batches.push(b)
    for (const k of b.ranges.keys()) {
      const unit = this.district.units.get(k)
      if (unit && unit.health < 100) this.district.changed.add(unit)
    }
    return mesh
  }
  detach(mesh: Mesh) {
    const index = this.batches.findIndex((b) => b.mesh === mesh)
    if (index !== -1) this.batches.splice(index, 1)
    this.meshes.splice(this.meshes.indexOf(mesh), 1)
    mesh.dispose(true, false)
  }
  private stones() {
    const m = new Model(),
      slabs = new Map<Rubble, Slab[]>()
    for (const u of this.district.units.values()) {
      const first = m.positions.length
      for (const piece of u.pieces) slabs.set(piece, debris(piece, m))
      const rise = u.base - this.level
      if (rise) for (let i = first + 1; i < m.positions.length; i += 3) m.positions[i] += rise
    }
    const mesh = this.mount(m, 'fractured stone')
    const positions = mesh.getVerticesData('position') as Float32Array
    const rest = positions.slice()
    positions.fill(0)
    return { mesh, positions, rest, slabs }
  }
  private grit?: Mesh
  private close = new Set<Rubble>()
  private lastX = Infinity
  private lastZ = Infinity
  private scatter(eye: { x: number; z: number }) {
    if (!this.pile) return
    const { x, z } = eye
    if (!this.district.changed.size && Math.abs(x - this.lastX) < 28 && Math.abs(z - this.lastZ) < 28)
      return
    this.lastX = x
    this.lastZ = z
    const near = new Set<Rubble>()
    for (const u of this.district.units.values()) {
      if (u.fall < 0.89 || u.cause === 'worm') continue
      for (const piece of u.pieces) {
        if (piece.clearedAt !== Infinity) continue
        const r = 155 + Math.max(piece.a, piece.b)
        if ((piece.center.x - x) ** 2 + (piece.center.z - z) ** 2 < r * r) near.add(piece)
      }
    }
    if (near.size === this.close.size && [...near].every((k) => this.close.has(k))) return
    this.close = near
    if (this.grit) this.detach(this.grit)
    this.grit = undefined
    if (!near.size) return
    const m = new Model()
    for (const piece of near) {
      m.place([0, piece.base - this.level, 0], [0, 0, 0], () => splinters(piece, m))
    }
    this.grit = this.mount(m, 'split masonry', false)
  }
  refresh(eye?: { x: number; z: number }) {
    if (eye) this.scatter(eye)

    const { changed } = this.district
    if (!changed.size) return
    for (const b of this.batches) {
      let dirty = false
      for (const u of changed) {
        const ranges = b.ranges.get(u.part)
        if (!ranges) continue
        for (const span of ranges) this.move(b, span, u)
        if (u.fall === 1) b.ranges.delete(u.part)
        dirty = true
      }
      if (dirty && !b.ranges.size) {
        b.mesh.setEnabled(false)
        b.rest = b.paint = undefined
      } else if (dirty) {
        b.mesh.updateVerticesData('position', b.positions)
        b.mesh.updateVerticesData('color', b.colors)
      }
    }
    let dust = false
    for (const u of changed) {
      if (!u.cause || u.cause === 'worm') continue
      const { slabs, positions, rest } = (this.pile ??= this.stones())
      const f = u.fall
      const sill = u.base - this.level
      for (const piece of u.pieces) {
        for (const s of slabs.get(piece)!) {
          if (piece.cleared > 0) {
            const k = 1 - smooth(piece.cleared)
            for (let i = s.start; i < s.end; i += 3) {
              positions[i] = piece.x + (rest[i] - piece.x) * k
              positions[i + 1] =
                sill + (rest[i + 1] - sill) * k - piece.cleared * (piece.ruin.high - piece.base + 1)
              positions[i + 2] = piece.z + (rest[i + 2] - piece.z) * k
            }
            continue
          }
          const t = clamp((f - s.delay) / (1 - s.delay))
          if (t === 0) continue
          if (t === 1) {
            positions.set(rest.subarray(s.start, s.end), s.start)
            continue
          }
          const k = smooth(clamp(t * (s.apex === 0 ? 1.67 : 4.5)))
          const sx = Math.sin(s.turn * (1 - t)),
            cx = Math.cos(s.turn * (1 - t))
          const sy = Math.sin(s.spin * (1 - t)),
            cy = Math.cos(s.spin * (1 - t))
          const h = s.apex > 0 ? s.apex * (1 - t) * (1 + t * 2.45) : 0
          const radial = u.pieces.length > 1 ? 0.1 : 0.65
          const x = s.x + (u.x - s.x) * (1 - t) * radial
          const z = s.z + (u.z - s.z) * (1 - t) * radial
          for (let i = s.start; i < s.end; i += 3) {
            const a = rest[i] - s.x,
              b = rest[i + 1] - s.y - sill,
              c = rest[i + 2] - s.z
            const d = c * cx + b * sx
            positions[i] = x + k * (a * cy + d * sy)
            positions[i + 1] = sill + h + k * (s.y + b * cx - c * sx)
            positions[i + 2] = z + k * (d * cy - a * sy)
          }
        }
      }
      dust = true
    }
    if (dust && this.pile) this.pile.mesh.updateVerticesData('position', this.pile.positions)
    changed.clear()
  }
  private move(b: Batch, { start, end }: Range, u: Building) {
    const { positions: p, colors } = b
    if (u.fall === 1) {
      // Degenerate triangles on a partially standing block. A fully
      // ruined batch is retired without copying or uploading its skin.
      p.fill(0, start, end)
      return
    }
    const rest = (b.rest ??= p.slice())
    const paint = (b.paint ??= colors.slice())
    const t = u.fall
    const sink = u.cause === 'worm'
    const wear = (100 - u.health) * 0.01
    const soot = clamp(wear * 0.32 + t * 0.74)
    const lean = t * t * (sink ? 0.91 : u.cause === 'wave' ? 0.78 : 0.98)
    const drag = u.pull * smooth(clamp(t * 1.29))
    const sill = u.base - this.level
    const sn = Math.sin(lean),
      cs = Math.cos(lean)
    const drop = t * t * (1.4 * u.height + Math.hypot(u.a, u.b) * 0.94)
    const off = sink ? 1 - t * t * 0.85 : 1
    for (let i = start, c = (start / 3) * 4; i < end; i += 3, c += 4) {
      const y = rest[i + 1] - sill,
        x = rest[i] - u.x,
        z = rest[i + 2] - u.z
      // The base buckles first. Floor bands shear laterally and the
      // upper structure pitches out over the collapsing supports.
      const band = ((Math.floor(y / 4.8) * 71 + u.part * 97) % 23) / 23 - 0.5
      const split = band * t * t * Math.min(10, u.height * 0.32)
      const forward = (x * u.dx + z * u.dz) * off
      const drift = y * sn + forward * (cs - 1) + drag
      p[i] = u.x + x * off + drift * u.dx + split
      p[i + 1] = sill + y * cs - drop - sn * forward - t * t * y * (0.14 + 0.21 * band)
      p[i + 2] = u.z + z * off + drift * u.dz - split * 0.68
      const k = 1 - soot * (0.78 + 0.19 * band)
      colors[c] = paint[c] * k
      colors[c + 1] = paint[c + 1] * k
      colors[c + 2] = paint[c + 2] * k
      // Structure materials already pack an integer material and draw
      // range into alpha. Only damaged facades use the high bit and
      // fractional part, keeping other meshes and layouts untouched.
      const stock = paint[c + 3]
      const kind = stock % 16
      colors[c + 3] =
        kind === 0 || kind === 1 || kind === 5
          ? 128 + stock + wear * 0.5
          : u.health < 49 && kind === 3
            ? stock - 3
            : stock
    }
  }
}
