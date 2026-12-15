import { clamp, mix, smooth } from './terrain.ts'
import type { Player } from './player.ts'

// The marker and the shoe share a centre, in metres in the player's frame.
// One phase unit is a footfall. During stance the foot travels backwards
// relative to the hips, then clears the ground on the return stroke.
export function stance(side: number) {
  return { x: side * 0.135, z: 0.06 + side * 0.023, yaw: side * 0.115 }
}

export function footfall(p: Player, side: number, phase = p.phase) {
  const speed = Math.hypot(p.vx, p.vz)
  const crouch = clamp((1.7 - p.eye) / 0.68)
  const effort = p.strideWeight * clamp(speed / (3 - 1.5 * crouch))
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const lateral = (p.vx * c - p.vz * s) / Math.max(0.001, speed)
  const forward = (p.vx * s + p.vz * c) / Math.max(0.001, speed)
  const rest = stance(side)
  const t = (phase + (side < 0 ? 1 : 0)) % 2
  const length = mix(0.354, 0.24, crouch) + 0.05 * p.sprint
  // A faster stride shortens the contact time and increases airtime.
  const support = (2 * length) / mix(0.88 + 0.51 * p.sprint, 0.62, crouch)
  const returnPhase = clamp((t - support) / (2 - support))
  const stroke = t < support ? 1 - (2 * t) / support : 2 * smooth(returnPhase) - 1
  const swing = Math.sin(Math.PI * returnPhase) ** 2
  return {
    x: rest.x + side * (-0.03 * effort + 0.045 * crouch) + lateral * stroke * 0.075 * effort,
    z:
      mix(rest.z, 0.06, effort) +
      forward * stroke * length * effort -
      side * Math.abs(lateral) * 0.065 * effort,
    yaw: rest.yaw + effort * lateral * 0.29,
    lift: swing * effort * (0.135 + 0.135 * p.sprint),
    swing: -side * Math.cos(Math.PI * phase) * effort * (forward + 0.26 * Math.abs(lateral)),
  }
}
