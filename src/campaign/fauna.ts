import { Model, shade, sides, tau, type Paint, type V } from '../works/model.ts'
import { rand, smooth, clamp } from '../geography.ts'
import type { Direction } from '../cycle.ts'
import { bodyPose, type FieldLife } from './fieldLife.ts'
import type { Pool } from './batches.ts'

// The fractional material selects short, directional fur at high zoom.
const dun: Paint = [0.548, 0.306, 0.153, 4.375],
  buff: Paint = [0.768, 0.532, 0.304, 4.375],
  cream: Paint = [0.9, 0.797, 0.593, 4.375]
const kohl: Paint = [0.06, 0.028, 0.019, 4.375],
  pupil: Paint = [0.027, 0.015, 0.012, 2],
  glint: Paint = [1.06, 0.89, 0.717, 3]
const joint = (col: Paint, n: number): Paint => [col[0], col[1], col[2], (col[3] ?? 4) + 16 * n]

// Fine tapered guard hairs break the outline at the ears, cheeks and
// haunches. They take the colour and skeletal joint of the undercoat.
function fur(m: Model, c: Paint, center: V, size: V, count: number, length: number) {
  const roll = rand(2115 + count)
  for (let i = 0; i < count; i++) {
    const y = roll() * 2 - 1,
      a = tau * roll(),
      r = Math.sqrt(1 - y * y)
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r
    const coat = shade(c, 0.79 + 0.51 * roll())
    const h = length * (0.51 + 0.64 * roll())
    const w = length * (0.09 + 0.13 * roll())
    const u = center[0] + size[0] * x,
      v = center[1] + size[1] * y,
      q = center[2] + size[2] * z
    const k = m.positions.length / 3
    for (const side of sides)
      m.vertex(
        [
          u - w * side * Math.cos(a) - 0.14 * h * x,
          v - 0.1 * y * h,
          q + w * side * Math.sin(a) - 0.14 * h * z,
        ],
        [x, y, z],
        coat,
        0.5,
        0.5,
      )
    m.vertex(
      [u + h * (x + 0.17 * Math.sin(a * 19)), v + h * (y - 0.9), q + h * (z - 0.44)],
      [x, y, z],
      coat,
      0.5,
      0.5,
    )
    m.indices.push(k, k + 1, k + 2)
  }
}

