import { clamp, smooth } from '../geography.ts'
import type { Direction } from '../cycle.ts'
import { PLAYBACK_DELAY, STEP_SECONDS } from '../online/protocol.ts'
import { recovered } from '../journey.ts'
import { city } from '../landmarks.ts'
import { stormAt, stormExposure } from '../storm.ts'
import type { EngineSound } from '../works/machinery.ts'
import { rangeTo } from './atlas.ts'
import { battleClock, infantry, pairs, type Side } from './battle.ts'
import { crewMember, descending, escortAt, pedestrians, raider } from './population.ts'
import { Wildlife, type Startle } from './wildlife.ts'
import type { War } from './state.ts'

export type Quarry = Direction & {
  id: string
  yaw: number
  scale: number
  kind: 'mouse' | 'fox' | 'hawk' | 'human'
  team?: Side
  variant?: number
  // Catwalk crew tumble outwards clear of the moving tracks.
  landing?: { x: number; z: number }
}
export type Body = Quarry & {
  at: number
  floor: number
  drained?: boolean
  pitch?: number
  bank?: number
}
export type FieldState = {
  flights: Record<string, Startle>
  bodies: Record<string, Body>
}
export interface Habitat {
  floor(x: number, z: number): number
  destroyed(x: number, z: number): boolean
  sounds: readonly EngineSound[]
}
export function bodyPose(a: Body, time: number) {
  const dt = Math.max(0, time - a.at)
  const fall = smooth(clamp(dt / (a.kind === 'human' ? 0.69 : 0.36)))
  // Birds and descending troops must land before anyone can collect water.
  const y = Math.max(a.floor, a.y - 4.9 * dt * dt)
  const out = a.landing ? clamp(dt / Math.sqrt(Math.max(0.001, (a.y - a.floor) / 4.9))) : 0
  const x = a.x + ((a.landing?.x ?? a.x) - a.x) * out
  const z = a.z + ((a.landing?.z ?? a.z) - a.z) * out
  return { fall, x, y, z, landed: y === a.floor }
}
export const yields = { human: recovered, fox: 0.12, hawk: 0.08, mouse: 0.045 }
export const remainsName = {
  human: 'Fallen traveller',
  fox: 'Kit fox',
  hawk: 'Desert hawk',
  mouse: 'Kangaroo mouse',
}

