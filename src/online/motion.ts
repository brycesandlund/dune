import { mix, clamp } from '../geography.ts'
import { yawDelta } from '../people/patrol.ts'
import {
  PLAYBACK_DELAY,
  type Frame,
  type Other,
  type Approach,
  type Ship,
  type Effects,
} from './protocol.ts'

// Render a little behind the newest tick. Smooth jitter in packet arrival,
// while letting a late frame catch up without winding the sun backwards.
export class Timeline {
  time = 0
  private epoch = 0
  sample(frames: Frame[], epoch: number, lag: number, dt: number) {
    const latest = frames[frames.length - 1]
    const rate = latest.travelRate ?? 1
    dt *= rate
    const target = latest.time - rate * (PLAYBACK_DELAY - Math.min(lag, PLAYBACK_DELAY))
    if (epoch !== this.epoch || Math.abs(this.time - target) > 0.34 * rate) {
      this.epoch = epoch
      this.time = target
    } else {
      this.time += dt * clamp(1 + 5 * (target - this.time - dt), 0.83, 1.24)
    }
    this.time = clamp(this.time, frames[0].time, latest.time)
    let i = 1
    while (i < frames.length - 1 && frames[i].time < this.time) i++
    const a = frames[i - 1],
      b = frames[i] ?? a
    const k = b.time > a.time ? clamp((this.time - a.time) / (b.time - a.time)) : 1
    return { a, b, k }
  }
}

function position<T extends { x: number; y: number; z: number; yaw: number }>(a: T, b: T, k: number) {
  return {
    ...b,
    x: mix(a.x, b.x, k),
    y: mix(a.y, b.y, k),
    z: mix(a.z, b.z, k),
    yaw: a.yaw + yawDelta(b.yaw, a.yaw) * k,
  }
}

export function peer(a: Other | undefined, b: Other, k: number) {
  if (!a || a.mounted !== b.mounted) return b
  const p = position(a, b, k)
  if (a.punching && b.punching && a.firing >= b.firing) p.firing = mix(a.firing, b.firing, k)
  p.phase = mix(a.phase, b.phase, k)
  p.pitch = mix(a.pitch, b.pitch, k)
  p.stance = mix(a.stance, b.stance, k)
  p.vx = mix(a.vx, b.vx, k)
  p.vz = mix(a.vz, b.vz, k)
  return p
}
export function aircraft(a: Ship, b: Ship, k: number) {
  if (a.driver !== b.driver) return b
  const f = position(a, b, k)
  for (const key of ['bank', 'pitch', 'above', 'power', 'blades', 'climb'] as const)
    f[key] = mix(a[key], b[key], k)
  return f
}

// Meshes, trails and audio sources follow the charge object for its entire
// lifetime. Never key them by array position when a second worm arrives.
export function approach(w: Approach, a: Approach | undefined, b: Approach, k: number) {
  Object.assign(w, b)
  if (!a) return
  for (const key of ['x', 'z', 'dx', 'dz', 'speed', 'age', 'remaining', 'dive'] as const)
    w[key] = mix(a[key], b[key], k)
  if (a.hooks && b.hooks) {
    w.hooks = { ...b.hooks, heave: mix(a.hooks.heave ?? 0, b.hooks.heave ?? 0, k) }
    // Finishing an arc wraps the fraction back to zero. Interpolate
    // through the landing instead of pitching through a second jump.
    const arc = a.hooks.arc ?? 0
    const end = b.hooks.arc ?? 0
    w.hooks.arc = mix(arc, end < arc ? 1 + end : end, k) % 1
    for (const key of ['time', 'roll', 'speed', 'exit', 'turn', 'tilt'] as const)
      w.hooks[key] = mix(a.hooks[key], b.hooks[key], k)
  }
}

// A short beam can have only one tick left by the time it arrives. Play
// it for the full flash duration once, even across skipped render frames.
// Long burns and explosions stay on the shared clock for late observers.
export class Playback {
  private active = new Map<number, Effects>()
  private last = -Infinity
  reset() {
    this.active.clear()
    this.last = -Infinity
  }
  read(frames: Frame[], dt: number, sound: (fx: Effects) => void) {
    const latest = frames.at(-1)!
    for (const [id, fx] of this.active) {
      fx.remaining -= dt
      if (fx.remaining <= 0 && !latest.flashes.some((f) => f.id === id)) this.active.delete(id)
    }
    for (const frame of frames) {
      if (frame.time <= this.last || frame.time < latest.time - 0.18) continue
      for (const fx of frame.flashes) {
        const known = this.active.get(fx.id)
        if (fx.duration <= 0.26) {
          if (!known) this.active.set(fx.id, { ...fx, remaining: fx.duration })
        } else {
          const remaining = fx.remaining - (latest.time - frame.time)
          this.active.set(fx.id, Object.assign(known ?? {}, fx, { remaining }))
        }
        if (!known && fx.duration - fx.remaining < 0.2) sound(fx)
      }
    }
    this.last = latest.time
    return this.active.values()
  }
}