function mouse() {
  const m = new Model()
  // A jerboa's balance comes from an exceptionally long tufted tail.
  const body = joint(dun, 10),
    bib = joint(cream, 10)
  m.oval(body, 0, 0.083, 0, 0.041, 0.059, 0.04, 20)
  fur(m, body, [0, 0.083, 0], [0.041, 0.059, 0.04], 835, 0.0048)
  m.oval(bib, 0, 0.083, 0.017, 0.037, 0.056, 0.031, 16)
  m.oval(body, 0, 0.139, 0.024, 0.038, 0.035, 0.039, 24)
  fur(m, body, [0, 0.139, 0.024], [0.038, 0.035, 0.039], 847, 0.0028)
  m.oval(bib, 0, 0.129, 0.045, 0.036, 0.019, 0.031, 20)
  fur(m, bib, [0, 0.129, 0.045], [0.036, 0.019, 0.031], 420, 0.0023)
  fur(m, bib, [0, 0.083, 0.017], [0.037, 0.056, 0.031], 771, 0.0039)
  m.rail(joint(dun, 10), [0, 0.151, 0.051], [0, 0.137, 0.071], 0.013, 10, 0.005)
  m.oval(joint(kohl, 10), 0, 0.138, 0.075, 0.006, 0.004, 0.004)
  for (const s of sides) {
    m.oval(joint(shade(dun, 0.85), 11), 0.029 * s, 0.054, -0.012, 0.021, 0.036, 0.03, 12)
    m.rail(joint(dun, 11), [0.034 * s, 0.053, 0.009], [0.037 * s, 0.013, -0.03], 0.013, 8, 0.006)
    const paw = joint(cream, 11)
    m.oval(paw, 0.037 * s, 0.011, -0.027, 0.007, 0.01, 0.011)
    m.rail(paw, [0.037 * s, 0.009, -0.03], [0.041 * s, 0.006, 0.033], 0.007, 8, 0.005)
    m.oval(paw, 0.041 * s, 0.006, 0.035, 0.008, 0.006, 0.017)
    for (const toe of [-1, 0, 1]) {
      m.rail(
        paw,
        [0.041 * s + 0.004 * toe, 0.006, 0.038],
        [0.041 * s + 0.007 * toe, 0.003, 0.057 - 0.004 * Math.abs(toe)],
        0.0034,
        6,
        0.0018,
      )
    }
    m.rail(bib, [0.026 * s, 0.114, 0.025], [0.017 * s, 0.087, 0.054], 0.01, 8, 0.006)
    m.oval(bib, 0.015 * s, 0.091, 0.056, 0.006, 0.008, 0.008)
    m.oval(joint(buff, 10), 0.022 * s, 0.149, 0.045, 0.013, 0.013, 0.011, 16)
    m.oval(joint(kohl, 10), 0.024 * s, 0.149, 0.046, 0.011, 0.0108, 0.01, 16)
    m.oval(joint(pupil, 10), 0.025 * s, 0.15, 0.047, 0.0095, 0.01, 0.009, 16)
    m.oval(joint(glint, 10), 0.028 * s, 0.155, 0.054, 0.0016, 0.0016, 0.0016, 6)
    for (let j = 0; j < 7; j++) {
      const base: V = [0.019 * s, 0.132, 0.064]
      const bend: V = [(0.04 + 0.002 * Math.sin(5 * j)) * s, 0.126 + 0.003 * j, 0.077 - 0.003 * j]
      m.rail(bib, base, bend, 0.00041, 4, 0.00028)
      m.rail(
        bib,
        bend,
        [(0.071 + 0.012 * Math.sin(j * 0.7)) * s, 0.109 + 0.0075 * j, 0.081 - 0.008 * j],
        0.00029,
        4,
        0.000048,
      )
    }
    m.place([0.022 * s, 0.162, 0.014], [-0.37, -s * 0.31, -s * 0.41], () => {
      m.oval(joint(buff, 10), 0, 0.028, 0, 0.0225, 0.046, 0.0082, 20)
      fur(m, joint(buff, 10), [0, 0.028, 0], [0.0225, 0.046, 0.0082], 361, 0.00191)
      m.oval(joint([0.661, 0.271, 0.192, 4.375], 10), 0, 0.028, 0.004, 0.0181, 0.04, 0.006, 20)
      m.oval(joint([0.378, 0.131, 0.083, 4.375], 10), 0, 0.021, 0.007, 0.0098, 0.027, 0.004, 16)
      m.oval(joint(dun, 10), 0, 0.006, 0.007, 0.009, 0.022, 0.004, 10)
    })
  }
  let prev: V = [0, 0.044, -0.018]
  for (let i = 1; i <= 16; i++) {
    const u = i / 16
    const point: V = [
      0.071 * Math.sin(u * 5.62) * u,
      0.044 - 0.038 * Math.sin(u * 2.79),
      -0.024 - u * 0.226,
    ]
    const tuft = (k: number) =>
      0.0036 + 0.0055 * smooth(clamp((k - 10) / 3)) - 0.0082 * smooth(clamp((k - 14) / 2))
    m.rail(joint(i >= 15 ? cream : i >= 12 ? kohl : buff, 9), prev, point, tuft(i - 1), 9, tuft(i))
    if (i >= 12 && i <= 15)
      fur(
        m,
        joint(i === 15 ? cream : kohl, 9),
        point,
        [tuft(i) * 0.73, tuft(i) * 0.75, 0.009],
        49 + i,
        0.0031,
      )
    prev = point
  }
  return m
}
function fox() {
  const m = new Model()
  const head = joint(buff, 10)
  m.oval(dun, 0, 0.252, -0.047, 0.114, 0.126, 0.289, 16)
  fur(m, dun, [0, 0.252, -0.047], [0.114, 0.126, 0.289], 1078, 0.015)
  m.oval(cream, 0, 0.231, 0.027, 0.102, 0.114, 0.244, 14)
  m.rail(buff, [0, 0.272, 0.131], [0, 0.375, 0.22], 0.115, 14, 0.092)
  m.oval(head, 0, 0.398, 0.238, 0.099, 0.093, 0.112, 16)
  fur(m, head, [0, 0.398, 0.238], [0.099, 0.093, 0.112], 880, 0.0127)
  m.oval(joint(cream, 10), 0, 0.371, 0.263, 0.096, 0.069, 0.106, 14)
  m.rail(head, [0, 0.403, 0.278], [0, 0.379, 0.393], 0.051, 10, 0.023)
  m.oval(joint(pupil, 10), 0, 0.384, 0.397, 0.026, 0.016, 0.019)
  for (const s of sides) {
    m.place([0.054 * s, 0.45, 0.213], [-0.32, -s * 0.49, -s * 0.35], () => {
      const ear = (colour: Paint, y: number, x: number, z: number) => {
        m.join(
          joint(colour, 10),
          [0, 0.29, 0.65, 1].map((u) =>
            Array.from({ length: 10 }, (_, k): V => [
              x * Math.cos((k * tau) / 10) * (0.61 + u - u * u * 1.5),
              u * y,
              z + 0.024 * Math.sin((k * tau) / 10) * (1 - u * 0.91),
            ]),
          ),
          true,
        )
      }
      ear(dun, 0.197, 0.087, 0)
      ear([0.597, 0.285, 0.212], 0.171, 0.063, 0.01)
    })
    m.oval(joint(pupil, 10), 0.053 * s, 0.417, 0.319, 0.014, 0.015, 0.015)
    m.oval(joint(glint, 10), 0.055 * s, 0.421, 0.332, 0.003, 0.003, 0.003, 6)
    m.rail(joint(kohl, 10), [s * 0.043, 0.399, 0.333], [s * 0.077, 0.417, 0.298], 0.006, 5, 0.013)
    for (const k of sides) {
      const leg = 12 + Number(s * k > 0)
      const x = 0.076 * s,
        z = k > 0 ? 0.148 : -0.214
      m.oval(joint(buff, leg), x, 0.217, z, 0.047, 0.111, 0.069)
      m.rail(joint(cream, leg), [x, 0.205, z], [x, 0.03, z - 0.049], 0.039, 10, 0.02)
      m.oval(joint(kohl, leg), x, 0.024, z - 0.03, 0.028, 0.023, 0.051, 10)
    }
  }
  let prev: V = [0, 0.299, -0.226]
  for (let i = 1; i <= 13; i++) {
    const u = i / 13
    const point: V = [0.021 * Math.sin(6 * u), 0.293 - 0.17 * Math.sin(2.63 * u), -0.226 - u * 0.436]
    const radius = (v: number) => 0.028 + 0.047 * Math.sin(v * 3.1)
    m.rail(
      joint(i > 10 ? kohl : i > 7 ? dun : buff, 9),
      prev,
      point,
      radius(u - 0.08),
      10,
      i === 13 ? 0.006 : radius(u),
    )
    prev = point
  }
  return m
}
function hawk() {
  const m = new Model()
  m.oval(kohl, 0, 0, 0, 0.083, 0.075, 0.243)
  m.oval(cream, 0, -0.019, 0.024, 0.072, 0.063, 0.21)
  m.oval(kohl, 0, 0.031, 0.199, 0.066, 0.069, 0.097)
  m.rail(dun, [0, 0.04, 0.269], [0, 0.009, 0.336], 0.044, 6, 0.008)
  for (const s of sides) {
    for (let i = 0; i < 16; i++) {
      const u = i / 15
      const x = 0.05 + 0.548 * u
      m.place(
        [s * x, 0.009 - 0.029 * u, 0.093 + 0.139 * Math.sin(u * 2.6)],
        [0, -s * u * 0.484, 0],
        () => {
          const length = 0.301 + 0.123 * Math.sin(u * 2.59) - Math.max(0, u - 0.82) * 0.65
          m.oval(
            joint(i > 9 ? kohl : shade(dun, 0.81 - 0.027 * i), 8),
            0,
            0,
            -length * 0.5,
            0.046,
            0.023,
            length * 0.54,
            8,
          )
          m.oval(joint(kohl, 8), 0, 0.009, -length * 0.25, 0.048, 0.022, length * 0.31, 8)
        },
      )
    }
    for (let j = 0; j < 7; j++)
      m.rail(
        kohl,
        [s * 0.031, 0, -0.097],
        [s * (0.024 + 0.018 * j), -0.018, -0.411 + 0.013 * j],
        0.024,
        5,
        0.02,
      )
  }
  return m
}

