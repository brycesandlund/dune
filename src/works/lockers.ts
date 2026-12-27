import type { Drop } from '../drops.ts'
import { hookHead } from './hooks.ts'
import { isGun, needsRefit } from '../stores.ts'
import { rackSupply } from '../provisions.ts'
import { rackId } from '../online/protocol.ts'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Direction } from '../cycle.ts'
import { has, type HandTool, type Journey } from '../journey.ts'
import { settlementControl } from '../campaign/people.ts'
import { armory, buriedLoot, crewCamp, chamber, type Find, type Supply } from '../landmarks.ts'
import { type Weapon, weapons } from '../arms.ts'
import type { Terrain } from '../terrain.ts'
import { blade } from '../arms.ts'
import { Model, iron, steel, brass, lamp, hazard, rubber, shell, sides, type Paint } from './model.ts'
import { crate } from './cargo.ts'
import { weapon } from './arms.ts'
import type { Works } from './scene.ts'
import { drape, night, pipe, carbon } from '../people/cloth.ts'
import { displayJacket } from '../outfit.ts'

const amber: Paint = [1.39, 0.65, 0.14, 3]
const mint: Paint = [0.38, 1.29, 1.2, 3]
// A suit dries upright, with an illuminated water insignia visible from
// the entryway. The empty stand remains once the player has dressed.
function fittingStand(signal: Model) {
  const m = new Model()
  m.box(iron, 0, 0.106, 0, 1.48, 0.229, 0.862, 0.071)
  m.box(steel, 0, 0.233, 0, 1.409, 0.058, 0.799, 0.025)
  m.box(iron, 0, 1.3, 0.371, 1.246, 2.22, 0.107, 0.05)
  m.box([0.13, 0.261, 0.262], 0, 1.254, 0.301, 1.189, 1.936, 0.039, 0.019)
  m.box(steel, 0, 2.31, 0.19, 1.458, 0.152, 0.529, 0.047)
  signal.box(mint, 0, 2.24, 0.034, 0.83, 0.036, 0.051)
  for (const s of sides) {
    m.box(iron, 0.635 * s, 1.197, 0.206, 0.128, 2.326, 0.387, 0.029)
    signal.box(mint, 0.627 * s, 1.276, 0.001, 0.039, 1.885, 0.024, 0.008)
    m.box(brass, 0.646 * s, 0.491, -0.008, 0.126, 0.111, 0.047, 0.009)
    m.rail(steel, [0.638 * s, 0.184, -0.35], [0.638 * s, 0.943, 0.102], 0.035, 8)
    m.rail(steel, [0, 2.04, 0.082], [0.252 * s, 1.912, 0.054], 0.026, 8)
    pipe(
      signal,
      mint,
      [
        [0, 2.888, 0.144],
        [s * 0.161, 2.618, 0.144],
        [s * 0.152, 2.528, 0.144],
        [s * 0.083, 2.464, 0.144],
        [0, 2.445, 0.144],
      ],
      0.016,
      8,
    )
  }
  m.post(brass, 0, 2.01, 0.078, 0.031, 0.255)
  m.box(rubber, 0, 2.581, 0.226, 0.502, 0.628, 0.141, 0.067)
  signal.oval(mint, 0, 2.59, 0.14, 0.083, 0.084, 0.012)
  return m
}
function rack(gear: Supply) {
  const signal = new Model()
  if (gear === 'stillsuit') return { base: fittingStand(signal), signal }
  const m = new Model()
  crate(m, 0, -0.12, 0, iron)
  m.box(rubber, 0, 0.837, 0, 1.22, 0.069, 0.842, 0.053)
  m.box(steel, 0, 1.238, 0.446, 1.398, 0.872, 0.126, 0.085)
  m.box(rubber, 0, 1.238, 0.368, 1.217, 0.723, 0.056, 0.049)
  m.box(iron, 0, 1.692, 0.389, 1.405, 0.086, 0.293, 0.037)
  signal.box(gear === 'handbook' || gear === 'notes' ? mint : amber, 0, 1.68, 0.235, 0.909, 0.022, 0.037)
  for (const s of sides) {
    m.box(steel, 0.671 * s, 1.264, 0.408, 0.047, 0.673, 0.11, 0.012)
    signal.box(amber, 0.32 * s, 0.67, -0.473, 0.143, 0.017, 0.014)
    m.box(hazard, 0.531 * s, 1.353, 0.517, 0.077, 0.358, 0.036)
    m.rail(iron, [0.628 * s, 0.816, -0.41], [0.616 * s, 1.211, 0.386], 0.016)
  }
  m.post(iron, 0.638, 0.758, 0.415, 0.024, 1.485)
  signal.post(gear === 'handbook' || gear === 'notes' ? mint : amber, 0.638, 1.98, 0.415, 0.025, 0.29, 8)
  return { base: m, signal }
}
// Leave the refill pack on the lower shelf after the equipment is gone.
function refillPack(fuel: boolean) {
  const m = new Model()
  if (fuel) {
    for (const side of sides) {
      const x = side * 0.109
      m.post(steel, x, 0.21, 0, 0.091, 0.388, 12)
      m.post(brass, x, 0.418, 0, 0.052, 0.047, 8)
      for (const y of [0.08, 0.32]) m.post(rubber, x, y, 0, 0.096, 0.036, 12)
      m.box(mint, x, 0.201, -0.09, 0.02, 0.135, 0.007)
    }
  } else {
    m.box(steel, 0, 0.129, 0, 0.56, 0.248, 0.286, 0.017)
    m.box(iron, 0, 0.26, 0, 0.58, 0.045, 0.302, 0.009)
    for (const s of sides) m.box(brass, s * 0.195, 0.197, -0.15, 0.05, 0.138, 0.029)
    for (let i = -1; i <= 1; i++) m.box(amber, i * 0.042, 0.142, -0.144, 0.019, 0.086, 0.005)
  }
  return m
}
function hangingSuit() {
  const m = new Model()
  const garment = displayJacket()
  m.place([0, 0, 0], [0, Math.PI, 0], () => {
    m.positions = garment.positions
    m.normals = garment.normals
    m.indices = garment.indices
    m.uvs = garment.uvs
    m.colors = garment.colors
    for (let k = 3; k < m.colors.length; k += 4) m.colors[k] = m.colors[k] === 0 ? 4 : 0
  })
  // Hang each leg from the waist of the same pattern worn by the player.
  for (const s of sides) {
    m.place([s * 0.118, -0.008, 0.01], [0, 0, 0.03 * s], () => {
      drape(
        m,
        night,
        [
          [-0.909, 0.069, 0.066],
          [-0.86, 0.077, 0.084],
          [-0.685, 0.087, 0.093],
          [-0.51, 0.08, 0.088],
          [-0.47, 0.093, 0.087],
          [-0.305, 0.104, 0.106],
          [-0.115, 0.112, 0.117],
          [-0.05, 0.098, 0.106],
        ],
        0.026,
        20,
      )
      for (let i = 0; i < 4; i++) m.post(carbon, 0, -0.49 + i * 0.036, 0, 0.102, 0.021, 16)
      m.box(iron, 0, -0.467, -0.08, 0.128, 0.161, 0.06, 0.028)
      m.post(rubber, 0, -0.898, 0, 0.083, 0.052, 18)
      pipe(
        m,
        rubber,
        [
          [s * 0.046, -0.88, -0.067],
          [s * 0.063, -0.607, -0.061],
          [s * 0.116, -0.446, 0],
          [s * 0.112, -0.237, -0.053],
          [s * 0.103, -0.105, -0.129],
          [s * 0.077, 0.105, -0.1],
        ],
        0.011,
        10,
      )
      m.box(brass, s * 0.051, -0.857, -0.063, 0.028, 0.04, 0.027)
    })
    m.box(iron, 0.108 * s, 0.442, -0.101, 0.085, 0.088, 0.06, 0.026)
    m.post(brass, 0.132 * s, 0.411, -0.108, 0.015, 0.029)
  }
  m.box(iron, 0, 0.346, -0.13, 0.123, 0.108, 0.035, 0.016)
  for (let i = 0; i < 4; i++) m.box(steel, 0, 0.318 + i * 0.015, -0.15, 0.094, 0.007, 0.014, 0.003)
  m.box(mint, 0, 0.384, -0.148, 0.067, 0.005, 0.006)
  const line: [number, number, number][] = [
    [0, 0.392, -0.143],
    [0.001, 0.437, -0.142],
    [-0.038, 0.48, -0.145],
    [-0.065, 0.533, -0.1],
    [-0.058, 0.565, -0.037],
  ]
  for (let j = 1; j < line.length; j++) m.rail(rubber, line[j - 1], line[j], 0.012, 12)
  m.post(brass, 0, 0.399, -0.143, 0.014, 0.015)
  m.post(rubber, 0, 0.551, 0, 0.092, 0.023, 24, 0.089)
  m.post(steel, 0, 0.565, 0, 0.093, 0.005, 24)
  return m
}
export function stoneBurner() {
  const m = new Model()
  m.post(iron, 0, -0.224, 0, 0.183, 0.404, 24, 0.122)
  for (const y of [-0.214, -0.17, 0.093, 0.134, 0.18])
    m.post(y === 0.134 ? brass : steel, 0, y, 0, y < 0 ? 0.187 : 0.139, 0.03, 24)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      x = Math.sin(a),
      z = Math.cos(a)
    m.rail(i % 3 ? rubber : brass, [x * 0.177, -0.15, z * 0.177], [x * 0.136, 0.11, z * 0.136], 0.014, 7)
  }
  m.post(rubber, 0, 0.188, 0, 0.12, 0.035, 24)
  m.post([1.93, 0.44, 0.095, 3], 0, 0.218, 0, 0.07, 0.011, 24)
  return m
}
export function carriedTool(w: HandTool) {
  const m = supplyModel(w)
  // Fit the same field model to a carrying grip in front of the knuckles.
  const scale = w === 'burner' ? 0.58 : 0.51
  const lift = w === 'beacon' ? 0.085 : 0.063
  for (let i = 0; i < m.positions.length; i += 3) {
    m.positions[i] *= scale
    m.positions[i + 1] = m.positions[i + 1] * scale + lift
    m.positions[i + 2] = m.positions[i + 2] * scale + 0.17
  }
  m.rail(rubber, [0, -0.1, 0], [0, 0.09, 0], 0.026, 14)
  if (w === 'beacon') {
    // A single L-shaped bracket underneath keeps the dial visible above the hand.
    m.rail(steel, [0, -0.093, 0], [0, -0.066, 0.17], 0.017, 12)
    m.post(iron, 0, -0.066, 0.17, 0.057, 0.05, 16)
  } else {
    for (const y of [-0.093, 0.082]) m.rail(steel, [0, y, 0], [0, y + 0.034, 0.16], 0.017, 12)
  }
  return m
}
// The face looks back at the wearer. Keep the aerial offset so the
// sightline to the meeting point stays clear when the radio is raised.
function signalBeacon() {
  const m = new Model()
  const enamel: Paint = [0.086, 0.21, 0.204]
  m.box(rubber, 0, -0.031, 0, 0.246, 0.372, 0.125, 0.032)
  m.box(enamel, 0, -0.021, 0, 0.225, 0.331, 0.148, 0.024)
  for (const side of sides) {
    const x = side * 0.108
    m.box(steel, x, -0.019, 0, 0.031, 0.334, 0.157, 0.012)
    for (const y of [-0.154, 0.112]) m.rail(brass, [x, y, -0.078], [x, y, -0.083], 0.008)
    for (let n = 0; n < 5; n++) m.box(iron, side * 0.124, -0.15 + 0.026 * n, 0, 0.012, 0.016, 0.12)
  }
  // Encased direction dial, inset luminous kite, index marks and grille.
  const face = (paint: Paint, z: number, radius: number) =>
    m.rail(paint, [0, 0.032, z], [0, 0.032, z - 0.01], radius, 28)
  face(iron, -0.073, 0.091)
  face(brass, -0.082, 0.082)
  face(rubber, -0.091, 0.071)
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    m.place([0.057 * Math.sin(a), 0.032 + 0.057 * Math.cos(a), -0.102], [0, 0, -a], () =>
      m.box(i % 4 ? shell : mint, 0, 0, 0, 0.004, i % 4 ? 0.007 : 0.015, 0.004),
    )
  }
  m.place([0, 0.032, -0.103], [0, 0, Math.PI / 4], () => {
    m.box(mint, 0, 0, 0, 0.052, 0.052, 0.006)
    m.box(iron, 0, 0, -0.004, 0.032, 0.032, 0.005)
  })
  for (let i = 0; i < 4; i++) m.box(rubber, 0, -0.084 - i * 0.021, -0.074, 0.138, 0.01, 0.01)
  m.box(steel, 0, 0.153, 0, 0.24, 0.044, 0.147, 0.015)
  m.post(iron, 0.056, 0.173, 0, 0.042, 0.046, 16)
  m.post(amber, 0.056, 0.219, 0, 0.035, 0.012, 16)
  m.post(rubber, -0.068, 0.172, 0, 0.03, 0.065, 12, 0.019)
  m.post(brass, -0.068, 0.236, 0, 0.018, 0.02)
  m.post(steel, -0.068, 0.255, 0, 0.011, 0.12, 10, 0.006)
  m.post(mint, -0.068, 0.375, 0, 0.009, 0.034)
  return m
}
// A narrow, hovering needle with a counterweighted tail and split fins.
// The field controller carries the dart in the open fork above the dial.
function dart(m: Model, y: number, z: number) {
  const optic: Paint = [2.35, 0.18, 0.044, 3]
  m.rail(iron, [0, y, z - 0.096], [0, y, z + 0.037], 0.018, 10, 0.029)
  for (let i = 0; i < 6; i++) {
    const a = z - 0.083 + i * 0.016
    m.rail(i % 2 ? steel : brass, [0, y, a], [0, y, a + 0.005], 0.021 + i * 0.002, 12)
  }
  m.oval(rubber, 0, y, z + 0.036, 0.034, 0.027, 0.04)
  m.rail(brass, [0, y, z + 0.046], [0, y, z + 0.087], 0.027, 12, 0.009)
  m.rail(steel, [0, y, z + 0.087], [0, y, z + 0.191], 0.007, 8, 0.0005)
  m.oval(optic, 0, y, z - 0.096, 0.013, 0.013, 0.012)
  for (const side of sides) {
    m.oval(optic, side * 0.024, y + 0.007, z + 0.052, 0.009, 0.009, 0.011)
    m.rail(steel, [side * 0.016, y, z + 0.013], [side * 0.082, y + 0.013, z - 0.074], 0.011, 5, 0.002)
    m.rail(
      brass,
      [side * 0.06, y + 0.009, z - 0.051],
      [side * 0.046, y + 0.033, z - 0.116],
      0.004,
      5,
      0.001,
    )
    m.rail(iron, [0, y - 0.013, z + 0.014], [side * 0.049, y - 0.029, z - 0.056], 0.006, 6, 0.001)
  }
}
export function flyingSeeker() {
  const m = new Model()
  dart(m, 0, 0)
  return m
}
function seekerControl() {
  const m = new Model()
  m.box(iron, 0, -0.024, 0, 0.25, 0.271, 0.168, 0.041)
  m.box(rubber, 0, -0.009, 0, 0.209, 0.252, 0.191, 0.026)
  for (const side of sides) {
    m.rail(brass, [0.103 * side, -0.119, -0.009], [0.1 * side, 0.165, -0.012], 0.018, 8, 0.011)
    m.rail(iron, [0.1 * side, 0.119, -0.012], [0.026 * side, 0.179, -0.01], 0.014, 8, 0.008)
    m.rail(amber, [0.103 * side, 0.156, -0.012], [0.1 * side, 0.172, -0.012], 0.012)
    for (let k = 0; k < 5; k++) m.box(steel, 0.122 * side, -0.108 + k * 0.021, 0, 0.026, 0.007, 0.12)
  }
  m.rail(brass, [0, 0, -0.085], [0, 0, -0.11], 0.084, 24)
  m.rail(iron, [0, 0, -0.11], [0, 0, -0.117], 0.073, 24)
  m.oval(rubber, 0, 0, -0.114, 0.042, 0.042, 0.03)
  m.oval(amber, 0, 0, -0.144, 0.006, 0.006, 0.003)
  for (let i = 0; i < 18; i++) {
    const a = (i * Math.PI) / 9
    m.oval(i < 4 ? steel : amber, 0.06 * Math.sin(a), 0.06 * Math.cos(a), -0.118, 0.004, 0.004, 0.003, 6)
  }
  dart(m, 0.182, 0)
  return m
}
function supplyModel(gear: Supply | HandTool) {
  if (gear === 'stillsuit') return hangingSuit()
  if (gear === 'seeker') return seekerControl()
  if (gear === 'beacon') return signalBeacon()
  if (Object.hasOwn(weapons, gear)) return weapon(gear as Weapon)
  const m = new Model()
  if (gear === 'burner') return stoneBurner()
  if (gear === 'scope') {
    m.box(steel, 0, 0, 0, 0.4, 0.125, 0.15, 0.051)
    for (const side of sides) {
      const x = side * 0.125
      const ring = (paint: Paint, z: number, depth: number, radius: number) =>
        m.rail(paint, [x, 0, z], [x, 0, z + depth], radius, 20)
      ring(iron, -0.095, 0.29, 0.106)
      ring(brass, 0.126, 0.018, 0.11)
      ring(rubber, 0.153, 0.067, 0.115)
      ring([0.042, 0.128, 0.148], 0.219, 0.004, 0.091)
      for (let i = 0; i < 6; i++) ring(rubber, -0.073 + i * 0.025, 0.014, 0.11)
      ring(steel, -0.174, 0.085, 0.075)
      ring(rubber, -0.206, 0.052, 0.085)
      ring([0.031, 0.091, 0.1], -0.209, 0.006, 0.062)
      ring([0.075, 0.205, 0.226], -0.212, 0.005, 0.048)
      m.oval([0.42, 0.68, 0.73], x - 0.02, 0.025, -0.215, 0.013, 0.006, 0.002)
    }
    m.post(rubber, 0, 0.04, 0, 0.05, 0.047, 16)
    m.post(brass, 0, 0.087, 0, 0.043, 0.007)
    m.box(mint, 0, 0.039, -0.079, 0.045, 0.008, 0.006)
    return m
  }
  if (gear === 'thumper') {
    m.post(steel, 0, -0.49, 0, 0.008, 0.265, 14, 0.048)
    m.post(iron, 0, -0.225, 0, 0.071, 0.52, 18)
    m.post(brass, 0, -0.194, 0, 0.078, 0.027, 18)
    for (let k = 0; k < 7; k++) m.post(rubber, 0, -0.146 + k * 0.039, 0, 0.079, 0.019, 18)
    m.post(steel, 0, 0.151, 0, 0.094, 0.054, 16)
    m.post(rubber, 0, 0.207, 0, 0.086, 0.109, 16)
    m.post(amber, 0, 0.305, 0, 0.09, 0.014, 16)
    m.post(iron, 0, 0.319, 0, 0.098, 0.058, 16, 0.078)
    m.post(brass, 0, 0.377, 0, 0.052, 0.012, 16)
    for (const side of sides) m.rail(steel, [side * 0.063, -0.22, 0], [side * 0.127, -0.361, 0], 0.013)
    return m
  }
  if (gear === 'suspensor') {
    for (const s of sides) {
      const x = s * 0.157
      m.rail(rubber, [x, -0.17, 0], [x, 0.18, 0.014], 0.028, 8)
      m.rail(steel, [x, 0.18, 0.014], [x * 0.7, 0.241, 0], 0.023, 8)
      m.rail(iron, [x * 0.7, 0.241, 0], [x, -0.14, -0.11], 0.026, 9)
      m.post(iron, x, -0.155, -0.058, 0.07, 0.25, 14, 0.06)
      for (let i = 0; i < 6; i++)
        m.post(i === 2 ? mint : brass, x, -0.14 + i * 0.039, -0.058, 0.071, 0.009, 14)
    }
    m.box(rubber, 0, -0.14, -0.04, 0.477, 0.092, 0.177, 0.02)
    m.box(steel, 0, -0.14, -0.14, 0.115, 0.068, 0.02, 0.006)
    m.box(mint, 0, -0.14, -0.155, 0.082, 0.012, 0.01)
    return m
  }
  if (gear === 'notes') {
    const hide: Paint = [0.43, 0.19, 0.089]
    // Leather over folded charts, a bound edge and a compass rose.
    m.box([0.85, 0.683, 0.462], 0, 0, 0, 0.297, 0.385, 0.048, 0.004)
    for (const s of sides) {
      m.box(hide, 0, 0, s * 0.03, 0.325, 0.411, 0.016, 0.007)
      m.box(brass, 0, s * 0.172, -0.04, 0.27, 0.006, 0.004)
      m.rail(brass, [s * 0.066, 0, -0.042], [0, 0.112, -0.042], 0.005)
      m.rail(brass, [s * 0.066, 0, -0.042], [0, -0.112, -0.042], 0.005)
    }
    m.box(brass, 0, 0, -0.042, 0.007, 0.254, 0.006)
    m.box(brass, 0, 0, -0.042, 0.175, 0.007, 0.006)
    m.box([0.13, 0.074, 0.047], -0.149, 0, 0, 0.04, 0.414, 0.088, 0.008)
    m.box(brass, 0.149, 0, 0, 0.046, 0.053, 0.088, 0.006)
    return m
  }
  if (gear === 'handbook') {
    m.box(shell, 0, 0, 0, 0.307, 0.394, 0.044, 0.009)
    for (const s of sides) {
      m.box([0.086, 0.186, 0.178], 0, 0, s * 0.026, 0.337, 0.413, 0.019, 0.01)
      m.rail(brass, [0.135 * s, 0.118, -0.04], [0, -0.085, -0.04], 0.006)
      m.rail(brass, [0.105 * s, 0.082, -0.04], [0.007 * s, 0.058, -0.04], 0.006)
    }
    for (let j = 0; j < 4; j++) m.box(shell, 0, -0.126 - 0.012 * j, -0.04, 0.153, 0.004, 0.005)
    m.box(iron, -0.155, 0, 0, 0.045, 0.422, 0.095, 0.01)
  } else if (gear === 'extractor') {
    for (const s of sides) {
      m.post(steel, 0.083 * s, -0.223, 0, 0.073, 0.42, 14)
      for (let i = 0; i < 5; i++) m.post(iron, 0.083 * s, -0.221 + i * 0.088, 0, 0.077, 0.019, 12)
      m.box(mint, 0.083 * s, 0.008, -0.073, 0.014, 0.257, 0.013)
    }
    m.box(iron, 0, 0.201, 0, 0.354, 0.114, 0.166, 0.034)
    m.rail(rubber, [-0.16, 0.231, 0], [-0.23, 0.137, -0.06], 0.018)
    m.rail(steel, [-0.23, 0.137, -0.06], [-0.27, -0.206, -0.06], 0.017, 8, 0.004)
  } else {
    m.box(rubber, 0, 0, 0, 0.792, 0.108, 0.048, 0.009)
    m.box(steel, 0, 0, -0.027, 0.211, 0.141, 0.084, 0.013)
    m.box(mint, 0, 0, -0.07, 0.116, 0.032, 0.007)
    for (const s of sides)
      for (let j = 1; j < 5; j++) m.box(iron, s * (0.077 + 0.068 * j), 0, -0.025, 0.03, 0.111, 0.042)
  }
  return m
}

