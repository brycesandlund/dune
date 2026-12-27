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
  const carry = (1 + range ** 1.65) ** -0.46
  const gain = (carry * (1 - 0.68 * away)) / Math.sqrt(1 + Math.abs(pan))
  const cutoff = 680 + (15400 * (1 - away) ** 2) / (1 + (1.6 * distance) / (90 + 3.8 * view.r))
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

function heaveSlow(t: number) {
  return Math.sin(t * 1.27 + 0.48 * Math.sin(t * 0.53))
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
  const gap = Math.max(0, range - (view?.r ?? 0))
  // Ground conduction starts well outside the last run. Keep the deep
  // pressure audible between pulses, then bring the cracking bed forward.
  const approach = 1 / (1 + (gap / (390 + 560 * mass)) ** 1.6)
  const close = smooth(clamp(1 - gap / 125))
  const t = age * (0.9 - 0.36 * mass)
  const beat = 0.245 * t + 0.077 * Math.sin(t * 1.29) + 0.121 * Math.sin(0.36 * t)
  const surge = boom(beat)
  // A much slower, falling resonance after the shock. Vary the descent
  // and strength with each wave, leaving space between the rolls.
  const cycle = beat - Math.floor(beat)
  const roll =
    (1 - Math.exp(-33 * cycle)) *
    Math.exp(-3.65 * cycle) *
    (0.94 + 0.22 * Math.sin(1.81 * t) + 0.14 * Math.sin(4.3 * t))
  const undertone = (38 - 11 * mass) * (1 + 1.12 * Math.exp(-6 * cycle) + 0.027 * Math.cos(11.3 * t))
  const fractures = boom(0.82 * t + 0.085 * Math.cos(t * 2.3))
  const pulse = 0.5 + 0.5 * Math.sin(3.4 * t + 0.87 * Math.sin(t * 1.6))
  const crush = Math.exp(-engulfed * 3.3) * Number(engulfed > 0)
  const swallowing = burrow && view ? view.swallowed : engulfed
  const fade = 1 - smooth(clamp(swallowing / (burrow ? 1 : 1.21)))
  const treble = 1 - smooth(clamp(swallowing / (burrow ? 0.72 : 0.25)))
  // A second, deeper compression as the plates draw shut over the load.
  const seal = view?.radial ? Math.exp(-(((view.stroke - 0.965) / 0.145) ** 2)) * view.fade : 0
  const crack = (view?.impact ?? 0) * treble + 0.54 * seal * fade
  const elapsed = view?.elapsed ?? 0
  // Below the ring the air is still. Let loose grains tick against
  // each other before the surface opens and the full roar escapes.
  const rolling = burrow ? 0.26 + 0.22 * smooth(clamp(1 + elapsed / 8)) + 0.52 * lift : 1
  const rattle = burrow
    ? (view?.fade ?? 0) *
      (0.42 + 0.58 * smooth(clamp(1 + elapsed / 11))) *
      (1 - smooth(clamp((elapsed + 2.6) / 1.55)))
    : 0
  // Let the mouth's apparent size control loudness all the way to
  // contact, separately from the ranges that bring in each layer.
  const span = (view?.r ?? 0) + 14
  const size = span / Math.hypot(range, span)
  // The jaw first clears the sand several hundred metres away. Bring
  // the exposed head forward, then give the final approach room to grow.
  const reach = 160 + 3 * (view?.r ?? 0)
  const breach = smooth(clamp(lift / 0.48)) * (view?.fade ?? 0) * (1 - smooth(clamp(range / reach - 1)))
  // The separate slam already carries a sharp transient. Give that hit
  // headroom without flattening the sustained roar on either side.
  const impact = view?.impact ?? 0
  const breachGain = 1 + (6.2 * breach * (1 - size) ** 2) / (1 + 1.35 * impact)
  const presenceDb = 7 * breach * (1 - 0.35 * impact)
  const stepGain = 1 - 0.86 * breach
  const volume = view
    ? fade * view.fade * rolling * (0.14 + 0.09 * mass + 0.57 * size + 0.2 * size * size)
    : 0
  const windGain = view && engulfed > 0 ? 0 : 1 - 0.86 * smooth(clamp(volume / 0.47))
  // Before a creature has a location, pressure is a quiet vibration of
  // the bed alone. No calls or impacts until the actual encounter.
  const bed = view ? 0 : warning * 0.095 * fade
  const under = volume * (burrow ? lift : 0)
  const rock = volume * (0.41 + surge * 1.8 + fractures * 0.74 + pulse ** 4 * 0.48)
  // Long pressure groans pass through the low rolling sound, with
  // shorter answers from the opposite side of the stereo field.
  const moan = 0.5 + 0.5 * Math.sin(0.61 * t + 0.83 * Math.sin(0.39 * t) + 0.27 * Math.cos(0.17 * t))
  const swell = moan ** 5 * volume
  const roar = volume * lift
  const grit = 0.84 + 0.16 * Math.sin(53 * age + 2.4 * Math.cos(15 * age))
  // Detuned fundamentals, then octave and third harmonic for speakers
  // that cannot reproduce the deepest note. Let bass outlast the hiss.
  const pitch =
    (0.87 - 0.24 * mass) *
    (0.96 + 0.09 * pulse + 0.21 * crack + 0.12 * surge - 0.08 * lift - 0.16 * seal)
  const sub =
    (31 - 8 * mass) * (1 + 0.19 * surge + 0.34 * crack + 0.62 * crush + 0.026 * Math.sin(age * 3.3))
  // The plates drag in overlapping waves over several seconds. Carry
  // the low resonances through the pauses between individual impacts.
  const drag = volume * (0.66 + 0.34 * mass) * (0.84 + 0.26 * moan + 0.29 * heaveSlow(t))
  const pressure = volume * (0.68 + 0.38 * mass + 0.32 * pulse) + 0.74 * crack + 0.66 * crush
  const air = treble * (0.12 * volume + 0.52 * roar + 0.42 * under)
  // The two shoulders shed material at different times. Bring them
  // around the listener as the moving front fills the field of view.
  const spread = clamp(((view?.r ?? 0) * 1.85) / Math.max(1, range))
  const flanks = volume * treble * (0.29 + 0.76 * approach + 0.76 * lift + 0.53 * roll)
  // After the first rupture, whole banks of sand shear off along the
  // charge. Space the surges in metres so a faster head cuts through
  // them faster, even when the listener is moving alongside it.
  const travel = view ? view.x * view.dx + view.z * view.dz : 0
  const wave = travel / (1.8 + 2.7 * mass)
  const scrape = 0.5 + 0.5 * Math.sin(wave + Math.sin(0.61 * wave) + 0.57 * Math.sin(1.21 * wave))
  const run =
    view && !burrow
      ? (volume * treble * smooth(clamp((lift - 0.33) / 0.34)) * Math.sqrt(view.speed / 48)) /
        (1 + impact)
      : 0
  // Sand fractures at many scales. A narrow, periodic modulation here
  // reads as an engine even if the underlying recording is irregular.
  const heave =
    0.5 +
    0.27 * Math.sin(0.19 * wave + 1.36 * Math.cos(0.27 * wave)) +
    0.23 * Math.sin(0.46 * wave + 1.5 * scrape)
  const grind = run * (1.45 + 0.65 * scrape + 0.83 * heave)
  const gravel = run * (0.46 + 0.16 * Math.cos(1.43 * wave) + 0.23 * scrape + 0.36 * heave)
  const grainRate = burrow ? 0.73 + 0.52 * rattle : 0.22 + (view?.speed ?? 0) * 0.003
  const noise = [
    drag * 2.8 + rock * 2.54 + 2.9 * volume * roll + crush * 2.65 + 1.36 * crack,
    volume * 1.16 + rock * 1.15 + roar * 0.82 + 1.25 * crack,
    grit * (air + 0.95 * crack + rock * 0.48 * treble),
    grit * (0.22 * air + 0.19 * crack + 0.14 * roar * close * treble),
    2.3 * drag + 3.03 * pressure + rock * 0.96 + bed * 4,
    treble * (1.44 * rock + 1.62 * fractures * approach * volume + 0.52 * crack),
    treble *
      (0.078 * roar + 0.053 * under + 0.14 * volume * close * fractures + 0.062 * roar * close * grit),
    drag * 1.96 + swell * 3.68 + under * 0.61 * surge + 1.36 * pressure + bed * 1.6,
    volume * 3.1 * boom(beat - 0.12),
    flanks * (0.84 + 0.42 * Math.sin(2.17 * t + 0.96 * Math.sin(t * 2.6))),
    flanks * (0.84 + 0.42 * Math.cos(2.41 * t + 0.89 * Math.sin(t * 1.4))),
  ]
  // A short downward pitch sweep on each strike, over a sustained
  // fundamental. Carry the rhythm up to 100–200 Hz for small drivers.
  const strike = volume * (surge + 0.56 * fractures) + 0.76 * crack + crush
  const thump = sub * (1 + 0.46 * surge + 0.21 * fractures)
  const bass = [
    0.235 * pressure,
    0.08 * rock,
    0.12 * drag + 0.245 * pressure + 0.24 * strike,
    0.11 * drag + 0.123 * pressure + 0.21 * strike,
    0.077 * drag + 0.074 * pressure + 0.17 * strike,
    treble * (0.056 * rock + 0.12 * strike),
    0.54 * volume * roll,
    0.28 * volume * roll,
  ]
  const call =
    (32 - 12 * mass) *
    (1 + 0.42 * crack + 0.18 * pulse + 0.044 * Math.sin(17 * age)) *
    (0.7 + 0.3 * treble)
  const voice =
    (0.14 * rock +
      0.095 * pressure +
      0.23 * roar +
      0.17 * crack +
      0.23 * crush +
      0.08 * under * surge +
      0.31 * swell) *
    grit
  // Make room for simultaneous impact, voice and cascading sand.
  const headroom = 1 / (1 + 0.23 * approach + 0.31 * crack + 0.18 * crush)
  return {
    volume,
    grind,
    scrape,
    gravel,
    rattle,
    grainRate,
    windGain,
    breachGain,
    presenceDb,
    stepGain,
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
