import {
  currentWatch,
  dropPost,
  friendly,
  relieved,
  relievedGates,
  settlementControl,
  watchPost,
} from '../campaign/people.ts'
import { punchSeconds } from '../melee.ts'
import { distant } from './civic.ts'
import { escape, engulfing } from '../works/disturbance.ts'
import { award, fallen, type Journey } from '../journey.ts'
import { pursuing, pursue } from './alarm.ts'
import { posts } from './posts.ts'
import type { Direction } from '../cycle.ts'
import type { Works } from '../works/scene.ts'
import type { WormView } from '../worm.ts'
import type { Terrain } from '../terrain.ts'
import { mix, clamp } from '../geography.ts'
import type { Actor, Other } from '../online/protocol.ts'
import { Person, yawDelta, type Posting } from './patrol.ts'
import { rig } from './rig.ts'

function traveller(peer: Other) {
  const { id, x, z, yaw, outfit, shield, suited, equipped, phase, down } = peer
  const p = new Person({
    id,
    x,
    z,
    yaw,
    role: 'scout',
    variant: outfit % 4,
    weapon: equipped ?? 'maula',
    route: [],
  })
  p.traveller = {
    name: peer.name,
    outfit,
    woman: peer.sex === 'woman',
    shield,
    suited,
    crouch: 0,
    hooks: !!peer.hooks,
    riding: peer.mounted,
    airborne: peer.airborne,
  }
  p.stride = phase
  p.fall = Number(down)

  return p
}

