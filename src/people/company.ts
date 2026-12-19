import { distant } from './civic.ts'
import { escape, engulfing } from '../works/disturbance.ts'
import { award, type Journey } from '../journey.ts'
import { city, burrows, under, mentors } from '../landmarks.ts'
import type { Direction } from '../cycle.ts'
import type { Works } from '../works/scene.ts'
import type { WormView } from '../worm.ts'
import type { Terrain } from '../terrain.ts'
import { guardPost, Person, type Posting } from './patrol.ts'
import { rig } from './rig.ts'

export const maxSupports = 12
// The simulation follows the terrain window. Only nearby actors have a
// skeleton. The source meshes stay shared when a second patrol arrives.
export class Company {
  readonly people = new Map<string, Person>()
  private models = new Map<Person, ReturnType<typeof rig>>()
  private terrain: Terrain
  private works: Works
  private centre = ''
  focus?: Person
  private j: Journey
  constructor(terrain: Terrain, works: Works, j: Journey) {
    this.j = j
    this.terrain = terrain
    this.works = works
    this.refresh()
  }
  private refresh() {
    const { terrain } = this
    for (const [id, p] of this.people)
      if (this.works.destroyed(p.post.x, p.post.z)) {
        this.models.get(p)?.dispose()
        this.models.delete(p)
        this.people.delete(id)
      }
    const key = terrain.cx + ',' + terrain.cz
    if (key === this.centre) return
    this.centre = key
    const wanted = new Set<string>()
    const include = (post: Posting) => {
      if (this.works.destroyed(post.x, post.z) || this.j.marks.includes('lost/' + post.id)) return
      wanted.add(post.id)
      if (!this.people.has(post.id)) this.people.set(post.id, new Person(post))
    }
    for (const site of terrain.sites) {
      if (Math.hypot(site.x - terrain.cx, site.z - terrain.cz) > 1090) continue
      for (const post of guardPost(site)) include(post)
    }
    if (Math.hypot(city.x - terrain.cx, city.z - terrain.cz) < 1200) {
      include({
        id: 'marshal',
        role: 'marshal',
        variant: 1,
        ...mentors().marshal,
        weapon: 'sword',
        yaw: 1.57,
        route: [],
      })
      for (const s of [-1, 1])
        for (let k = 0; k < 6; k++) {
          const x = city.x + 93.5 + k * 49
          const z = city.z + 41.57 * s
          include({
            id: 'stall/' + s + '/' + k,
            role: 'artisan',
            variant: (k + s + 1) % 4,
            x: x + 0.61 * s,
            z,
            weapon: 'crysknife',
            yaw: s === 1 ? Math.PI : 0,
            route: [],
          })
          const a = x - 21 + 5 * ((k + 1) % 3),
            b = z - 11.7 * s
          const start = { x: a, z: b }
          const end = { x: a + 33 + 12 * (k % 4), z: b - 1.31 * s }
          include({
            id: 'buyer/' + s + '/' + k,
            role: 'artisan',
            variant: (k + 2) % 4,
            ...(s === 1 ? start : end),
            yaw: s * 1.57,
            weapon: 'crysknife',
            route: s === 1 ? [end, start] : [start, end],
          })
          if (k % 2)
            include({
              id: 'walk/' + s + '/' + k,
              role: 'artisan',
              variant: (k + 1) % 4,
              x: x - 6,
              z: city.z + s * 5,
              weapon: 'crysknife',
              yaw: s === 1 ? Math.PI : 0,
              route: [
                { x: x - 5, z: city.z - 9 * s },
                { x: x + 9, z: city.z - 12 * s },
                { x: x + 15, z: city.z + 15 * s },
                { x: x - 7, z: city.z + 11 * s },
              ],
            })
        }
      for (let k = 0; k < 5; k++) {
        const x = city.x + 82 * k + 25,
          z = city.z + (k % 2 ? 24 : -24)
        include({
          id: 'city/' + k,
          role: 'scout',
          variant: k % 4,
          x,
          z,
          weapon: 'maula',
          yaw: k % 2 ? 1.57 : -1.57,
          route: [
            { x: x + 115, z },
            { x: x + 77, z: z * 0.99 },
            { x, z },
          ],
        })
      }
    }
    for (const b of burrows) {
      if (b.vault || Math.hypot(b.x - terrain.cx, b.z - terrain.cz) > 970) continue
      // The stills are worked in pairs. Others cross the hall to the
      // basin or take water back towards the public steps.
      for (const s of [-1, 1]) {
        const point = (x: number, z: number) => under(b, x * s, z)
        const seats = [point(10.25, -2.34), point(10.1, -0.86), point(9.24, 16.8), point(9.89, 18.48)]
        for (const [i, seat] of seats.entries()) {
          include({
            id: b.name + '/steward/' + s + '/' + i,
            role: 'keeper',
            variant: (i + (s > 0 ? 1 : 2)) % 4,
            ...seat,
            weapon: 'crysknife',
            yaw: (i % 2 ? -2.43 : 0.32) * s + (b.turn === 1 ? 0 : Math.PI),
            route: [],
          })
        }
        const route = [
          point(3.28, -18),
          point(7.28, -8),
          point(7.7, 15),
          point(3.97, 22),
          point(1.77, 14),
        ]
        if (s < 0) route.reverse()
        include({
          id: b.name + '/bearer/' + s,
          role: 'keeper',
          variant: s + 1,
          ...route[4],
          weapon: 'crysknife',
          yaw: 0,
          route,
        })
      }
      for (let i = 0; i < 4; i++)
        include({
          id: b.name + i,
          role: i === 0 && b.turn === 1 ? 'adept' : i === 1 && b.turn === 1 ? 'rider' : 'scout',
          variant: [3, 2, 1, 0][i],
          ...under(b, [-14, 15, -6, 16][i], [8, 14, -34, -7][i]),
          weapon: i === 2 ? 'maula' : 'crysknife',
          route: i < 2 ? [] : [under(b, 3, -29), under(b, 11, 4), under(b, -8, -4)],
          yaw: (i % 2 ? -0.4 : 0.4) + (b.turn === 1 ? Math.PI : 0),
        })
    }
    for (const [id, p] of this.people)
      if (!p.duty && !wanted.has(id)) {
        this.models.get(p)?.dispose()
        this.models.delete(p)
        this.people.delete(id)
      }
  }
  step(dt: number, player: Direction) {
    this.refresh()
    for (const p of this.people.values()) {
      const { waves } = this.works
      const exit = p.local ? undefined : escape(waves, p.x, p.z)
      if (
        dt > 0 &&
        exit &&
        waves.some((w) => engulfing(w, p.x, p.z)) &&
        this.terrain.sandWeight(p.x, p.z) > 0.5
      ) {
        this.models.get(p)?.dispose()
        this.models.delete(p)
        this.people.delete(p.post.id)
        award(this.j, 'lost/' + p.post.id)
        continue
      }
      p.update(dt, player, this.terrain, this.works, p === this.focus, exit)
      if (p.speed > 0) p.y = this.works.floor(p.x, p.z) - 0.031
    }
  }
  rideSand(dt: number, before: WormView[]) {
    for (const person of this.people.values()) {
      if (!this.works.waves.length && !before.length && !person.footing.down) continue
      person.rideSand(dt, this.terrain, before, this.works.waves)
    }
  }
  readonly supports = new Array<number>(maxSupports * 8).fill(0)
  private affected: Person[] = []
  // Only nearby people on displaced sand need a tangent in the shader.
  // Simulation and recovery run for the entire patrol, at every LOD.
  supportCount(eye: Direction) {
    if (!this.works.waves.length) return 0
    const d = (p: Person) => (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2
    const affected = this.affected
    affected.length = 0
    for (const p of this.people.values()) {
      const f = p.footing
      if (f.height || f.dx || f.dz) affected.push(p)
    }
    if (affected.length > maxSupports) affected.sort((a, b) => d(a) - d(b))
    const count = Math.min(affected.length, maxSupports)
    for (let i = 0; i < count; i++) {
      const p = affected[i],
        f = p.footing,
        j = i * 8
      this.supports[j] = p.x
      this.supports[j + 1] = p.z
      this.supports[j + 2] = f.height
      this.supports[j + 3] = Math.min(
        1,
        Math.abs(f.height) * 4 + Math.abs(f.dx) * 10 + Math.abs(f.dz) * 10,
      )
      this.supports[j + 4] = f.dx
      this.supports[j + 5] = f.dz
    }
    return count
  }
  private contacts = new Array<number>(12 * 4).fill(0)
  private near: Person[] = []
  footprints(eye: Direction) {
    this.near.length = 0
    this.contacts.fill(0)
    const d = (p: Person) => (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2 + (p.y - eye.y) ** 2
    for (const person of this.people.values()) if (d(person) < 56 ** 2) this.near.push(person)
    this.near.sort((a, b) => d(a) - d(b))
    for (let i = 0; i < Math.min(12, this.near.length); i++) {
      const p = this.near[i],
        offset = 4 * i
      this.contacts[offset] = p.x
      this.contacts[offset + 1] = p.y
      this.contacts[offset + 2] = p.z
      this.contacts[offset + 3] = Math.min(1, (56 - Math.sqrt(d(p))) * 0.14)
    }
    return this.contacts
  }
  render(time: number, eye: Direction, zoom: number) {
    for (const p of this.people.values()) {
      const d = this.works.destroyed(p.post.x, p.post.z)
        ? Infinity
        : Math.hypot(p.x - eye.x, p.z - eye.z, p.y - eye.y)
      let model = this.models.get(p)
      if (d > Math.min(889, 203 * zoom) + (model ? 36 : 0)) {
        if (model) {
          model.dispose()
          this.models.delete(p)
        }
        continue
      }
      // Keep an entire cavern in one outfit LOD. Beyond that distance
      // the reduced rig uses the same cuts and fabrics at fewer segments.
      const far = d > Math.min(294, (model?.far ? 61 : 72) * zoom)
      if (!model || model.far !== far) {
        model?.dispose()
        model = far ? distant(p, this.works) : rig(p, this.works)
        this.models.set(p, model)
      }
      model.move(time)
      this.works.casters.push(...model.parts)
    }
  }
}
