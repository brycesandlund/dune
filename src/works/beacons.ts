import { fronts, type Defence } from '../defence.ts'
import { Model, iron, brass, sides, type Paint } from './model.ts'
import type { Works } from './scene.ts'

// Lamps at the objective give a bearing if the player leaves the line.
export function markLine(works: Works, battle: Defence) {
  const origin = fronts[battle.front]
  const blue: Paint = [0.13, 1.65, 2.23, 3]
  for (const sign of sides) {
    const reach = sign * (battle.front === 'pass' ? 3.23 : 9.22)
    const x = origin.x + Math.cos(origin.yaw) * reach,
      z = origin.z - Math.sin(origin.yaw) * reach
    const post = works.instance('watch lamp', () => {
      const m = new Model()
      m.post(iron, 0, -0.6, 0, 0.51, 1.23, 9, 0.29)
      m.post(brass, 0, 0.63, 0, 0.16, 3, 8, 0.094)
      for (const y of [0.74, 1.27, 3.19]) {
        m.post(iron, 0, y - 0.16, 0, 0.235, 0.63, 9)
        m.post(blue, 0, y, 0, 0.259, 0.32, 9)
      }
      for (const s of sides) m.rail(brass, [0, 2.49, 0], [s * 0.36, 3.41, 0], 0.035, 6)
      return m
    })
    post.position.set(x, works.floor(x, z), z)
    post.rotation.y = origin.yaw
    works.watchLights.push(post)
  }
}
