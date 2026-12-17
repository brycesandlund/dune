import { clamp, smooth } from './geography.ts'
import type { WormView } from './worm.ts'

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

export function wormSound(view: WormView | undefined, warning: number, engulfed: number, clock: number) {
  const age = view?.age ?? clock
  const mass = clamp(((view?.r ?? 19) - 9) / 66)
  const lift = view?.lift ?? 0
  const burrow = view?.radial ?? false
  const range = view?.range ?? 900
  const gap = Math.max(0, range - (view?.r ?? 0))
  const approach = smooth(clamp(1 - gap / 720))
  const close = smooth(clamp(1 - gap / 125))
  const t = age * (1 - 0.32 * mass)
  const surge = boom(0.245 * t + 0.077 * Math.sin(t * 1.29) + 0.121 * Math.sin(0.36 * t))
  const fractures = boom(0.82 * t + 0.085 * Math.cos(t * 2.3))
  const pulse = 0.5 + 0.5 * Math.sin(3.4 * t + 0.87 * Math.sin(t * 1.6))
  const crush = Math.exp(-engulfed * 3.3) * Number(engulfed > 0)
  const fade = 1 - smooth(clamp(engulfed / (burrow ? 2.25 : 1.21)))
  const treble = 1 - smooth(clamp(engulfed / (burrow ? 1.05 : 0.25)))
  const crack = (view?.impact ?? 0) * treble
  const rolling = burrow ? 0.58 + 0.42 * smooth(clamp(1 + (view?.elapsed ?? 0) / 8)) : 1
  const volume =
    fade *
    (view
      ? view.fade * rolling * (0.12 + 0.055 * mass + 0.35 * approach + 0.46 * close)
      : 0.095 * warning)
  const under = volume * (burrow ? 1 : 0)
  const rock = volume * (0.32 + surge * 1.6 + fractures * 0.53 + pulse ** 4 * 0.4)
  // Long pressure groans pass through the low rolling sound, with
  // shorter answers from the opposite side of the stereo field.
  const moan = 0.5 + 0.5 * Math.sin(0.61 * t + 0.83 * Math.sin(0.39 * t) + 0.27 * Math.cos(0.17 * t))
  const swell = moan ** 5 * volume
  const roar = volume * lift
  const grit = 0.84 + 0.16 * Math.sin(53 * age + 2.4 * Math.cos(15 * age))
  // Detuned fundamentals, then octave and third harmonic for speakers
  // that cannot reproduce the deepest note. Let bass outlast the hiss.
  const pitch = (1 - 0.23 * mass) * (0.96 + 0.09 * pulse + 0.21 * crack + 0.12 * surge - 0.08 * lift)
  const sub =
    (33 - 8 * mass) * (1 + 0.19 * surge + 0.34 * crack + 0.62 * crush + 0.026 * Math.sin(age * 3.3))
  const pressure = volume * (0.68 + 0.38 * mass + 0.32 * pulse) + 0.74 * crack + 0.66 * crush
  const air = treble * (0.12 * volume + 0.52 * roar + 0.42 * under)
  const noise = [
    rock * 2.15 + crush * 2.65 + 1.36 * crack,
    volume * 0.53 + roar * 0.98 + 1.25 * crack,
    grit * (air + 0.95 * crack),
    grit * (0.22 * air + 0.19 * crack),
    2.34 * pressure + rock * 0.96,
    treble * (0.87 * rock + 1.42 * fractures * close * volume + 0.42 * crack),
    treble * (0.078 * roar + 0.053 * under + 0.14 * volume * close * fractures),
    swell * 1.85 + under * 0.61 * surge,
    volume * 0.75 * boom(0.245 * t - 0.12 + 0.077 * Math.sin(t * 1.29) + 0.121 * Math.sin(0.36 * t)),
  ]
  const bass = [0.175 * pressure, 0.105 * rock, 0.115 * (rock + crush), 0.068 * pressure]
  const call =
    (35 - 11 * mass) *
    (1 + 0.42 * crack + 0.18 * pulse + 0.044 * Math.sin(17 * age)) *
    (0.7 + 0.3 * treble)
  const voice =
    (0.046 * rock + 0.16 * roar + 0.17 * crack + 0.23 * crush + 0.08 * under * surge + 0.16 * swell) *
    grit
  return { pitch, sub, bass, noise, voice, call, treble, crack, pulse, lift, moan }
}
