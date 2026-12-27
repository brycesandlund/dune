import { sweptContact, fatalSpeed, turbulence } from '../src/airspace.ts'
import { award } from '../src/journey.ts'
import type { Direction } from '../src/cycle.ts'
import { seat, type Flight } from '../src/flight.ts'
import type { Structure } from '../src/works/space.ts'
import type { Hull } from '../src/combat.ts'
import type { Room } from './room.ts'
import type { Traveller } from './character.ts'

const zero = { x: 0, y: 0, z: 0 }
function delta(a: Direction, b: Direction) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }
}
function centre(t: Traveller) {
  const pos = t.craft?.ship ?? t.p
  return { x: pos.x, y: pos.y + (t.craft ? 2 : 0.9), z: pos.z }
}
// The parked hitbox excludes the moving wings. Include their working
// span in flight, folding it down as the blades wind to a stop.
function envelope(t: Traveller, end: Direction): Structure {
  const f = t.craft
  if (!f)
    return {
      site: { x: end.x, z: end.z, cos: 1, sin: 0 },
      reach: 1,
      boxes: [{ x: 0, z: 0, a: 0.38, b: 0.38, low: end.y - 0.86, high: end.y + 0.86 }],
    }
  if (f.blades < 0.18) return f.dock
  const y = f.ship.y + 3.35
  const wing = {
    x: 0,
    z: -2.85,
    a: Math.min(12, 2 + f.blades * 16),
    b: 2.35,
    low: y - 0.85,
    high: y + 0.85,
  }
  return { site: f.dock.site, reach: 15, boxes: [...f.dock.boxes, wing] }
}
type Track = { pilot: Traveller; start: Direction; end: Direction; impact: number; hit: boolean }

// Capture both ends of each pilot's flight before resolving anything. A
// fatal head-on hit must never let the second pilot inherit a free escape
// because the first pilot was processed (and dismounted) first.
export class Airspace {
  private flights: Track[] = []
  private previous = new Map<string, Direction>()
  private movement = new Map<Hull, Direction>()
  start(room: Room, dt: number) {
    this.flights.length = 0
    for (const pilot of room.party.values()) {
      if (pilot.down || pilot.trial || !(pilot.seat === 0 || pilot.p.floating)) continue
      const start = centre(pilot)
      this.flights.push({ pilot, start, end: start, impact: 0, hit: false })
    }
    this.movement.clear()
    if (!this.flights.length) {
      this.previous.clear()
      return
    }
    const next = new Map<string, Direction>()
    for (const hull of room.field.hulls) {
      const box = hull.boxes[0]
      if (!box || (!box.high && !box.low)) continue
      const current = { x: hull.site.x, y: box.low, z: hull.site.z }
      const last = this.previous.get(hull.id)
      next.set(hull.id, current)
      const move = last ? delta(current, last) : zero
      // A respawn or a newly streamed ship isn't a sweep across the map.
      this.movement.set(hull, Math.hypot(move.x, move.y, move.z) > dt * 300 ? zero : move)
    }
    this.previous = next
  }

  fly(room: Room, pilot: Traveller, f: Flight, dt: number) {
    const fuel = f.fuel
    const speed = f.fly(
      dt,
      pilot.p,
      pilot.keys,
      pilot.battle.world.trace,
      1,
      turbulence(room.seed, room.time, f.ship),
    )
    f.alignDock()
    const track = this.flights.find((q) => q.pilot === pilot)
    if (track) track.impact = speed
    if ((fuel > 0.2 && f.fuel <= 0.2) || (fuel > 0 && !f.fuel)) {
      for (const t of room.party.values())
        if (t.craft === f)
          t.note(
            f.fuel
              ? 'Fuel low   ·   Land and exit at a flight pad'
              : 'Engine out   ·   Brace for impact',
          )
    }
  }

  resolve(room: Room, dt: number, now: number) {
    if (!this.flights.length) return
    const paths = this.flights.flatMap((flight) => {
      const { pilot, start } = flight
      if (pilot.down || (!pilot.craft && !pilot.p.floating)) return []
      const end = (flight.end = centre(pilot))
      return [{ flight, shape: envelope(pilot, end), move: delta(end, start) }]
    })
    const contact = (flight: Track, speed: number) => {
      flight.impact = Math.max(flight.impact, speed)
      flight.hit = true
    }
    for (const [i, { flight, shape, move }] of paths.entries()) {
      const { pilot } = flight
      if (pilot.craft) {
        const closing = room.field.sweepAircraft(shape, move)
        if (closing > 0) contact(flight, closing / dt)
      }
      for (let k = i + 1; k < paths.length; k++) {
        const other = paths[k]
        const speed = sweptContact(shape, move, other.shape, other.move) / dt
        if (!speed) continue
        // The person in a harness takes the hit against a heavier craft.
        if (!pilot.craft || other.flight.pilot.craft) contact(flight, speed)
        if (!other.flight.pilot.craft || pilot.craft) contact(other.flight, speed)
      }
      for (const [hull, motion] of this.movement) {
        const speed = sweptContact(shape, move, hull, motion) / dt
        if (!speed) continue
        contact(flight, speed)
        if (pilot.craft && speed >= fatalSpeed) {
          // A scout can bring down another small plane. Ramming a huge
          // carrier or harvester only chips its remaining hull strength.
          const key = 'wreck/' + hull.id
          const remaining = (room.hullHealth.get(key) ?? hull.strength) - Math.min(2.3, speed / 17)
          room.hullHealth.set(key, remaining)
          if (remaining <= 0 && !room.history.marks.some((mark) => mark.startsWith(key + '@')))
            award(room.history, key + '@' + room.time.toFixed(3))
        }
        break
      }
    }
    for (const { pilot, start, end, impact, hit } of this.flights) {
      if (pilot.down) continue
      const f = pilot.craft
      if (!f && !pilot.p.floating) continue
      if (hit && impact < fatalSpeed) {
        // A low speed nudge arrests the approach. Reversing must still
        // work, even with the skids touching a slowly moving carrier.
        if (f) {
          Object.assign(f.ship, { x: start.x, y: start.y - 2, z: start.z })
          f.power = f.climb = 0
          f.alignDock()
        }
        Object.assign(pilot.p, {
          x: start.x,
          y: start.y + (f ? seat - 2 - pilot.p.eye : -0.9),
          z: start.z,
          vx: 0,
          vy: 0,
          vz: 0,
        })
      }
      if (impact < 10) continue
      const team = f ? [...room.party.values()].filter((t) => t.craft === f) : [pilot]
      if (impact >= (f ? fatalSpeed : 18)) {
        if (f) {
          ;(room.history.damage ??= {})[f.dockId + '.0'] = 100
          pilot.battle.flash('crash', end, end, 4.75)
        }
        for (const member of team) room.down(member, 'crash', now)
        room.dirty = true
      } else {
        for (const member of team) member.battle.land(0.12 + 0.047 * (impact - 10), 'crash')
        if (f) pilot.battle.flash('impact', end, end, 0.32)
      }
    }
  }
}
