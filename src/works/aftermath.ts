import { Model, iron, shade, steel, rubber, brass, type V, type Paint } from './model.ts'
import { scarRadius } from '../strikes.ts'
import { cityLevel } from '../landmarks.ts'
import { clamp, smooth, rand } from '../geography.ts'
import { foundation, type Block } from './space.ts'

// Deterministic remnants replace the active plant. Cut a central hollow
// and place the highest broken walls along the fringe of the apron.
export function remains(h: number) {
  const m = new Model(),
    random = rand(587)
  const { solid, boxes } = foundation(h)
  const char: Paint = [0.106, 0.085, 0.069, 5]
  const chalk: Paint = [0.304, 0.249, 0.226, 5]
  const embers: Paint = [1.08, 0.207, 0.026, 3]
  for (let i = 0; i < 122; i++) {
    const angle = random() * Math.PI * 2,
      radius = 0.14 + 0.84 * Math.sqrt(random())
    const x = 129 * radius * Math.sin(angle)
    const z = 97 * radius * Math.cos(angle)
    const w = 9 * (0.29 + random() * 0.94)
    const d = w * (0.49 + random() * 0.62)
    const high = radius ** 3 * 18 * random() ** 2 + 1.58
    const c = shade(random() < 0.6 ? char : chalk, 0.77 + 0.35 * random())
    m.hull(
      c,
      [-4, x, z, w, d, 0.77],
      [high * 0.34, x, z, w * 0.91, d * 0.98, 0.58],
      [high, x + w * 0.15, z + d * 0.086, w * 0.36, d * 0.68, 0.25],
    )
    solid(x, z, 0.89 * w, 0.91 * d, high)
    for (let j = 0; j < 5; j++) {
      const a: V = [x + w * (random() - 0.5), -1, z + d * (random() - 0.5)]
      const b: V = [
        a[0] + w * (random() - 0.38),
        1 + high * (random() + 0.34),
        a[2] + w * (random() - 0.43),
      ]
      m.rail(j === 2 ? iron : steel, a, b, 0.09 + w * 0.007, 5)
      if (j === 2 && random() < 0.67) m.rail(embers, b, [b[0] + 0.27, b[1] - 0.111, b[2] + 0.42], 0.074)
    }
  }
  for (let i = 0; i < 630; i++) {
    const a = random() * Math.PI * 2,
      d = Math.sqrt(random()),
      r = 0.14 + random() ** 2 * 2.7
    const x = d * Math.sin(a) * 143,
      z = d * Math.cos(a) * 119
    m.place([x, 0.022, z], [random() * 0.3, a, random() * 0.2], () => {
      m.box(i % 8 ? rubber : brass, 0, 0, 0, r, 0.088 + 0.14 * r, 0.61 * r)
      if (i % 3 === 0) m.box(embers, 0, 0.134 + 0.061 * r, 0, r * 0.62, 0.036, 0.15)
    })
  }
  return { model: m, boxes }
}

// Collapse the local part of a monumental structure instead of replacing
// the entire skyline. Use world positions for shared corner heights, even
// where the wall and a buttress belong to different batches.
export function collapse(model: Model, boxes: Block[], dx: number, dz: number) {
  const weight = (x: number, z: number) =>
    smooth(clamp((Math.hypot(x - dx, z - dz) / scarRadius - 0.68) * 2.78))
  const pos = model.positions,
    paint = model.colors
  for (let k = 0, c = 0; k < pos.length; k += 3, c += 4) {
    const x = pos[k],
      z = pos[k + 2],
      y = pos[k + 1],
      w = weight(x, z)
    if (w >= 1) continue
    const fragment = 0.5 + 0.33 * Math.sin(3.92 * x + 2.4 * z) + 0.17 * Math.sin(0.34 * y + 3.65 * z)
    if (y > 0) {
      const cap = 0.42 + fragment * fragment * 5.1
      pos[k + 1] = w * y + (1 - w) * Math.min(y * 0.139, cap)
    }
    const dark = 0.096 + fragment * 0.124
    for (let i = 0; i < 3; i++) paint[c + i] = paint[c + i] * w + (1 - w) * dark * (1 - i * 0.128)
    if (w < 0.67) paint[c + 3] = 69
  }
  for (const b of boxes) {
    const w = weight(b.x, b.z)
    if (w >= 1) continue
    b.high = cityLevel + (b.high - cityLevel) * w + (1 - w) * 1.29
    b.low = Math.min(b.low, b.high - 1)
  }
}
