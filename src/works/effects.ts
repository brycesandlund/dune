import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { magazine } from '../stores.ts'
import { cuttingBeam } from './beam.ts'
import { bladePose, punchPose } from '../melee.ts'
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector'
import type { Camera } from '@babylonjs/core/Cameras/camera'
import type { Works } from './scene.ts'
import { steel, rubber, Model, brass, type Paint, type V } from './model.ts'
import { ridingKit } from './hooks.ts'
import { isHandTool, hooksDrawn, type HandTool } from '../journey.ts'
import { itemName } from '../loadout.ts'
import { carriedTool } from './lockers.ts'
import { weapon } from './arms.ts'
import { barrel, blade, sightAngles, weapons, type Weapon } from '../arms.ts'
import type { Battle, Flash, Missile } from '../combat.ts'
import type { Player } from '../player.ts'
import { distance } from '../combat.ts'
import { clamp, smooth } from '../geography.ts'
import { canvas, carbon, seam, ink } from '../people/cloth.ts'
import { Burst } from './plume.ts'

// Closed right glove, knuckles facing forward. The thumb folds across
// curled fingers instead of following the grip of a missing weapon.
function fist() {
  const m = new Model()
  const welt: Paint = [0.16, 0.146, 0.122, 4]
  m.rail(carbon, [0.023, -0.011, -0.094], [0.017, -0.009, -0.024], 0.045, 18, 0.05)
  m.rail(ink, [0.021, -0.01, -0.078], [0.02, -0.01, -0.057], 0.048, 18, 0.051)
  m.rail(welt, [0.02, -0.01, -0.061], [0.02, -0.01, -0.058], 0.052, 18)
  m.oval(carbon, 0.014, -0.005, -0.011, 0.052, 0.065, 0.065, 18)
  m.oval(ink, 0.048, -0.003, -0.001, 0.021, 0.054, 0.056, 16)
  for (let i = 0; i < 4; i++) {
    const y = -0.049 + 0.029 * i,
      z = 0.046 + 0.005 * Math.min(i, 2)
    const knuckle: V = [0.037, y, z]
    m.rail(carbon, [0.052, y * 0.68, -0.031], knuckle, 0.014, 12, 0.017)
    m.oval(welt, 0.045, y, z - 0.007, 0.018, 0.015, 0.023)
    m.rail(carbon, knuckle, [-0.021, y, z], 0.017, 12)
    m.oval(carbon, -0.021, y, z, 0.017, 0.016, 0.017)
    m.rail(ink, [-0.021, y, z], [-0.026, y, 0.015], 0.016, 12, 0.013)
  }
  m.rail(carbon, [-0.014, 0.031, -0.043], [-0.045, 0.038, 0.01], 0.024, 14, 0.019)
  m.oval(carbon, -0.045, 0.038, 0.01, 0.02, 0.021, 0.02)
  m.rail(carbon, [-0.045, 0.038, 0.01], [-0.045, -0.006, 0.033], 0.019, 14, 0.016)
  m.oval(ink, -0.045, -0.006, 0.033, 0.016, 0.015, 0.016)
  return m
}

