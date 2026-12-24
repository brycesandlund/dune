import { Model, brass, iron, steel, rubber, shade, sides, type Paint, type V } from '../works/model.ts'
import { rand, cellSeed, clamp, smooth } from '../geography.ts'
import { city, cityLevel } from '../landmarks.ts'
import { boroughs } from '../boroughs.ts'
import type { Direction } from '../cycle.ts'
import { hearths, south, rangeTo } from './atlas.ts'
import { type War, rally, standard, trooper } from './state.ts'
import { infantry, pairs, type Clock, type Fighter, type Side } from './battle.ts'
import { procession } from './ceremony.ts'
import { closeFigure } from './kit.ts'
import type { Batch, Pool } from './batches.ts'

const ink: Paint = [0.036, 0.038, 0.046, 4],
  bone: Paint = [0.77, 0.645, 0.465, 4],
  copper: Paint = [0.44, 0.167, 0.056, 4]
const green: Paint = [0.055, 0.185, 0.14, 4],
  blue: Paint = [0.091, 0.157, 0.207, 4],
  wine: Paint = [0.36, 0.042, 0.027, 4]
const cloaks: Paint[] = [
  copper,
  bone,
  blue,
  [0.306, 0.221, 0.155, 4],
  [0.16, 0.087, 0.058, 4],
  [0.51, 0.35, 0.208, 4],
  ink,
  green,
]
const uniforms = { hawk: green, iron: ink, tribes: blue, legion: [0.347, 0.319, 0.278, 4] as Paint }
const joint = (p: Paint, n: number): Paint => [p[0], p[1], p[2], (p[3] ?? 0) + 16 * n]
const desertWrap: Paint[] = [
  [0.578, 0.479, 0.358, 4],
  [0.206, 0.149, 0.114, 4],
  [0.351, 0.322, 0.275, 4],
]
const dress = (id: number, team?: Side) => ({
  suit: team ? uniforms[team] : cloaks[id],
  wrap: team
    ? team === 'legion'
      ? steel
      : team === 'iron'
        ? iron
        : team === 'hawk'
          ? green
          : desertWrap[id]
    : cloaks[(id * 3 + 1) % 8],
})
const skin: Paint = [0.301, 0.142, 0.079, 4]
const knife: Paint = [0.718, 0.782, 0.79]
const glow: Paint = [0.97, 0.48, 0.135, 3]
const cloth = (p: Paint, n = 6) => joint(p, n)
function figure(id: number, team?: Side, near = false) {
  const m = new Model()
  const { suit, wrap } = dress(id, team)
  const desert = team === 'tribes'
  const robe = !team
  const ring = (y: number, rx: number, rz: number, z = 0, n = near ? 14 : 7): V[] =>
    Array.from({ length: n }, (_, i) => {
      const a = (i * Math.PI * 2) / n
      const r = 1 + 0.072 * Math.sin(a * 5 + y * 0.4)
      return [r * rx * Math.cos(a), y, z + r * rz * Math.sin(a)]
    })
  for (const s of sides) {
    const leg = s < 0 ? 1 : 2
    const x = 0.109 * s
    const shank = leg + 13
    if (near) {
      m.rail(joint(shade(suit, 0.78), leg), [x, 0.467, 0], [x, 0.953, 0], 0.092, 8, 0.114)
      m.rail(joint(shade(suit, 0.75), shank), [x, 0.105, 0], [x, 0.505, 0], 0.073, 7, 0.094)
      m.rail(joint(ink, shank), [x, 0.106, 0], [x, 0.327, 0], 0.084, 8, 0.095)
      m.rail(joint(shade(suit, 0.85), shank), [x, 0.223, 0], [x, 0.251, 0], 0.093, 8, 0.095)
      m.oval(joint(iron, shank), x, 0.472, 0.06, 0.092, 0.103, 0.051, 8)
      m.oval(joint(rubber, shank), x, 0.082, 0.053, 0.091, 0.087, 0.157, 8)
    } else m.rail(joint(shade(suit, 0.57), leg), [x, 0.108, 0], [x, 0.92, 0], 0.071, 5, 0.103)
    m.box(joint(rubber, shank), x, 0.046, 0.049, 0.152, 0.088, 0.268)
  }
  if (robe) {
    const hem = 0.21 + 0.052 * (id % 4)
    m.join(cloth(suit, 5), [ring(hem, 0.295, 0.233, -0.065), ring(0.89, 0.195, 0.148)], true)
    if (near) {
      m.join(
        cloth(wrap, 5),
        [ring(hem + 0.025, 0.299, 0.236, -0.064), ring(hem + 0.045, 0.297, 0.234, -0.064)],
        true,
        false,
      )
      m.join(
        cloth(shade(suit, 0.84), 5),
        [ring(hem + 0.079, 0.291, 0.214, -0.093), ring(1.41, 0.248, 0.198, -0.07)],
        true,
        false,
      )
    }
  }
  m.join(
    cloth(suit),
    [
      ring(0.798, 0.223, 0.165),
      ring(1.069, 0.173, 0.135),
      ring(1.4, 0.262, 0.151),
      ring(1.503, 0.148, 0.115),
    ],
    true,
  )
  if (desert) {
    const mantle = shade(wrap, 0.72)
    m.join(
      cloth(mantle),
      [ring(1.331, 0.232, 0.188, -0.045), ring(1.428, 0.28, 0.159, -0.021), ring(1.538, 0.164, 0.156)],
      true,
      false,
    )
    const clothEdge = cloth(shade(mantle, 1.16), 5)
    const bottom = 0.549 + id * 0.102
    const panel = (y: number, x: number, z: number, w: number): V[] => [
      [x - w, y, z],
      [x - 0.51 * w, y - 0.05, z - 0.029],
      [x, y, z - 0.015],
      [x + w, y - 0.072, z - 0.038],
    ]
    const rows = [
      panel(1.498, -0.079, -0.121, 0.077),
      panel(1.36, -0.074, -0.197, 0.104),
      panel(1.073, -0.084, -0.248, 0.091),
      panel(bottom, -0.113, -0.291, 0.135),
    ]
    for (let n = 1; n < rows.length; n++) {
      const a = rows[n - 1],
        b = rows[n]
      for (let k = 0; k < 3; k++) m.face(clothEdge, a[k], a[k + 1], b[k + 1], b[k])
    }
    if (near) {
      m.box(cloth(iron), 0.124, 0.987, -0.149, 0.16, 0.141, 0.111, 0.039)
      m.box(cloth(shade(wrap, 0.69)), 0.124, 1.03, -0.214, 0.142, 0.036, 0.025)
      m.rail(cloth(iron), [0.093, 1.205, -0.218], [0.124, 1.45, -0.162], 0.055, 8)
      m.rail(cloth(shade(wrap, 0.51)), [0.115, 1.31, -0.246], [0.124, 1.438, -0.199], 0.016, 6)
      for (const s of sides)
        m.rail(
          cloth(shade(suit, 1.23)),
          [s * 0.193, 1.435, -0.115],
          [s * 0.118, 1.074, -0.215],
          0.023,
          6,
        )
    }
  }
  m.post(cloth(shade(wrap, 0.63)), 0, 0.984, 0.006, 0.204, 0.103, 7, 0.197)
  if (near) {
    m.box(cloth(brass), 0, 1.035, 0.2, 0.096, 0.076, 0.035)
    m.rail(cloth(shade(wrap, 0.8)), [-0.18, 1.454, 0.109], [0.149, 1.068, 0.139], 0.054, 7, 0.051)
    m.rail(cloth(shade(wrap, 0.81)), [-0.187, 1.454, -0.123], [0.15, 1.057, -0.134], 0.066, 6, 0.045)
    if (!team) m.oval(cloth(shade(copper, 0.53)), 0.18, 0.935, 0.023, 0.114, 0.17, 0.131, 8)
    else {
      m.hull(
        cloth(shade(suit, 1.48)),
        [1.12, 0, 0.11, 0.331, 0.151, 0.06],
        [1.376, 0, 0.094, 0.464, 0.2, 0.076],
      )
      m.box(cloth(team === 'iron' ? copper : brass), 0.087, 1.326, 0.196, 0.096, 0.026, 0.012)
      m.box(cloth(rubber), 0, 1.222, -0.18, 0.348, 0.374, 0.13, 0.061)
    }
  }
  for (const s of sides) {
    const arm = s < 0 ? 3 : 4
    const x = 0.236 * s
    const armPaint = joint(suit, arm),
      hand = joint(team ? ink : skin, arm)
    const guard = team && s < 0
    const wrist: V = [guard ? -0.162 : x * 1.21, guard ? 1.269 : 0.862, guard ? 0.379 : 0.156]
    const elbow: V = [x * 1.23, 1.095, guard ? 0.102 : -0.036]
    m.rail(armPaint, [x * 0.854, 1.417, 0], elbow, 0.111, 6, 0.085)
    m.rail(joint(shade(suit, 0.86), arm), elbow, wrist, 0.091, 6, robe ? 0.079 : 0.054)
    if (near) {
      m.oval(
        joint(shade(team ? suit : wrap, team ? 1.07 : 1.24), arm),
        x,
        1.354,
        0,
        0.125,
        0.142,
        0.149,
        8,
      )
      m.oval(hand, ...wrist, 0.071, 0.093, 0.073, 8)
      m.rail(joint(team ? iron : shade(wrap, 0.86), arm), wrist, elbow, 0.079, 8, 0.092)
    }
    if (team && s === 1) {
      m.rail(joint(steel, arm), [0.29, 0.836, 0.007], [0.29, 0.902, 0.296], 0.028, 6)
      m.rail(joint(brass, arm), [0.29, 0.813, 0.26], [0.29, 0.983, 0.227], 0.026, 4)
      m.rail(
        joint(team === 'tribes' ? bone : knife, arm),
        [0.29, 0.899, 0.254],
        [0.29, 1.121, team === 'tribes' ? 0.78 : 1.097],
        0.045,
        4,
        0.004,
      )
    }
  }
  m.join(
    cloth(wrap),
    [
      ring(1.393, 0.218, 0.171),
      ring(1.539, 0.153, 0.152, 0.017),
      ring(1.717, 0.147, 0.143, 0.027),
      ring(1.799, 0.093, 0.102, 0.014),
    ],
    true,
  )
  m.box(cloth(team && !desert ? iron : shade(skin, 1.21)), 0, 1.622, 0.143, 0.189, 0.147, 0.063)
  m.post(cloth(shade(wrap, 0.73)), 0, 1.477, 0.02, 0.172, 0.123, 8, 0.16)
  if (near) {
    m.oval(cloth(shade(wrap, 1.15)), 0, 1.731, 0.011, 0.16, 0.089, 0.172, 10)
    m.oval(cloth(shade(wrap, 0.78)), 0, 1.536, 0.075, 0.142, 0.077, 0.121, 10)
    m.rail(cloth(shade(suit, 1.3)), [-0.148, 1.679, 0.115], [0.137, 1.712, 0.112], 0.055, 8, 0.044)
    if (!team || desert) {
      for (const s of sides) {
        m.oval(cloth(rubber), s * 0.044, 1.633, 0.179, 0.024, 0.013, 0.007, 6)
        m.oval(
          cloth(team ? [0.11, 0.52, 0.96, 3] : shade(bone, 0.74)),
          s * 0.045,
          1.633,
          0.185,
          0.008,
          0.006,
          0.004,
          6,
        )
      }
      m.oval(cloth(skin), 0, 1.61, 0.17, 0.023, 0.034, 0.024, 6)
    } else {
      m.oval(cloth([0.041, 0.074, 0.075, 2]), 0, 1.635, 0.158, 0.123, 0.055, 0.047, 8)
      for (const s of sides)
        m.rail(cloth(rubber), [s * 0.074, 1.564, 0.163], [s * 0.182, 1.368, -0.123], 0.022, 6)
    }
  }
  return m
}

