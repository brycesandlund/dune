import { Spice, type SpiceMemory } from '../src/spice.ts'
import type { Trial } from '../src/trial/duel.ts'
import type { Thread } from './parley.ts'
import type { Speaker } from '../src/campaign/house.ts'
import { Player } from '../src/player.ts'
import { Survival } from '../src/cycle.ts'
import { Battle } from '../src/combat.ts'
import { Person } from '../src/people/patrol.ts'
import { Riding } from '../src/riding.ts'
import { Exploration } from '../src/exploration.ts'
import { has, newJourney, type Journey } from '../src/journey.ts'
import {
  GRACE_MS,
  REVIVE_MS,
  type Pose,
  type BeaconSignal,
  type Input,
  type Identity,
  type Down,
  type Sex,
  type Cause,
  type Notice,
  type Other,
  type Self,
} from '../src/online/protocol.ts'
import type { Desert } from './desert.ts'
import type { Worm } from '../src/worm.ts'

import { purse } from '../src/market.ts'
import { givenName } from '../src/people/names.ts'

// Use a generated appearance until the lobby chooses one. A life has a
// fresh network ID unrelated to its browser credential or appearance.
export function identity(sex: Sex, used: Set<string>): Identity {
  const random = crypto.getRandomValues(new Uint32Array(2))
  const reserved = new Set(Array.from(used, (word) => word.toLowerCase()))
  let name = ''
  for (let i = 0; i <= used.size; i++) {
    name = givenName(sex, random[0] + i)
    if (!reserved.has(name.toLowerCase())) break
  }
  // Diagnostic visits run Room in the browser. A plain HTTP LAN origin
  // has getRandomValues but lacks the secure-context randomUUID method.
  const id =
    crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint32Array(4)), (v) => v.toString(16).padStart(8, '0')).join(
      '',
    )
  return { id, name, sex, outfit: random[1] % 96 }
}

