import { endLink, pilotSeeker } from './seeker.ts'
import { Airspace } from './airspace.ts'
import { turbulence } from '../src/airspace.ts'
import { rememberSight } from '../src/visionMap.ts'
import { stormAt, stormExposure, stormSunlight, weatherAt } from '../src/storm.ts'
import { duelStep } from '../src/trial/duel.ts'
import { disarmed, enlisted, iron, opposes } from '../src/campaign/house.ts'
import { provoke, type Dialogue } from './parley.ts'
import { burnFuel, drinkStored, flaskCount } from '../src/stores.ts'
import { hallWaterKey } from '../src/provisions.ts'
import { FieldLife, type FieldState } from '../src/campaign/fieldLife.ts'
import { Campaign, clearCave } from './campaign.ts'
import { newWar, hostile, type War } from '../src/campaign/state.ts'
import { deployed, friendly, relieved } from '../src/campaign/people.ts'
import { DAY, heavens, openingTime } from '../src/cycle.ts'
import { shelter, chamber, burrows } from '../src/landmarks.ts'
import { station } from '../src/sites.ts'
import { struck, scarRadius, sweepSeconds } from '../src/strikes.ts'
import { clamp, cellSeed, rand, basinsIn, noiseSeed, type Basin } from '../src/geography.ts'
import { leavePack, type Drop } from '../src/drops.ts'
import { emptyPack, spoils } from '../src/loot.ts'
import { ensureActive } from '../src/loadout.ts'
import { equipment } from '../src/sites.ts'
import { has, award, newJourney, fallen, released, type Journey } from '../src/journey.ts'
import { Worm, type Charge, type WormState } from '../src/worm.ts'
import type { Scour } from '../src/scour.ts'
import { Battle, distance, type Flash } from '../src/combat.ts'
import { expireAlarms, pursuing, pursue } from '../src/people/alarm.ts'
import { Person } from '../src/people/patrol.ts'
import { escape, engulfing } from '../src/works/disturbance.ts'
import {
  STEP_SECONDS,
  HOLD_MS,
  CAPACITY,
  unpack,
  type Sex,
  type Cause,
  type Input,
} from '../src/online/protocol.ts'
import { Desert } from './desert.ts'
import { identity, Traveller, type SavedCharacter } from './character.ts'
import { act, validInput } from './commands.ts'
import { park, disembark, followCrew, handOver, resumePilot } from './crew.ts'
import { advanceWorms } from './wildlife.ts'

function patrolState(person: Person) {
  const { post, footing, ...state } = person
  return { ...state, footing: { ...footing } }
}
export interface SavedWorld {
  hostOwner?: string
  outposts?: Basin[]
  war?: War
  fieldLife?: FieldState
  time: number
  calendar: number
  history: Journey
  worm: WormState
  scour: ReturnType<Scour['save']>
  provisions?: number
  nextSeed?: number
  drops?: Drop[]
  dropSerial?: number
  spent: [string, number][]
  hullHealth: [string, number][]
  actors: [string, ReturnType<typeof patrolState>][]
}

