import { clamp, smooth } from './geography.ts'
import type { Charge, WormView } from './worm.ts'

// Loose material left behind once the moving pressure wave has passed.
// Only a committed breach can cut a trail. The start and end stay in
// world space as the player's terrain window moves. No per-tile storage.
export const maxCuts = 12
type Cut = {
  worm: Charge
  x: number
  z: number
  dx: number
  dz: number
  r: number
  length: number
  start: number
  last: number
  radial: boolean
}
const mound = (x: number) => Math.max(0, 1 - x * x) ** 2
export class Scour {
  private cuts: Cut[] = []
  // Each pair of vectors records a segment in radii, its direction,
  // remaining bed depth in metres, and surface disruption.
  readonly profile: number[] = new Array(maxCuts * 8).fill(0)
  private replicated?: number
  display(profile: number[]) {
    this.replicated = profile.length / 8
    this.profile.fill(0)
    for (let i = 0; i < profile.length; i++) this.profile[i] = profile[i]
  }
  save(charges: Charge[]) {
    return this.cuts.map(({ worm, ...cut }) => ({ ...cut, index: charges.indexOf(worm) }))
  }
  restore(charges: Charge[], saved: ReturnType<Scour['save']>, time: number, windTime = time) {
    this.cuts = saved.map(({ index, ...cut }) => ({ ...cut, worm: charges[index] }))
    this.update(new Map(), time, windTime)
  }
  get count() {
    return this.replicated ?? this.cuts.length
  }
  clear() {
    this.replicated = undefined
    this.cuts.length = 0
  }

  update(views: ReadonlyMap<Charge, WormView>, clock: number, windTime: number) {
    // The overhangs slump under gravity. Wind fills the rest more quickly.
    const now = clock * 0.25 + windTime
    for (let i = this.count - 1; i >= 0; i--) {
      if (now - this.cuts[i].last >= 82) this.cuts.splice(i, 1)
    }
    for (const [worm, v] of views) {
      if (!worm.locked || worm.dive || v.fade < 0.22) continue
      // The active funnel already moves the surface. Start the residual
      // crater on the return stroke so it cannot pull the rising jaw down.
      if (v.radial ? v.stroke < 1.05 || v.stroke > 2.5 : v.lift < 0.46) continue
      const { dx, dz, r } = v
      const x = v.x - (v.radial ? 0 : dx * r * 0.81)
      const z = v.z - (v.radial ? 0 : dz * r * 0.81)
      let cut = this.cuts.findLast((s) => s.worm === worm)
      // On a ridden turn, start a new segment. Never drag the old furrow.
      if (cut && !v.radial && Math.abs((x - cut.x) * cut.dz - (z - cut.z) * cut.dx) > r * 0.36)
        cut = undefined
      if (!cut) {
        if (this.count === maxCuts) {
          let oldest = 0
          for (let i = 1; i < this.count; i++) if (this.cuts[i].last < this.cuts[oldest].last) oldest = i
          this.cuts.splice(oldest, 1)
        }
        cut = { worm, x, z, dx, dz, r, start: clock, last: now, length: 0, radial: v.radial }
        this.cuts.push(cut)
      }
      cut.last = now
      if (!cut.radial) {
        cut.length = Math.max(0, ((x - cut.x) * cut.dx + (z - cut.z) * cut.dz) / r)
        // A single straight run can extend across several windows.
        // Update the bearing only for the initial shallow curve.
        if (cut.length < 2) {
          cut.dx = dx
          cut.dz = dz
        }
      }
    }
    for (let i = 0; i < this.count; i++) {
      const s = this.cuts[i],
        a = this.profile,
        k = i * 8
      const age = now - s.last
      const weight =
        smooth(clamp((clock - s.start) / (s.radial ? 2.4 : 1.2))) * (1 - smooth(clamp((age - 3) / 79)))
      a[k] = s.x
      a[k + 1] = s.z
      a[k + 2] = 1 / s.r
      a[k + 3] = s.length
      a[k + 4] = s.dx
      a[k + 5] = s.dz
      a[k + 6] = Math.min(12.5, s.r * (s.radial ? 0.144 : 0.078)) * weight
      a[k + 7] = weight
    }
  }
  // CPU frustum tests run on the undeformed mesh. Bound the vertical
  // motion even after the last worm's active wave has been retired.
  extent(x: number, z: number, margin: number) {
    let displacement = 0
    for (let i = 0; i < this.count; i++) {
      const a = this.profile,
        k = i * 8
      const u = x - a[k],
        v = z - a[k + 1]
      const dx = a[k + 4],
        dz = a[k + 5]
      const along = clamp(u * dx + v * dz, 0, a[k + 3] / a[k + 2])
      if ((u - along * dx) ** 2 + (v - along * dz) ** 2 <= (margin + 1.75 / a[k + 2]) ** 2)
        displacement = Math.max(displacement, a[k + 6])
    }
    return displacement
  }
  // The collision sampler and wake.glsl evaluate the same cross section.
  // Select the largest local cut where paths overlap, avoiding deep spikes.
  sample(x: number, z: number) {
    const a = this.profile
    let floor = 0,
      bank = 0
    for (let i = 0; i < this.count; i++) {
      const k = i * 8
      const u = (x - a[k]) * a[k + 2],
        v = (z - a[k + 1]) * a[k + 2]
      const dx = a[k + 4],
        dz = a[k + 5]
      const along = u * dx + v * dz
      const end = along - clamp(along, 0, a[k + 3])
      let cross = v * dx - u * dz
      if (Math.abs(cross) > 1.75 || Math.abs(end) > 1.75) continue
      cross += 0.072 * Math.sin(2.46 * along) + 0.026 * Math.sin(6.14 * along)
      const d = Math.sqrt(cross * cross + end * end)
      const height =
        a[k + 6] * (0.564 * mound((d - 1.07) * 2.5) + 0.077 * mound((d - 1.46) * 6) - mound(d * 0.94))
      floor = Math.min(floor, height)
      bank = Math.max(bank, height)
    }
    return floor + bank
  }
}
