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
  foldSpacing = 5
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
      const count = folds ? Math.max(1, Math.ceil((y - lastY) / this.foldSpacing)) : 1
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

// A fitted reclamation suit needs its own profile all the way to the
// hip. The travel robe normally conceals most of the upper legs.
const graphite: Fabric = [0.138, 0.143, 0.152, 0]
const gasket: Fabric = [0.071, 0.068, 0.065, 1]
const rib: Fabric = [0.238, 0.236, 0.212, 1]
const metal: Fabric = [0.53, 0.399, 0.243, 1]
const hose: Fabric = [0.273, 0.259, 0.224, 1]
const stitch: Fabric = [0.411, 0.355, 0.266, 0]
function suitLeg(t: Tailor, bone: number, s: number) {
  // Soft trouser skin, padded tassets and a flexible concertina knee.
  t.loft(
    bone,
    graphite,
    [
      [-842, 54, 67],
      [-793, 68, 73],
      [-691, 69, 76],
      [-603, 72, 76, -6],
      [-500, 65, 74],
      [-452, 61, 71],
      [-407, 69, 75],
      [-322, 73, 89],
      [-180, 88, 100],
      [-68, 94, 103],
      [22, 91, 96],
      [47, 62, 66],
    ],
    { folds: 0.35, seed: s, steps: 36, joint: thigh },
  )
  for (let i = 0; i < 6; i++) {
    const y = -504 + i * 21
    t.loft(
      bone,
      i % 3 ? rib : gasket,
      [
        [y, 62, 72],
        [y + 6, 70, 81],
        [y + 16, 73, 85],
        [y + 20, 65, 74],
      ],
      { joint: thigh },
    )
  }
  t.loft(
    bone,
    rib,
    [
      [-503, 35, 18, 68],
      [-467, 54, 33, 66],
      [-423, 53, 33, 68],
      [-397, 42, 15, 74],
    ],
    { joint: thigh, round: 0.72 },
  )
  for (let i = 0; i < 4; i++) {
    const y = -356 + i * 57
    t.loft(
      bone,
      rib,
      [
        [y, 68, 86],
        [y + 13, 78 + i * 4, 94 + i * 4],
        [y + 45, 79 + i * 4, 95 + i * 4],
        [y + 52, 72 + i * 3, 87 + i * 4],
      ],
      { round: 0.73 },
    )
  }
  for (const z of [93, 96]) {
    const points = [
      [-28 * s, -363, z, 4],
      [-32 * s, -303, z + 5],
      [-43 * s, -177, z + 10],
      [-48 * s, -124, z + 9],
    ]
    t.cord(bone, z === 93 ? gasket : stitch, z === 93 ? 9 : 2.5, points)
  }
  // The collector branches stay on the outer leg during a crouch.
  for (let i = 0; i < 2; i++) {
    const points = [
      [s * (78 - i * 18), -95, 66 + 18 * i],
      [s * (74 - i * 18), -128, 79 + 18 * i],
      [s * (64 - i * 17), -242, 73 + 18 * i],
      [s * (58 - i * 16), -317, 72 + 16 * i],
      [s * (54 - i * 16), -372, 51 + 15 * i],
    ]
    t.cord(bone, i ? gasket : hose, 14, points, 12)
    t.cord(bone, metal, 17, points.slice(3))
  }
  t.loft(
    bone,
    gasket,
    [
      [-221, 25, 38, 45, 78 * s],
      [-214, 36, 47, 49, 78 * s],
      [-93, 36, 47, 49, 78 * s],
      [-81, 28, 38, 49, 78 * s],
    ],
    { round: 0.47 },
  )
  for (const y of [-189, -129])
    t.loft(
      bone,
      rib,
      [
        [y, 38, 51, 49, 78 * s],
        [y + 17, 38, 51, 49, 78 * s],
      ],
      { round: 0.46 },
    )
}

