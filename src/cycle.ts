import { inSouth, south } from './campaign/atlas.ts'
import { cellSeed, clamp, smooth, mix } from './geography.ts'

// One rotation per 18 minutes of active play. Hours on the dial are 24 equal
// divisions of a local day, independent of the length of an Earth hour.
export const DAY = 18 * 60
export const START = DAY / 4
export function openingTime(seed: number) {
  // A shared morning between 06:00 and 09:00. Even the last start
  // leaves at least nine hours of daylight before the first night.
  return START + ((cellSeed(seed, 963, 47) >>> 0) / 4294967296) * ((3 * DAY) / 24)
}
const tau = Math.PI * 2
const latitude = ((23 + 26 / 60) * Math.PI) / 180
const s = Math.sin(latitude),
  c = Math.cos(latitude)
export type Direction = { x: number; y: number; z: number }
export const west = { x: -0.18, y: 0, z: Math.sqrt(1 - 0.18 ** 2) }
const noon = { x: -west.z * s, y: c, z: west.x * s }
export const pole = { x: west.z * c, y: s, z: -west.x * c }
function orbit(angle: number, declination = 0): Direction {
  const a = Math.sin(angle) * Math.cos(declination)
  const b = Math.cos(angle) * Math.cos(declination)
  const d = Math.sin(declination)
  return {
    x: west.x * a + noon.x * b + pole.x * d,
    y: noon.y * b + pole.y * d,
    z: west.z * a + noon.z * b + pole.z * d,
  }
}
const sunrise = DAY / 4,
  sunset = (3 * DAY) / 4

// The first sunrise belongs to Day 1. The count changes with the
// sun crossing the horizon, not at midnight or on a client reconnect.
export const dayAtDawn = (seconds: number) => 1 + Math.floor((seconds - sunrise) / DAY)

export function daylightAt(seconds: number) {
  const local = seconds % DAY
  return local >= sunrise && local < sunset
}

export function horizonTime(seconds: number) {
  return timeLabel(daylightAt(seconds) ? sunset : sunrise)
}

export function nextHorizon(seconds: number) {
  return (daylightAt(seconds) ? 'Sunset ' : 'Sunrise ') + horizonTime(seconds)
}

export function heavens(seconds: number, calendar: number) {
  const date = seconds / DAY + calendar
  const hourAngle = tau * (seconds / DAY - 0.5)
  const solar = orbit(hourAngle)
  // Sidereal rotation includes one additional turn per 353-day year.
  const spin = hourAngle + (tau * date) / 353
  function moon(period: number, node: number, tilt: number) {
    const longitude = (tau * date) / period + node
    const dir = orbit(spin - longitude, tilt * Math.sin(longitude))
    const phase = clamp((1 - dir.x * solar.x - dir.y * solar.y - dir.z * solar.z) / 2)
    return { dir, phase, energy: phase ** 1.45 * smooth(clamp(dir.y * 5)) }
  }
  const first = moon(25.5, 1.34, 0.143)
  const second = moon(5.7, 4.03, -0.217)
  const moonPower = first.energy + 0.52 * second.energy
  const night = smooth(clamp(-solar.y / 0.27))
  // Fade the directional source through twilight. The other moon adds fill.
  const balance = first.energy - second.energy * 0.52
  const moonKey = balance >= 0 ? first.dir : second.dir
  // Near equal brightness the two opposite shadows fill each other in.
  // Suppress the key at the handoff to avoid snapping the shadow direction.
  const contrast = smooth(clamp(Math.abs(balance) / 0.09))
  // At the exact horizon, roundoff in cos() can put either crossing on
  // either side of zero. Count sunrise as day and sunset as night.
  const sunUp = daylightAt(seconds)
  const key = sunUp ? solar : moonPower > 0 ? moonKey : noon
  const daylight = smooth(clamp(solar.y / 0.064))
  const beam = daylight + night * clamp(moonPower) * contrast
  return { solar, sunUp, first, second, key, night, moonPower, beam, spin }
}
export type Sky = ReturnType<typeof heavens>

// Temperatures are Celsius. The hottest afternoon reaches 140°F.
const LOW_AIR = -5
export const PEAK_AIR = 60

