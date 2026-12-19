import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import type { Works } from './scene.ts'
import { Model, add, mul, sub, unit, cross, sides, shade, tau, type Paint, type V } from './model.ts'
import { drape } from '../people/cloth.ts'
import { mix } from '../geography.ts'
import { under, burrows } from '../landmarks.ts'
import { pour, type Ritual } from '../ritual.ts'

const basalt: Paint = [0.078, 0.071, 0.066, 4],
  veil: Paint = [0.155, 0.157, 0.146, 4]
const bronze: Paint = [0.363, 0.229, 0.11],
  gold: Paint = [0.653, 0.457, 0.222],
  onyx: Paint = [0.064, 0.045, 0.031]
const skin: Paint = [0.465, 0.249, 0.148, 7]

// A single swept section per ridge avoids facet gaps in close-up.
function inlay(m: Model, c: Paint, path: V[], r: number) {
  m.join(
    c,
    path.map((p, k) => {
      const dir = unit(sub(path[Math.min(k + 1, path.length - 1)], path[Math.max(0, k - 1)]))
      const axis = unit(cross(dir, [0, 0, 1]))
      const side = cross(dir, axis)
      return Array.from({ length: 6 }, (_, i) =>
        add(p, add(mul(axis, r * Math.sin((i * tau) / 6)), mul(side, r * Math.cos((i * tau) / 6)))),
      )
    }),
    true,
    false,
  )
}
export function vestment() {
  const m = new Model()
  drape(
    m,
    basalt,
    [
      [0.008, 0.402, 0.34, -0.04],
      [0.069, 0.39, 0.321, -0.03],
      [0.54, 0.299, 0.24],
      [1.02, 0.245, 0.17],
      [1.41, 0.241, 0.158],
      [1.542, 0.174, 0.127],
    ],
    0.073,
    56,
  )
  for (let k = 0; k < 6; k++) {
    const y = 1.009 + 0.072 * k
    const w = 0.383 - 0.016 * k
    drape(
      m,
      shade(veil, 0.83 + 0.08 * Math.sin(k)),
      [
        [y - 0.057, w, 0.197, -0.01],
        [y, w + 0.022, 0.232, -0.008],
        [y + 0.115, w - 0.041, 0.177, -0.03],
      ],
      0.037,
      48,
      0.049 * Math.sin(k * 4),
    )
  }
  // The outer mantle narrows from the elbows to a sculpted hood.
  drape(
    m,
    basalt,
    [
      [1.399, 0.29, 0.205, -0.059],
      [1.529, 0.237, 0.19, -0.055],
      [1.69, 0.181, 0.173, -0.033],
      [1.812, 0.139, 0.141, -0.02],
      [1.856, 0.079, 0.086, -0.02],
      [1.865, 0.01, 0.02],
    ],
    0.029,
    46,
  )
  for (const s of sides) {
    for (let k = 0; k < 5; k++) {
      const d = 0.023 * k
      const path: V[] = Array.from({ length: 28 }, (_, j) => {
        const t = j / 27
        return [
          s * (0.037 + 0.13 * Math.sin(t * 3.3) + t * t * 0.079 + 0.036 * t),
          1.845 - 0.441 * t - 0.7 * d * t,
          0.033 + 0.132 * Math.sin(t * 1.93) + 0.4 * d * t,
        ]
      })
      inlay(m, shade(veil, 1.19 - 0.069 * k), path, 0.013)
      if (k === 4)
        inlay(
          m,
          bronze,
          path.map((p) => add(p, [0, -0.016, 0.006])),
          0.003,
        )
    }
  }
  // Collar, copper fastening, falling chains.
  for (let j = 0; j < 9; j++) {
    const x = (j - 4) * 0.017
    const y = 1.31 + 0.276 * Math.abs(x)
    m.rail(bronze, [x, y, 0.211], [x * 1.44, y - 0.185 + 0.024 * Math.cos(j), 0.233], 0.0019, 7)
    m.oval(gold, x, y, 0.213, 0.006, 0.009, 0.007)
  }
  return m
}
export function faceplate() {
  const m = new Model()
  m.oval(onyx, 0, 0, 0, 0.146, 0.196, 0.128, 48)
  function edge(x: number, y: number): V {
    return [x, y, 0.128 * Math.sqrt(Math.max(0.02, 1 - (x / 0.146) ** 2 - (y / 0.196) ** 2))]
  }
  for (const s of sides) {
    // Concentric raised bronze ridges and a central seam rising to a crest.
    for (let j = 0; j < 10; j++) {
      const w = 0.008 + 0.0054 * j
      const path = Array.from({ length: 49 }, (_, k) => {
        const a = (k * tau) / 48
        const y = 0.019 + (w * 1.94 + 0.002) * Math.sin(a)
        return edge(s * (0.065 + w * Math.cos(a) - 0.011 * Math.sin(a) ** 2), y)
      })
      inlay(m, shade(j % 3 ? bronze : gold, 0.89 + 0.117 * Math.sin(j * 2.26)), path, 0.0027)
    }
    m.oval(onyx, s * 0.065, 0.019, 0.118, 0.006, 0.009, 0.007)
    for (let j = 0; j < 4; j++) {
      const path: V[] = Array.from({ length: 30 }, (_, i) => {
        const t = i / 29
        const [x, y, z] = edge(
          s * (0.002 + j * 0.0045 + 0.008 * Math.sin(2.44 * t) ** 8),
          -0.193 + t * 0.387,
        )
        return [x, y + 0.049 * t ** 9, z + 0.028 * Math.sin(1.95 * t) + 0.002 * j]
      })
      inlay(m, j % 2 ? gold : bronze, path, 0.0027)
    }
    for (let j = 0; j < 6; j++) {
      const path: V[] = Array.from({ length: 22 }, (_, i) => {
        const t = i / 21
        return edge(s * (0.004 + (0.111 - 0.003 * j) * t), -0.191 + 0.008 * j + 0.127 * t ** 1.78)
      })
      inlay(m, bronze, path, 0.0029)
    }
  }
  return m
}
export function flask() {
  const m = new Model()
  // Vessel material reads local height for the meniscus in works.glsl.
  m.oval([0.03, 0.21, 0.87, 15], 0, 0, 0, 0.095, 0.096, 0.095, 48)
  m.post(onyx, 0, 0.069, 0, 0.065, 0.015, 36, 0.043)
  m.post(bronze, 0, 0.075, 0, 0.061, 0.026, 36, 0.025)
  m.post(gold, 0, 0.096, 0, 0.022, 0.202, 24, 0.011)
  for (let k = 0; k < 9; k++) {
    const r = 0.023 - k * 0.00125
    m.post(k % 2 ? bronze : onyx, 0, 0.105 + k * 0.023, 0, r, 0.004, 28)
  }
  for (let k = 0; k < 12; k++) {
    const a = (tau * k) / 12
    const r = 0.062
    m.oval(gold, r * Math.cos(a), 0.071, r * Math.sin(a), 0.007, 0.01, 0.007, 10)
    m.rail(
      bronze,
      [0.02 * Math.cos(a), 0.105, 0.02 * Math.sin(a)],
      [0.012 * Math.cos(a + 0.8), 0.286, 0.012 * Math.sin(a + 0.8)],
      0.0011,
      6,
    )
  }
  m.post(gold, 0, 0.294, 0, 0.014, 0.012, 18, 0.017)
  m.post(onyx, 0, 0.305, 0, 0.012, 0.002, 24)
  m.oval([0.012, 0.224, 0.708, 3], 0, 0.307, 0, 0.0068, 0.003, 0.0068, 20)
  return m
}
function cap() {
  const m = new Model()
  m.post(bronze, 0, -0.007, 0, 0.02, 0.037, 20, 0.015)
  m.post(gold, 0, 0.002, 0, 0.022, 0.006, 22)
  m.oval(gold, 0, 0.041, 0, 0.019, 0.024, 0.019, 20)
  return m
}

