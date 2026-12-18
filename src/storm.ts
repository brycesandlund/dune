import { cellSeed, clamp, smooth } from './geography.ts'

// A front spans X and travels towards -Z. At any point, distance along
// the wind and elapsed play time select the same storm after a reload or
// a terrain shift. Keep adjacent fronts well outside the same horizon.
export const stormSpeed = 22
export const stormLead = 64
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
  return { front, width: 1320, height: 720 }
}

// Only the listener and their clothing use local conditions. Shaders get
// the same front over the whole landscape, even as the listener crosses it.
export function stormExposure({ front, width }: ReturnType<typeof stormAt>, z: number) {
  const depth = z - front
  const distance = Math.max(-depth, depth - width, 0)
  const wind = smooth(clamp(1 - distance / 260))
  const rumble =
    smooth(clamp(1 - distance / (depth < 0 ? 2500 : 540))) * (1 - 0.54 * smooth(clamp(depth / width)))
  return { wind, rumble }
}