// A low, strapped travel bag reads differently from a deliberately
// discarded weapon. Keep the same turquoise locator on the flap.
function fieldPack() {
  const m = new Model()
  const canvas: Paint = [0.45, 0.3, 0.17]
  const seam: Paint = [0.19, 0.12, 0.08]
  m.hull(
    canvas,
    [-0.085, 0, 0, 0.47, 0.29, 0.07],
    [0.058, 0, 0, 0.62, 0.39, 0.08],
    [0.18, 0, 0, 0.59, 0.36, 0.06],
    [0.24, 0, 0, 0.54, 0.31, 0.07],
  )
  m.box(seam, 0, 0.224, 0.026, 0.55, 0.066, 0.34, 0.044)
  m.box(canvas, 0, 0.25, 0.019, 0.536, 0.045, 0.322, 0.041)
  m.rail(canvas, [-0.32, 0.207, -0.151], [0.32, 0.207, -0.151], 0.085, 14)
  for (const s of sides) {
    const x = s * 0.184
    m.rail(seam, [x - 0.023, 0.207, -0.151], [x + 0.023, 0.207, -0.151], 0.089, 14)
    m.box(seam, x, 0.145, 0.006, 0.044, 0.27, 0.398, 0.012)
    m.box(brass, x, 0.279, 0.076, 0.065, 0.016, 0.056, 0.006)
    m.box(seam, x, 0.286, 0.076, 0.044, 0.008, 0.034)
    m.box(iron, s * 0.295, 0.104, 0.032, 0.068, 0.14, 0.19, 0.018)
    m.rail(seam, [s * 0.096, 0.263, -0.019], [s * 0.065, 0.317, -0.019], 0.014)
  }
  m.rail(seam, [-0.069, 0.317, -0.019], [0.069, 0.317, -0.019], 0.015)
  m.box(iron, 0, 0.272, 0.108, 0.175, 0.023, 0.06, 0.012)
  m.box(mint, 0, 0.285, 0.108, 0.13, 0.006, 0.021)
  m.box(mint, 0, 0.166, 0.193, 0.141, 0.017, 0.007)
  return m
}

