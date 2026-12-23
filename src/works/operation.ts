import { clamp, mix, smooth, type Basin } from '../geography.ts'
import { START } from '../cycle.ts'

// Travel the length of the spice deposit, lift from four hardpoints,
// return upwind and set down at the start of the next cut. No accumulated
// state: the same sky clock yields the same lift and load after a reload.
export const haulCycle = 280
export const cutLength = 106
export const cutEnds = 98
export const pickup = 112
export const extractionLead = 15
// The same 176 m worm reaches the end of the cut in either preview.
// One arrives during the last metres of travel, one just after lift-off.
export const pickupVisit = (rescued: boolean) =>
  START + (rescued ? pickup + 25 : cutEnds - 3) - extractionLead
export function operation(time: number, offset = 0) {
  const phase = time - START + offset
  const cycle = Math.floor(phase / haulCycle)
  const t = phase - cycle * haulCycle
  const rise = (a: number, b: number) => smooth(clamp((t - a) / (b - a)))
  const inbound = rise(0, 92)
  const clampLine = rise(82, 108) - rise(216, 239)
  const airborne = rise(pickup, 146) - rise(182, 213)
  const home = rise(146, 182)
  const cut = rise(0, cutEnds)
  // Drive the shoes and the intake off distance on the ground. Keep
  // their phase through the airlift, set-down and the next cut.
  const drive = cutLength * (cycle + cut)
  const x = cutLength * (cut - home - 0.5)
  const elevation = 56 * airborne
  const carrierX = x - 114 * (1 - inbound) - 114 * rise(239, haulCycle)
  const lock = rise(55, cutEnds) - rise(223, 266)
  const clearance = mix(163, 58, lock)
  const separated = clearance - 10 - 29
  const cables = separated * clampLine
  const cutting = rise(0, 11) - rise(cutEnds - 11, cutEnds)
  return { t, x, drive, elevation, carrierX, clearance, cables, cutting, clampLine }
}
// The return leg is in the air. Keep the ground imprint at its full
// extent until the wind levels it, even as the craft flies back upwind.
export function sweptBed(op: ReturnType<typeof operation>, disabledFor: number) {
  const settle = 1 - smooth(clamp(disabledFor / 109))
  return {
    travel: op.t < pickup ? op.x + cutLength / 2 : cutLength,
    wake: (1 - smooth(clamp((op.t - 122) / 114))) * settle,
    landing: smooth(clamp((op.t - 210) / 4)) * settle,
  }
}

export function atBasin(site: Pick<Basin, 'x' | 'z' | 'cos' | 'sin'>, x: number, z: number) {
  return { x: site.x + site.cos * x - site.sin * z, z: site.z + site.sin * x + site.cos * z }
}

// Extents of the six tracks and the intake in metres, relative to the
// deck pivot. The thumper and both kinds of bite use the same footprint.
export const crawler = { centre: 3, halfLength: 56.7, halfWidth: 20, clearance: 10, minRadius: 24 }

type Machine = {
  site: Pick<Basin, 'x' | 'z' | 'cos' | 'sin'>
  offset: number
  stopped: boolean
  grounded: boolean
}

type Point = { x: number; z: number }
function cutterAt(site: Machine['site'], time: number, offset: number, t: number) {
  // Stay on the sand under the load if the carry-all wins the race.
  const nextLift = t >= 182 ? haulCycle + pickup : pickup
  return (seconds: number) => {
    const lead = clamp(seconds, 0, Math.max(0, nextLift - t))
    return atBasin(site, operation(time + lead, offset).x + crawler.centre, 0)
  }
}

// The running cutter drowns out footsteps across its basin. Parked,
// lifted or wrecked machines are quiet, even if a crew is still there.
export function cuttingSignal(machines: readonly Machine[], p: Point, time: number) {
  let best = 0,
    signal: ReturnType<typeof cutterAt> | undefined
  for (const { site, offset, stopped, grounded } of machines) {
    if (stopped || grounded) continue
    const job = operation(time, offset)
    if (job.cutting <= 0) continue
    const pos = atBasin(site, job.x + crawler.centre, 0)
    const strength = job.cutting - (Math.hypot(pos.x - p.x, pos.z - p.z) / 640) ** 2
    if (strength <= best) continue
    signal = cutterAt(site, time, offset, job.t)
    best = strength
  }
  return signal
}

// A heading across a working crawler can carry a worm past the stake.
// Aim in plan view so looking up at the deck or down at the tracks works.
export function thumperTarget(
  machines: readonly Machine[],
  p: { x: number; z: number; yaw: number },
  time: number,
) {
  const dx = Math.sin(p.yaw),
    dz = Math.cos(p.yaw)
  let target: { range: number; at: (seconds: number) => { x: number; z: number } } | undefined
  for (const { site, offset, stopped, grounded } of machines) {
    if (stopped || grounded) continue
    const job = operation(time, offset)
    if (job.elevation > crawler.clearance) continue
    const centre = atBasin(site, job.x + crawler.centre, 0)
    const x = centre.x - p.x,
      z = centre.z - p.z
    const range = Math.hypot(x, z)
    if (range > 450 || x * dx + z * dz <= 0 || (target && range >= target.range)) continue
    const halfSpan =
      crawler.halfLength * Math.abs(site.cos * dz - site.sin * dx) +
      crawler.halfWidth * Math.abs(site.sin * dz + site.cos * dx)
    // Allow a player to lead the tracks by sight. Test the entire
    // remaining cut in the signed cross-track direction, not just the current hull.
    const cross = x * dz - z * dx
    const end = cross + (cutLength / 2 - job.x) * (site.cos * dz - site.sin * dx)
    if (Math.min(cross, end) > halfSpan || Math.max(cross, end) < -halfSpan) continue
    target = { range, at: cutterAt(site, time, offset, job.t) }
  }
  return target
}

// Freeze the cut exactly where power was lost. A carried load falls
// out of the sling and the surviving pilot climbs clear. Rebuilding
// from the recorded second keeps a disabled machine where it fell.
export function disabledOperation(
  time: number,
  offset: number,
  truck: number,
  ship: number,
  arrival = -Infinity,
  heavy = false,
) {
  const lost = Math.min(truck, ship)
  const sample = Math.min(time, lost)
  const job = operation(sample, offset)
  // A relief load descends into the return leg with its cables already
  // under tension. Damage freezes it at its real altitude, even in transit.
  if (sample < arrival + 36) job.elevation += 2630 * clamp(1 - (sample - arrival) / 36) ** 2
  if (heavy) {
    job.clearance += 25
    job.cables *= 1.18
  }
  if (!Number.isFinite(lost)) return job
  const falling = Math.max(0, time - lost)
  const airborne = job.elevation
  const shipFloor = 17 + 19 * smooth(clamp((120 - Math.abs(job.x - job.carrierX)) / 36))
  const release = job.clearance + airborne
  const climb = (elapsed: number) => mix(release, 173, smooth(clamp(elapsed / 15)))
  job.elevation = Math.max(0, airborne - 4.9 * falling ** 2)
  job.cables *= 1 - smooth(clamp(falling / 2.75))
  job.cutting *= 1 - smooth(clamp(falling / 2.4))
  job.clearance =
    Math.max(shipFloor, climb(Math.min(falling, ship - lost)) - 4.9 * Math.max(0, time - ship) ** 2) -
    job.elevation
  return job
}
