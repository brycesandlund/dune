import { START } from '../cycle.ts'
import { chassis, engulfing, groundRise } from './disturbance.ts'
import { award } from '../journey.ts'
import type { WormView, Worm } from '../worm.ts'
import { remains } from './aftermath.ts'
import { released, type Target } from '../journey.ts'
import type { Hull } from '../combat.ts'
import type { Journey } from '../journey.ts'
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
import { atBasin, cutEnds, disabledOperation, haulCycle, operation, sweptBed } from './operation.ts'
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
      if (dice % 5 === 0)
        worm.extraction(this.terrain, atBasin(m.site, 53, 0), 42 + (dice % 52), 57 + (dice % 40))
    }
  }
  strike(time: number) {
    for (const m of this.sounds) {
      const id = 'swallowed/' + m.id + '@'
      if (this.j.marks.some((k) => k.startsWith(id))) continue
      if (!this.waves.some((w) => w.bites && w.r >= 24 && engulfing(w, m.x, m.z, 9))) continue
      const op = operation(time, m.offset)
      if (op.elevation > 10 && !m.stopped && !m.grounded) continue
      award(this.j, id + time.toFixed(3))
    }
  }
  private scar?: Target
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
      const wreck = (m: Hull) =>
        Number(this.j.marks.find((k) => k.startsWith('wreck/' + m.id + '@'))?.split('@')[1] ?? Infinity)
      const swallowed = Number(
        this.j.marks.find((k) => k.startsWith('swallowed/' + truck.id + '@'))?.split('@')[1] ?? Infinity,
      )
      const lost = Math.min(wreck(truck), swallowed),
        crash = wreck(aircraft)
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
    for (let i = 0; i < 7; i++) {
      const district = this.instance('Arrakeen ' + i, () => {
        const design = districtPlan(i)
        this.streets[i] = design.boxes
        return design.model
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
  private ruins(k: Target, site: Structure['site'], level: number): Plant {
    const { model, boxes } = remains(k, level)
    const block = this.instance('remains ' + k, () => model)
    block.position.set(site.x, level, site.z)
    block.rotation.y = Math.atan2(-site.sin, site.cos)
    return { site, reach: 620, meshes: [block], boxes, update: () => {} }
  }
  destroyed(x: number, z: number) {
    return this.scar === 'city'
      ? Math.abs(x - city.x) < 560 && Math.abs(z - city.z) < 331
      : this.scar === 'harvester'
        ? Math.hypot(x + 173, z - 348) < 151
        : this.scar === 'refinery' && Math.hypot(x - 224, z + 193) < 144
  }
  private refresh() {
    const { terrain } = this
    const scar = this.delayed ? undefined : released(this.j)
    if (scar !== this.scar) {
      this.scar = scar
      this.cx = Infinity
      for (const [id, p] of this.plants)
        if (this.destroyed(p.site.x, p.site.z)) {
          for (const mesh of p.meshes) mesh.dispose(true, false)
          this.plants.delete(id)
        }
    }
    if (terrain.cx === this.cx && terrain.cz === this.cz) return
    this.cx = terrain.cx
    this.cz = terrain.cz
    const keep = new Set<string>()
    if (Math.hypot(city.x - this.cx, city.z - this.cz) < 2300) {
      keep.add('city')
      if (!this.plants.has('city'))
        this.plants.set(
          'city',
          scar === 'city' ? this.ruins(scar, { ...city, cos: 1, sin: 0 }, cityLevel) : this.capital(),
        )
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
            ? this.ruins(scar, b, b.level)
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
