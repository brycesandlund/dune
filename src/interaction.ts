import type { createWorld } from './world.ts'
import { has, award, type Journey, launch, released, recovered, well as wellPoint } from './journey.ts'
import { supplies, burrows } from './landmarks.ts'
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
) {
  function nearest(p: Player, reach = 3.25) {
    let best = reach,
      found: Person | undefined
    for (const person of world.company.people.values()) {
      if (person.hp <= 0 || person.footing.down) continue
      const x = person.x - p.x,
        z = person.z - p.z,
        y = person.y - p.y
      const d = Math.hypot(x, y, z)
      if (d >= best || d < 0.01 || (person.local && d > 3.25)) continue
      if (d > 1.6 && (x * Math.sin(p.yaw) + z * Math.cos(p.yaw)) / d < 0.31) continue
      if (
        world.works.trace({ x: p.x, y: p.y + 1.26, z: p.z }, { x: x / d, y: y / d, z: z / d }, d) <
        d - 0.18
      )
        continue
      if (!person.local && !has(j, 'voice')) continue
      best = d
      found = person
    }
    return found
  }
  function nearby(p: Player): Action | undefined {
    const desk = launch()
    if (!released(j) && Math.hypot(p.x - desk.x, p.z - desk.z) < 3.5 && p.y < 5)
      return { label: 'Inspect family reserve', run: journal.reserve }
    const item = world.lockers.contact(p, j)
    if (item)
      return {
        label: 'Recover ' + supplies[item.id],
        run: () => {
          if (!award(j, item.id)) return
          pickup('clasp')
          let hint = ''
          if (item.id === 'stillsuit') {
            life.stillsuit = true
            hint = '  ·  Water recovery active'
          }
          if (item.id === 'handbook') hint = '  ·  Sandwalk learned  ·  Hold C'
          if (item.id === 'shield') hint = '  ·  Press H away from deep sand'
          if (Object.hasOwn(weapons, item.id)) {
            j.equipped = item.id as Weapon
            hint = '  ·  Click to attack  ·  0 to holster'
          }
          save()
          message(supplies[item.id] + hint, 3500)
        },
      }
    const person = nearest(p)
    if (person)
      return {
        label: (person.local ? 'Talk to ' : 'Command ') + person.label,
        run: () => journal.talk(person),
      }
    if (has(j, 'extractor') && life.water < 0.995)
      for (const person of world.company.people.values()) {
        if (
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
            if (!award(j, key)) return
            pickup('flask')
            life.water = Math.min(1, life.water + recovered)
            message('Water reclaimed')
            save()
          },
        }
      }
    for (const b of burrows)
      if (!b.vault) {
        const a = wellPoint(b)
        if (Math.hypot(p.x - a.x, p.z - a.z, p.y - b.level) < 3.85 && !has(j, 'memory'))
          return {
            label: has(j, 'voice') ? 'Drink the water of life' : 'Drink the water of life  ·  Poison',
            run: () => {
              if (!has(j, 'voice')) j.defeat = 'water of life'
              else {
                award(j, 'memory')
                pickup('flask')
                message('Ancestral memory  ·  Press Enter to listen', 5400)
                save()
              }
            },
          }
      }
  }
  return { nearby, nearest }
}
