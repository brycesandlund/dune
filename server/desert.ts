import { falls, cache, emplacements, defenceId, fleetAt, overrun } from '../src/campaign/cover.ts'
import { councilPlan } from '../src/campaign/refuge.ts'
import { south } from '../src/campaign/atlas.ts'
import { Ground } from './ground.ts'
import { Flight } from '../src/flight.ts'
import {
  shelter,
  city,
  cityLevel,
  camp,
  chamber,
  buriedLoot,
  burrows,
  fixturePoint,
  type Find,
} from '../src/landmarks.ts'
import { basinsIn, noiseSeed, type Basin } from '../src/geography.ts'
import { waterStores } from '../src/provisions.ts'
import { district, type Site } from '../src/sites.ts'
import { District, type DamageReport, type HitStructure } from '../src/structures.ts'
import { targetPoint, wavefront, sweepSeconds } from '../src/strikes.ts'
import { released, type Journey } from '../src/journey.ts'
import { obstruction, resolve, type Block, type FieldSite, type Structure } from '../src/works/space.ts'
import { groundRise } from '../src/works/disturbance.ts'
import { machinery, cutting, consumeHarvesters, type EngineSound } from '../src/works/machinery.ts'
import { precinct, dais } from '../src/works/caverns.ts'
import { industrialFloor } from '../src/works/yards.ts'
import { remains } from '../src/works/aftermath.ts'
import { walls, citadel, streets } from '../src/works/boroughs.ts'
import { districtPlan } from '../src/works/metropolis.ts'
import { boroughs, citadelX } from '../src/boroughs.ts'
import { posts } from '../src/people/posts.ts'
import type { Point, Posting } from '../src/people/patrol.ts'
import type { Direction } from '../src/cycle.ts'
import type { Hull } from '../src/combat.ts'
import type { Worm, WormView } from '../src/worm.ts'

type Plot = Structure & { district: District; ruins: boolean }
const coordinates = (p: Point) => Math.round(p.x) + ',' + Math.round(p.z)
const fixed = (p: Point): FieldSite => ({ x: p.x, z: p.z, cos: 1, sin: 0 })
// The central plans are the same on every seed. Keep just their collision
// boxes. District health, debris and the other mutable parts are per room.
const plans = new Map<string, Block[]>()
const stationCache = new Map<string, Site[]>()
const inRange = (p: Point, q: Point, r: number) => Math.abs(p.x - q.x) <= r && Math.abs(p.z - q.z) <= r

