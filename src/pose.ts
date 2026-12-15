import { Matrix, Vector3 as V } from '@babylonjs/core/Maths/math.vector.js'
import type { Player } from './player.ts'
import { clamp, mix, smooth } from './terrain.ts'
import { footfall } from './gait.ts'

// Bone zero is the torso. Each side has a thigh, calf, boot, upper arm,
// forearm and hand. Adjacent bones blend at the knees, ankles and elbows.
export const sides = [
  { sign: -1, base: 1 },
  { sign: 1, base: 7 },
]
export const thigh = 0.448,
  shin = 0.434,
  upperArm = 0.32,
  forearm = 0.28
// Boot measurements start under the sole. The skin and ankle share the
// leg's rest frame so the boot leather bends into the trouser cuff.
export const bootOrigin = new V(0, -thigh - shin - 0.088, 0.069)
const anklePivot = new V(0, -thigh - shin, 0)
const toeCentre = bootOrigin.add(new V(0, 0.05, 0.098))

function frame(out: Matrix, origin: V, up: V, right: V, offset = 0) {
  const front = V.Cross(right, up).normalize()
  const across = V.Cross(up, front).normalize()
  Matrix.FromXYZAxesToRef(across, up, front, out)
  out.setTranslation(origin.add(up.scale(offset)))
}
function segment(out: Matrix, from: V, to: V, length: number, offset = 0) {
  frame(out, from, from.subtract(to).scale(1 / length), V.Right(), offset)
}

// Solve the knee in the plane of the hip, ankle and bend direction. Limit
// flexion on steep slopes, where the full reach can exceed the rest length.
function bend(hip: V, ankle: V, toward: V) {
  const leg = ankle.subtract(hip)
  const distance = Math.max(0.001, leg.length())
  const axis = leg.scale(1 / distance)
  const along = (distance * distance + thigh * thigh - shin * shin) / (2 * distance)
  const height = Math.sqrt(Math.max(0.002, thigh * thigh - along * along))
  return hip.add(axis.scale(along)).add(
    toward
      .subtract(axis.scale(V.Dot(toward, axis)))
      .normalize()
      .scale(height),
  )
}

export class Pose {
  bones = Array.from({ length: 13 }, () => Matrix.Identity())
  // World-space joint centres are shared with the ground shadow.
  joints = new Array<number>(18 * 4).fill(0)
  lean = 0
  update(p: Player, clock: number, breath: number) {
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw)
    const mark = (index: number, v: V) => {
      this.joints[4 * index] = p.x + c * v.x + s * v.z
      this.joints[4 * index + 1] = p.y + v.y
      this.joints[4 * index + 2] = p.z + c * v.z - s * v.x
      this.joints[4 * index + 3] = 1
    }
    const ground = (x: number, z: number) =>
      p.ground.sample(p.x + c * x + s * z, p.z + c * z - s * x) - p.y
    const crouch = clamp((1.7 - p.eye) / 0.68)
    const jump = p.airborne ? smooth(clamp(-ground(0, 0) * 1.85)) : 0
    const motion = p.strideWeight * clamp(Math.hypot(p.vx, p.vz) * 0.34)
    const sway = 0.022 * motion * Math.sin(p.phase * Math.PI)
    const hips = new V(sway, 0.941 - 0.475 * crouch + p.bob * 0.57, -0.068 - 0.144 * crouch)
    const chest = new V(
      -sway * 0.38,
      p.eye - 0.27 + p.bob + breath,
      -0.015 + 0.052 * crouch + 0.031 * p.sprint,
    )
    const neckPitch = (p.pitch - 0.45 + 0.18 * crouch) / (1.06 + 0.18 * crouch)
    this.lean = (0.35 + 0.16 * crouch + 0.038 * p.sprint) * smooth(clamp(neckPitch))
    segment(this.bones[0], chest, hips, 0.49, -0.49)
    mark(0, V.Zero())
    mark(1, hips)
    mark(2, chest)
    mark(3, new V(0, p.eye + p.bob + breath - 0.029, chest.z + 0.052 + 0.25 * this.lean))
    for (const { sign, base } of sides) {
      const foot = footfall(p, sign)
      const x = foot.x,
        z = foot.z + jump * sign * 0.135
      const h = ground(x, z)
      const dx = clamp((ground(x + 0.07, z) - ground(x - 0.07, z)) / 0.14, -0.8, 0.8)
      const dz = clamp((ground(x, z + 0.13) - ground(x, z - 0.13)) / 0.26, -0.92, 0.92)
      const lift = foot.lift + jump * (0.12 + 0.046 * sign)
      const sole = new V(x, mix(clamp(h, -0.38, 0.42), 0, jump) + lift - 0.009, z)
      const boot = this.bones[base + 2]
      const normal = new V(-dx * (1 - jump), 1, -dz * (1 - jump) + lift * 1.5).normalize()
      frame(boot, sole, normal, new V(Math.cos(foot.yaw), 0, -Math.sin(foot.yaw)))
      boot.setTranslation(sole.subtract(V.TransformNormal(bootOrigin, boot)))
      const ankle = V.TransformCoordinates(anklePivot, boot)
      const hip = hips.add(new V(sign * 0.099, 0, 0))
      const knee = bend(hip, ankle, new V(sign * (0.14 + 0.38 * crouch), 0, 1))
      segment(this.bones[base], hip, knee, thigh)
      segment(this.bones[base + 1], knee, ankle, shin, thigh)

      const swing = foot.swing * (1 - jump * 0.8)
      const idle = Math.sin(clock * 1.43 + sign * 0.67)
      const shoulder = chest.add(new V(sign * 0.207, 0, 0.028 * swing))
      const a = -0.225 + 0.48 * swing - 0.26 * p.sprint + 0.21 * jump + 0.54 * crouch + 0.022 * idle
      const b =
        0.6 + 0.55 * swing + 0.67 * p.sprint + 0.62 * crouch + 0.71 * jump + 0.055 * sign + 0.025 * idle
      const spread = 0.28 + 0.28 * crouch + 0.37 * jump
      function reach(start: V, length: number, angle: number, side: number) {
        return start.add(new V(sign * side, -Math.cos(angle), Math.sin(angle)).normalize().scale(length))
      }
      const elbow = reach(shoulder, upperArm, a, spread)
      const wrist = reach(elbow, forearm, b, 0.165 + 0.13 * crouch - 0.155 * p.sprint + 0.048 * idle)
      const hand = reach(wrist, 0.157, b - 0.21, -0.112 + 0.066 * idle)
      segment(this.bones[base + 3], shoulder, elbow, upperArm)
      segment(this.bones[base + 4], elbow, wrist, forearm, upperArm)
      // Relax the palms inwards and roll the knuckles up as the hands rise.
      const roll = sign * (1.48 + 0.045 * crouch + 0.11 * idle - 0.3 * p.sprint - 0.13 * swing)
      frame(
        this.bones[base + 5],
        wrist,
        wrist.subtract(hand).normalize(),
        new V(Math.cos(roll), Math.sin(roll) * Math.sin(b), Math.sin(roll) * Math.cos(b)),
      )
      const k = sign < 0 ? 4 : 11
      mark(k, knee)
      mark(k + 1, ankle)
      mark(k + 2, V.TransformCoordinates(toeCentre, boot))
      mark(k + 3, shoulder)
      mark(k + 4, elbow)
      mark(k + 5, wrist)
      mark(k + 6, hand)
    }
  }
}
