import type { WormView } from '../worm.ts'
import { groundRise } from '../wake.ts'
import { atBasin, crawler, type operation } from './operation.ts'
import type { FieldSite } from './space.ts'
import type { Terrain } from '../terrain.ts'
import { clamp, smooth } from '../geography.ts'

type Ground = Pick<Terrain, 'sandWeight'>

export { groundRise }

const mouthWidth = 0.94,
  behind = 0.49,
  ahead = 0.08

// Test the actual span of the tracks and intake. A sinkhole is round,
// while a lateral bite is a short strip across the moving mouth.
function overlapsDeck(w: WormView, site: FieldSite, travel: number) {
  return overlapsFootprint(w, site, travel + crawler.centre, 0, crawler.halfLength, crawler.halfWidth)
}
export function overlapsFootprint(
  w: WormView,
  site: FieldSite,
  cx: number,
  cz: number,
  a: number,
  b: number,
) {
  const x = w.x - site.x,
    z = w.z - site.z
  const u = x * site.cos + z * site.sin - cx
  const v = z * site.cos - x * site.sin - cz
  const width = mouthWidth * w.r
  if (w.radial) return Math.hypot(Math.max(0, Math.abs(u) - a), Math.max(0, Math.abs(v) - b)) < width

  // Project the active strip from engulfing() onto the two axes of each box.
  const dx = w.dx * site.cos + w.dz * site.sin
  const dz = w.dz * site.cos - w.dx * site.sin
  const c = Math.abs(dx),
    s = Math.abs(dz)
  const back = (behind - ahead) * 0.5 * w.r,
    depth = (behind + ahead) * 0.5 * w.r
  return (
    Math.abs(u - back * dx) < a + depth * c + width * s &&
    Math.abs(v - back * dz) < b + depth * s + width * c &&
    Math.abs(u * dx + v * dz - back) < depth + a * c + b * s &&
    Math.abs(u * dz - v * dx) < width + a * s + b * c
  )
}

export function catchesHarvester(
  w: WormView,
  site: FieldSite,
  op: Pick<ReturnType<typeof operation>, 'x' | 'elevation'>,
) {
  return (
    w.bites &&
    w.r >= crawler.minRadius &&
    op.elevation <= crawler.clearance &&
    overlapsDeck(w, site, op.x)
  )
}

// Fit the rigid chassis to the average of its six track contacts. The
// hoist takes its load progressively as the crawler clears the ground.
export function chassis(
  site: FieldSite,
  x: number,
  elevation: number,
  age: number,
  waves: WormView[],
  ground: Ground,
) {
  const contact = 1 - smooth(clamp(elevation / 12))
  // Roll the cutter down first, leaving the rear bogies above the rim
  // as the lip folds over. An ambush follows the actual swallowing stroke
  // through the same checkpoint, even with a second worm passing nearby.
  const mouth =
    age >= 0
      ? waves.find(
          (w) =>
            w.radial &&
            w.elapsed >= 0 &&
            w.elapsed >= age - 1 &&
            w.stroke < 1.25 &&
            w.r >= crawler.minRadius &&
            overlapsDeck(w, site, x),
        )
      : undefined
  const sink = mouth ? clamp(mouth.stroke / 1.23) : smooth(clamp(age / 1.48))
  const pitchDown = mouth ? smooth(clamp((sink - 0.02) / 0.82)) : sink
  let height = 0,
    roll = 0,
    pitch = 0
  if (waves.length && contact > 0 && sink < 1) {
    for (const a of [-1, 0, 1])
      for (const b of [-1, 1]) {
        const p = atBasin(site, x + a * 34 - 5, b * 15.5)
        const shift = groundRise(waves, ground, p.x, p.z) * contact
        height += shift / 6
        roll += (shift * a) / 136
        pitch -= (shift * b) / 93
      }
  }
  return {
    height: height - (mouth ? 104 * sink * sink : 85 * sink),
    roll: Math.atan(roll) - pitchDown * (mouth ? 0.94 : 0.61),
    pitch: Math.atan(pitch) + pitchDown * 0.22,
    hidden: sink === 1,
  }
}

export function engulfing(w: WormView, x: number, z: number, radius = 0) {
  if (!w.bites) return false
  const dx = x - w.x,
    dz = z - w.z
  const reach = mouthWidth * w.r + radius
  if (w.radial) return Math.hypot(dx, dz) < reach
  const forward = dx * w.dx + dz * w.dz
  return (
    forward >= -behind * w.r - radius &&
    forward <= ahead * w.r + radius &&
    Math.abs(dx * w.dz - dz * w.dx) < reach
  )
}

// Move across the track before the head arrives. For a buried strike
// run directly away from the fixed centre of the sinking bed.
export function escape(waves: WormView[], x: number, z: number) {
  let risk = 0
  let exit
  for (const w of waves) {
    const dx = x - w.x,
      dz = z - w.z
    if (w.fade < 0.22 || w.speed <= 0) continue
    const d = Math.hypot(dx, dz)
    if (d > w.r * 1.5 + w.speed * 6) continue
    const across = dx * w.dz - dz * w.dx
    const along = dx * w.dx + dz * w.dz
    if (
      w.radial
        ? w.stroke > 1.25 || d > 1.3 * w.r + 8
        : along < -0.4 * w.r || Math.abs(across) > w.r * 1.33 + 12
    )
      continue
    const score = w.r / (d + 1)
    if (score <= risk) continue
    risk = score
    const sign = across < 0 ? -1 : 1
    exit = w.radial
      ? { x: x + (dx || 0.01) * 10, z: z + dz * 10 }
      : { x: x + 100 * sign * w.dz, z: z - 100 * sign * w.dx }
  }
  return exit
}
