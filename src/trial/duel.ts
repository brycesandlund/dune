// A single private bout. All distances are in metres, all timers are
// relative to this bout. Nothing advances while its player is disconnected.
import { clamp } from '../geography.ts'
import { contact } from '../melee.ts'
import { yawDelta } from '../people/patrol.ts'
import type { Action } from '../online/protocol.ts'

// Half-extents in metres. The duellists start at sword-fighting distances
// in the central circle, but the full parade ground is traversable.
export const pit = { x: 210, z: 280 }
export const interlude = 2.95
export type Spot = { x: number; z: number; yaw: number }
type Cue =
  | 'gate'
  | 'cut'
  | 'thrust'
  | 'steel'
  | 'guard'
  | 'parry'
  | 'hit'
  | 'wound'
  | 'shield'
  | 'drop'
  | 'fall'
  | 'victory'
  | 'death'
export type Trial = ReturnType<typeof trial>
export function trial(trained = false) {
  const x = 0,
    z = -7
  return {
    x,
    z,
    yaw: 0,
    pitch: 0,
    phase: 0,
    vx: 0,
    vz: 0,
    hp: 1,
    trained,
    age: 0,
    stage: 'entry' as 'entry' | 'fight' | 'interlude' | 'won' | 'dead',
    since: 0,
    round: 0,
    dropped: undefined as (Spot & { at: number; pitch: number }) | undefined,
    fallen: [] as (Spot & { at: number })[],
    foe: challenger(0, { x, z, yaw: 0 }),
    strikes: 0,
    swing: -1,
    stab: false,
    guard: -1,
    stun: 0,
    hurt: 0,
    flash: 0,
    sequence: 0,
    cue: 'gate' as Cue,
    soundAt: -1,
  }
}
export function pitRadius(a: { x: number; z: number }, margin: number) {
  return ((a.x / (pit.x - margin)) ** 4 + (a.z / (pit.z - margin)) ** 4) ** 0.25
}
function boundary(a: { x: number; z: number }, margin = 0.85) {
  const r = pitRadius(a, margin)
  if (r > 1) {
    a.x /= r
    a.z /= r
  }
}
function challenger(i: number, hero: Spot) {
  // Enter within the current field of view where there is room. Keep the
  // entrant clear of the pit wall even if the last fight reached a corner.
  const a =
    i === 0
      ? 0
      : Math.hypot(hero.x, hero.z) > 18
        ? Math.atan2(-hero.x, -hero.z)
        : hero.yaw + (i === 1 ? 0.47 : -0.39)
  const f = {
    x: hero.x + Math.sin(a) * (15 - 3 * i),
    z: hero.z + Math.cos(a) * (15 - 3 * i),
    yaw: a + Math.PI,
    hp: 1,
    stride: 0,
    speed: 0,
    hurt: 0,
    wind: 0,
    swing: 0,
    recovery: 0,
    parried: 0,
    attack: 0,
    deflect: 0,
    side: 1,
    thrust: false,
    reach: 0,
  }
  boundary(f, 3)
  return f
}
function note(m: Trial, cue: Cue) {
  m.cue = cue
  m.sequence++
  m.soundAt = m.age
}
export const period = (m: Trial) => (m.stab ? 0.61 : 0.52)
export const windup = (m: Trial) =>
  m.round === 2 ? (m.foe.thrust ? 0.48 : 0.62) : m.round === 1 ? 0.87 : 1.11
