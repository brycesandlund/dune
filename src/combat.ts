import { ammunition, isGun, loadRounds, magazine, type Reload, type Gun } from './stores.ts'
import { alertWitnesses, expireAlarms, pursuing } from './people/alarm.ts'
import type { FieldLife, Quarry } from './campaign/fieldLife.ts'
import type { Direction as Point } from './cycle.ts'
import type { HitStructure, Force } from './structures.ts'
import { clamp } from './geography.ts'
import { contact, punchSeconds } from './melee.ts'
import { blade, weapons, type Weapon } from './arms.ts'
import { award, has, fallen, recordFall, type Journey } from './journey.ts'
import { yawDelta, type Person } from './people/patrol.ts'
import { obstruction, type Structure } from './works/space.ts'

// Surface coordinates stay on the struck part even as it moves
// independently from the aircraft (for example, a beating wing).
export interface ShieldContact {
  part: number
  local: Point
}
export interface Hull extends Structure {
  id: string
  title: string
  shield?: boolean
  fieldTrace?: (
    origin: Point,
    direction: Point,
    range: number,
  ) => { range: number; contact: ShieldContact } | undefined
  time: number
  strength: number
}
export interface Battlefield {
  war?: Journey['war']
  sample: (x: number, z: number) => number
  trace: (origin: Point, dir: Point, range: number) => number
  people: Map<string, Person>
  fieldLife?: FieldLife
  hulls: Hull[]
  hit?: HitStructure
  // A room shares damage to machines and the fate of guards. A traveller
  // hit is resolved by their own shield and recovery state.
  history?: Journey
  aircraft?: Pick<Journey, 'ordnance'>
  time?: () => number
  reloaded?: () => void
  loot?: (who: Person | Quarry) => void
  hullHealth?: Map<string, number>
  harm?: (person: Person, amount: number, melee: boolean) => boolean
  guarding?: (person: Person) => boolean
}
export interface Walker extends Point {
  yaw: number
  pitch: number
  eye: number
  bob: number
  mounted?: boolean
}
export type Effect =
  Weapon | 'punch' | 'shield' | 'blast' | 'impact' | 'order' | 'crash' | 'atomic' | 'collapse'
export type Deflection =
  { hull: string; contact?: ShieldContact; pierced: boolean } | { direction: Point; holder?: string }

export interface Flash {
  kind: Effect
  from: Point
  to: Point
  size?: number
  field?: Deflection
  mine: boolean
  remaining: number
  duration: number
}
export interface Missile {
  tip: Point
  aim: Point
  range: number
}

