import { START } from '../cycle.ts'
import { chassis, catchesHarvester, groundRise } from './disturbance.ts'
import { award } from '../journey.ts'
import type { WormView, Worm } from '../worm.ts'
import { collapse, remains } from './aftermath.ts'
import { released } from '../journey.ts'
import { targetPoint, scarRadius, type Target } from '../strikes.ts'
import type { Hull } from '../combat.ts'
import type { Journey } from '../journey.ts'
import { boroughs, citadelX } from '../boroughs.ts'
import { insideValley } from '../plateau.ts'
import { stonework, streets, walls, citadel } from './boroughs.ts'
import { districtPlan } from './metropolis.ts'
import { city, cityLevel, burrows, type Burrow } from '../landmarks.ts'
import { precinct, lid, gallery } from './caverns.ts'
import { refinery, wreck, derelict, condenser, trapBlades } from './salvage.ts'
import { industrialFloor, traps, rigging } from './yards.ts'
import type { Direction } from '../cycle.ts'
import { resolve, obstruction, type Structure, type Block } from './space.ts'
import type { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector'
import { conveyor, travelBelt } from './belt.ts'
import type { Scene } from '@babylonjs/core/scene'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Terrain } from '../terrain.ts'
import { type Basin, cellSeed, clamp, smooth } from '../geography.ts'
import {
  atBasin,
  crawler,
  cutEnds,
  disabledOperation,
  haulCycle,
  operation,
  sweptBed,
} from './operation.ts'
import { carryall, rotor, hoist } from './carrier.ts'
import { harvester, cutter } from './crawler.ts'
import { sides, type Model } from './model.ts'

interface Plant extends Structure {
  meshes: Mesh[]
  update: (seconds: number, eye: Vector3, windTime: number) => void
  boxes: Block[]
}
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