function sleeve() {
  const m = new Model()
  drape(
    m,
    veil,
    [
      [0, 0.064, 0.068],
      [0.21, 0.091, 0.09],
      [0.451, 0.109, 0.109],
      [0.593, 0.124, 0.126],
      [0.694, 0.106, 0.1],
      [0.717, 0.076, 0.071],
      [0.794, 0.063, 0.064],
      [0.907, 0.043, 0.044],
      [1, 0.036, 0.04],
    ],
    0.045,
    26,
  )
  for (let i = 0; i < 3; i++) m.post(bronze, 0, 0.741 + i * 0.039, 0, 0.079 - 0.006 * i, 0.024, 24)
  return m
}

function hand(s: number) {
  const m = new Model()
  m.oval(skin, 0, 0, 0, 0.037, 0.049, 0.048, 18)
  for (let i = 0; i < 4; i++) {
    const y = 0.022 - 0.018 * i
    const a: V = [0, y, 0.023],
      b: V = [-s * 0.026, y + 0.004, 0.055],
      c: V = [-s * (0.067 - 0.006 * Math.abs(i - 1)), y + 0.008, 0.075]
    m.rail(skin, a, b, 0.011, 10, 0.009)
    m.rail(skin, b, c, 0.01, 10, 0.008)
    m.oval(skin, ...c, 0.009, 0.009, 0.009)
    if (i === 2) m.rail(gold, [-s * 0.016, y + 0.002, 0.04], [-s * 0.021, y + 0.003, 0.047], 0.0116, 9)
  }
  m.rail(skin, [0, 0.016, -0.01], [-0.014 * s, 0.067, 0.021], 0.016, 12, 0.012)
  m.oval(skin, -s * 0.017, 0.067, 0.022, 0.012, 0.017, 0.013)
  return m
}
function keeper(works: Works) {
  const create = (name: string, make: () => Model) =>
    works.instance('Keeper / ' + name, () => {
      const m = make()
      for (let i = 3; i < m.colors.length; i += 4) m.colors[i] += 48
      return m
    })
  const clothes = create('mantle', vestment)
  const mask = create('bronze', faceplate),
    bottle = create('flask', flask),
    stopper = create('lid', cap)
  for (const part of [mask, bottle, stopper]) part.parent = clothes
  const arms = sides.map((s) => {
    const upper = create('sleeve', sleeve),
      lower = create('sleeve', sleeve),
      palm = create('hand' + s, () => hand(s))
    for (const part of [upper, lower, palm]) part.parent = clothes
    return { s, upper, lower, palm }
  })
  const up = Vector3.Up(),
    offset = new Vector3()
  const segment = (mesh: typeof clothes, a: V, b: V) => {
    mesh.position.set(...a)
    offset.set(...sub(b, a))
    mesh.scaling.y = offset.length()
    Quaternion.FromUnitVectorsToRef(
      up,
      offset.normalize(),
      (mesh.rotationQuaternion ??= Quaternion.Identity()),
    )
  }
  const pose = (time: number, ritual: Ritual) => {
    const { lift, touch, draw, aside, offer, tip, exit } = ritual.spent
      ? { lift: 0, touch: 0, draw: 0, aside: 0, offer: 0, tip: 0, exit: 0 }
      : ritual.sample()
    const breathing = Math.sin(time * 1.64) * 0.004
    const raise = lift * (1 - exit)
    mask.position.set(0, 1.647 + breathing, 0.122)
    mask.rotation.set(
      0.194 - 0.13 * raise + 0.135 * offer,
      0.023 * Math.sin(0.8 * time),
      -0.049 * raise + 0.06 * offer,
    )
    const placement = pour(raise, offer, tip)
    const { x, z, tilt, turn } = placement
    const y = placement.y + breathing
    bottle.position.set(x, y, z)
    bottle.rotation.set(tilt, turn, 0)
    stopper.position.set(
      x - 0.284 * aside + 0.035 * offer,
      y + 0.302 + 0.124 * draw - 0.223 * aside - 0.243 * offer,
      z - 0.111 * aside - 0.234 * offer,
    )
    stopper.rotation.set(0.55 * aside, 0.66 * draw, 1.17 * aside)
    for (const { s, palm, upper, lower } of arms) {
      const pull = s === -1 ? touch : 0
      const grasp: V = [
        mix(x + 0.09 * s - 0.036 * tip, stopper.position.x - 0.068, pull),
        mix(y - 0.034 - 0.038 * tip, stopper.position.y + 0.011, pull),
        mix(z - 0.009, stopper.position.z - 0.042, pull),
      ]
      const elbow: V = [
        s * (0.34 + 0.031 * pull - 0.059 * offer),
        1.017 + raise * 0.061 + 0.16 * pull + 0.19 * offer,
        0.141 + 0.179 * offer,
      ]
      segment(upper, [0.224 * s, 1.421, -0.008], elbow)
      segment(lower, elbow, grasp)
      palm.position.set(...grasp)
      palm.rotation.z = s * (-0.27 - 0.417 * offer + 0.08 * pull)
    }
  }
  return { clothes, pose }
}