export function airTemperature(seconds: number, calendar = 0) {
  // Change the high at the 05:00 minimum, when both curves meet with
  // zero slope. The saved calendar and elapsed time reproduce it on reload.
  const hours = (seconds / DAY) * 24 - 5
  const day = Math.floor(hours / 24)
  const h = hours - day * 24
  // Nine half-degree steps from 56°C to 60°C, peaking at 14:00.
  const high = PEAK_AIR - ((cellSeed(calendar, day, 0) >>> 0) % 9) * 0.5
  const warmth = h < 9 ? smooth(h / 9) : smooth((24 - h) / 15) ** 1.4
  return mix(LOW_AIR, high, warmth)
}

export function waterRate(temperature: number, sunlight: number, speed: number, stillsuit = false) {
  const degreesAbove15 = clamp(temperature - 15, 0, PEAK_AIR - 15)
  const walking = clamp(speed / 3.05)
  const sprinting = clamp((speed - 3.05) / 3.55)
  const work = 0.53 + 0.47 * walking + 0.94 * sprinting
  // Fraction of a full reservoir lost per second. Even cool rest has a cost.
  const demand = 0.215 + 0.0095 * degreesAbove15 + 0.77 * sunlight
  // Without reclamation, respiration continues even in the cool of night.
  // Running costs more per metre than walking. A fitted suit returns the
  // extra sweat and breath, but cannot eliminate the baseline loss.
  const exposure = stillsuit ? demand : (2.22 * demand + 0.23) * (1 + 0.32 * sprinting)
  return (exposure * work) / 1800
}

// Estimate at current conditions in minutes of play, independent of the
// accelerated local clock. Avoid false precision except near exhaustion.
export function hydrationEstimate(water: number, rate: number) {
  if (rate <= 0) return 'Paused'
  const seconds = water / rate
  if (seconds < 60) return '≈' + Math.ceil(seconds) + ' sec left'
  const minutes = Math.round(seconds / 60)
  const hours = Math.floor(minutes / 60)
  if (!hours) return '≈' + minutes + ' min left'
  return '≈' + hours + 'h' + (minutes % 60 ? ' ' + (minutes % 60) + 'm' : '') + ' left'
}

export function timeLabel(seconds: number) {
  const t = Math.floor(((seconds % DAY) * 1440) / DAY)
  return [Math.floor(t / 60), t % 60].map((n) => String(n).padStart(2, '0')).join(':')
}

export function coordinates(x: number, z: number) {
  const metres = (6128000 * Math.PI) / 180
  function angle(v: number, labels: string) {
    const m = Math.round(Math.abs(v) * 600) / 10
    return (
      Math.floor(m / 60) + '° ' + (m % 60).toFixed(1).padStart(4, '0') + '′ ' + labels[v < 0 ? 1 : 0]
    )
  }
  const below = inSouth({ x, z })
  const dx = below ? x - south.x : x + 1,
    dz = below ? z - south.z : z - 101
  const north = west.z * dx - west.x * dz
  const east = -west.x * dx - west.z * dz
  return (
    angle((below ? -34.76 : 23 + 26 / 60) + north / metres, 'NS') +
    '   ' +
    angle(14.3 + east / (metres * c), 'EW')
  )
}

export class Survival {
  stillsuit = false
  time = START
  water = 1
  rate = 0
  sunlight = 0
  calendar = Math.floor(Math.random() * 353)
  get air() {
    return airTemperature(this.time, this.calendar)
  }
  get stress() {
    return smooth(clamp((0.5 - this.water) / 0.5))
  }
  get critical() {
    return smooth(clamp((0.15 - this.water) / 0.15))
  }
  get dead() {
    return this.water <= 0
  }
  get pace() {
    return mix(1, 0.66, this.critical)
  }
  sample(solar: Direction, visibility: number, speed: number) {
    this.sunlight = Math.sqrt(clamp(solar.y)) * visibility
    this.rate = waterRate(this.air, this.sunlight, speed, this.stillsuit)
  }
  advance(dt: number, jumps = 0) {
    if (this.dead) return
    this.time += dt
    this.water = Math.max(0, this.water - dt * this.rate - jumps * (this.stillsuit ? 0.00065 : 0.002))
  }
}
