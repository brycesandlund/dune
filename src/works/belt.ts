import { Model, steel, rubber, iron, shade, rust, sides, type V } from './model.ts'
import { cutLength } from './operation.ts'

// Parametrise the full loop by arc length. During a cut the bottom shoes
// have zero velocity in the sand. Both end turns run at the same speed.
const radius = 4.37
const arc = Math.PI * radius
export const links = 56
// A whole number of pitches per cut keeps successive impressions aligned.
export const shoePitch = cutLength / 82
const length = shoePitch * links
const run = (length - 2 * arc) / 2
export const firstShoe = run / 2
export function contact(s: number) {
  const t = ((s % length) + length) % length
  if (t < run) return { x: t - run / 2, y: 0, angle: 0 }
  if (t < run + arc) {
    const a = (t - run) / radius
    return { x: run / 2 + radius * Math.sin(a), y: radius * (1 - Math.cos(a)), angle: a }
  }
  if (t < run * 2 + arc) return { x: run / 2 - (t - run - arc), y: radius * 2, angle: Math.PI }
  const a = (t - 2 * run - arc) / radius + Math.PI
  return { x: -run / 2 + radius * Math.sin(a), y: radius * (1 - Math.cos(a)), angle: a }
}
export function conveyor() {
  const m = new Model()
  for (let k = 0; k < links; k++) {
    const { x, y, angle } = contact((k / links) * length)
    for (const side of sides)
      for (const at of [-38, -5, 28]) {
        m.place([x + at, y, 15.5 * side], [0, 0, angle], () => {
          m.box(shade(iron, 1 + (k % 5) * 0.061), 0, 0, 0, 1.25, 0.65, 8.75)
          m.box(k % 8 === 0 ? rust : steel, 0, 0, side * 4.4, 0.73, 0.47, 0.23)
          m.box(rubber, 0, -0.38, 0, 0.34, 0.25, 8.43)
        })
      }
  }
  return m
}
// Convert each shoe back to local coordinates, then put the whole set
// on a new contact path with a single buffer update per visible crawler.
export function travelBelt(original: Float32Array, normals: Float32Array) {
  const step = original.length / links
  const positions = original.slice(),
    slopes = normals.slice()
  const frames = Array.from({ length: links }, (_, i) => contact((i * length) / links))
  return (travel: number) => {
    for (let i = 0; i < links; i++) {
      const f = frames[i],
        to = contact((i * length) / links - travel)
      const c = Math.cos(to.angle - f.angle),
        s = Math.sin(to.angle - f.angle)
      for (let k = i * step; k < (i + 1) * step; k += 3) {
        const pivot = -38 + (Math.floor(((k - i * step) * 6) / step) % 3) * 33
        const x = original[k] - f.x - pivot,
          y = original[k + 1] - f.y
        positions[k] = to.x + pivot + c * x - s * y
        positions[k + 1] = to.y + s * x + c * y
        slopes[k] = normals[k] * c - normals[k + 1] * s
        slopes[k + 1] = normals[k] * s + normals[k + 1] * c
      }
    }
    return { positions, slopes }
  }
}
