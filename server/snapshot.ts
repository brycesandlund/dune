import { threatens } from '../src/campaign/house.ts'
import { canShare, rescueTarget } from './commands.ts'
import type { Flight } from '../src/flight.ts'
import type { Room } from './room.ts'
import { distance } from '../src/combat.ts'
import type { Traveller } from './character.ts'
import {
  packOther,
  packApproach,
  type WireFrame,
  type Actor,
  type Beacon,
  type BeaconSignal,
  type Effects,
  type PackedOther,
} from '../src/online/protocol.ts'

const q = (n: number) => Math.round(n * 1000) / 1000

// Compare rounded, public values. A row containing a new footing object
// is always sent so a falling body keeps animating even when stationary.
function changes<Row extends unknown[]>(previous: Row[], rows: Row[]) {
  return rows.map((row, i) => {
    const old = previous[i]
    return old?.length === row.length && row.every((v, k) => old[k] === v) ? i : row
  })
}

// Each socket has its own cursor. Never advance it when skipping a
// congested connection, and always send a complete first snapshot.
export class Snapshot {
  private ledger = ''
  private inventory = ''
  private visited = 0
  private people: Actor[] = []
  private players: PackedOther[] = []
  frame(room: Room, t: Traveller): WireFrame {
    const { field, history } = room
    const f = field.plane
    const scour = field.ground.scour
    const beacons: Beacon[] = [],
      signals: BeaconSignal[] = [],
      actors: Actor[] = [],
      players: PackedOther[] = [],
      flashes: Effects[] = []
    const describe = (plane: Flight) => {
      const { bank, pitch, above, power, blades, climb, threat } = plane
      const crew = plane.ship.piloted ? plane.crew.slice() : undefined
      return {
        ...plane.ship,
        driver: crew?.[0] ?? undefined,
        crew,
        bank,
        pitch,
        above,
        power,
        blades,
        climb,
        threat,
        waypoint:
          t.craft === plane && plane.waypoint && plane.waypoint.until > room.time
            ? plane.waypoint
            : undefined,
        serviceAt: t.craft === plane ? plane.serviceAt : undefined,
      }
    }
    const frame: WireFrame = {
      type: 'frame',
      time: room.time,
      travelRate: room.paused ? 0 : room.travelRate,
      paused: room.paused || undefined,
      menuPaused: room.menuPaused(t) || undefined,
      canPause: room.isHost(t) || undefined,
      nextSeed: t.down ? room.nextSeed : undefined,
      self: {
        ...t.self(t.riding.active && room.id(t.riding.active)),
        rescue: rescueTarget(room, t),
        ordnance: t.craft?.stores.ordnance,
      },
      players: [],
      actors,
      flashes,
      rockets: [],
      plane: describe(f),
      airfield: field.fleet.slice(1).map(describe),
      worms: room.worm.state.charges.map((w) => packApproach(w, room.id(w))),
      pressure: t.pressure,
      scour: scour.profile.slice(0, 8 * scour.count),
    }
    for (const other of room.party.values()) {
      if (t.trial || other.trial) continue
      // Both calls travel beyond the actor streaming radius. The handheld
      // beacon shares only its original position, even with its sender.
      if (other !== t && other.seeker && distance(other.seeker, t.p) < 260) {
        const { x, y, z, yaw, pitch } = other.seeker
        ;(frame.seekers ??= []).push({
          owner: other.identity.id,
          x,
          y,
          z,
          yaw,
          pitch,
          strike: !!other.seeker.dash || undefined,
        })
      }
      if (other.beacon && other.beacon.until > room.time) signals.push(other.beacon)
      if (other !== t && other.down && other.down.left > 0) {
        const { x, y, z } = other.p
        const { id, name } = other.identity
        beacons.push({ id, name, x, y, z })
      }
      if (other !== t && distance(t.p, other.p) < 930) {
        players.push(packOther(other.other()))
        if (canShare(t, other)) {
          const { id, name } = other.identity
          ;(frame.self.share ??= []).push({
            id,
            name,
            water: Math.round(100 * other.life.water),
            flasks: other.j.flasks ?? 0,
          })
        }
      }
      for (const fx of other.battle.flashes) {
        if (fx.remaining <= 0 || Math.min(distance(fx.from, t.p), distance(fx.to, t.p)) > 1800) continue
        // Only the wearer gets a camera flash. The other players see a
        // pulse travelling over that person's field at the impact point.
        const field =
          other !== t && fx.field && 'direction' in fx.field
            ? { ...fx.field, holder: other.identity.id }
            : fx.field
        flashes.push({ ...fx, field, id: room.id(fx), mine: other === t && fx.mine })
      }
      for (const rocket of other.battle.rockets)
        if (distance(t.p, rocket.tip) < 930) frame.rockets.push(rocket)
    }
    for (const [id, a] of room.people) {
      if (t.trial || distance(a, t.p) > 930) continue
      const actor: Actor = [
        id,
        q(a.x),
        q(a.y),
        q(a.z),
        q(a.yaw),
        q(a.speed),
        q(a.stride),
        q(a.gaze),
        q(a.pitch),
        q(a.aiming),
        q(a.hp),
        q(a.fall),
        q(a.hurt),
        +a.disarmed |
          (Number(a.charging) << 1) |
          (Number(threatens(t.j, a, room.time < t.provokedUntil)) << 2) |
          (+a.drewBlade << 3) |
          (Math.round(15 * a.strike) << 4),
      ]
      if (a.footing.down || a.footing.height) actor.push({ ...a.footing })
      actors.push(actor)
    }
    frame.players = changes(this.players, players)
    frame.actors = changes(this.people, actors)
    this.players = players
    this.people = actors
    const ledger = {
      beacons,
      signals,
      war: room.war,
      marks: history.marks,
      damage: history.damage ?? {},
      releasedAt: history.releasedAt,
      fieldLife: room.fieldLife.state,
      provisions: room.provisions,
      spent: [...room.spent.keys()],
      drops: room.drops.filter((d) => Math.hypot(d.x - t.p.x, d.z - t.p.z) < 125),
    }
    const digest = JSON.stringify(ledger)
    if (this.ledger !== digest) {
      this.ledger = digest
      frame.ledger = ledger
    }
    const inventory = {
      sights: t.j.sights,
      solari: t.j.solari,
      alarms: t.j.alarms,
      ammo: t.j.ammo,
      flasks: t.j.flasks,
      marks: t.j.marks,
      found: t.found,
      hookPair: t.j.hookPair,
    }
    const items = JSON.stringify(inventory)
    if (this.inventory !== items) {
      this.inventory = items
      frame.inventory = inventory
    }
    if (t.route.route.length > this.visited) {
      frame.visits = t.route.route.slice(this.visited)
      this.visited = t.route.route.length
    }
    return frame
  }
}
