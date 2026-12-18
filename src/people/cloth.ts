import { Model, tau, type V, type Paint } from '../works/model.ts'

export const carbon: Paint = [0.072, 0.077, 0.079, 4]
export const canvas: Paint = [0.263, 0.207, 0.156, 4]
export const night: Paint = [0.115, 0.132, 0.171, 4]
export const sand: Paint = [0.538, 0.437, 0.332, 4]
export const belt: Paint = [0.163, 0.106, 0.076, 4]
export const lacquer: Paint = [0.106, 0.109, 0.117]
export const signal: Paint = [1.047, 0.322, 0.039]
export const seam: Paint = [0.391, 0.293, 0.21, 4]
export const ink: Paint = [0.025, 0.021, 0.017, 4]

type Profile = [number, number, number, number?, number?]
// Tailor horizontal cross-sections. Long flutes and slower twisting bias
// cross the cylinder diagonally. No unshared seams at the back of a hood.
export function drape(m: Model, c: Paint, rings: Profile[], fold = 0.0, n = 18, tilt = 0) {
  m.join(
    c,
    rings.map(([y, w, d, z = 0, x = 0], i) => {
      return Array.from({ length: n }, (_, j): V => {
        const a = (tau * j) / n
        const r = 1 + fold * (Math.sin(5 * a + 0.63 * i) + 0.64 * Math.sin(9 * a - 0.23 * i))
        return [x + w * Math.sin(a) * r, y + tilt * Math.sin(a), z + d * Math.cos(a) * r]
      })
    }),
    true,
  )
}
export function pipe(m: Model, c: Paint, path: V[], r: number, n = 7) {
  for (let j = 1; j < path.length; j++) m.rail(c, path[j - 1], path[j], r, n)
}
