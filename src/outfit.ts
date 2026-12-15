import { Vector3 as V } from '@babylonjs/core/Maths/math.vector.js'
import { bootOrigin, sides, thigh, upperArm } from './pose.ts'
import { clamp, mix, smooth } from './terrain.ts'

// Tailoring dimensions in mm. Each horizontal section records the height,
// half-width, half-depth and optional offsets and ambient occlusion.
type Ring = [y: number, width: number, depth: number, z?: number, x?: number, shade?: number]
type Fabric = [red: number, green: number, blue: number, finish: number]
type Detail = {
  steps?: number
  folds?: number
  round?: number
  joint?: number
  seam?: number
  seed?: number
}
const linen: Fabric = [0.912, 0.846, 0.702, 0]
const mantle: Fabric = [1, 1, 1, -3]
const leather: Fabric = [0.314, 0.214, 0.14, 1],
  welt: Fabric = [0.18, 0.127, 0.095, 1]
const suede: Fabric = [0.4, 0.3, 0.207, 1],
  cord: Fabric = [0.6, 0.495, 0.355, 0]
const tau = Math.PI * 2

// The first and last column of each tube have different weave
// coordinates but share their normal, including on raised garment seams.
class Tailor {
  positions: number[] = []
  normals: number[] = []
  indices: number[] = []
  uvs: number[] = []
  uvs2: number[] = []
  colors: number[] = []
  private strip(bone: number, fabric: Fabric, rows: V[][], shade: number[][], joint = 0) {
    const boot = sides.some(({ base }) => bone === base + 2)
    const columns = rows[0].length
    const stride = columns + 1
    const length = new Float32Array(columns)
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j]
      let u = 0
      for (let i = 0; i <= columns; i++) {
        const k = i % columns,
          p = row[k],
          prev = row[(k + columns - 1) % columns]
        const across = row[(k + 1) % columns].subtract(prev)
        const up = rows[Math.min(rows.length - 1, j + 1)][k].subtract(rows[Math.max(0, j - 1)][k])
        const normal = V.Cross(across, up).normalize()
        const index = this.positions.length / 3
        if (j && i)
          this.indices.push(
            index - stride - 1,
            index - stride,
            index,
            index - stride - 1,
            index,
            index - 1,
          )
        if (i) u += V.Distance(prev, p)
        if (j && i < columns) length[k] += V.Distance(rows[j - 1][k], p)
        if (boot) {
          this.positions.push(p.x * 0.001, p.y * 0.001 + bootOrigin.y, p.z * 0.001 + bootOrigin.z)
          this.uvs2.push(bone - 1, 1 - smooth(clamp((p.y - 77) / 98)))
        } else {
          this.positions.push(p.x * 0.001, p.y * 0.001, p.z * 0.001)
          this.uvs2.push(bone, joint ? smooth(clamp(0.5 + (-p.y * 0.001 - joint) / 0.155)) : 0)
        }
        this.normals.push(normal.x, normal.y, normal.z)
        if (fabric === mantle) this.uvs.push((i / columns) * 0.7, p.y * 0.001)
        else this.uvs.push(u * 0.001, length[k] * 0.001)
        const occlusion = shade[j][k]
        this.colors.push(fabric[0] * occlusion, fabric[1] * occlusion, fabric[2] * occlusion, fabric[3])
      }
    }
  }
  loft(bone: number, fabric: Fabric, profile: Ring[], detail: Detail = {}) {
    const { steps = 32, folds = 0, round = 1, joint = 0, seam = 0, seed = 0 } = detail
    const rows: V[][] = [],
      shade: number[][] = []
    const shape = (v: number) => Math.sign(v) * Math.abs(v) ** round
    for (let j = 0; j < profile.length; j++) {
      const [y, w, d, z = 0, x = 0, ao = 1] = profile[j]
      const [lastY, lastW, lastD, lastZ = 0, lastX = 0, lastAo = 1] = profile[Math.max(j - 1, 0)]
      const count = folds ? Math.max(1, Math.ceil((y - lastY) / 5)) : 1
      for (let m = 1; m <= count; m++) {
        const t = m / count,
          h = mix(lastY, y, t),
          width = mix(lastW, w, t),
          depth = mix(lastD, d, t)
        const row: V[] = [],
          color: number[] = []
        for (let i = 0; i < steps; i++) {
          const a = (tau * i) / steps - Math.PI,
            phase = a + seed
          let bump = 0
          if (folds) {
            // Long tension lines broken up by short diagonal compression
            // folds that collect at the knee, ankle, waist and elbow.
            const crease = joint
              ? Math.exp(-(((h + joint * 1000) / 93) ** 2))
              : Math.exp(-(((h - 140) / 69) ** 2))
            const pull = h * 0.014 + 1.8 * Math.sin(phase * 2 + h * 0.007)
            const wave = h * 0.083 + 3 * Math.sin(phase + h * 0.019) + 1.2 * Math.cos(3 * a + h * 0.012)
            const gather = Math.sin(wave) + 0.48 * Math.sin(1.54 * wave + 2 * Math.cos(a * 2))
            const long = Math.sin(6 * phase + pull * 0.64) + 0.55 * Math.sin(11 * phase + 0.8 * pull)
            const end = Math.exp(-(((h - profile[0][0]) / 85) ** 2))
            bump =
              folds *
              (long * 2.35 +
                gather * (1.42 + crease * 3 + end * 2.6) +
                1.15 * Math.sin(3 * a + h * 0.038))
          }
          const line = seam * Math.exp(-((Math.cos(a) * 15) ** 2))
          // A hanging sleeve is deepest below the forearm. Long folds run
          // from the dropped shoulder to a broad, turned-back opening.
          if (fabric === mantle) {
            bump *= 0.45
            bump +=
              6 * Math.sin(8 * a + 0.7 * Math.sin(h * 0.011) + seed) + 3 * Math.cos(13 * a - 0.014 * h)
          }
          const px = mix(lastX, x, t) + shape(Math.sin(a)) * (width + bump + line)
          const pz = mix(lastZ, z, t) + shape(Math.cos(a)) * (depth + bump + line)
          const py = fabric === mantle ? h + 8 * Math.sin(a + seed) + 4 * Math.cos(3 * a) : h
          row.push(new V(px, py, pz))
          color.push(mix(lastAo, ao, t) * clamp(1 + bump * 0.017 - line * 0.072, 0.57, 1.09))
        }
        rows.push(row)
        shade.push(color)
      }
    }
    this.strip(bone, fabric, rows, shade, joint)
    return rows
  }
  // Round piping, laces, stitching and small metalwork.
  cord(bone: number, fabric: Fabric, diameter: number, path: number[][], steps = 8) {
    const rows: V[][] = [],
      shade: number[][] = []
    const points = path.map(([x, y, z]) => new V(x, y, z))
    let right = V.Up()
    for (let j = 0; j < points.length; j++) {
      const tangent = points[Math.min(j + 1, points.length - 1)]
        .subtract(points[Math.max(0, j - 1)])
        .normalize()
      if (Math.abs(V.Dot(tangent, right)) > 0.98) right = V.Right()
      const front = V.Cross(right, tangent).normalize()
      right = V.Cross(tangent, front).normalize()
      rows.push(
        Array.from({ length: steps }, (_, i) => {
          const a = (i * tau) / steps
          const radius = (path[j][3] ?? diameter) * 0.5
          return points[j].add(right.scale(radius * Math.sin(a))).add(front.scale(radius * Math.cos(a)))
        }),
      )
      shade.push(Array(steps).fill(1))
    }
    this.strip(bone, fabric, rows, shade)
  }
}