export class Desert {
  war?: Journey['war']
  readonly ground: Ground
  readonly shared: Journey
  readonly plane: Flight
  private noise: ReturnType<typeof noiseSeed>
  private signature = ''
  private time = 0
  private radius = 0
  private crater?: Point
  private plots = new Map<string, Plot>()
  private machines = new Map<string, ReturnType<typeof machinery>>()
  private dock?: District
  readonly stations = new Map<string, Site>()
  readonly racks = new Map<string, Find>()
  readonly posts = new Map<string, Posting>()
  readonly hulls: Hull[] = []
  readonly sounds: EngineSound[] = []
  waves: WormView[] = []
  constructor(seed: number, shared: Journey) {
    this.ground = new Ground(seed)
    this.noise = noiseSeed(seed)
    this.shared = shared
    this.plane = new Flight(shared, this.ground)
    shared.flight = this.plane.ship
  }
  destroyed(x: number, z: number) {
    return !!this.crater && (this.crater.x - x) ** 2 + (this.crater.z - z) ** 2 <= this.radius ** 2
  }
  intact(id: string, p: Point) {
    return !this.destroyed(p.x, p.z) && (this.shared.damage?.[id + '.0'] ?? 0) < 100
  }
  dais(index: number) {
    return this.intactSection(index, dais)
  }
  intactSection(index: number, section: number) {
    const b = burrows[index]
    const id = 'g' + index
    return (
      this.intact(id, fixturePoint(b, section)) && (this.shared.damage?.[id + '.' + section] ?? 0) < 100
    )
  }
  private refresh(observers: Point[]) {
    const keys = new Set(observers.map((p) => Math.round(p.x / 160) + ',' + Math.round(p.z / 160)))
    const w = this.war
    const defence = w ? fleetAt(w, this.time) : 0
    const signature =
      Array.from(keys).sort().join(';') +
      (w
        ? '|' + defence + '|' + emplacements.map((_, i) => Number(overrun(w, this.time, i))).join('')
        : '')
    if (signature === this.signature) return
    this.signature = signature
    this.stations.clear()
    this.racks.clear()
    this.posts.clear()
    const centres = Array.from(keys, (k) => {
      const [x, z] = k.split(',').map(Number)
      return { x: x * 160, z: z * 160 }
    })
    const nearby = (point: Point, reach: number) => centres.some((c) => inRange(c, point, reach))
    const keep = new Set<string>(),
      pans = new Map<string, Basin>()
    const add = (
      id: string,
      site: FieldSite,
      y: number,
      reach: number,
      make: () => Block[],
      permanent = false,
      ruins = false,
    ) => {
      keep.add(id)
      if (this.plots.has(id)) return
      const boxes = plans.get(id) ?? make()
      if (permanent) plans.set(id, boxes)
      const district = new District(id, site, boxes, y, this.shared)
      this.plots.set(id, { site, reach, boxes: district.boxes, district, ruins })
    }
    for (const c of centres) {
      const sites = basinsIn(this.ground.seed, c.x, c.z, 2130, this.noise)
      posts({ cx: c.x, cz: c.z, sites }, (p) => this.posts.set(p.id, p))
      for (const site of sites) if (inRange(site, c, 1870)) pans.set(coordinates(site), site)
      const x = Math.round(c.x / 440),
        z = Math.round(c.z / 440)
      for (let a = x - 2; a <= x + 2; a++)
        for (let b = z - 2; b <= z + 2; b++) {
          const key = this.ground.seed + '/' + a + ',' + b
          let group = stationCache.get(key)
          if (!group) {
            group = district(this.ground.seed, a, b)
            if (stationCache.size >= 4096) stationCache.delete(stationCache.keys().next().value!)
            stationCache.set(key, group)
          }
          for (const s of group) this.stations.set(s.id, s)
        }
    }
    if (w && nearby(cache, 1490)) {
      const level = this.ground.sample(cache.x + 0.96, cache.z)
      add('pass', fixed(cache), level, 4, () => [
        { x: 0, z: 0, a: 0.67, b: 1.41, low: level - 0.2, high: level + 1.01 },
      ])
    }
    if (w && nearby(city, 3090)) {
      for (const [i, station] of emplacements.entries()) {
        if (overrun(w, this.time, i)) continue
        for (const [asset, p] of station.entries()) {
          const id = defenceId(defence, i, asset)
          add(
            id,
            fixed(p),
            p.y,
            13,
            () => [{ x: 0, z: 0, a: p.a, b: p.b, low: p.y - 0.15, high: p.y + p.h }],
            true,
          )
        }
      }
    }
    if (nearby(south, 1590))
      add('camp', fixed(south), cityLevel, 217, () => councilPlan(false).boxes, true)
    for (const [i, b] of burrows.entries())
      if (nearby(b, 1850))
        add('g' + i, { ...fixed(b), cos: b.turn }, b.level, 215, () => precinct(b), true)
    const cityPlan = (
      key: string,
      u: number,
      v: number,
      reach: number,
      make: () => { boxes: Block[] },
    ) => {
      const at = { x: city.x + u, z: city.z + v }
      if (nearby(at, 1670 + reach)) add(key, fixed(at), cityLevel, reach, () => make().boxes, true)
    }
    for (let i = 0; i < 7; i++) cityPlan('a' + i, 0, 0, 660, () => districtPlan(i))
    cityPlan('w0', 0, 0, 2950, walls)
    cityPlan('w1', citadelX, 0, 670, citadel)
    for (const [i, b] of boroughs.entries()) cityPlan('b' + i, b.x, b.z, 230, () => streets(b))
    for (const [key, b] of pans) {
      if (!b.rich) add('y' + key, b, b.level, 200, () => industrialFloor(b.level, b.yard))
      else if (this.destroyed(b.x, b.z))
        add('y' + key, b, b.level, 166, () => remains(b.level).boxes, false, true)
      else if (!this.machines.has(key))
        this.machines.set(
          key,
          machinery(
            b,
            this.ground,
            this.shared,
            () => this.war?.occupied ?? Infinity,
            () => this.war?.victory ?? Infinity,
          ),
        )
    }
    for (const key of this.machines.keys())
      if (!pans.has(key) || keep.has('y' + key)) this.machines.delete(key)
    for (const s of waterStores(pans.values())) if (nearby(s, 1050)) this.stations.set(s.id, s)
    for (const s of this.stations.values()) {
      const y = this.ground.sample(s.x, s.z)
      add('p' + coordinates(s), fixed(s), y, 3, () => [
        { x: 0, z: -0.162, a: 0.452, b: 0.312, low: y - 0.15, high: y + 2.69 },
      ])
    }
    for (const s of [...buriedLoot(), ...Array.from(pans.values()).flatMap(camp)]) {
      if (!nearby(s, 1050)) continue
      const id = 's' + coordinates(s),
        suit = s.id === 'stillsuit'
      this.racks.set(id, s)
      const y = this.ground.sample(s.x, s.z)
      const angle = (chamber(s.x, s.z)?.turn === -1 ? Math.PI : 0) - (suit ? 0.44 : 0)
      add(id, { x: s.x, z: s.z, cos: Math.cos(angle), sin: -Math.sin(angle) }, y, 3, () => [
        {
          x: 0,
          z: 0,
          a: suit ? 0.74 : 0.705,
          b: suit ? 0.46 : 0.536,
          low: y - 0.15,
          high: y + (suit ? 2.38 : 1.735),
        },
      ])
    }
    for (const id of this.plots.keys()) if (!keep.has(id)) this.plots.delete(id)
  }
  syncDamage() {
    for (const p of this.plots.values()) p.district.sync(this.time)
  }
  floor(x: number, z: number) {
    return this.ground.sample(x, z) + groundRise(this.waves, this.ground, x, z)
  }
  update(time: number, observers: Point[], worm: Worm, dt: number) {
    this.time = time
    const target = released(this.shared)
    const age = time - (this.shared.releasedAt ?? -Infinity)
    if (target && !this.crater) this.crater = targetPoint(target)
    if (this.crater) {
      this.radius = wavefront(Math.min(sweepSeconds, age))
      for (const { site } of this.machines.values())
        if (this.destroyed(site.x, site.z)) this.signature = ''
    }
    this.refresh(observers)
    this.hulls.length = this.sounds.length = 0
    for (const [id, p] of this.plots) {
      p.district.step(time, p.ruins ? undefined : this.crater, age)
      p.district.changed.clear()
    }
    const f = this.plane
    if (!f.active && !f.wrecked) {
      f.settle(this.floor(f.ship.x, f.ship.z))
      const { site, boxes } = f.dock
      if (!this.dock || this.dock.site.x !== site.x || this.dock.site.z !== site.z)
        this.dock = new District('dock', { ...site }, boxes, boxes[0].low, this.shared)
    } else this.dock = undefined
    for (const m of this.machines.values()) {
      m.step(time, this.waves)
      if (!m.engine.stopped) this.hulls.push(m.truck)
      if (!m.engine.grounded) this.hulls.push(m.aircraft)
      this.sounds.push(m.engine)
    }
    if (f.sentry.live) this.hulls.push(f.hull)
    if (dt > 0) cutting(this.ground, this.sounds, worm, time, dt)
  }
  bite() {
    for (const w of this.waves)
      if (w.bites) {
        for (const plot of this.plots.values())
          if (inRange(w, plot.site, plot.reach + w.r * 1.6)) plot.district.bite(w, this.time)
        this.dock?.bite(w, this.time)
      }
    if (this.waves.some((w) => w.bites))
      consumeHarvesters(this.shared, this.time, this.sounds, this.waves)
  }
  collide(p: Direction, radius = 0.38) {
    if (this.war) for (const i of this.war.lost) resolve(p, falls[i], radius)
    for (const plot of this.plots.values()) resolve(p, plot, radius)
    for (const m of this.machines.values()) resolve(p, m, radius)
    if (!this.plane.active && !this.plane.consumed) resolve(p, this.plane.dock, radius)
  }
  trace(p: Direction, v: Direction, range: number, ignoreDock = false) {
    if (this.war) for (const i of this.war.lost) range = obstruction(p, v, range, falls[i])
    for (const plot of this.plots.values()) range = obstruction(p, v, range, plot)
    for (const m of this.machines.values()) range = obstruction(p, v, range, m)
    if (!ignoreDock && !this.plane.active && !this.plane.consumed)
      range = obstruction(p, v, range, this.plane.dock)
    return range
  }
  readonly hit: HitStructure = (p, force, beam) => {
    const report: DamageReport = { hits: 0, lost: 0 }
    for (const plot of this.plots.values())
      if (inRange(p, plot.site, plot.reach + 34)) plot.district.impact(p, force, this.time, report, beam)
    this.dock?.impact(p, force, this.time, report, beam)
    return report
  }
  // Trace the sun at a lower frequency than walking. A dedicated server
  // never has to ask the browser how much shade the player is standing in.
  sunlight(p: Direction, sun: Direction) {
    if (sun.y <= 0 || shelter(p.x, p.y + 1, p.z) > 0.16) return 0
    if (this.trace({ x: p.x, y: p.y + 1.26, z: p.z }, sun, 310) < 310) return 0
    for (let t = 1; t < 1250 && sun.y * t < 750; t += Math.max(1.1, t * 0.08)) {
      if (this.ground.sample(p.x + t * sun.x, p.z + t * sun.z) > p.y + 0.4 + t * sun.y) return 0
    }
    return 1
  }
}
