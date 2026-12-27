import { ammunition, isGun, magazine, type Ammo } from './stores.ts'
import { slots, weapons } from './arms.ts'
import {
  draw,
  has,
  inHand,
  ownsHandItem,
  type HandItem,
  type HandTool,
  type Journey,
} from './journey.ts'
import { supplies } from './landmarks.ts'
import { equipment, labels, type Equipment } from './sites.ts'
import { BEACON_SECONDS } from './online/protocol.ts'

export type Choice = { id: HandItem; label: string; use: string }

// One order for the host, prediction and the read-only inventory. There is
// no empty slot. An unarmed traveller simply has nothing to cycle through.
const order: HandItem[] = [
  ...slots,
  'extractor',
  'hooks',
  'thumper',
  'scope',
  'beacon',
  'seeker',
  'burner',
]
export function isHandItem(value: unknown): value is HandItem {
  return order.some((id) => id === value)
}
export function itemName(id: HandItem) {
  if (id === 'scope' || id === 'thumper') return labels[id]
  if (id === 'hooks') return 'Maker hooks'
  return supplies[id]
}
// A first tool goes straight into the hand. Mention cycling only when
// another item is actually in use.
export function toolHint(id: HandTool, held?: HandItem) {
  const switchFirst = held && held !== id ? '  ·  Q to cycle' : ''
  const action = {
    scope: 'Click to look',
    thumper: 'Click to tune',
    burner: 'Click to plant',
    seeker: 'Click to launch   ·   E to recall',
    beacon: 'Click to signal travellers',
    extractor: 'E beside a fallen person or animal',
  }[id]
  return switchFirst + '  ·  ' + action
}
function usage(id: HandItem, j: Journey) {
  if (isGun(id)) {
    const { loaded, spare } = ammunition(j.ammo, id)
    return loaded + '/' + magazine(id).size + '  ·  ' + spare + ' spare  ·  ' + weapons[id].range + ' m'
  }
  switch (id) {
    case 'extractor':
      return 'Use beside a body'
    case 'hooks':
      return has(j, 'ride') ? 'Jump, then cast' : 'Learn to ride first'
    case 'thumper':
      return 'Tune, then plant'
    case 'scope':
      return 'Look  ·  2× / 4× / 8×'
    case 'beacon':
      return 'Signal here  ·  ' + BEACON_SECONDS + ' s  ·  Use again to cancel'
    case 'seeker':
      return 'Remote dart  ·  160 m link  ·  40 s'
    case 'burner':
      return 'Plant  ·  12 s fuse'
    default:
      return 'Slice / stab  ·  ' + weapons[id].range + ' m'
  }
}
// Terrain-only diagnostics have no party or campaign host.
const available = (id: HandItem, shared: boolean) =>
  shared || (id !== 'burner' && id !== 'beacon' && id !== 'seeker')
export function loadout(j: Journey, kit: Equipment, shared = true): Choice[] {
  return order
    .filter((id) => available(id, shared) && ownsHandItem(j, id, kit))
    .map((id) => ({ id, label: itemName(id), use: usage(id, j) }))
}
// Used every frame by the touch HUD. Skip building labels and ammunition strings.
export function canCycle(j: Journey, kit: Equipment, shared: boolean) {
  const active = inHand(j)
  return order.some((id) => id !== active && available(id, shared) && ownsHandItem(j, id, kit))
}
export function cycle(j: Journey, kit: Equipment, shared = true) {
  const items = loadout(j, kit, shared)
  const active = inHand(j)
  const next = items.findIndex((x) => x.id === active) + 1
  const chosen = items[next] ?? items[0]
  draw(j, chosen?.id, kit)
  return chosen
}
export function ensureActive(j: Journey, kit: Equipment, shared = true) {
  const id = inHand(j)
  if (!id || !ownsHandItem(j, id, kit) || !available(id, shared)) cycle(j, kit, shared)
}

// Only the current grip can be discarded. Include the expected item with
// a drop so a delayed command can't discard its successor.
export function discard(j: Journey, found: string[], id: HandItem, shared = true) {
  const kit = equipment(found)
  if (id !== inHand(j) || !ownsHandItem(j, id, kit)) return false
  const next = cycle(j, kit, shared)
  if (id === 'hooks') j.hookPair = false
  else if (id === 'scope' || id === 'thumper') {
    for (let i = found.length - 1; i >= 0; i--) if (found[i].startsWith(id + ':')) found.splice(i, 1)
  } else j.marks.splice(j.marks.indexOf(id), 1)
  if (isGun(id) && j.ammo) delete j.ammo[id]
  if (next?.id === id) draw(j)
  return true
}
export function pickUpDrop(j: Journey, found: string[], id: HandItem, ammo?: Ammo) {
  if (ownsHandItem(j, id, equipment(found))) return false
  if (id === 'hooks') j.hookPair = true
  else if (id === 'scope' || id === 'thumper') found.push(id + ':carried')
  else j.marks.push(id)
  if (isGun(id) && ammo) (j.ammo ??= {})[id] = { ...ammo }
  draw(j, id, equipment(found))
  return true
}
export function passiveKit(j: Journey, kit: Equipment) {
  const names: string[] = []
  if (has(j, 'stillsuit')) names.push(supplies.stillsuit)
  if (kit.thermometer) names.push('Thermometer')
  for (const k of ['chronometer', 'paracompass', 'hydration'] as const) if (kit[k]) names.push(labels[k])
  if (has(j, 'handbook')) names.push(supplies.handbook)
  if (has(j, 'notes')) names.push(supplies.notes)
  return names
}
export function switchable(p: { mounted: boolean; free: boolean; footing: { down: boolean } }) {
  return !p.mounted && !p.free && !p.footing.down
}
