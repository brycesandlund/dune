import type { Direction } from '../cycle.ts'
import type { Basin } from '../geography.ts'
import { atBasin } from './operation.ts'

// Solids stay in a site's local coordinates. Movement, sun exposure, and
// projectiles see the very same openings between legs and under gantries.
export interface Block {
  x: number
  z: number
  a: number
  b: number
  low: number
  high: number
  // A vertical drum uses a as its radius (a === b).
  round?: boolean
  // An access platform carries its ladder on the outward Z edge.
  ladder?: { side: number; height: number }
  part?: number
  sill?: number
  bearings?: number[]
}
export type FieldSite = Pick<Basin, 'x' | 'z' | 'cos' | 'sin'>
export interface Structure {
  site: FieldSite
  boxes: Block[]
  reach: number
}
export function foundation(level: number) {
  const boxes: Block[] = []
  let unit = 0
  function section(model: { section: (n: number) => void } | null, id = unit + 1) {
    unit = id
    model?.section(id)
    return unit
  }
  const solid = (
    x: number,
    z: number,
    width: number,
    depth: number,
    top: number,
    bottom = -3,
    sill?: number,
  ) => {
    const block: Block = {
      x,
      z,
      a: width * 0.5,
      b: depth * 0.5,
      part: unit,
      sill,
      low: level + bottom,
      high: level + top,
    }
    boxes.push(block)
    return block
  }
  return { solid, boxes, section }
}

// A save can put a player inside a former decoration, or a sliding
// contact can push them back into its neighbour. Find the nearest clear
// side of the entire connected row, leaving real gaps between rows open.
function escapeRow(x: number, z: number, y: number, radius: number, boxes: Block[]) {
  let left = x,
    right = x,
    back = z,
    front = z
  let changed
  do {
    changed = false
    for (const q of boxes) {
      if (y + 1.8 < q.low || y > q.high) continue
      const r = q.a + radius
      const dx = q.round ? Math.sqrt(Math.max(0, r * r - (z - q.z) ** 2)) : r
      const dz = q.round ? Math.sqrt(Math.max(0, r * r - (x - q.x) ** 2)) : q.b + radius
      const x0 = q.x - dx,
        x1 = q.x + dx
      const z0 = q.z - dz,
        z1 = q.z + dz
      if (
        (q.round ? dx > 0 : z0 < z && z < z1) &&
        x0 < right &&
        x1 > left &&
        (x0 < left || x1 > right)
      ) {
        left = Math.min(left, x0)
        right = Math.max(right, x1)
        changed = true
      }
      if (
        (q.round ? dz > 0 : x0 < x && x < x1) &&
        z0 < front &&
        z1 > back &&
        (z0 < back || z1 > front)
      ) {
        back = Math.min(back, z0)
        front = Math.max(front, z1)
        changed = true
      }
    }
  } while (changed)
  const outX = x - left < right - x ? left : right
  const outZ = z - back < front - z ? back : front
  return Math.abs(outX - x) < Math.abs(outZ - z) ? { x: outX, z } : { x, z: outZ }
}

export function resolve(p: Direction, { site, boxes, reach }: Structure, radius = 0.38) {
  const a = p.x - site.x,
    b = p.z - site.z
  if (Math.abs(a) > reach || Math.abs(b) > reach) return false
  let x = a * site.cos + b * site.sin,
    z = b * site.cos - a * site.sin,
    hit = false
  for (const box of boxes) {
    if (p.y + 1.8 < box.low || p.y > box.high) continue
    const dx = x - box.x,
      dz = z - box.z
    const overlapX = box.a + radius - Math.abs(dx),
      overlapZ = box.b + radius - Math.abs(dz)
    if (overlapX <= 1e-8 || overlapZ <= 1e-8) continue
    if (box.round) {
      const length = Math.hypot(dx, dz)
      if (length >= box.a + radius - 1e-8) continue
      x = box.x + (box.a + radius) * (length ? dx / length : 1)
      z = box.z + (box.a + radius) * (length ? dz / length : 0)
    } else if (overlapX < overlapZ) x += Math.sign(dx || 1) * overlapX
    else z += Math.sign(dz || 1) * overlapZ
    hit = true
  }
  if (hit) {
    if (
      boxes.some(
        (q) =>
          p.y + 1.8 >= q.low &&
          p.y <= q.high &&
          Math.abs(x - q.x) < q.a + radius - 1e-8 &&
          Math.abs(z - q.z) < q.b + radius - 1e-8 &&
          (!q.round || Math.hypot(x - q.x, z - q.z) < q.a + radius - 1e-8),
      )
    ) {
      const out = escapeRow(x, z, p.y, radius, boxes)
      x = out.x
      z = out.z
    }
    Object.assign(p, atBasin(site, x, z))
  }
  return hit
}
export function obstruction(
  p: Direction,
  v: Direction,
  range: number,
  { site, boxes, reach }: Structure,
) {
  const a = p.x - site.x,
    b = p.z - site.z
  if (Math.abs(a) > reach + range || Math.abs(b) > reach + range) return range
  const x = a * site.cos + b * site.sin,
    z = b * site.cos - a * site.sin
  const ix = 1 / (v.x * site.cos + v.z * site.sin || 1e-10)
  const iz = 1 / (v.z * site.cos - v.x * site.sin || 1e-10)
  const iy = 1 / (v.y || 1e-10)
  for (const box of boxes) {
    const dx = box.x - x,
      dz = box.z - z
    const near = Math.max(
      0.001,
      (dx - Math.sign(ix) * box.a) * ix,
      (dz - Math.sign(iz) * box.b) * iz,
      ((iy > 0 ? box.low : box.high) - p.y) * iy,
    )
    if (near >= range) continue
    const far = Math.min(
      (dx + Math.sign(ix) * box.a) * ix,
      (dz + Math.sign(iz) * box.b) * iz,
      ((iy < 0 ? box.low : box.high) - p.y) * iy,
    )
    if (near >= far) continue
    if (box.round) {
      // Clip the broad-phase segment to the circular wall. Vertical
      // shots through the cap have no horizontal component.
      const vx = v.x * site.cos + v.z * site.sin,
        vz = v.z * site.cos - v.x * site.sin
      const d2 = vx * vx + vz * vz
      const c = dx * dx + dz * dz - box.a * box.a
      if (d2 < 1e-16) {
        if (c <= 0) range = near
        continue
      }
      const dot = dx * vx + dz * vz
      const det = dot * dot - d2 * c
      if (det <= 0) continue
      const root = Math.sqrt(det)
      const enter = Math.max(near, (dot - root) / d2)
      if (enter < Math.min(far, (dot + root) / d2, range)) range = enter
    } else range = near
  }
  return range
}
