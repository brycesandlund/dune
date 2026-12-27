import { MusicDirector, type Call } from '../src/music/director.ts'
import { cues, Rotation, quiet, type Cue } from '../src/music/cues.ts'
import { heavens } from '../src/cycle.ts'
import { shelter } from '../src/landmarks.ts'
import { stormAt, stormExposure } from '../src/storm.ts'
import type { Room } from './room.ts'
import type { Traveller } from './character.ts'
import type { SharedScore } from '../src/online/protocol.ts'

// A single playhead runs on host time. Keep a stable listener on ties,
// letting urgent events anywhere in the party take priority.
function rank({ scene }: Call) {
  if (quiet.has(scene)) return 0
  if (['victory', 'conquest', 'atomic', 'liberation', 'invasion'].includes(scene)) return 4
  if (['worm', 'below', 'harvester', 'burner', 'siege', 'vision', 'awaken'].includes(scene)) return 3
  if (['combat', 'dogfight', 'raid', 'finalist', 'crossing'].includes(scene)) return 2
  return 1
}
export class PartyScore {
  private listeners = new WeakMap<Traveller, MusicDirector>()
  private rotation = new Rotation()
  private call?: Call
  private cue?: Cue
  private start = 0
  private serial = 0
  private rest = 0
  private listener?: Traveller
  private heldAt?: number
  private pausedSeconds = 0
  sample(room: Room, now: number, library: ReadonlyMap<number, string>): SharedScore | undefined {
    if (!library.size) return
    // Shared music follows real time through accelerated travel, but
    // holds the current cue and any pending transitions during a world pause.
    if (room.paused) this.heldAt ??= now
    else if (this.heldAt !== undefined) {
      this.pausedSeconds += Math.max(0, now - this.heldAt)
      this.heldAt = undefined
    }
    now = (this.heldAt ?? now) - this.pausedSeconds
    const { time, seed, war } = room
    const ignition = room.history.releasedAt
    if (ignition !== undefined && time - ignition < 16)
      return this.play({ scene: 'atomic', lead: 2.24 - (time - ignition) }, now, library)
    const { night } = heavens(time, room.calendar)
    let best: Call | undefined, listener: Traveller | undefined
    for (const t of room.party.values()) {
      if (!t.online || t.down) continue
      let director = this.listeners.get(t)
      if (!director) this.listeners.set(t, (director = new MusicDirector()))
      const { p, trial } = t
      const weather = stormAt(seed, time, p.z, undefined, p.x)
      const call: Call = trial
        ? { scene: trial.round === 2 ? 'finalist' : 'arena' }
        : director.select(
            {
              player: p,
              time,
              night,
              rate: 1,
              water: t.life.water,
              indoor: shelter(p.x, p.y, p.z),
              spice: room.field.ground.conditions(p.x, p.z).spice,
              front: weather.height > 900 ? undefined : weather.front,
              rumble: stormExposure(weather, p.z, p.x).rumble,
              riding: !!t.riding.active,
              flight: { active: !!t.craft, threat: t.craft?.threat ?? 0 },
              battle: t.battle,
              war,
              charges: room.worm.state.charges,
              ritual: { active: !!t.drink, drink: t.drink ? 4.47 - (t.drink - time) : 0 },
            },
            now,
          )
      if (!best || rank(call) > rank(best) || (rank(call) === rank(best) && t === this.listener)) {
        best = call
        listener = t
      }
    }
    this.listener = listener
    return this.play(best ?? { scene: 'loss' }, now, library)
  }
  play(call: Call, now: number, library: ReadonlyMap<number, string>): SharedScore | undefined {
    const { scene, lead } = call
    const changed = this.call?.scene !== scene || this.call?.event !== call.event
    this.call = call
    if (!changed && this.cue && now - this.start >= this.cue.end - (quiet.has(scene) ? 0 : 1.6)) {
      this.cue = undefined
      this.rest = quiet.has(scene) ? now + 10 + Math.random() * 17 : now
    }
    if (changed || (!this.cue && now >= this.rest)) {
      const cue = (this.cue = this.rotation.pick(scene, library))
      if (!cue) return
      this.serial++
      this.start =
        now -
        (cue.accent !== undefined && lead !== undefined
          ? Math.min(cue.end - 3, Math.max(cue.start, cue.accent - lead))
          : cue.start)
    }
    const cue = this.cue
    return cue
      ? { scene, index: cues[scene].indexOf(cue), serial: this.serial, position: now - this.start, lead }
      : undefined
  }
}
