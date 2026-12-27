// Quantize the route, not the terrain. One integer identifies a visited
// 6 m cell anywhere within the save server's ±1,000 km coordinate range.
export const CELL = 6
const STRIDE = 2 ** 19
export const cellKey = (i: number, j: number) => i + STRIDE * j

export function cellLocation(key: number) {
  const j = Math.round(key / STRIDE)
  return { i: key - STRIDE * j, j }
}

export function validVisit(
  key: number,
  x: number,
  z: number,
  elapsed: number,
  transit = false,
  radius = 0,
) {
  if (!Number.isSafeInteger(key)) return false
  const { i, j } = cellLocation(key)
  // Allow for downhill sprinting and rounding on a cell boundary.
  return (
    Math.hypot(i * CELL - x, j * CELL - z) <=
    (transit ? 81 : 8) * elapsed + CELL + (transit ? 6 : 0) + radius * 3
  )
}

export class Exploration {
  readonly cells: Set<number>
  readonly route: number[]
  constructor(route: number[] = []) {
    this.route = route
    this.cells = new Set(route)
  }
  visit(x: number, z: number) {
    const key = cellKey(Math.round(x / CELL), Math.round(z / CELL))
    if (this.cells.has(key)) return
    this.cells.add(key)
    this.route.push(key)
  }
}
