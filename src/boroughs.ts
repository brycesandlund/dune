import { cellSeed, rand } from './geography.ts'
import { wards } from './plateau.ts'

export interface Ward {
  i: number
  j: number
  x: number
  z: number
  key: string
}
export const citadelX = -2160
export const boroughs: Ward[] = []
for (let i = 0; i < 12; i++)
  for (let j = -3; j < 3; j++) {
    // Leave the old court intact. Four western blocks form one acropolis.
    if ((j === -1 || j === 0) && (i < 4 || i === 9 || i === 10)) continue
    boroughs.push({
      i,
      j,
      x: 405 - i * wards.width,
      z: (j + 0.5) * wards.depth,
      key: 'Ward ' + i + '/' + j,
    })
  }

// Start with the block enclosed by the processional avenues. Streets
// split the largest remaining plot along either axis. Each cut stops at
// an older wall, forming short alleys and T junctions instead of a grid.
// Survey, collision, distant roofs and close facades use the same lots.
export function parcels({ i, j }: Ward) {
  const random = rand(cellSeed(4523, i, j))
  // Align both outer gates with the north/south road into the old court.
  const left = -135 + (i === 11 ? 54 : i === 1 ? 28 : 6)
  const right = 135 - (i === 0 ? 86 : i === 2 ? 28 : 6)
  const margin = 57 + (3 * wards.depth - wards.side)
  const low =
    -wards.depth / 2 +
    (j === -3 ? margin : j === 0 ? (i === 8 || i === 7 ? 63 : 25) : j === 1 && i < 4 ? 18 : 6)
  const high =
    wards.depth / 2 -
    (j === 2 ? margin : j === -1 ? (i === 8 || i === 7 ? 63 : 25) : j === -2 && i < 4 ? 18 : 6)
  const west = i > 6
  const dense = Math.abs(j + 0.5) < 1 || random() > 0.55
  const result: { x: number; z: number; w: number; d: number; h: number; kind: number; seed: number }[] =
    []
  const lot = (x: number, z: number, w: number, d: number) => ({
    x,
    z,
    w,
    d,
    weight: w * d * (0.76 + 0.52 * random()),
  })
  const lots = [lot(left, low, right - left, high - low)]
  // Some neighbourhoods grew around a single large civic site. Keep a
  // parcel from an early split intact and pack the lanes around it.
  const reserve = rand(cellSeed(340, i, j + 16))
  const civic = (i >= 4 && i < 10 && Math.abs(j + 0.5) < 1) || reserve() < 0.41
  const phase = 5 + Math.floor(5 * reserve())
  let main: ReturnType<typeof lot> | undefined
  const count = Math.round(((right - left) * (high - low)) / (dense ? 1730 : 2870))
  for (let n = 1; n < count; n++) {
    let at = -1
    for (let k = 0; k < lots.length; k++) {
      const p = lots[k]
      if (p === main || (p.w < 42 && p.d < 46)) continue
      if (at < 0 || p.weight > lots[at].weight) at = k
    }
    if (at < 0) break
    if (civic && n === phase && Math.min(lots[at].w, lots[at].d) > 60) {
      main = lots[at]
      continue
    }
    const { x, z, w, d } = lots[at]
    const cross = d < 46 || (w >= 42 && w > (0.73 + random() * 0.62) * d)
    const ratio = 0.302 + 0.396 * random()
    if (cross) {
      const r = Math.max(21, Math.min(w - 21, w * ratio))
      lots[at] = lot(x, z, r, d)
      lots.push(lot(x + r, z, w - r, d))
    } else {
      const r = Math.max(23, Math.min(d - 23, d * ratio))
      lots[at] = lot(x, z, w, r)
      lots.push(lot(x, z + r, w, d - r))
    }
  }
  const terraced = west || random() < 0.37
  for (const [k, p] of lots.entries()) {
    // Inset each property independently. Narrow passages can lead
    // into open plazas; keep a wider lane between adjoining districts.
    const gap = 2.13 + random() ** 3 * 4.9
    const w = p.w - gap,
      d = p.d - 2.52 - random() ** 2 * 4.58
    const x = p.x + p.w * 0.5,
      z = p.z + p.d * 0.5
    if (p === main) {
      const kind = 10 + ((i + 2 * (j + 4)) % 3)
      const h = kind === 11 ? 20 + 23 * reserve() : 34 + 42 * reserve()
      result.push({ x, z, w, d, h, kind, seed: cellSeed(512 + i, k, j) })
      continue
    }
    if (random() < 0.027) continue
    const kind = Math.floor(random() * 10)
    const height = (dense ? 6.2 : 8.9) + (dense ? 23 : 36) * random() ** 1.75 + (west ? 1.6 : 0)
    const step =
      0.93 +
      0.24 * Math.sin(0.83 * i + j * 0.94) +
      0.16 * Math.cos(0.056 * x + 0.04 * z) +
      (0.19 * Math.abs(j + 0.5)) / 2.5
    // Windcatchers punctuate the skyline. Low compounds share walls
    // and roof levels on each side of the high palace.
    const tower = kind === 0 && w > 25 && d > 27 && random() < 0.38
    const drift =
      0.82 + 0.26 * Math.cos((x + 0.73 * z) * 0.036 + i * 2.19) + 0.11 * Math.sin(z * 0.029 - j)
    const h = tower
      ? 46 + random() * 76
      : Math.max(7.7, height * step * (terraced ? 0.85 : 1.18) * drift)
    result.push({ x, z, w, d, h, kind, seed: cellSeed(491 + 17 * i + j, k, 33) })
  }
  return result
}