function suit(t: Tailor, jacketOnly = false) {
  t.loft(
    0,
    graphite,
    [
      [-87, 124, 91],
      [-41, 162, 108],
      [9, 178, 117],
      [87, 152, 109],
      [161, 144, 114],
      [248, 154, 117],
      [286, 160, 126],
      [395, 181, 129],
      [482, 186, 104],
      [530, 119, 92],
      [568, 93, 85],
    ],
    { folds: 0.254, steps: 48 },
  )
  // Overlapping abdominal folds and a broad cinch with a central seal.
  for (let i = 0; i < 5; i++) {
    const y = 104 + i * 36
    t.loft(
      0,
      rib,
      [
        [y, 147, 114],
        [y + 6, 152, 126 + i],
        [y + 25, 154, 127 + i],
        [y + 30, 151, 119],
      ],
      { round: 0.904, steps: 48 },
    )
  }
  t.loft(
    0,
    gasket,
    [
      [18, 178, 112],
      [25, 184, 131],
      [82, 176, 129],
      [84, 169, 119],
    ],
    { steps: 48 },
  )
  t.loft(
    0,
    rib,
    [
      [29, 184, 132],
      [36, 186, 136],
      [74, 181, 134],
      [78, 174, 122],
    ],
    { steps: 48 },
  )
  t.loft(
    0,
    metal,
    [
      [28, 41, 11, 134],
      [31, 46, 18, 134],
      [78, 46, 18, 134],
      [82, 39, 8, 134],
    ],
    { round: 0.21 },
  )
  t.loft(
    0,
    gasket,
    [
      [34, 35, 5, 151],
      [36, 38, 6, 151],
      [73, 38, 6, 151],
      [76, 35, 5, 151],
    ],
    { round: 0.27 },
  )
  for (const { base: bone, sign: s } of sides) {
    if (!jacketOnly) suitLeg(t, bone, s)
    // Clip the hip feeds to the chest. Brass crimps catch a grazing sun.
    t.cord(
      0,
      hose,
      24,
      [
        [s * 147, 37, 74],
        [s * 144, 74, 86],
        [s * 116, 143, 94],
        [s * 111, 239, 108],
        [s * 125, 326, 115],
        [s * 132, 442, 107],
      ],
      12,
    )
    for (const y of [124, 134, 144, 237, 247])
      t.cord(
        0,
        metal,
        28,
        [
          [s * 115, y, y < 200 ? 95 : 108],
          [s * 115, y + 6, y < 200 ? 95 : 108],
        ],
        12,
      )
    t.loft(
      0,
      graphite,
      [
        [3, 31, 19, 99, 95 * s],
        [6, 41, 36, 99, 95 * s],
        [84, 42, 33, 99, 95 * s],
        [96, 36, 24, 99, 95 * s],
      ],
      { round: 0.39 },
    )
    t.loft(
      0,
      rib,
      [
        [59, 43, 37, 98, 95 * s],
        [72, 43, 37, 98, 95 * s],
      ],
      { round: 0.35 },
    )
    t.loft(
      bone + 3,
      graphite,
      [
        [-585, 43, 45],
        [-533, 54, 58],
        [-449, 59, 67],
        [-336, 51, 55],
        [-249, 61, 65],
        [-134, 64, 68],
        [-54, 84, 88],
        [4, 76, 82],
        [43, 35, 45],
      ],
      { joint: upperArm, folds: 0.214 },
    )
    for (let j = 0; j < 7; j++) {
      const y = -564 + j * 28
      t.loft(
        bone + 3,
        j === 2 ? metal : rib,
        [
          [y, 46 + j, 55 + j],
          [y + 3, 55 + j, 62 + j],
          [y + 24, 56 + j, 63 + j],
          [y + 27, 48 + j, 53 + j],
        ],
        { joint: upperArm },
      )
    }
  }
}

// The open cases carry a jacket on a rigid stand. Reuse the actual
// pattern at a coarser vertical spacing and pose the empty sleeves.
export function displayJacket() {
  const t = new Tailor()
  t.foldSpacing = 17
  suit(t, true)
  for (let i = 0; i < t.uvs2.length; i += 2) {
    const bone = t.uvs2[i]
    if (!bone) continue
    const s = bone === sides[0].base + 3 ? -1 : 1
    const j = 3 * (i / 2)
    const a = 0.125 * s
    for (const vec of [t.positions, t.normals]) {
      const x = vec[j],
        y = vec[j + 1]
      vec[j] = x * Math.cos(a) - y * Math.sin(a)
      vec[j + 1] = y * Math.cos(a) + x * Math.sin(a)
    }
    t.positions[j] += s * 0.201
    t.positions[j + 1] += 0.456
    t.positions[j + 2] += 0.028
  }
  return t
}

export function travelClothes(suited = false) {
  const t = new Tailor()
  if (suited) suit(t)
  for (const { base, sign } of sides) {
    if (!suited) leggings(t, base, sign)
    boots(t, base + 2)
    if (!suited) sleeves(t, base + 3, sign)
    gloves(t, base + 5, sign)
  }
  return t
}