export function attend(works: Works) {
  let attendant: ReturnType<typeof keeper> | undefined
  let time = 0
  return (ritual: Ritual, camera: FreeCamera, dt: number) => {
    time += dt
    const a =
      ritual.hall ??
      burrows.find(
        (b) =>
          !b.vault && Math.abs(b.x - camera.position.x) < 71 && Math.abs(b.z - camera.position.z) < 91,
      )
    if (!a || works.destroyed(a.x, a.z)) {
      attendant?.clothes.setEnabled(false)
      return
    }
    attendant ??= keeper(works)
    const { clothes, pose } = attendant
    const center = under(a, 0, 24.48)
    clothes.setEnabled(true)
    clothes.position.set(center.x, a.level, center.z)
    clothes.rotation.y = a.turn === 1 ? Math.PI : 0
    pose(time, ritual)
    if (!ritual.active || ritual.spent) return
    const { enter, lift, offer, tip, exit } = ritual.sample()
    const k = enter * (1 - exit)
    const t = a.turn === 1 ? 0 : Math.PI
    const delta = t - camera.rotation.y
    camera.rotation.y += k * Math.atan2(Math.sin(delta), Math.cos(delta))
    camera.rotation.x = mix(camera.rotation.x, 0.28 - 0.266 * lift - 0.013 * offer - 0.145 * tip, k)
    camera.rotation.z *= 1 - k
    const p = camera.position
    p.x = mix(p.x, center.x + a.turn * (-0.048 + 0.048 * offer), k)
    p.y = mix(p.y, a.level + 1.438 - 0.036 * offer + 0.007 * Math.sin(1.6 * time), k)
    p.z = mix(p.z, center.z - a.turn * (1.43 - 0.528 * offer), k)
    camera.fov = mix(1.08, 0.976 - 0.05 * lift - 0.018 * offer, k)
  }
}
