import type { Direction } from './cycle.ts'
import type { Journey } from './journey.ts'
import { biteScale, type WormView } from './worm.ts'
import { clamp, cellSeed, rand, noiseSeed } from './geography.ts'
import { arrival, scarOf } from './strikes.ts'
import { overlapsFootprint } from './works/disturbance.ts'
import { atBasin } from './works/operation.ts'
import type { FieldSite, Block } from './works/space.ts'

// Neighbouring city blocks share construction, so a district can leave
// a tall spine of masonry while a nearby street is reduced to dust.
const fabric = noiseSeed(7583)
export type Force = 'launcher' | 'cutter' | 'lasgun' | 'crash' | 'maula'
export type DamageReport = {
  hits: number
  lost: number
  debris?: { at: Direction; size: number; duration: number; airframe: boolean }[]
}
export type HitStructure = (p: Direction, weapon: Force, beam?: Set<string>) => DamageReport
type Point = Pick<Direction, 'x' | 'z'>
export type Cause = 'worm' | 'impact' | 'wave'

// A palace can be wider than a whole ward. Split its collapsed mass
// into the same sized fields of rubble as the neighbouring streets.
// Movement, cover tests and the renderer use these exact footprints.
export type Rubble = {
  x: number
  z: number
  a: number
  b: number
  height: number
  base: number
  id: string
  center: Point
  masonry: boolean
  remnant: number
  ruin: Block
  cleared: number
  clearedAt: number
}
function fragments(u: Building, site: FieldSite, j: Journey) {
  const out: Rubble[] = []
  const suspended = !!u.blocks[0].bearings
  const masonry = /^[abw]/.test(u.id) && !suspended && Math.min(u.a, u.b) > 3
  const large = masonry && u.a * u.b > 1640
  const cols = large ? Math.ceil(u.a / 29) : 1,
    rows = large ? Math.ceil(u.b / 29) : 1
  const a = u.a / cols,
    b = u.b / rows
  const base = u.base,
    height = u.height
  for (let i = 0; i < cols; i++)
    for (let k = 0; k < rows; k++) {
      const x = u.x + (i * 2 + 1 - cols) * a
      const z = u.z + (k * 2 + 1 - rows) * b
      const center = atBasin(site, x, z)
      const random = rand(cellSeed(361 + u.part, Math.floor(center.x), Math.floor(center.z)))
      const remnant = masonry
        ? clamp(0.56 + 0.57 * fabric(center.x * 0.0046, center.z * 0.0046) + 0.63 * (random() - 0.5))
        : 0
      // Suspended spans have no footing underneath the centre of the road.
      const ridge = masonry
        ? Math.min(height * 0.413, Math.min(a, b) * 0.85, 34) * (0.17 + 0.89 * remnant)
        : Math.min(height * 0.169, Math.min(a, b) * 0.326, suspended ? 0.46 : 11.5) *
          (0.57 + random() * 0.52)
      // An intact alley must stay passable even if the remaining walls
      // are much taller on one side of the lot than the other.
      const w = masonry ? 0.21 + 0.32 * random() + 0.21 * remnant : 0.27 + 0.196 * random()
      const d = masonry ? 0.21 + 0.32 * random() + 0.21 * remnant : 0.27 + 0.196 * random()
      const ruin = {
        x: x + (random() - 0.5) * a * (masonry ? 1.73 * (1 - w) : 0.29),
        z: z + (random() - 0.5) * b * (masonry ? 1.73 * (1 - d) : 0.29),
        a: a * w,
        b: b * d,
        low: base - 2,
        high: base + ridge,
      }
      const id = large ? u.id + '.' + out.length : u.id
      const gone = j.damage?.[id] === 101
      out.push({
        x,
        z,
        a,
        b,
        ruin,
        center,
        base,
        height,
        id,
        masonry,
        remnant,
        cleared: gone ? 1 : 0,
        clearedAt: gone ? -Infinity : Infinity,
      })
    }
  return out
}

function distanceTo(q: Block, x: number, y: number, z: number) {
  const dx = Math.max(0, Math.abs(x - q.x) - q.a)
  const dz = Math.max(0, Math.abs(z - q.z) - q.b)
  const dy = Math.max(0, y - q.high, q.low - y)
  if (q.round) return Math.hypot(dy, Math.max(0, Math.hypot(x - q.x, z - q.z) - q.a))
  return Math.sqrt(dx * dx + dz * dz + dy * dy)
}

