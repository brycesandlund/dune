import { clamp, mix, rand, smooth } from './geography.ts'
import { wakeInterval } from './wake.ts'
import type { WormView } from './worm.ts'
import type { Terrain } from './terrain.ts'

type Point = { x: number; y: number; z: number }

// Optical depth seen from the sun. Splat each eddy across the rays it
// covers, then accumulate from the lit face toward the shadowed face.
// All coordinates are relative to the moving head, in mouth radii.
export const dustResolution = 64,
  dustScale = 5
const n = dustResolution,
  plane = n * n,
  step = dustScale
export class DustLight {
  readonly volume = new Uint8Array(n * plane)
  private field = new Float32Array(n * plane)
  private left = n
  private top = n
  private rightEdge = 0
  private bottom = 0
  private first = n
  private right = { x: 0, y: 0, z: 0 }
  private up = { x: 0, y: 0, z: 0 }
  private sun!: Point
  reset(sun: Point) {
    this.field.fill(0)
    this.first = this.left = this.top = n
    this.rightEdge = this.bottom = 0
    this.sun = sun
    const len = Math.hypot(sun.x, sun.z)
    const x = len ? sun.z / len : 1,
      z = len ? -sun.x / len : 0
    this.right = { x, y: 0, z }
    this.up = { x: z * sun.y, y: x * sun.z - z * sun.x, z: -x * sun.y }
  }
  project(p: Point) {
    const u = n / 2 + step * (p.x * this.right.x + p.z * this.right.z)
    const v = n / 2 + step * (p.x * this.up.x + p.y * this.up.y + p.z * this.up.z)
    const w = n / 2 - step * (p.x * this.sun.x + p.y * this.sun.y + p.z * this.sun.z)
    return { u, v, w }
  }
  deposit(u: number, v: number, w: number, size: number, density: number) {
    if (w < 0 || w >= n - 1 || density <= 0) return
    const r = Math.max(1.15, size * step)
    const weight = density * Math.min(1, ((size * step) / r) ** 2)
    const z = Math.floor(w),
      blend = w - z
    const endX = Math.min(n - 1, u + r),
      endY = Math.min(n - 1, v + r)
    const firstX = Math.max(0, Math.ceil(u - r)),
      firstY = Math.max(0, Math.ceil(v - r))
    if (firstX > endX || firstY > endY) return
    this.left = Math.min(this.left, firstX)
    this.top = Math.min(this.top, firstY)
    this.bottom = Math.max(this.bottom, Math.floor(endY) + 1)
    this.rightEdge = Math.max(this.rightEdge, Math.floor(endX) + 1)
    this.first = Math.min(this.first, z)
    for (let y = firstY; y <= endY; y++) {
      const row = 1 - ((y - v) / r) ** 2
      for (let x = firstX; x <= endX; x++) {
        const f = row - ((x - u) / r) ** 2
        if (f <= 0) continue
        const k = x + n * y + plane * z
        this.field[k] += weight * f * f * (1 - blend)
        this.field[k + plane] += weight * f * f * blend
      }
    }
  }
  integrate() {
    const grid = this.field
    // R8 stores 0..5.1 optical depths. At saturation less than 1%
    // of the direct beam remains, so more precision buys very little.
    // No ray outside the splat rectangle can acquire a shadow. Inside
    // it continue all the way to the far face, even beyond the last eddy.
    this.volume.fill(0)
    for (let z = this.first; z < n; z++) {
      for (let y = this.top; y < this.bottom; y++) {
        const row = z * plane + y * n
        const end = row + this.rightEdge
        for (let i = row + this.left; i < end; i++) {
          if (z > this.first) grid[i] += grid[i - plane]
          this.volume[i] = Math.min(255, grid[i] * 50 + 0.5)
        }
      }
    }
  }
}

// Persistent launch seeds, with groups of eddies sharing an updraft.
// The suspended load, the rolling shoulders and the low ground surge
// use different lifetimes. None of them depend on the camera distance.
const ambientCount = 840,
  burstCount = 21,
  fanSize = 14
