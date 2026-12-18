import { cellSeed, clamp, smooth } from './geography.ts'

// A front spans X and travels towards -Z. At any point, distance along
// the wind and elapsed play time select the same storm after a reload or
// a terrain shift. Keep adjacent fronts well outside the same horizon.
export const stormSpeed = 22
const interval = 2400
const spacing = interval * stormSpeed

export function frontAt(seed: number, time: number, z: number) {
  const travel = z + stormSpeed * time
  const band = Math.round(travel / spacing)
  const offset = (cellSeed(seed ^ 0x31471, band, 31) / 2147483648) * 0.27
  return (band + offset) * spacing - stormSpeed * time
}

export function stormAt(seed: number, time: number, z: number, preview?: number) {
  const front = preview === undefined ? frontAt(seed, time, z) : preview - stormSpeed * time
  const depth = z - front
  const width = 990
  const distance = Math.max(-depth, depth - width, 0)
  const wind = smooth(clamp(1 - distance / 260))
  const strength = 1 - smooth(clamp((distance - 1250) / 1100))
  return { front, width, wind, strength, depth }
}
