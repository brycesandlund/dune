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
  // Each moving band keeps its own severity as it crosses the entire map.
  // Use the crest height to carry that signal to every material. Values
  // above 900 are reserved for the permanent cross-axis southern belt.
  const band = Math.round((front + stormSpeed * time) / spacing)
  const roll =
    cellSeed(seed ^ 0x762bd, band, preview === undefined ? 41 : Math.round(preview)) / 2147483648
  return { front, width: 1320, height: 720 + roll * 165 }
}

// Only the listener and their clothing use local conditions. Shaders get
// the same front over the whole landscape, even as the listener crosses it.
export function stormExposure(
  { front, width, height = 720 }: ReturnType<typeof stormAt>,
  z: number,
  x = 0,
) {
  const depth = (height > 900 ? latitude(x, z) : z) - front
  const distance = Math.max(-depth, depth - width, 0)
  const wind = smooth(clamp(1 - distance / 260))
  const rumble =
    smooth(clamp(1 - distance / (depth < 0 ? 2500 : 540))) * (1 - 0.54 * smooth(clamp(depth / width)))
  // Keep wind normalized for triggering encounters, use force for the
  // pressure on aircraft and the sound that carries ahead of the wall.
  const force = height > 900 ? 1 : 1 + 0.26 * clamp((height - 720) / 165, -1, 1)
  return { wind, rumble, force }
}

// World time drives a slowly changing background and intermittent dust surges.
// The envelope vanishes at both ends of each window, including on reconnect.
export function weatherAt(seed: number, seconds: number) {
  const band = Math.floor(seconds / 240)
  const at = seconds - band * 240
  const roll = (key: number) => (cellSeed(seed, band, key) >>> 0) / 4294967296
  const start = 8 + roll(470) * 58
  const duration = 88 + roll(471) * 72
  const phase = clamp((at - start) / duration)
  const peak = roll(472) < 0.14 ? 0 : 0.34 + 0.43 * roll(473)
  const angle = seconds * 0.025 + (seed % 61)
  const background = 0.182 + 0.037 * Math.sin(angle)
  const dust =
    background +
    peak * smooth(Math.min(1, phase * 3, (1 - phase) * 3)) * (0.94 + 0.06 * Math.cos(at * 0.13))

  // Speed up as the dust arrives, with lulls on either side. The second
  // curve spreads the same travel over the entire band. Their difference
  // and its derivative vanish at the boundaries, so even a late joiner
  // can recover the exact drift without replaying the weather history.
  const window = at / 240
  const surge = 0.59 * peak
  const drift =
    seconds +
    4.8 * (Math.cos(seed % 61) - Math.cos(angle)) +
    surge * duration * (smooth(phase) - smooth(window))
  const wind =
    1 +
    0.12 * Math.sin(angle) +
    6 * surge * (phase * (1 - phase) - (duration / 240) * window * (1 - window))
  return { dust, wind, drift }
}

export function dustWeather(seed: number, seconds: number) {
  return weatherAt(seed, seconds).dust
}
