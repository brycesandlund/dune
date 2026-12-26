import { belt, inSouth, latitude, rangeTo, type Place } from '../campaign/atlas.ts'
import { chapter, siegeLength, type War } from '../campaign/state.ts'
import type { Battle } from '../combat.ts'
import type { Flight } from '../flight.ts'
import { burrows, chamber } from '../landmarks.ts'
import { insideValley } from '../plateau.ts'
import { stormSpeed } from '../storm.ts'
import { secondsToStrike, type Charge } from '../worm.ts'
import { quiet, type Scene } from './cues.ts'

export interface Field {
  player: Place
  time: number
  rate: number
  water: number
  night: number
  indoor: number
  spice: number
  front?: number
  rumble: number
  riding: boolean
  flight: Pick<Flight, 'active' | 'threat'>
  battle: Pick<Battle, 'flashes' | 'hot' | 'injury' | 'rockets'>
  war?: War
  charges: Charge[]
  ritual: { active: boolean; drink: number }
}

export interface Call {
  scene: Scene
  // Seconds on the listener's clock. Never alter the simulation for a cue.
  lead?: number
  event?: Charge | string | number
}
export type Situation = Field | Call

function underFire({ player: p, battle: b, flight: f }: Field) {
  return (
    b.hot > 0 ||
    f.threat > 0.15 ||
    b.flashes.some(
      (h) => h.kind !== 'order' && (h.mine || rangeTo(p, h.to) < 42 || rangeTo(p, h.from) < 64),
    ) ||
    b.rockets.some((r) => rangeTo(p, r.aim) < 68 || rangeTo(p, r.tip) < 54)
  )
}

// Track one arrival through lock, breach and the first seconds of the
// aftermath. Other players' distant charges should not score this listener.
function approach({ charges, player: p, rate }: Field, current?: Call) {
  let best: Call | undefined
  let sign = false
  let priority = Infinity
  for (const w of charges) {
    if (w.hooks || w.dive) continue
    const toTarget = Math.hypot(w.x + w.dx * w.remaining - p.x, w.z + w.dz * w.remaining - p.z)
    const tracking = current?.event === w
    const margin = tracking ? 240 : 0
    if (toTarget > 560 + w.radius * 2 + margin && rangeTo(w, p) > 315 + w.radius + margin) continue
    const lead = secondsToStrike(w) / rate
    if (lead < (tracking ? -6 : -0.35)) continue
    if (lead > (tracking ? 56 : 48)) {
      if (lead < 105) sign = true
      continue
    }
    const scene = w.harvest || w.trackingCutter ? 'harvester' : w.below ? 'below' : 'worm'
    // Preserve the musical phrase if two heads arrive almost together.
    // A completed strike can ring out unless a second one is imminent.
    const rank = lead < -1 ? 10 : lead - (tracking ? 3 : 0)
    if (rank < priority) {
      best = { scene: tracking ? current.scene : scene, lead, event: w }
      priority = rank
    }
  }
  return { best, sign }
}

export class MusicDirector {
  private last?: Call
  private since = 0
  private combatUntil = 0
  private lastInjury?: number
  private awakenUntil = 0
  private priorDrink = 0
  private pending?: Scene
  private pendingSince = 0

  // Wall-clock release and hysteresis keep single shots, a stray step
  // across a doorway, or a jittery packet from cutting the score to pieces.
  select(s: Situation, now: number): Call {
    const wanted = 'scene' in s ? s : this.field(s, now)
    const last = this.last
    if (last && wanted.scene !== last.scene && quiet.has(wanted.scene)) {
      if (this.pending !== wanted.scene) {
        this.pending = wanted.scene
        this.pendingSince = now
      }
      // Let the phrase resolve after the danger passes. A new threat
      // still takes over immediately, as does relief from dehydration.
      const quietBefore = quiet.has(last.scene)
      const warning = last.scene === 'thirst' || last.scene === 'critical'
      const settle = quietBefore
        ? 5
        : warning
          ? 2.5
          : last.scene === 'combat' || last.scene === 'dogfight'
            ? 5
            : 11
      if (now - this.pendingSince < settle || (quietBefore && now - this.since < 28))
        return { scene: last.scene, event: last.event }
    }
    this.pending = undefined
    if (last?.scene !== wanted.scene) this.since = now
    this.last = wanted
    return wanted
  }