export class Room {
  private hostOwner?: string
  paused = false
  // An Escape pause belongs to this one connection, never the saved
  // world. A manual host pause instead survives new arrivals.
  private menuOwner?: string
  menuPaused(t: Traveller) {
    return this.menuOwner !== undefined && this.party.get(this.menuOwner) === t
  }
  setMenu(owner: string, open: boolean, now: number) {
    const t = this.party.get(owner)
    if (!t?.online) return
    if (open) {
      if (t.down || this.paused || t.trial?.stage === 'dead') return
      for (const q of this.party.values()) if (q !== t && q.online) return
      this.menuOwner = owner
    } else {
      if (this.menuOwner !== owner) return
      this.menuOwner = undefined
    }
    this.freezeClock(open, now)
  }
  isHost(t: Traveller) {
    return this.hostOwner !== undefined && this.party.get(this.hostOwner) === t
  }
  setPaused(owner: string, paused: boolean, now: number) {
    if (owner !== this.hostOwner || !this.party.get(owner)?.online || paused === this.paused) return
    this.menuOwner = undefined
    this.freezeClock(paused, now)
  }
  private freezeClock(paused: boolean, now: number) {
    // Drain inputs on both edges. A queued shot or held sprint should
    // never fire when the host restarts the clock.
    this.paused = paused
    this.travelRate = 1
    this.sprintSeconds = 0
    for (const t of this.party.values()) {
      t.count(now)
      t.rescuePaused = paused
      t.pending.length = 0
      t.keys.clear()
      t.ack = t.seen
      t.speed = 0
    }
  }
  readonly war: War
  readonly campaign = new Campaign()
  private airspace = new Airspace()
  voices?: Dialogue
  owner(t: Traveller) {
    for (const [owner, q] of this.party) if (t === q) return owner
    return t.identity.id
  }
  readonly seed: number
  readonly calendar: number
  time: number
  readonly party = new Map<string, Traveller>()
  readonly history: Journey
  readonly field: Desert
  readonly fieldLife: FieldLife
  readonly worm: Worm
  readonly people = new Map<string, Person>()
  readonly commanders = new WeakMap<Person, Traveller>()
  private targets = new WeakMap<Person, Traveller>()
  private lastRelief?: number
  private lastPatrols?: War['patrols']
  private dormant = new Map<string, ReturnType<typeof patrolState>>()
  // A party can split up and reconnect without despawning or minting supplies.
  provisions = 1
  nextSeed?: number
  readonly drops: Drop[] = []
  dropSerial = 0
  readonly spent = new Map<string, number>()
  readonly hullHealth = new Map<string, number>()
  private wormIds = new WeakMap<Charge, number>()
  private flashIds = new WeakMap<Flash, number>()
  private serial = 0
  private random: () => number
  get pilot() {
    return Array.from(this.party.values()).find((q) => q.craft === this.field.plane && q.seat === 0)
  }
  dirty = false
  // The transport commits the world and these final writes atomically
  // before unloading a room. A null entry retires that character for good.
  readonly trialLosses = new Set<string>()
  readonly departures = new Map<string, SavedCharacter | null>()
  constructor(seed: number, saved?: SavedWorld, start = openingTime(seed)) {
    this.seed = seed
    this.hostOwner = saved?.hostOwner
    this.time = saved?.time ?? start
    this.war = saved?.war ?? newWar(seed, this.time)
    // Earlier saves can have hours of peace still scheduled. Keep their
    // discoveries and casualties, moving only the pending invasion clock.
    if (saved?.war && this.war.invasion - this.time > DAY + 240) {
      const { invasion, occupied, nextSiege, nextPatrol, nextAmbush } = newWar(seed, this.time)
      Object.assign(this.war, { invasion, occupied, nextSiege, nextPatrol, nextAmbush })
    }
    this.calendar = saved?.calendar ?? Math.abs(cellSeed(seed, 198, 44)) % 353
    this.history = saved?.history ?? newJourney()
    // Water posts added after a sietch fell should also be gone in old saves.
    for (const i of this.war.lost) (this.history.damage ??= {})[hallWaterKey(burrows[i])] = 100
    this.worm = new Worm(seed, saved?.worm)
    this.field = new Desert(seed, this.history, saved?.outposts)
    this.field.war = this.war
    this.fieldLife = new FieldLife(seed, this.field)
    if (saved?.fieldLife) this.fieldLife.state = saved.fieldLife
    this.random = rand(crypto.getRandomValues(new Uint32Array(1))[0])
    if (saved) {
      // An unexpected shutdown must not leave permanent phantom riders.
      for (const w of this.worm.state.charges) delete w.hooks
      this.field.ground.scour.restore(
        this.worm.state.charges,
        saved.scour,
        this.time,
        weatherAt(this.seed, this.time).drift,
      )
      this.nextSeed = saved.nextSeed
      this.provisions = saved.provisions ?? 1
      this.spent = new Map(saved.spent)
      this.drops = saved.drops ?? []
      this.dropSerial = saved.dropSerial ?? 0
      this.hullHealth = new Map(saved.hullHealth)
      this.dormant = new Map(saved.actors.filter(([id]) => deployed(this.war, id)))
      for (const f of this.field.fleet) if (f.ship.piloted) park(this, f)
    }
  }
  id(object: Charge | Flash) {
    const ids = 'age' in object ? this.wormIds : this.flashIds
    let id = ids.get(object as Charge & Flash)
    if (!id) ids.set(object as Charge & Flash, (id = ++this.serial))
    return id
  }
  private refresh(dt: number, now: number) {
    const observers = Array.from(this.party.values(), (t) => t.p)
    this.field.provisions = this.provisions
    this.field.update(this.time, observers, this.worm, dt)
    this.campaign.prepare(this, now)
    const eyes = Array.from(this.party.values())
      .filter((t) => !t.trial && !t.down)
      .map(({ p }) => ({ x: p.x, y: p.y + p.eye, z: p.z }))
    this.fieldLife.update(this.time, eyes, this.war, true, this.campaign.wrecks)
    for (const [id, post] of this.field.posts) {
      if (
        this.people.has(id) ||
        this.history.marks.includes('lost/' + id) ||
        this.field.destroyed(post.x, post.z)
      )
        continue
      const person = new Person(post)
      const saved = this.dormant.get(id)
      if (saved) {
        const { footing, ...rest } = saved
        Object.assign(person, rest)
        Object.assign(person.footing, footing)
        // Older saves may have a stationary resident inside a furnace.
        // Restore only those embedded guards to their new, open posts.
        if (
          person.hp > 0 &&
          chamber(post.x, post.z) &&
          !post.route.length &&
          this.field.trace(
            { x: person.x, y: person.y + 0.85, z: person.z },
            { x: 1, y: 0, z: 0 },
            0.05,
          ) < 0.05
        ) {
          person.x = post.x
          person.z = post.z
          person.y = this.field.floor(post.x, post.z) - 0.031
        }
        this.dormant.delete(id)
      } else {
        const dead = fallen(this.history.marks, id)
        if (dead) Object.assign(person, dead, { hp: 0, fall: 1 })
        person.y = this.field.floor(person.x, person.z) - 0.031
      }
      this.people.set(id, person)
    }
    for (const [id, person] of this.people) {
      const post = person.post
      person.allied = post.role === 'guard' && friendly(this.war, this.time, post)
      person.liberated = relieved(this.war, this.time, post)
      if (this.field.destroyed(post.x, post.z)) this.losePerson(person)
      else if (!this.field.posts.has(id)) {
        if (person.hp > 0 && this.campaign.post(this, post)) this.dormant.set(id, patrolState(person))
        this.people.delete(id)
      }
    }
    // Drop squads can also time out while outside every observer's window.
    // Retire them before they crowd living settlers out of the save.
    if (this.lastPatrols !== this.war.patrols || this.lastRelief !== this.war.garrison?.day) {
      this.lastRelief = this.war.garrison?.day
      this.lastPatrols = this.war.patrols
      for (const id of this.dormant.keys()) if (!deployed(this.war, id)) this.dormant.delete(id)
    }
    // Distant, unobserved patrol routes can go back to their posts.
    // Death, salvaged water and destroyed settlements are permanent facts.
    while (this.dormant.size > 512) this.dormant.delete(this.dormant.keys().next().value!)
  }
  private rendezvous?: { x: number; z: number }
  // Keep new arrivals in a common desert district with a survey flag,
  // away from harvesting, wrecks, sietches and the old equipment ridge.
  // Use a separate seeded roll so reconnects and join order don't matter.
  private desertStart() {
    const { seed } = this
    const { ground } = this.field
    const sites = basinsIn(seed, 0, 0, 2750, noiseSeed(seed))
    const roll = rand(cellSeed(seed, 321, 587))
    let best = -Infinity
    let flag = station(seed, 2, 0)
    for (let i = 0; i <= 3; i++)
      for (let j = -3; j <= 3; j++) {
        if (i * i + j * j < 4 || i * i + j * j > 13) continue
        const post = station(seed, i, j)
        const range = (q: { x: number; z: number }) => Math.hypot(post.x - q.x, post.z - q.z)
        const mine = Math.min(...sites.filter((s) => s.rich).map(range))
        const gap = Math.min(...sites.map(range), ...burrows.map(range))
        const terrain = ground.conditions(post.x, post.z)
        // The first run back towards the central ridge should lead onto
        // open sand. Avoid boxing the party against an unbroken rock shelf,
        // and prefer flags with a stretch of worm habitat within reach.
        const toRidge = Math.hypot(post.x, post.z)
        let approach = 0,
          risky = 0
        for (let m = 55; m <= 330; m += 55) {
          const at = 1 - m / toRidge
          const bed = ground.conditions(post.x * at, post.z * at)
          if (bed.rock) approach -= 38
          else if (bed.worm >= 0.55) risky++
        }
        if (risky >= 2) approach += 62
        if (!risky) {
          // A quiet path to the ridge is fine as long as there's deep
          // sand to either side. Avoid an entire district of safe rock.
          let habitat = false
          for (let k = 0; k < 8 && !habitat; k++) {
            const a = (k * Math.PI) / 4
            const s = ground.conditions(post.x + 280 * Math.sin(a), post.z + 280 * Math.cos(a))
            habitat = !s.rock && s.worm >= 0.55
          }
          if (!habitat) approach -= 174
        }
        const score =
          100 * roll() +
          approach -
          (terrain.rock ? 3000 : 0) -
          112 * terrain.worm -
          85 * terrain.drum -
          Math.max(0, 1050 - mine) * 2 -
          Math.max(0, 600 - gap) * 2 -
          0.12 * Math.max(0, mine - 1400)
        if (score > best) {
          best = score
          flag = post
        }
      }
    return flag
  }
  // Everyone gets the same landmark. After a strike or a destroyed post,
  // use the nearest surviving survey flag for subsequent arrivals.
  private startingFlag() {
    const target = released(this.history)
    const origin = (this.rendezvous ??= this.desertStart())
    const intact = (p: typeof origin) =>
      this.field.intact('p' + p.x + ',' + p.z, p) && !struck(target, p.x, p.z, scarRadius + 105)
    if (intact(origin)) return origin
    const options = []
    for (let i = -12; i <= 12; i++)
      for (let j = -12; j <= 12; j++) {
        const p = station(this.seed, i, j)
        if (intact(p)) options.push(p)
      }
    const range = (p: typeof origin) => Math.hypot(p.x - origin.x, p.z - origin.z)
    options.sort((a, b) => range(a) - range(b))
    return options.find((p) => !this.field.ground.conditions(p.x, p.z).rock) ?? options[0] ?? origin
  }
  private spawn(t: Traveller) {
    const { p } = t
    const { ground } = this.field
    const post = this.startingFlag()
    const flagY = ground.sample(post.x, post.z) + 2.35
    // Players face the flag. Prefer a stretch of open dunes behind it,
    // leaving the mine and carryall to be discovered on a later bearing.
    const vistas = basinsIn(this.seed, post.x, post.z, 1800, noiseSeed(this.seed)).filter(
      (b) => Math.hypot(b.x - post.x, b.z - post.z) < (b.rich ? 1800 : 1100),
    )
    let score = -Infinity
    for (let i = 0; i < 64; i++) {
      const angle = this.random() * Math.PI * 2
      const radius = 84 + this.random() * 54
      const x = post.x + Math.sin(angle) * radius,
        z = post.z + Math.cos(angle) * radius
      const y = ground.sample(x, z)
      const gap = Math.min(
        34,
        ...Array.from(this.party.values(), (q) => Math.hypot(q.p.x - x, q.p.z - z)),
      )
      const grade = Math.hypot(ground.sample(x + 1, z) - y, ground.sample(x, z + 1) - y)
      // Rank every candidate, even when a giant worm covers the whole
      // ridge. Falling back to the default pose would stack new players.
      const bed = ground.conditions(x, z)
      const unsafe = grade > 0.79 || bed.rock
      const threatened = this.field.waves.some((w) => Math.hypot(w.x - x, w.z - z) < 2 * w.r)
      let visible = true
      for (let i = 1; i < 18; i++) {
        const f = i / 18
        if (
          ground.sample(x + (post.x - x) * f, z + (post.z - z) * f) >
          (y + 1.7) * (1 - f) + flagY * f - 0.2
        ) {
          visible = false
          break
        }
      }
      let distraction = 0
      for (const site of vistas) {
        const dx = site.x - x,
          dz = site.z - z
        const facing =
          ((post.x - x) * dx + (post.z - z) * dz) / (radius * Math.max(1, Math.hypot(dx, dz)))
        distraction = Math.max(distraction, clamp((facing - 0.36) * 3) * (site.rich ? 10 : 5))
      }
      const rank =
        gap -
        distraction -
        Math.max(0, 20 - gap) * 4 -
        (unsafe ? 200 : 0) -
        (threatened ? 100 : 0) +
        Number(visible) * 14 -
        grade * 3 -
        bed.drum * 9 +
        this.random() * 6
      if (rank > score) {
        score = rank
        Object.assign(p, {
          x,
          y,
          z,
          yaw: Math.atan2(post.x - x, post.z - z),
          pitch: clamp(Math.atan2(y + 1.7 - flagY, radius) + 0.06, -0.14, 0.27),
        })
      }
    }
    this.field.collide(p)
    p.y = ground.sample(p.x, p.z)
  }
  // Replace only this life. The old id cannot be revived and late requests
  // for it cannot reset a subsequent life, even on the same socket.
  respawn(owner: string, id: string, now: number) {
    if (this.paused) return
    const old = this.party.get(owner)
    if (!old?.online || old.identity.id !== id || !old.down || old.count(now)) return
    old.presence(false, now)
    this.dismount(old)
    this.party.delete(owner)
    this.nextSeed = undefined
    const t = this.join(owner, old.identity.sex, now, undefined, undefined, old.origin)!
    t.identity.name = old.identity.name
    t.identity.outfit = old.identity.outfit
    return t
  }
  join(
    owner: string,
    sex: Sex,
    now: number,
    saved?: SavedCharacter,
    used = new Set<string>(),
    origin?: Traveller['origin'],
  ) {
    const prior = this.party.get(owner)
    if (!prior && this.party.size >= CAPACITY) return
    if (this.menuOwner !== undefined) this.setMenu(this.menuOwner, false, now)
    if (prior) {
      endLink(prior, this.time, '')
      prior.presence(true, now)
      resumePilot(this, prior)
      return prior
    }
    for (const q of this.party.values()) used.add(q.identity.name)
    const t = new Traveller(this.field, this.worm, saved?.identity ?? identity(sex, used), now, saved)
    ensureActive(t.j, equipment(t.found))
    const { field } = this
    t.life.calendar = this.calendar
    t.life.time = this.time
    t.battle = new Battle(
      {
        sample: (x, z) => field.floor(x, z),
        trace: (p, v, d) => field.trace(p, v, d),
        hit: field.hit,
        people: new Map(),
        fieldLife: this.fieldLife,
        war: this.war,
        hulls: field.hulls,
        history: this.history,
        time: () => this.time,
        loot: (who) => leavePack(who, spoils(who), this.drops, () => ++this.dropSerial, field),
        reloaded: () => t.notes.push({ type: 'pickup', water: false }),
        hullHealth: this.hullHealth,
        guarding: (who) => this.targets.get(who) === t,
        harm: (who, amount, close) => {
          if (who.post.id === 'prefect') provoke(this, t)
          for (const q of this.party.values())
            if (who === q.target) {
              if (q.trial) return true
              q.battle.wound(amount, q.p, close, q.j.shield, t.p)
              return true
            }
          return false
        },
      },
      t.j,
      () => {
        this.dirty = true
      },
      (line) => t.note(line),
      () => {},
    )
    if (saved) {
      const { injury, cooldown, recovery } = saved
      Object.assign(t.battle, { injury, cooldown, recovery })
      t.battle.rockets.push(...saved.rockets)
      if (saved.pose.mounted) {
        t.p.y = field.ground.sample(t.p.x, t.p.z)
        t.p.vx = t.p.vz = 0
      }
    } else if (origin) {
      Object.assign(t.p, origin, { y: field.floor(origin.x, origin.z) })
    } else this.spawn(t)
    // The lobby admits the starter first. Authority follows their private
    // traveller account across lives, reconnects and server restarts.
    this.hostOwner ??= owner
    t.rescuePaused = this.paused
    this.party.set(owner, t)
    this.provisions = Math.max(this.provisions, this.party.size)
    this.departures.delete(owner)
    this.refresh(0, now)
    if (saved) clearCave(this, t, now)
    if (!t.p.airborne) field.collide(t.p)
    if (!saved) {
      const { x, z, yaw, pitch } = t.p
      t.origin = { x, z, yaw, pitch }
    }
    t.syncTarget()
    this.dirty = true
    return t
  }
  leave(owner: string, now: number) {
    const t = this.party.get(owner)
    if (!t?.online) return
    endLink(t, this.time, '')
    this.setMenu(owner, false, now)
    if (this.isHost(t)) this.setPaused(owner, false, now)
    t.presence(false, now)
    if (t.seat === 0) handOver(this, t)
    this.dirty = true
  }
  private dismount(t: Traveller) {
    if (t.craft) disembark(this, t, true)
    if (t.riding.active) {
      delete t.riding.active.hooks
      t.riding.active.dive = 0.001
      t.riding.active.age = Math.min(t.riding.active.age, 323)
      t.riding.active = undefined
    }
    if (t.p.mounted) {
      t.p.mounted = false
      t.p.y = this.field.floor(t.p.x, t.p.z)
      t.p.vx = t.p.vz = t.p.roll = t.p.bob = 0
      this.field.collide(t.p)
    }
  }
  down(t: Traveller, cause: Cause, now: number) {
    if (t.down || t.trial) return
    endLink(t, this.time, '')
    this.dismount(t)
    t.p.floating = false
    t.p.y = this.field.floor(t.p.x, t.p.z)
    t.incapacitate(cause, now)
    this.dropGear(t)
  }
  private dropGear(t: Traveller) {
    t.life.stillsuit = false
    leavePack(t.p, emptyPack(t.j, t.found), this.drops, () => ++this.dropSerial, this.field)
    this.dirty = true
  }
  // Presence and rescue timers run off the clock supplied by the host,
  // independently of the fixed-step movement and sky simulation.
  expire(now: number) {
    for (const [owner, t] of this.party) {
      const lost = t.trial?.stage === 'dead' && (!t.online || t.trial.age - t.trial.since >= 3.3)
      if (lost) {
        // The arena is private. Leave personal equipment at the traveller's
        // departure point on Arrakis, where others can actually reach it.
        this.dropGear(t)
        this.trialLosses.add(owner)
      }
      const dead = lost || t.count(now)
      if (dead || (!t.online && now >= t.grace)) {
        this.dismount(t)
        this.setMenu(owner, false, now)
        if (this.isHost(t)) this.setPaused(owner, false, now)
        this.departures.set(owner, dead ? null : t.save())
        this.party.delete(owner)
        this.dirty = true
      }
    }
  }
  input(t: Traveller, v: Input, now: number) {
    if (!t.online || !validInput(v) || v.seq <= t.seen) return false
    if (this.paused) {
      t.ack = t.seen = v.seq
      return true
    }
    // TCP can deliver a second of held movement in one batch. Apply only
    // the latest controls for this tick, preserving actions in order and
    // the relative steering of an already occupied mount.
    const last = t.pending.at(-1)
    if (
      last &&
      !last.actions?.length &&
      !!last.aboard === !!v.aboard &&
      !!last.arena === !!v.arena &&
      !!last.remote === !!v.remote
    ) {
      t.pending.pop()
      if (v.aboard) v = { ...v, yaw: last.yaw + v.yaw, pitch: last.pitch + v.pitch }
    }
    if (t.pending.length >= 24) return false
    t.seen = v.seq
    t.pending.push(v)
    t.inputAt = now
    return true
  }
  private move(t: Traveller, dt: number, now: number) {
    const { p, j, life } = t
    t.landing = t.speed = 0
    t.sandwalking = false
    for (const frame of t.pending) {
      t.ack = frame.seq
      // Ignore late frames from before a boarding or dismount. Otherwise
      // the old view would steer the ship and undo the worm's own turn.
      if (!!frame.aboard !== p.mounted || !!frame.arena !== !!t.trial || !!frame.remote !== !!t.seeker)
        continue
      if (t.trial) {
        if (t.trial.stage === 'dead') continue
        t.trialReady = true
        t.trial.yaw = frame.yaw
        t.trial.pitch = clamp(frame.pitch, -1.54, 1.54)
        t.keys = unpack(frame.mask)
        for (const a of frame.actions ?? []) act(this, t, a)
        continue
      }
      if (t.seeker) {
        if (!t.seeker.dash) {
          t.seeker.yaw = frame.yaw
          t.seeker.pitch = clamp(frame.pitch, -1.54, 1.54)
        }
      } else {
        p.yaw = frame.aboard ? p.yaw + frame.yaw : frame.yaw
        p.pitch = clamp(frame.aboard ? p.pitch + frame.pitch : frame.pitch, -1.54, 1.54)
      }
      t.keys = unpack(frame.mask)
      for (const a of frame.actions ?? []) {
        act(this, t, a)
        if (t.trial || !!frame.remote !== !!t.seeker) break
      }
    }
    t.pending.length = 0
    if (now - t.inputAt > HOLD_MS) t.keys.clear()
    if (t.trial) {
      // A restored fighter cannot be attacked behind a loading screen.
      // Once the player has control the round keeps running, even in menus.
      if (!t.online || (!t.trialReady && t.trial.stage !== 'dead')) return
      const match = t.trial
      duelStep(match, dt, t.keys)
      if (match.stage === 'won' && match.dropped && !enlisted(t.j)) {
        award(t.j, iron)
        t.j.alarms = undefined
        award(t.j, 'sword')
        this.dirty = true
      }
      if (match.stage === 'won' && match.age - match.since >= 5) {
        t.trial = undefined
        t.trialReady = false
        t.keys.clear()
        t.provokedUntil = 0
        t.note(
          enlisted(t.j)
            ? 'House Harkonnen   ·   Sword received' +
                (has(t.j, 'notes') ? '   ·   See field notes' : '')
            : 'The Trial is over   ·   You return free',
        )
        this.dirty = true
      }
      return
    }
    if (t.down) return
    if (t.drink && this.time >= t.drink) {
      t.drink = undefined
      if (has(j, 'voice')) award(j, 'memory')
      else return this.down(t, 'water of life', now)
      this.dirty = true
    }
    if (t.seeker) {
      pilotSeeker(this, t, dt)
      t.syncTarget()
      return
    }
    const x = p.x,
      z = p.z
    const shuffle = has(j, 'step') && p.canSandwalk(t.keys)
    if (t.drink) t.keys.clear()
    if (t.craft && t.seat === 0) {
      if (!t.online) t.keys.add('KeyC')
      this.airspace.fly(this, t, t.craft, dt)
    } else if (!p.mounted) {
      if (p.floating) {
        const before = j.fuel ?? 1
        const remaining = burnFuel(j, t.keys, dt)
        if (!remaining) {
          p.floating = false
          p.vy = Math.min(0, p.vy)
          p.roll = 0
          t.note('Out of fuel   ·   Refuel at a salvage yard')
        } else if (before > 0.2 && remaining <= 0.2) t.note('Fuel low   ·   Land soon')
      }
      const damage = p.move(
        dt,
        t.keys,
        (_x, _z, _yaw, side, speed) => {
          if (!side) t.landing = speed
        },
        1,
        life.pace,
        1,
        shuffle,
        p.floating ? turbulence(this.seed, this.time, p) : undefined,
      )
      const injury = p.floating ? 'crash' : 'fall'
      t.battle.land(damage, injury)
      if (j.defeat === injury) {
        t.syncTarget()
        return this.down(t, injury, now)
      }
      t.sandwalking = shuffle
      if (Math.abs(p.y - p.surfaceAt(p.x, p.z)) < 0.45) t.speed = Math.hypot(p.x - x, p.z - z) / dt
    }
    if (!p.mounted && shelter(p.x, p.y, p.z) > 0.9) {
      const hall = chamber(p.x, p.z)
      if (hall && award(j, 'passage/' + burrows.indexOf(hall)))
        t.note(hall.name + '   ·   Passage mapped')
    }
    t.route.visit(p.x, p.z)
    t.syncTarget()
  }
  // Environmental losses have no attacker to run Battle.hurt. A body
  // already looted after combat must not produce a second pack.
  losePerson(who: Person, at: { x: number; z: number } = who) {
    const { id } = who.post
    this.people.delete(id)
    if (!award(this.history, 'lost/' + id)) return
    if (who.hp > 0)
      leavePack(
        { x: at.x, z: at.z, y: who.y, yaw: who.yaw },
        spoils(who),
        this.drops,
        () => ++this.dropSerial,
        this.field,
      )
    this.dirty = true
  }
  private patrol(dt: number, before: Desert['waves']) {
    const { field } = this
    for (const [id, who] of this.people) {
      const exit = escape(field.waves, who.x, who.z)
      if (
        exit &&
        field.waves.some((w) => engulfing(w, who.x, who.z)) &&
        field.ground.sandWeight(who.x, who.z) > 0.5
      ) {
        this.losePerson(who)
        continue
      }
      let target: Traveller | undefined,
        visitor: Traveller | undefined,
        d = Infinity,
        closest = 4.6,
        retaliating = false,
        clear = false
      for (const t of this.party.values()) {
        if (t.trial || t.down) continue
        const dist = distance(t.p, who)
        if (!t.p.mounted && dist < closest) {
          closest = dist
          visitor = t
        }
        const angry = pursuing(t.j, who) && dist < 225
        if (!angry && !t.foes.has(id)) continue
        if (!angry && id === 'prefect' && disarmed(t.j) && this.time >= t.provokedUntil) continue
        // Prioritize a clear shot over staring at the nearest player
        // behind a wall. Among visible targets prefer the aggressor.
        const priority = angry !== retaliating ? angry : dist < d
        if (clear && !priority) continue
        const visible = !who.duty && t.battle.spot(who, t.p)
        if (visible !== clear ? visible : priority) {
          clear = visible
          retaliating = angry
          d = dist
          target = t
        }
      }
      if (retaliating) pursue(who)
      if (who.order && this.commanders.has(who)) {
        const leader = this.commanders.get(who)!
        if (this.partyHas(leader) && !leader.down && !leader.trial) target = leader
      }
      if (
        target &&
        !who.local &&
        !who.order &&
        !who.disarmed &&
        who.stunned <= 0 &&
        (id.startsWith('lance/') ||
          (id.startsWith('relief/') && d < 82) ||
          (d < 57 && (id.startsWith('gate/') || id.startsWith('ward/'))))
      )
        who.alert = Math.max(who.alert, 2)
      // Only the selected opponent's combat simulation advances this guard.
      if (this.targets.get(who) !== target || !target) who.drewBlade = false
      if (target) this.targets.set(who, target)
      else {
        this.targets.delete(who)
        who.alert = who.aiming = 0
      }
      // Water workers take up short blades only when a defector comes
      // within reach. Never silently rearm someone disarmed by the Voice.
      if (who.post.role === 'keeper' && target && d < 24 && !who.order && !who.dropped)
        who.disarmed = false
      const watch = target ?? visitor
      who.update(
        dt,
        watch?.p ?? { x: who.x + 5000, y: 0, z: who.z },
        field.ground,
        field,
        id === 'prefect' && !retaliating,
        exit,
      )
      if (before.length || field.waves.length || who.footing.down)
        who.rideSand(dt, field.ground, before, field.waves)
    }
  }
  private partyHas(t: Traveller) {
    for (const q of this.party.values()) if (t === q) return true
    return false
  }
  private combat(dt: number) {
    const { field } = this
    let mark: Traveller | undefined,
      best = Infinity
    // The gunship may be a hundred metres off station. Rank targets from
    // its current position so a hidden pilot cannot shield exposed players.
    if (hostile(this.war, this.time) && field.plane.sentry.live) {
      for (const t of this.party.values()) {
        if (t.trial || t.down || enlisted(t.j)) continue
        const d = field.plane.sentryRange(t.p, t.battle) - (t.craft ? 300 : t.battle.hot > 0 ? 200 : 0)
        if (d < best) {
          best = d
          mark = t
        }
      }
    }
    field.plane.fireSentry(dt, mark)
    for (const f of field.fleet) f.trackWarning(dt, f === mark?.craft)
    for (const t of this.party.values()) if (!t.trial) t.battle.step(dt, t.p, !t.down)
  }
  private *effects() {
    for (const other of this.party.values()) yield* other.battle.flashes
  }
  private exposure(t: Traveller, dt: number) {
    const { p, spice, battle } = t
    const { field, time } = this
    if (!t.online || t.trial || t.down || t.drink || t.engulf) {
      spice.offer = undefined
      return
    }
    spice.visit(time, p, battle, this.people)
    const bed = field.ground.conditions(p.x, p.z)
    const amount = bed.rock ? 0 : bed.spice
    const vision = spice.breathe(time, dt, p, amount, amount > 0.05 ? field.floor(p.x, p.z) : p.y, {
      wind: stormExposure(stormAt(this.seed, time, p.z, undefined, p.x), p.z, p.x).wind,
      engines: field.sounds,
      flight: field.plane,
      fleet: field.fleet,
      flashes: this.effects(),
    })
    if (vision) {
      rememberSight(t.j, vision.scene, p, field.ground, this.war.lost)
      t.notes.push({ type: 'vision', vision })
      this.dirty = true
    }
  }
  travelRate = 1
  private sprintSeconds = 0
  private travel(now: number) {
    let moving = false
    for (const t of this.party.values()) {
      if (!t.online || t.down) continue
      const { p, keys } = t
      if (
        t.trial ||
        t.drink ||
        p.mounted ||
        p.floating ||
        p.airborne ||
        p.footing.down ||
        now - t.inputAt > HOLD_MS ||
        !keys.has('ShiftLeft') ||
        keys.has('KeyC') ||
        Math.hypot(p.vx, p.vz) < 4 ||
        (keys.has('KeyW') === keys.has('KeyS') && keys.has('KeyA') === keys.has('KeyD'))
      )
        return false
      moving = true
    }
    return moving
  }
  tick(now: number) {
    this.expire(now)
    if (!this.party.size || this.paused) return
    // Use the last completed movement step. Input timeouts and revival stay on wall time.
    this.sprintSeconds = this.travel(now) ? Math.min(5, this.sprintSeconds + STEP_SECONDS) : 0
    const ramp = Math.max(0, (this.sprintSeconds - 2) / 3)
    this.travelRate = 1 + ramp * ramp * (3 - 2 * ramp)
    const dt = STEP_SECONDS * this.travelRate
    // Bound collision and combat steps even at full travel speed.
    const steps = Math.ceil(dt / (2 * STEP_SECONDS))
    for (let i = 0; i < steps; i++) this.simulateStep(dt / steps, now)
  }
  private simulateStep(dt: number, now: number) {
    this.time += dt
    for (const [id, at] of this.spent) if (at <= this.time) this.spent.delete(id)
    this.refresh(dt, now)
    // Resolve the first shot against the current membership, even if
    // someone joined or departed between two simulation steps.
    for (const t of this.party.values()) {
      t.syncTarget()
      // Allegiance drives pursuit, never bullet collision. A companion
      // standing in front of a hostile guard will intercept the shot.
      const targets = t.battle.world.people
      targets.clear()
      t.foes.clear()
      expireAlarms(t.j, this.time)
      if (t.trial) continue
      for (const [id, person] of this.people) {
        targets.set(id, person)
        if (opposes(t.j, person)) t.foes.set(id, person)
      }
      for (const q of this.party.values())
        if (q !== t && !q.trial && !q.down && (!t.craft || t.craft !== q.craft))
          t.foes.set(q.identity.id, q.target)
      for (const [id, person] of t.foes) targets.set(id, person)
    }
    this.airspace.start(this, dt)
    for (const t of this.party.values()) this.move(t, dt, now)
    this.airspace.resolve(this, dt, now)
    followCrew(this)
    const before = advanceWorms(this, dt, now)
    this.patrol(dt, before)
    this.combat(dt)
    this.campaign.finish(this)
    const sky = heavens(this.time, this.calendar)
    for (const t of this.party.values()) {
      const { p, j, life } = t
      this.exposure(t, dt)
      if (t.trial || t.down) continue
      if (this.time >= t.nextLight) {
        t.nextLight = this.time + 0.24
        t.visibility = this.field.sunlight(p, sky.solar)
      }
      life.time = this.time - dt
      const shade = stormSunlight(stormAt(this.seed, this.time, p.z, undefined, p.x), p, sky.solar)
      life.sample(
        sky.solar,
        shade * (t.craft ? 0.27 : t.visibility),
        p.mounted ? 0 : Math.hypot(p.vx, p.vz),
      )
      life.advance(dt, t.jumps)
      if (!j.defeat && drinkStored(j, life)) {
        t.notes.push({ type: 'pickup', water: true })
        t.note('Drank a flask  ·  ' + flaskCount(j))
        this.dirty = true
      }
      t.jumps = 0
      if (j.defeat || life.dead) this.down(t, j.defeat ?? 'thirst', now)
      else if (
        this.history.releasedAt !== undefined &&
        this.time - this.history.releasedAt <= sweepSeconds + dt &&
        this.field.destroyed(p.x, p.z) &&
        shelter(p.x, p.y, p.z) < 0.75
      )
        this.down(t, 'blast', now)
    }
  }
  save(): SavedWorld {
    return {
      hostOwner: this.hostOwner,
      time: this.time,
      calendar: this.calendar,
      history: this.history,
      war: this.war,
      outposts: [...this.field.outposts.values()],
      fieldLife: this.fieldLife.state,
      worm: this.worm.state,
      scour: this.field.ground.scour.save(this.worm.state.charges),
      provisions: this.provisions,
      nextSeed: this.nextSeed,
      spent: [...this.spent],
      drops: this.drops,
      dropSerial: this.dropSerial,
      hullHealth: [...this.hullHealth],
      actors: [
        ...this.dormant,
        ...Array.from(
          this.people,
          ([id, p]) => [id, patrolState(p)] as [string, ReturnType<typeof patrolState>],
        ),
      ],
    }
  }
}
