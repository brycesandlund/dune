import { START } from '../cycle.ts'
import { chassis, catchesHarvester, groundRise } from './disturbance.ts'
import { award, released } from '../journey.ts'
import type { WormView, Worm } from '../worm.ts'
import { District, type HitStructure } from '../structures.ts'
import { Breakup, remains } from './aftermath.ts'
import { targetPoint, wavefront, scarOf, type Target } from '../strikes.ts'
import type { Hull } from '../combat.ts'
import type { Journey } from '../journey.ts'
import { boroughs, citadelX } from '../boroughs.ts'
import { insideValley } from '../plateau.ts'
import { stonework, streets, walls, citadel } from './boroughs.ts'
import { districtPlan } from './metropolis.ts'
import { city, cityLevel, burrows, type Burrow } from '../landmarks.ts'
import { precinct, lid, gallery, dais } from './caverns.ts'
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
  extracting?: Basin
  wreckage?: boolean
  district?: District
  form?: Breakup
  detail?: Mesh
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
  age = Infinity
  private reach = 0
  private time = 0
  private fixtures = new Map<string, District>()
  private liveFixtures = new Set<string>()
  readonly watchLights: Mesh[] = []
  done() {
    for (const m of this.watchLights) {
      const p = m.position
      m.setEnabled(this.fixture('l' + Math.round(p.x) + ',' + Math.round(p.z), p, 0.41, 0.41, 3.62))
      if (m.isEnabled()) this.casters.push(m)
    }
    for (const id of this.fixtures.keys()) if (!this.liveFixtures.has(id)) this.fixtures.delete(id)
    this.liveFixtures.clear()
  }
  // A landed aircraft can be moved. Keep its damage attached to the
  // airframe while rebuilding the local hit volume at each landing.
  takeOff() {
    this.liveFixtures.delete('dock')
    this.fixtures.delete('dock')
  }
  parked({ site, boxes }: Structure) {
    const id = 'dock'
    this.liveFixtures.add(id)
    const d = this.fixtures.get(id)
    if (
      !d ||
      d.site.x !== site.x ||
      d.site.z !== site.z ||
      d.site.cos !== site.cos ||
      d.site.sin !== site.sin
    ) {
      this.fixtures.set(id, new District(id, { ...site }, boxes, boxes[0].low, this.j))
    }
  }
  // Outlying props use the same hit and bite tests as architecture.
  // Keep them out of the walking pass, which already handles contact.
  fixture(id: string, p: Direction, a: number, b: number, h: number) {
    if (this.destroyed(p.x, p.z) || (this.j.damage?.[id + '.0'] ?? 0) >= 100) return false
    this.liveFixtures.add(id)
    let d = this.fixtures.get(id)
    if (!d) {
      d = new District(
        id,
        { x: p.x, z: p.z, cos: 1, sin: 0 },
        [{ x: 0, z: 0, a, b, low: p.y - 0.15, high: p.y + h }],
        p.y,
        this.j,
      )
      this.fixtures.set(id, d)
    }
    d.boxes[0].low = p.y - 0.15
    d.boxes[0].high = p.y + h
    return true
  }
  // Recent impacts mark the actual strike position, even if it lies on
  // a boundary between two bays. Lasting wear comes from saved health.
  private scuffs = new Array<number>(8 * 4).fill(0)
  private scuff = 0
  readonly hit: HitStructure = (point, weapon, beam) => {
    const result = { hits: 0, lost: 0 }
    for (const plant of this.plants.values()) {
      if (
        !plant.district ||
        Math.abs(plant.site.x - point.x) > plant.reach + 34 ||
        Math.abs(plant.site.z - point.z) > plant.reach + 34
      )
        continue
      plant.district.impact(point, weapon, this.time, result, beam)
    }
    for (const d of this.fixtures.values()) d.impact(point, weapon, this.time, result, beam)
    if (result.hits) {
      const r = { launcher: 9.6, crash: 16, cutter: 3.8, lasgun: 1.14, maula: 0.23 }[weapon]
      this.scuffs[this.scuff++] = point.x
      this.scuffs[this.scuff++] = point.y
      this.scuffs[this.scuff++] = point.z
      this.scuffs[this.scuff++] = 1 / r
      this.scuff %= this.scuffs.length
      this.material.setArray4('scuffs', this.scuffs)
    }
    return result
  }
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
    if (!this.waves.some((w) => w.bites)) return false
    let struck = false
    for (const w of this.waves) {
      if (!w.bites) continue
      for (const p of this.plants.values()) {
        if (!p.district || Math.hypot(p.site.x - w.x, p.site.z - w.z) > p.reach + w.r * 1.6) continue
        if (p.district.bite(w, time)) struck = true
      }
      for (const d of this.fixtures.values()) if (d.bite(w, time)) struck = true
    }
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
    mat.setArray4('scuffs', this.scuffs)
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
    return { site, update, meshes, boxes, reach: 220, extracting: site }
  }
  private build(
    prefix: string,
    site: Structure['site'],
    level: number,
    reach: number,
    boxes: Block[],
    models: [Model, string][],
  ): Plant {
    const meshes: Mesh[] = []
    const district = new District(prefix, site, boxes, level, this.j)
    const form = new Breakup(this.scene, this.material, district, level, meshes)
    for (const [m, name] of models) form.add(m, name)
    return { site, reach, meshes, district, form, boxes: district.boxes, update: () => {} }
  }
  private abandoned(site: Basin) {
    const kind = site.yard
    const cables = rigging(site)
    const plant = this.build(
      'y' + Math.round(site.x) + ',' + Math.round(site.z),
      site,
      site.level,
      200,
      industrialFloor(site.level, kind),
      kind === 'tower'
        ? [
            [refinery(), 'fractionator'],
            [wreck(), 'broken courier'],
          ]
        : kind === 'traps'
          ? [[condenser(), 'condensers']]
          : [[derelict(), 'freight wreck']],
    )
    const fans: Mesh[] = []
    if (kind === 'traps')
      for (const [i, trap] of traps.entries()) {
        const fan = this.instance('vanes ' + i, () => trapBlades(i))
        const pos = atBasin(site, trap.x, trap.z)
        fan.position.set(pos.x, site.level, pos.z)
        fan.rotation.y = i * 2.3 - site.angle
        fan.scaling.setAll(trap.scale)
        plant.meshes.push(fan)
        fans.push(fan)
      }
    const district = plant.district!
    plant.update = (_seconds, _eye, windTime) => {
      if (!district.units.get(kind === 'tower' ? 1 : 3)?.cause) this.cables.push(cables)
      for (const [i, v] of fans.entries()) {
        const fall = district.units.get(3 + i)!.fall
        v.rotation.x = fall * 0.93
        v.position.y = site.level - fall * fall * 105 * traps[i].scale
        v.setEnabled(fall < 1)
        if (i === 0) v.rotation.y = windTime * 0.19 + 0.04 * Math.sin(windTime * 0.78) - site.angle
      }
    }
    return plant
  }
  private cave(b: Burrow) {
    const plant = this.build(
      'g' + burrows.indexOf(b),
      { x: b.x, z: b.z, cos: b.turn, sin: 0 },
      b.level,
      215,
      precinct(b),
      [[gallery(b), b.name + ' gallery']],
    )
    const roof = this.instance(b.name + ' roof', () => lid(b, this.terrain))
    roof.position.set(b.x, b.level, b.z)
    roof.rotation.y = b.turn > 0 ? 0 : Math.PI
    plant.meshes.push(roof)
    return plant
  }
  ruinedDais(b: Burrow) {
    const unit = this.plants.get(b.name)?.district?.units.get(dais)
    if (unit) return !!unit.cause
    return (
      this.destroyed(b.x, b.z + b.turn * (b.vault ? 11 : 27)) ||
      (this.j.damage?.['g' + burrows.indexOf(b) + '.' + dais] ?? 0) >= 100
    )
  }
  private districts(keep: Set<string>) {
    if (!insideValley(this.cx, this.cz, 3650)) return
    const add = (
      key: string,
      prefix: string,
      u: number,
      v: number,
      reach: number,
      make: () => ReturnType<typeof streets>,
    ) => {
      const x = city.x + u,
        z = city.z + v
      const distance = Math.hypot(x - this.cx, z - this.cz)
      if (distance > 3550 + reach) return
      keep.add(key)
      let plant = this.plants.get(key)
      if (!plant) {
        const { model, boxes } = make()
        if (!model.indices.length) return
        plant = this.build(prefix, { x, z, cos: 1, sin: 0 }, cityLevel, reach, boxes, [[model, key]])
        this.plants.set(key, plant)
      }
      return plant
    }
    for (let i = 0; i < 7; i++) {
      add('Arrakeen ' + i, 'a' + i, 0, 0, 660, () => {
        const { model, boxes } = districtPlan(i)
        return { model: stonework(model), boxes }
      })
    }
    add('Walls', 'w0', 0, 0, 2950, walls)
    add('High palace', 'w1', citadelX, 0, 670, citadel)
    for (const [i, b] of boroughs.entries()) {
      const plant = add(b.key, 'b' + i, b.x, b.z, 230, () => streets(b))
      if (!plant) continue
      const near = Math.hypot(city.x + b.x - this.cx, city.z + b.z - this.cz) < 1004
      if (near && !plant.detail)
        plant.detail = plant.form!.add(streets(b, true).model, b.key + ' fittings')
      if (!near && plant.detail) {
        plant.form!.detach(plant.detail)
        plant.detail = undefined
      }
    }
  }
  private ruins(site: Structure['site'], level: number): Plant {
    const { model, boxes } = remains(level)
    // The exposed wreckage appears behind the wave. A second attack
    // can chew through it, just like any other abandoned plant.
    const plant = this.build(
      'y' + Math.round(site.x) + ',' + Math.round(site.z),
      site,
      level,
      166,
      boxes,
      [[model, 'shattered crawler']],
    )
    plant.wreckage = true
    return plant
  }
  destroyed(x: number, z: number) {
    return !!this.crater && (x - this.crater.x) ** 2 + (z - this.crater.z) ** 2 <= this.reach ** 2
  }
  private refresh() {
    const { terrain } = this
    const scar = this.delayed ? undefined : released(this.j)
    const reach = scar ? Math.min(scarOf(this.j), wavefront(this.age)) : 0
    const shift = this.cx !== terrain.cx || this.cz !== terrain.cz
    if (!shift && this.scar === scar && this.reach === reach) return
    if (this.scar !== scar) {
      this.scar = scar
      this.crater = scar ? targetPoint(scar) : undefined
    }
    this.reach = reach
    // Harvesters have a moving chassis rather than individual foundations.
    // Keep it in motion until the pressure front reaches its pan.
    if (scar)
      for (const [id, plant] of this.plants) {
        if (plant.extracting && this.destroyed(plant.site.x, plant.site.z)) {
          for (const m of plant.meshes) m.dispose(true, false)
          this.plants.set(id, this.ruins(plant.site, plant.extracting.level))
        }
      }
    if (!shift) return
    this.cx = terrain.cx
    this.cz = terrain.cz
    const keep = new Set<string>()
    this.districts(keep)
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
          !b.rich
            ? this.abandoned(b)
            : this.destroyed(b.x, b.z)
              ? this.ruins(b, b.level)
              : this.extraction(b),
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
    this.time = time
    this.refresh()
    this.casters.length = this.sounds.length = this.cables.length = this.hulls.length = 0
    for (const plant of this.plants.values()) {
      plant.district?.step(time, plant.wreckage ? undefined : this.crater, this.age)
      plant.form?.refresh(eye)
      plant.update(time, eye, windTime)
      this.casters.push(...plant.meshes)
    }
  }
  collide(p: Direction, radius = 0.38) {
    for (const plant of this.plants.values()) resolve(p, plant, radius)
  }
  trace(p: Direction, v: Direction, range: number) {
    for (const plant of this.plants.values()) range = obstruction(p, v, range, plant)
    for (const d of this.fixtures.values())
      range = obstruction(p, v, range, { site: d.site, boxes: d.boxes, reach: 12 })
    return range
  }
}
