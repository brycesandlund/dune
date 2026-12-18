import { clamp, smooth } from './geography.ts'
import type { WormView } from './worm.ts'

export interface Listener {
  position: { x: number; y: number; z: number }
  rotation: { x: number; y: number }
}

// Local right, forward and up use Babylon's left-handed camera convention.
// A buried head radiates from the sand above it. As the jaw rises, the
// acoustic centre follows it up. Inside the mouth the sound surrounds us.
export function wormSource(view: WormView, listener: Listener, engulfed = 0) {
  // Once inside, the camera travels down the throat. The lip behind
  // the listener is no longer a good point source for the enclosing roar.
  if (engulfed > 0) return { distance: 0, pan: 0, gain: 1, cutoff: 16080, doppler: 1 }
  const {
    position,
    rotation: { x: pitch, y: yaw },
  } = listener
  const x = view.x - position.x
  const y = Math.max(view.height, view.y) - position.y
  const z = view.z - position.z
  // A vertical strike is anchored to one patch of sand for its whole
  // ascent. Keep that bearing but attenuate through the remaining depth.
  const surface = Math.hypot(x, y, z)
  const depth = view.radial ? Math.max(0, -view.elapsed) * view.speed : 0
  const distance = Math.hypot(surface, depth)
  const span = Math.max(surface, 0.85 * view.r)
  const right = (x * Math.cos(yaw) - z * Math.sin(yaw)) / span
  const forward = x * Math.sin(yaw) + z * Math.cos(yaw)
  const facing = (forward * Math.cos(pitch) - y * Math.sin(pitch)) / span
  const away = clamp(0.5 * (surface / span - facing))
  const pan = right * (0.79 - 0.16 * clamp(view.r / span))
  // Large sources carry farther. The stereo panner folds both channels
  // towards one ear at the sides, so compensate for the summed bass.
  const range = distance / (26 + 0.57 * view.r)
  const carry = (1 + range ** 1.65) ** -0.43
  const gain = (carry * (1 - 0.68 * away)) / Math.sqrt(1 + Math.abs(pan))
  const cutoff = 410 + (15670 * (1 - away) ** 2) / (1 + 0.76 * range ** 1.35)
  // Only airborne sounds bend in pitch on a pass. Average the radial
  // velocity across the wide mouth to avoid a pitch jump at the centre.
  const closing = view.radial
    ? 0
    : (-view.speed * (x * view.dx + z * view.dz)) / Math.hypot(distance, view.r)
  const doppler = 343 / (343 - closing)
  return { distance, pan, gain, cutoff, doppler }
}

// Timed against simulation time so the pulse, rupture and impact stay
// together through pauses. A pressure wave has a sharp attack and a
// softer second arrival from surrounding dunes.
function boom(phase: number) {
  const t = phase - Math.floor(phase)
  const echo = Math.max(0, t - 0.23)
  return (
    (1 - Math.exp(-130 * t)) * Math.exp(-9 * t) +
    0.38 * (1 - Math.exp(-85 * echo)) * Math.exp(-13 * echo)
  )
}

