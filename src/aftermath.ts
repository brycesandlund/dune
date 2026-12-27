import { cover, type Sightline } from './combat.ts'
import type { Direction } from './cycle.ts'
import { clamp, mix, smooth } from './geography.ts'

type Spot = Direction & { yaw: number }
type Boom = { x: number; y: number; z: number; heading: number }

// An oblique view keeps an outstretched traveller recognizable. Test both
// shoulders and steeper angles if a wall or a dune blocks the first view.
function boom(heading: number, angle: number): Boom {
  return {
    heading,
    x: -Math.sin(heading) * Math.cos(angle),
    y: Math.sin(angle),
    z: -Math.cos(heading) * Math.cos(angle),
  }
}
const reach = 8.6
function clearance(world: Sightline, center: Direction, axis: Boom) {
  return Math.max(0, cover(world, center, axis, reach + 0.34) - 0.34)
}
function choose(world: Sightline, center: Direction, yaw: number) {
  let axis = boom(yaw + 0.92, 0.76)
  let distance = clearance(world, center, axis)
  for (const [turn, angle] of [
    [-0.92, 0.76],
    [2.28, 0.82],
    [-2.28, 0.82],
    [0.2, 1.26],
    [0, 1.51],
  ]) {
    if (distance >= reach - 0.01) break
    const candidate = boom(yaw + turn, angle)
    const space = clearance(world, center, candidate)
    if (space > distance + 0.08) {
      axis = candidate
      distance = space
    }
  }
  return { axis, distance }
}

// Presentation only. Never change the player's aim or the rescue beacon.
// Keep the selected side steady and ease back out after a passing obstruction.
export class Aftermath {
  private shot?: ReturnType<typeof choose>
  private progress = 0
  reset() {
    this.shot = undefined
    this.progress = 0
  }
  view(world: Sightline, spot: Spot, aspect: number, dt: number, animate: boolean) {
    const center = { x: spot.x, y: spot.y + 0.39, z: spot.z }
    if (!this.shot) this.shot = choose(world, center, spot.yaw)
    else {
      const free = clearance(world, center, this.shot.axis)
      if (free < 1.25 && this.shot.distance >= 1.25) this.shot = choose(world, center, spot.yaw)
      else this.shot.distance = Math.min(free, this.shot.distance + 4 * dt)
    }
    this.progress = animate ? clamp(this.progress + dt / 1.35) : 1
    const t = 1 - (1 - this.progress) ** 3
    const { axis, distance } = this.shot
    const d = Math.min(distance, mix(1.8, reach, t))
    const fov = mix(1.04, 1.15, t)
    // Leave the lower left for the rescue controls. On a phone they
    // span the width, so frame the body higher up the screen.
    const wide = smooth(clamp((aspect - 0.86) / 0.54))
    const side = Math.atan(Math.min(0.58, aspect * 0.33) * wide * t)
    const pitch = Math.atan2(axis.y, Math.hypot(axis.x, axis.z) * Math.cos(side))
    return {
      x: center.x + axis.x * d,
      y: center.y + axis.y * d,
      z: center.z + axis.z * d,
      yaw: axis.heading - side,
      pitch: Math.min(1.54, pitch + mix(0.265, 0.116, wide) * t),
      fov,
    }
  }
}
