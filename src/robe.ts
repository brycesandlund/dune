import { Vector3 as V } from '@babylonjs/core/Maths/math.vector.js'
import { clamp, mix, smooth } from './terrain.ts'
import type { Player } from './player.ts'
import { type Pose, thigh, shin, sides } from './pose.ts'

// A continuous sweep around both legs. v measures the drop in metres from
// the hips. Concentrate samples along the opening, where the camera sees
// the rolled edges of the mantle against the lighter robe underneath.
const columns = 104,
  stride = columns + 1,
  rows = 92
const count = stride * (rows + 1)
const ease = (t: number) => smooth(clamp(t))
const section = Array.from({ length: stride }, (_, i) => {
  const a = ((i - columns / 2) * 2 * Math.PI) / columns
  const angle = a - 0.52 * Math.sin(a)
  const x = Math.sin(angle),
    z = Math.cos(angle)
  const edge = Math.abs(i - columns / 2) - 10
  return { angle, x, z, edge }
})

// Sample two paths, one over each knee. Blend frames across a generous
// radius at each bend so cloth hangs past the joints without pinching.
function guide(pose: Pose, base: number, sign: number, v: number) {
  const torso = pose.bones[0],
    upper = pose.bones[base],
    lower = pose.bones[base + 1]
  const hip = ease((v + 0.2) / 0.46),
    knee = ease((v - thigh + 0.17) / 0.34)
  const p = new V(0, -v, 0)
  const start = V.TransformCoordinates(new V(sign * 0.095, -v, 0), torso)
  const centre = V.Lerp(
    start,
    V.Lerp(V.TransformCoordinates(p, upper), V.TransformCoordinates(p, lower), knee),
    hip,
  )
  const forward = (bone: typeof torso) => V.TransformNormal(V.Forward(), bone)
  const normal = V.Lerp(forward(torso), V.Lerp(forward(upper), forward(lower), knee), hip).normalize()
  return { centre, normal }
}

// Give each shin a little extra room for the layers worn under the
// robe. Ease into contact to avoid a hard line as a leg swings through.
function clearShin(p: Float32Array, pose: Pose, bone: number) {
  const knee = V.TransformCoordinates(new V(0, -thigh, 0), pose.bones[bone])
  const ankle = V.TransformCoordinates(new V(0, -thigh - shin, 0), pose.bones[bone])
  const axis = ankle.subtract(knee)
  const inv = 1 / axis.lengthSquared()
  for (let k = 3 * stride * Math.floor(rows * 0.55); k < p.length; k += 3) {
    const x = p[k] - knee.x,
      y = p[k + 1] - knee.y,
      z = p[k + 2] - knee.z
    const t = clamp((x * axis.x + y * axis.y + z * axis.z) * inv)
    const dx = x - axis.x * t,
      dy = y - axis.y * t,
      dz = z - axis.z * t
    const r2 = dx * dx + dy * dy + dz * dz
    if (r2 >= 0.115 * 0.115) continue
    const radius = Math.max(0.0001, Math.sqrt(r2))
    const push = ((0.115 - radius) * (0.5 + 0.5 * ease((0.115 - radius) / 0.04))) / radius
    p[k] += dx * push
    p[k + 1] += dy * push
    p[k + 2] += dz * push
  }
}

export class Robe {
  positions = new Float32Array(count * 3)
  normals = new Float32Array(count * 3)
  colors = new Float32Array(count * 4)
  uvs = new Float32Array(count * 2)
  uvs2 = new Float32Array(count * 2)
  indices = new Uint16Array(columns * rows * 6)
  constructor() {
    let t = 0
    for (let j = 0; j <= rows; j++) {
      const v = this.drop(j)
      for (let i = 0; i <= columns; i++) {
        const k = j * stride + i
        const { angle, edge } = section[i]
        const shade = 1 - 0.19 * Math.exp(-((edge + 1) ** 2)) - 0.11 * ease((v - 0.68) / 0.1)
        this.colors.set([shade, shade, shade, -4], k * 4)
        this.uvs.set([angle * 0.21, v], k * 2)
        if (j && i) {
          this.indices.set([k - stride - 1, k - 1, k, k - stride - 1, k, k - stride], t)
          t += 6
        }
      }
    }
  }
  private drop(j: number) {
    return mix(-0.53, 0.783, j / rows)
  }

