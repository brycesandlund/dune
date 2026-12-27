import type { Terrain } from '../terrain.ts'
import type { Hull } from '../combat.ts'
import { award, type Journey } from '../journey.ts'
import type { Worm, WormView } from '../worm.ts'
import { START } from '../cycle.ts'
import { cellSeed, clamp, smooth, type Basin } from '../geography.ts'
import { catchesHarvester, chassis } from './disturbance.ts'
import { atBasin, cutEnds, disabledOperation, haulCycle, operation, sweptBed } from './operation.ts'
import { crawlerDeck, platform, tread } from './access.ts'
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
  heavy: boolean
  arrival?: number
  lastCall?: number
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
    // A player can enter a live field in mid-cut. Resolve the same
    // scheduled approach once, preserving its original arrival time.
    if (dt <= 0 || t < call || t >= cutEnds || m.lastCall === cycle) continue
    m.lastCall = cycle
    const dice = Math.abs(cellSeed(terrain.seed + cycle, m.site.x, m.site.z))
    // Most active cutters draw an approach. Time it independently of
    // the chance roll so some crews escape while others lose the load.
    const remaining = 42 + (Math.floor(dice / 10) % 36) - (t - call)
    if (dice % 10 < 7 && remaining >= 13)
      worm.extraction(terrain, atBasin(m.site, 53, 0), remaining, 57 + (Math.floor(dice / 360) % 40))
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
    const op = disabledOperation(time, m.offset, lost, crash, m.arrival, m.heavy)
    if (!waves.some((w) => catchesHarvester(w, m.site, op))) continue
    award(j, 'swallowed/' + m.id + '@' + time.toFixed(3))
    struck = true
  }
  return struck
}

// A captured field can be empty long before the occupation: worms have
// had dozens of chances to interrupt a lift. A new pair arrives on an
// airborne return leg. Each has its own hits, wrecks and siege credit.
// Derive every change from the saved loss times, even off the loaded map.
function rotation(
  j: Journey,
  base: string,
  offset: number,
  t: number,
  occupation: number,
  victory: number,
) {
  let id = base,
    arrival = -Infinity
  const airborne = START - offset + 146
  for (let serial = 1; ; serial++) {
    const damage = losses(j, id)
    const disabled = Math.min(damage.lost, damage.crash)
    // The invading fleet brings spares. Further losses stop extraction
    // for at least six complete cuts. The new owner calls off dispatches.
    const ready = disabled < occupation ? Math.max(disabled, occupation) + 36 : disabled + 6 * haulCycle
    const launch = airborne + Math.ceil((ready - airborne) / haulCycle) * haulCycle
    const next = launch - 36 >= victory ? Infinity : launch
    if (t < next) return { id, arrival, next, ...damage }
    id = base + '/r' + serial
    arrival = next
  }
}

// The occupation roster also needs the current crew of an unobserved
// harvester. Evaluate the same saved rotation without building a hull.
export function deployment(site: Basin, seed: number) {
  const timeOffset = site.x === -173 ? 0 : Math.abs(cellSeed(seed, site.x, site.z)) % haulCycle
  const suffix = site.x === -173 ? '' : '/' + Math.round(site.x) + ',' + Math.round(site.z)
  return {
    timeOffset,
    suffix,
    shift: (j: Journey, time: number, occupied: number, victory: number) =>
      rotation(j, 'crawler' + suffix, timeOffset, time, occupied, victory),
  }
}

