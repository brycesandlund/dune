import { patch, type Surface } from './impression.ts'
import { Stamp, exposureLife } from './sole.ts'

export type Face = { tile: string; k: number }
export type Contact = Face & { surface: Surface }
export type Change = Face & { data: ReturnType<typeof patch> | null }
type Footfall = { args: ConstructorParameters<typeof Stamp>; faces: Contact[] }
export type Task = {
  time: number
  step?: Footfall
  center?: { x: number; z: number }
  clear?: boolean
}
interface Region extends Contact {
  marks: Stamp[]
}

// Keep the placement, but release the height raster and detailed geometry
// when a track leaves view. Recreate it with its original wind exposure.
export class Trail {
  private live = new Map<Footfall, Stamp>()
  private distant = new Set<Footfall>()
  private regions = new Map<string, Region>()
  update({ step, time, center, clear }: Task) {
    const changed = new Set<Region>()
    const activate = (contact: Footfall) => {
      const mark = new Stamp(...contact.args)
      this.live.set(contact, mark)
      for (const face of contact.faces) {
        const key = face.tile + ':' + face.k
        let region = this.regions.get(key)
        if (!region) {
          region = { ...face, marks: [] }
          this.regions.set(key, region)
        }
        region.marks.push(mark)
        changed.add(region)
      }
    }
    if (clear) this.distant.clear()
    if (step) activate(step)
    // Hysteresis keeps a player near the boundary from rebuilding the
    // same footprint over and over. Both distances exceed the visual fade.
    const distance2 = (args: Footfall['args']) =>
      center ? (args[0] - center.x) ** 2 + (args[1] - center.z) ** 2 : 0
    if (center || !step) {
      for (const contact of this.distant) {
        if (time - contact.args[5] >= exposureLife) this.distant.delete(contact)
        else if (center && distance2(contact.args) < 22 ** 2) {
          this.distant.delete(contact)
          activate(contact)
        }
      }
    }
    for (const [contact, mark] of this.live) {
      if (clear || time - mark.born >= exposureLife) this.live.delete(contact)
      else if (center && distance2(contact.args) > 26 ** 2) {
        this.live.delete(contact)
        this.distant.add(contact)
      }
    }
    const active = new Set(this.live.values())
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
