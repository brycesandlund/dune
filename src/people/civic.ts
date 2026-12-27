import { Model, brass, shade, sides, iron, rubber, type Paint } from '../works/model.ts'
import type { Works } from '../works/scene.ts'
import { clamp } from '../geography.ts'
import { drape, canvas, belt, night, carbon, sand, signal } from './cloth.ts'
import { riderWrap, robeFor } from './insignia.ts'
import { braid, clothDye, hemLength, wrapDye } from './dyes.ts'
import { cover, weave, cloak } from './kit.ts'
import type { Person } from './patrol.ts'

const cloaks: Paint[] = [[0.12, 0.257, 0.226, 4], [0.63, 0.282, 0.122, 4], sand, [0.341, 0.184, 0.17, 4]]
const uniform: Paint = [0.054, 0.118, 0.113, 4]
export function coat(v: number, marshal: boolean, outfit?: number) {
  const m = new Model()
  const c = outfit !== undefined ? clothDye(outfit) : marshal ? uniform : cloaks[v]
  const sash =
    outfit !== undefined
      ? shade(wrapDye(outfit), 0.69)
      : marshal
        ? belt
        : shade(cloaks[(v + 3) % 4], 0.69)
  drape(
    m,
    c,
    [
      [-0.186, 0.235, 0.179],
      [-0.106, 0.213, 0.18],
      [0.023, 0.171, 0.137],
      [0.18, 0.167, 0.138],
      [0.38, 0.213, 0.143],
      [0.487, 0.233, 0.12],
      [0.543, 0.158, 0.091],
    ],
    0.024,
    28,
  )
  for (let i = 0; i < 5; i++) {
    const y = i * 0.023,
      w = 0.202 - i * 0.006
    drape(
      m,
      shade(sash, 0.87 + 0.05 * i),
      [
        [y, w, 0.158],
        [y + 0.02, w + 0.007, 0.163],
        [y + 0.039, w - 0.002, 0.148],
      ],
      0.019,
      28,
      i % 2 ? 0.018 : -0.024,
    )
  }
  drape(
    m,
    brass,
    [
      [0.119, 0.184, 0.153],
      [0.126, 0.185, 0.151],
    ],
    0.003,
    28,
    0.019,
  )
  const scarf = outfit !== undefined ? wrapDye(outfit) : marshal ? uniform : shade(cover(v), 1.373)
  for (let j = 0; j < 4; j++) {
    const y = 0.429 + j * 0.037,
      w = 0.248 - j * 0.032
    drape(
      m,
      shade(scarf, 1.13 - j * 0.071),
      [
        [y - 0.03, w, 0.15, 0.011],
        [y, w + 0.013, 0.166, 0.024],
        [y + 0.052, w - 0.015, 0.145, 0.017],
      ],
      0.041,
      26,
      j % 2 ? 0.044 : -0.037,
    )
  }
  // Citizens wear an unbroken cloak. Travellers wear a split riding coat.
  if (outfit === undefined) {
    drape(
      m,
      c,
      [
        [-0.624, 0.357, 0.226, -0.128],
        [-0.47, 0.324, 0.208, -0.119],
        [-0.282, 0.268, 0.212, -0.072],
        [-0.124, 0.229, 0.171, -0.05],
        [-0.09, 0.213, 0.151, -0.046],
      ],
      0.064,
      36,
    )
    drape(
      m,
      sash,
      [
        [-0.638, 0.364, 0.235, -0.128],
        [-0.612, 0.362, 0.234, -0.128],
        [-0.59, 0.352, 0.23, -0.128],
      ],
      0.062,
      36,
    )
  } else {
    // Two bands of contrasting braid, with a stitched facing.
    const trim = braid(outfit)
    for (const s of sides) {
      const x = 0.03 * s
      m.rail(trim, [x, 0.127, 0.16], [x, 0.444, 0.157], 0.005, 6)
      for (let i = 0; i < 9; i++) {
        const y = 0.139 + 0.032 * i
        m.rail(trim, [x, y, 0.16], [x * 1.48, y + 0.014, 0.16], 0.0022, 5)
        m.rail(trim, [x * 1.48, y + 0.014, 0.16], [x, y + 0.029, 0.16], 0.0022, 5)
      }
    }
  }
  m.box(brass, 0, 0.083, 0.165, 0.067, 0.052, 0.018, 0.012)
  for (const s of sides) {
    m.rail(marshal ? brass : sash, [s * 0.181, 0.507, 0.123], [0.022 * s, 0.128, 0.151], 0.014, 7)
    m.box(iron, s * 0.186, 0.042, 0.089, 0.062, 0.112, 0.066, 0.011)
    if (marshal) {
      for (let k = 0; k < 3; k++) m.box(brass, s * 0.117, 0.346 - k * 0.016, 0.149, 0.092, 0.007, 0.013)
      m.box(uniform, s * 0.162, 0.258, 0.108, 0.065, 0.14, 0.078, 0.013)
    }
  }
  return m
}
// At street distance only the silhouette remains visible. Animate the
// left and right sides in counterphase and keep the full rig up close.
export function distant(person: Person, works: Works) {
  const { role, variant: v } = person.post
  const visitor = person.traveller
  const robe = robeFor(person)
  const hawk = person.allied && !person.liberated
  const civic = hawk || !!robe || role === 'artisan' || role === 'marshal'
  const c: Paint = person.post.sardaukar
    ? [0.365, 0.325, 0.289]
    : hawk
      ? uniform
      : robe
        ? clothDye(robe.outfit)
        : role === 'marshal'
          ? uniform
          : civic
            ? cloaks[v]
            : person.local
              ? night
              : carbon
  const prefix = person.post.sardaukar
    ? 'far legion ' + v
    : hawk
      ? 'far hawk ' + v
      : person.liberated
        ? 'far freed ' + v
        : robe
          ? 'far robe ' + robe.outfit
          : 'far ' + role + v
  const body = works.instance(prefix, () => {
    const m = new Model()
    drape(
      m,
      c,
      [
        [
          robe ? -hemLength(robe.outfit) : civic ? -0.638 : -0.09,
          civic ? 0.34 : 0.165,
          civic ? 0.23 : 0.136,
          robe ? -0.06 : civic ? -0.128 : 0,
        ],
        [civic ? -0.26 : -0.03, civic ? 0.265 : 0.172, civic ? 0.207 : 0.139, civic ? -0.072 : 0],
        [0.08, 0.176, 0.136],
        [0.45, 0.23, 0.129],
        [0.56, 0.13, 0.126],
      ],
      0.037,
      9,
    )
    drape(
      m,
      hawk
        ? uniform
        : robe
          ? wrapDye(robe.outfit)
          : role === 'rider'
            ? riderWrap
            : person.local
              ? cover(v)
              : iron,
      [
        [0.455, 0.223, 0.167],
        [0.59, 0.14, 0.14],
        [0.76, 0.116, 0.148],
        [0.849, 0.081, 0.09],
      ],
      0.014,
      9,
    )
    m.box(rubber, 0, 0.723, 0.135, 0.177, 0.069, 0.043)
    if (hawk) {
      m.post([0.102, 0.151, 0.139], 0, 0.79, 0, 0.121, 0.095, 10, 0.091)
      m.box(rubber, 0, 0.749, 0.138, 0.184, 0.013, 0.026)
      m.box(brass, 0, 0.782, 0.133, 0.054, 0.009, 0.021)
    }
    if (!person.local) {
      m.box(signal, 0, 0.777, 0.148, 0.196, 0.017, 0.039)
      m.box(signal, 0, 0.545, 0.142, 0.303, 0.021, 0.026)
      m.box(rubber, 0, 0.33, -0.183, 0.381, 0.421, 0.173)
      m.rail(iron, [-0.215, 0.21, 0.227], [0.533, 0.082, 0.44], 0.056, 5)
    } else if (!civic) {
      m.box(carbon, 0, 0.347, 0.102, 0.351, 0.197, 0.085, 0.033)
      m.box(belt, 0, 0.026, 0.001, 0.386, 0.079, 0.286, 0.036)
      for (const s of sides) m.rail(weave(v), [s * 0.206, 0.494, 0], [s * 0.205, 0.425, 0], 0.085, 7)
    }
    return m
  })
  body.scaling.setAll(person.scale)
  if (visitor?.woman || robe?.woman) body.scaling.x *= 0.9
  const mantle =
    person.local && !hawk && !civic ? works.instance(prefix + ' cloak', () => cloak(v, true)) : undefined
  if (mantle) {
    mantle.parent = body
    mantle.position.set(0, 0.49, -0.18)
  }
  const groups = sides.map((s) => {
    const limb = works.instance(prefix + ' ' + s, () => {
      const m = new Model()
      m.rail(
        robe ? shade(c, 0.52) : civic ? canvas : person.local ? shade(weave(v), 0.76) : c,
        [s * 0.093, 0.04, 0],
        [s * 0.13, -0.81, 0.01],
        0.108,
        7,
        0.064,
      )
      m.box(belt, s * 0.132, -0.825, 0.044, 0.128, 0.171, 0.231)
      if (!person.local) m.rail(signal, [s * 0.215, 0.437, 0], [s * 0.221, 0.38, 0.01], 0.098, 7)
      m.rail(c, [s * 0.217, 0.493, 0], [s * 0.29, -0.076, 0.064], 0.086, 7, 0.047)
      return m
    })
    limb.parent = body
    return limb
  })
  function move(time: number) {
    const gait = person.stride * Math.PI
    const walk = clamp(person.speed / 1.15)
    const fall = person.fall
    const f = person.footing
    const live = 1 - fall
    body.position.set(
      person.x,
      person.y +
        (0.922 -
          (visitor?.crouch ?? 0) * 0.383 -
          0.018 * walk * Math.cos(gait * 2) -
          0.81 * fall -
          f.sink * live) *
          person.scale,
      person.z,
    )
    body.rotation.set(
      0.017 * Math.sin(time * 1.79) +
        (0.063 + person.running * 0.124) * walk -
        1.52 * fall +
        f.pitch * live,
      person.yaw + 0.053 * walk * Math.cos(gait),
      0.03 * walk * Math.sin(gait) + 0.5 * fall + f.roll * live,
    )
    groups[0].rotation.x = 0.33 * walk * Math.cos(gait)
    groups[1].rotation.x = -groups[0].rotation.x
    for (const limb of groups) {
      limb.rotation.x -= 0.24 * f.lean * live
      limb.scaling.y = 1 - 0.22 * f.drop * live
    }
  }
  return {
    held: person.held,
    parts: mantle ? [body, mantle, ...groups] : [body, ...groups],
    move,
    dispose: () => body.dispose(false, false),
    far: true,
  }
}
