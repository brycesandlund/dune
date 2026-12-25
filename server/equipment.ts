import { battleClock, infantry, pairs } from '../src/campaign/battle.ts'
import { city, cityLevel } from '../src/landmarks.ts'
import { rangeTo } from '../src/campaign/atlas.ts'
import { blindness, fuse, type Burner, type Sight } from '../src/campaign/state.ts'
import { clamp, smooth } from '../src/geography.ts'
import { has } from '../src/journey.ts'
import { ensureActive } from '../src/loadout.ts'
import { equipment } from '../src/sites.ts'
import { cover, distance, reticle, toward, type Battlefield } from '../src/combat.ts'
import type { Direction } from '../src/cycle.ts'
import type { Traveller } from './character.ts'
import type { Room } from './room.ts'

// Fictional retinal burn in game units. Resolve exactly once on the host
// from the pose at detonation, even for an observer with a paused renderer.
export function exposure(
  b: Burner,
  eye: Direction,
  yaw: number,
  pitch: number,
  world: Battlefield,
  previous?: Sight,
): Sight | undefined {
  const r = distance(b, eye)
  if (r > 620) return
  const aim = reticle(yaw, pitch)
  const v = toward(eye, b)
  const dot = r < 0.8 ? 1 : aim.x * v.x + aim.y * v.y + aim.z * v.z
  const facing = smooth(clamp((dot - 0.16) / 0.78))
  const dose = clamp((1 - r / 620) ** 1.35 * (0.06 + 0.94 * facing))
  if (dose < 0.008 || cover(world, eye, v, r) < r - 0.16) return
  const at = b.at
  const scar = Math.max(previous?.scar ?? 0, smooth(clamp((dose - 0.58) / 0.306)))
  const white = Math.max(blindness(previous, at), smooth(clamp(dose * 2.8)), scar)
  const seconds = Math.max(0.9 + dose * dose * 65, previous ? previous.at + previous.seconds - at : 0)
  return { at, scar, white, seconds }
}
export function ignite(room: Room, t: Traveller) {
  const { p, j } = t
  if (!has(j, 'burner')) return t.note('Find a stone burner at a spice field')
  if (p.airborne || p.floating || p.mounted) return t.note('Plant the burner on solid ground')
  const x = p.x + Math.sin(p.yaw) * 1.7,
    z = p.z + Math.cos(p.yaw) * 1.7
  const y = room.field.floor(x, z) + 0.48
  const start = { x: p.x, z: p.z, y: p.y + 1 }
  const end = { x, y, z }
  const r = distance(start, end)
  if (Math.abs(y - p.y) > 1.3 || cover(t.battle.world, start, toward(start, end), r) < r - 0.03)
    return t.note('Clear the ground ahead')
  room.war.burners.push({ x, y, z, at: room.time + fuse })
  j.marks.splice(j.marks.indexOf('burner'), 1)
  ensureActive(j, equipment(t.found))
  t.note('Stone burner armed   ·   Turn away or take cover')
  room.dirty = true
}
// A single compact array of relative recovery times covers the whole
// formation. Do not send one entity per soldier or re-evaluate facing
// after the flash. The parade ground has a flat, paved floor.
function dazzleRanks(room: Room, b: Burner, world: Battlefield) {
  const { time, war: w } = room
  const clock = battleClock(w, time)
  if (!clock.active || rangeTo(city, b) > 1280) return
  const old = w.dazzled
  const until = old?.battle === clock.key ? old.until : Array(pairs * 2).fill(0)
  const paved = { ...world, trace: world.trace, sample: () => cityLevel }
  const court = b.y > cityLevel && Math.abs(b.z - city.z) < 20 && b.x >= city.x + 8 && b.x < city.x + 524
  let changed = false
  for (let k = 0; k < pairs * 2; k++) {
    const f = infantry(clock, w, k >> 1, !!(k % 2), time, true)
    if (!f || f.fall > 0 || rangeTo(f, b) > 412) continue
    const result = exposure(b, { ...f, y: f.y + 1.63 }, f.yaw, 0, court ? paved : world)
    if (!result || result.white < 0.25) continue
    until[k] = Math.max(
      until[k],
      result.scar > 0.62 ? 1e9 : Math.ceil(clock.now + result.seconds * 0.75),
    )
    changed = true
  }
  if (changed) w.dazzled = { battle: clock.key, until }
}

export function checkBurners(room: Room) {
  const { time, war } = room
  if (!war.burners.length) return
  for (const b of war.burners) {
    if (time < b.at || b.fired) continue
    b.fired = true
    room.dirty = true
    const world = room.party.values().next().value?.battle.world
    if (!world) continue
    dazzleRanks(room, b, world)
    for (const t of room.party.values()) {
      if (t.trial) continue
      const { p } = t
      const s = exposure(b, { x: p.x, y: p.y + p.eye + p.bob, z: p.z }, p.yaw, p.pitch, world, t.sight)
      if (s) {
        t.sight = s
        if (s.scar > 0.001)
          t.note(s.scar === 1 ? 'Sight lost   ·   Permanent' : 'Eyesight damaged   ·   Permanent')
        else if (s.white > 0.44) t.note('Flash blindness   ·   ' + Math.ceil(s.seconds) + ' s')
      }
    }
    for (const who of room.people.values()) {
      const s = exposure(b, who.target(1.6), who.yaw + who.gaze, who.pitch, world)
      if (!s || s.white < 0.25) continue
      who.stunned = Math.max(who.stunned, s.seconds * 0.75)
      who.alert = 0
      if (s.scar > 0.62) who.disarmed = true
    }
  }
  if (war.burners.some((b) => time > b.at + 5)) war.burners = war.burners.filter((b) => time <= b.at + 5)
}