  update(pose: Pose, player: Player, windTime: number, wind: number) {
    const positions = this.positions
    const crouch = clamp((1.7 - player.eye) / 0.68)
    const speed = clamp(Math.hypot(player.vx, player.vz) / 4)
    const gust = wind * (0.58 + 0.42 * Math.sin(windTime * 1.7))
    const sideWind = Math.cos(player.yaw + 0.17) * gust
    const frontWind = Math.sin(player.yaw + 0.17) * gust
    for (let j = 0; j <= rows; j++) {
      const v = this.drop(j)
      const left = guide(pose, sides[0].base, -1, v)
      const right = guide(pose, sides[1].base, 1, v)
      const skirt = ease((v + 0.03) / 0.6)
      const loose = ease((v - 0.19) / 0.6)
      const flutter = ease((v + 0.48) / 1.27)
      const knee = Math.exp(-(((v - thigh) / 0.122) ** 2))
      const shoulder = ease((-v - 0.26) / 0.25)
      const width = 0.117 + 0.02 * shoulder + 0.039 * skirt
      const depth = 0.139 - 0.035 * skirt - 0.011 * shoulder
      // Turn the sweep toward the leading boot. The outer folds round the
      // two shins, and the front section spans the gap between them.
      const twist = clamp((right.centre.z - left.centre.z) * 1.7, -1, 1) * skirt
      const cs = Math.cos(twist),
        sn = Math.sin(twist)
      const lap = crouch * Math.exp(-(((v - 0.385) / 0.206) ** 2))
      const sway = speed * Math.sin(player.phase * Math.PI - v * 2.8)
      const billow = Math.sin(windTime * 2.2 + v * 5.3)
      for (let i = 0; i <= columns; i++) {
        const { angle, x, z, edge } = section[i]
        const w = 0.5 + 0.5 * mix(x, clamp(x * 1.95, -1, 1), skirt * 0.84)
        const path =
          angle +
          0.095 * Math.sin(v * 4 + angle * 2) +
          flutter * (sway * 0.095 + sideWind * 0.12 * billow)
        const pleats =
          0.012 * Math.sin(12 * path + 0.9 * Math.sin(v * 4)) +
          0.006 * Math.sin(23 * path + v * 5) +
          0.0028 * Math.cos(37 * path - v * 4)
        const crease = 0.0047 * Math.sin(37 * v + 5 * Math.sin(3 * angle + v)) * (0.65 + knee)
        const outer = ease(edge + 1) * 0.017 + 0.006 * Math.exp(-((edge / 0.92) ** 2))
        const ripple = pleats * (0.89 + skirt * 0.41) + crease + outer
        const nx = mix(left.normal.x, right.normal.x, w)
        const ny = mix(left.normal.y, right.normal.y, w)
        const nz = mix(left.normal.z, right.normal.z, w)
        const offset = z * (depth + ripple - 0.016 * knee * z * z)
        const lateral = (width + ripple) * x * mix(1, 0.3 + 0.7 * x * x, skirt)
        const hang = lap * Math.exp(-((x * 3.2) ** 2))
        const k = (j * stride + i) * 3
        positions[k] =
          mix(left.centre.x, right.centre.x, w) +
          cs * lateral +
          (nx - sn) * offset +
          flutter * (0.017 * sway + 0.027 * sideWind * (1 + 0.41 * billow)) +
          0.013 * Math.sin(7 * v + 0.8) * z
        positions[k + 1] =
          mix(left.centre.y, right.centre.y, w) +
          ny * offset -
          0.152 * hang +
          loose * (0.012 * Math.sin(6 * path) + 0.014 * speed + 0.01 * gust * billow)
        positions[k + 2] =
          mix(left.centre.z, right.centre.z, w) +
          cs * nz * offset +
          sn * lateral -
          0.104 * hang +
          loose * (0.027 * frontWind - 0.024 * speed + 0.012 * billow * gust)
      }
    }
    for (const { base } of sides) clearShin(positions, pose, base + 1)
    this.recomputeNormals()
  }

  // Central differences across the UV seam keep lighting continuous.
  private recomputeNormals() {
    const p = this.positions
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= columns; i++) {
        const k = 3 * (j * stride + i)
        const a = i === 0 ? k + 3 * (columns - 1) : k - 3,
          b = i === columns ? k - 3 * (columns - 1) : k + 3
        const c = j ? k - 3 * stride : k,
          d = j === rows ? k : k + 3 * stride
        const dx = p[b] - p[a],
          dy = p[b + 1] - p[a + 1],
          dz = p[b + 2] - p[a + 2]
        const vx = p[d] - p[c],
          vy = p[d + 1] - p[c + 1],
          vz = p[d + 2] - p[c + 2]
        const nx = vy * dz - vz * dy,
          ny = vz * dx - vx * dz,
          nz = vx * dy - vy * dx
        const scale = 1 / Math.max(1e-10, Math.sqrt(nx * nx + ny * ny + nz * nz))
        this.normals[k] = nx * scale
        this.normals[k + 1] = ny * scale
        this.normals[k + 2] = nz * scale
      }
  }
}
