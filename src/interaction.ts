import { enlisted, opposes } from './campaign/house.ts'
import { talkHeight, talkRange } from './people/lessons.ts'
import { rackId, type Action as Command } from './online/protocol.ts'
import type { createWorld } from './world.ts'
import {
  has,
  award,
  draw,
  type Journey,
  launch,
  released,
  recovered,
  well as wellPoint,
} from './journey.ts'
import { supplies, burrows, type Burrow } from './landmarks.ts'
import { weapons, type Weapon } from './arms.ts'
import type { Survival } from './cycle.ts'
import type { Player } from './player.ts'
import type { Person } from './people/patrol.ts'
import type { field } from './field.ts'

interface Action {
  label: string
  run: () => void
}
export function interaction(
  world: Awaited<ReturnType<typeof createWorld>>,
  j: Journey,
  life: Survival,
  journal: ReturnType<typeof field>,
  save: () => void,
  message: (line: string, ms?: number) => void,
  pickup: (kind: 'flask' | 'clasp') => void,
  offer: (b: Burrow) => void,
  send?: (a: Command) => void,
) {
  function nearest(p: Player, reach = talkRange) {
    let best = reach,
      found: Person | undefined
    for (const person of world.company.people.values()) {
      if (person.traveller || person.hp <= 0 || person.footing.down) continue
      const x = person.x - p.x,
        z = person.z - p.z,
        y = person.y - p.y
      const d = Math.hypot(x, y, z)
      if (d >= best || d < 0.01 || (person.local && d > talkRange)) continue
      if (d > 1.6 && (x * Math.sin(p.yaw) + z * Math.cos(p.yaw)) / d < 0.31) continue
      if (
        world.works.trace({ x: p.x, y: p.y + talkHeight, z: p.z }, { x: x / d, y: y / d, z: z / d }, d) <
        d - 0.18
      )
        continue
      if (opposes(j, person) && person.post.id !== 'prefect' && !has(j, 'voice')) continue
      best = d
      found = person
    }
    return found
  }
  function nearby(p: Player): Action | undefined {
    const desk = launch()
    if (
      !released(j) &&
      !world.works.ruinedDais(burrows[2]) &&
      Math.hypot(p.x - desk.x, p.z - desk.z) < 3.5 &&
      p.y < 5
    )
      return { label: 'Inspect family reserve', run: journal.reserve }
    const item = world.lockers.contact(p, j)
    if (item)
      return {
        label: 'Recover ' + supplies[item.id],
        run: () => {
          if (send) return send({ kind: 'take', id: rackId(item) })
          if (!award(j, item.id)) return
          pickup('clasp')
          let hint = ''
          if (item.id === 'stillsuit') {
            life.stillsuit = true
            hint = '  ·  Water recovery active'
          }
          if (item.id === 'handbook') hint = '  ·  Sandwalk learned  ·  Hold X'
          if (item.id === 'shield') hint = '  ·  Press H away from deep sand'
          if (Object.hasOwn(weapons, item.id)) {
            draw(j, item.id as Weapon)
            hint = '  ·  Click to attack  ·  0 to holster'
          }
          save()
          message(supplies[item.id] + hint, 3500)
        },
      }
    for (const b of burrows) {
      if (b.vault || has(j, 'memory') || world.works.ruinedDais(b)) continue
      const a = wellPoint(b)
      if (Math.hypot(p.x - a.x, p.z - a.z, p.y - b.level) < 4.18)
        return { label: 'Approach the water keeper', run: () => offer(b) }
    }
    const person = nearest(p)
    if (person)
      return {
        label:
          (!opposes(j, person) || person.post.id === 'prefect' ? 'Talk to ' : 'Command ') + person.label,
        run: () => journal.talk(person),
      }
    if (has(j, 'extractor') && life.water < 0.995)
      for (const person of world.company.people.values()) {
        if (
          person.traveller ||
          person.hp > 0 ||
          person.local ||
          Math.hypot(person.x - p.x, person.y - p.y, person.z - p.z) > 2.7
        )
          continue
        const key = 'draw/' + person.post.id
        if (j.marks.includes(key)) continue
        return {
          label: 'Reclaim water',
          run: () => {
            if (send) return send({ kind: 'extract', id: person.post.id })
            if (!award(j, key)) return
            pickup('flask')
            life.water = Math.min(1, life.water + recovered)
            message('Water reclaimed')
            save()
          },
        }
      }
  }
  return { nearby, nearest }
}
