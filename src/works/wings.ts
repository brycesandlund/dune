import { scout, scoutGlass, landingGear, hinge } from './skimmer.ts'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Scene } from '@babylonjs/core/scene'
import type { Works } from './scene.ts'
import {
  Model,
  rubber,
  brass,
  iron,
  steel,
  glass,
  sides,
  lamp,
  hazard,
  beacon,
  shade,
  type Paint,
  type V,
} from './model.ts'
import { bezels, deck, instruments } from './dials.ts'
import { type Flight, seat } from '../flight.ts'
import { clamp, smooth } from '../geography.ts'

const ceramic: Paint = [0.584, 0.502, 0.346]
const tar: Paint = [0.074, 0.083, 0.093]
const orange: Paint = [0.63, 0.17, 0.059]
const green: Paint = [0.14, 1.3, 0.884, 3]
const readout: Paint = [0.24, 1.02, 1.23, 3]
const alloy: Paint = [0.243, 0.22, 0.203]
const wire: Paint = [0.435, 0.405, 0.373]

function fuselage(military: boolean) {
  const m = new Model(),
    c = military ? tar : ceramic,
    p = military ? orange : steel
  m.hull(
    c,
    [0.89, 0, -2.14, 2.48, 8.25, 0.88],
    [1.46, 0, -2.4, 3.28, 10.08, 0.93],
    [2.48, 0, -2.9, 3.61, 10.4, 0.91],
    [3.51, 0, -4.25, 3.37, 7.45, 1.11],
    [4.08, 0, -4.13, 2.59, 5.38, 0.77],
  )
  m.hull(
    steel,
    [1.23, 0, -7, 1.76, 4, 0.65],
    [2, 0, -8.47, 2.04, 6.34, 0.74],
    [3.23, 0, -7.42, 2.6, 6.33, 0.72],
  )
  m.rail(tar, [0, 2.418, -9.2], [0, 2.58, -15.61], 0.804, 12, 0.192)
  for (let j = 0; j < 9; j++) {
    const z = -9.65 - j * 0.57
    m.rail(j === 2 || j === 7 ? p : iron, [0, 2.43, z], [0, 2.43, z - 0.133], 0.838 - 0.056 * j, 12)
  }
  m.box(c, 0, 3.953, -4.01, 2.1, 0.427, 6.72, 0.47)
  for (let j = 0; j < 17; j++) m.box(iron, 0, 4.161, -6.72 + 0.33 * j, 1.34, 0.137, 0.176)
  m.post(iron, 0, 4.13, -5.83, 0.032, 1.42)
  m.post(beacon, 0, 5.55, -5.83, 0.043, 0.112)
  for (const s of sides) {
    // Two splayed tailplanes, a ram intake and a pair of sprung skids.
    m.place([s * 0.27, 2.52, -14.2], [0.06, s * 0.47, s * 0.71], () => {
      m.hull(c, [-0.096, s * 1.73, 0, 3.66, 1.22, 0.39], [0.079, s * 1.77, 0, 3.54, 1.16, 0.4])
      m.box(p, s * 3.24, 0.025, 0, 0.42, 0.193, 1.11)
      m.box(s === 1 ? green : beacon, s * 3.5, 0, 0, 0.092, 0.23, 0.23)
    })
    m.box(iron, s * 1.76, 2.15, -4.07, 0.83, 1.27, 5.99, 0.406)
    m.box(c, s * 1.95, 2.22, -4.08, 0.79, 1.12, 5.48, 0.306)
    m.box(rubber, s * 1.92, 2.198, -1.26, 0.534, 0.78, 0.28, 0.097)
    for (let j = 0; j < 11; j++) m.box(steel, s * 1.9, 1.868 + j * 0.065, -1.086, 0.537, 0.038, 0.099)
    for (let j = 0; j < 8; j++) {
      m.box(j % 5 === 3 ? p : c, s * 2.343, 2.21, -1.89 - j * 0.608, 0.148, 0.939, 0.563, 0.06)
      m.box(iron, s * 2.4, 2.1, -1.98 - j * 0.608, 0.069, 0.628, 0.071)
    }
    m.rail(tar, [s * 1.85, 2.15, -6.62], [s * 1.68, 2.27, -8.03], 0.602, 14, 0.387)
    for (let j = 0; j < 5; j++)
      m.rail(
        j === 4 ? p : steel,
        [s * 1.68, 2.27, -7.42 - 0.158 * j],
        [s * 1.68, 2.27, -7.5 - 0.158 * j],
        0.482 - j * 0.018,
        14,
      )
    for (const z of [-5.41, 0.221]) {
      const tip: V = [s * 2.14, 0.174, z + 0.17]
      m.rail(tar, [1.06 * s, 1.71, z - 0.97], tip, 0.113)
      m.rail(iron, [1.31 * s, 1.79, z + 0.58], tip, 0.136)
      m.rail(wire, [1.7 * s, 1.02, z + 0.39], tip, 0.079, 10)
      m.box(tar, s * 2.14, 0.092, z + 0.16, 0.521, 0.198, 1.43, 0.121)
      m.box(steel, s * 2.14, 0.19, z + 0.16, 0.36, 0.109, 1.32)
      m.box(hazard, s * 2.14, 0.209, z + 0.7, 0.383, 0.066, 0.272)
    }
    // Open service panel, strakes and running lamps.
    m.box(iron, s * 1.67, 2.19, -0.61, 0.146, 1.1, 1.3)
    for (let i = 0; i < 4; i++) m.box(wire, s * 1.776, 1.78 + 0.226 * i, -0.61, 0.089, 0.078, 1.19)
    m.box(lamp, s * 0.72, 1.92, 2.295, 0.38, 0.161, 0.088)
    m.rail(iron, [s * 1.31, 1.87, -0.5], [s * 1.31, 1.96, 3.1], 0.109)
    m.rail(wire, [s * 1.31, 1.96, 3.1], [s * 1.31, 1.86, 3.67], 0.067, 8, 0.016)
    if (military) {
      m.box(p, s * 2.61, 1.683, -1, 0.98, 0.73, 3.35, 0.22)
      for (let i = 0; i < 3; i++)
        m.rail(rubber, [s * (2.39 + i * 0.27), 1.7, 0.56], [s * (2.39 + i * 0.27), 1.7, 2.54], 0.12, 12)
    }
  }
  return m
}