const sprayStart = ambientCount + burstCount * fanSize
const count = sprayStart + 168
const ramp = (v: number) => smooth(clamp(v))
export class Plume {
  readonly light = new DustLight()
  private dice = rand(83761)
  private bursts = Array.from({ length: burstCount }, () => ({
    phase: this.dice(),
    angle: this.dice(),
    span: this.dice(),
  }))
  private cells = Array.from({ length: count }, (_, i) => {
    const dice = this.dice
    const burst =
      i >= ambientCount && i < sprayStart
        ? this.bursts[Math.floor((i - ambientCount) / fanSize)]
        : undefined
    const seed = dice(),
      phase = dice(),
      a = dice(),
      b = dice(),
      c = dice(),
      d = dice()
    const high = i < 240,
      low = i >= 560,
      spray = i >= sprayStart
    let lifetime = 3.9 + 3.4 * c
    if (spray) lifetime = 0.74 + 0.91 * c
    else if (burst) lifetime = 3.42 + burst.span * 1.38
    else if (high) lifetime = 10 + 5.7 * c
    else if (low) lifetime = 1.4 + 1.85 * c
    return {
      high,
      low,
      spray,
      burst,
      lifetime,
      seed,
      phase,
      a,
      b,
      c,
      d,
      x: 0,
      y: 0,
      z: 0,
      opacity: 0,
      size: 0,
      age: 0,
      depth: 0,
      stretch: 0,
      skew: 0,
    }
  })
  readonly positions = new Float32Array(count * 12)
  readonly colors = new Float32Array(count * 16)
  readonly normals = new Float32Array(count * 12)
  readonly uvs = new Float32Array(count * 8)
  readonly indices = new Uint16Array(count * 6)
  constructor() {
    for (let i = 0; i < count; i++) {
      const k = i * 4
      this.uvs.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8)
      this.indices.set([k, k + 1, k + 2, k, k + 2, k + 3], i * 6)
    }
  }
  update(
    view: WormView,
    trail: number[],
    ground: Pick<Terrain, 'sample'>,
    sun: Point,
    eye: Point,
    wind: number,
    gust: number,
    relight = true,
  ) {
    if (relight) this.light.reset(sun)
    const { x, height, z, r, age, dx, dz } = view
    const scale = Math.sqrt(r / 75)
    const alignment =
      ((eye.x - x) * dx + (eye.z - z) * dz) / Math.max(1, Math.hypot(eye.x - x, eye.z - z))
    // When the camera reaches the front, coalesce overlapping layers.
    // Keep the full shadow volume and conserve the mean optical depth.
    const distance = Math.hypot(x - eye.x, height - eye.y, z - eye.z)
    const near = ramp((5.2 - distance / r) / 3.4)
    // The charge controls the physical spray. Flying the camera around
    // it should only change the visible level of detail.
    const advance = ramp((view.near - 0.04) / 0.76)
    const breach = view.lift * (0.5 + 0.5 * advance + 0.21 * view.impact)
    for (const p of this.cells) {
      const { a, b, c, d, phase, high, low, spray, burst } = p
      if (spray && view.lift === 0) {
        p.opacity = 0
        continue
      }
      const life = p.lifetime * (0.36 + 0.64 * scale)
      const u = ((burst ? burst.phase + 0.041 * a : phase) + age / life) % 1
      const seconds = u * life
      const emitted = (age - seconds) / scale
      // A deep runner vents a narrow seam of sand above its back. As
      // it drives up to breach, the shoulders throw a much wider load.
      // Evaluate at launch so suspended dust never grows with the head.
      const lead = Math.max(0, seconds - view.elapsed)
      const thrust = 1 / (1 + (lead / (5 + 3 * scale)) ** 2)
      const sample = seconds / wakeInterval,
        k = 4 * Math.floor(sample),
        f = sample - Math.floor(sample)
      const sx = mix(trail[k], trail[k + 4], f),
        sz = mix(trail[k + 1], trail[k + 5], f)
      const sy = mix(trail[k + 2], trail[k + 6], f),
        force = mix(trail[k + 3], trail[k + 7], f)
      const side = (burst?.angle ?? a) < 0.5 ? -1 : 1
      const span = Math.abs(2 * a - 1)
      const pulse =
        0.49 +
        0.37 * Math.sin(emitted * 0.89 + 1.4 * side) +
        0.235 * Math.sin(emitted * 0.51 + side * 3.85) +
        0.12 * Math.cos(emitted * 2.55 + span * 4.4)
      const power = clamp(pulse + 0.37 * Math.max(0, force))
      const lift = Math.sin(Math.PI * u)
      const loft = 1 - Math.exp(-3.3 * u)
      const curl = Math.sin(5 * u + 6 * span + side * 2 + emitted * 0.73)
      const drift = wind * (0.91 + 0.28 * Math.sin(emitted * 0.64) + 0.09 * gust)
      let lateral: number, forward: number, alt: number
      if (spray) {
        // The leading edge scours the bed. Sand races just ahead
        // of the jaw, rolls over the low ridge and settles quickly.
        const roll =
          (0.55 + 0.45 * Math.sin(span * 14 + side * 2.1 + emitted * 4)) * (0.66 + 0.34 * power)
        lateral = side * (span * 1.14 + u * (0.06 + 0.33 * b))
        forward = 0.2 + 0.86 * d - 0.21 * span + u * (0.14 + 0.54 * b + 0.25 * advance)
        alt = 0.018 + lift * (0.026 + (0.15 + 0.095 * advance) * b * roll)
        p.size = (0.045 + 0.094 * c) * (0.58 + 0.72 * u)
        p.opacity = view.lift * (0.25 + 0.93 * roll) * (1 - ramp((view.near - 0.96) / 0.04))
        p.stretch = 0.62 + 0.52 * b
      } else if (burst) {
        // Clusters of heavier sand break through the advancing crust.
        // Their common launch angle opens into a fan under gravity.
        const angle = Math.abs(2 * burst.angle - 1)
        const throwSpeed = (0.72 + 0.75 * b) * (0.41 + 0.72 * power)
        const launch = 0.52 + angle * 0.53
        const spread = throwSpeed * u
        lateral = side * (launch + spread * (0.56 + 1.41 * angle) + 0.18 * (c - 0.5))
        forward = 1.12 - 0.62 * angle + 0.15 * (a - 0.5) + spread * (1.15 - 0.84 * angle)
        alt = 0.03 + u * (throwSpeed * (2.68 - 0.88 * angle) - 2.32 * u)
        p.size = (0.061 + 0.11 * d) * (0.77 + 1.15 * u)
        p.opacity = (0.24 + 0.89 * power) * ramp((alt + 0.12) / 0.21)
        p.stretch = 1.05 + 0.79 * b
      } else if (high) {
        // Slow dust released behind the front. Shear stretches the
        // highest material downwind and leaves gaps between columns.
        lateral = side * (-0.27 + 1.4 * span + loft * (0.11 + 0.83 * b) + 0.57 * curl)
        forward = -0.24 - 1.32 * d + 0.36 * curl
        alt =
          (0.34 + 0.93 * b + 2.87 * power * power) * (0.59 + 0.41 * scale) * loft * (1 - 0.36 * u * u)
        alt *= 1 + 0.15 * curl
        p.size = (0.22 + 0.62 * d) * (0.48 + 1.15 * u)
        p.opacity = (0.096 + 0.71 * power) * (0.9 - 0.25 * b)
        p.stretch = 0.82 + 0.42 * b
      } else if (low) {
        // Each patch follows the local dune at its own position.
        const angle = span * 1.88
        lateral = side * Math.sin(angle) * (1.05 + u * (0.57 + 1.17 * d))
        forward = Math.cos(angle) * (0.76 + u * (0.48 + 0.62 * d)) + 0.24 * curl
        // The lower jaw pushes a new bank of loose sand ahead of it.
        // Fast rolls overtake the low dust and fall back across the teeth.
        forward += breach * (0.15 + 0.35 * d) * lift
        alt =
          0.052 +
          lift * (0.085 + 0.15 * b + 0.42 * power * power + breach * (0.055 + 0.116 * power)) +
          0.05 * curl
        p.size = (0.14 + 0.25 * d) * (0.79 + 0.57 * u)
        p.opacity = (0.18 + 0.62 * power) * (0.64 + 0.55 * c)
        p.stretch = 0.53 + 0.59 * b
      } else {
        lateral =
          side *
          (-0.12 + 1.21 * span + u * (0.29 + 1.62 * d) + 0.26 * curl + 0.71 * (1 + Math.min(0, force)))
        forward = 0.82 - 1.28 * c + 0.21 * curl
        alt = (0.28 + 0.49 * b + 1.56 * power * b) * lift + 0.15 * u
        p.size = (0.135 + 0.36 * d) * (0.61 + 0.81 * u)
        p.opacity = 0.11 + 0.65 * power
        p.stretch = 0.91 + 0.69 * c
      }
      const spread = 0.52 + 0.64 * thrust
      // The first crack travels over the nose. All kinds of sand leave
      // that same spot, then sort by launch velocity and time in flight.
      // Only new material can spill across the shoulders as the jaw opens.
      const buried = spray ? 0 : 1 - ramp((force + 1) / 0.72)
      const rolling = low && !burst ? buried * ramp((0.59 - b) / 0.4) : 0
      if (!spray) {
        lateral *= spread
        alt *= (high ? 0.49 : 0.42) + 0.72 * thrust
        p.size *= 0.62 + 0.46 * thrust
        p.opacity *= 0.59 + 0.57 * thrust
        if (buried > 0) {
          const vent = 0.068 * Math.sin(1.74 * emitted) + 0.033 * Math.sin(3.7 * emitted)
          const opening = ramp(u * (1.15 + 0.59 * b))
          const focus = buried * (1 - opening)
          lateral = mix(lateral, vent + 0.11 * (a - 0.5), focus)
          forward = mix(forward, 0.12 + 0.12 * (c - 0.5), focus)
          p.size *= 1 - 0.74 * focus
          // The heavier sand avalanches down the sides of the crest.
          // Lighter jets peel up and out through the hanging dust.
          if (low && !burst) {
            lateral *= 1 - 0.6 * buried + 0.17 * rolling
            alt *= 1 - 0.89 * rolling
            p.size += 0.12 * rolling * (1 - u)
            p.stretch *= 1 - 0.32 * rolling
            p.opacity *= 1 + buried * (0.53 - 1.23 * opening)
          } else {
            alt += buried * Math.abs(lateral - vent) * (0.4 + 0.42 * d) * (1 - u * u)
            p.opacity *= 1 - buried * ramp((u - 0.52) / 0.4)
          }
        }
      }
      // Sand fired above the shoulders breaks up as it slows. Heavier
      // spray falls out first, leaving a thin, vertically drawn veil.
      if (burst || (!low && !high)) {
        const dilution = burst ? ramp((alt - 0.67) / 1.3) : ramp((alt - 0.69) / 1.62)
        p.size *= 1 + dilution * 0.76
        p.stretch *= 1 + dilution * 0.56
        p.opacity *= 1 / (1 + dilution * (3 + 9 * dilution))
        alt *= 1 - dilution * 0.18
      }
      const carried = mix(spray ? 0.35 : burst ? 0.73 : low ? 0.48 : 1, 1, buried)
      p.x =
        sx * carried -
        dz * lateral +
        dx * forward +
        drift * u * u * (high ? 4.4 * spread : low ? 0.17 : 0.51)
      p.z = sz * carried + dx * lateral + dz * forward
      const floor = ground.sample(x + r * p.x, z + r * p.z, false)
      const local = (floor - height) / r
      p.y = alt + mix(local, sy, low ? 0 : high ? loft : 0.5 * loft)
      // A buried worm lifts the dune itself. Keep the lowest material
      // above the moving crest, then fan out around the opening jaw.
      const cross = p.z * dx - p.x * dz
      const along = p.x * dx + p.z * dz
      const swell = clamp(1 - (cross * 0.54) ** 2) * clamp(1 - (along * 0.65) ** 2)
      if (spray) {
        // Follow the narrow moving lip, which lies above the static terrain.
        const bow = Math.hypot(0.61 * cross, 0.86 * along)
        p.y += 0.068 * clamp(1 - ((bow - 0.85) * 3.1) ** 2) ** 2 + 0.08 * span ** 3
      } else if (!high) {
        // Let the column run all the way down into the moving dune.
        // The terrain itself occludes the lowest sand as it rises.
        const rise = 1 - buried * (1 - ramp(u / 0.56))
        p.y +=
          (0.57 * (1 - view.lift) * swell * swell * rise + 0.052) * (1 - u * u) * (1 - 0.93 * rolling)
        const center = ramp((1.31 - Math.abs(cross)) / 0.87)
        p.opacity *= 1 - view.lift * (low ? 0.71 - 0.19 * advance : 0.78) * center
        p.opacity *= 1 + breach * (low ? 0.59 : 0.16)
      }
      p.age = u
      p.skew = side * (0.24 + 0.49 * curl) + 0.25 * drift * u
      if (burst) p.skew = -side * alignment * (0.48 + 0.83 * c) * (1 - 1.6 * u)
      else p.skew = mix(p.skew, -side * alignment * (0.42 + 0.53 * c) + 0.22 * curl, buried * (1 - u))
      p.opacity *= view.fade * ramp(u / 0.14) * (1 - ramp((u - 0.52) / 0.48))
      const dist = Math.hypot(x + r * p.x - eye.x, height + r * p.y - eye.y, z + r * p.z - eye.z)
      p.depth = dist
      if (relight) {
        const q = this.light.project(p)
        this.light.deposit(q.u, q.v, q.w, p.size, p.opacity)
      }
      const keep = 1 - near * (spray ? 0.1 : burst ? 0.38 : low ? 0.54 : 0.66)
      // Keep loose sand at eye level as the front reaches the viewer.
      const clearance = spray
        ? ramp((dist - 0.38) / (1 + r * 0.083))
        : low
          ? ramp((dist - 0.6) / (2 + 0.29 * r))
          : ramp((dist / r - 0.06) / 0.62)
      p.opacity *= (clearance * ramp((keep - p.seed + 0.07) / 0.14)) / keep
    }
    if (relight) this.light.integrate()
    this.cells.sort((a, b) => b.depth - a.depth)
    for (let i = 0; i < count; i++) {
      const p = this.cells[i]
      // Thin, near-camera edges cost the most fill. Constrain their
      // projected area smoothly as the camera enters the front.
      const radius = p.size * r
      const visible = ramp((p.opacity - 0.006) / 0.084)
      const size = Math.min(radius, (0.09 + 0.062 * visible) * p.depth) * (0.74 + 0.26 * visible)
      for (let j = 4 * i; j < 4 * i + 4; j++) {
        this.positions[j * 3] = x + r * p.x
        this.positions[j * 3 + 1] = height + r * p.y
        this.positions[j * 3 + 2] = z + r * p.z
        this.normals[j * 3] = p.size
        this.normals[j * 3 + 1] = p.stretch
        this.normals[j * 3 + 2] = p.skew
        this.colors[j * 4] = p.seed
        this.colors[j * 4 + 1] = p.age
        this.colors[j * 4 + 2] = p.opacity < 0.006 ? 0 : size
        this.colors[j * 4 + 3] = p.opacity
      }
    }
  }
}
