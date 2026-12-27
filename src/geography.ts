import { reserveBasin, trail } from './campaign/atlas.ts'
import { insideValley } from './plateau.ts'

export function cellSeed(seed: number, x: number, z: number) {
  let n = seed ^ Math.imul(x, 0x9e3779b1) ^ Math.imul(z, 0x85ebca77)
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return n ^ (n >>> 16)
}
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (t: number) => t * t * (3 - 2 * t)
export const rand = (seed: number) => () => {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
  return seed / 4294967296
}

export function noiseSeed(seed: number) {
  const random = rand(seed)
  const values = Float32Array.from({ length: 65536 }, () => random() * 2 - 1)
  return function noise(x: number, z: number) {
    const a = Math.floor(x),
      b = Math.floor(z),
      u = smooth(x - a),
      v = smooth(z - b)
    const l = a & 255,
      r = (a + 1) & 255,
      i = (b & 255) << 8,
      j = ((b + 1) & 255) << 8
    return mix(mix(values[i + l], values[i + r], u), mix(values[j + l], values[j + r], u), v)
  }
}

type Noise = ReturnType<typeof noiseSeed>

// Each pan has an uninterrupted apron wide enough to turn a 120 x 40 m
// crawler. Its windward and leeward margins dissolve into the local dunes.
function basin(
  x: number,
  z: number,
  length: number,
  width: number,
  angle: number,
  rich: boolean,
  noise: Noise,
) {
  return {
    x,
    z,
    length,
    width,
    angle,
    cos: Math.cos(angle),
    sin: Math.sin(angle),
    rich,
    // The first wreck is always the courier. Elsewhere the pan location
    // selects the abandoned site so its drifts match the wreckage.
    yard:
      x === 224
        ? ('tower' as const)
        : (['derelict', 'traps', 'tower'] as const)[Math.abs(cellSeed(402, x, z)) % 3],
    level: 5 + 12 * noise(x * 0.0027 + 41, z * 0.0027),
  }
}
export type Basin = ReturnType<typeof basin>
// The salvaged courier and windtraps have Fremen keepers. Refineries,
// industrial wrecks and operating spice beds change hands with the city.
export const fremenCamp = (site: Basin) => !site.rich && (site.x === 224 || site.yard === 'traps')

export const courierBasin = (noise: Noise) => basin(224, -193, 266, 202, 0.24, false, noise)

// Hand-frame the first two vistas around the original sandstone groups.
// Beyond them, sites are owned by world cells, independent of travel order.
export function basinsIn(seed: number, cx: number, cz: number, reach: number, noise: Noise) {
  const sites = [basin(-173, 348, 244, 188, -0.22, true, noise), courierBasin(noise)]
  const spacing = 1380
  for (let j = Math.floor((cz - reach) / spacing); j <= Math.floor((cz + reach) / spacing); j++)
    for (let i = Math.floor((cx - reach) / spacing); i <= Math.floor((cx + reach) / spacing); i++) {
      const dice = rand(cellSeed(seed ^ 0x71ea5, i, j))
      if (dice() < 0.14) continue
      const x = (i + 0.36 + 0.28 * dice()) * spacing,
        z = (j + 0.36 + 0.28 * dice()) * spacing
      if (Math.max(Math.abs(x), Math.abs(z)) < 1330) continue
      // Keep the whole mining apron off the city plateau.
      if (insideValley(x, z, 612) || reserveBasin(x, z)) continue
      sites.push(
        basin(x, z, 300 + 165 * dice(), 224 + 70 * dice(), Math.PI * dice(), dice() < 0.43, noise),
      )
    }
  return sites
}

export function flatAt(sites: Basin[], noise: Noise, x: number, z: number) {
  for (let i = 0; i < sites.length; i++) {
    const site = sites[i]
    const dx = x - site.x,
      dz = z - site.z
    if (Math.abs(dx) > site.length || Math.abs(dz) > site.length) continue
    const u = (site.cos * dx + site.sin * dz) / site.length,
      v = (site.cos * dz - site.sin * dx) / site.width
    const r2 = u * u + v * v
    if (r2 >= 1) continue
    const r = Math.sqrt(r2)
    const shore = 0.105 * noise(x * 0.011, z * 0.011) + 0.038 * noise(x * 0.029, z * 0.029)
    // The perturbation vanishes at the outer boundary, preserving the
    // derivative there. A broad centre keeps large equipment off slip faces.
    const t = clamp((1 - r) / 0.48)
    const weight = smooth(clamp(t + 4 * t * (1 - t) * shore))
    return { site, weight, r }
  }
}

