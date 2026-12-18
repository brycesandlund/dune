import { Model, iron, shade, steel, rubber, brass, type V, type Paint } from './model.ts'
import { rand } from '../geography.ts'
import type { Target } from '../journey.ts'
import { foundation } from './space.ts'

// Deterministic remnants replace the active plant. Cut a central hollow
// and place the highest broken walls along the fringe of the apron.
export function remains(target: Target, h: number) {
  const city = target === 'city'
  const m = new Model(),
    random = rand(city ? 739 : 587)
  const { solid, boxes } = foundation(h)
  const char: Paint = [0.106, 0.085, 0.069, 5]
  const chalk: Paint = [0.304, 0.249, 0.226, 5]
  const embers: Paint = [1.08, 0.207, 0.026, 3]
  for (let i = 0; i < (city ? 348 : 122); i++) {
    const angle = random() * Math.PI * 2,
      radius = 0.14 + 0.84 * Math.sqrt(random())
    const x = (city ? 503 : 129) * radius * Math.sin(angle)
    const z = (city ? 307 : 97) * radius * Math.cos(angle)
    const w = (city ? 24 : 9) * (0.29 + random() * 0.94)
    const d = w * (0.49 + random() * 0.62)
    const high = radius ** 3 * (city ? 44 : 18) * random() ** 2 + 1.58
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
    const x = d * Math.sin(a) * (city ? 482 : 143),
      z = d * Math.cos(a) * (city ? 331 : 119)
    m.place([x, 0.022, z], [random() * 0.3, a, random() * 0.2], () => {
      m.box(i % 8 ? rubber : brass, 0, 0, 0, r, 0.088 + 0.14 * r, 0.61 * r)
      if (i % 3 === 0) m.box(embers, 0, 0.134 + 0.061 * r, 0, r * 0.62, 0.036, 0.15)
    })
  }
  return { model: m, boxes }
}
