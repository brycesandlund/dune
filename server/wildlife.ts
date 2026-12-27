import {
  advanceCharge,
  disturbance,
  maxWorms,
  sandwalkNoise,
  encounterRate,
  mouthContact,
  swallowDuration,
  wormView,
  type Charge,
} from '../src/worm.ts'
import { weatherAt } from '../src/storm.ts'
import { cuttingSignal } from '../src/works/operation.ts'
import { clamp } from '../src/geography.ts'
import type { Room } from './room.ts'
import type { Traveller } from './character.ts'

// Integrate a rate per second. Drum sand carries farther, but a group
// should not roll once per listener for every footfall in the group.
export function attraction(delta: number, dt: number, nearby: number, scale = 1) {
  const rate = Math.max(0, delta) / dt
  const signal = scale * (Math.min(rate, 0.12) + 0.12 * Math.max(0, rate - 0.12))
  return {
    chance: -Math.expm1((-encounterRate * dt * signal) / (1 + nearby * 0.35)),
    strength: 0.28 + 1.06 * clamp(signal * 8 + nearby * 0.04),
  }
}

export function advanceWorms(room: Room, dt: number, now: number) {
  const { worm, field, party, time } = room
  const { charges } = worm.state
  const g = field.ground
  worm.patrol(g, room.people.values(), time, dt)
  const signals = Array.from(party.values())
    .filter((t) => !t.trial && !t.down && !t.p.mounted)
    .map((t) => {
      const p = t.p,
        bed = g.conditions(p.x, p.z)
      const shield = t.j.shield && !bed.rock && bed.worm >= 0.55
      const speed = shield ? Math.max(5, t.speed) : t.speed
      const raw = p.airborne ? 0 : disturbance(bed, speed, t.landing, dt) + (shield ? 0.162 * dt : 0)
      // Apply the attenuation after drum-sand compression too. A landing
      // or a humming shield is still loud, even with the toggle on.
      const scale = t.sandwalking && raw > 0 && !shield && !t.landing ? sandwalkNoise : 1
      return {
        p,
        t,
        bed,
        raw,
        scale,
        delta: raw * scale,
        speed: speed * scale,
        nearby: 0,
        cutter: cuttingSignal(field.sounds, p, time),
      }
    })
  for (const a of signals) {
    const delta = a.delta
    if (delta > 0)
      for (const b of signals)
        if (b !== a && b.delta > 0) {
          const r = Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z)
          a.nearby += clamp(1 - r / 110) * Math.min(1, b.delta / a.delta)
        }
    a.t.pressure = clamp(a.t.pressure + (delta > 0 ? delta * encounterRate : delta))
  }
  for (const w of [...charges]) {
    // Rate fresh sources relative to the intended strike point. A quiet
    // observer on the other side of the map must never cancel a charge.
    const tx = w.x + w.remaining * w.dx,
      tz = w.z + w.remaining * w.dz
    let strongest = 0,
      target: (typeof signals)[number] | undefined
    for (const a of signals) {
      if (a.t.down || a.p.airborne || (!a.cutter && a.delta <= 0)) continue
      const d = Math.hypot(tx - a.p.x, tz - a.p.z)
      const weight =
        (a.cutter ? 5 : a.t.j.shield ? 3 : a.scale * Math.min(2, 1 + a.speed * 0.1)) /
        (1 + (d / 98) ** 2)
      if (d < 560 && weight > strongest) {
        strongest = weight
        target = a
      }
    }
    const x = w.x,
      z = w.z
    const result = advanceCharge(
      w,
      dt,
      g,
      target?.p ?? { x: tx, z: tz, yaw: 0, airborne: false, free: true },
      target?.bed,
      target?.speed ?? 0,
      target?.t.landing ?? 0,
      cuttingSignal(field.sounds, { x: tx, z: tz }, time) ?? target?.cutter,
    )
    const travel = Math.hypot(w.x - x, w.z - z)
    for (const a of signals) {
      if (!a.t.down && mouthContact(w, a.p, a.bed, travel)) {
        room.down(a.t, 'worm', now)
        // Sample the closing stroke at capture. The worm keeps moving for all observers.
        a.t.engulf = { worm: room.id(w), at: time, duration: w.below ? swallowDuration(w) : 1.21 }
      }
    }
    if (result === 'done') charges.splice(charges.indexOf(w), 1)
  }
  for (const a of signals)
    if (a.delta > 0 && !a.t.down && charges.length < maxWorms) {
      const { chance, strength } = attraction(a.raw, dt, a.nearby, a.scale)
      if (Math.random() >= chance) continue
      const source = a.cutter?.(0)
      if (!worm.summon(g, source ? { ...a.p, ...source } : a.p, undefined, strength)) continue
      a.t.pressure = 0
      for (const b of signals) if (Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z) < 110) b.t.pressure *= 0.25
    }
  const before = field.waves
  const views = new Map(
    charges.map((w) => [w, wormView(w, g, { ...w, yaw: 0, airborne: false, free: false })]),
  )
  field.waves = Array.from(views.values())
  g.scour.update(views, time, weatherAt(room.seed, time).drift)
  for (const t of party.values()) {
    if (t.trial) continue
    if (t.riding.active) t.riding.step(worm, t.p, dt, t.keys)
    if (t.p.footing.down || before.length || charges.length)
      t.p.rideSand(dt, before, field.waves, t.riding.bracing(worm, t.p))
  }
  field.bite()
  return before
}
