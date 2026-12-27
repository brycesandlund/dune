import { cellSeconds, drift, linkRadius, stingRange, travel } from '../src/seeker.ts'
import { distance, offset, reticle, traceShot } from '../src/combat.ts'
import { has } from '../src/journey.ts'
import type { Traveller } from './character.ts'
import type { Room } from './room.ts'

export function launch(room: Room, t: Traveller) {
  const { j, p, battle } = t
  if (
    !t.online ||
    j.tool !== 'seeker' ||
    !has(j, 'seeker') ||
    t.seeker ||
    t.down ||
    t.trial ||
    p.mounted ||
    p.footing.down
  )
    return
  if (p.airborne || p.floating) return t.note('Land before launching')
  if (t.linkReady > room.time)
    return t.note('Hunter-Seeker   ·   Recharging ' + Math.ceil(t.linkReady - room.time) + ' s')
  const from = { x: p.x, y: p.y + p.eye, z: p.z }
  const start = travel(battle.world, from, reticle(p.yaw, p.pitch), 0.65)
  if (distance(start, from) < 0.22) return t.note('Clear the launch path')
  t.silence()
  battle.cancelAttack()
  p.vx = p.vz = 0
  t.keys.clear()
  t.seeker = { ...start, yaw: p.yaw, pitch: p.pitch, until: room.time + cellSeconds, dash: 0 }
}

export function endLink(t: Traveller, time: number, reason: string, spent = true) {
  if (!t.seeker) return
  t.seeker = undefined
  t.linkReady = time + (spent ? 25 : 4)
  t.keys.clear()
  if (reason) t.note(reason)
}
export function pilotSeeker(room: Room, t: Traveller, dt: number) {
  const { seeker: s, p, battle } = t
  if (!s) return
  if (
    !t.online ||
    t.down ||
    p.mounted ||
    p.airborne ||
    p.footing.down ||
    t.j.tool !== 'seeker' ||
    t.j.defeat
  )
    return endLink(t, room.time, 'Link interrupted')
  if (room.time >= s.until) return endLink(t, room.time, 'Hunter-Seeker   ·   Cell depleted')
  const from = { x: p.x, y: p.y + p.eye, z: p.z }
  const length = distance(from, s)
  if (length > linkRadius + 1) return endLink(t, room.time, 'Hunter-Seeker   ·   Signal lost')
  if (s.dash > 0) {
    const aim = reticle(s.yaw, s.pitch)
    const step = Math.min(s.dash, dt * 58)
    const hit = traceShot(battle.world, s, aim, step, 0.055, false)
    const tip = offset(s, aim, hit.range)
    Object.assign(s, tip)
    s.dash = Math.max(0, s.dash - step)
    if (hit.range < step) {
      const victim = hit.person ?? hit.quarry
      battle.sting(hit.point, victim)
      return endLink(
        t,
        room.time,
        victim ? 'Hunter-Seeker   ·   Contact' : 'Hunter-Seeker   ·   Blocked',
      )
    }
    if (!s.dash) return endLink(t, room.time, 'Hunter-Seeker   ·   Missed')
    return
  }
  const motion = drift(s, t.keys, dt)
  if (!motion) return
  const next = travel(battle.world, s, motion.v, motion.range)
  if (distance(from, next) <= linkRadius) Object.assign(s, next)
}
export function sting(t: Traveller) {
  if (t.seeker && !t.seeker.dash) t.seeker.dash = stingRange
}
