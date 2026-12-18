import { Backdrop } from './backdrop.ts'
import type { Light } from './shadow.ts'
import {
  cellSeed,
  HALO,
  HALF,
  METRES,
  N,
  RADIUS,
  STEP,
  TILE,
  Terrain,
  rand,
  type Field,
} from './terrain.ts'
import { meshBuilder } from './mesh.ts'
import type { Surface } from './impression.ts'

// The innermost missing tile starts at least 1120 m from the window centre.
// At ordinary speeds start loading at 110 m. Reversing then takes
// another 60 m before the window can shift back.
export const TRIGGER = 110
export const GUARD = 165
// A detached eye can look back past the player's streamed window.
// Clamp only the mesh join, never the viewpoint or shading direction.
export function terrainFocus(eye: number, center: number) {
  return Math.max(center - GUARD, Math.min(center + GUARD, eye))
}
// A rounded square reaches a little farther between the axes without
// streaming extra tiles. Keep the terrain fade inside this same boundary.
export const HORIZON = 940
export const CORNER_HORIZON = 1000
// Include one final movement step and camera lean before the guard engages.
const gap = (index: number) => Math.max(0, (Math.abs(index + 0.5) - 0.5) * METRES - GUARD - 5)
export const tileId = (x: number, z: number) => x + ',' + z
export function nextCenter(value: number, center: number, velocity = 0) {
  const delta = value - center
  if (Math.abs(delta) > TRIGGER) return Math.round(value / METRES) * METRES
  // In accelerated flight a new strip can take longer to build than
  // the remaining 55 m take to cross. Request one strip about 400 ms
  // ahead. Leave 10 m inside the new window's return trigger even if
  // the camera stops the instant a request is made.
  const outward = Math.sign(delta) * velocity
  const earliest = METRES - TRIGGER + 10
  if (Math.abs(delta) > Math.max(earliest, GUARD - 0.4 * outward))
    return center + Math.sign(delta) * METRES
  return center
}
// Fast turns can leave a predicted strip behind the camera by the
// time the worker responds. Keep whichever window has more headroom.
export function obsoleteShift(
  x: number,
  z: number,
  current: Pick<Field, 'cx' | 'cz'>,
  next: Pick<Field, 'cx' | 'cz'>,
) {
  const distance = ({ cx, cz }: Pick<Field, 'cx' | 'cz'>) => Math.max(Math.abs(x - cx), Math.abs(z - cz))
  return distance(next) > distance(current)
}
export function coverage(cx: number, cz: number) {
  const tiles = new Map<string, { x: number; z: number; i: number; j: number }>()
  for (let j = -RADIUS; j < RADIUS; j++)
    for (let i = -RADIUS; i < RADIUS; i++) {
      // Omit a corner only if even the closest camera sees pure haze.
      if (Math.max(gap(i), gap(j)) > HORIZON || Math.hypot(gap(i), gap(j)) > CORNER_HORIZON) continue
      const x = cx + i * METRES,
        z = cz + j * METRES
      tiles.set(tileId(x, z), { x, z, i: HALO + (i + RADIUS) * TILE, j: HALO + (j + RADIUS) * TILE })
    }
  return tiles
}

export function spindrift(terrain: Terrain, x0: number, z0: number) {
  const random = rand(cellSeed(311, x0 / METRES, z0 / METRES))
  const pos: number[] = [],
    info: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  for (let i = 0; i < 1900; i++) {
    const x = x0 + random() * METRES,
      z = z0 + random() * METRES,
      h = terrain.sample(x, z)
    if (h > 45 || h - terrain.sample(x - 4, z) < 0.34 || h - terrain.sample(x + 5, z) < 0.52) continue
    const k = pos.length / 3,
      w = 4 + random() * 8,
      t = random(),
      density = 0.45 + random() * 0.85
    if (terrain.rockAt(x, z)) continue
    for (let j = 0; j < 4; j++) {
      pos.push(x, h, z)
      info.push(w, density, t)
    }
    uv.push(-1, -1, 1, -1, -1, 1, 1, 1)
    indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
  }
  // Pigmented streamers originate inside a deposit, even on level ground.
  // A separate sequence keeps the ordinary crest wisps stable.
  const scatter = rand(cellSeed(1409, x0 / METRES, z0 / METRES))
  for (let i = 0; i < 320; i++) {
    const x = x0 + scatter() * METRES,
      z = z0 + scatter() * METRES
    const cell =
      Math.round((x - terrain.cx + HALF) / STEP) + N * Math.round((z - terrain.cz + HALF) / STEP)
    const ore = terrain.light[cell * 4] / 255
    if (ore < 0.18 || scatter() > ore) continue
    const k = pos.length / 3,
      phase = scatter(),
      width = 2.7 + scatter() * 7.4
    const h = terrain.sample(x, z)
    for (let j = 0; j < 4; j++) {
      pos.push(x, h, z)
      info.push(width, -ore, phase)
    }
    uv.push(-1, -1, 1, -1, -1, 1, 1, 1)
    indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
  }
  if (!pos.length) return

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(info),
    uvs: new Float32Array(uv),
    indices: new Uint16Array(indices),
  }
}

export type Request = { seed: number; cx: number; cz: number; light: Light }
export type Restore = { restore: true; cx: number; cz: number }
export type TileData = {
  id: string
  base: Surface
  dust: ReturnType<typeof spindrift>
}
export type Batch = {
  bed: Float32Array
  ridge: Uint8Array
  field: Field
  light: Light
  added: TileData[]
  removed: string[]
}

// Runs in one dedicated worker. The worker retains only the height and
// material fields needed to build the next strips. Meshes go to Babylon.
export class Generator {
  private previous?: Terrain
  private backdrop = new Backdrop()
  // A cancelled request never reached the GPU. Restore only the
  // worker's retained fields before accepting the next light or tile
  // request so all mesh differences refer to the displayed window.
  restore({ cx, cz }: Restore) {
    const terrain = this.previous!
    terrain.shift(cx, cz)
    this.backdrop.shift(terrain)
  }
  relight(light: Light, buffer: Uint8Array) {
    const terrain = this.previous!
    terrain.shadows = buffer
    const rays = this.backdrop.illuminate(light)
    terrain.illuminate(light.angle, light, rays)
    return { light, shadows: terrain.shadows, ridge: rays.shadow }
  }
  build({ seed, cx, cz, light }: Request): Batch {
    const previous = this.previous
    if (previous && previous.seed !== seed) throw new Error('A terrain worker owns a single world seed')
    const terrain = previous ?? new Terrain(seed, undefined, cx, cz)
    const old = previous ? coverage(previous.cx, previous.cz) : new Map()
    if (previous) terrain.shift(cx, cz)
    this.previous = terrain
    const bed = this.backdrop.shift(terrain)
    const { ridge } = this.relight(light, terrain.shadows)
    const build = meshBuilder(terrain)
    const added: TileData[] = []
    for (const [id, { x, z, i, j }] of coverage(cx, cz)) {
      if (old.delete(id)) continue
      added.push({ id, base: build(i, j), dust: spindrift(terrain, x, z) })
    }
    return {
      light,
      bed: bed.slice(),
      ridge,
      added,
      removed: [...old.keys()],
      field: {
        cx,
        cz,
        height: terrain.height.slice(),
        light: terrain.light.slice(),
        shadows: terrain.shadows,
      },
    }
  }
}