export const offset = (p: Point, d: Point, t: number) => ({
  x: p.x + t * d.x,
  y: p.y + t * d.y,
  z: p.z + t * d.z,
})
export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z, b.y - a.y)
const up = (p: Point, h: number) => ({ x: p.x, y: p.y + h, z: p.z })
export function toward(a: Point, b: Point) {
  const d = distance(a, b) || 0.001
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d, z: (b.z - a.z) / d }
}
export function reticle(yaw: number, pitch: number) {
  return { x: Math.sin(yaw) * Math.cos(pitch), y: -Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) }
}
// A column of overlapping spheres allows shots between the head and
// shoulder without assigning a full rectangular hit box to the face.
function hit(p: Point, d: Point, c: Point, r: number) {
  const x = c.x - p.x,
    y = c.y - p.y,
    z = c.z - p.z
  const t = x * d.x + y * d.y + z * d.z
  if (t <= 0) return Infinity
  const h = r * r - (x * x + y * y + z * z - t * t)
  return h >= 0 ? Math.max(0.001, t - Math.sqrt(h)) : Infinity
}
export type Sightline = Pick<Battlefield, 'sample' | 'trace'>
export function cover(world: Sightline, p: Point, v: Point, max: number) {
  const range = world.trace(p, v, max)
  // Walk the same height field as the player. Resolve the last metre
  // more closely so muzzle sparks stay on the surface.
  let last = 0
  for (let t = 0.24; t < range; t += t < 22 ? 0.32 : t < 97 ? 0.83 : 1.9) {
    if (p.y + t * v.y <= world.sample(p.x + t * v.x, p.z + t * v.z)) {
      let hi = t
      for (let k = 0; k < 6; k++) {
        const m = 0.5 * (hi + last)
        if (p.y + m * v.y <= world.sample(p.x + m * v.x, p.z + m * v.z)) hi = m
        else last = m
      }
      return last
    }
    last = t
  }
  return range
}
const silhouette = [
  [1.666, 0.179],
  [1.32, 0.303],
  [0.95, 0.252],
  [0.602, 0.229],
  [0.244, 0.224],
] as const
// Fur, ears and wing tips should not require pixel-perfect aim. Ignore
// the long tail and use a little more tolerance around small moving prey.
function hitQuarry(q: Quarry, p: Point, v: Point, edge: number) {
  const sn = Math.sin(q.yaw),
    cs = Math.cos(q.yaw)
  const test = (height: number, r: number, ahead = 0, side = 0) =>
    hit(
      p,
      v,
      {
        x: q.x + q.scale * (sn * ahead + cs * side),
        y: q.y + q.scale * height,
        z: q.z + q.scale * (cs * ahead - sn * side),
      },
      r * q.scale + edge,
    )
  switch (q.kind) {
    case 'mouse':
      return test(0.11, 0.145)
    case 'fox':
      return Math.min(test(0.254, 0.2, -0.126), test(0.294, 0.195, 0.126), test(0.42, 0.147, 0.263))
    case 'hawk':
      return Math.min(test(0, 0.29), test(0, 0.211, 0, 0.39), test(0, 0.211, 0, -0.39))
    case 'human':
      return Math.min(...silhouette.map(([h, r]) => test(h, r)))
  }
}
export function traceShot(
  world: Battlefield,
  p: Point,
  v: Point,
  max: number,
  edge = 0,
  compensate = true,
) {
  let range = cover(world, p, v, max)
  let person: Person | undefined,
    hull: Hull | undefined,
    contact: ShieldContact | undefined,
    head = false
  for (const object of world.hulls) {
    const trace = object.shield ? object.fieldTrace : undefined
    const hit = trace?.(p, v, max)
    const h = trace ? (hit?.range ?? max) : obstruction(p, v, max, object)
    if (h < max && h <= range + 0.002) {
      range = h
      hull = object
      contact = hit?.contact
    }
  }
  for (const who of world.people.values()) {
    if (who.hp <= 0 || distance(p, who) > range + 2) continue
    const scale = who.scale
    for (const [h, r] of silhouette) {
      const t = hit(p, v, who.target(h), r * scale + edge)
      if (t >= range) continue
      range = t
      head = h > 1.54
      hull = undefined
      contact = undefined
      person = who
    }
  }
  let quarry: Quarry | undefined
  const life = world.fieldLife
  life?.visit(p, range, (q) => {
    let t = hitQuarry(q, p, v, edge)
    if (t >= range && compensate && q.kind !== 'human')
      t = life.recentHit(q.id, (old) => hitQuarry(old, p, v, edge))
    if (t >= range) return
    range = t
    head = q.kind === 'human' && p.y + t * v.y - q.y > 1.54 * q.scale
    person = undefined
    hull = undefined
    contact = undefined
    quarry = q
  })
  return { range, person, quarry, hull, contact, head, point: offset(p, v, range) }
}
export class Battle {
  readonly world: Battlefield
  readonly j: Journey
  private save: () => void
  private tell: (line: string, ms?: number) => void
  private sound: (fx: Flash) => void
  private damage = new Map<string, number>()
  private target = new WeakMap<Person, Point>()
  private pursuit = new WeakMap<Person, number>()
  readonly flashes: Flash[] = []
  readonly rockets: Missile[] = []
  cooldown = 0
  recovery = 0
  injury = 0
  hitMarker = 0
  attack = 0
  stab = false
  punching = false
  private edge?: Weapon | 'punch'
  private burn?: {
    beam: Flash
    hit: Set<Person | string>
    structures: Set<string>
    sight?: { position: Point; rotation: Point }
  }
  // Aircraft stores stay with the shared ship when pilots change.
  private rounds(gun: Gun, air: boolean) {
    const stock = air
      ? ((this.world.aircraft ?? this.world.history ?? this.j).ordnance ??= {})
      : (this.j.ammo ??= {})
    return (stock[gun] ??= ammunition(stock, gun, air))
  }
  reloading?: Reload
  reload(gun = this.j.equipped, air = false) {
    if (!isGun(gun) || this.reloading || this.j.defeat) return
    const rounds = this.rounds(gun, air)
    const { size, seconds } = magazine(gun, air)
    if (rounds.loaded >= size || !rounds.spare) return
    this.reloading = { gun, air, left: seconds }
  }
  private chamber(gun: Gun, air: boolean) {
    if (this.reloading) return false
    const rounds = this.rounds(gun, air)
    if (!rounds.loaded) {
      this.reload(gun, air)
      return false
    }
    rounds.loaded--
    if (!rounds.loaded) this.reload(gun, air)
    return true
  }
  cancelAttack() {
    this.reloading = undefined
    this.edge = undefined
    this.punching = false
    if (this.burn) this.burn.beam.remaining = 0
    this.burn = undefined
  }
  hot = 0
  private warning = 0
  private count = 0
  constructor(
    world: Battlefield,
    j: Journey,
    save: () => void,
    tell: (line: string, ms?: number) => void,
    sound: (fx: Flash) => void,
  ) {
    this.world = world
    if (world.hullHealth) this.damage = world.hullHealth
    this.j = j
    this.save = save
    this.tell = tell
    this.sound = sound
  }
  flash(
    kind: Effect,
    from: Point,
    to: Point,
    duration: number,
    mine = false,
    field?: Deflection,
    size?: number,
  ) {
    const event = { kind, from, to, mine, duration, remaining: duration, field, size }
    this.flashes.push(event)
    this.sound(event)
    return event
  }
  wound(amount: number, p: Point, close = false, shield = this.j.shield, source?: Point) {
    if (shield && !close) {
      const at = { x: p.x, y: p.y + 1.35, z: p.z }
      const direction = source ? toward(at, source) : { x: 0, y: 0, z: 1 }
      this.flash('shield', at, at, 0.74, false, { direction })
      return
    }
    this.injure(amount, 'combat')
  }
  // A shield deflects gunfire. It cannot cushion a fall.
  land(damage: number, cause: 'fall' | 'crash' = 'fall') {
    if (damage <= 0) return
    this.injure(damage, cause)
    if (!this.j.defeat) this.tell('Hard landing  ·  Injured', 2200)
  }
  private injure(amount: number, cause: 'combat' | 'fall' | 'crash') {
    this.injury = clamp(this.injury + amount)
    this.recovery = 4
    if (this.injury >= 1) this.j.defeat = cause
  }
  private alarm(who: Person | Quarry) {
    if (!this.world.time) return
    const raised = alertWitnesses(this.j, this.world.people.values(), who, this.world.time())
    if (raised && this.warning <= 0) {
      this.warning = 6
      this.tell('Alarm raised  ·  Locals are pursuing you', 2200)
    }
  }
  private hurt(who: Person | Quarry, amount: number, melee = false) {
    if ('kind' in who) {
      const killed = this.world.fieldLife?.hurt(who, amount)
      if (who.kind === 'human') this.alarm(who)
      this.hitMarker = killed ? 0.46 : 0.21
      if (killed) {
        if (who.kind === 'human') this.world.loot?.(who)
        this.save()
      }
      return
    }
    if (who.hp <= 0) return
    this.hitMarker = 0.21
    if (this.world.harm?.(who, amount, melee)) return
    who.hp -= amount
    who.hurt = 0.43
    who.alert = 2
    who.order = undefined
    who.stunned = 0.23
    this.alarm(who)
    if (who.hp <= 0 && award(this.world.history ?? this.j, recordFall(who.post.id, who))) {
      this.hitMarker = 0.46
      this.world.loot?.(who)
      this.save()
    }
  }
  // A contact by a remotely piloted dart follows ordinary shield, alarm,
  // hit marker and kill rules, with no damage to structures.
  sting(at: Point, victim?: Person | Quarry) {
    this.flash('impact', at, at, 0.28)
    if (victim) this.hurt(victim, 2)
  }
  private structural(at: Point, weapon: Force, beam?: Set<string>, mine = true) {
    const hit = this.world.hit?.(at, weapon, beam)
    if (!hit?.hits) return
    if (mine) this.hitMarker = hit.lost ? 0.43 : 0.17
    // The main surge supplies its own dust. Local impacts can throw up
    // several individual ground clouds, limited during sweeping fire.
    let budget = 7 - this.flashes.filter((f) => f.kind === 'collapse').length
    for (const d of hit.debris ?? []) {
      if (d.airframe) this.flash('crash', d.at, d.at, 4.75)
      else if (budget-- > 0)
        this.flash('collapse', d.at, d.at, 1.91 + d.duration * 1.37, false, undefined, d.size)
    }
    this.save()
  }
  // Stray fire can chip the facade behind a target. Trace the missed
  // shot as well, so an intact barricade catches it on the correct side.
  incoming(weapon: Weapon, from: Point, to: Point, duration: number, hit: boolean) {
    let landed = hit
    if (weapon === 'lasgun' || weapon === 'maula') {
      const dir = toward(from, to)
      const d = distance(from, to)
      const limit = hit ? d : d + Math.min(48, weapons[weapon].range * 0.24)
      const trace = cover(this.world, from, dir, limit)
      if (trace < limit - 0.01) {
        to = offset(from, dir, trace)
        this.structural(to, weapon, undefined, false)
        landed = false
      } else if (!hit) to = offset(from, dir, limit)
    }
    this.flash(weapon, from, to, duration)
    return landed
  }
  private strikeHull(hull: Hull, weapon: Weapon, at: Point, contact?: ShieldContact) {
    const key = 'wreck/' + hull.id
    if ((this.world.history ?? this.j).marks.some((k) => k.startsWith(key + '@'))) return
    if (hull.shield) {
      this.flash('shield', at, at, 0.91, false, {
        hull: hull.id,
        contact,
        pierced: weapon === 'launcher',
      })
    }
    if (hull.shield && weapon !== 'launcher') {
      this.tell('Shielded  ·  Try the rocket tube', 1600)
      return
    }
    const force = weapon === 'launcher' ? 1 : weapon === 'cutter' ? 1.7 : 0
    if (!force) {
      this.tell('Armoured  ·  Use heavy weapons', 1300)
      return
    }
    const remaining = (this.damage.get(key) ?? hull.strength) - force
    this.hitMarker = 0.22
    if (remaining <= 0) {
      award(this.world.history ?? this.j, key + '@' + hull.time.toFixed(3))
      this.flash('crash', at, at, 4.75)
      this.structural(at, 'crash')
      this.tell(hull.title + ' disabled', 2300)
      this.save()
    } else {
      this.damage.set(key, remaining)
      this.flash('blast', at, at, 2.18)
    }
  }
  // A quick melee attack never changes inventory or borrows blade training.
  punch(p: Walker) {
    if (p.mounted || this.cooldown > 0 || this.reloading || this.j.defeat) return
    this.cooldown = this.attack = punchSeconds
    this.punching = true
    this.stab = false
    this.edge = 'punch'
  }
  shoot(p: Walker, gun = this.j.equipped, sight?: { position: Point; rotation: Point }, stab = false) {
    if (!gun || this.cooldown > 0 || this.j.defeat) return
    if (isGun(gun) && !this.chamber(gun, !!p.mounted)) return
    const w = weapons[gun],
      edged = blade(gun),
      master = edged && has(this.j, 'blade')
    this.cooldown = w.period * (master ? 0.74 : 1)
    this.attack = this.cooldown
    this.stab = edged && stab
    if (edged) {
      this.edge = gun
      return
    }
    // Fire along the sight line the player actually saw, including neck
    // lean, breath and motion. A flash keeps the eye position at release.
    const eye = sight ? up(sight.position, 0) : up(p, p.eye + p.bob)
    const aim = sight ? reticle(sight.rotation.y, sight.rotation.x) : reticle(p.yaw, p.pitch)
    if (gun === 'cutter') {
      const beam = this.flash(gun, eye, offset(eye, aim, w.range), 0.91, true)
      this.burn = { beam, hit: new Set(), structures: new Set(), sight }
      this.cut(p)
      return
    }
    const shot = traceShot(this.world, eye, aim, w.range)
    const { person, hull, head, point } = shot
    if (gun === 'launcher') this.rockets.push({ tip: eye, aim, range: w.range })
    this.flash(gun, eye, point, 0.105, true)
    if (gun === 'launcher') return
    const victim = person ?? shot.quarry
    if (victim) this.hurt(victim, w.power * (head ? 1.8 : 1))
    else if (hull) this.strikeHull(hull, gun, point, shot.contact)
    else if ((gun === 'lasgun' || gun === 'maula') && shot.range < w.range) this.structural(point, gun)
    if (!victim && !hull?.shield && shot.range < w.range) this.flash('impact', point, point, 0.25)
  }