export class Works {
  delayed = false
  waves: WormView[] = []
  floor(x: number, z: number) {
    return this.terrain.sample(x, z) + groundRise(this.waves, this.terrain, x, z)
  }
  // Each distant crew is deterministic. The running auger is a lure,
  // with a chance of calling a worm once per cut while the field is live.
  cutting(worm: Worm, time: number, dt: number) {
    for (const m of this.sounds) {
      if (m.stopped || m.grounded) continue
      const phase = time - START + m.offset
      const cycle = Math.floor(phase / haulCycle)
      const t = phase - cycle * haulCycle
      // Keep the emergency pickup possible on the longer cut. The
      // earliest wave arrives three seconds before the cutter stops.
      const call = cutEnds - 3 - 42
      if (t < call || t >= call + dt) continue
      const dice = Math.abs(cellSeed(this.terrain.seed + cycle, m.site.x, m.site.z))
      if (dice % 5 < 2)
        worm.extraction(this.terrain, atBasin(m.site, 53, 0), 42 + (dice % 52), 57 + (dice % 40))
    }
  }
  private losses(id: string) {
    const when = (key: string) =>
      Number(this.j.marks.find((k) => k.startsWith(key + '@'))?.split('@')[1] ?? Infinity)
    const swallowed = when('swallowed/' + id)
    const lost = Math.min(when('wreck/' + id), swallowed)
    const crash = when('wreck/' + id.replace('crawler', 'carrier'))
    return { swallowed, lost, crash }
  }
  strike(time: number) {
    if (!this.waves.some((w) => w.bites && w.r >= crawler.minRadius)) return false
    let struck = false
    for (const m of this.sounds) {
      const { swallowed, lost, crash } = this.losses(m.id)
      if (swallowed < Infinity) continue
      // The render transform can trail by several physics steps at 8×.
      const op = disabledOperation(time, m.offset, lost, crash)
      if (!this.waves.some((w) => catchesHarvester(w, m.site, op))) continue
      award(this.j, 'swallowed/' + m.id + '@' + time.toFixed(3))
      struck = true
    }
    return struck
  }
  private scar?: Target
  crater?: ReturnType<typeof targetPoint>
  private streets: Block[][] = []
  private plants = new Map<string, Plant>()
  private models = new Map<string, Mesh>()
  private scene: Scene
  private material: ShaderMaterial
  private terrain: Terrain
  private j: Journey
  readonly hulls: Hull[] = []
  private cx = Infinity
  private cz = Infinity
  readonly casters: Mesh[] = []
  readonly sounds: EngineSound[] = []
  readonly cables: ReturnType<typeof rigging>[] = []
  constructor(scene: Scene, mat: ShaderMaterial, terrain: Terrain, j: Journey) {
    this.j = j
    this.scene = scene
    this.terrain = terrain
    this.material = mat
  }
  instance(name: string, make: () => Model) {
    let model = this.models.get(name)
    if (!model) {
      model = make().mesh(this.scene, this.material, name + ' template')
      model.setEnabled(false)
      this.models.set(name, model)
    }
    const part = model.clone(name, null, true)
    part.setEnabled(true)
    return part
  }
  private extraction(site: Basin): Plant {
    const meshes: Mesh[] = [],
      boxes: Block[] = []
    const mount = (name: string, make: () => Model) => {
      const m = this.instance(name, make)
      meshes.push(m)
      return m
    }
    const deck = mount('harvester', harvester),
      drum = mount('intake', cutter),
      ship = mount('carry-all', carryall),
      cables = mount('hoist', hoist)
    const belt = mount('crawler shoes', conveyor)
    belt.makeGeometryUnique()
    belt.markVerticesDataAsUpdatable('position', true)
    belt.markVerticesDataAsUpdatable('normal', true)
    const advance = travelBelt(
      belt.getVerticesData('position') as Float32Array,
      belt.getVerticesData('normal') as Float32Array,
    )
    let last = 0
    belt.parent = deck
    drum.parent = deck
    drum.position.set(55.68, 3.35, 0)
    cables.parent = ship
    const fans: Mesh[] = []
    for (const s of sides)
      for (const j of sides) {
        const fan = mount('rotor', rotor)
        fan.parent = ship
        fan.position.set(40 * s - 4, 0, j * 66)
        fans.push(fan)
      }
    deck.rotation.y = ship.rotation.y = -site.angle
    const timeOffset =
      site.x === -173 ? 0 : Math.abs(cellSeed(this.terrain.seed, site.x, site.z)) % haulCycle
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
      for (const k of [-38, -5, 28])
        boxes.push({ x: k, z: 15.5 * s, a: 15.7, b: 4.73, low: 0, high: 11 })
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
    const update = (seconds: number, eye: Vector3) => {
      truck.time = aircraft.time = seconds
      const { swallowed, lost, crash } = this.losses(truck.id)
      const failed = lost < Infinity,
        grounded = crash < Infinity
      const op = disabledOperation(seconds, timeOffset, lost, crash)
      const bed = chassis(site, op.x, op.elevation, seconds - swallowed, this.waves, this.terrain)
      deck.setEnabled(!bed.hidden)
      deck.rotation.x =
        bed.pitch + (swallowed < Infinity ? 0 : 0.21 * smooth(clamp((seconds - lost) * 0.68)))
      deck.rotation.z = bed.roll
      ship.rotation.z = -0.23 * smooth(clamp((seconds - crash) * 0.34))
      engine.stopped = failed
      engine.grounded = grounded
      if (!failed) this.hulls.push(truck)
      if (!grounded) this.hulls.push(aircraft)
      const ground = atBasin(site, op.x, 0),
        flight = atBasin(site, op.carrierX, 0)
      // The lift uses the pan's undisturbed datum. Otherwise a new crater
      // pulls an airborne machine and its carrier back down with the bed.
      const datum = this.terrain.sand(ground.x, ground.z)
      const normal = datum - 0.31 + op.elevation
      const contact = 1 - smooth(clamp(op.elevation / 12))
      const floor = (this.terrain.sample(ground.x, ground.z) - datum) * contact
      const h = normal + floor + bed.height
      deck.position.set(ground.x, h, ground.z)
      ship.position.set(
        flight.x,
        normal +
          op.clearance +
          (floor + bed.height) *
            smooth(clamp((op.clampLine - 0.91) / 0.09)) *
            (swallowed === Infinity ? 1 : 0),
        flight.z,
      )
      cables.setEnabled(op.cables > 0.01)
      cables.position.y = -10 - op.cables
      cables.scaling.y = Math.max(0.01, op.cables)
      const travel = op.drive
      drum.rotation.z = -travel * 0.296
      if (Math.abs(last - travel) > 0.002 && Math.hypot(eye.x - ground.x, eye.z - ground.z) < 380) {
        const { positions, slopes } = advance(travel)
        belt.updateVerticesData('position', positions)
        belt.updateVerticesData('normal', slopes)
        last = travel
      }
      for (const [i, m] of fans.entries()) if (!grounded) m.rotation.y = seconds * (i % 2 ? 1 : -1) * 4.6
      for (const [i, box] of truck.boxes.entries()) {
        box.x = op.x + (i === 6 ? 53 : -38 + (i % 3) * 33)
        const floor = h + (box.x - op.x) * Math.sin(deck.rotation.z) - box.z * Math.sin(deck.rotation.x)
        box.low = floor
        box.high = floor + (i === 6 ? 14 : 11)
      }
      Object.assign(boxes[7], { x: op.x - 2, low: h + 9, high: h + 23 })
      for (const part of aircraft.boxes) {
        part.x = op.carrierX
        part.low = ship.position.y - (part === core ? 14 : 5)
        part.high = ship.position.y + (part === core ? 12 : 5)
      }
      Object.assign(engine, {
        x: ground.x,
        y: h + 10,
        z: ground.z,
        cut: op.cutting,
        imprint: sweptBed(op, seconds - Math.min(lost, crash)),
        carrierX: flight.x,
        carrierY: ship.position.y,
        carrierZ: flight.z,
      })
      this.sounds.push(engine)
    }
    return { site, update, meshes, boxes, reach: 220 }
  }
  private abandoned(site: Basin): Plant {
    const kind = site.yard
    const cables = rigging(site)
    const meshes =
      kind === 'tower'
        ? [this.instance('fractionator', refinery), this.instance('broken courier', wreck)]
        : kind === 'traps'
          ? [this.instance('condensers', condenser)]
          : [this.instance('freight wreck', derelict)]
    for (const mesh of meshes) {
      mesh.position.set(site.x, site.level, site.z)
      mesh.rotation.y = -site.angle
    }
    let rotor: Mesh | undefined
    if (kind === 'traps') {
      for (const [i, trap] of traps.entries()) {
        const v = this.instance('vanes ' + i, () => trapBlades(i))
        const p = atBasin(site, trap.x, trap.z)
        v.position.set(p.x, site.level, p.z)
        v.rotation.y = i * 2.3 - site.angle
        v.scaling.setAll(trap.scale)
        if (i === 0) rotor = v
        meshes.push(v)
      }
    }
    const update = (_seconds: number, _eye: Vector3, windTime: number) => {
      this.cables.push(cables)
      if (rotor) rotor.rotation.y = windTime * 0.19 + 0.04 * Math.sin(windTime * 0.78) - site.angle
    }
    return { site, meshes, reach: 200, boxes: industrialFloor(site.level, kind), update }
  }
  private cave(b: Burrow): Plant {
    const meshes = [
      this.instance(b.name + ' roof', () => lid(b, this.terrain)),
      this.instance(b.name + ' gallery', () => gallery(b)),
    ]
    for (const m of meshes) {
      m.position.set(b.x, b.level, b.z)
      m.rotation.y = b.turn > 0 ? 0 : Math.PI
    }
    return {
      site: { x: b.x, z: b.z, cos: b.turn, sin: 0 },
      reach: 215,
      meshes,
      boxes: precinct(b),
      update: () => {},
    }
  }
  private capital(): Plant {
    const meshes: Mesh[] = []
    const blast = this.crater
    const hit = blast && Math.hypot(blast.x - city.x, blast.z - city.z) < 1100
    for (let i = 0; i < 7; i++) {
      const district = this.instance((hit ? 'Devastated court ' : 'Arrakeen ') + i, () => {
        const design = districtPlan(i)
        this.streets[i] = design.boxes
        const m = stonework(design.model)
        if (hit) collapse(m, design.boxes, blast.x - city.x, blast.z - city.z)
        return m
      })
      district.position.set(city.x, cityLevel, city.z)
      meshes.push(district)
    }
    return {
      site: { ...city, cos: 1, sin: 0 },
      meshes,
      boxes: this.streets.flat(),
      reach: 660,
      update: () => {},
    }
  }
  // Geometry on this scale is streamed as city blocks. Buildings exist
  // once, with their own collision and shadows. The second layer contains
  // only small facade details and fades away well before it is unloaded.
  private districts(keep: Set<string>) {
    if (!insideValley(this.cx, this.cz, 3650)) return
    const add = (
      key: string,
      u: number,
      v: number,
      reach: number,
      make: () => ReturnType<typeof streets>,
      range: number,
    ) => {
      const x = city.x + u,
        z = city.z + v
      if (Math.hypot(x - this.cx, z - this.cz) > range + reach + 300) return
      keep.add(key)
      if (this.plants.has(key)) return
      const { model, boxes } = make()
      if (!model.indices.length) return
      if (this.crater && (key === 'High palace' || key === 'Walls'))
        collapse(model, boxes, this.crater.x - x, this.crater.z - z)
      const mesh = model.mesh(this.scene, this.material, key)
      mesh.position.set(x, cityLevel, z)
      this.plants.set(key, {
        site: { x, z, cos: 1, sin: 0 },
        reach,
        meshes: [mesh],
        boxes,
        update: () => {},
      })
    }
    add('Walls', 0, 0, 2950, walls, 3250)
    add('High palace', citadelX, 0, 670, citadel, 3250)
    for (const b of boroughs) {
      const hit = this.crater
        ? (x: number, z: number) => this.destroyed(city.x + b.x + x, city.z + b.z + z)
        : undefined
      add(b.key, b.x, b.z, 230, () => streets(b, false, hit), 3250)
      add(b.key + ' fittings', b.x, b.z, 230, () => streets(b, true, hit), 474)
    }
  }
  private ruins(site: Structure['site'], level: number): Plant {
    const { model, boxes } = remains(level)
    const block = this.instance('remains', () => model)
    block.position.set(site.x, level, site.z)
    block.rotation.y = Math.atan2(-site.sin, site.cos)
    return { site, reach: 620, meshes: [block], boxes, update: () => {} }
  }
  destroyed(x: number, z: number) {
    return !!this.crater && (x - this.crater.x) ** 2 + (z - this.crater.z) ** 2 <= scarRadius ** 2
  }
  private refresh() {
    const { terrain } = this
    const scar = this.delayed ? undefined : released(this.j)
    if (scar !== this.scar) {
      this.scar = scar
      this.crater = scar ? targetPoint(scar) : undefined
      this.cx = Infinity
      for (const [id, p] of this.plants)
        if (
          this.crater &&
          Math.hypot(this.crater.x - p.site.x, this.crater.z - p.site.z) < scarRadius + p.reach
        ) {
          for (const mesh of p.meshes) mesh.dispose(true, false)
          this.plants.delete(id)
        }
    }
    if (terrain.cx === this.cx && terrain.cz === this.cz) return
    this.cx = terrain.cx
    this.cz = terrain.cz
    const keep = new Set<string>()
    this.districts(keep)
    if (Math.hypot(city.x - this.cx, city.z - this.cz) < 4200) {
      keep.add('city')
      if (!this.plants.has('city')) this.plants.set('city', this.capital())
    }
    for (const b of burrows) {
      if (Math.hypot(b.x - this.cx, b.z - this.cz) > 1530) continue
      keep.add(b.name)
      if (!this.plants.has(b.name)) this.plants.set(b.name, this.cave(b))
    }
    for (const b of terrain.sites) {
      if (Math.hypot(b.x - this.cx, b.z - this.cz) > 1830) continue
      const key = b.x + ',' + b.z
      keep.add(key)
      if (!this.plants.has(key))
        this.plants.set(
          key,
          scar && this.destroyed(b.x, b.z)
            ? this.ruins(b, b.level)
            : b.rich
              ? this.extraction(b)
              : this.abandoned(b),
        )
    }
    for (const [key, plant] of this.plants)
      if (!keep.has(key)) {
        for (const mesh of plant.meshes) mesh.dispose(true, false)
        this.plants.delete(key)
      }
  }
  dust(eye: Vector3, cutter: Vector4, fan: Vector4, pan: Vector4, sweep: Vector4) {
    sweep.setAll(0)
    let range = 640
    cutter.setAll(0)
    fan.setAll(0)
    for (const m of this.sounds) {
      const d = Math.hypot(m.x - eye.x, m.z - eye.z)
      if (d >= range) continue
      range = d
      const fade = smooth(clamp((640 - d) / 190))
      const wash = m.grounded ? 0 : smooth(clamp((154 - m.carrierY + m.site.level) / 100))
      pan.set(m.site.x, m.site.z, m.site.cos, m.site.sin)
      sweep.set(m.imprint.travel, m.imprint.wake * fade, m.imprint.landing * fade, fade)
      cutter.set(m.x, m.z, m.site.level, m.cut * fade)
      fan.set(m.carrierX, m.carrierZ, wash * fade, m.site.angle)
    }
  }
  update(time: number, eye: Vector3, windTime: number) {
    this.refresh()
    this.casters.length = this.sounds.length = this.cables.length = this.hulls.length = 0
    for (const plant of this.plants.values()) {
      plant.update(time, eye, windTime)
      this.casters.push(...plant.meshes)
    }
  }
  collide(p: Direction, radius = 0.38) {
    for (const plant of this.plants.values()) resolve(p, plant, radius)
  }
  trace(p: Direction, v: Direction, range: number) {
    for (const plant of this.plants.values()) range = obstruction(p, v, range, plant)
    return range
  }
}