function canopy() {
  const m = new Model()
  const panes: V[][] = [
    [
      [-1.53, 2.44, 1.42],
      [-0.823, 2.39, 2.44],
      [0.823, 2.39, 2.44],
      [1.53, 2.44, 1.42],
    ],
    [
      [-1.47, 3.43, 0.08],
      [-0.772, 4.317, 0.21],
      [0.772, 4.317, 0.21],
      [1.47, 3.43, 0.08],
    ],
    [
      [-1.437, 3.64, -1.23],
      [-0.815, 4.375, -1.42],
      [0.815, 4.375, -1.42],
      [1.437, 3.64, -1.23],
    ],
  ]
  for (let j = 1; j < panes.length; j++)
    for (let k = 0; k < 3; k++) {
      m.face(glass, panes[j - 1][k], panes[j - 1][k + 1], panes[j][k + 1], panes[j][k])
      m.rail(steel, panes[j - 1][k], panes[j][k], 0.055)
      m.rail(steel, panes[j][k], panes[j][k + 1], 0.056)
      if (k === 2) m.rail(steel, panes[j - 1][3], panes[j][3], 0.055)
    }
  for (const s of sides) {
    m.face(
      glass,
      [s * 1.474, 3.44, 0.08],
      [s * 1.53, 2.44, 1.42],
      [s * 1.52, 2.44, -1.3],
      [s * 1.437, 3.637, -1.23],
    )
    m.rail(iron, [s * 1.47, 3.44, 0.08], [s * 1.54, 2.44, -0.54], 0.055)
  }
  return m
}
function cockpit() {
  const m = new Model()
  // Leave the central forward sightline clear. The forward pillars
  // converge into the overhead spar just behind the pilot.
  for (const s of sides) {
    const top: V = [s * 0.49, 3.917, 0.17]
    const foot: V = [s * 0.871, 2.661, 1.17]
    m.rail(tar, foot, top, 0.039)
    m.rail(steel, [foot[0] + s * 0.065, foot[1], foot[2]], top, 0.02)
    m.rail(tar, [s * 0.35, 3.66, -0.17], [s * 1.02, 2.57, 0.57], 0.073)
    m.rail(iron, [s * 0.51, 3.81, 0.26], [s * 1.09, 3.19, 0.49], 0.046)
    for (const h of [0.18, 0.37, 0.56, 0.75]) {
      const x = top[0] * h + foot[0] * (1 - h),
        y = top[1] * h + foot[1] * (1 - h),
        z = top[2] * h + foot[2] * (1 - h)
      m.rail(steel, [x, y, z - 0.03], [x, y, z - 0.044], 0.012)
    }
  }
  m.place(deck, [0, 0, 0], () => bezels(m))
  m.hull(tar, [2.21, 0, 1.09, 1.84, 1.22, 0.13], [2.87, 0, 1.169, 1.47, 0.94, 0.217])
  m.box(iron, 0, 2.88, 1.12, 1.36, 0.125, 0.54, 0.071)
  m.box(rubber, 0, 2.837, 0.79, 1.32, 0.137, 0.153, 0.061)
  for (let k = -4; k <= 4; k++) {
    const x = k * 0.062
    m.box(steel, x, 2.854, 0.695, 0.039, 0.036, 0.037, 0.004)
    m.box(k % 3 ? readout : beacon, x, 2.895, 0.706, 0.029, 0.006, 0.013)
  }
  return m
}

