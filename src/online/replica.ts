import { turbulence } from '../airspace.ts'
import { Playback, Timeline, approach, aircraft, peer } from './motion.ts'
import {
  buttons,
  HOLD_MS,
  STEP_SECONDS,
  unpack,
  type Approach,
  type Frame,
  type Input,
  type Self,
} from './protocol.ts'
import { Player, type Step } from '../player.ts'
import type { createWorld } from '../world.ts'
import type { Battle, Flash } from '../combat.ts'
import type { Worm } from '../worm.ts'
import type { Riding } from '../riding.ts'
import type { Exploration } from '../exploration.ts'
import type { Survival } from '../cycle.ts'
import { cycle } from '../loadout.ts'
import { has } from '../journey.ts'
import { clamp, mix } from '../geography.ts'
import { equipment, type Equipment } from '../sites.ts'
import type { Channel } from './channel.ts'

type World = Awaited<ReturnType<typeof createWorld>>
const idle = new Set<string>()

// Prediction is cosmetic. Recreate outstanding movement from the latest
// acknowledged pose on a second controller without footsteps or rewards.
// Small disagreement is paid back gradually. A teleport snaps immediately.
export function replica(
  channel: Channel,
  world: World,
  p: Player,
  life: Survival,
  battle: Battle,
  worm: Worm,
  riding: Riding,
  route: Exploration,
  found: string[],
  gear: Equipment,
  sound: (fx: Flash) => void,
  collide: (p: Player) => void,
) {
  const { terrain, flight, works, company, fleet } = world
  const { j } = battle
  const timeline = new Timeline()
  const charges = new Map<number, Approach>()
  const flashes = new Playback()
  const predicted = new Player(terrain, collide, (p, v, d) => works.trace(p, v, d))
  const pending: Input[] = []
  let lifeId = channel.identity.id
  let revision = -1,
    epoch = 0,
    previous: Frame | undefined
  let errorX = 0,
    errorZ = 0
  let sentYaw = 0,
    sentPitch = 0
  let remote = false
  let correction = 0,
    confirmed = 0
  const silent = () => {}
  function synchronize() {
    if (revision !== channel.revision) {
      revision = channel.revision
      const { inventory, ledger } = channel
      j.war = ledger.war
      j.sights = inventory.sights
      j.hookPair = inventory.hookPair
      j.ammo = inventory.ammo
      j.alarms = inventory.alarms
      j.flasks = inventory.flasks
      j.solari = inventory.solari
      world.lockers.drops = ledger.drops ?? []
      j.marks = [...inventory.marks, ...ledger.marks]
      j.damage = { ...ledger.damage }
      j.releasedAt = ledger.releasedAt
      found.splice(0, found.length, ...inventory.found)
      Object.assign(gear, equipment(found))
      life.stillsuit = has(j, 'stillsuit')
      world.fieldLife.state = ledger.fieldLife
      world.lockers.provisions = ledger.provisions
      world.lockers.spent = new Set(ledger.spent)
      works.syncDamage(life.time)
    }
    for (const key of channel.visits) {
      if (route.cells.has(key)) continue
      route.cells.add(key)
      route.route.push(key)
    }
    channel.visits.length = 0
    const s = channel.latest.self
    life.rate = s.rate
    life.water = s.water
    life.sunlight = s.sunlight
    j.equipped = s.equipped
    j.tool = s.tool
    j.hooks = s.hooks
    // Keep the grip predicted until the host has processed the switch.
    for (const input of pending)
      if (input.seq > s.ack)
        for (const action of input.actions ?? []) if (action.kind === 'cycle') cycle(j, gear)
    j.shield = s.shield
    battle.injury = s.injury
    j.fuel = s.fuel
    j.ordnance = s.ordnance
    battle.reloading = s.reloading
    battle.cooldown = s.cooldown
    battle.attack = s.attack
    battle.stab = s.stab
    battle.punching = !!s.punching
    battle.hitMarker = s.hit
  }
  function canShuffle(x: number, z: number, keys: Set<string>) {
    return (
      keys.has('KeyX') &&
      !keys.has('KeyC') &&
      !keys.has('ControlLeft') &&
      has(j, 'step') &&
      !terrain.conditions(x, z).rock
    )
  }
  function reconcile(s: Self, snap: boolean, silence: number) {
    while (pending.length && pending[0].seq <= s.ack) pending.shift()
    predicted.footing.reset()
    Object.assign(predicted.footing, s.footing)
    const { x, y, z, yaw, pitch, phase, vx, vy, vz, airborne, stance, mounted } = s
    p.floating = predicted.floating = !!s.floating
    Object.assign(predicted, { x, y, z, yaw, pitch, phase, vx, vy, vz, airborne, stance, mounted })
    if (!mounted && !s.down && !snap && !s.seeker) {
      // Stop extrapolating if only the return path is still working.
      const lead = Math.max(0, Math.round(6 * (1 - Math.max(0, silence - 180) / HOLD_MS)))
      for (const packet of pending.slice(Math.max(0, pending.length - lead))) {
        if (packet.remote) continue
        const keys = unpack(packet.mask)
        predicted.yaw = packet.yaw
        if (packet.actions?.some((a) => a.kind === 'jump')) predicted.jump()
        const elapsed = STEP_SECONDS * (channel.latest.travelRate ?? 1)
        const steps = Math.ceil(elapsed / (2 * STEP_SECONDS))
        for (let i = 0; i < steps; i++)
          predicted.move(
            elapsed / steps,
            keys,
            silent,
            0,
            life.pace,
            1,
            canShuffle(predicted.x, predicted.z, keys),
          )
      }
    }
    p.footing.reset()
    Object.assign(p.footing, s.footing)
    errorX = predicted.x - p.x
    errorZ = predicted.z - p.z
    const jump = Math.hypot(errorX, errorZ)
    if (snap || s.down || s.seeker || remote || jump > 1.45) {
      p.x = predicted.x
      p.z = predicted.z
      p.y = predicted.y
      p.phase = predicted.phase
      p.stance = predicted.stance
      p.vx = predicted.vx
      p.vz = predicted.vz
      p.vy = predicted.vy
      p.bob = p.roll = p.sprint = 0
      errorX = errorZ = 0
      if (snap || jump > 300 || remote !== !!s.seeker) {
        p.yaw = yaw
        p.pitch = pitch
      }
    }
    remote = !!s.seeker
    p.mounted = mounted
    if (mounted) {
      // Replay only the unacknowledged look deltas over the server's
      // orientation. Keep any motion since the last mouse sample.
      const dx = snap ? 0 : p.yaw - sentYaw,
        dy = snap ? 0 : p.pitch - sentPitch
      sentYaw = yaw
      sentPitch = pitch
      for (const frame of pending)
        if (frame.aboard) {
          sentYaw += frame.yaw
          sentPitch = clamp(sentPitch + frame.pitch, -1.54, 1.54)
        }
      p.yaw = sentYaw + dx
      p.pitch = clamp(sentPitch + dy, -1.54, 1.54)
    } else {
      if (predicted.airborne !== p.airborne || Math.abs(p.y - predicted.y) > 1.4) {
        p.airborne = predicted.airborne
        p.vy = predicted.vy
        p.y = predicted.y
      }
      if (p.airborne) {
        p.y = mix(p.y, predicted.y, 0.4)
        p.vy = mix(p.vy, predicted.vy, 0.4)
      }
    }
  }
  function simulate(
    dt: number,
    keys: Set<string>,
    motion: number,
    zoom: number,
    step: Step,
    active: boolean,
  ) {
    const now = performance.now()
    const { latest } = channel
    const s = latest.self
    const fresh = epoch !== channel.epoch
    if (fresh) {
      if (lifeId !== channel.identity.id) {
        route.cells.clear()
        route.route.length = 0
        lifeId = channel.identity.id
      }
      pending.length = 0
      charges.clear()
      flashes.reset()
      epoch = channel.epoch
    }
    const { a, b, k } = timeline.sample(channel.frames, epoch, (now - channel.received) / 1000, dt)
    life.time = timeline.time
    const changedMount = p.mounted !== s.mounted
    const previousDown = p.footing.down
    const landed = p.footing.landed
    if (previous !== latest) {
      synchronize()
      if (fresh || previous?.self.ack !== s.ack) confirmed = now
      reconcile(s, fresh || changedMount, now - confirmed)
      previous = latest
      correction = 0
    }
    works.age = j.releasedAt === undefined ? Infinity : Math.max(0, life.time - j.releasedAt)
    terrain.scour.display(b.scour)
    worm.state.pressure = latest.pressure
    worm.state.charges.length = 0
    for (const next of b.worms) {
      const w = charges.get(next.id) ?? { ...next }
      approach(
        w,
        a.worms.find((q) => q.id === next.id),
        next,
        k,
      )
      charges.set(next.id, w)
      if (next.id === s.engulf?.worm) worm.state.charges.unshift(w)
      else worm.state.charges.push(w)
    }
    for (const id of charges.keys()) if (!b.worms.some((q) => q.id === id)) charges.delete(id)
    riding.active = s.riding === undefined ? undefined : charges.get(s.riding)
    const onboard = new Set<string>()
    let cabin = flight
    for (const [i, craft] of fleet.entries()) {
      const at = (snapshot: Frame) => (i === 0 ? snapshot.plane : snapshot.airfield[i - 1])
      const state = aircraft(at(a), at(b), k)
      // Seat ownership is authoritative immediately. Interpolate only
      // the airframe so a late snapshot cannot put us back on board.
      const live = at(latest)
      const seat = live.crew?.indexOf(channel.identity.id) ?? -1
      if (seat >= 0) cabin = craft
      craft.localSeat = seat
      craft.remote = seat < 0
      if (live.crew) for (const id of live.crew) if (id) onboard.add(id)
      if (live.crew) craft.crew = live.crew
      else if (craft.count) craft.crew = craft.crew.map(() => null)
      craft.waypoint = live.waypoint
      craft.serviceAt = live.serviceAt ?? 0
      Object.assign(craft.ship, {
        x: state.x,
        y: state.y,
        z: state.z,
        yaw: state.yaw,
        piloted: live.piloted,
        tank: live.tank,
      })
      for (const prop of ['above', 'bank', 'blades', 'climb', 'power', 'pitch', 'threat'] as const)
        craft[prop] = state[prop]
      craft.alignDock()
      craft.stores.flight = craft.ship
    }
    flight.patrol(life.time, 0, p, battle, false)
    const pressed = active && channel.online && !s.down ? keys : idle
    if (s.seeker) {
      p.arrowLook(dt, pressed, zoom)
    } else if (p.mounted) {
      p.arrowLook(dt, pressed, zoom)
      const at = a.self.mounted && b.self.mounted ? a.self : s
      const next = b.self.mounted ? b.self : s
      p.x = mix(at.x, next.x, k)
      p.z = mix(at.z, next.z, k)
      p.y = mix(at.y, next.y, k)
      p.vx = s.vx
      p.vz = s.vz
      p.roll = motion * (riding.active?.hooks ? riding.active.hooks.roll * 0.236 : cabin.bank * 0.45)
      p.sprint = cabin.active ? cabin.power * 0.89 : 0
    } else if (!s.down) {
      const pay = 1 - Math.exp(-dt * 11)
      const dx = errorX * pay,
        dz = errorZ * pay
      p.x += dx
      p.z += dz
      errorX -= dx
      errorZ -= dz
      correction += dt
      if (correction < 0.38 && now - channel.received < 400 && now - confirmed < HOLD_MS) {
        const elapsed = dt * (latest.travelRate ?? 1)
        const steps = Math.ceil(elapsed / (2 * STEP_SECONDS))
        for (let i = 0; i < steps; i++)
          p.move(
            elapsed / steps,
            pressed,
            step,
            motion,
            life.pace,
            zoom,
            canShuffle(p.x, p.z, pressed),
            p.floating ? turbulence(terrain.seed, life.time, p) : undefined,
          )
      } else p.arrowLook(dt, pressed, zoom)
    }
    const sent = channel.input(
      buttons(pressed),
      p.mounted ? p.yaw - sentYaw : p.yaw,
      p.mounted ? p.pitch - sentPitch : p.pitch,
      now,
      p.mounted,
    )
    if (sent) {
      sentYaw = p.yaw
      sentPitch = p.pitch
      pending.push(sent)
      if (pending.length > 16) pending.shift()
    }
    const others = b.players
      .filter((q) => !onboard.has(q.id))
      .map((q) =>
        peer(
          a.players.find((old) => old.id === q.id),
          q,
          k,
        ),
      )
    company.time = life.time
    company.replicate(a.actors, b.actors, others, k, dt, (walker, side) => {
      if (!terrain.conditions(walker.x, walker.z).rock)
        world.tracks.add(walker.x, walker.z, walker.yaw, side, walker.speed)
    })
    battle.flashes.length = 0
    for (const fx of flashes.read(channel.frames, dt, sound))
      if (fx.remaining > 0) battle.flashes.push(fx)
    battle.rockets.splice(0, battle.rockets.length, ...b.rockets)
    return { changedMount, slip: !previousDown && p.footing.down, landed: !landed && p.footing.landed }
  }
  return { simulate }
}