export const maxSupports = 12
// The simulation follows the terrain window. Only nearby actors have a
// skeleton. The source meshes stay shared when a second patrol arrives.
export class Company {
  readonly people = new Map<string, Person>()
  private models = new Map<Person, ReturnType<typeof rig>>()
  private terrain: Terrain
  private works: Works
  private centre = ''
  time = 0
  focus?: Person
  // Conversation gestures belong to the person being addressed in this
  // view. Never publish a private answer or disturb combat / movement.
  private replyAt = -Infinity
  private consent = false
  acknowledge(grant = false) {
    this.replyAt = performance.now()
    this.consent = grant
  }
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
    const key =
      terrain.cx +
      ',' +
      terrain.cz +
      '/' +
      settlementControl(this.j.war, this.time) +
      relievedGates(this.j.war, this.time)
    if (key === this.centre) return
    this.centre = key
    const wanted = new Set<string>()
    const include = (post: Posting) => {
      if (this.works.destroyed(post.x, post.z) || this.j.marks.includes('lost/' + post.id)) return
      wanted.add(post.id)
      if (!this.people.has(post.id)) {
        const person = new Person(post)
        person.allied = post.role === 'guard' && friendly(this.j.war, this.time, post)
        person.liberated = relieved(this.j.war, this.time, post)
        const dead = fallen(this.j.marks, post.id)
        if (dead) Object.assign(person, dead, { hp: 0, fall: 1 })
        this.people.set(post.id, person)
      }
    }
    posts(terrain, (post) => include(currentWatch(post, this.j.war, this.time)))
    for (const [id, p] of this.people)
      if (!p.duty && !wanted.has(id)) {
        this.models.get(p)?.dispose()
        this.models.delete(p)
        this.people.delete(id)
      }
  }
  private registry = new Map<string, Posting>()
  private visible = new Set<string>()
  private actors = new Map<string, Actor>()
  private lookupAt = ''
  // Post geometry is deterministic, but patrol decisions, injuries and
  // motion come from the host. Peers are never selectable dialogue NPCs.
  replicate(
    before: Actor[],
    after: Actor[],
    others: Other[],
    alpha: number,
    dt: number,
    print: (p: Person, side: number) => void,
  ) {
    const { terrain, actors, visible, registry } = this
    const centre = terrain.cx + ',' + terrain.cz
    if (this.lookupAt !== centre) {
      this.lookupAt = centre
      registry.clear()
      posts(terrain, (p) => {
        registry.set(p.id, p)
        if (p.role === 'guard') {
          for (const side of ['atreides', 'fremen'] as const) {
            const defender = watchPost(p, side)
            registry.set(defender.id, defender)
          }
        }
      })
    }
    visible.clear()
    actors.clear()
    for (const a of before) actors.set(a[0], a)
    for (const a of after) {
      const id = a[0],
        post = registry.get(id) ?? dropPost(this.j.war, id)
      if (!post) continue
      visible.add(id)
      let p = this.people.get(id)
      if (!p) this.people.set(id, (p = new Person(post)))
      const allied = post.role === 'guard' && friendly(this.j.war, this.time, post)
      const liberated = relieved(this.j.war, this.time, post)
      if (p.allied !== allied || p.liberated !== liberated) {
        this.models.get(p)?.dispose()
        this.models.delete(p)
        p.allied = allied
        p.liberated = liberated
      }
      const prev = actors.get(id) ?? a
      p.x = mix(prev[1], a[1], alpha)
      p.y = mix(prev[2], a[2], alpha)
      p.z = mix(prev[3], a[3], alpha)
      p.yaw = prev[4] + yawDelta(a[4], prev[4]) * alpha
      p.speed = mix(prev[5], a[5], alpha)
      p.stride = mix(prev[6], a[6], alpha)
      p.gaze = mix(prev[7], a[7], alpha)
      p.pitch = mix(prev[8], a[8], alpha)
      p.aiming = mix(prev[9], a[9], alpha)
      p.hp = a[10]
      p.fall = mix(prev[11], a[11], alpha)
      p.hurt = a[12]
      p.disarmed = !!(a[13] & 1)
      p.replicaCharge = !!(a[13] & 2)
      p.replicaHostile = !!(a[13] & 4)
      p.drewBlade = !!(a[13] & 8)
      p.strike = mix(prev[13] >> 4, a[13] >> 4, alpha) / 15
      if (a[14]) Object.assign(p.footing, a[14])
      else p.footing.reset()
    }
    for (const peer of others) {
      const { id, x, y, z, yaw, pitch, outfit, shield, suited, down, equipped, phase } = peer
      visible.add(id)
      let p = this.people.get(id)
      if (!p) {
        p = traveller(peer)
        this.people.set(id, p)
      }
      const look = p.traveller!
      if (
        look.outfit !== outfit ||
        look.suited !== suited ||
        look.hooks !== !!peer.hooks ||
        look.tool !== peer.tool ||
        (equipped && p.post.weapon !== equipped)
      ) {
        this.models.get(p)?.dispose()
        this.models.delete(p)
        look.outfit = outfit
        p.post.variant = outfit % 4
        look.suited = suited
        if (equipped) p.post.weapon = equipped
      }
      look.name = peer.name
      look.tool = peer.tool
      look.shield = shield
      look.punch = peer.punching && !down ? clamp(1 - peer.firing / punchSeconds) : undefined
      look.hooks = !!peer.hooks
      look.riding = peer.mounted
      look.airborne = peer.airborne
      look.climbing = peer.climbing
      look.crouch = clamp((1.7 - peer.stance) / 0.68)
      p.x = x
      p.y = (down ? this.works.floor(x, z) : y) - 0.025
      p.z = z
      p.yaw = yaw
      p.pitch = down ? 0 : pitch
      p.speed = peer.airborne || peer.mounted || down ? 0 : Math.hypot(peer.vx, peer.vz)
      if (
        p.speed > 0.2 &&
        Math.floor(phase) > Math.floor(p.stride) &&
        Math.abs(y - this.works.floor(x, z)) < 0.5
      )
        print(p, Math.floor(phase) % 2 ? 1 : -1)
      p.stride = phase
      p.disarmed = !!peer.punching || (!equipped && !peer.tool)
      p.aiming = mix(p.aiming, peer.firing > 0 ? 1 : 0, 1 - Math.exp(-dt * 19))
      p.hp = down ? 0 : 1
      p.fall = mix(p.fall, Number(down), 1 - Math.exp(-dt * 5))
      if (peer.slip && !down) Object.assign(p.footing, peer.slip)
      else p.footing.reset()
    }
    for (const [id, p] of this.people)
      if (!visible.has(id)) {
        this.models.get(p)?.dispose()
        this.models.delete(p)
        this.people.delete(id)
        if (this.focus === p) this.focus = undefined
      }
  }
  step(dt: number, player: Direction, loot?: (who: Person) => void) {
    this.refresh()
    for (const p of this.people.values()) {
      const { waves } = this.works
      const exit = escape(waves, p.x, p.z)
      if (
        dt > 0 &&
        exit &&
        waves.some((w) => engulfing(w, p.x, p.z)) &&
        this.terrain.sandWeight(p.x, p.z) > 0.5
      ) {
        this.models.get(p)?.dispose()
        this.models.delete(p)
        this.people.delete(p.post.id)
        if (award(this.j, 'lost/' + p.post.id) && p.hp > 0) loot?.(p)
        continue
      }
      if (pursuing(this.j, p)) pursue(p)
      else if (p.local && !p.duty) p.alert = 0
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
  // The local player normally has only a first-person outfit. Use the
  // same full body as rescuers see without registering another target.
  private casualty?: { person: Person; model: ReturnType<typeof rig> }
  showCasualty(spot?: Direction & { yaw: number }, outfit = 28, woman = false) {
    if (!spot) {
      this.casualty?.model.dispose()
      this.casualty = undefined
      return
    }
    if (!this.casualty) {
      const person = traveller({
        id: 'self',
        name: '',
        sex: woman ? 'woman' : 'man',
        outfit,
        ...spot,
        pitch: 0,
        airborne: false,
        mounted: false,
        vx: 0,
        vz: 0,
        phase: 0,
        stance: 1.7,
        suited: false,
        shield: false,
        down: true,
        firing: 0,
      })
      person.hp = 0
      person.disarmed = true
      this.casualty = { person, model: rig(person, this.works) }
    }
    const { person } = this.casualty
    person.x = spot.x
    person.y = spot.y - 0.025
    person.z = spot.z
    person.yaw = spot.yaw
  }
  render(time: number, eye: Direction, zoom: number) {
    if (this.casualty) {
      this.casualty.model.move(time)
      this.works.casters.push(...this.casualty.model.parts)
    }
    for (const p of this.people.values()) {
      const d =
        !p.traveller && this.works.destroyed(p.post.x, p.post.z)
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
      const far = d > Math.min(294, (p.traveller?.climbing ? 125 : model?.far ? 61 : 72) * zoom)
      if (!model || model.far !== far || (!far && model.held !== p.held)) {
        model?.dispose()
        model = far ? distant(p, this.works) : rig(p, this.works)
        this.models.set(p, model)
      }
      const speaking =
        this.focus === p && p.hp > 0 && p.aiming < 0.05 && p.speed < 0.2 && !p.footing.down
      model.move(time, speaking ? (performance.now() - this.replyAt) / 1000 : Infinity, this.consent)
      this.works.casters.push(...model.parts)
    }
  }
}
