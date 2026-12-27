import type { Quarry } from './campaign/fieldLife.ts'
import type { Drop } from './drops.ts'
import { draw, has, inHand, ownsHandItem, type HandItem, type Journey } from './journey.ts'
import { supplies } from './landmarks.ts'
import { isHandItem, itemName, loadout, pickUpDrop } from './loadout.ts'
import type { Person } from './people/patrol.ts'
import { equipment, labels, type Equipment } from './sites.ts'
import { isGun, maxFlasks, type Ammo } from './stores.ts'

const wearables = ['shield', 'stillsuit', 'suspensor', 'handbook', 'notes'] as const
const devices = ['thermometer', 'chronometer', 'paracompass', 'hydration'] as const
type Cargo = HandItem | (typeof wearables)[number] | (typeof devices)[number] | 'flask'
export type Loot = { item: Cargo; ammo?: Ammo; fuel?: number }

// Only physical possessions change hands. Leave discoveries, money, training
// and world history intact. The active item goes first for a bare-handed rescuer.
export function emptyPack(j: Journey, found: string[]): Loot[] {
  const active = inHand(j)
  const kit = equipment(found)
  const contents: Loot[] = loadout(j, kit).map(({ id }) =>
    isGun(id) ? { item: id, ammo: j.ammo?.[id] } : { item: id },
  )
  const first = contents.findIndex((entry) => entry.item === active)
  if (first > 0) contents.unshift(...contents.splice(first, 1))
  for (const item of wearables) {
    if (!has(j, item)) continue
    if (item === 'handbook' && !j.marks.includes('step')) j.marks.push('step')
    contents.push(item === 'suspensor' ? { item, fuel: j.fuel ?? 1 } : { item })
  }
  for (const item of devices) if (kit[item]) contents.push({ item })
  for (let n = j.flasks ?? 0; n > 0; n--) contents.push({ item: 'flask' })
  const taken = new Set<string>(contents.map((q) => q.item))
  j.marks = j.marks.filter((mark) => !taken.has(mark))
  // The host tracks exhausted racks separately in the world's spent ledger.
  found.length = 0
  j.ammo = undefined
  j.fuel = undefined
  j.flasks = 0
  j.shield = false
  if (taken.has('hooks')) j.hookPair = false
  draw(j)
  return contents
}

// Person posts include a fallback weapon even for unarmed townspeople.
// The larger crowd simulation has rank-and-file formations and deck crews.
export function spoils(who: Person | Quarry): Loot[] {
  if ('post' in who) return who.disarmed ? [] : [{ item: who.post.weapon }]
  if (who.kind !== 'human' || !who.team) return []
  if (who.id.startsWith('raid/') && who.id.endsWith('/0')) return [{ item: 'cutter' }]
  if (who.id.startsWith('lance/')) return [{ item: 'lasgun' }]
  if (who.id.startsWith('deck/')) return [{ item: 'maula' }]
  return [{ item: who.team === 'tribes' ? 'crysknife' : 'sword' }]
}

function available(j: Journey, kit: Equipment, item: Cargo) {
  if (isHandItem(item)) return !ownsHandItem(j, item, kit)
  switch (item) {
    case 'flask':
      return (j.flasks ?? 0) < maxFlasks
    case 'thermometer':
    case 'hydration':
    case 'paracompass':
    case 'chronometer':
      return !kit[item]
    default:
      return !has(j, item)
  }
}
export function canTake(j: Journey, kit: Equipment, drop: Drop) {
  return drop.item === 'pack'
    ? drop.contents.some((q) => available(j, kit, q.item))
    : available(j, kit, drop.item)
}

function label(item: Cargo) {
  if (isHandItem(item)) return itemName(item)
  if (item === 'thermometer') return 'Thermometer'
  if (item === 'flask') return 'Water flask'
  if (item === 'hydration' || item === 'paracompass' || item === 'chronometer') return labels[item]
  return supplies[item]
}
function summary(items: Loot[]) {
  return label(items[0].item) + (items.length > 1 ? ' + ' + (items.length - 1) + ' more' : '')
}
export function pickupPrompt(j: Journey, kit: Equipment, drop: Drop) {
  if (drop.item !== 'pack') return 'Pick up ' + itemName(drop.item)
  let free = maxFlasks - (j.flasks ?? 0)
  const items = drop.contents.filter((q) =>
    q.item === 'flask' ? free-- > 0 : available(j, kit, q.item),
  )
  return items.length ? 'Loot ' + summary(items) : 'Pack'
}

// Re-evaluate capacity on the host at pickup time. Two travellers can
// take different subsets of the same pack without copying its contents.
export function collectDrop(j: Journey, found: string[], drop: Drop) {
  if (drop.item !== 'pack') {
    if (!pickUpDrop(j, found, drop.item, drop.ammo)) return
    return { empty: true, label: itemName(drop.item) }
  }
  let grip = inHand(j)
  const taken: Loot[] = []
  drop.contents = drop.contents.filter((q) => {
    const { item } = q
    if (!available(j, equipment(found), item)) return true
    if (isHandItem(item)) {
      if (!pickUpDrop(j, found, item, q.ammo)) return true
      grip ??= item
    } else if (item === 'flask') j.flasks = (j.flasks ?? 0) + 1
    else if (item === 'thermometer') found.push('thermometer')
    else if (item === 'hydration' || item === 'paracompass' || item === 'chronometer')
      found.push(item + ':carried')
    else {
      j.marks.push(item)
      if (item === 'suspensor') j.fuel = q.fuel ?? 1
    }
    taken.push(q)
    return false
  })
  if (!taken.length) return
  draw(j, grip, equipment(found))
  return { empty: !drop.contents.length, label: summary(taken) }
}
