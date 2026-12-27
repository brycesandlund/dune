import { falls, cache, emplacements, defenceId, fleetAt, overrun } from '../src/campaign/cover.ts'
import { councilPlan } from '../src/campaign/refuge.ts'
import { currentWatch, relievedGates, settlementControl } from '../src/campaign/people.ts'
import { occupied } from '../src/campaign/house.ts'
import { south, latitude, belt, rangeTo } from '../src/campaign/atlas.ts'
import { Ground } from './ground.ts'
import { sweptContact } from '../src/airspace.ts'
import { Flight, landingPads } from '../src/flight.ts'
import {
  shelter,
  city,
  cityLevel,
  crewCamp,
  armory,
  chamber,
  buriedLoot,
  burrows,
  fixturePoint,
  type Find,
} from '../src/landmarks.ts'
import { basinsIn, noiseSeed, type Basin } from '../src/geography.ts'
import { waterStores } from '../src/provisions.ts'
import { district, surveySpacing, type Site } from '../src/sites.ts'
import { District, type DamageReport, type HitStructure } from '../src/structures.ts'
import { targetPoint, wavefront, sweepSeconds } from '../src/strikes.ts'
import { released, type Journey } from '../src/journey.ts'
import { ladderAt } from '../src/works/access.ts'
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
  readonly fleet: Flight[]
  private noise: ReturnType<typeof noiseSeed>
  private signature = ''
  private time = 0
  private radius = 0
  private crater?: Point
  private plots = new Map<string, Plot>()
  private machines = new Map<string, ReturnType<typeof machinery>>()
  private docks = new Map<Flight, District>()
  readonly stations = new Map<string, Site>()
  provisions = 1
  readonly racks = new Map<string, Find>()
  // The northern campaign has a finite core plus outposts the occupation
  // actually deploys. Crossing a streaming boundary cannot erase a post.
  readonly outposts = new Map<string, Basin>()
  readonly posts = new Map<string, Posting>()
  readonly hulls: Hull[] = []
  readonly sounds: EngineSound[] = []
  waves: WormView[] = []
  constructor(seed: number, shared: Journey, outposts?: Basin[]) {
    this.ground = new Ground(seed)
    this.noise = noiseSeed(seed)
    for (const b of basinsIn(seed, city.x, city.z, 3000, this.noise))
      if (rangeTo(b, city) <= 3000) this.outposts.set(coordinates(b), b)
    // Discard saved garrisons whose site moved with the wider desert grid.
    for (const b of outposts ?? []) {
      const key = coordinates(b)
      if (this.outposts.has(key)) continue
      const site = basinsIn(seed, b.x, b.z, 1, this.noise).find((s) => coordinates(s) === key)
      if (site) this.outposts.set(key, site)
    }
    this.shared = shared
    this.fleet = landingPads.map((_, i) => {
      const flight = new Flight(shared, this.ground, i)
      flight.stores.flight = flight.ship
      return flight
    })
    this.plane = this.fleet[0]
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
    const holding = w && occupied(w, this.time)
    const control = settlementControl(w, this.time)
    const signature =
      this.provisions +
      '|' +
      Array.from(keys).sort().join(';') +
      control +
      relievedGates(w, this.time) +
      (holding ? '|occupied' : '') +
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
      posts({ cx: c.x, cz: c.z, sites }, (post) => {
        const p = currentWatch(post, w, this.time)
        this.posts.set(p.id, p)
      })
      for (const site of sites) {
        if (!inRange(site, c, 1870)) continue
        const key = coordinates(site)
        pans.set(key, site)
        if (holding && latitude(site.x, site.z) < belt && rangeTo(site, c) <= 1090)
          this.outposts.set(key, site)
      }
      const x = Math.round(c.x / surveySpacing),
        z = Math.round(c.z / surveySpacing)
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
        { x: 0, z: -0.162, a: 0.452, b: 0.312, low: y - 0.15, high: y + 0.84 },
      ])
    }
    for (const s of [
      ...buriedLoot(),
      ...armory(control),
      ...Array.from(pans.values()).flatMap((b) => crewCamp(b, this.provisions, control)),
    ]) {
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
    for (const f of this.fleet) {
      if (f.active || f.wrecked) {
        this.docks.delete(f)
        continue
      }
      f.settle(this.floor(f.ship.x, f.ship.z))
      const { site, boxes } = f.dock
      const old = this.docks.get(f)
      if (
        !old ||
        old.site.x !== site.x ||
        old.site.z !== site.z ||
        old.site.cos !== site.cos ||
        old.site.sin !== site.sin
      )
        this.docks.set(f, new District(f.dockId, { ...site }, boxes, boxes[0].low, this.shared))
      if (this.crater && this.destroyed(site.x, site.z))
        (this.shared.damage ??= {})[f.dockId + '.0'] = 100
    }
    for (const m of this.machines.values()) {
      m.step(time, this.waves)
      if (!m.engine.stopped) this.hulls.push(m.truck)
      if (!m.engine.grounded) this.hulls.push(m.aircraft)
      this.sounds.push(m.engine)
    }
    this.plane.placeSentry(time)
    if (this.plane.sentry.live) this.hulls.push(this.plane.hull)
    if (dt > 0) cutting(this.ground, this.sounds, worm, time, dt)
  }
  bite() {
    for (const w of this.waves)
      if (w.bites) {
        for (const plot of this.plots.values())
          if (inRange(w, plot.site, plot.reach + w.r * 1.6)) plot.district.bite(w, this.time)
        for (const dock of this.docks.values()) dock.bite(w, this.time)
      }
    if (this.waves.some((w) => w.bites))
      consumeHarvesters(this.shared, this.time, this.sounds, this.waves)
  }
  ladder(p: Direction) {
    return ladderAt(p, this.machines.values()) ?? ladderAt(p, this.plots.values())
  }
  collide(p: Direction, radius = 0.38) {
    if (this.war) for (const i of this.war.lost) resolve(p, falls[i], radius)
    for (const plot of this.plots.values()) resolve(p, plot, radius)
    for (const m of this.machines.values()) resolve(p, m, radius)
    for (const f of this.fleet) if (f.stopped && !f.consumed) resolve(p, f.dock, radius)
  }
  // The centre rays in Flight handle terrain following. Test the full
  // extended wings against solids, including off-axis towers and gantries.
  // Ignore overlap at the start so blades can unfold on a crowded pad.
  sweepAircraft(shape: Structure, move: Direction) {
    const fixed = { x: 0, y: 0, z: 0 }
    let impact = 0
    const check = (obstacle: Structure) => {
      impact = Math.max(impact, sweptContact(shape, move, obstacle, fixed, true))
    }
    if (this.war) for (const i of this.war.lost) check(falls[i])
    for (const plot of this.plots.values()) check(plot)
    for (const m of this.machines.values()) check(m)
    for (const f of this.fleet) if (!f.active && !f.consumed) check(f.dock)
    return impact
  }
  trace(p: Direction, v: Direction, range: number, ignoreDock?: Flight) {
    if (this.war) for (const i of this.war.lost) range = obstruction(p, v, range, falls[i])
    for (const plot of this.plots.values()) range = obstruction(p, v, range, plot)
    for (const m of this.machines.values()) range = obstruction(p, v, range, m)
    for (const f of this.fleet)
      if (f !== ignoreDock && !f.active && !f.consumed) range = obstruction(p, v, range, f.dock)
    return range
  }
  readonly hit: HitStructure = (p, force, beam) => {
    const report: DamageReport = { hits: 0, lost: 0 }
    for (const plot of this.plots.values())
      if (inRange(p, plot.site, plot.reach + 34)) plot.district.impact(p, force, this.time, report, beam)
    for (const [f, dock] of this.docks) if (!f.active) dock.impact(p, force, this.time, report, beam)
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
