import type { Terrain } from '../terrain.ts'
import type { Hull } from '../combat.ts'
import { award, type Journey } from '../journey.ts'
import type { Worm, WormView } from '../worm.ts'
import { START } from '../cycle.ts'
import { cellSeed, clamp, smooth, type Basin } from '../geography.ts'
import { catchesHarvester, chassis } from './disturbance.ts'
import { atBasin, cutEnds, disabledOperation, haulCycle, operation, sweptBed } from './operation.ts'
import type { Block } from './space.ts'
const sides = [-1, 1]
export interface EngineSound {
  x: number
  y: number
  z: number
  cut: number
  site: Basin
  offset: number
  id: string
  carrierX: number
  carrierY: number
  carrierZ: number
  stopped: boolean
  grounded: boolean
  imprint: ReturnType<typeof sweptBed>
}

// Each distant crew is deterministic. The running auger is a lure,
// with a chance of calling a worm once per cut while the field is live.
export function cutting(
  terrain: Terrain,
  sounds: readonly EngineSound[],
  worm: Worm,
  time: number,
  dt: number,
) {
  for (const m of sounds) {
    if (m.stopped || m.grounded) continue
    const phase = time - START + m.offset
    const cycle = Math.floor(phase / haulCycle)
    const t = phase - cycle * haulCycle
    // Keep the emergency pickup possible on the longer cut. The
    // earliest wave arrives three seconds before the cutter stops.
    const call = cutEnds - 3 - 42
    if (t < call || t >= call + dt) continue
    const dice = Math.abs(cellSeed(terrain.seed + cycle, m.site.x, m.site.z))
    if (dice % 5 < 2)
      worm.extraction(terrain, atBasin(m.site, 53, 0), 42 + (dice % 52), 57 + (dice % 40))
  }
}

export function losses(j: Journey, id: string) {
  const when = (key: string) =>
    Number(j.marks.find((k) => k.startsWith(key + '@'))?.split('@')[1] ?? Infinity)
  const swallowed = when('swallowed/' + id)
  const lost = Math.min(when('wreck/' + id), swallowed)
  const crash = when('wreck/' + id.replace('crawler', 'carrier'))
  return { swallowed, lost, crash }
}

// The rendered hull may lag several physics steps. Evaluate the actual
// span and elevation at contact, even if the carry-all has begun lifting.
export function consumeHarvesters(
  j: Journey,
  time: number,
  sounds: readonly EngineSound[],
  waves: WormView[],
) {
  let struck = false
  for (const m of sounds) {
    const { swallowed, lost, crash } = losses(j, m.id)
    if (swallowed < Infinity) continue
    const op = disabledOperation(time, m.offset, lost, crash)
    if (!waves.some((w) => catchesHarvester(w, m.site, op))) continue
    award(j, 'swallowed/' + m.id + '@' + time.toFixed(3))
    struck = true
  }
  return struck
}

// One transform for the moving collision hulls, crew audio and render rig.
export function machinery(site: Basin, terrain: Terrain, j: Journey) {
  const boxes: Block[] = []
  const timeOffset = site.x === -173 ? 0 : Math.abs(cellSeed(terrain.seed, site.x, site.z)) % haulCycle
  const suffix = site.x === -173 ? '' : '/' + Math.round(site.x) + ',' + Math.round(site.z)
  const engine = {
    site,
    offset: timeOffset,
    id: 'crawler' + suffix,
    x: 0,
    y: 0,
    z: 0,
    cut: 0,
    carrierX: 0,
    carrierY: 0,
    carrierZ: 0,
    stopped: false,
    grounded: false,
    imprint: sweptBed(operation(START), 0),
  }
  for (const s of sides)
    for (const k of [-38, -5, 28]) boxes.push({ x: k, z: 15.5 * s, a: 15.7, b: 4.73, low: 0, high: 11 })
  boxes.push({ x: 53, z: 0, a: 6.7, b: 19.9, low: 0, high: 14 })
  boxes.push({ x: 0, z: 0, a: 52, b: 17, low: 10, high: 24 })
  const truck: Hull = {
    id: engine.id,
    title: 'Harvester',
    site,
    boxes: [...boxes],
    time: 0,
    strength: 4.7,
    reach: 220,
  }
  const core = { x: 0, z: 0, a: 56, b: 27, low: 0, high: 0 }
  const wings = sides.map((s) => ({ ...core, a: 67, b: 27, z: 59 * s }))
  const aircraft: Hull = {
    id: 'carrier' + suffix,
    title: 'Carry-all',
    site,
    boxes: [core, ...wings],
    time: 0,
    strength: 5,
    reach: 260,
  }
  boxes.push(...aircraft.boxes)

  function step(seconds: number, waves: WormView[]) {
    truck.time = aircraft.time = seconds
    const { swallowed, lost, crash } = losses(j, truck.id)
    const failed = lost < Infinity,
      grounded = crash < Infinity
    const op = disabledOperation(seconds, timeOffset, lost, crash)
    const bed = chassis(site, op.x, op.elevation, seconds - swallowed, waves, terrain)
    const pitch = bed.pitch + (swallowed < Infinity ? 0 : 0.21 * smooth(clamp((seconds - lost) * 0.68)))
    const tilt = -0.23 * smooth(clamp((seconds - crash) * 0.34))
    engine.stopped = failed
    engine.grounded = grounded
    const ground = atBasin(site, op.x, 0),
      flight = atBasin(site, op.carrierX, 0)
    // The lift uses the pan's undisturbed datum. Otherwise a new crater
    // pulls an airborne machine and its carrier back down with the bed.
    const datum = terrain.sand(ground.x, ground.z)
    const normal = datum - 0.31 + op.elevation
    const contact = 1 - smooth(clamp(op.elevation / 12))
    const floor = (terrain.sample(ground.x, ground.z) - datum) * contact
    const h = normal + floor + bed.height
    const carrierY =
      normal +
      op.clearance +
      (floor + bed.height) *
        smooth(clamp((op.clampLine - 0.91) / 0.09)) *
        (swallowed === Infinity ? 1 : 0)

    for (const [i, box] of truck.boxes.entries()) {
      box.x = op.x + (i === 6 ? 53 : -38 + (i % 3) * 33)
      const floor = h + (box.x - op.x) * Math.sin(bed.roll) - box.z * Math.sin(pitch)
      box.low = floor
      box.high = floor + (i === 6 ? 14 : 11)
    }
    Object.assign(boxes[7], { x: op.x - 2, low: h + 9, high: h + 23 })
    for (const part of aircraft.boxes) {
      part.x = op.carrierX
      part.low = carrierY - (part === core ? 14 : 5)
      part.high = carrierY + (part === core ? 12 : 5)
    }
    Object.assign(engine, {
      x: ground.x,
      y: h + 10,
      z: ground.z,
      cut: op.cutting,
      imprint: sweptBed(op, seconds - Math.min(lost, crash)),
      carrierX: flight.x,
      carrierY: carrierY,
      carrierZ: flight.z,
    })

    return { bed, op, pitch, tilt }
  }
  return { site, engine, step, truck, aircraft, boxes, reach: 220 }
}
