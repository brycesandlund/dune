import { clearPass, otherHalls, south } from './campaign/atlas.ts'
import { insideValley } from './plateau.ts'
import { type Basin, cellSeed, clamp, noiseSeed, rand, sandSea, smooth } from './geography.ts'

export type Rock = [number, number, number, number, number]
type Noise = ReturnType<typeof noiseSeed>

// Bedrock outcrops are in metres. Frame the landing plain between two
// great escarpments and leave the long western passage open for wormsign.
const start: Rock[] = [
  ...otherHalls.flatMap(({ x, z, turn }): Rock[] => [
    [x, z + 115 * turn, 256, 213, 376],
    [x + 170, z + 124 * turn, 158, 202, 337],
    [x - 160, z + 75 * turn, 134, 149, 259],
  ]),
  [south.x - 421, south.z + 109, 163, 219, 384],
  [south.x - 395, south.z - 146, 184, 163, 284],
  [south.x - 237, south.z + 395, 257, 140, 265],
  [south.x + 189, south.z + 448, 229, 152, 184],
  [south.x - 17, south.z - 522, 281, 197, 421],
  [422, 558, 247, 212, 432],
  [314, 474, 161, 132, 296],
  [258, 501, 94, 139, 338],
  [179, 483, 76, 78, 184],
  [114, 462, 28, 46, 118],
  [520, 443, 139, 132, 225],
  [651, 672, 184, 219, 332],
  [832, 812, 281, 177, 488],
  [-784, 856, 330, 257, 516],
  [-582, 694, 213, 133, 282],
  [-440, 631, 107, 91, 162],
  [-952, 691, 194, 171, 374],
  [-412, -340, 173, 161, 226],
  [-352, -278, 97, 82, 241],
  [-270, -211, 64, 54, 126],
  [-501, -553, 203, 173, 175],
  [318, -909, 318, 213, 538],
  [478, -838, 164, 212, 427],
  [128, -816, 174, 121, 309],
  [241, -661, 125, 114, 185],
  [1223, -354, 265, 228, 472],
  [1003, -302, 123, 136, 264],
  [892, -255, 82, 78, 151],
  [-1172, -375, 125, 167, 342],
  [-1292, -254, 173, 205, 477],
  // The western tableland rises in tiers behind the high citadel.
  [-4895, 164, 218, 410, 674],
  [-5070, 469, 304, 331, 875],
  [-4910, 776, 199, 309, 501],
  [-5010, -510, 321, 457, 796],
  [-4690, -1023, 387, 254, 648],
  [-4742, 1202, 214, 295, 576],
  [-4437, 1588, 419, 245, 904],
  [-4254, 1441, 181, 143, 586],
  [-4020, 1546, 349, 175, 456],
  [-3457, 1712, 395, 333, 659],
  [-2980, 1570, 242, 207, 490],
  [-3816, -1088, 307, 247, 628],
  [-2721, -1141, 354, 296, 672],
  [-3151, -1190, 258, 296, 748],
  [-2197, -1173, 371, 282, 964],
  [-1675, -1157, 255, 293, 576],
  [-2365, 1713, 416, 303, 893],
  [-1868, 1614, 309, 249, 549],
  [-3587, -1138, 268, 243, 929],
]