// Weapon, gloves and the section of sleeve in the field of view share
// a grip transform. The muzzle follows the recoil and breath animation.
export function wielded(w: Weapon | HandTool | 'fist', suited: boolean) {
  if (w === 'fist') return fist()
  const jacket = suited ? carbon : canvas
  const device = isHandTool(w)
  const m = device ? carriedTool(w) : weapon(w)
  const knife = !device && blade(w)
  const big = w === 'cutter' || w === 'launcher'
  const pistol = w === 'maula' || device
  const forearm = (a: V, b: V) => {
    m.rail(jacket, a, b, 0.066, 18, 0.051)
    for (let k = 0; k < 9; k++) {
      const f = (k / 9) * 0.83 + 0.102
      const pos = (t: number): V => [
        a[0] * (1 - t) + b[0] * t,
        a[1] * (1 - t) + b[1] * t,
        a[2] * (1 - t) + b[2] * t,
      ]
      m.rail(
        k === 7 ? ink : k === 8 ? seam : suited && k % 2 ? ink : jacket,
        pos(f),
        pos(f + 0.07),
        0.07 - f * 0.014,
        18,
        0.068 - f * 0.015,
      )
    }
  }
  if (!knife) forearm([0.12, -0.167, -0.46], [0.039, -0.035, -0.091])
  m.oval(carbon, 0.027, -0.008, -0.041, 0.048, 0.071, 0.076, 18)
  m.oval(ink, 0.047, -0.012, -0.029, 0.031, 0.05, 0.05, 14)
  for (let i = 0; i < 4; i++) {
    const y = -0.053 + i * 0.029
    m.rail(carbon, [0.054, y, 0.008], [-0.032, y, 0.036 + i * 0.002], 0.016, 10)
    m.oval(ink, 0.05, y, 0.009, 0.023, 0.018, 0.024)
    m.rail(ink, [-0.032, y, 0.036], [-0.041, y, -0.004], 0.015)
  }
  m.rail(carbon, [-0.01, -0.018, -0.082], [-0.043, 0.041, -0.01], 0.024)
  m.rail(ink, [-0.043, 0.041, -0.01], [-0.025, 0.057, 0.014], 0.021)
  if (!knife && !pistol) {
    const y = big ? 0.08 : -0.034
    forearm([-0.41, -0.224, -0.1], [-0.067, y - 0.011, 0.28])
    m.oval(carbon, -0.043, y + 0.006, 0.334, 0.081, 0.043, 0.089, 18)
    m.rail(ink, [-0.081, y, 0.296], [-0.061, y + 0.081, 0.384], 0.024, 12)
    for (let i = 0; i < 4; i++)
      m.rail(ink, [0.032, y, 0.292 + 0.031 * i], [0.047, y + 0.055, 0.302 + 0.031 * i], 0.016, 10)
  }
  return m
}
// Separate the forearm from the wrist so a slice rotates the blade without
// revolving the entire sleeve through the camera.
export function bladeSleeve(suited: boolean) {
  const m = new Model()
  const jacket = suited ? carbon : canvas
  m.rail(jacket, [0, 0, 0], [0, 0, 1], 0.084, 18, 0.056)
  for (let i = 0; i < 12; i++) {
    const t = i * 0.077
    m.rail(
      i === 10 ? ink : i === 9 ? seam : jacket,
      [0, 0, t],
      [0, 0, t + 0.067],
      0.091 - 0.03 * t,
      14,
      0.086 - 0.032 * t,
    )
  }
  m.rail(carbon, [0, 0, 0.89], [0, 0, 1.04], 0.06, 16, 0.048)
  return m
}
function traceModel(c: Paint, dart = false) {
  const m = new Model()
  m.rail(c, [0, 0, 0], [0, 0, 1], 1, 6, dart ? 0.19 : 0.96)
  if (dart) m.rail(steel, [0, 0, 0.6], [0, 0, 1], 0.54, 7, 0.03)
  return m
}
function round() {
  const m = new Model()
  m.rail(rubber, [0, 0, -1], [0, 0, 0.5], 0.09, 10, 0.144)
  m.rail(brass, [0, 0, 0.5], [0, 0, 1], 0.144, 10, 0.03)
  m.rail([3, 0.9, 0.18, 3], [0, 0, -0.97], [0, 0, -3.5], 0.227, 9, 0.013)
  return m
}