// Render batches can span kilometres. Group the actual load-bearing
// boxes instead. Each group has a stable identifier in its own district.
export class Building {
  id: string
  part: number
  blocks: Block[]
  x: number
  z: number
  a: number
  b: number
  height: number
  base: number
  pieces: Rubble[]
  cover: Block[]
  center: Point
  health: number
  cause?: Cause
  start = Infinity
  duration: number
  fall = 0
  strength: number
  pull = 0
  dx = 0
  dz = 0
  constructor(prefix: string, part: number, site: FieldSite, boxes: Block[], level: number, j: Journey) {
    this.part = part
    this.id = prefix + '.' + part
    this.blocks = boxes
    let left = Infinity,
      right = -Infinity,
      top = level,
      back = Infinity,
      front = -Infinity
    for (const q of boxes) {
      left = Math.min(left, q.x - q.a)
      right = Math.max(right, q.x + q.a)
      back = Math.min(back, q.z - q.b)
      front = Math.max(front, q.z + q.b)
      top = Math.max(top, q.high)
    }
    this.x = (right + left) * 0.5
    this.z = (back + front) * 0.5
    this.center = atBasin(site, this.x, this.z)
    this.a = (right - left) * 0.5
    this.b = (front - back) * 0.5
    // Portal arches sit on a rising ramp. Their debris and resistance
    // must use the local sill, even in one mesh covering a whole vault.
    level += boxes[0].sill ?? 0
    this.height = Math.max(1, top - level)
    this.base = level
    this.pieces = fragments(this, site, j)
    this.cover = this.pieces
      .filter((p) => p.cleared === 0 && p.ruin.high > level + 0.83)
      .map((p) => p.ruin)
    const raised = Math.sqrt(this.height)
    const span = Math.sqrt(this.a * this.b)
    this.duration = clamp(0.38 + raised * 0.128, 0.56, 2.85)
    // A rocket can drop a light pylon. Towers take several hits and
    // monumental keeps can weather more than a single sweep of the beam.
    this.strength = clamp(0.27 + 0.039 * this.height + 0.026 * span, 0.42, 12)
    const old = j.damage?.[this.id] ?? 0
    this.health = Math.max(0, 100 - old)
    if (old >= 100) {
      this.cause = old === 101 ? 'worm' : 'impact'
      this.start = -Infinity
      this.fall = 1
    }
  }
  // The visual front, its flash on facades and the first movement of
  // a structure use the same crossing time, including streamed-in lots.
  collapse(from: Point, site: FieldSite, reason: Cause, at: number) {
    if (this.cause) return
    this.health = 0
    this.cause = reason
    if (reason === 'impact') this.duration *= 1.52
    this.start = at
    const side = reason === 'worm' ? -1 : 1
    const x = (this.center.x - from.x) * side,
      z = (this.center.z - from.z) * side
    const length = Math.sqrt(x * x + z * z) || 1
    this.dx = (x * site.cos + z * site.sin) / length
    this.dz = (z * site.cos - x * site.sin) / length
  }
  get rubble() {
    return this.fall === 1 && this.cause !== 'worm' && this.cover.length > 0
  }
  distance(x: number, y: number, z: number) {
    let d = Infinity
    for (const q of this.blocks) d = Math.min(d, distanceTo(q, x, y, z))
    return d
  }
}

