import { Matrix, Vector3 as V } from '@babylonjs/core/Maths/math.vector.js'
import { climbContact, ladderYaw, gripWeight } from './works/access.ts'
import type { Player } from './player.ts'
import { clamp, mix, smooth } from './terrain.ts'
import { footfall, gait, strideRise } from './gait.ts'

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
function bend(hip: V, ankle: V, toward: V, a = thigh, b = shin) {
  const leg = ankle.subtract(hip)
  const distance = Math.max(0.001, leg.length())
  const axis = leg.scale(1 / distance)
  const along = (distance * distance + a * a - b * b) / (2 * distance)
  // A soft limit keeps the knee from snapping straight at full extension.
  const flex = a * a - along * along
  const height = Math.sqrt(0.001 + 0.5 * (flex + Math.hypot(flex, 0.006)))
  return hip.add(axis.scale(along)).add(
    toward
      .subtract(axis.scale(V.Dot(toward, axis)))
      .normalize()
      .scale(height),
  )
}

export class Pose {
  yaw = 0
  bones = Array.from({ length: 13 }, () => Matrix.Identity())
  // World-space joint centres are shared with the ground shadow.
  joints = new Array<number>(18 * 4).fill(0)
  lean = 0
  update(p: Player, clock: number, breath: number) {
    const grip = p.grip
    const weight = grip ? gripWeight(grip, p.y) : 0
    const height = grip ? p.y - grip.bottom : 0
    this.yaw = grip ? ladderYaw(grip) : p.yaw
    const c = Math.cos(this.yaw),
      s = Math.sin(this.yaw)
    const mark = (index: number, v: V) => {
      this.joints[4 * index] = p.x + c * v.x + s * v.z
      this.joints[4 * index + 1] = p.y + v.y
      this.joints[4 * index + 2] = p.z + c * v.z - s * v.x
      this.joints[4 * index + 3] = 1
    }
    const ground = (x: number, z: number) =>
      p.onStructure ? 0 : p.surfaceAt(p.x + c * x + s * z, p.z + c * z - s * x) - p.y
    const stride = gait(p)
    const { crouch, effort, forward, lateral, run } = stride
    const jump = p.airborne ? smooth(clamp(-ground(0, 0) * 1.85)) : 0
    const beat = p.phase * Math.PI
    const drive = effort * (forward + 0.22 * Math.abs(lateral))
    const rise = strideRise(p.phase, run) * effort
    // Transfer weight onto the supporting leg. The pelvis leads the
    // advancing knee and the shoulders turn against it, slightly later.
    const balance = p.shuffle * effort
    const sway =
      (0.029 - 0.012 * run) * effort * Math.sin(beat + 0.39) + 0.086 * balance * Math.cos(beat - 0.57)
    const hipTurn = 0.019 * drive * Math.cos(beat + 0.15)
    const twist = (0.12 + 0.06 * run + 0.087 * balance) * drive * Math.cos(beat - 0.14)
    const hips = new V(
      sway,
      0.941 - 0.475 * crouch - (0.034 + 0.028 * run) * effort * (1 - crouch) + rise,
      -0.068 - 0.144 * crouch - 0.03 * drive * run,
    )
    const chest = new V(
      sway * 0.46,
      p.eye - 0.27 + 0.68 * rise - 0.028 * effort + breath,
      -0.015 + 0.052 * crouch + drive * (0.016 + 0.045 * run),
    )
    const f = p.footing
    const { drop, brace } = f
    if (f.down) {
      // Fold through the hips, with the high shoulder lagging behind.
      hips.y = mix(hips.y, 0.941, drop) - f.sink
      hips.z = mix(hips.z, -0.046, drop)
      chest.set(
        sway - 0.49 * Math.sin(f.roll),
        hips.y + 0.49 * Math.cos(f.pitch) + breath,
        mix(chest.z, hips.z, drop) + 0.49 * Math.sin(f.pitch),
      )
    }
    const neckPitch = (p.pitch - 0.45 + 0.18 * crouch) / (1.06 + 0.18 * crouch)
    this.lean = (0.35 + 0.16 * crouch + 0.038 * p.sprint) * smooth(clamp(neckPitch)) * (1 - weight)
    if (f.down) {
      const clearance = 0.149 + 0.137 * smooth(clamp((p.pitch - 0.26) / 0.88))
      this.lean = Math.max(this.lean, chest.z + clearance * smooth(clamp(f.lean * 2)))
    }
    const across = new V(Math.cos(twist), Math.sin(f.roll), -Math.sin(twist)).normalize()
    frame(this.bones[0], hips, chest.subtract(hips).scale(1 / 0.49), across)
    mark(0, V.Zero())
    mark(1, hips)
    mark(2, chest)
    mark(3, new V(sway * 0.2, p.eye + 0.44 * rise + breath - 0.029, chest.z + 0.052 + 0.25 * this.lean))
    for (const { sign, base } of sides) {
      const foot = footfall(p, sign, p.phase, stride)
      const x = foot.x * (1 + 0.31 * drop),
        z = mix(foot.z + jump * sign * 0.135, -0.252 + 0.049 * sign * f.side, drop)
      const h = ground(x, z)
      const dx = clamp((ground(x + 0.07, z) - ground(x - 0.07, z)) / 0.14, -0.8, 0.8)
      const dz = clamp((ground(x, z + 0.13) - ground(x, z - 0.13)) / 0.26, -0.92, 0.92)
      const lift = foot.lift + jump * (0.12 + 0.046 * sign) + 0.104 * drop
      const sole = new V(x, mix(clamp(h, -0.38, 0.42), 0, jump) + lift - 0.009, z)
      const boot = this.bones[base + 2]
      const normal = new V(-dx * (1 - jump), 1, -dz * (1 - jump) + foot.pitch + 0.2 * jump).normalize()
      if (weight) {
        const contact = climbContact(height, 0.57, -sign)
        V.LerpToRef(sole, new V(sign * 0.135, contact.y + 0.03, contact.z), weight, sole)
        V.LerpToRef(normal, V.Up(), weight, normal).normalize()
      }
      if (drop) V.LerpToRef(normal, new V(-0.23 * sign, 0.195, 0.95), drop, normal).normalize()
      frame(boot, sole, normal, new V(Math.cos(foot.yaw), 0, -Math.sin(foot.yaw)))
      boot.setTranslation(sole.subtract(V.TransformNormal(bootOrigin, boot)))
      const ankle = V.TransformCoordinates(anklePivot, boot)
      const hip = hips.add(new V(sign * 0.099, -sign * sway * 0.22, sign * hipTurn))
      const knee = bend(hip, ankle, new V(sign * (0.14 + 0.38 * crouch), 0, 1))
      segment(this.bones[base], hip, knee, thigh)
      segment(this.bones[base + 1], knee, ankle, shin, thigh)

      // The upper arm opposes the leading thigh. Let the forearm and
      // relaxed hand follow through at different points in the stride.
      const swing = -sign * drive * Math.cos(beat - 0.24)
      const follow = -sign * drive * Math.cos(beat - 0.58)
      const idle = Math.sin(clock * 1.43 + sign * 0.67)
      const shoulder = chest.add(across.scale(sign * 0.207))
      shoulder.y += sign * sway * 0.34
      const a =
        -0.15 + (0.34 + 0.24 * run) * swing - 0.18 * run + 0.21 * jump + 0.54 * crouch + 0.018 * idle
      const b =
        0.33 + (0.39 + 0.27 * run) * follow + 0.72 * run + 0.62 * crouch + 0.71 * jump + 0.021 * idle
      const spread =
        balance * (0.68 + sign * sway * 2.7) +
        0.205 +
        0.23 * crouch +
        0.32 * jump +
        run * (0.086 - 0.065 * swing)
      function reach(start: V, length: number, angle: number, side: number) {
        return start.add(new V(sign * side, -Math.cos(angle), Math.sin(angle)).normalize().scale(length))
      }
      const elbow = reach(shoulder, upperArm, a, spread)
      const inward = (0.086 + 0.063 * run) * follow + 0.098 * run
      const wrist = reach(
        elbow,
        forearm,
        b,
        0.065 + 0.48 * balance + 0.13 * crouch - inward + 0.021 * idle,
      )
      const hand = reach(wrist, 0.157, b - 0.17 + 0.11 * (follow - swing), -0.06 - inward)
      if (weight) {
        const rung = climbContact(height, 1.69, sign)
        const contact = new V(sign * 0.235, rung.y + 0.041, rung.z)
        const planted = bend(shoulder, contact, new V(sign * 0.74, -1, -0.24), upperArm, forearm)
        V.LerpToRef(elbow, planted, weight, elbow)
        V.LerpToRef(wrist, contact, weight, wrist)
        V.LerpToRef(hand, contact.add(new V(0, 0, 0.157)), weight, hand)
      }
      if (brace) {
        // Catch the fall with an open hand on either side, then push off
        // the slope. Clamp reach so the sleeves can't stretch to the sand.
        const out = sign * (0.308 + 0.017 * f.landing)
        const reach = upperArm + forearm - 0.004
        const ahead = 0.841 + 0.053 * f.landing + sign * f.side * 0.039
        const contact = new V(out, 0, ahead)
        // Find the farthest reachable point on the incline, so the wrist
        // can stay planted on a downslope as well as on flat sand.
        const limit = reach ** 2 - (out - shoulder.x) ** 2
        for (let i = 0; i < 3; i++) {
          const y = ground(out, contact.z) + 0.063
          const span = Math.sqrt(Math.max(0, limit - (y - shoulder.y) ** 2))
          contact.z = Math.min(ahead, shoulder.z + span)
          contact.y = Math.max(
            y,
            shoulder.y - Math.sqrt(Math.max(0, limit - (contact.z - shoulder.z) ** 2)),
          )
        }
        const planted = bend(shoulder, contact, new V(sign, 0, -0.9), upperArm, forearm)
        V.LerpToRef(elbow, planted, brace, elbow)
        V.LerpToRef(wrist, contact, brace, wrist)
        const palm = contact.add(
          new V(-sign * 0.039, -0.013 + f.grade * 0.15 - f.bank * sign * 0.039, 0.15),
        )
        V.LerpToRef(hand, palm, brace, hand)
      }
      segment(this.bones[base + 3], shoulder, elbow, upperArm)
      segment(this.bones[base + 4], elbow, wrist, forearm, upperArm)
      // Relax the palms inwards and roll the knuckles up as the hands rise.
      const roll = sign * (1.48 + 0.045 * crouch + 0.11 * idle - 0.3 * p.sprint - 0.13 * swing)
      const palmAxis = new V(Math.cos(roll), Math.sin(roll) * Math.sin(b), Math.sin(roll) * Math.cos(b))
      if (weight) V.LerpToRef(palmAxis, new V(0, sign, 0), weight, palmAxis)
      if (brace) {
        const normal = new V(-f.bank, 1, -f.grade).normalize().scale(sign)
        V.LerpToRef(palmAxis, normal, brace, palmAxis)
      }
      frame(this.bones[base + 5], wrist, wrist.subtract(hand).normalize(), palmAxis)
      const k = sign < 0 ? 4 : 11
      mark(k, knee)
      mark(k + 1, ankle)
      mark(k + 2, V.TransformCoordinates(toeCentre, boot))
      mark(k + 3, shoulder)
      mark(k + 4, elbow)
      mark(k + 5, wrist)
      mark(k + 6, hand)
      this.joints[(k + 5) * 4 + 3] = brace
    }
  }
}
