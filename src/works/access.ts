import { smooth, clamp } from '../geography.ts'
import type { Direction } from '../cycle.ts'
import type { Block, FieldSite, Structure } from './space.ts'
import { atBasin } from './operation.ts'

// Dimensions in the local frame of a refinery or harvester. The same
// measurements place the brass rungs, grating and playable landing.
export const towerDeck = { x: -30.8, z: 38, a: 2.65, b: 6, side: 1, top: 75.15, height: 77.15 }
export function tankDeck(x: number, y: number, z: number, r: number, height: number, side = -1) {
  const top = y + height - 0.32
  const foot = y > 0 ? towerDeck.top : y
  return { x, z: z + side * (r + 1.44), a: 2.72, b: 1.44, top, side, height: top - foot }
}
export function crawlerDeck(heavy: boolean, side: number) {
  return {
    x: heavy ? 41 : -22,
    z: 19.8 * side,
    a: 4.1,
    b: 2.85,
    top: heavy ? 23.69 : 22.77,
    side,
    height: heavy ? 23.69 : 22.77,
  }
}
export const tread = 0.36
export const firstRung = 0.28
export const rungPitch = 0.31
export const climbStride = 3 * rungPitch
export function platform(d: ReturnType<typeof tankDeck>, level = 0, part = 0): Block {
  const high = d.top + level
  return {
    x: d.x,
    z: d.z,
    a: d.a,
    b: d.b,
    low: high - tread,
    high,
    part,
    ladder: { side: d.side, height: d.height },
  }
}

export type Access = {
  site: FieldSite
  deck: Block
  side: number
  bottom: number
  // Horizontal offsets from the centre of the ladder, positive outwards.
  along: number
  out: number
}
export function ladderAt(p: Direction, sites: Iterable<Structure>): Access | undefined {
  for (const { site, boxes, reach } of sites) {
    const dx = p.x - site.x,
      dz = p.z - site.z
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue
    const x = dx * site.cos + dz * site.sin
    const z = dz * site.cos - dx * site.sin
    for (const deck of boxes) {
      if (!deck.ladder) continue
      const { side, height } = deck.ladder
      const along = x - deck.x,
        out = (z - deck.z) * side - deck.b
      if (Math.abs(along) > deck.a + 0.3 || out > 1.6 || out < -2 * deck.b - 0.25) continue
      const bottom = deck.high - height
      if (p.y < bottom - 1.1 || p.y > deck.high + 1.2) continue
      return { site, deck, side, bottom, along, out }
    }
  }
}

export function ladderPosition({ site, deck, side }: Access, out: number, along = 0) {
  return atBasin(site, deck.x + along, deck.z + side * (deck.b + out))
}

export function withinReach(a: Access, p: Direction) {
  const top = p.y >= a.deck.high - 0.08
  return (
    Math.abs(a.along) < 0.94 && (top ? a.out >= -1.85 && a.out < 0.36 : a.out >= -0.08 && a.out < 1.32)
  )
}

export function ladderYaw(grip: Access) {
  return (grip.side === 1 ? Math.PI : 0) - Math.atan2(grip.site.sin, grip.site.cos)
}

export function gripWeight(grip: Access, y: number) {
  return (
    smooth(clamp((grip.deck.high - y - 0.22) / 1.18)) *
    smooth(clamp(1 - Math.abs(grip.out - 0.64) / 0.38)) *
    smooth(clamp(1 - Math.abs(grip.along) / 0.5))
  )
}

// Hold a real rung through the loaded part of each stride, then withdraw
// and replant. Height drives the cycle in both directions and on a stop.
export function climbContact(height: number, reach: number, sign: number) {
  const phase = (height + reach - firstRung - (sign > 0 ? rungPitch : 0)) / climbStride
  const f = phase - Math.floor(phase)
  const transfer = clamp((f - 0.43) / 0.57)
  return {
    y: reach + climbStride * (smooth(transfer) - f),
    z: 0.45 - 0.134 * Math.sin(Math.PI * transfer),
  }
}