  private field(s: Field, now: number): Call {
    const { player: p, war: w, time: t, rate, ritual } = s
    const current = this.last?.scene
    const hit = this.lastInjury !== undefined && s.battle.injury > this.lastInjury + 0.01
    this.lastInjury = s.battle.injury
    if (hit || underFire(s)) this.combatUntil = now + 7
    if (ritual.active && ritual.drink >= 4.47 && this.priorDrink < 4.47) this.awakenUntil = now + 23
    this.priorDrink = ritual.active ? ritual.drink : 0
    if (now < this.awakenUntil) return { scene: 'awaken' }
    if (ritual.active)
      return ritual.drink ? { scene: 'vision', lead: 4.47 - ritual.drink } : { scene: 'ritual' }
    const charge = w?.burners
      .filter((b) => t <= b.at + 3 && rangeTo(p, b) < 622)
      .sort((a, b) => a.at - b.at)[0]
    if (charge) return { scene: 'burner', lead: (charge.at - t) / rate, event: charge.at }
    const { best, sign } = approach(s, this.last)
    if (best) return best
    if (w) {
      const phase = chapter(w, t)
      if (w.victory !== undefined && t - w.victory < 74) return { scene: 'victory' }
      if (w.conquest !== undefined && t - w.conquest < 74) return { scene: 'conquest' }
      const a = w.ambush
      if (a && t >= a.at && t < a.at + 25 && rangeTo(p, a.site) < 1100)
        return { scene: 'raid', lead: (a.at + 16 - t) / rate, event: a.id }
      const siege = w.siege
      if (siege && !siege.recalled && !siege.stopped && rangeTo(p, burrows[siege.index]) < 1700) {
        if (siege.razed !== undefined && t - siege.razed < 42) return { scene: 'loss' }
        if (!siege.sunk && !siege.razed && t >= siege.at && t < siege.at + siegeLength + 5)
          return { scene: 'siege', lead: (siege.at + siegeLength - t) / rate, event: siege.id }
      }
      if (insideValley(p.x, p.z, 850) && (phase === 'invasion' || phase === 'liberation'))
        return { scene: phase }
    }
    if (now < this.combatUntil) return { scene: s.flight.active ? 'dogfight' : 'combat' }
    if (s.water <= 0.055 || (current === 'critical' && s.water < 0.075)) return { scene: 'critical' }
    if (s.water <= 0.15 || (current === 'thirst' && s.water < 0.18)) return { scene: 'thirst' }
    if (s.riding) return { scene: latitude(p.x, p.z) > belt - 760 ? 'crossing' : 'ride' }
    if (s.indoor > 0.5) return { scene: chamber(p.x, p.z)?.vault ? 'vault' : 'sietch' }
    if (w?.patrols.some((a) => t >= a.at && t - a.at < 67 && rangeTo(p, a) < 315))
      return { scene: 'patrol' }
    if (s.rumble > (current === 'storm' ? 0.18 : 0.46)) {
      const lead = s.front === undefined ? 0 : (s.front - p.z) / stormSpeed / rate
      return { scene: 'storm', lead: lead > 0 ? lead : undefined }
    }
    if (s.flight.active) return { scene: 'flight' }
    if (sign) return { scene: 'sign' }
    if (inSouth(p)) return { scene: 'south' }
    if (insideValley(p.x, p.z, 225))
      return { scene: w && chapter(w, t) === 'occupation' ? 'occupation' : 'city' }
    if (s.spice > 0.63) return { scene: 'spice' }
    return { scene: s.night > 0.45 ? 'night' : 'desert' }
  }
}
