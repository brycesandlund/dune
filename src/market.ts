import { has, type Journey } from './journey.ts'
import { labels, type Equipment } from './sites.ts'
import { maxFlasks, needsRefit } from './stores.ts'
import { supplies } from './landmarks.ts'
import type { Posting } from './people/patrol.ts'

export const purse = 100
export const salvagePay = 12
export const balance = (j: Journey) => j.solari ?? purse
export const merchant = (post: Posting) => post.role === 'artisan' && post.id.startsWith('stall/')
export const wares = {
  water: { title: 'Water flask', cost: 10, details: 'Restores 28% water when needed' },
  hydration: { title: labels.hydration, cost: 18, details: 'Track your water level' },
  paracompass: { title: labels.paracompass, cost: 24, details: 'Chart your route and rescue beacons' },
  stillsuit: { title: supplies.stillsuit, cost: 65, details: 'Reclaim moisture as you travel' },
  scope: { title: labels.scope, cost: 32, details: 'Survey the horizon at up to 8×' },
  seeker: { title: supplies.seeker, cost: 80, details: 'Pilot a dart from cover · 160 m link' },
  beacon: { title: supplies.beacon, cost: 20, details: 'Mark a meeting point for fellow travellers' },
  thumper: { title: labels.thumper, cost: 38, details: 'Call a worm on open sand' },
  extractor: { title: supplies.extractor, cost: 42, details: 'Recover water from the fallen' },
  shield: { title: supplies.shield, cost: 45, details: 'Deflect shots at the risk of drawing worms' },
  sword: { title: supplies.sword, cost: 30, details: 'Fight at close quarters' },
  maula: { title: supplies.maula, cost: 50, details: 'Sidearm with a full reserve' },
  fuel: { title: 'Harness fuel', cost: 20, details: 'Fill your suspensor tank' },
  ammo: { title: 'Ammunition', cost: 16, details: 'Refill reserves for your active gun' },
}
export type Ware = keyof typeof wares
export const isWare = (key: unknown): key is Ware => typeof key === 'string' && Object.hasOwn(wares, key)
export function unavailable(item: Ware, j: Journey, kit: Equipment) {
  switch (item) {
    case 'water':
      if ((j.flasks ?? 0) >= maxFlasks) return 'Flasks full'
      break
    case 'fuel':
      if (!has(j, 'suspensor')) return 'No harness'
      if (!needsRefit(j, 'suspensor')) return 'Tank full'
      break
    case 'ammo':
      if (!j.equipped || j.equipped === 'sword' || j.equipped === 'crysknife') return 'Draw gun'
      if (!needsRefit(j, j.equipped)) return 'Ammo full'
      break
    case 'paracompass':
    case 'hydration':
    case 'scope':
    case 'thumper':
      if (kit[item]) return 'Owned'
      break
    default:
      if (has(j, item)) return 'Owned'
  }
  if (balance(j) < wares[item].cost) return 'Short funds'
}