// Only the lower legs are exposed when a stride parts the hem.
function leggings(t: Tailor, bone: number, sign: number) {
  t.loft(
    bone,
    [0.365, 0.273, 0.201, 0],
    [
      [-847, 58, 62, 0, 0, 0.61],
      [-827, 70, 72],
      [-804, 73, 77],
      [-773, 65, 70, 0, 0, 0.8],
      [-744, 73, 75],
      [-699, 65, 73, -4],
      [-578, 68, 80, -6, 0, 0.67],
      [-457, 65, 68, 0, 0, 0.5],
      [-360, 58, 66, 0, 0, 0.4],
    ],
    { steps: 36, joint: thigh, folds: 0.74, seed: sign },
  )
}

function boots(t: Tailor, bone: number) {
  const shape = { round: 0.7, steps: 48 }
  t.loft(
    bone,
    welt,
    [
      [0, 57, 141],
      [4, 65, 151],
      [22, 66, 153],
      [27, 63, 150],
    ],
    shape,
  )
  t.loft(
    bone,
    leather,
    [
      [21, 65, 151],
      [24, 67, 153],
      [29, 66, 151],
      [31, 59, 146],
    ],
    shape,
  )
  t.loft(
    bone,
    suede,
    [
      [29, 62, 147],
      [47, 62, 145],
      [63, 61, 136, -4],
      [74, 60, 125, -11],
      [82, 59, 109, -24],
      [93, 58, 91, -42],
      [118, 58, 77, -56],
      [151, 55, 62, -65],
      [173, 49, 53, -69],
      [189, 42, 46, -69],
      [190, 1, 1, -69],
    ],
    shape,
  )
  // Double toe seam, quarter panels and crossed laces over the tongue.
  for (const z of [79, 84])
    t.cord(bone, z === 79 ? welt : cord, 2.3, [
      [-62, 42, z - 17],
      [-59, 64, z - 10],
      [-50, 77, z - 4],
      [-30, 83, z],
      [0, 84, z + 6],
      [30, 83, z],
      [50, 77, z - 4],
      [59, 64, z - 10],
      [62, 42, z - 17],
    ])
  for (const s of [-1, 1]) {
    t.cord(bone, leather, 8, [
      [s * 61, 34, -4],
      [s * 51, 74, 21],
      [s * 29, 88, 65],
      [s * 27, 102, 37],
      [s * 27, 123, 18],
      [s * 29, 153, 6],
      [s * 26, 166, -25],
    ])
    for (let i = 0; i < 4; i++) {
      const y = [88, 98, 113, 132, 151],
        z = [67, 45, 27, 14, 7]
      t.cord(bone, cord, 4.5, [
        [s * 31, y[i] - 5, z[i] - 5],
        [s * 24, y[i] + 2, z[i] + 1],
        [0, (y[i] + y[i + 1]) / 2 + 6 + s * 2, (z[i] + z[i + 1]) / 2 + 6],
        [-s * 24, y[i + 1] + 2, z[i + 1] + 1],
        [-s * 31, y[i + 1] - 4, z[i + 1] - 4],
      ])
    }
  }
}

