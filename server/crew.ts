import type { Traveller } from './character.ts'
import type { Room } from './room.ts'
import { stations, stationGun, type Flight } from '../src/flight.ts'
import { loadRounds, magazine } from '../src/stores.ts'
import { reticle, traceShot } from '../src/combat.ts'

export function park(room: Room, f: Flight) {
  f.ship.piloted = false
  f.crew.fill(null)
  f.bank = f.pitch = f.blades = f.power = f.climb = f.above = 0
  f.settle(room.field.floor(f.ship.x, f.ship.z))
  f.alignDock()
  f.stores.flight = f.ship
  f.waypoint = undefined
}
function crew(room: Room, plane: Flight) {
  return [...room.party.values()].filter((t) => t.craft === plane)
}

export function board(room: Room, t: Traveller) {
  const { p } = t
  const f = room.field.fleet.find((plane) => plane.nearby(p))
  if (!f) return
  const index = f.crew.indexOf(null)
  if (index < 0) return t.note('Ornithopter full   ·   7 / 7')
  if (index === 0) f.attach(p)
  else {
    const pilot = crew(room, f).find((q) => q.seat === 0)
    if (!pilot) return
    f.passenger(p, index, pilot.p, true)
  }
  t.battle.cancelAttack()
  t.craft = f
  f.crew[index] = t.identity.id
  t.battle.world.aircraft = f.stores
  t.j.shield = false
  for (const other of crew(room, f)) {
    if (other === t) continue
    other.battle.world.people.delete(t.identity.id)
    t.battle.world.people.delete(other.identity.id)
    other.note(t.identity.name + ' aboard   ·   ' + stations[index].role)
  }
  if (index > 0) resumePilot(room, t)
  const hint =
    t.seat === 0
      ? 'Space lift  ·  C land'
      : index === 3
        ? 'Click to mark a target for your crew'
        : index === 4
          ? 'Click to reload both mounts'
          : 'Click to fire  ·  Hold right to zoom'
  t.note(stations[t.seat].role + '   /   ' + hint)
  room.dirty = true
}

// Reconnecting or boarding during another player's grace period should
// never leave the sole connected traveller unable to fly.
export function resumePilot(room: Room, t: Traveller) {
  const f = t.craft
  if (!f || t.seat === 0) return
  const pilot = crew(room, f).find((q) => q.seat === 0)
  if (pilot && !pilot.online) handOver(room, pilot)
}

// A live crew member inherits the controls in the air or on the apron.
// Never promote a disconnected player in preference to a connected one.
export function handOver(room: Room, pilot: Traveller, vacated = false) {
  const f = pilot.craft
  if (!f || pilot.seat !== 0) return
  const candidates = crew(room, f)
    .filter((q) => q !== pilot && !q.down)
    .sort((a, b) => Number(b.online) - Number(a.online) || a.seat - b.seat)
  const next = candidates[0]
  if (!next || (!vacated && !next.online)) return
  const seat = next.seat
  f.crew[seat] = vacated ? null : pilot.identity.id
  f.crew[0] = next.identity.id
  pilot.battle.cancelAttack()
  next.battle.cancelAttack()
  next.keys.clear()
  Object.assign(next.p, {
    x: f.ship.x,
    z: f.ship.z,
    yaw: f.ship.yaw,
    pitch: 0.044,
    vx: pilot.p.vx,
    vz: pilot.p.vz,
  })
  next.note('You have the controls   ·   Space lift   /   C land')
  if (!vacated) f.passenger(pilot.p, seat, next.p, true)
}

export function disembark(room: Room, t: Traveller, forced = false) {
  const f = t.craft
  if (!f) return
  const last = f.count === 1
  const index = t.seat
  if (!forced) {
    const error = f.exit(
      t.p,
      (o, v, d) => room.field.trace(o, v, d, f),
      !last,
      index,
      (x, z) => {
        for (const p of room.party.values())
          if (!p.p.mounted && !p.trial && Math.hypot(p.p.x - x, p.p.z - z) < 0.82) return true
        return false
      },
    )
    if (error) return t.note(error)
  }
  if (index === 0 && !last) handOver(room, t, true)
  if (f.crew[index] === t.identity.id) f.crew[index] = null
  t.battle.cancelAttack()
  t.craft = undefined
  t.battle.world.aircraft = undefined
  if (last) {
    if (forced) park(room, f)
    f.waypoint = undefined
    if (
      !forced &&
      (f.stores.ordnance || f.fuel < 1) &&
      room.field.fleet.some(
        (b) =>
          Math.hypot(f.ship.x - b.home.x, f.ship.z - b.home.z) <= 45 &&
          !room.field.destroyed(b.home.x, b.home.z),
      )
    ) {
      f.stores.ordnance = undefined
      f.refuel()
      t.note('On foot   ·   Aircraft rearmed and refuelled')
      room.dirty = true
      return
    }
  }
  if (!forced) t.note('On foot')
  room.dirty = true
}

export function followCrew(room: Room) {
  for (const f of room.field.fleet) {
    if (!f.ship.piloted) continue
    const team = crew(room, f)
    const pilot = team.find((q) => q.seat === 0)
    if (!pilot) continue
    for (const q of team) {
      if (q === pilot) continue
      f.passenger(q.p, q.seat, pilot.p)
      q.syncTarget()
      q.route.visit(q.p.x, q.p.z)
    }
  }
}

export function operate(t: Traveller, room: Room, reload: boolean, rocket = false) {
  const f = t.craft
  if (!f) return
  const gun = stationGun(t.seat, rocket ? 'launcher' : 'lasgun')
  if (gun) {
    if (reload) t.battle.reload(gun, true)
    else t.battle.shoot(t.p, gun)
    return
  }
  if (reload || t.battle.cooldown > 0) return
  if (t.seat === 3) {
    const { x, y, z, eye, yaw, pitch } = t.p
    const hit = traceShot(t.battle.world, { x, y: y + eye, z }, reticle(yaw, pitch), 2400)
    f.waypoint = { ...hit.point, until: room.time + 18 }
    t.battle.cooldown = 0.7
    for (const q of crew(room, f))
      q.note('Navigator marked a bearing   ·   ' + Math.round(hit.range) + ' m')
  } else if (t.seat === 4) {
    if (f.serviceAt > room.time) return
    const stock = f.stores.ordnance
    let moved = 0
    for (const id of ['launcher', 'lasgun'] as const) {
      const rounds = stock?.[id]
      if (!rounds) continue
      const before = rounds.loaded
      loadRounds(rounds, magazine(id, true).size)
      moved += rounds.loaded - before
    }
    if (!moved) return t.note('No rounds to transfer')
    f.serviceAt = room.time + 8
    for (const q of crew(room, f)) {
      if (q.battle.reloading?.air) q.battle.reloading = undefined
      q.note('Engineer reloaded the mounts   ·   ' + moved + ' rounds')
    }
    room.dirty = true
  }
}
