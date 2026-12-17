import type { WormView } from './worm.ts'

// Sample the last sixteen seconds along the actual path. Each spray particle
// looks up the vent it left, even when the worm speeds up or changes course.
// Offsets in radii keep precision on long treks away from the starting ridge.
export const wakeInterval = 0.25
export const wakeSamples = 65
export class Wake {
  private track: WormView[] = []
  private offsets = new Array<number>(wakeSamples * 4)
  clear() {
    this.track.length = 0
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
    let j = history.length - 1
    let next = view
    for (let i = 0; i < wakeSamples; i++) {
      const t = age - wakeInterval * i
      while (j > 0 && history[j].age > t) next = history[j--]
      const prev = history[j]
      const f = next.age > prev.age ? Math.max(0, (t - prev.age) / (next.age - prev.age)) : 0
      this.offsets[i * 4] = (prev.x - x + f * (next.x - prev.x)) / r
      this.offsets[i * 4 + 1] = (prev.z - z + f * (next.z - prev.z)) / r
      this.offsets[i * 4 + 2] = (prev.height - height + f * (next.height - prev.height)) / r
      // Negative while buried, positive on impact. Plumes that have
      // already left the ground don't shrink when the head surfaces.
      const a = prev.impact + prev.lift - 1
      const b = next.impact + next.lift - 1
      this.offsets[i * 4 + 3] = a + f * (b - a)
    }
    return this.offsets
  }
}
