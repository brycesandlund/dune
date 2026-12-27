import { remainsName, yields } from './campaign/fieldLife.ts'
import { merchant } from './market.ts'
import { opposes } from './campaign/house.ts'
import { talkHeight, talkRange } from './people/lessons.ts'
import { fillAtWell, maxFlasks, refit, refitId, needsRefit } from './stores.ts'
import { rackId, type Action as Command } from './online/protocol.ts'
import type { createWorld } from './world.ts'
import {
  has,
  award,
  draw,
  inHand,
  type Journey,
  launch,
  released,
  recovered,
  well as wellPoint,
} from './journey.ts'
import { drinkingWater, fountain, supplies, burrows, type Burrow } from './landmarks.ts'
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
  function siphon(p: Player): Action | undefined {
    if (!has(j, 'extractor') || life.water >= 0.995) return
    let best = 2.7,
      action: Action | undefined
    const consider = (
      id: string,
      at: { x: number; y: number; z: number },
      label: string,
      value: number,
      claim: () => boolean,
    ) => {
      const dx = at.x - p.x,
        dy = at.y - p.y,
        dz = at.z - p.z
      const d = Math.hypot(dx, dy, dz)
      if (d > best) return
      if (
        d > 0 &&
        world.works.trace(
          { x: p.x, y: p.y + talkHeight, z: p.z },
          { x: dx / d, y: dy / d, z: dz / d },
          d,
        ) <
          d - 0.16
      )
        return
      best = d
      const gain = Number((Math.min(value, 1 - life.water) * 100).toFixed(1))
      action = {
        label: 'Siphon ' + label + '  ·  +' + gain + '% water',
        run: () => {
          if (send) return send({ kind: 'extract', id })
          if (!claim()) return
          pickup('flask')
          life.water = Math.min(1, life.water + value)
          message('Water reclaimed  ·  +' + gain + '%')
          save()
        },
      }
    }
    for (const person of world.company.people.values()) {
      if (person.traveller || person.hp > 0) continue
      const id = person.post.id,
        key = 'draw/' + id
      if (!j.marks.includes(key)) consider(id, person, person.label, recovered, () => award(j, key))
    }
    for (const body of Object.values(world.fieldLife.state.bodies)) {
      const at = world.fieldLife.remains(body.id)
      if (at)
        consider(body.id, at, remainsName[at.kind], yields[at.kind], () => {
          if (body.drained) return false
          body.drained = true
          return true
        })
    }
    return action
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
        label: has(j, item.id)
          ? item.id === 'suspensor'
            ? 'Refuel harness'
            : 'Restock ' + supplies[item.id]
          : 'Recover ' + supplies[item.id],
        run: () => {
          if (send) return send({ kind: 'take', id: rackId(item) })
          if (has(j, item.id)) {
            if (!needsRefit(j, item.id)) return
            refit(j, item.id)
            world.lockers.spent.add(refitId(rackId(item)))
            pickup('clasp')
            save()
            message(item.id === 'suspensor' ? 'Harness refueled' : 'Reserve full')
            return
          }
          if (!award(j, item.id)) return
          world.lockers.spent.add(rackId(item))
          pickup('clasp')
          let hint = ''
          if (item.id === 'stillsuit') {
            life.stillsuit = true
            hint = '  ·  Water recovery active'
          }
          if (item.id === 'notes') hint = '  ·  N to read'
          if (item.id === 'handbook') hint = '  ·  Sandwalk learned  ·  X to toggle'
          if (item.id === 'extractor') {
            draw(j, 'extractor')
            hint = '  ·  E beside a fallen person or animal'
          }
          if (item.id === 'shield') hint = '  ·  Press H away from deep sand'
          if (Object.hasOwn(weapons, item.id)) {
            hint = '  ·  Click to attack' + (inHand(j) ? '  ·  Q for next item' : '')
            draw(j, item.id as Weapon)
          }
          save()
          message(supplies[item.id] + hint, 3500)
        },
      }
    for (const b of burrows) {
      if (
        (life.water < 0.995 || (j.flasks ?? 0) < maxFlasks) &&
        drinkingWater(p, b) &&
        !world.works.ruinedSection(b, fountain.section)
      )
        return {
          label: 'Drink and fill all flasks',
          run: () => {
            if (send) return send({ kind: 'refill' })
            fillAtWell(j, life)
            pickup('flask')
            save()
            message('Water and flasks full')
          },
        }
      if (b.vault || has(j, 'memory') || world.works.ruinedDais(b)) continue
      const a = wellPoint(b)
      if (Math.hypot(p.x - a.x, p.z - a.z, p.y - b.level) < 4.18)
        return { label: 'Approach the water keeper', run: () => offer(b) }
    }
    const reclaim = siphon(p)
    if (reclaim) return reclaim
    const person = nearest(p)
    if (person)
      return {
        label:
          send && merchant(person.post) && !opposes(j, person)
            ? 'Trade at Arrakeen market'
            : (!opposes(j, person) || person.post.id === 'prefect' ? 'Talk to ' : 'Command ') +
              person.label,
        run: () => journal.talk(person),
      }
  }
  return { nearby, nearest, siphon }
}