// Fold each field model flat onto a lighted carrying case. Normalize its
// bounds once per template, keeping the grip and barrel in proportion.
function droppedKit(item: Drop['item']) {
  if (item === 'pack') return fieldPack()
  const m = new Model()
  const long = item === 'scope' || (Object.hasOwn(weapons, item) && !blade(item as Weapon))
  m.place([0, 0, 0], [0, long ? Math.PI / 2 : 0, -Math.PI / 2], () => {
    const kit = item === 'hooks' ? hookHead(1) : supplyModel(item)
    m.positions = kit.positions
    m.normals = kit.normals
    m.colors = kit.colors
    m.indices = kit.indices
    m.uvs = kit.uvs
  })
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity]
  m.positions.forEach((v, i) => {
    lo[i % 3] = Math.min(lo[i % 3], v)
    hi[i % 3] = Math.max(hi[i % 3], v)
  })
  const scale = Math.min(0.62 / (hi[0] - lo[0]), 0.37 / (hi[2] - lo[2]), 0.22 / (hi[1] - lo[1]))
  const center = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
  for (let i = 0; i < m.positions.length; i++) {
    m.positions[i] = (m.positions[i] - center[i % 3]) * scale + (i % 3 === 1 ? 0.186 : 0)
  }
  m.box(iron, 0, 0, 0, 0.71, 0.31, 0.47, 0.05)
  m.box(steel, 0, 0.144, 0, 0.73, 0.05, 0.49, 0.037)
  m.box(rubber, 0, 0.175, 0, 0.671, 0.023, 0.405, 0.035)
  for (const s of sides) {
    m.box(mint, 0, 0.146, s * 0.246, 0.245, 0.019, 0.005)
    m.box(mint, 0, 0.172, s * 0.221, 0.245, 0.007, 0.017)
    m.box(brass, s * 0.29, 0.096, 0, 0.045, 0.103, 0.491, 0.006)
  }
  return m
}