export class District {
  readonly units = new Map<number, Building>()
  readonly site: FieldSite
  private j: Journey
  private blast?: Point
  private scheduled: { at: number; building: Building }[] = []
  private spans: { span: Building; piers: Building[] }[] = []
  private moving = new Set<Building>()
  private clearing = new Map<Rubble, Building>()
  readonly changed = new Set<Building>()
  readonly boxes: Block[] = []
  constructor(prefix: string, site: FieldSite, boxes: Block[], level: number, j: Journey) {
    this.site = site
    this.j = j
    const groups = new Map<number, Block[]>()
    for (const box of boxes) {
      const n = box.part ?? 0
      let group = groups.get(n)
      if (!group) groups.set(n, (group = []))
      group.push(box)
    }
    for (const [part, group] of groups) {
      const unit = new Building(prefix, part, site, group, level, j)
      this.units.set(part, unit)
      if (unit.health < 100) this.changed.add(unit)
    }
    for (const span of this.units.values()) {
      const bearings = span.blocks[0].bearings
      if (bearings) this.spans.push({ span, piers: bearings.map((id) => this.units.get(id)!) })
    }
    this.rebuild()
  }
  // Apply accepted damage to a streamed-in lot. Never use a client-side
  // collision test to infer which buildings another player knocked down.
  sync(time: number) {
    const damage = this.j.damage
    if (!damage) return
    for (const unit of this.units.values()) {
      const amount = damage[unit.id] ?? 0
      if (amount > 100 - unit.health && !unit.cause) {
        unit.health = Math.max(0, 100 - amount)
        this.changed.add(unit)
        if (!unit.health) {
          unit.collapse(this.site, this.site, amount > 100 ? 'worm' : 'impact', time)
          this.moving.add(unit)
        }
      }
      if (!unit.cause || unit.cause === 'worm') continue
      for (const piece of unit.pieces)
        if (piece.clearedAt === Infinity && damage[piece.id] === 101) this.clear(unit, piece, time)
    }
  }
  private rebuild() {
    this.boxes.length = 0
    for (const unit of this.units.values()) {
      if (unit.fall < 0.57) this.boxes.push(...unit.blocks)
      else if (unit.cause !== 'worm') this.boxes.push(...unit.cover)
    }
  }
  // The district and its close-up detail mesh consume the same changes.
  // A finished ruin has no moving parts and requires no per-frame scan.
  step(time: number, blast?: Point, age = Infinity) {
    if (blast !== this.blast) {
      this.blast = blast
      this.scheduled.length = 0
      if (blast) {
        for (const building of this.units.values()) {
          if (building.cause) continue
          const { x, z } = building.center
          const d = Math.hypot(x - blast.x, z - blast.z)
          if (d > scarOf(this.j)) continue
          const at = arrival(d)
          if (at !== Infinity) this.scheduled.push({ at, building })
        }
        this.scheduled.sort((a, b) => b.at - a.at)
      }
    }
    if (blast)
      while (this.scheduled.length && this.scheduled.at(-1)!.at <= age) {
        const { at, building } = this.scheduled.pop()!
        building.collapse(blast, this.site, 'wave', time - (age - at))
        this.moving.add(building)
      }
    // Lintels and pipe bridges pitch toward the failed support. Recover
    // this dependency from the footing on load, too, without saving a
    // second damage record or penalising unrelated parcels.
    for (const { span, piers } of this.spans) {
      if (span.cause) continue
      for (const pier of piers) {
        const start = pier.start + 0.21
        if (time < start) continue
        span.collapse(pier.center, this.site, 'impact', start)
        span.dx *= -1
        span.dz *= -1
        this.moving.add(span)
        break
      }
    }
    let rebuild = false
    for (const [piece, unit] of this.clearing) {
      const t = clamp((time - piece.clearedAt) / 0.56)
      if (piece.cleared < 0.44 && t >= 0.44) {
        unit.cover = unit.cover.filter((q) => q !== piece.ruin)
        rebuild = true
      }
      piece.cleared = t
      this.changed.add(unit)
      if (t === 1) this.clearing.delete(piece)
    }
    for (const unit of this.moving) {
      const t = clamp((time - unit.start) / unit.duration)
      if (unit.fall < 0.57 && t >= 0.57) rebuild = true
      if (t !== unit.fall) this.changed.add(unit)
      unit.fall = t
      if (t === 1) this.moving.delete(unit)
    }
    if (rebuild) this.rebuild()
  }
  // A large foundation can leave dozens of independent piles. Clearing
  // a path through one corner must leave the far side providing cover.
  private clear(unit: Building, piece: Rubble, time: number) {
    ;(this.j.damage ??= {})[piece.id] = 101
    piece.clearedAt = time
    this.clearing.set(piece, unit)
  }
  private weaken(unit: Building, force: number, from: Point, time: number, worm = false) {
    const damage = Math.min(
      100,
      100 - unit.health + Math.max(1, Math.round((force * 100) / unit.strength)),
    )
    ;(this.j.damage ??= {})[unit.id] = worm ? 101 : damage
    unit.health = 100 - damage
    this.changed.add(unit)
    if (damage < 100) return false
    unit.collapse(from, this.site, worm ? 'worm' : 'impact', time)
    this.moving.add(unit)
    return true
  }
  impact(point: Direction, weapon: Force, time: number, result: DamageReport, beam?: Set<string>) {
    const dx = point.x - this.site.x,
      dz = point.z - this.site.z
    const x = dx * this.site.cos + dz * this.site.sin,
      z = dz * this.site.cos - dx * this.site.sin
    const radius = weapon === 'launcher' ? 14 : weapon === 'crash' ? 32 : 0
    const power =
      weapon === 'maula'
        ? 0.034
        : weapon === 'cutter'
          ? 2.45
          : weapon === 'lasgun'
            ? 0.155
            : weapon === 'launcher'
              ? 1.64
              : 3.38
    const forceAt = (d: number) => (d <= 0.055 ? power : d >= radius ? 0 : power * (1 - d / radius) ** 2)
    for (const unit of this.units.values()) {
      if (beam?.has(unit.id)) continue
      if (unit.cause && (!unit.rubble || (radius === 0 && weapon !== 'cutter'))) continue
      if (weapon === 'maula' && unit.height > 8) continue
      if (Math.abs(x - unit.x) > unit.a + radius + 0.06 || Math.abs(z - unit.z) > unit.b + radius + 0.06)
        continue
      if (unit.cause) {
        for (const piece of unit.pieces) {
          if (piece.clearedAt !== Infinity || !unit.cover.includes(piece.ruin) || beam?.has(piece.id))
            continue
          const d = distanceTo(piece.ruin, x, point.y, z)
          if (forceAt(d) < 0.67) continue
          this.clear(unit, piece, time)
          beam?.add(piece.id)
          result.hits++
          result.lost++
          ;(result.debris ??= []).push({
            at: { ...atBasin(this.site, piece.ruin.x, piece.ruin.z), y: piece.base },
            size: clamp(
              1.45 * Math.sqrt(piece.ruin.a * piece.ruin.b) + (piece.ruin.high - piece.base),
              2.8,
              48,
            ),
            duration: 0.56,
            airframe: false,
          })
        }
        continue
      }
      const force = forceAt(unit.distance(x, point.y, z))
      if (!force) continue
      beam?.add(unit.id)
      result.hits++
      if (this.weaken(unit, force, point, time)) {
        result.lost++
        const size = clamp(1.65 * Math.sqrt(unit.a * unit.b) + unit.height * 0.46, 2.8, 117)
        const at = { ...unit.center, y: unit.base }
        ;(result.debris ??= []).push({
          at,
          size,
          duration: unit.duration,
          airframe: unit.id.startsWith('dock'),
        })
      }
    }
  }
  bite(w: WormView, time: number) {
    if (!w.bites) return false
    let changed = false
    for (const unit of this.units.values()) {
      if (unit.cause) {
        if (!unit.rubble) continue
        for (const piece of unit.pieces) {
          const q = piece.ruin
          if (
            piece.clearedAt !== Infinity ||
            !unit.cover.includes(q) ||
            !overlapsFootprint(w, this.site, q.x, q.z, q.a, q.b)
          )
            continue
          this.clear(unit, piece, time)
          changed = true
        }
        continue
      }
      if (!overlapsFootprint(w, this.site, unit.x, unit.z, unit.a, unit.b)) continue
      if (!unit.blocks.some((b) => overlapsFootprint(w, this.site, b.x, b.z, b.a, b.b))) continue
      this.weaken(unit, Infinity, w, time, true)
      const reach = Math.hypot(unit.center.x - w.x, unit.center.z - w.z)
      // Only the contact end of a long building is caught initially.
      // A rising mouth pulls the base inward on the same stroke as the
      // crawler. A passing mouth shears the support off much faster.
      if (w.radial) {
        unit.duration = Math.max(0.43, (1.09 - w.stroke) * biteScale(w.r))
        unit.pull = Math.min(reach * 0.91, w.r)
      } else {
        unit.duration = clamp((w.r * 0.56 + 12) / Math.max(w.speed, 1), 0.44, 1.56)
        unit.pull = Math.min(reach * 0.72, w.r * 0.39)
      }
      changed = true
    }
    return changed
  }
}