// The halo covers the maximum offset of a subsidiary crag, its full
// talus apron, and the scattered stones. The same candidates feed both
// the far silhouettes and the detailed collision and sunlight grids.
export function formations(
  seed: number,
  cx: number,
  cz: number,
  sites: Basin[],
  noise: Noise,
  reach: number,
) {
  const rocks = start.filter(
    ([x, z, rx, rz]) =>
      !sites
        .slice(2)
        .some(
          (site) =>
            Math.hypot(x - site.x, z - site.z) < site.length * 0.56 + Math.max(rx, rz) * 1.55 + 44,
        ),
  )
  const cell = 1120
  const extent = reach + 915
  for (let j = Math.floor((cz - extent) / cell); j <= Math.floor((cz + extent) / cell); j++)
    for (let i = Math.floor((cx - extent) / cell); i <= Math.floor((cx + extent) / cell); i++) {
      const dice = rand(cellSeed(seed, i, j))
      if (dice() < 0.16) continue
      const x = (i + 0.16 + 0.68 * dice()) * cell,
        z = (j + 0.16 + 0.68 * dice()) * cell
      if (Math.max(Math.abs(x), Math.abs(z)) < 1490 || sandSea(noise, x, z) > 0.66) continue
      const angle = dice() * Math.PI,
        count = 3 + Math.floor(dice() * 4)
      const scale = 0.65 + 0.58 * dice()
      for (let n = 0; n < count; n++) {
        const u = n / (count - 1) - 0.5
        const offset = u * 610
        const size = scale * (1 - 0.93 * Math.abs(u))
        const width = size * (116 + 109 * dice())
        const rock: Rock = [
          x + offset * Math.cos(angle) + dice() * 80 - 40,
          z + offset * Math.sin(angle) + dice() * 80 - 40,
          width,
          width * (0.64 + 0.49 * dice()),
          size * (224 + 310 * dice()),
        ]
        const apron = 1.47 * Math.max(rock[2], rock[3]) + 31
        if (
          !clearPass(rock[0], rock[1], apron) &&
          !otherHalls.some((b) => Math.hypot(b.x - rock[0], b.z - rock[1]) < 250 + apron) &&
          !insideValley(rock[0], rock[1], apron * 0.46) &&
          !sites.some(
            (site) => Math.hypot(rock[0] - site.x, rock[1] - site.z) < site.length * 0.66 + apron,
          )
        )
          rocks.push(rock)
      }
    }
  return rocks.filter(
    ([x, z, rx, rz]) =>
      Math.abs(x - cx) < reach + Math.max(rx * 1.8 + 50, rx + 140) &&
      Math.abs(z - cz) < reach + Math.max(rz * 1.8 + 50, rz + 140),
  )
}

// Evaluate the same signed height on both grids. A cap of harder rock
// protects tilted beds, broken into fins by vertical gullies, with a
// long talus slope that dies below the dune floor before the mesh ends.
export function crag(noise: Noise, x: number, z: number, u: number, v: number, top: number) {
  if (u * u + v * v > 2.92) return -95
  const a = noise(x * 0.0092 + 52, z * 0.0092)
  const b = noise(x * 0.023, z * 0.023 + 4)
  const c = noise(x * 0.053 + 7, z * 0.053)
  const d = noise(x * 0.122, z * 0.122)
  const shoulder = Math.cbrt(Math.abs(u * u * u) + Math.abs(v * v * v))
  const flutes = Math.abs(b + 0.31 * c + 0.117 * d)
  const r = shoulder + 0.166 * a + 0.055 * c + 0.018 * d + 0.165 * flutes
  const apron = smooth(clamp((1.49 - r) / 0.93))
  const face = smooth(clamp((1.008 - r) / 0.49))
  const step = smooth(clamp((0.91 - r) / 0.18))
  const crest = smooth(clamp((0.67 - r) / 0.39))
  const beds = 0.3 * apron + 0.315 * face + 0.19 * step + 0.195 * crest
  const height =
    top * beds * (1.067 - 0.15 * u + 0.08 * v + 0.127 * a - 0.136 * flutes + 0.052 * c + 0.018 * d)
  // Keep strata in world units so they join through neighbouring buttresses.
  const strata = height + 0.15 * x - 0.093 * z
  const lip = 1.11 * Math.sin(strata * 0.318) + 0.41 * Math.sin(strata * 0.89)
  const shelf = smooth(clamp((height - 23) / 56))
  const ledges = 3.06 * Math.sin(strata * 0.113 + c) + 0.85 * Math.sin(strata * 0.532)
  return height + lip + shelf * ledges + Math.min(0, 1.12 - shoulder) * 128 - 12
}
