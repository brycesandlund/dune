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

// Streets follow the main axes, but the lots in each row share irregular
// boundaries. Build deterministically so distant roofs, close detail,
// ground collision and the aftermath always refer to the same building.
export function parcels({ i, j }: Ward) {
  const random = rand(cellSeed(4523, i, j))
  const left = -135 + (i === 11 ? 54 : 6)
  const right = 135 - (i === 0 ? 86 : 6)
  const low =
    -177.5 + (j === -3 ? 57 : j === 0 ? (i === 8 || i === 7 ? 63 : 25) : j === 1 && i < 4 ? 18 : 6)
  const high =
    177.5 - (j === 2 ? 57 : j === -1 ? (i === 8 || i === 7 ? 63 : 25) : j === -2 && i < 4 ? 18 : 6)
  const west = i > 6
  const dense = Math.abs(j + 0.5) < 1 || random() > 0.55
  const rows = dense ? 7 : 5
  const result: { x: number; z: number; w: number; d: number; h: number; kind: number; seed: number }[] =
    []
  const offset = random() * 0.144
  let z = low
  for (let r = 0; r < rows; r++) {
    const depth = ((high - z) / (rows - r)) * (r === rows - 1 ? 1 : 0.847 + 0.306 * random())
    const count = Math.max(3, Math.round((right - left) / (dense ? 40 : 53) + random() - 0.5))
    let x = left
    for (let k = 0; k < count; k++) {
      const width = ((right - x) / (count - k)) * (k === count - 1 ? 1 : 0.76 + 0.48 * random())
      const w = width - (3.4 + random() * 4.2),
        d = depth - (4.2 + random() * 5)
      const u = x + width * 0.5,
        v = z + depth * 0.5
      // Skylights and courts interrupt the roofscape. The tallest
      // structures are gate houses and air catchers along the avenues.
      const square = random() < 0.044
      const kind = Math.floor(random() * 10)
      const height =
        (dense ? 7.2 : 10.2) + (dense ? 19 : 37) * (random() ** 1.7 + offset) + (west ? 3 : 0)
      const h = kind === 0 && w > 33 && d > 31 && random() < 0.51 ? 57 + random() * 54 : height
      if (!square) result.push({ x: u, z: v, w, d, h, kind, seed: cellSeed(491 + 17 * i + j, k, r) })
      x += width
    }
    z += depth
  }
  return result
}
