import { type Model, brass, sides, shade, type Paint } from '../works/model.ts'
import { hip, neck } from '../people/kit.ts'
import { dye } from '../people/dyes.ts'
import { guardHelm, head } from '../people/faces.ts'
import type { Side } from './battle.ts'

// Append a detailed face and stitching to the *same* street silhouette.
// Joint IDs are packed in the fourth material component in a marching batch.
export function finishDress(m: Model, id: number, team: Side | undefined, suit: Paint, wrap: Paint) {
  const local = !team || team === 'tribes'
  const v = team === 'legion' ? 3 : team === 'hawk' ? 2 : id % 4
  const face = team === 'hawk' ? guardHelm(v) : head(local, v)
  if (local) dye(face, wrap, 0.95)
  const start = m.positions.length / 3
  for (let i = 0; i < face.positions.length; i += 3) {
    m.positions.push(
      face.positions[i],
      face.positions[i + 1] + hip + neck,
      face.positions[i + 2] + 0.009,
    )
    m.normals.push(face.normals[i], face.normals[i + 1], face.normals[i + 2])
  }
  for (let i = 0; i < face.colors.length; i += 4) {
    const c = face.colors
    m.colors.push(c[i], c[i + 1], c[i + 2], c[i + 3] + 6 * 16)
  }
  for (const u of face.uvs) m.uvs.push(u)
  for (const i of face.indices) m.indices.push(start + i)
  const trim = (c: Paint, joint: number): Paint => [c[0], c[1], c[2], (c[3] ?? 0) + joint * 16]
  for (const side of sides) {
    for (const n of [0, 1]) {
      if (team)
        m.rail(
          trim(shade(suit, 1.42), 6),
          [0.042 * side, 1.16 + n * 0.08, 0.2],
          [0.139 * side, 1.18 + n * 0.08, 0.2],
          0.011,
          6,
        )
      else {
        const hem = 0.21 + 0.052 * (id % 4)
        m.rail(
          trim(shade(wrap, 0.85 + n * 0.4), 5),
          [side * (0.058 + n * 0.012), hem + 0.03, 0.168],
          [side * (0.028 + n * 0.01), 0.895, 0.148],
          0.006,
          5,
        )
      }
    }
    for (let k = 0; k < 4; k++)
      m.box(trim(brass, 6), side * (0.041 + k * 0.028), 0.988, 0.205 - 0.011 * k, 0.014, 0.033, 0.009)
  }
}