// The models are instanced, so the room only stores deviations from their
// seeded motion. Wounds and bodies belong to the world, never the shooter.
export class FieldLife {
  state: FieldState = { flights: {}, bodies: {} }
  readonly wildlife = new Wildlife()
  private seed: number
  private works: Habitat
  private war?: War
  // Runtime invalidation for the occupation census. Corpses themselves
  // are already persisted in state, and a new room always recounts.
  crewLosses = 0
  destroyed(x: number, z: number) {
    return this.works.destroyed(x, z)
  }
  private wrecks?: ReadonlyMap<string, number>
  private time = 0
  // A hawk moves farther than its own width during the interpolation
  // delay. Recheck recent host poses for direct shots, never player input.
  private history: { time: number; poses: Map<string, Quarry> }[] = []
  recentHit(id: string, test: (q: Quarry) => number) {
    let best = Infinity
    for (const { poses } of this.history) {
      const old = poses.get(id)
      if (old) best = Math.min(best, test(old))
    }
    return best
  }
  private wounds = new Map<string, { hp: number; until: number }>()
  constructor(seed: number, works: Habitat) {
    this.seed = seed
    this.works = works
  }
  update(
    time: number,
    eyes: Direction[],
    war?: War,
    authoritative = true,
    wrecks?: ReadonlyMap<string, number>,
  ) {
    this.wrecks = wrecks
    if (authoritative && war && time > this.time) {
      const since = time - PLAYBACK_DELAY - 2 * STEP_SECONDS
      while (this.history.length && this.history[0].time < since) this.history.shift()
      if (this.time >= since && this.wildlife.visible.size)
        this.history.push({ time: this.time, poses: new Map(this.wildlife.visible) })
    }
    this.time = time
    this.war = war
    const { flights, bodies } = this.state
    if (authoritative) {
      for (const [id, hit] of this.wounds) if (time >= hit.until) this.wounds.delete(id)
      for (const [id, a] of Object.entries(bodies)) {
        // Wildlife returns to its den after ten minutes. Residents stay
        // where they fell. Temporary formations leave with the battle.
        if (
          time - a.at > 600 &&
          (a.kind !== 'human' ||
            id.includes('-troop-') ||
            id.startsWith('raid/') ||
            id.startsWith('lance/'))
        )
          delete bodies[id]
      }
    }
    this.wildlife.update(this.seed, time, this.works, eyes, flights, bodies, authoritative)
  }
  visit(origin: Direction, reach: number, test: (q: Quarry) => void) {
    const { war: w, time: t, works } = this
    const close = (q: Quarry) => {
      if (
        Math.abs(q.x - origin.x) > reach + 2 ||
        Math.abs(q.z - origin.z) > reach + 2 ||
        this.state.bodies[q.id]
      )
        return
      test(q)
    }
    for (const a of this.wildlife.visible.values()) {
      const weather = stormAt(this.seed, t, a.z, undefined, a.x)
      if (stormExposure(weather, a.z, a.x).wind < 0.88) close(a)
    }
    if (!w) return
    const clock = battleClock(w, t)
    const onStreet = (q: Quarry) => {
      if (!works.destroyed(q.x, q.z)) close(q)
    }
    pedestrians(w, t, origin, clock, onStreet)
    const dx = origin.x - city.x,
      dz = origin.z - city.z
    if (clock.active && dx > -682 && dx < 1550 && Math.abs(dz) < 1020) {
      for (let i = 0; i < pairs; i++)
        for (const incoming of [false, true]) {
          const f = infantry(clock, w, i, incoming, t, true)
          if (!f || f.fall > 0 || w.casualties[f.id] !== undefined || rangeTo(f, origin) > 899) continue
          close({ ...f, kind: 'human', scale: 0.964 + (i % 15) * 0.006 })
        }
    }
    if (w.victory !== undefined && t >= w.victory && dx < 580 && Math.abs(dz) < 459)
      for (const side of [-1, 1]) for (let i = 0; i < 24; i++) onStreet(escortAt(t - w.victory, side, i))
    const floor = (x: number, z: number) => works.floor(x, z)
    for (const m of works.sounds) {
      if (rangeTo(m, origin) > 742) continue
      if (!m.stopped) for (const side of [-1, 1]) close(crewMember(w, t, m, side))
      const a = w.ambush
      if (a && a.id === m.id && t >= a.at && t < a.at + 30)
        for (const side of [-1, 1]) for (const i of [-1, 0, 1]) close(raider(a, side, i, floor))
    }
    for (const patrol of w.patrols) {
      if (t > (this.wrecks?.get(patrol.id) ?? Infinity)) continue
      for (let i = 0; i < patrol.count; i++) {
        const soldier = descending(patrol, i, t, floor)
        if (soldier) onStreet(soldier)
      }
    }
  }

  hurt(q: Quarry, amount: number) {
    const { id, x, y, z, yaw, scale, kind, team, variant } = q
    if (this.state.bodies[id]) return false
    const hp = (this.wounds.get(id)?.hp ?? (kind === 'human' ? 1 : kind === 'fox' ? 0.38 : 0.2)) - amount
    if (hp > 0) {
      this.wounds.set(id, { hp, until: this.time + 30 })
      return false
    }
    this.wounds.delete(id)
    delete this.state.flights[id]
    this.wildlife.visible.delete(id)
    if (this.war && id.includes('-troop-')) this.war.casualties[id] = this.time
    const { landing } = q
    const floor = this.works.floor(landing?.x ?? x, landing?.z ?? z)
    const body: Body = { id, x, y, z, yaw, scale, kind, team, variant, at: this.time, floor, landing }
    if (kind !== 'human') {
      // Align the resting body to the local dune, independent of the
      // animal's take-off pose or the camera of whoever shot it.
      const span = kind === 'mouse' ? 0.09 : 0.29
      const sn = span * Math.sin(yaw),
        cs = span * Math.cos(yaw)
      const forward = this.works.floor(x + sn, z + cs) - this.works.floor(x - sn, z - cs)
      const across = this.works.floor(x + cs, z - sn) - this.works.floor(x - cs, z + sn)
      body.pitch = -Math.atan2(forward, 2 * span)
      body.bank = Math.atan2(across * Math.cos(body.pitch), 2 * span)
    }
    this.state.bodies[id] = body
    if (id.startsWith('deck/') || id.startsWith('lance/')) this.crewLosses++
    return true
  }
  remains(id: string) {
    if (!Object.hasOwn(this.state.bodies, id)) return
    const a = this.state.bodies[id]
    if (a.drained) return
    const { x, z, landed } = bodyPose(a, this.time)
    if (landed && !this.works.destroyed(x, z)) return { x, y: a.floor, z, kind: a.kind }
  }
}
