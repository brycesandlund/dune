import { belt, latitude } from './campaign/atlas.ts'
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

export function stormAt(seed: number, time: number, z: number, preview?: number, x?: number) {
  const front = preview === undefined ? frontAt(seed, time, z) : preview - stormSpeed * time
  // Roaming fronts still cross the belt. The higher, fixed front
  // occupies the same place for every rider, including observers on foot.
  if (preview === undefined && x !== undefined) {
    const d = Math.abs(latitude(x, z) - belt - 660)
    if (d < 3920 && (d < 1100 || d < Math.abs(z - front - 660)))
      return { front: belt, width: 1320, height: 980 }
  }
  return { front, width: 1320, height: 720 }
}

// Only the listener and their clothing use local conditions. Shaders get
// the same front over the whole landscape, even as the listener crosses it.
export function stormExposure({ front, width, height }: ReturnType<typeof stormAt>, z: number, x = 0) {
  const depth = (height > 900 ? latitude(x, z) : z) - front
  const distance = Math.max(-depth, depth - width, 0)
  const wind = smooth(clamp(1 - distance / 260))
  const rumble =
    smooth(clamp(1 - distance / (depth < 0 ? 2500 : 540))) * (1 - 0.54 * smooth(clamp(depth / width)))
  return { wind, rumble }
}

// World time drives a slowly changing background and intermittent dust surges.
// The envelope vanishes at both ends of each window, including on reconnect.
export function dustWeather(seed: number, seconds: number) {
  const band = Math.floor(seconds / 240)
  const at = seconds - band * 240
  const roll = (key: number) => (cellSeed(seed, band, key) >>> 0) / 4294967296
  const start = 10 + roll(470) * 75
  const duration = 65 + roll(471) * 78
  const phase = clamp((at - start) / duration)
  const peak = roll(472) < 0.27 ? 0 : 0.35 + 0.47 * roll(473)
  const background = 0.12 + 0.04 * Math.sin(seconds * 0.025 + (seed % 61))
  return (
    background +
    peak * smooth(Math.min(1, phase * 3, (1 - phase) * 3)) * (0.94 + 0.06 * Math.cos(at * 0.13))
  )
}
