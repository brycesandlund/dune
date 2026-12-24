import {
  advanceCharge,
  disturbance,
  maxWorms,
  mouthContact,
  swallowDuration,
  wormView,
  type Charge,
} from '../src/worm.ts'
import { cuttingSignal } from '../src/works/operation.ts'
import { clamp } from '../src/geography.ts'
import type { Room } from './room.ts'
import type { Traveller } from './character.ts'

// Footfalls carry across nearby sand. Distant parties do not charge one
// another's meter. A cluster crossing together attracts the same first
// worm, then keeps building pressure throughout the approach.
export function advanceWorms(room: Room, dt: number, now: number) {
  const { worm, field, party, time } = room
  const { charges } = worm.state
  const g = field.ground
  const signals = Array.from(party.values())
    .filter((t) => !t.trial && !t.down && !t.p.mounted)
    .map((t) => {
      const p = t.p,
        bed = g.conditions(p.x, p.z)
      const shield = t.j.shield && !bed.rock && bed.worm >= 0.55
      const speed = shield ? Math.max(5, t.speed) : t.speed
      const delta = p.airborne ? 0 : disturbance(bed, speed, t.landing, dt) + (shield ? 0.162 * dt : 0)
      return { p, t, bed, delta, speed, cutter: cuttingSignal(field.sounds, p, time) }
    })
  for (const a of signals) {
    let delta = a.delta
    if (delta > 0)
      for (const b of signals)
        if (b !== a && b.delta > 0) {
          const r = Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z)
          delta += 0.6 * b.delta * clamp(1 - r / 110)
        }
    a.t.pressure = clamp(a.t.pressure + delta)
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
        (a.cutter ? 5 : a.t.j.shield ? 3 : Math.min(2, 1 + a.speed * 0.1)) / (1 + (d / 98) ** 2)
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
      target?.cutter,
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
    if (a.t.pressure >= 1 && a.delta > 0 && !a.t.down && charges.length < maxWorms) {
      const source = a.cutter?.(0)
      worm.summon(g, source ? { ...a.p, ...source } : a.p)
      a.t.pressure = 0
      for (const b of signals) if (Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z) < 110) b.t.pressure *= 0.25
    }
  const before = field.waves
  const views = new Map(
    charges.map((w) => [w, wormView(w, g, { ...w, yaw: 0, airborne: false, free: false })]),
  )
  field.waves = Array.from(views.values())
  g.scour.update(views, time, time)
  for (const t of party.values()) {
    if (t.trial) continue
    if (t.riding.active) t.riding.step(worm, t.p, dt, t.keys)
    if (t.p.footing.down || before.length || charges.length)
      t.p.rideSand(dt, before, field.waves, t.riding.bracing(worm, t.p))
  }
  field.bite()
  return before
}
