import { clamp, mix, smooth, type Basin } from '../geography.ts'
import { START } from '../cycle.ts'

// Travel the length of the spice deposit, lift from four hardpoints,
// return upwind and set down at the start of the next cut. No accumulated
// state: the same sky clock yields the same lift and load after a reload.
export const haulCycle = 196
export function operation(time: number, offset = 0) {
  const t = (((time - START + offset) % haulCycle) + haulCycle) % haulCycle
  const rise = (a: number, b: number) => smooth(clamp((t - a) / (b - a)))
  const inbound = rise(0, 64)
  const clampLine = rise(57, 75) - rise(151, 167)
  const airborne = rise(78, 102) - rise(127, 149)
  const home = rise(102, 127)
  const cut = rise(0, 68)
  const x = -53 + 106 * (cut - home)
  const elevation = 56 * airborne
  const carrierX = x - 114 * (1 - inbound) - 114 * rise(167, 196)
  const lock = rise(38, 68) - rise(156, 186)
  const clearance = mix(163, 58, lock)
  const separated = clearance - 10 - 29
  const cables = separated * clampLine
  const cutting = rise(0, 8) - rise(60, 68)
  return { t, x, elevation, carrierX, clearance, cables, cutting, clampLine }
}
// The return leg is in the air. Keep the ground imprint at its full
// extent until the wind levels it, even as the craft flies back upwind.
export function sweptBed(op: ReturnType<typeof operation>, disabledFor: number) {
  const settle = 1 - smooth(clamp(disabledFor / 109))
  return {
    travel: op.t < 78 ? op.x + 53 : 106,
    wake: (1 - smooth(clamp((op.t - 85) / 80))) * settle,
    landing: smooth(clamp((op.t - 147) / 3)) * settle,
  }
}

export function atBasin(site: Pick<Basin, 'x' | 'z' | 'cos' | 'sin'>, x: number, z: number) {
  return { x: site.x + site.cos * x - site.sin * z, z: site.z + site.sin * x + site.cos * z }
}

// Freeze the cut exactly where power was lost. A carried load falls
// out of the sling and the surviving pilot climbs clear. Rebuilding
// from the recorded second keeps a disabled machine where it fell.
export function disabledOperation(time: number, offset: number, truck: number, ship: number) {
  const lost = Math.min(truck, ship)
  const job = operation(Math.min(time, lost), offset)
  if (!Number.isFinite(lost)) return job
  const falling = Math.max(0, time - lost)
  const airborne = job.elevation
  const shipFloor = 17 + 19 * smooth(clamp((120 - Math.abs(job.x - job.carrierX)) / 36))
  const release = job.clearance + airborne
  const climb = (elapsed: number) => mix(release, 173, smooth(clamp(elapsed / 9)))
  job.elevation = Math.max(0, airborne - 4.9 * falling ** 2)
  job.cables *= 1 - smooth(clamp(falling / 1.45))
  job.cutting *= 1 - smooth(clamp(falling / 1.47))
  job.clearance =
    Math.max(shipFloor, climb(Math.min(falling, ship - lost)) - 4.9 * Math.max(0, time - ship) ** 2) -
    job.elevation
  return job
}
