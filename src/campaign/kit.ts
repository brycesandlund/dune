import { Model, brass, rubber, sides, shade, type Paint, type V } from '../works/model.ts'
import { arm, body, calf, hip, leg, neck, reach, shoe, shoulder, sleeve, thigh } from '../people/kit.ts'
import { coat } from '../people/civic.ts'
import { dye } from '../people/dyes.ts'
import { guardHelm, head } from '../people/faces.ts'
import type { Side } from './battle.ts'

// Retain the full articulated costumes at conversation distance. Each
// joint occupies one band of the material attribute, so the near ranks
// still share a mesh and can animate in the same pass as the far ranks.
export function closeFigure(id: number, team: Side | undefined, suit: Paint, wrap: Paint) {
  const m = new Model()
  const local = !team || team === 'tribes'
  const v = team === 'legion' ? 3 : team === 'hawk' ? 2 : id % 4
  function attach(part: Model, joint: number, offset: V, tint?: Paint) {
    const base = m.positions.length / 3
    for (let i = 0; i < part.positions.length; i++) {
      m.positions.push(part.positions[i] + offset[i % 3])
      m.normals.push(part.normals[i])
    }
    for (let i = 0; i < part.colors.length; i += 4) {
      const c = part.colors
      const textile = c[i + 3] === 4 || c[i + 3] === 14
      if (tint && textile) {
        const f = Math.min(1.29, (c[i] + c[i + 1] + c[i + 2]) * 1.77)
        m.colors.push(tint[0] * f, tint[1] * f, tint[2] * f, 4 + joint * 16)
      } else m.colors.push(c[i], c[i + 1], c[i + 2], c[i + 3] + joint * 16)
    }
    for (const u of part.uvs) m.uvs.push(u)
    for (const i of part.indices) m.indices.push(base + i)
  }
  const tunic = !team || team === 'hawk' ? coat(v, !!team) : body(local, v)
  attach(tunic, 6, [0, hip, 0], suit)
  const face = team === 'hawk' ? guardHelm(v) : head(local, v)
  if (local) dye(face, wrap)
  attach(face, 6, [0, hip + neck, 0.009])
  if (team && !local) {
    const vest = new Model()
    vest.hull(
      shade(suit, 1.35),
      [1.145, 0, 0.108, 0.319, 0.165, 0.06],
      [1.377, 0, 0.083, 0.404, 0.217, 0.073],
    )
    for (const s of sides) {
      vest.rail(shade(suit, 1.6), [0.112 * s, 1.17, 0.18], [0.171 * s, 1.422, 0.117], 0.033, 6)
      for (let n = 0; n < 4; n++)
        vest.box(shade(suit, 0.92), 0.097 * s, 1.13 + n * 0.041, 0.19, 0.16, 0.018, 0.026, 0.007)
    }
    vest.box(team === 'iron' ? [0.94, 0.24, 0.046] : brass, 0.067, 1.36, 0.201, 0.081, 0.014, 0.01)
    attach(vest, 6, [0, 0, 0])
  }
  for (const s of sides) {
    const legId = s < 0 ? 1 : 2
    const x = s * 0.1
    attach(leg(local, true, s, v), legId, [x, hip, 0], suit)
    attach(leg(local, false, s, v), legId + 13, [x, hip - thigh, 0], suit)
    attach(shoe(local), legId + 13, [x, hip - thigh - calf, 0])
    const j = legId + 2
    m.place([s * 0.232, hip + shoulder, -0.014], [team ? -0.12 : 0.06, 0, s * 0.142], () => {
      attach(sleeve(local, false, s, v), j, [0, 0, 0], suit)
      m.place([0, -arm, 0], [team ? (s < 0 ? -1.54 : -0.47) : -0.28, 0, -s * 0.14], () => {
        attach(sleeve(local, true, s, v), j, [0, 0, 0], suit)
        if (team && s > 0) {
          const blade = new Model()
          const alloy: Paint = local ? [0.868, 0.727, 0.491] : [0.65, 0.696, 0.733]
          blade.rail(rubber, [0, 0, -0.124], [0, 0, 0.094], 0.019, 8)
          blade.rail(brass, [0, -0.093, 0.087], [0, 0.078, 0.087], 0.014, 7)
          blade.rail(alloy, [0, 0, 0.09], [0, -0.031, local ? 0.64 : 0.87], 0.036, 4, 0.002)
          attach(blade, j, [0, -reach, 0.025])
        }
      })
    })
  }
  return m
}
