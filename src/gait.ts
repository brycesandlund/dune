import { clamp, mix, smooth } from './terrain.ts'
import type { Player } from './player.ts'

// The marker and the shoe share a centre, in metres in the player's frame.
// One phase unit is a footfall, two a complete left/right cycle.
export function stance(side: number) {
  return { x: side * 0.135, z: 0.06 + side * 0.023, yaw: side * 0.115 }
}

// The next stride is keyed to distance walked. Pausing or dropping a frame
// must never reshuffle the distance to the next footprint.
function shuffle(contact: number) {
  return 0.63 * Math.sin(2.41 * contact - 0.73) + 0.37 * Math.sin(0.934 * contact)
}
export function stepSpan(span: number, amount: number, contact: number) {
  return amount ? span + amount * 0.233 * shuffle(contact) : span
}

// Settle into the wide plants. Catch up with two quick transfers, then
// break the pattern. Drive this from contact distance, never wall time.
export function sandPace(phase: number) {
  const n = Math.floor(phase)
  const weight = shuffle(n)
  const brake = smooth(clamp((weight + 0.08) * 1.75))
  const hold = 1 - smooth(clamp((phase - n - 0.2) / 0.43))
  return 1.96 - 0.38 * weight - 1.26 * brake * hold
}

export function gait(p: Player) {
  const speed = Math.hypot(p.vx, p.vz)
  const crouch = clamp((1.7 - p.stance) / 0.68)
  const effort = p.strideWeight * smooth(clamp(speed / mix(3 - 1.5 * crouch, 0.44, p.shuffle)))
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const lateral = (p.vx * c - p.vz * s) / Math.max(0.001, speed)
  const forward = (p.vx * s + p.vz * c) / Math.max(0.001, speed)
  // Ease into longer steps with actual speed, including when exhausted.
  // Changing the sprint key mid-step must never change the cadence instantly.
  const run = clamp((speed - 3.05) / 3.55)
  // At full sprint, lengthen the stride enough to stay near four steps per second.
  const span = mix(mix(1.13 + 0.77 * run, 0.68, crouch), 0.7 + 1.17 * run, p.shuffle)
  return { effort, crouch, lateral, forward, span, run }
}

// Load the leading leg just after contact, then rise through push-off.
// This motion belongs to the body even when camera bob is disabled.
export function strideRise(phase: number, run: number) {
  const beat = Math.PI * 2 * (phase - 0.17)
  return -(0.018 + 0.024 * run) * (Math.cos(beat) + 0.12 * Math.cos(beat * 2))
}

export function footfall(p: Player, side: number, phase = p.phase, stride = gait(p)) {
  const { crouch, effort, lateral, forward, run } = stride
  const rest = stance(side)
  const t = (phase + (side < 0 ? 1 : 0)) % 2
  const contact = Math.round(phase - t)
  const span = stepSpan(stride.span, p.shuffle, contact)
  const reach = mix(0.34, 0.24, crouch)
  const push = Math.min(mix(0.37 + 0.036 * run, 0.24, crouch), span - reach)
  const support = (reach + push) / span
  const u = clamp((t - support) / (2 - support))
  // Match ground speed at both ends of swing but limit the overshoot
  // on a long stride so the ankle stays within reach of the hip.
  const tangent = (2 - support) * span * u * (1 - u) * (1 - 2 * u)
  const travel =
    t < support ? reach - span * t : mix(-push, reach, smooth(u)) - tangent / (1 + 8 * u * (1 - u))
  // The running heel leaves first, while the toe is still pushing off.
  const release = support - 0.15 * run
  const arc = Math.PI * clamp((t - release) / (2 - release))
  const lift = Math.sin(arc) ** 2 * (1 + 0.73 * Math.cos(arc))
  const stanceBias = p.shuffle
    ? p.shuffle * mix(shuffle(contact - 5), shuffle(contact - 3), smooth(u)) * effort
    : 0
  const strideWidth = 0.03 + 0.013 * run - 0.088 * stanceBias - 0.102 * p.shuffle
  return {
    x: rest.x + side * (-strideWidth * effort + 0.045 * crouch) + lateral * travel * 0.22 * effort,
    z: mix(rest.z, 0, effort) + forward * travel * effort - side * Math.abs(lateral) * 0.065 * effort,
    yaw:
      rest.yaw + effort * (lateral * 0.29 - side * 0.07) + 0.29 * stanceBias + 0.139 * p.shuffle * side,
    lift: lift * effort * (0.122 + 0.133 * run - 0.04 * crouch - 0.016 * p.shuffle),
    // Trail with the toe down, then turn the heel under for touchdown.
    pitch: Math.sin(2 * arc) * lift * forward * effort * (0.43 + 0.36 * run),
  }
}