export function wormSound(
  view: WormView | undefined,
  warning: number,
  engulfed: number,
  clock: number,
  range = view?.range ?? 900,
) {
  const age = view?.age ?? clock
  const mass = clamp(((view?.r ?? 19) - 9) / 66)
  const lift = view?.lift ?? 0
  const burrow = view?.radial ?? false
  const radius = view?.r ?? 0
  // The solid angle of the mouth changes fastest right at the end.
  // Keep building through the last radius, even on a near miss.
  const approach = (radius + 14) / Math.hypot(range, radius + 14)
  const close = approach * approach
  const t = age * (1 - 0.32 * mass)
  const beat = 0.245 * t + 0.077 * Math.sin(t * 1.29) + 0.121 * Math.sin(0.36 * t)
  const surge = boom(beat)
  // A much slower, falling resonance after the shock. Vary the descent
  // and strength with each wave, leaving space between the rolls.
  const cycle = beat - Math.floor(beat)
  const roll =
    (1 - Math.exp(-33 * cycle)) *
    Math.exp(-3.65 * cycle) *
    (0.94 + 0.22 * Math.sin(1.81 * t) + 0.14 * Math.sin(4.3 * t))
  const undertone = (43 - 14 * mass) * (1 + 1.12 * Math.exp(-6 * cycle) + 0.027 * Math.cos(11.3 * t))
  const fractures = boom(0.82 * t + 0.085 * Math.cos(t * 2.3))
  const pulse = 0.5 + 0.5 * Math.sin(3.4 * t + 0.87 * Math.sin(t * 1.6))
  const fade = 1 - smooth(clamp((engulfed - 0.27) / (burrow ? 2 : 1.05)))
  const crush = view ? fade * (1 - Math.exp(-engulfed * 36)) * Math.exp(-engulfed * 2.1) : 0
  const treble = 1 - smooth(clamp(engulfed / (burrow ? 1.05 : 0.61)))
  const crack = (view?.impact ?? 0) * treble * (burrow ? 1 : 0.29)
  const rolling = burrow ? 0.58 + 0.42 * smooth(clamp(1 + (view?.elapsed ?? 0) / 8)) : 1
  const volume = view
    ? fade * view.fade * rolling * (0.14 + 0.09 * mass + 0.57 * approach + 0.2 * close)
    : 0
  const windGain = view && engulfed > 0 ? 0 : 1 - 0.86 * smooth(clamp(volume / 0.47))
  // Before a creature has a location, pressure is a quiet vibration of
  // the bed alone. No calls or impacts until the actual encounter.
  const bed = view ? 0 : warning * 0.095 * fade
  const under = volume * (burrow ? 1 : 0)
  const rock = volume * (0.58 + surge * 0.81 + fractures * 0.49 + pulse ** 4 * 0.31)
  // Long calls over the uninterrupted rumble. Shorten the intervals
  // during the charge, independently of where the listener is looking.
  const lead = Math.max(0, -(view?.elapsed ?? 0))
  const phrase = 2 * Math.PI * (0.108 * t + 1.38 / (1 + lead / 3) - 0.43) + 0.34 * Math.sin(t * 0.73)
  const moan = 0.5 + 0.5 * Math.cos(phrase)
  const swell = moan ** 6 * volume * (1 - 0.71 * approach)
  const roar = volume * lift
  const grit = 0.84 + 0.16 * Math.sin(53 * age + 2.4 * Math.cos(15 * age))
  // Detuned fundamentals, then octave and third harmonic for speakers
  // that cannot reproduce the deepest note. Let bass outlast the hiss.
  const pitch = (1 - 0.23 * mass) * (0.96 + 0.09 * pulse + 0.21 * crack + 0.12 * surge - 0.08 * lift)
  const sub =
    (34 - 11 * mass) * (1 + 0.12 * surge + 0.19 * crack + 0.33 * crush + 0.026 * Math.sin(age * 3.3))
  const pressure = volume * (0.87 + 0.26 * mass + 0.16 * pulse) + 0.44 * crack + 0.62 * crush
  // Fast ripples in the bow wave resolve into separate, irregular
  // impacts. The air rush overtakes the low pulse just before contact.
  const churn = 0.5 + 0.5 * Math.sin(t * 27 + 2.3 * Math.sin(t * 4.6) + 9 * approach)
  const blast = treble * close * roar * (0.56 + 0.81 * churn)
  const air = treble * (0.24 * volume + 0.32 * roar + 0.42 * under * lift + 0.98 * swell)
  // Successive ridges break in pairs. Keep a hint of the rhythm in
  // the distance, then let it cut through the air noise at the lip.
  const ridge = 14.3 * t + 0.82 * Math.sin(4 * t) + 1.1 * Math.sin(1.2 * t)
  const clatter = (0.5 + 0.5 * Math.sin(ridge)) ** 5 + 0.61 * (0.5 + 0.5 * Math.sin(ridge - 2.05)) ** 6
  const gravel = volume * treble * clatter * (0.25 + 0.8 * approach + 2.4 * lift)
  // The two shoulders shed material at different times. Bring them
  // around the listener as the moving front fills the field of view.
  const spread = view ? radius / Math.hypot(radius, range) : 0
  const flanks = volume * treble * (0.24 + 0.68 * approach + 0.58 * lift + 0.42 * roll) + 2.35 * blast
  const noise = [
    rock * 2.54 + 1.6 * volume * roll + crush * 2.65 + 1.36 * crack,
    volume * 1.16 + rock * 1.15 + roar * 0.82 + 1.25 * crack + 1.8 * blast,
    grit * (air + 0.95 * crack + rock * 0.24 * treble + 1.55 * blast) + 0.68 * gravel,
    grit * (0.19 * air + 0.19 * crack + 0.65 * blast),
    3.03 * pressure + rock * 0.96 + bed * 4,
    treble * (1.44 * rock + 1.62 * fractures * approach * volume + 0.52 * crack + 5.6 * swell) +
      2.4 * blast,
    treble * (0.046 * roar + 0.053 * under + 0.14 * volume * close * fractures) + 0.34 * blast,
    swell * 6.1 + under * 0.61 * surge + 1.36 * pressure + bed * 1.6,
    volume * 1.9 * boom(beat - 0.12) + 1.4 * gravel,
    flanks * (0.84 + 0.42 * Math.sin(2.17 * t + 0.96 * Math.sin(t * 2.6))),
    flanks * (0.84 + 0.42 * Math.cos(2.41 * t + 0.89 * Math.sin(t * 1.4))),
  ]
  // A short downward pitch sweep on each strike, over a sustained
  // fundamental. Carry the rhythm up to 100–200 Hz for small drivers.
  const strike = volume * (0.52 * surge + 0.34 * fractures) + 0.58 * crack + crush
  const thump = sub * (1 + 0.46 * surge + 0.21 * fractures)
  const bass = [
    0.185 * pressure,
    0.08 * rock,
    0.224 * pressure + 0.24 * strike,
    0.123 * pressure + 0.21 * strike + 0.092 * gravel,
    0.074 * pressure + 0.17 * strike + 0.056 * gravel,
    treble * (0.056 * rock + 0.12 * strike),
    0.29 * volume * roll,
    0.16 * volume * roll,
  ]
  const call =
    (32 - 12 * mass) *
    (1 + 0.42 * crack + 0.086 * pulse - 0.12 * Math.sin(phrase) + 0.027 * Math.sin(17 * age)) *
    (0.7 + 0.3 * treble)
  const voice =
    (0.14 * rock +
      0.095 * pressure +
      0.42 * roar +
      0.17 * crack +
      0.23 * crush +
      0.08 * under * surge +
      2.42 * swell) *
    grit
  // Make room for simultaneous impact, voice and cascading sand.
  const headroom = 1 / (1 + 0.23 * approach + 0.31 * crack + 0.18 * crush)
  return {
    windGain,
    spread,
    thump,
    undertone,
    pitch,
    sub,
    bass: bass.map((level) => level * headroom),
    noise: noise.map((level) => level * headroom),
    voice: voice * headroom,
    call,
    treble,
    crack,
    pulse,
    lift,
    moan,
  }
}