// Each articulated foil has a cambered section, a trailing washout
// toward the tip, recessed battens, and a high-contrast tip on one side.
const span = [11.78, 12.34, 11.48, 10.16]
function wing(s: number, order: number, enemy: boolean) {
  const m = new Model()
  const length = span[order]
  const point = (t: number, u: number): V => {
    const width = (0.91 + 0.37 * Math.sin(Math.PI * t) - 0.47 * t * t) * 0.71
    return [
      s * t * length,
      0.086 * Math.sin(t * Math.PI) + 0.12 * (1 - u * u) + u * 0.121 * t,
      -1.672 * t * t + width * u,
    ]
  }
  for (let j = 0; j < 21; j++) {
    const a = j / 21,
      b = (j + 1) / 21
    for (let k = 0; k < 5; k++) {
      const u = k * 0.4 - 1,
        v = u + 0.4
      const c =
        j > 17 && j < 20
          ? enemy
            ? orange
            : ceramic
          : !enemy
            ? shade(
                k < 1 ? iron : tar,
                0.64 + 0.27 * (1 + Math.cos(j * 0.776)) + 0.37 * (k === 4 ? 1 : 0),
              )
            : k === 0
              ? iron
              : shade(alloy, 0.6 + ((j + 1) % 3) * 0.116)
      m.face(c, point(a, u), point(b, u), point(b, v), point(a, v))
    }
    m.rail(wire, point(a, 1), point(b, 1), 0.042, 6, 0.039)
    m.rail(tar, point(a, 0.61), point(b, 0.61), 0.069 - 0.039 * a, 6)
    if (j % 2 === 1) m.rail(steel, point(a, -1), point(b, 0.64), 0.022, 5)
  }
  if (!enemy) {
    for (let i = 0; i < 2; i++) {
      const y = i === 0 ? 0.12 : -0.171
      m.rail(i === 0 ? alloy : steel, [0, y, 0.13], point(0.161, 0.242), 0.167, 8, 0.129)
      m.rail(rubber, [0, y, -0.228], point(0.235, -0.71), 0.136, 8, 0.064)
    }
    m.rail(steel, point(0.015, -0.09), point(0.144, 0.664), 0.111, 10, 0.087)
  }
  m.rail(iron, [0, 0, 0], point(0.19, 0.25), 0.164, 10, 0.067)
  m.rail(tar, [0, 0, -0.34], point(0.18, -0.71), 0.082, 8, 0.044)
  m.oval(s === 1 ? green : beacon, s * length, 0.03, -1.62, 0.12, 0.064, 0.105)
  return m
}
function aircraft(scene: Scene, works: Works, state?: Flight) {
  const enemy = !state
  let panel: ReturnType<typeof instruments> | undefined
  const root = new TransformNode(enemy ? 'Interceptor' : 'Ornithopter', scene)
  // A bank must keep the cockpit centred on the pilot, including
  // during a rapid direction change at full roll.
  if (!enemy) root.setPivotPoint(new Vector3(0, seat, 0))
  const meshes: Mesh[] = []
  function mount(name: string, make: () => Model) {
    const part = works.instance('winged ' + name, make)
    part.parent = root
    meshes.push(part)
    return part
  }
  const cabin = mount('cabin ' + enemy, () => (enemy ? fuselage(true) : scout()))
  const legs = enemy ? undefined : mount('legs', landingGear)
  const lens = mount('glazing ' + enemy, enemy ? canopy : scoutGlass)
  // Only the scout has a cabin behind the panes. Sort its glass after the interior.
  lens.hasVertexAlpha = !enemy
  const pilot = enemy ? null : mount('instrument panel', cockpit)
  if (pilot) {
    // A gimballed observation seat can sight the ground underneath a
    // hover without tilting the lifting foils or obscuring the reticle.
    pilot.parent = null
    pilot.setPivotPoint(new Vector3(0, seat, 0))
  }
  const foils = sides.flatMap((s) =>
    Array.from({ length: 4 }, (_, i) => {
      const mesh = mount('foil ' + enemy + ' ' + s + ' ' + i, () => wing(s, i, enemy))
      if (!enemy) mesh.position.set(...hinge(s, i))
      else mesh.position.set(s * (1.41 + 0.126 * i), 3.44 - i * 0.17, -1.48 - i * 1.42)
      return { mesh, s, i, length: span[i] }
    }),
  )
  function pose(
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    bank: number,
    throttle: number,
    t: number,
    inside: boolean,
    look = 0,
  ) {
    legs?.setEnabled(!inside)
    cabin.setEnabled(!inside)
    lens.setEnabled(!inside)
    pilot?.setEnabled(inside && state?.localSeat === 0)
    if (pilot && inside && state && state.localSeat === 0) {
      const lean = look - 0.093 * Math.tanh(look * 4)
      pilot.position.set(x, y, z)
      pilot.rotation.set(lean + pitch * 0.64, yaw, bank)
      panel ??= instruments(scene, pilot)
      panel(state, t)
    }
    root.position.set(x, y, z)
    root.rotation.set(pitch, yaw, bank)
    const open = smooth(clamp(throttle * 1.7))
    for (const { s, i, mesh } of foils) {
      const phase = t * 26.4 - i * 1.426
      const flap = Math.sin(phase) + 0.148 * Math.sin(2 * phase)
      const folded = enemy ? 1.12 - i * 0.176 : 1.22 + (i % 2) * 0.144 + (i >= 2 ? 0.053 : 0)
      const sweep = (1 - open) * folded + open * (-0.328 + i * 0.197)
      mesh.rotation.set(
        0.16 * open * Math.cos(phase) + (enemy ? 0 : (1 - open) * (i >= 2 ? -0.069 : -0.147)),
        s * sweep,
        s * (open * (0.031 + 0.282 * flap) - (1 - open) * (enemy ? 0.064 : 0.025)),
      )
    }
    for (const m of meshes) if (m !== pilot) works.casters.push(m)
  }
  return { pose, root, foils, pilot }
}
export function hangar(scene: Scene, works: Works, fleet: Flight[]) {
  const patrol = aircraft(scene, works)
  const scouts = new Map<Flight, ReturnType<typeof aircraft>>()
  function update(seconds: number, look: number, eye: { x: number; y: number; z: number }) {
    const { sentry } = fleet[0]
    for (const state of fleet) {
      const { ship, active, blades, pitch, bank } = state
      let mine = scouts.get(state)
      if (!active && Math.hypot(ship.x - eye.x, ship.y - eye.y, ship.z - eye.z) > 1850) {
        mine?.root.setEnabled(false)
        mine?.pilot?.setEnabled(false)
        continue
      }
      if (!mine) {
        mine = aircraft(scene, works, state)
        scouts.set(state, mine)
      }
      mine.root.setEnabled(true)
      const lost = state.broken || (state.wrecked && !works.delayed && works.destroyed(ship.x, ship.z))
      if (!state.wrecked && !ship.piloted) works.parked(state.dock, state.dockId)
      mine.pose(
        ship.x,
        ship.y - (state.consumed ? 1000 : lost ? 2.42 : 0),
        ship.z,
        ship.yaw,
        lost ? 0.18 : pitch,
        lost ? -0.47 : bank,
        lost ? 0 : blades,
        seconds,
        active,
        look,
      )
      if (lost) {
        for (const { mesh, i } of mine.foils) {
          mesh.rotation.z += ((i % 3) - 1) * 0.39
          mesh.rotation.y *= 0.57 + 0.157 * i
        }
      }
    }
    patrol.pose(
      sentry.x,
      works.destroyed(-173, 348) ? -888 : sentry.y,
      sentry.z,
      sentry.yaw,
      0,
      sentry.bank,
      Number(sentry.live),
      seconds,
      false,
    )
    if (sentry.live) works.hulls.push(fleet[0].hull)
  }
  return { update, patrol }
}