// Sand piled against buried ribs and the windward side of the machinery.
// This is part of the collision surface as well as the rendered ground.
function drifts(noise: Noise, x: number, z: number, site: Basin) {
  if (site.rich || site.yard === 'tower') return 0
  const a = x - site.x,
    b = z - site.z
  if (Math.abs(a) > 146 || Math.abs(b) > 146) return 0
  const u = site.cos * a + site.sin * b,
    v = site.cos * b - site.sin * a
  const pile = (cx: number, cz: number, length: number, width: number) => {
    const q = Math.max(0, 1 - ((u - cx) / length) ** 2 - ((v - cz) / width) ** 2)
    return q * q
  }
  const ripple = 1 + 0.18 * noise(x * 0.1, z * 0.1)
  if (site.yard === 'traps')
    return (
      ripple *
      (2.8 * pile(-50, 17, 31, 17) +
        3.7 * pile(-36, 61, 45, 19) +
        2.2 * pile(25, 69, 30, 18) +
        1.8 * pile(87, 3, 22, 14))
    )
  return (
    ripple *
    (2.82 * pile(-73, 13, 24, 21) +
      2.6 * pile(-36, 10, 29, 15) +
      3.9 * pile(11, 54, 50, 22) +
      3.2 * pile(83, 37, 21, 46) +
      1.7 * pile(-14, 10, 17, 13))
  )
}

export function floorHeight(noise: Noise, x: number, z: number, site: Basin) {
  // Low swells, a shallow crossfall and a few centimetres of wind scour.
  return (
    site.level +
    drifts(noise, x, z, site) +
    0.005 * (x - site.x) +
    0.72 * noise(x * 0.012, z * 0.012) +
    0.14 * noise(x * 0.032, z * 0.032) +
    0.032 * noise(x * 0.092, z * 0.092)
  )
}

export function mineral(
  noise: Noise,
  x: number,
  z: number,
  flat: NonNullable<ReturnType<typeof flatAt>>,
) {
  const warp = noise(x * 0.028 + 73, z * 0.031)
  const lode = noise(x * 0.009, z * 0.021 + warp * 0.54)
  const veins = noise(x * 0.035, z * 0.095 - x * 0.021 + warp)
  const margin = smooth(clamp((0.82 - flat.r + 0.14 * lode + 0.07 * warp) / 0.34))
  return margin * flat.weight * clamp(0.68 + 0.32 * lode + 0.23 * warp + 0.17 * veins)
}

// Deep sedimentary troughs run for kilometres. Avoid scaling world
// coordinates by the changing depth, which would pinch distant crests.
export function sandSea(noise: Noise, x: number, z: number) {
  return smooth(
    clamp(
      0.51 + 1.34 * noise(x * 0.00104 - 7, z * 0.00079 + 83) + 0.34 * noise(x * 0.002, z * 0.002 + 71),
    ),
  )
}

// One continuous channel carries habitat up to full depth, then the
// strength of compacted drum sand. Both ranges survive bilinear filtering.
// Rock shelves clamp the entire profile, including any overlying crust.
export const DEEP = 170
export function substrate(noise: Noise, x: number, z: number, depth: number) {
  // The crossing outpost sits at a permanent pocket of deep sand.
  // Feather the boundary so the chart and the actual thumper agree.
  if (Math.abs(x - trail.x) < 390 && Math.abs(z - trail.z) < 390) {
    depth = Math.max(depth, 0.849 * smooth(clamp((390 - Math.hypot(x - trail.x, z - trail.z)) / 193)))
  }
  // Narrow, winding channels of deep sediment cross the shallows between
  // large sand seas. Bedrock, urban foundations and shelves still win.
  if (depth < 0.85) {
    const channel = Math.abs(noise(x * 0.00191 + 28, z * 0.00136 - 41))
    depth = Math.max(depth, 0.85 * smooth(clamp((0.195 - channel) / 0.11)))
  }
  if (depth <= 0.86) return (DEEP * depth) / 0.86
  const compact = noise(x * 0.019 + 68, z * 0.024) + 0.34 * noise(x * 0.066, z * 0.066)
  const drum = smooth(clamp((compact - 0.44) * 3.7)) * smooth((depth - 0.86) / 0.14)
  return DEEP + (255 - DEEP) * drum
}