const dye = { Atreides: green, Harkonnen: wine, Fremen: blue }
type Flag = keyof typeof dye
function standardModel(faction: Flag) {
  const m = new Model(),
    bg = joint(dye[faction], 7),
    thread = joint(faction === 'Harkonnen' ? ink : bone, 7)
  const hem = joint(brass, 7)
  m.post(iron, 0, 0, 0, 0.091, 10, 8, 0.053)
  m.post(brass, 0, 9.83, 0, 0.133, 0.57, 8, 0.013)
  m.post(steel, 0, 0, 0, 0.34, 0.57, 8, 0.24)
  for (let j = 0; j < 16; j++) {
    const a = j * 0.28,
      b = a + 0.28
    const quad = (c: Paint, y: number, h: number, q = 0) =>
      m.face(c, [a, y, q], [b, y, q], [b, y + h, q], [a, y + h, q])
    quad(bg, 7.14, 2.53)
    for (const side of sides) {
      quad(hem, 7.23, 0.046, side * 0.016)
      quad(hem, 9.527, 0.043, side * 0.016)
      const u = Math.abs(j - 7.5) / 8
      if (faction === 'Harkonnen') {
        if (u < 0.58) quad(thread, 7.52 + u * 0.9, 1.2 - u * 0.55, side * 0.032)
        if (u > 0.47 && u < 0.83) quad(thread, 8.7 - (0.83 - u) * 2.6, 0.63, side * 0.032)
      } else if (faction === 'Atreides') {
        if (u < 0.88) quad(thread, 8.16 + 0.73 * u, 0.46 - 0.32 * u, side * 0.032)
        if (u < 0.55) quad(thread, 7.72 + 1.1 * u, 0.24, side * 0.032)
        if (u < 0.13) quad(thread, 7.53, 1.32, side * 0.032)
      } else if (u < 0.86) {
        quad(thread, 8.41 + Math.sin(j * 0.75) * 0.28, 0.166, side * 0.032)
        quad(thread, 7.99 + Math.sin(j * 0.75) * 0.28, 0.096, side * 0.032)
        if (u < 0.21) quad(hem, 8.82, 0.336, side * 0.024)
      }
    }
  }
  return m
}