export function duelAction(m: Trial, a: Action) {
  if (a.kind === 'signal' && m.stage === 'entry') {
    m.stage = 'fight'
    m.since = m.age
    note(m, 'gate')
    return
  }
  if (m.stage !== 'fight') return
  if (a.kind === 'shield' && !m.dropped) {
    m.dropped = { x: m.x, z: m.z, yaw: m.yaw, pitch: m.pitch, at: m.age }
    note(m, 'drop')
    return
  }
  if (m.stun > 0 || m.guard > 0.34 || m.swing > 0) return
  if (a.kind === 'jump' && m.guard <= 0) {
    m.guard = 0.76
    note(m, 'guard')
  }
  if (a.kind === 'fire' && !a.rocket) {
    m.stab = !!a.stab
    m.swing = period(m)
    note(m, m.stab ? 'thrust' : 'cut')
  }
}
function strike(m: Trial) {
  const f = m.foe,
    dx = f.x - m.x,
    dz = f.z - m.z
  const d = Math.hypot(dx, dz),
    aim = Math.abs(yawDelta(Math.atan2(dx, dz), m.yaw))
  if (
    aim > (m.stab ? 0.32 : 0.83) + 0.26 / Math.max(0.65, d) ||
    d > (m.stab ? 2.08 : 1.84) + (m.trained ? 0.12 : 0) ||
    m.pitch < -0.43 ||
    m.pitch > 1.14
  )
    return
  const opening =
    f.parried > 0 || f.recovery > 0 || Math.abs(yawDelta(f.yaw, Math.atan2(-dx, -dz))) > 1.16
  if (m.round === 2 && !opening) {
    f.deflect = 0.27
    note(m, 'steel')
    return
  }
  const power = (m.stab ? 0.42 : 0.34) * (m.trained ? 1.19 : 1) * (f.parried > 0 ? 1.24 : 1)
  f.hp = Math.max(0, f.hp - power * [1.92, 1.36, 0.77][m.round])
  f.hurt = 0.31
  m.flash = 0.17
  m.strikes++
  note(m, 'hit')
  if (f.hp <= 0) {
    m.fallen.push({ x: f.x, z: f.z, yaw: f.yaw, at: m.age })
    m.stage = m.round === 2 ? 'won' : 'interlude'
    m.since = m.age
    note(m, m.round === 2 ? 'victory' : 'fall')
  } else {
    const shove = m.stab ? 0.45 : 0.18
    f.x += (dx / Math.max(0.1, d)) * shove
    f.z += (dz / Math.max(0.1, d)) * shove
    boundary(f)
  }
}
function bite(m: Trial) {
  const f = m.foe
  const facing = Math.atan2(f.x - m.x, f.z - m.z)
  f.recovery = m.round === 2 ? 0.76 : 1.48
  if (
    Math.abs(yawDelta(f.yaw, facing + Math.PI)) > (f.thrust ? 0.47 : 0.99) ||
    Math.hypot(f.x - m.x, f.z - m.z) > f.reach
  )
    return
  if (m.guard > 0.235 && Math.abs(yawDelta(m.yaw, facing)) < 1.17) {
    f.parried = 1.17
    f.recovery = 1.34
    m.guard = 0.215
    note(m, 'parry')
    return
  }
  // A field breaks fast cuts but the last fighter knows to slow the point.
  const protectedHit = !m.dropped && !f.thrust
  m.hp = Math.max(0, m.hp - [0.16, 0.225, 0.355][m.round] * (protectedHit ? 0.21 : 1))
  if (!protectedHit) {
    m.hurt = 0.44
    m.stun = 0.19
    m.swing = -1
  } else m.hurt = 0.18
  note(m, protectedHit ? 'shield' : 'wound')
  if (m.hp <= 0) {
    m.stage = 'dead'
    m.since = m.age
    note(m, 'death')
  }
}
function pursue(m: Trial, dt: number) {
  const f = m.foe,
    last = m.round === 2
  const dx = m.x - f.x,
    dz = m.z - f.z
  const d = Math.hypot(dx, dz)
  const target = Math.atan2(dx, dz)
  const tired = f.recovery > 0 || f.hurt > 0
  const da = yawDelta(target, f.yaw)
  let pace = 0,
    direction = f.yaw
  if (f.wind > 0) {
    // Track the start of a dodge, then commit the blade to a line.
    if (f.wind > 0.29) f.yaw += da * Math.min(1, dt * 4)
    f.wind = Math.max(0, f.wind - dt)
    if (f.wind === 0) f.swing = 0.38
    if (last && f.thrust && f.wind < 0.18) pace = 4.3
  } else if (f.swing > 0) {
    f.swing = Math.max(0, f.swing - dt)
    if (f.swing <= 0.26 && f.recovery === 0) bite(m)
  } else if (!tired) {
    f.yaw += clamp(da, -dt * (last ? 5.3 : 2), dt * (last ? 5.3 : 2))
    const thrust = (f.attack + 1) % 3 === 0 || (last && f.attack % 2 === 0)
    if (d < (last ? (thrust ? 2.69 : 1.9) : 1.62) && Math.abs(da) < 0.54) {
      f.thrust = thrust
      f.attack++
      f.reach = last ? (thrust ? 2.16 : 1.98) : 1.81
      f.wind = windup(m)
      f.side *= -1
    } else {
      // The first two sway and drag their feet. The last closes the gap
      // quickly and cuts to the outside of the player's sword arm.
      pace = last ? (d > 5 ? 5.97 : 3.45) : [1.94, 2.58][m.round] * (0.93 + 0.19 * Math.sin(m.age * 3))
      direction = f.yaw + (last ? f.side * 0.51 * clamp((6 - d) * 0.29) : 0.31 * Math.sin(m.age * 2.7))
      if (d < 1.25) pace = 0
    }
  }
  if (d < 0.99 && pace > 0) pace = 0
  f.speed = pace
  f.stride += dt * pace * 1.44
  f.x += dt * Math.sin(direction) * pace
  f.z += dt * Math.cos(direction) * pace
  boundary(f)
}
export function duelStep(m: Trial, dt: number, keys: Set<string>) {
  m.age += dt
  const f = m.foe
  m.hurt = Math.max(0, m.hurt - dt)
  m.flash = Math.max(0, m.flash - dt)
  m.stun = Math.max(0, m.stun - dt)
  m.guard = Math.max(0, m.guard - dt)
  f.hurt = Math.max(0, f.hurt - dt)
  f.recovery = Math.max(0, f.recovery - dt)
  f.parried = Math.max(0, f.parried - dt)
  f.deflect = Math.max(0, f.deflect - dt)
  const touch = (1 - contact) * period(m)
  const swing = m.swing
  m.swing = Math.max(0, m.swing - dt)
  if (m.stage === 'entry' || m.stage === 'won' || m.stage === 'dead') return
  if (m.stage === 'interlude' && m.age - m.since > interlude) {
    m.foe = challenger(++m.round, m)
    m.since = m.age
    m.stage = 'fight'
    note(m, 'gate')
    return
  }
  const forward = +keys.has('KeyW') - +keys.has('KeyS')
  const side = +keys.has('KeyD') - +keys.has('KeyA')
  const sprint = keys.has('ShiftLeft')
  const pace =
    (m.stun > 0 ? 0.4 : m.guard > 0.34 ? 1.75 : sprint ? 5.52 : 3.84) /
    Math.max(1, Math.hypot(forward, side))
  const ax = Math.cos(m.yaw),
    az = Math.sin(m.yaw)
  const gain = 1 - Math.exp(-dt * 16)
  m.vx += (pace * (forward * az + side * ax) - m.vx) * gain
  m.vz += (pace * (forward * ax - side * az) - m.vz) * gain
  // Plant the leading foot as the point goes out. Integrating the
  // fraction of the stroke keeps the reach independent of tick size.
  const drive = (s: number) => clamp((s / period(m) - 0.56) / 0.22)
  const lunge = (drive(swing) - drive(m.swing)) * (m.stab ? 0.445 : 0.198)
  m.x += dt * m.vx + az * lunge
  m.z += dt * m.vz + ax * lunge
  m.phase += dt * Math.hypot(m.vx, m.vz) * 1.44
  boundary(m)
  if (m.stage !== 'fight') return
  const d = Math.hypot(f.x - m.x, f.z - m.z)
  if (d < 1.05) {
    const away = d > 0.001 ? Math.atan2(m.x - f.x, m.z - f.z) : f.yaw
    m.x = f.x + Math.sin(away) * 1.05
    m.z = f.z + Math.cos(away) * 1.05
    boundary(m, 0.53)
  }
  if (swing > touch && m.swing <= touch) strike(m)
  if (m.stage === 'fight') pursue(m, dt)
}
