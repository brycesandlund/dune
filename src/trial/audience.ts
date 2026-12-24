import type { Scene } from '@babylonjs/core/scene'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Batch } from '../campaign/batches.ts'
import { Model, sides, tau, type Paint, type V } from '../works/model.ts'

const tone = (r: number, mat = 20): Paint => [r, r, r, mat]
function bystander() {
  const m = new Model()
  const loop = (y: number, r: number): V[] =>
    Array.from({ length: 6 }, (_, j) => [
      Math.sin((tau * j) / 6) * r,
      y,
      Math.cos((tau * j) / 6) * r * 0.75,
    ])
  m.join(tone(0.21), [loop(0, 0.19), loop(0.688, 0.235), loop(0.787, 0.098)], true, false)
  m.join(
    tone(0.81),
    [loop(0.778, 0.085), loop(0.924, 0.125), loop(1.036, 0.087), loop(1.066, 0.025)],
    true,
    false,
  )
  for (const s of sides)
    m.face(
      tone(0.39, s > 0 ? 21 : 22),
      [s * 0.13, 0.74, 0],
      [s * 0.263, 0.63, 0.01],
      [s * 0.396, 0.17, 0.05],
      [s * 0.302, 0.16, 0.07],
    )
  return m
}

export const rows = 48

// Each cell is a few rows of one seating block. Keep the crowd at a
// distance in the material. Near the spectator or through field glasses
// the very same seats need depth, silhouettes and parallax.
export function audience(scene: Scene, material: ShaderMaterial) {
  const model = bystander()
  const front = new Batch(scene, material, 'front rows', model, 30000)
  const capacity = 58000
  const people = new Batch(scene, material, 'nearby spectators', model, capacity)
  type Cell = { x: number; y: number; z: number; r: number; d: number; count: number; fill: () => void }
  const cells: Cell[] = [],
    visible: Cell[] = []
  function bank(left: V, right: V, back: V, far: V, cols: number, aisle: boolean) {
    const rise = (back[1] - left[1]) / rows
    for (let j = 0; j < rows; j += 12) {
      const k = (j + 6) / rows
      const x = (left[0] + right[0]) * (1 - k) * 0.5 + (back[0] + far[0]) * k * 0.5
      const z = (left[2] + right[2]) * (1 - k) * 0.5 + (back[2] + far[2]) * k * 0.5
      const facing = Math.atan2(-x, -z)
      const first = aisle ? 3 : 0
      const id = cells.length + 1
      const fill = () => {
        let seed = Math.imul(id, 2654435761)
        const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
        for (let row = j; row < j + 12; row++) {
          const t = (row + 0.5) / rows
          const ax = left[0] + (back[0] - left[0]) * t,
            az = left[2] + (back[2] - left[2]) * t
          const dx = right[0] + (far[0] - right[0]) * t - ax,
            dz = right[2] + (far[2] - right[2]) * t - az
          for (let i = first; i < cols; i++) {
            const u = (i + 0.16 + 0.33 * (row % 2) + rand() * 0.31) / cols
            const y = left[1] + (row + 0.5) * rise - 0.04 + 0.055 * rand()
            people.put(
              ax + dx * u,
              y,
              az + dz * u,
              facing + 0.7 * (rand() - 0.5),
              0.91 + 0.31 * rand(),
              0,
              0,
              rand() * tau,
              2 + rand(),
              rand(),
              0.43 + rand() ** 1.5 * 1.34,
            )
          }
        }
      }
      cells.push({ x, y: left[1] + (j + 6) * rise, z, r: 15, d: 0, count: (cols - first) * 12, fill })
    }
  }

  let x = Infinity,
    y = Infinity,
    z = Infinity,
    heading = 0,
    elevation = 0,
    prev = 0,
    shape = 0
  function refresh(camera: FreeCamera, aspect: number, entry: boolean, zoom: number) {
    const eye = camera.position,
      yaw = camera.rotation.y,
      pitch = camera.rotation.x
    // No uploads during a bout in the centre. Leave a margin around the
    // frustum so small movements (and the slow dolly) don't rebuild it.
    if (
      Math.abs(x - eye.x) + Math.abs(z - eye.z) + Math.abs(y - eye.y) < 3 &&
      Math.abs(yaw - heading) + Math.abs(pitch - elevation) < 0.058 / zoom &&
      Math.abs(zoom - prev) < zoom * 0.1 &&
      aspect === shape
    )
      return
    x = eye.x
    y = eye.y
    z = eye.z
    heading = yaw
    elevation = pitch
    prev = zoom
    shape = aspect
    const cs = Math.cos(yaw),
      sn = Math.sin(yaw),
      cy = Math.cos(pitch),
      sy = Math.sin(pitch)
    const slope = Math.tan(camera.fov * 0.5) * 1.24
    let range = entry ? 180 : Math.min(965, 46 * zoom + 46)
    visible.length = 0
    for (const c of cells) {
      const dx = c.x - x,
        dy = c.y - y,
        dz = c.z - z
      const d2 = dx * dx + dy * dy + dz * dz
      if (d2 > (range + c.r) ** 2) continue
      const along = dx * sn + dz * cs,
        depth = along * cy - dy * sy
      if (
        depth < -c.r ||
        Math.abs(dx * cs - dz * sn) > (depth + c.r) * slope * aspect + c.r ||
        Math.abs(along * sy + dy * cy) > (depth + c.r) * slope + c.r
      )
        continue
      c.d = Math.sqrt(d2) - c.r
      visible.push(c)
    }
    visible.sort((a, b) => a.d - b.d)
    for (const cell of visible) {
      if (people.count + cell.count > capacity) {
        range = Math.min(range, cell.d)
        break
      }
      cell.fill()
    }
    people.flush()
    material.setFloat('detailRadius', range)
  }
  return { front, bank, refresh }
}
