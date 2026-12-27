import { bitePhase, type WormView } from './worm.ts'
import type { Terrain } from './terrain.ts'
import { clamp, smooth } from './geography.ts'

const mound = (d: number) => Math.max(0, 1 - d * d) ** 2
const ramp = (x: number) => smooth(clamp(x))

// Load-bearing part of the wake, in metres. The renderer takes the local
// tangent of this surface from the controller. Fine, fast breaking crests
// can then travel over it without shaking the camera by metres on a giant.
export function sandShift(w: WormView, x: number, z: number) {
  const u = (x - w.x) / w.r,
    v = (z - w.z) / w.r
  const side = Math.abs(v * w.dx - u * w.dz)
  const front = u * w.dx + v * w.dz
  const scale = w.r * w.fade
  if (w.radial) {
    const d = Math.hypot(side, front)
    const stroke = bitePhase(w.elapsed, w.r)
    const fall = ramp((stroke + 1.6) / 1.36)
    // As the lip breaks, a short crest races outward and collapses
    // back into a trough. Keep in phase with collapse() in wake.glsl.
    const pulse = (d - 1.055 - 0.51 * stroke) * 5.55
    const ring = (0.033 * mound(pulse) - 0.021 * mound(pulse + 1.08)) * mound(stroke * 1.18)
    return (
      scale *
      (ring +
        (0.043 + 0.056 * fall) * mound((d - 1.03) * 2.12) -
        (0.029 * fall + 0.028 * w.lift + 0.134 * ramp((stroke - 0.1) / 0.96)) * mound(d * 1.03))
    )
  }
  const aft = Math.max(0, -front)
  const wake = mound((side - 0.54 - 0.31 * aft - 0.51 * w.lift) * 1.05) * mound((front + 1.78) * 0.296)
  const swell = mound(front * 0.65) * mound(side * 0.54)
  const shoulder = mound((side - 1.22) * 1.15) * mound((front + 0.24) * 0.73)
  const bow = Math.hypot(side * 0.61, front * 0.86)
  const lip = mound((bow - 0.85) * 2.7) * ramp((front + 0.67) / 1.01)
  const spill = mound((side - 1.32 - 0.34 * aft) * 1.41) * mound((front + 0.95) * 0.44)
  const trough = mound(side * 1.24) * mound((front + 2.34) * 0.52)
  const slip = mound(side * 1.04) * mound(front * 1.25)
  return (
    scale *
    (0.61 * (1 - w.lift) * swell +
      0.22 * wake +
      (0.052 + 0.079 * w.lift) * spill -
      0.094 * trough +
      (0.025 + 0.17 * w.lift) * shoulder +
      (0.13 - 0.054 * w.lift) * lip -
      0.19 * w.lift * slip)
  )
}

type Ground = Pick<Terrain, 'sandWeight'>

// One common displaced bed for people, machinery and loose equipment.
export function groundRise(waves: WormView[], ground: Ground, x: number, z: number) {
  let y = 0
  for (const w of waves) {
    if (Math.abs(x - w.x) > w.r * 6 || Math.abs(z - w.z) > w.r * 6) continue
    y += sandShift(w, x, z)
  }
  return y === 0 ? 0 : y * ground.sandWeight(x, z)
}

// Sample the last 24 seconds along the actual path. Each spray particle
// looks up the vent it left, even when the worm speeds up or changes course.
// Offsets in radii keep precision on long treks away from the starting ridge.
export const wakeInterval = 0.25
export const wakeSamples = 97
export class Wake {
  // Largest distance to an active emission. This survives a rapid stop
  // or turn, when head speed alone would underestimate the visible path.
  span = 0
  private track: WormView[] = []
  private offsets = new Array<number>(wakeSamples * 4)
  clear() {
    this.track.length = 0
    this.span = 0
  }
  sample(view: WormView) {
    const { x, z, height, age, r } = view
    const history = this.track
    if (age < (history.at(-1)?.age ?? 0)) this.clear()
    if (!history.length || age - history.at(-1)!.age >= wakeInterval * 0.5) {
      history.push(view)
      while (history.length > 2 && history[1].age <= age - wakeInterval * (wakeSamples - 1))
        history.shift()
    }
    const oldest = Math.ceil((16 * (0.36 + 0.64 * Math.sqrt(r / 75))) / wakeInterval)
    let reach2 = 0
    let j = history.length - 1
    let next = view
    for (let i = 0; i < wakeSamples; i++) {
      const t = age - wakeInterval * i
      while (j > 0 && history[j].age > t) next = history[j--]
      const prev = history[j]
      const f = next.age > prev.age ? Math.max(0, (t - prev.age) / (next.age - prev.age)) : 0
      const dx = prev.x - x + f * (next.x - prev.x)
      const dz = prev.z - z + f * (next.z - prev.z)
      const dy = prev.height - height + f * (next.height - prev.height)
      if (i <= oldest) reach2 = Math.max(reach2, dx * dx + dz * dz + dy * dy)
      this.offsets[i * 4] = dx / r
      this.offsets[i * 4 + 1] = dz / r
      this.offsets[i * 4 + 2] = dy / r
      // Negative while buried, positive on impact. Plumes that have
      // already left the ground don't shrink when the head surfaces.
      const a = prev.impact + prev.lift - 1
      const b = next.impact + next.lift - 1
      this.offsets[i * 4 + 3] = a + f * (b - a)
    }
    this.span = Math.sqrt(reach2)
    return this.offsets
  }
}
