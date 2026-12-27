import type { WormView } from './worm.ts'

type Eye = { x: number; y: number; z: number }
type Camera = { position: Eye; rotation: Eye; fov: number; maxZ: number }

// Use the diagonal cone so rolling the camera (including falling and riding)
// cannot clip the edge of the wake. Keep the whole footprint and cast shadow
// around a nearby head, even with the player looking straight away from it.
export function inWormView(v: WormView, camera: Camera, aspect: number, wakeSpan = 0) {
  const { position: eye, rotation: turn, fov, maxZ } = camera
  const x = v.x - eye.x,
    y = v.height - eye.y,
    z = v.z - eye.z
  const distance = Math.hypot(x, y, z)
  const extent = v.radial
    ? 4 * v.r
    : Math.max(10 * v.r, 5 * v.r + Math.max(wakeSpan, v.speed * Math.min(15, v.age)))
  if (distance <= extent + 50) return true
  const depth = Math.cos(turn.x) * (Math.sin(turn.y) * x + Math.cos(turn.y) * z) - Math.sin(turn.x) * y
  if (depth - extent > maxZ || depth < -extent) return false
  const slope = Math.tan(fov / 2) * Math.hypot(aspect, 1)
  const limit = depth * slope + extent * Math.hypot(1, slope)
  return limit > 0 && distance * distance - depth * depth <= limit * limit
}

// The head, displaced bed and eye-level grains run every frame. Stagger the
// costlier volumetric light uploads across heads, and decimate only distant
// suspended sand. Use simulation time so pause and diagnostic speed work.
export class PlumeClock {
  private last = -1
  private light = -1
  private phase: number
  constructor(phase: number) {
    this.phase = phase
  }
  reset() {
    this.last = this.light = -1
  }
  next(age: number, radii: number) {
    const far = radii > 14
    const hz = radii > 35 ? 12 : far ? 18 : 30
    const tick = Math.floor(age * hz + this.phase)
    const refresh = this.last < 0 || age < this.last || tick !== this.light
    if (!refresh && (far || this.last === age)) return 'hold'
    this.last = age
    this.light = tick
    return refresh ? 'light' : 'move'
  }
}
