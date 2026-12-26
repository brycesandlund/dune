import { opposes } from './campaign/house.ts'
import { cover, distance, toward, type Battle, type Flash } from './combat.ts'
import type { Direction } from './cycle.ts'
import type { Flight } from './flight.ts'
import { burrows, chamber, shelter } from './landmarks.ts'
import { talkHeight } from './people/lessons.ts'
import type { Person } from './people/patrol.ts'
import type { Player } from './player.ts'
import { sandShift } from './wake.ts'
import type { EngineSound } from './works/machinery.ts'
import type { WormView } from './worm.ts'

// A deck belongs to a single life. Only the player who inhaled the dust or
// accepted the food receives the draw. The film itself never crosses the socket.
export const glimpses = ['palace', 'sanctuary', 'jaws', 'crossing', 'reserves', 'night', 'pool'] as const
export type Glimpse = (typeof glimpses)[number]
export type Source = 'storm' | 'worm' | 'wings' | 'harvester' | 'blast' | 'meal'
export type Vision = { scene: Glimpse; source: Source }
export const dishes = ['spice bread', 'dates steeped in spice', 'spiced lentils'] as const
export type Meal = { id: string; dish: number }
export type SpiceMemory = {
  seen?: Glimpse[]
  nextBreath?: number
  nextMeal?: number
  inCloud?: boolean
}

type Dust = {
  wind: number
  waves: readonly WormView[]
  engines: readonly EngineSound[]
  flight: Flight
  fleet?: Flight[]
  flashes: Iterable<Flash>
}

export function disturbance(p: Direction, dust: Dust): Exclude<Source, 'meal'> | undefined {
  // Check the point of impact, including another player's explosion. Tracers
  // and rockets still in flight cannot lift a cloud off the ground.
  for (const f of dust.flashes) {
    if (f.remaining <= 0 || f.duration - f.remaining > 1.25) continue
    if (f.kind !== 'blast' && f.kind !== 'crash' && f.kind !== 'collapse') continue
    if (Math.abs(f.to.y - p.y) <= 9 && distance(f.to, p) < (f.kind === 'blast' ? 23 : 37)) return 'blast'
  }
  // Use the actual bow wave and wake, including the annulus around a
  // sinkhole. A submerged worm en route to a distant strike is silent here.
  for (const w of dust.waves)
    if (w.fade > 0.05 && Math.abs(sandShift(w, p.x, p.z)) > 0.065) return 'worm'
  const { sentry } = dust.flight
  const downwash = (q: Direction) => Math.abs(q.y - p.y) < 32 && distance(p, q) < 39
  if (
    (dust.fleet ?? [dust.flight]).some((f) => f.ship.piloted && !f.wrecked && downwash(f.ship)) ||
    (sentry.live && downwash(sentry))
  )
    return 'wings'
  if (dust.wind >= 0.7) return 'storm'
  for (const m of dust.engines)
    if (!m.stopped && m.cut > 0.1 && Math.hypot(m.x - p.x, m.z - p.z) < 71) return 'harvester'
}

export function inReach(battle: Battle, p: Direction, at: Direction, range: number) {
  if (distance(p, at) > range) return false
  const from = { x: p.x, y: p.y + talkHeight, z: p.z },
    to = { x: at.x, y: at.y + talkHeight, z: at.z }
  const d = distance(from, to)
  return cover(battle.world, from, toward(from, to), d) >= d - 0.16
}

function diningHall(p: Player, battle: Battle) {
  if (p.free || p.mounted || p.airborne || p.footing.down || battle.j.defeat) return
  const hall = chamber(p.x, p.z)
  if (!hall || hall.vault || Math.abs(p.y - hall.level) > 2 || shelter(p.x, p.y, p.z) < 0.9) return
  const war = battle.world.war ?? battle.j.war
  if (war?.lost.includes(burrows.indexOf(hall)) || war?.conquest !== undefined) return
  return hall.name + '/'
}

function canShare(who: Person, hall: string, p: Player, battle: Battle) {
  return (
    who.post.role === 'keeper' &&
    who.post.id.startsWith(hall) &&
    who.hp > 0 &&
    !who.dropped &&
    !who.footing.down &&
    !who.fleeing &&
    who.stunned <= 0 &&
    who.alert <= 0 &&
    !who.order &&
    !opposes(battle.j, who) &&
    inReach(battle, p, who, 4.6)
  )
}

export class Spice {
  readonly memory: SpiceMemory
  private readonly random: () => number
  private dose = 0
  private clear = 0
  private checkAt = 0
  private until = 0
  offer?: Meal
  constructor(memory: SpiceMemory = {}, random = Math.random) {
    this.memory = memory
    this.random = random
  }
  private draw(source: Source, now: number): Vision {
    const m = this.memory
    const seen = (m.seen ??= [])
    let choices = glimpses.filter((g) => !seen.includes(g))
    if (!choices.length) {
      choices = glimpses.filter((g) => g !== seen.at(-1))
      seen.length = 0
    }
    const scene = choices[Math.floor(this.random() * choices.length)]
    seen.push(scene)
    m.nextBreath = now + 75
    this.checkAt = Math.max(this.checkAt, now + 6)
    this.dose = 0
    this.offer = undefined
    return { scene, source }
  }
  breathe(now: number, dt: number, p: Player, spice: number, floor: number, dust: Dust) {
    const source =
      !p.free &&
      spice > 0.05 &&
      Math.abs(p.y - floor) <= 4 &&
      shelter(p.x, p.y, p.z) < 0.5 &&
      disturbance(p, dust)
    const m = this.memory
    if (!source) {
      this.dose = Math.max(0, this.dose - dt * 2)
      this.clear += dt
      if (this.clear > 6) delete m.inCloud
      return
    }
    this.clear = 0
    if (m.inCloud || now < (m.nextBreath ?? 0)) return
    const rate = source === 'blast' ? 12 : source === 'worm' ? 5 : source === 'wings' ? 3 : 1
    this.dose += dt * rate * (0.54 + spice)
    if (this.dose < 1) return
    m.inCloud = true
    return this.draw(source, now)
  }
  // The food is offered by a living resident. Check range, line of sight
  // and allegiance again when accepting, not just when drawing the prompt.
  private host(now: number, p: Player, battle: Battle, people: Map<string, Person>) {
    const hall = diningHall(p, battle)
    const who = this.offer && people.get(this.offer.id)
    return hall && who && now < this.until && canShare(who, hall, p, battle)
  }
  visit(now: number, p: Player, battle: Battle, people: Map<string, Person>) {
    if (this.offer) {
      if (!this.host(now, p, battle, people)) this.offer = undefined
      return
    }
    if (now < this.checkAt || now < (this.memory.nextMeal ?? 0)) return
    this.checkAt = now + 0.4
    const hall = diningHall(p, battle)
    if (!hall) return
    let nearest: Person | undefined
    for (const who of people.values())
      if (canShare(who, hall, p, battle) && (!nearest || distance(p, who) < distance(p, nearest)))
        nearest = who
    if (!nearest) return
    this.checkAt = now + 4 + 4 * this.random()
    if (this.random() >= 0.56) return
    this.offer = { id: nearest.post.id, dish: Math.floor(this.random() * dishes.length) }
    this.until = now + 14
    this.memory.nextMeal = now + 48
  }
  eat(id: string, now: number, p: Player, battle: Battle, people: Map<string, Person>) {
    if (this.offer?.id !== id || !this.host(now, p, battle, people)) return
    this.memory.nextMeal = now + 240
    return this.draw('meal', now)
  }
}