export function wildlife(make: Pool, life: FieldLife) {
  const models = {
    mouse: make('kangaroo mice', mouse, 46),
    fox: make('kit foxes', fox, 32),
    hawk: make('desert hawks', hawk, 15),
  }
  return (eye: Direction, time: number, storm: number) => {
    const haze = smooth(clamp((0.88 - storm) * 4))
    if (haze > 0)
      for (const a of life.wildlife.visible.values()) {
        const fade = a.kind === 'hawk' ? 1 : smooth(clamp((1 - a.range) / 0.189))
        models[a.kind].put(
          a.x,
          a.y,
          a.z,
          a.yaw,
          a.scale * fade * haze,
          a.pitch,
          a.bank,
          a.twitch,
          a.turn,
          a.foot,
          0.95,
        )
      }
    for (const a of Object.values(life.state.bodies)) {
      if (a.kind === 'human' || (a.x - eye.x) ** 2 + (a.z - eye.z) ** 2 > 370 ** 2) continue
      const { fall, y } = bodyPose(a, time)
      // Settle on one side with the legs and ears clear of the sand.
      const lift = a.kind === 'hawk' ? 0.068 : a.kind === 'fox' ? 0.102 : 0.042
      const bank = a.bank ?? 0
      const roll = a.kind === 'hawk' ? Math.PI : bank < 0 ? -1.53 : 1.53
      models[a.kind].put(
        a.x,
        y + lift * a.scale * fall,
        a.z,
        a.yaw,
        a.scale,
        (a.pitch ?? 0) * fall + 0.19 * Math.sin(fall * Math.PI),
        bank * fall + roll * fall,
        a.kind === 'hawk' ? -0.67 * fall : 0,
        0,
        0,
        a.drained ? 0.48 : 0.84,
      )
    }
  }
}