function sleeves(t: Tailor, bone: number, sign: number) {
  // Fine inner sleeve emerges beneath the open mantle.
  t.loft(
    bone,
    linen,
    [
      [-583, 33, 39, 0, 0, 0.68],
      [-578, 52, 58],
      [-566, 56, 60],
      [-552, 54, 59],
      [-529, 59, 65],
      [-514, 67, 68],
      [-493, 69, 71, 0, 0, 0.82],
      [-460, 65, 71, 0, 0, 0.58],
      [-365, 61, 67],
    ],
    { steps: 40, folds: 0.56, seed: sign, joint: upperArm },
  )
  t.loft(
    bone,
    mantle,
    [
      [-509, 94, 118, -38, 0, 0.51],
      [-506, 103, 132, -44],
      [-494, 105, 134, -44],
      [-453, 107, 139, -49],
      [-390, 109, 148, -54],
      [-336, 111, 151, -56],
      [-301, 112, 152, -55],
      [-238, 116, 148, -46],
      [-167, 119, 143, -33],
      [-75, 121, 130, -17],
      [0, 116, 118],
      [57, 84, 95],
      [85, 24, 32],
    ],
    { steps: 60, joint: upperArm, seed: sign * 1.75, folds: 1.14, seam: 1.5 },
  )
}

function gloves(t: Tailor, bone: number, sign: number) {
  // Soft driver's gloves. The fingers close progressively towards the
  // palm, with the index finger resting further forward than the others.
  t.loft(
    bone,
    leather,
    [
      [-113, 13, 34, -4],
      [-95, 22, 44, -3],
      [-71, 23, 46, -2],
      [-49, 24, 43, 1],
      [-24, 27, 38],
      [-7, 25, 34],
      [15, 30, 38],
      [34, 34, 40],
      [54, 34, 35],
      [57, 2, 2],
    ],
    { round: 0.83, folds: 0.19, seed: sign },
  )
  t.loft(bone, welt, [
    [-14, 26, 36],
    [-11, 28, 38],
    [4, 29, 38],
    [7, 26, 35],
  ])
  for (let i = 0; i < 4; i++) {
    const z = 30 - 20 * i,
      length = [79, 85, 78, 63][i],
      w = 11.8 - 0.6 * i
    const y = -88 + (i === 3 ? 3 : 0)
    const curl = (x: number) => -sign * (x * (0.75 + 0.142 * i) + i * 1.6)
    const tip = y - length + 3 * i
    t.cord(
      bone,
      leather,
      w * 2,
      [
        [0, y + 13, z, 2 * w],
        [curl(2), y - 8, z, 2.12 * w],
        [curl(6), y - 18, z, 1.92 * w],
        [curl(10), tip + 37, z, 2.04 * w],
        [curl(16), tip + 25, z, 1.88 * w],
        [curl(24), tip + 14, z, 1.96 * w],
        [curl(32), tip + 7, z, 1.76 * w],
        [curl(40), tip + 4, z, 1.69 * w],
        [curl(45), tip + 3, z, 1.33 * w],
        [curl(49), tip + 2, z, 4],
      ],
      16,
    )
    if (i < 3) {
      const seam = z - 10
      t.cord(bone, suede, 2.5, [
        [sign * 26, -19, seam * 0.54],
        [sign * 25, -48, seam * 0.73],
        [sign * 23, -72, seam * 0.93],
        [sign * 20, -92, seam],
      ])
    }
  }
  t.loft(
    bone,
    leather,
    [
      [-120, 3, 4, 43, -sign * 44],
      [-115, 10, 11, 46, -sign * 43],
      [-98, 12, 13, 50, -sign * 40],
      [-82, 12, 12, 51, -sign * 34],
      [-69, 14, 15, 47, -sign * 30],
      [-54, 18, 19, 39, -sign * 23],
      [-42, 17, 19, 29, -sign * 18],
      [-19, 11, 12, 20, -sign * 14],
    ],
    { steps: 24 },
  )
}

export function travelClothes() {
  const t = new Tailor()
  for (const { base, sign } of sides) {
    leggings(t, base, sign)
    boots(t, base + 2)
    sleeves(t, base + 3, sign)
    gloves(t, base + 5, sign)
  }
  return t
}