const byId = (id: string) => document.getElementById(id)!
export function effects(works: Works, camera: Camera, battle: Battle, plume: Burst) {
  const hands = new Map<string, Mesh>()
  const laser = cuttingBeam(camera)
  const sleeves = new Map<boolean, Mesh>()
  const beams = new Map<Flash | Missile, Mesh>()
  const dot = byId('dot'),
    aim = byId('rifle'),
    name = byId('armed'),
    vignette = byId('hitShade')
  let equipped = '',
    draw = 0
  function render(p: Player, time: number, dt: number, show: boolean, scope: boolean) {
    const { j } = battle
    const w = show && !scope ? (battle.punching ? 'fist' : (j.equipped ?? j.tool)) : undefined
    const device = isHandTool(w)
    const suited = j.marks.includes('stillsuit')
    const key = w ? (suited ? 'suited ' : 'held ') + w : ''
    if (equipped !== key) {
      if (equipped) hands.get(equipped)?.setEnabled(false)
      equipped = key
      draw = 0
    }
    const label = [
      show && j.equipped
        ? weapons[j.equipped].title
        : show && j.tool
          ? itemName(j.tool)
          : show && hooksDrawn(j)
            ? 'Maker hooks'
            : '',
      j.shield ? 'Shield on' : '',
    ]
      .filter(Boolean)
      .join('   ·   ')
    if (name.textContent !== label) name.textContent = label
    name.hidden = !label
    aim.hidden = !scope
    dot.hidden = !w || device || (w === 'fist' ? !battle.hitMarker : blade(w))
    dot.classList.toggle('hit', battle.hitMarker > 0)
    vignette.hidden = battle.injury === 0
    if (!vignette.hidden) vignette.style.opacity = String(clamp(battle.injury * 1.12))
    for (const s of sleeves.values()) s.setEnabled(false)
    let muzzle: Vector3 | undefined
    if (w) {
      let item = hands.get(key)
      if (!item) {
        item = works.instance(key, () => wielded(w, suited))
        item.parent = camera
        hands.set(key, item)
      }
      item.setEnabled(true)
      draw = Math.min(1, draw + dt * 4.45)
      const elapsed = battle.attack - battle.cooldown
      const phase = battle.cooldown > 0 ? clamp(elapsed / battle.attack) : 1
      const kick = phase === 1 ? 0 : Math.exp(-elapsed * 11) * Math.sin(elapsed * 31)
      const shift =
        0.048 * p.sprint + 0.017 * Math.sin(p.phase * Math.PI) * clamp(Math.hypot(p.vx, p.vz) * 0.27)
      const lower =
        0.34 * (1 - smooth(draw)) + shift * 0.54 + p.bob * 0.24 + 0.004 * Math.sin(time * 1.43)
      const cb = w === 'fist' || (!device && blade(w)),
        big = w === 'cutter' || w === 'launcher'
      const far = w === 'maula'
      const hand = big ? 0.259 : far ? 0.177 : 0.18
      const lift = big ? 0.397 : far ? 0.186 : 0.243
      const reach = big ? 0.497 : far ? 0.476 : 0.436
      const scale = Math.min(1, Math.max(0.52, camera.getEngine().getAspectRatio(camera)))
      item.scaling.setAll(big ? 0.82 : 1)
      if (device) {
        item.position.set(0.211 * scale + shift, -0.22 - lower, 0.407)
        item.rotation.set(0.15, -0.26, -0.105 + shift)
      } else if (cb) {
        const cut = w === 'fist' ? punchPose(phase) : bladePose(phase, battle.stab, w === 'sword')
        const drop = w === 'fist' ? 0 : lower
        item.position.set(cut.x * scale + (w === 'fist' ? 0 : shift), cut.y - drop, cut.z)
        item.rotationQuaternion = Quaternion.RotationYawPitchRoll(
          0,
          cut.pitch + drop * 0.5,
          cut.roll,
        ).multiply(Quaternion.RotationAxis(Vector3.Up(), cut.twist))
        let sleeve = sleeves.get(suited)
        if (!sleeve) {
          sleeve = works.instance('sword sleeve ' + suited, () => bladeSleeve(suited))
          sleeve.parent = camera
          sleeves.set(suited, sleeve)
        }
        sleeve.setEnabled(true)
        const wrist = Vector3.TransformCoordinates(
          new Vector3(0.034, -0.02, -0.062),
          item.computeWorldMatrix(true),
        )
        const point = Vector3.TransformCoordinates(wrist, camera.getViewMatrix())
        sleeve.position.set((0.33 + cut.x * 0.26) * scale, -0.415 - drop, 0.037)
        const axis = point.subtract(sleeve.position)
        sleeve.scaling.z = axis.length()
        sleeve.rotation.set(-Math.asin(axis.y / sleeve.scaling.z), Math.atan2(axis.x, axis.z), 0)
      } else {
        // Let a sustained beam finish before tilting the receiver in.
        const reload = battle.reloading
        const progress =
          reload?.gun === w && !reload.air ? 1 - reload.left / magazine(reload.gun).seconds : 0
        const start = w === 'cutter' ? 0.35 : 0
        const tilt = smooth(clamp((progress - start) * 5)) * smooth(clamp((1 - progress) * 5))
        item.position.set(
          hand * scale + shift - tilt * 0.065,
          -lift - lower + 0.018 * kick - tilt * 0.085,
          reach - kick * 0.058 - tilt * 0.09,
        )
        const bore = barrel(w)
        const flash = battle.flashes.find((f) => f.mine && f.kind === w)
        const depth = flash ? distance(flash.from, flash.to) : weapons[w].range
        const roll = -0.056 + shift
        const { pitch, yaw } = sightAngles(item.position, bore.height * item.scaling.y, roll, depth)
        item.rotation.set(pitch - tilt * 0.19, yaw - tilt * 0.23, roll + tilt * 0.54)
        const point = new Vector3(0, bore.height, bore.muzzle)
        muzzle = Vector3.TransformCoordinates(point, item.computeWorldMatrix(true))
      }
    }
    const needed = new Set<Flash | Missile>()
    laser()
    for (const f of battle.flashes) {
      if (!['lasgun', 'maula', 'cutter'].includes(f.kind)) continue
      let beam = beams.get(f)
      let from = f.from
      if (f.mine) {
        // When the weapon is below the scope (or mounted outboard),
        // keep the near end of the tracer out of the optical axis.
        const start = p.mounted ? new Vector3(1.56, -0.67, 2.6) : new Vector3(0.094, -0.204, 1.14)
        from = muzzle ?? Vector3.TransformCoordinates(start, camera.getWorldMatrix())
      }
      let { to } = f
      if (!f.mine && distance(to, camera.position) < 1.26) {
        // The last metre of an incoming beam ends on the personal field.
        // Otherwise the camera can see straight into its polygonal cap.
        const f = Math.min(1, 1.32 / Math.max(0.001, distance(from, to)))
        to = {
          x: to.x + f * (from.x - to.x),
          y: to.y + f * (from.y - to.y),
          z: to.z + f * (from.z - to.z),
        }
      }
      const span = distance(from, to)
      if (span < 0.12) continue
      if (f.kind === 'cutter') {
        laser(f, from, scope)
        continue
      }
      const dart = f.kind === 'maula'
      if (!beam) {
        const color: Paint = f.mine ? [1.46, 2.79, 3.26, 3] : [3.17, 0.5, 0.19, 3]
        beam = works.instance('trace ' + f.kind + f.mine, () => traceModel(dart ? brass : color, dart))
        beams.set(f, beam)
      }
      const size = (dart ? 0.012 : 0.013) * clamp((f.remaining / f.duration) * 2)
      const t = dart ? (1 - f.remaining / f.duration) * 0.97 : 0
      beam.position.set(
        from.x + (to.x - from.x) * t,
        from.y + (to.y - from.y) * t,
        from.z + (to.z - from.z) * t,
      )
      beam.rotation.set(
        Math.asin(clamp((from.y - to.y) / span, -1, 1)),
        Math.atan2(to.x - from.x, to.z - from.z),
        0,
      )
      const width = scope && f.mine ? 0.64 * size : size
      beam.scaling.set(width, width, dart ? Math.min(0.19, span) : span)
      needed.add(f)
    }
    for (const r of battle.rockets) {
      let mesh = beams.get(r)
      if (!mesh) {
        mesh = works.instance('rocket', round)
        beams.set(r, mesh)
      }
      mesh.position.copyFromFloats(r.tip.x, r.tip.y, r.tip.z)
      mesh.rotation.set(-Math.asin(r.aim.y), Math.atan2(r.aim.x, r.aim.z), 0)
      needed.add(r)
    }
    for (const [key, m] of beams)
      if (!needed.has(key)) {
        m.dispose()
        beams.delete(key)
      }
    plume.update(battle.flashes, camera.position)
  }
  return { render, hold: ridingKit(works, camera) }
}
