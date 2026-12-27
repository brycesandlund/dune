import { deckId } from '../src/campaign/population.ts'
import { cityGuards, streetName, reliefPost, reliefSize, dropPost } from '../src/campaign/people.ts'
import { occupied, trialPost } from '../src/campaign/house.ts'
import { occupationDay, trooper, type Detachment } from '../src/campaign/state.ts'
import { rangeTo, type Place } from '../src/campaign/atlas.ts'
import { battleClock } from '../src/campaign/battle.ts'
import { guardPost, type Posting } from '../src/people/patrol.ts'
import { sweepSeconds } from '../src/strikes.ts'
import { deployment } from '../src/works/machinery.ts'
import type { Room } from './room.ts'

// A streamed-out guard still holds the street. Keep a cheap roster of
// posts, not a second simulation or a census of visible character meshes.
export class Occupation {
  private day = 0
  private relief: Posting[] = []
  private marks = -1
  private front = -1
  private posts = -1
  private carriers = ''
  private crewLosses = -1
  private nextShift = 0
  private missing = new Set<string>()

  deploy(room: Room) {
    const { field, war: w, time } = room
    const day = occupied(w, time) ? occupationDay(w, time) : 0
    if (day !== this.day) {
      for (const q of this.relief) field.posts.delete(q.id)
      this.day = day
      this.relief = Array.from({ length: reliefSize(day) }, (_, i) => reliefPost(day, i))
      this.nextShift = 0
    }
    if (!day) {
      delete w.garrison
      return
    }
    const previous = w.garrison?.day
    if (previous && day > previous) {
      w.nextPatrol = Math.min(w.nextPatrol, time + 12)
      const count = this.relief.filter((p) => !field.destroyed(p.x, p.z)).length
      for (const t of room.party.values())
        t.note(
          count
            ? 'Dawn   ·   ' + count + ' fresh troops in Arrakeen'
            : 'Dawn   ·   Search parties inbound',
        )
    }
    // Only simulate the districts with observers. Relief is issued once
    // per world, even if all players missed sunrise or join mid-shift.
    const party = Array.from(room.party.values())
    for (const p of this.relief) {
      if (party.some((t) => rangeTo(t.p, p) < 1050)) field.posts.set(p.id, p)
      else field.posts.delete(p.id)
    }
    if (previous !== day) this.recount(room)
  }

  defeated(room: Room) {
    if (!occupied(room.war, room.time)) return false
    this.recount(room)
    const g = room.war.garrison
    return !!g && !g.harkonnen && !g.sardaukar && !battleClock(room.war, room.time).active
  }

  private recount(room: Room) {
    const { time, war: w, field, history, fieldLife } = room
    const front =
      history.releasedAt === undefined ? -1 : Math.min(sweepSeconds, time - history.releasedAt)
    const carriers = w.patrols.map((p) => p.id + (room.campaign.wrecks.has(p.id) ? 'x' : '')).join(',')
    const bodies = fieldLife.state.bodies
    if (
      this.marks === history.marks.length &&
      this.front === front &&
      this.posts === field.outposts.size &&
      this.crewLosses === fieldLife.crewLosses &&
      this.carriers === carriers &&
      time < this.nextShift &&
      w.garrison?.day === this.day
    )
      return
    this.front = front
    this.carriers = carriers
    this.posts = field.outposts.size
    this.crewLosses = fieldLife.crewLosses
    this.nextShift = Infinity
    if (this.marks !== history.marks.length) {
      this.marks = history.marks.length
      this.missing.clear()
      for (const mark of history.marks) {
        if (mark.startsWith('lost/')) this.missing.add(mark.slice(5))
        if (mark.startsWith('fall/')) this.missing.add(mark.slice(5, mark.indexOf('@')))
      }
    }
    let harkonnen = 0,
      sardaukar = 0
    const units = new Map<string, Detachment>()
    const count = (name: string, p: Place, id: string, veteran = false) => {
      if (this.missing.has(id) || bodies[id] || field.destroyed(p.x, p.z)) return
      if (veteran) sardaukar++
      else harkonnen++
      const unit = units.get(name)
      if (unit) unit.count++
      else units.set(name, { name, count: 1, id, x: Math.round(p.x), z: Math.round(p.z) })
    }
    const street = (p: Posting) => count(streetName(p), p, p.id, p.sardaukar)
    if (!w.prefectLost) street(trialPost)
    for (const p of cityGuards) street(p)
    for (const p of this.relief) street(p)
    for (const site of field.outposts.values()) {
      for (const p of guardPost(site))
        if (p.role === 'guard') count(site.rich ? 'Spice fields' : 'Wreckage patrols', p, p.id)
      if (!site.rich || field.destroyed(site.x, site.z)) continue
      const shift = deployment(site, room.seed).shift(history, time, w.occupied, Infinity)
      this.nextShift = Math.min(this.nextShift, shift.next)
      if (Number.isFinite(shift.lost)) continue
      for (const side of [-1, 1]) count('Harvester crews', site, deckId(shift.id, side, 'Harkonnen'))
    }
    // Troopers board as one squad. The descent and subsequent ground
    // actor are one life. Destroying a lift only kills those still aboard.
    for (const p of w.patrols) {
      const lost = room.campaign.wrecks.get(p.id) ?? Infinity
      for (let i = 0; i < p.count; i++) {
        if (Number.isFinite(lost) && !trooper(p, i, lost).landed) continue
        const id = 'lance/' + p.id.slice(5) + '/' + i
        count('Search parties', dropPost(w, id)!, id)
      }
    }
    const old = w.garrison
    w.garrison = { day: this.day, harkonnen, sardaukar, units: [...units.values()] }
    if (!old || old.day !== this.day || old.harkonnen !== harkonnen || old.sardaukar !== sardaukar)
      room.dirty = true
  }
}