type Crowd = {
  x: number
  z: number
  span: number
  angle: number
  phase: number
  pace: number
  variant: number
  height: number
  shade: number
}
function population() {
  const roll = rand(cellSeed(139, 7, 43))
  const bazaars: Crowd[] = [],
    camp: Crowd[] = [],
    districts: Crowd[] = []
  const add = (dest: Crowd[], x: number, z: number, span: number, angle: number) => {
    dest.push({
      x,
      z,
      span,
      angle,
      phase: roll(),
      pace: 0.804 + roll() * 0.87,
      variant: Math.floor(roll() * 8),
      height: 0.87 + roll() * 0.196,
      shade: 0.72 + 0.63 * roll(),
    })
  }
  for (const s of sides) {
    for (let i = 0; i < 246; i++) {
      const x = 15 + roll() * 411
      const passing = roll() < 0.66
      const lane = passing ? (roll() < 0.215 ? roll() * 15 : 19 + roll() * 7) : 27 + roll() * 6.9
      const span = passing ? Math.min(13 + roll() * 55, x + 8, 461 - x) : 0
      add(
        bazaars,
        city.x + x,
        city.z + s * lane,
        span,
        span ? Math.PI * 0.5 : (s > 0 ? 0 : Math.PI) + roll() - 0.48,
      )
    }
  }
  for (const ward of boroughs) {
    const z = city.z + ward.z - (ward.j >= 0 ? 177.5 : -177.5),
      x = city.x + ward.x
    for (let i = 0; i < 29; i++) {
      const offset = (roll() - 0.5) * 142
      if (ward.i > 0 && ward.i < 11) add(districts, x + offset, z + (roll() - 0.5) * 7, 47, 1.571)
      add(districts, x - 135 + (roll() - 0.5) * 7, city.z + ward.z + offset, 58, 0)
    }
  }
  for (let k = 0; k < 415; k++) {
    const angle = roll() * Math.PI * 2,
      r = roll() < 0.56 ? 10 + roll() * 18 : 37 + Math.floor(roll() * 4) * 28 + roll() * 6
    const x = Math.sin(angle) * r,
      z = Math.cos(angle) * r
    if (hearths.some((v) => Math.hypot(x - v.x, z - v.z) < 4.55)) continue
    // Follow the lanes between facing rows of tents, keeping away
    // from the cooking fires and the water jars under each awning.
    const span = r > 34 ? roll() * 8 : r < 26 ? roll() * 3 : 0
    add(
      camp,
      south.x + x,
      south.z + z,
      roll() < 0.54 ? span : 0,
      angle + ((roll() < 0.5 ? 1 : -1) * Math.PI) / 2,
    )
  }
  for (const [i, v] of hearths.entries()) {
    for (let k = 0; k < 10; k++) {
      const a = v.yaw + 0.84 + k * 0.514 + roll() * 0.097
      const r = 1.81 + roll() * 1.032 + 0.32 * (i % 2)
      add(
        camp,
        south.x + v.x + Math.sin(a) * r,
        south.z + v.z + Math.cos(a) * r,
        0,
        a + Math.PI + roll() * 0.4 - 0.2,
      )
    }
  }
  return { bazaars, districts, camp }
}
export function parade(make: Pool) {
  const crowd = population()
  const citizens = cloaks.map((_, k) =>
    [false, true].map((near) =>
      make('caravan ' + k, () => figure(k, undefined, near), near ? 144 : 436),
    ),
  )
  const troops = (['hawk', 'iron', 'legion', 'tribes'] as const).map((team) =>
    [false, true].map((near) => make(team, () => figure(0, team, near), near ? 384 : 1134)),
  )
  const columns = desertWrap.map((_, id) =>
    id === 0
      ? troops[3]
      : [false, true].map((near) =>
          make('riders ' + id, () => figure(id, 'tribes', near), near ? 201 : 425),
        ),
  )
  // Full rigs are created on demand. Cap their instance count even
  // if the camera flies into the centre of two packed formations.
  const fine = new Map<string, Batch>()
  function detail(id: number, team: Side | undefined, base: Batch) {
    const key = (team ?? 'citizen') + id
    let b = fine.get(key)
    if (!b) {
      const { suit, wrap } = dress(id, team)
      b = make(key + ' close', () => closeFigure(id, team, suit, wrap), 10)
      fine.set(key, b)
    }
    return b.count < 10 ? b : base
  }
  const flags = {
    Atreides: make('hawk banners', () => standardModel('Atreides'), 31),
    Harkonnen: make('iron banners', () => standardModel('Harkonnen'), 31),
    Fremen: make('desert banners', () => standardModel('Fremen'), 72),
  }
  const ceremony = procession(make, troops[3][1], flags)
  function draw(
    w: War,
    t: number,
    p: Direction,
    c: Clock,
    impact: (v: Fighter, i: number) => void,
    contact: (v: Direction) => void,
  ) {
    const southView = rangeTo(p, south) < 920
    const dx = p.x - city.x,
      dz = p.z - city.z
    if (!southView && (dx < -3450 || dx > 1750 || Math.abs(dz) > 1880)) return
    const flight = !southView && c.active
    function populate(list: Crowd[], fear = 0) {
      for (let k = 0; k < list.length; k++) {
        if (southView && w.resistance && k % 32 >= w.resistance[1]) continue
        const r = list[k],
          ax = r.x - p.x,
          az = r.z - p.z
        if (Math.abs(ax) > 641 || Math.abs(az) > 641) continue
        if (!southView && k % 5 === 0 && t >= w.occupied && !w.victory) continue
        const u = r.span ? (r.phase + (t * r.pace) / (4 * r.span)) % 1 : 0
        const s = u < 0.5 ? 1 : -1
        const walk = r.span * (1 - 4 * Math.abs(0.5 - u))
        const yaw = r.angle + (s < 0 ? Math.PI : 0)
        const a = t * 5.8 * r.pace + r.phase * 7
        const foot = r.span ? Math.sin(a) * 0.55 : 0.081 * Math.sin(t * 1.75 + r.phase * 6)
        const x = r.x + walk * Math.sin(r.angle),
          z = r.z + walk * Math.cos(r.angle)
        const d2 = (x - p.x) ** 2 + (z - p.z) ** 2
        if (d2 > 560 * 560 || d2 < 0.266) continue
        const evacuate = smooth(clamp(fear - r.phase * 0.69))
        if (evacuate >= 1) continue
        const run = Math.sign(z - city.z)
        const model = citizens[r.variant][Number(d2 < 64 * 64)]
        const civilian = d2 < 8 ** 2 ? detail(r.variant, undefined, model) : model
        const at = z + run * evacuate * 35
        if (d2 < 45 ** 2) contact({ x, y: cityLevel, z: at })
        civilian.put(
          x,
          cityLevel,
          at,
          evacuate > 0 ? (run < 0 ? Math.PI : 0) : yaw + 0.054 * Math.sin(1.5 * t + r.phase * 11),
          r.height,
          0,
          0,
          evacuate > 0 ? Math.sin(a * 2.1) : foot,
          0,
          0,
          r.shade,
        )
      }
    }
    if (southView) {
      if (w.resistance?.[1] === 0) return
      populate(crowd.camp)
      for (let i = 0; i < 7; i++) {
        const a = (i * 2 * Math.PI) / 7
        flags.Fremen.put(
          south.x + Math.sin(a) * 32,
          cityLevel,
          south.z + Math.cos(a) * 32,
          0.41,
          0.74,
          0,
          0,
          4 * t + i,
        )
      }
      return
    }
    ceremony(w, t, dx, dz)
    if (dx > -650 && Math.abs(dz) < 636) populate(crowd.bazaars, flight ? c.age * 0.058 : 0)
    populate(crowd.districts)
    const banner = flags[standard(w, t)]
    for (const s of sides)
      for (let i = 0; i < 10; i++) {
        const u = 69 + i * 49
        const onPillar = i < 6
        const own = w.rallyAt !== undefined && w.orders.some((_, k) => rally[k].x < city.x + u + 12)
        const flag = own ? flags.Fremen : banner
        flag.put(
          city.x + u,
          cityLevel + (onPillar ? 41 : 0),
          city.z + s * (onPillar ? 43 : 24),
          -0.71,
          onPillar ? 2.41 : 1.28,
          0,
          0,
          t * 3.71 + i + 2 * s,
        )
      }
    if (w.rallyAt !== undefined) {
      for (let k = 0; k <= Math.min(rally.length - 1, w.orders.length); k++) {
        const at = rally[k]
        const raised = k < w.orders.length ? smooth(clamp((t - w.orders[k]) / 2)) : 0
        for (const s of sides)
          flags.Fremen.put(
            at.x,
            cityLevel,
            at.z + s * 3.24,
            -1.29 + s * 0.27,
            0.506 + 0.7 * raised,
            0,
            0,
            t * 3.83 + s,
          )
      }
    }
    if (!flight || dx < -682 || dx > 1550 || Math.abs(dz) > 1020) return
    for (let i = 0; i < pairs; i++) {
      for (const incoming of [true, false]) {
        const f = infantry(c, w, i, incoming, t, true)
        if (!f) continue
        const r2 = (f.x - p.x) ** 2 + (f.z - p.z) ** 2
        if (r2 > 899 ** 2 || r2 < 0.246) continue
        if (f.team === 'tribes' && !f.fall && i % 64 === 16) {
          const wave = t * 4.21 + i * 0.99
          flags.Fremen.put(
            f.x + 0.05,
            f.y + 0.06 * f.pace * Math.sin(f.stride),
            f.z + 0.31,
            -0.37,
            0.377,
            -0.092,
            -0.091 - 0.034 * f.pace * Math.sin(f.stride),
            wave,
          )
        }
        if (r2 < 45 ** 2 && f.y < cityLevel + 0.05) contact(f)
        const variant = f.team === 'tribes' ? (i * 47 + Math.floor(i / 9)) % columns.length : 0
        const rank =
          f.team === 'tribes'
            ? columns[variant]
            : troops[f.team === 'hawk' ? 0 : f.team === 'iron' ? 1 : 2]
        const row = rank[Number(r2 < 48 ** 2)]
        const b = r2 < 9 ** 2 && !f.fall ? detail(variant, f.team, row) : row
        const stride = f.pace * Math.sin(f.stride)
        b.put(
          f.x,
          f.y + 0.196 * f.fall,
          f.z,
          f.yaw,
          0.964 + (i % 15) * 0.006,
          f.fall * 1.55 + f.pace * 0.124,
          ((i % 2) - 0.5) * 0.135 * f.swing,
          stride,
          f.swing,
          f.guard,
          0.74 + (i % 7) * 0.068,
        )
        if (r2 < 242 ** 2 && f.swing > 0.973 && f.pace === 0) impact(f, i)
      }
    }
  }
  function descent(
    w: War,
    t: number,
    ground: (x: number, z: number) => number,
    down: (id: string) => number,
  ) {
    for (const a of w.patrols) {
      const age = t - a.at
      if (age < 15 || age > 31) continue
      for (let i = 0; i < a.count; i++) {
        if (age < 15 + i * 0.56) break
        const loc = trooper(a, i, t)
        if (loc.landed || t > down(a.id)) continue
        const height = ground(loc.x, loc.z)
        const y = height + (loc.y - a.y) * (1 + (a.y - height) / 23)
        troops[1][1].put(loc.x, y, loc.z, a.yaw, 1.06, 0, 0.073 * Math.sin(t * 3 + i), 0.047)
      }
    }
  }
  function crew(
    w: War,
    t: number,
    m: Direction & { heavy: boolean; site: { cos: number; sin: number }; cut: number },
  ) {
    const faction = standard(w, t)
    const { cos, sin } = m.site
    const yaw = Math.atan2(cos, sin)
    const deck = m.y + (m.heavy ? 51.27 : 19.45)
    flags[faction].put(m.x - 5 * cos, deck - 0.88, m.z - 5 * sin, -0.71, 0.884, 0, 0, t * 3.83)
    const b = troops[faction === 'Fremen' ? 3 : faction === 'Atreides' ? 0 : 1][1]
    for (const n of sides) {
      const x = m.heavy ? 33 : 0,
        z = m.heavy ? 17.72 : 15
      b.put(
        m.x + x * cos - n * z * sin,
        m.y + (m.heavy ? 13.7 : 9.2),
        m.z + x * sin + n * z * cos,
        yaw - n * 1.25 + 0.09 * Math.sin(t * 0.21),
        1.046,
        0,
        0,
        0.064 * Math.sin(t * 2.5),
      )
    }
  }
  function raiders(at: Direction, u: number, aim: Direction) {
    const yaw = Math.atan2(aim.x - at.x, aim.z - at.z)
    const b = troops[3][1]
    b.put(at.x, at.y - 1.52, at.z, yaw, 1.04, 0.045, 0, 0, 1, 0.9, 0.88)
    for (const n of sides)
      b.put(
        at.x + n * 2.78,
        at.y - 1.52,
        at.z - n * 1.99,
        yaw + n * 0.11,
        1,
        0.041,
        0,
        0.131 * Math.sin(u * 3.6),
        0.23,
        1,
      )
  }
  return { draw, descent, crew, raiders }
}