  private swing(p: Walker, gun: Weapon | 'punch') {
    if (gun === 'punch') {
      const eye = up(p, p.eye + p.bob)
      const shot = traceShot(this.world, eye, reticle(p.yaw, p.pitch), 1.14, 0.17)
      const victim = shot.person ?? shot.quarry
      this.flash('punch', eye, shot.point, 0.16, true, undefined, victim ? 1 : 0)
      if (victim) this.hurt(victim, 0.085, true)
      return
    }
    const w = weapons[gun],
      trained = has(this.j, 'blade')
    const eye = up(p, p.eye + p.bob)
    const sweep = (trained ? 0.63 : 0.39) * (this.stab ? 0.55 : 1)
    const shot = traceShot(
      this.world,
      eye,
      reticle(p.yaw, p.pitch),
      w.range + (this.stab ? 0.29 : 0),
      sweep,
    )
    this.flash(gun, eye, shot.point, 0.23, true)
    const victim = shot.person ?? shot.quarry
    if (victim) this.hurt(victim, w.power * (trained ? 1.85 : 1) * (this.stab ? 1.23 : 1), true)
  }
  // Sweep the live beam over the scene. Each target absorbs at most one
  // pulse, regardless of frame rate or time spent over a shield.
  private cut(p: Walker) {
    if (!this.burn) return
    const { beam, sight, hit } = this.burn
    if (beam.remaining <= 0) {
      this.burn = undefined
      return
    }
    const eye = sight ? up(sight.position, 0) : up(p, p.eye + p.bob)
    const aim = sight ? reticle(sight.rotation.y, sight.rotation.x) : reticle(p.yaw, p.pitch)
    const shot = traceShot(this.world, eye, aim, weapons.cutter.range)
    const { person, hull, point } = shot
    beam.from = eye
    beam.to = point
    // Moving hulls are rebuilt each tick. A beam can cut across several
    // vehicles but must charge each vehicle only once per pulse.
    const victim = person ?? shot.quarry
    const target = person ?? shot.quarry?.id ?? hull?.id
    if (!target && shot.range < weapons.cutter.range)
      this.structural(point, 'cutter', this.burn.structures)
    if (target && !hit.has(target)) {
      hit.add(target)
      if (victim) this.hurt(victim, weapons.cutter.power * (shot.head ? 1.8 : 1))
      else if (hull) this.strikeHull(hull, 'cutter', point, shot.contact)
    }
  }
  private advanceRockets(dt: number, p: Walker) {
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i],
        next = Math.min(dt * 136, r.range)
      const h = traceShot(this.world, r.tip, r.aim, next, 0, false)
      r.range -= next
      r.tip = h.point
      if (h.range >= next && r.range > 0) continue
      this.rockets.splice(i, 1)
      const at = h.point
      this.structural(at, 'launcher')
      this.flash('blast', at, at, 2.18)
      for (const who of this.world.people.values()) {
        const d = distance(at, up(who, 1))
        if (d < 12) this.hurt(who, 1.75 * (1 - d / 12))
      }
      this.world.fieldLife?.visit(at, 12, (q) => {
        const d = distance(at, up(q, q.kind === 'human' ? 1 : 0.14))
        if (d < 12) this.hurt(q, 1.75 * (1 - d / 12))
      })
      const d = distance(at, up(p, 1))
      if (d < 9) this.wound(1.35 * (1 - d / 9), p, false, this.j.shield, at)
      if (h.hull) this.strikeHull(h.hull, 'launcher', at, h.contact)
    }
  }
  // Sensor checks are shared by target selection and aiming. Cache the
  // expensive height-field walk briefly, but never use stale cover to
  // authorize an actual hit.
  private sightings = new WeakMap<Person, { time: number; clear: boolean }>()
  spot(who: Person, p: Walker, fresh = false) {
    const d = distance(who, p)
    const range = blade(who.post.weapon) ? 42 : Math.min(160, weapons[who.post.weapon].range)
    if (d > range || who.hp <= 0 || who.stunned > 0 || who.disarmed || who.order || who.footing.down)
      return false
    const time = this.world.time?.()
    const last = this.sightings.get(who)
    if (time !== undefined && last && time - last.time < 0.12 && !fresh) return last.clear
    const eye = up(who, 1.46),
      chest = up(p, p.eye * 0.72)
    const length = distance(eye, chest)
    const clear = cover(this.world, eye, toward(eye, chest), length) >= length - 0.05
    if (time !== undefined) this.sightings.set(who, { time, clear })
    return clear
  }
  private guard(who: Person, p: Walker, dt: number) {
    const d = distance(who, p)
    if (!this.j.shield && d > 2.1 && who.strike === 0) who.drewBlade = false
    const close = blade(who.held)
    const far = close ? 2.04 : Math.min(160, weapons[who.post.weapon].range)
    const ready = !who.footing.down && !who.disarmed && who.stunned <= 0 && !who.order
    const face = Math.abs(yawDelta(Math.atan2(p.x - who.x, p.z - who.z), who.yaw))
    const chest = up(p, p.eye * 0.72),
      eye = up(who, 1.46)
    const visible =
      ready && this.spot(who, p, who.cooldown <= 0 && who.alert > 0 && d <= far && face <= 0.75)
    who.aiming += (Number(visible) - who.aiming) * (1 - Math.exp(-6 * dt))
    if (!visible) {
      if (who.alert > 0) {
        const lost = (this.pursuit.get(who) ?? 0) + dt
        this.pursuit.set(who, lost)
        if (lost > 2.3 || (!ready && who.order)) who.alert = 0
      }
      this.target.delete(who)
      return
    }
    this.pursuit.set(who, 0)
    this.hot = 3
    if (who.alert === 0 && this.warning <= 0) {
      this.warning = 6
      this.tell(close ? 'Blade drawn   ·   ' + who.label : 'Incoming fire   ·   ' + who.label, 1850)
      this.flash('order', eye, chest, 0.18)
    }
    who.alert = close ? 4 : 2
    // Track during the whole reload. Freezing the point of aim 340 ms
    // early used to guarantee a miss against almost any lateral motion.
    const tracking = this.target.get(who) ?? { ...chest }
    const response = 1 - Math.exp(-dt * (who.post.sardaukar ? 20 : 14))
    tracking.x += (chest.x - tracking.x) * response
    tracking.y += (chest.y - tracking.y) * response
    tracking.z += (chest.z - tracking.z) * response
    this.target.set(who, tracking)
    if (who.cooldown > 0 || d > far || face > 0.75) return
    const melee = d < 2.05
    if (melee && !close) who.drewBlade = true
    const shot = who.held
    const phase = ++this.count * 2.39996 + who.post.x * 2.19 + who.post.z * 0.31
    const spread = 0.56 * Math.sin(phase) + 0.44 * Math.sin(phase * 4.37)
    const lateral = (0.23 + d * (who.post.sardaukar ? 0.008 : 0.012)) * spread
    const aim = {
      x: tracking.x + lateral * Math.cos(who.yaw),
      y: tracking.y,
      z: tracking.z - lateral * Math.sin(who.yaw),
    }
    const landed = melee || distance(chest, aim) < 0.59
    who.cooldown = melee ? 1.13 : (shot === 'maula' ? 0.71 : 1.13) + 0.08 * Math.sin(phase)
    if (melee) who.strike = 1
    if (this.incoming(shot, eye, landed ? chest : aim, 0.16, landed)) {
      this.wound(melee ? 0.35 : shot === 'maula' ? 0.16 : 0.245, p, melee, this.j.shield, eye)
      if (!melee && this.j.shield && !who.dropped) {
        who.drewBlade = true
        who.alert = 4
        this.target.delete(who)
      }
    }
  }
  step(dt: number, p: Walker, engage: boolean) {
    // Shared worlds expire alarms before they assign targets in Room.tick.
    if (!this.world.guarding && this.j.alarms && this.world.time) expireAlarms(this.j, this.world.time())
    for (let i = this.flashes.length - 1; i >= 0; i--)
      if ((this.flashes[i].remaining -= dt) <= 0) this.flashes.splice(i, 1)
    const reload = this.reloading
    if (reload && (reload.left -= dt) <= 1e-9) {
      const { gun, air } = reload
      loadRounds(this.rounds(gun, air), magazine(gun, air).size)
      this.reloading = undefined
      this.world.reloaded?.()
    }
    this.cooldown = Math.max(0, this.cooldown - dt)
    this.recovery = Math.max(0, this.recovery - dt)
    this.warning = Math.max(0, this.warning - dt)
    this.hot = Math.max(0, this.hot - dt)
    this.hitMarker = Math.max(0, this.hitMarker - dt)
    if (this.recovery <= 0) this.injury = Math.max(0, this.injury - 0.326 * dt)
    if (!this.cooldown) this.punching = false
    if (this.edge && this.cooldown <= this.attack * (1 - contact)) {
      this.swing(p, this.edge)
      this.edge = undefined
    }
    if (dt > 0 && this.burn) this.cut(p)
    this.advanceRockets(dt, p)
    for (const who of this.world.people.values()) {
      if (
        who.hp <= 0 ||
        who.duty ||
        !(this.world.guarding?.(who) ?? (!who.local || pursuing(this.j, who)))
      )
        continue
      const at = fallen((this.world.history ?? this.j).marks, who.post.id)
      if (at) {
        Object.assign(who, at)
        who.y = this.world.sample(who.x, who.z) - 0.031
        who.hp = 0
        who.fall = 1
        continue
      }
      if (engage && dt > 0 && !who.fleeing) this.guard(who, p, dt)
    }
  }
}