function lit(model: Model, slot: number) {
  for (let i = 3; i < model.colors.length; i += 4) model.colors[i] += 16 * slot
  return model
}
interface Locker extends Find {
  base: Mesh
  signal: Mesh
  gear: Mesh
  pack?: Mesh
}
export class Lockers {
  drops: Drop[] = []
  private cases = new Map<string, Mesh>()
  private updateDrops(eye: Direction) {
    if (!this.drops.length && !this.cases.size) return
    const seen = new Set<string>()
    for (const d of this.drops) {
      const { x, z, yaw, id } = d
      if (Math.hypot(eye.x - x, eye.z - z) > 90) continue
      seen.add(id)
      let mesh = this.cases.get(id)
      if (!mesh) {
        mesh = this.works.instance('dropped ' + d.item, () => droppedKit(d.item))
        this.cases.set(id, mesh)
      }
      const grade = (a: number) => {
        const dx = 0.24 * Math.sin(a),
          dz = 0.24 * Math.cos(a)
        return Math.atan((this.works.floor(x + dx, z + dz) - this.works.floor(x - dx, z - dz)) / 0.48)
      }
      mesh.position.set(x, this.works.floor(x, z), z)
      mesh.rotation.set(-grade(yaw), yaw, grade(yaw + Math.PI / 2))
      this.works.casters.push(mesh)
    }
    for (const [id, mesh] of this.cases)
      if (!seen.has(id)) {
        mesh.dispose(false, false)
        this.cases.delete(id)
      }
  }
  provisions = 1
  spent = new Set<string>()
  private available(l: Locker, j: Journey) {
    if (has(j, l.id)) return needsRefit(j, l.id) && rackSupply(this, rackId(l), l.id, true).count > 0
    return rackSupply(this, rackId(l), l.id).count > 0
  }
  private nearby = new Map<string, Locker>()
  private terrain: Terrain
  private works: Works
  private lastParty = 0
  private lastControl = ''
  private lastX = Infinity
  private lastZ = Infinity
  constructor(terrain: Terrain, works: Works) {
    this.terrain = terrain
    this.works = works
  }
  update(eye: Direction, j: Journey, time: number) {
    this.updateDrops(eye)
    const control = settlementControl(j.war, time)
    if (
      control !== this.lastControl ||
      this.lastParty !== this.provisions ||
      Math.hypot(this.lastX - eye.x, this.lastZ - eye.z) > 30
    ) {
      this.lastParty = this.provisions
      this.lastControl = control
      this.lastX = eye.x
      this.lastZ = eye.z
      const wanted = new Set<string>()
      for (const item of [
        ...this.terrain.sites.flatMap((b) => crewCamp(b, this.provisions, control)),
        ...armory(control),
        ...buriedLoot(),
      ]) {
        if ((item.id === 'beacon' || item.id === 'seeker') && !j.war) continue
        if (Math.hypot(eye.x - item.x, eye.z - item.z) > 340) continue
        const key = item.id + item.x + ',' + item.z
        wanted.add(key)
        if (this.nearby.has(key)) continue
        const id = item.id
        const kind = id === 'stillsuit' ? 'suit' : id === 'handbook' || id === 'notes' ? 'books' : 'kit'
        let parts: ReturnType<typeof rack> | undefined
        const frame = () => (parts ??= rack(id))
        const base = this.works.instance('rack ' + kind, () => lit(frame().base, 2))
        const signal = this.works.instance('rack lights ' + kind, () => lit(frame().signal, 2))
        signal.parent = base
        base.position.set(item.x, this.terrain.sample(item.x, item.z), item.z)
        if (chamber(item.x, item.z)?.turn === -1) base.rotation.y = Math.PI
        if (id === 'stillsuit') base.rotation.y -= 0.44
        const gear = this.works.instance('supply ' + id, () => lit(supplyModel(id), 1))
        gear.parent = base
        gear.position.set(0, id === 'stillsuit' ? 1.455 : 1.234, 0.02)
        if (Object.hasOwn(weapons, id)) {
          if (blade(id as Weapon)) {
            gear.rotation.z = -1.22
            gear.position.x = -0.34
          } else {
            gear.rotation.y = 1.57
            gear.position.x = -0.214
          }
          if (id === 'cutter') {
            gear.scaling.setAll(0.535)
            gear.position.x = -0.412
            gear.rotation.z = 0.035
          } else gear.scaling.setAll(0.798)
        }
        let pack: Mesh | undefined
        if (isGun(id) || id === 'suspensor') {
          const fuel = id === 'suspensor'
          pack = this.works.instance(fuel ? 'fuel cells' : 'ammo pack', () => lit(refillPack(fuel), 1))
          pack.parent = base
          pack.position.set(0, 0.873, -0.208)
        }
        this.nearby.set(key, { ...item, gear, base, signal, pack })
      }
      for (const [id, l] of this.nearby)
        if (!wanted.has(id)) {
          l.base.dispose(false, false)
          this.nearby.delete(id)
        }
    }
    for (const l of this.nearby.values()) {
      l.base.position.y = this.works.floor(l.x, l.z)
      const live = this.works.fixture(
        rackId(l),
        l.base.position,
        l.id === 'stillsuit' ? 0.74 : 0.705,
        l.id === 'stillsuit' ? 0.46 : 0.536,
        l.id === 'stillsuit' ? 2.38 : 1.735,
        l.base.rotation.y,
      )
      l.base.setEnabled(live)
      const taken = has(j, l.id)
      const ready = live && this.available(l, j)
      l.signal.setEnabled(ready)
      l.gear.setEnabled(ready && !taken)
      if (l.pack) {
        l.pack.setEnabled(ready && taken)
        this.works.casters.push(l.pack)
      }
      this.works.casters.push(l.base, l.gear)
    }
  }
  contact(p: Direction, j: Journey) {
    let best: Locker | undefined,
      d = 2.95
    for (const l of this.nearby.values()) {
      const dist = Math.hypot(p.x - l.x, p.z - l.z, p.y - l.base.position.y)
      if (dist < d && l.base.isEnabled() && this.available(l, j)) {
        d = dist
        best = l
      }
    }
    return best
  }
}