// One transform for the moving collision hulls, crew audio and render rig.
export function machinery(
  site: Basin,
  terrain: Terrain,
  j: Journey,
  occupied = () => j.war?.occupied ?? Infinity,
  victory = () => j.war?.victory ?? Infinity,
) {
  const boxes: Block[] = []
  const { timeOffset, suffix, shift: crew } = deployment(site, terrain.seed)
  const engine = {
    site,
    offset: timeOffset,
    id: 'crawler' + suffix,
    arrival: -Infinity,
    x: 0,
    y: 0,
    z: 0,
    cut: 0,
    carrierX: 0,
    carrierY: 0,
    carrierZ: 0,
    heavy: false,
    stopped: false,
    grounded: false,
    imprint: sweptBed(operation(START), 0),
  }
  for (const s of sides)
    for (const k of [-38, -5, 28]) boxes.push({ x: k, z: 15.5 * s, a: 15.7, b: 4.73, low: 0, high: 11 })
  boxes.push({ x: 53, z: 0, a: 6.7, b: 19.9, low: 0, high: 14 })
  boxes.push({ x: 0, z: 0, a: 52, b: 17, low: 10, high: 24 })
  const pads = sides.flatMap((s) =>
    sides.map((q) => ({ x: -5 + 45 * q, z: 45 * s, a: 5.76, b: 1.86, low: 0, high: 0 })),
  )
  const dome = { x: -6, z: 0, a: 33, b: 24, low: 0, high: 0 }
  // The forward crew balcony protrudes from the heavy model's narrower
  // bridge. A full-width hull here would intercept every shot at the crew.
  const bridge = { x: 0, z: 0, a: 11, b: 16.5, low: 0, high: 0 }
  const catwalks = sides.map((side) => platform(crawlerDeck(false, side)))
  boxes.push(...pads, dome, bridge, ...catwalks)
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

  let shift: ReturnType<typeof rotation> | undefined
  let marks = -1,
    takeover = Infinity,
    peace = Infinity
  let source = j.marks
  function step(seconds: number, waves: WormView[]) {
    truck.time = aircraft.time = seconds
    if (
      !shift ||
      seconds >= shift.next ||
      seconds < shift.arrival ||
      source !== j.marks ||
      marks !== j.marks.length ||
      takeover !== occupied() ||
      peace !== victory()
    ) {
      source = j.marks
      marks = j.marks.length
      takeover = occupied()
      peace = victory()
      shift = crew(j, seconds, takeover, peace)
      engine.id = truck.id = shift.id
      aircraft.id = shift.id.replace('crawler', 'carrier')
      engine.arrival = shift.arrival
    }
    const { swallowed, lost, crash, arrival, next } = shift
    const failed = lost < Infinity,
      grounded = crash < Infinity
    const changeover =
      Math.ceil((takeover - START + timeOffset) / haulCycle) * haulCycle + START - timeOffset
    engine.heavy =
      (!suffix || timeOffset % 2 === 0) &&
      (Number.isFinite(arrival) || Math.min(seconds, lost, crash) >= changeover)
    const op = disabledOperation(seconds, timeOffset, lost, crash, arrival, engine.heavy)
    // Clear the previous wreck beneath the sand as the surviving lift
    // heads back into the high haze. No snap at the delivery boundary.
    const clear = smooth(clamp(1 - (next - seconds) / 36))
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
    const h = normal + floor + bed.height - 105 * clear
    const carrierY =
      normal +
      op.clearance +
      (grounded ? -139 : 2600) * clear +
      (floor + bed.height) *
        smooth(clamp((op.clampLine - 0.91) / 0.09)) *
        (swallowed === Infinity ? 1 : 0)

    for (let i = 0; i < 7; i++) {
      const box = boxes[i]
      box.x = op.x + (i === 6 ? 53 : -38 + (i % 3) * 33)
      const floor = h + (box.x - op.x) * Math.sin(bed.roll) - box.z * Math.sin(pitch)
      box.low = floor
      box.high = floor + (i === 6 ? 14 : 11)
    }
    Object.assign(boxes[7], {
      x: op.x - (engine.heavy ? 13 : 2),
      a: engine.heavy ? 41 : 52,
      low: h + 9,
      high: h + (engine.heavy ? 32 : 23),
      b: engine.heavy ? 26 : 17,
    })
    const datumY = engine.heavy ? h : -10000
    Object.assign(bridge, { x: op.x + 39, low: datumY + 9, high: datumY + 32 })
    Object.assign(dome, { x: op.x - 6, low: datumY + 28, high: datumY + 59 })
    for (const [i, box] of pads.entries()) {
      box.x = op.x - 5 + sides[i % 2] * 45
      box.low = datumY + (box.x - op.x) * Math.sin(bed.roll) - box.z * Math.sin(pitch)
      box.high = box.low + 4.08
    }
    for (const [i, deck] of catwalks.entries()) {
      const d = crawlerDeck(engine.heavy, sides[i])
      const top = h + d.top + d.x * Math.sin(bed.roll) - d.z * Math.sin(pitch)
      deck.x = op.x + d.x
      deck.high = top
      deck.low = top - tread
      deck.ladder!.height = d.height
    }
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