export function pose(p: Player): Pose {
  const { x, y, z, vx, vz, yaw, pitch, airborne, mounted, stance, phase } = p
  return { x, y, z, vx, vz, yaw, pitch, airborne, mounted, stance, phase }
}
export type Origin = Pick<Pose, 'x' | 'z' | 'yaw' | 'pitch'>
export interface SavedCharacter {
  origin?: Origin
  salvaged?: string[]
  identity: Identity
  spice?: SpiceMemory
  trial?: Trial
  threads?: Partial<Record<Speaker | 'memory', Thread>>
  linkReady?: number
  provokedUntil?: number
  pose: Pose
  vy: number
  climbing?: boolean
  footing: object
  water: number
  inventory: Journey
  found: string[]
  route: number[]
  down?: Down
  injury: number
  recovery: number
  cooldown: number
  pressure: number
  rockets: Battle['rockets']
  drink?: number
  sight?: Self['sight']
  floating?: boolean
}
// Battle uses its existing swept blade, sphere traces and explosion
// falloff for both sentinels and players. Never add a player to patrol AI.
class Opponent extends Person {
  crouch = 1
  override get scale() {
    return 1
  }
  override target(h: number) {
    const at = super.target(h)
    at.y = this.y + (at.y - this.y) * this.crouch
    return at
  }
}
export class Traveller {
  readonly identity: Identity
  origin?: Origin
  spice: Spice
  readonly p: Player
  readonly life = new Survival()
  readonly j: Journey
  readonly salvaged: Set<string>
  readonly found: string[]
  readonly route: Exploration
  craft?: import('../src/flight.ts').Flight
  get seat() {
    return this.craft?.crew.indexOf(this.identity.id) ?? -1
  }
  readonly target: Opponent
  readonly riding: Riding
  battle!: Battle
  readonly foes = new Map<string, Person>()
  readonly notes: Notice[] = []
  readonly pending: Input[] = []
  keys = new Set<string>()
  seen = 0
  ack = 0
  inputAt = 0
  grace = 0
  online = true
  down?: Down
  engulf?: Self['engulf']
  private countedAt = 0
  rescuePaused = false
  pressure = 0
  landing = 0
  jumps = 0
  speed = 0
  sandwalking = false
  visibility = 1
  nextLight = 0
  sight?: Self['sight']
  seeker?: import('../src/seeker.ts').Seeker
  linkReady = 0
  beacon?: BeaconSignal
  lastBeacon = -Infinity
  lastSay = -Infinity
  lastPlant = -Infinity
  drink?: number
  trial?: Trial
  trialReady = false
  threads: Partial<Record<Speaker | 'memory', Thread>> = {}
  speaking?: { turn: number; abort: AbortController }
  provokedUntil = 0
  silence() {
    this.speaking?.abort.abort()
    this.speaking = undefined
  }
  history = new Map<string, string>()
  constructor(field: Desert, worm: Worm, identity: Identity, now: number, saved?: SavedCharacter) {
    this.identity = identity
    this.origin = saved?.origin
    this.spice = new Spice(saved?.spice)
    const p = (this.p = new Player(
      field.ground,
      (q) => field.collide(q),
      (p, v, d) => field.trace(p, v, d),
      (p) => field.ladder(p),
    ))
    this.j = saved?.inventory ?? newJourney()
    this.j.solari ??= purse
    this.salvaged = new Set(saved?.salvaged)
    this.found = saved?.found ?? []
    this.route = new Exploration(saved?.route)
    this.life.stillsuit = has(this.j, 'stillsuit')
    if (saved) {
      Object.assign(p, saved.pose, { vy: saved.vy, mounted: false, climbing: !!saved.climbing })
      Object.assign(p.footing, saved.footing)
      this.trial = saved.trial
      this.threads = saved.threads ?? {}
      this.linkReady = saved.linkReady ?? 0
      this.provokedUntil = saved.provokedUntil ?? 0
      this.life.water = saved.water
      this.pressure = saved.pressure
      this.down = saved.down
      this.drink = saved.drink
      this.sight = saved.sight
      p.floating = !!saved.floating && has(this.j, 'suspensor')
    }
    this.countedAt = now
    this.target = new Opponent({
      id: identity.id,
      x: p.x,
      z: p.z,
      role: 'guard',
      variant: 0,
      yaw: p.yaw,
      weapon: 'maula',
      route: [],
    })
    this.target.duty = { pace: 0 }
    this.riding = new Riding(
      worm,
      p,
      this.j,
      () => {},
      (line) => this.note(line),
      Math.random,
      false,
    )
  }
  note(text: string) {
    if (this.online && this.notes.length < 32) this.notes.push({ type: 'note', text })
  }
  stop() {
    this.spice.offer = undefined
    this.trialReady = false
    this.keys.clear()
    this.pending.length = 0
    this.seen = this.ack = 0
    this.inputAt = 0
  }
  // Called before changing presence, including replacement of a stale socket.
  // A long server hitch counts as real time. An offline interval never does.
  count(now: number) {
    if (this.down && this.online && !this.rescuePaused)
      this.down.left = Math.max(0, this.down.left - Math.max(0, now - this.countedAt))
    this.countedAt = now
    return !!this.down && this.down.left <= 0
  }
  presence(connected: boolean, now: number) {
    this.count(now)
    this.engulf = undefined
    this.silence()
    if (!connected) this.beacon = undefined
    this.online = connected
    this.grace = connected ? 0 : now + GRACE_MS
    this.stop()
    this.notes.length = 0
  }
  incapacitate(cause: Cause, now: number) {
    if (this.down) return
    this.silence()
    this.seeker = undefined
    this.beacon = undefined
    this.down = { cause, left: REVIVE_MS }
    this.countedAt = now
    this.keys.clear()
    this.battle.cancelAttack()
    this.j.defeat = undefined
    this.j.alarms = undefined
    this.j.shield = false
    this.drink = undefined
    this.target.hp = 0
    this.p.vx = this.p.vz = this.p.vy = 0
    this.p.airborne = false
    this.p.climbing = false
    this.p.footing.topple(1)
  }
  revive() {
    this.down = undefined
    this.engulf = undefined
    this.battle.injury = 0.45
    this.battle.recovery = 4
    this.life.water = Math.max(this.life.water, 0.2)
    this.p.footing.reset()
    this.target.hp = 1
    this.note('Revived  ·  You can move again')
  }
  syncTarget() {
    const { p, target: t } = this
    t.x = p.x
    t.y = p.y
    t.z = p.z
    t.yaw = p.yaw
    t.hp = this.down ? 0 : 1
    t.crouch = p.stance / 1.7
    Object.assign(t.footing, p.footing)
  }
  other(): Other {
    const { id, name, outfit, sex } = this.identity
    const f = this.p.footing
    const { shield, equipped } = this.j
    return {
      ...pose(this.p),
      climbing: this.p.climbing && !this.down,
      id,
      name,
      outfit,
      sex,
      shield,
      equipped,
      tool: this.j.tool,
      suited: this.life.stillsuit,
      hooks: this.j.hooks,
      down: !!this.down,
      slip: !this.down && (f.down || f.height || f.dx || f.dz) ? { ...f } : undefined,
      firing: this.battle.cooldown,
      punching: this.battle.punching,
    }
  }
  self(riding?: number): Self {
    const { shield, equipped, hooks } = this.j
    const { water, rate, sunlight } = this.life
    const { injury, cooldown, attack, stab, hitMarker } = this.battle
    const f = this.p.footing
    return {
      ...pose(this.p),
      vy: this.p.vy,
      climbing: this.p.climbing || undefined,
      ack: this.ack,
      seeker: this.seeker ? { ...this.seeker } : undefined,
      linkReady: this.linkReady > this.life.time ? this.linkReady : undefined,
      meal: this.spice.offer,
      trial: this.trial,
      water,
      rate,
      sunlight,
      injury,
      cooldown,
      attack,
      stab,
      punching: this.battle.punching || undefined,
      hit: hitMarker,
      shield,
      equipped,
      tool: this.j.tool,
      hooks,
      down: this.down,
      sight: this.sight,
      floating: this.p.floating || undefined,
      fuel: this.j.fuel === undefined ? undefined : Math.ceil(this.j.fuel * 10000) / 10000,
      reloading: this.battle.reloading ? { ...this.battle.reloading } : undefined,
      engulf: this.engulf,
      riding,
      footing: f.down || f.height ? { ...f } : undefined,
    }
  }
  save(): SavedCharacter {
    const { injury, recovery, cooldown, rockets } = this.battle
    return {
      identity: this.identity,
      origin: this.origin,
      salvaged: [...this.salvaged],
      spice: this.spice.memory,
      trial: this.trial,
      threads: this.threads,
      linkReady: this.linkReady,
      provokedUntil: this.provokedUntil,
      pose: pose(this.p),
      vy: this.p.vy,
      climbing: this.p.climbing || undefined,
      footing: { ...this.p.footing },
      inventory: this.j,
      found: this.found,
      route: this.route.route,
      water: this.life.water,
      pressure: this.pressure,
      injury,
      recovery,
      cooldown,
      down: this.down,
      sight: this.sight,
      floating: this.p.floating || undefined,
      drink: this.drink,
      rockets,
    }
  }
}
