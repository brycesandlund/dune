import { patch, type Surface } from './impression.ts'
import { Stamp, exposureLife, trailCapacity } from './sole.ts'

export type Face = { tile: number; k: number }
export type Contact = Face & { surface: Surface }
export type Change = Face & { data: ReturnType<typeof patch> | null }
export type Task = {
  time: number
  step?: { args: ConstructorParameters<typeof Stamp>; faces: Contact[] }
  clear?: boolean
}
interface Region extends Contact {
  marks: Stamp[]
}

// Keep only active triangles in the worker. Rebuild just the affected faces
// when a boot crosses an old trail or the wind has filled an impression.
export class Trail {
  private live: Stamp[] = []
  private regions = new Map<number, Region>()
  update({ step, time, clear }: Task) {
    const changed = new Set<Region>()
    if (step) {
      const mark = new Stamp(...step.args)
      this.live.push(mark)
      for (const face of step.faces) {
        const key = face.tile * 1e7 + face.k
        let region = this.regions.get(key)
        if (!region) {
          region = { ...face, marks: [] }
          this.regions.set(key, region)
        }
        region.marks.push(mark)
        changed.add(region)
      }
    }
    if (clear) this.live = []
    while (
      this.live.length &&
      (time - this.live[0].born >= exposureLife || this.live.length > trailCapacity)
    )
      this.live.shift()
    const active = new Set(this.live)
    for (const [key, region] of this.regions) {
      if (region.marks.every((mark) => active.has(mark))) continue
      region.marks = region.marks.filter((mark) => active.has(mark))
      if (!region.marks.length) this.regions.delete(key)
      changed.add(region)
    }
    return Array.from(changed, ({ tile, k, surface, marks }): Change => ({
      tile,
      k,
      data: marks.length ? patch(surface, 0, marks) : null,
    }))
  }
}
