import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Camera } from '@babylonjs/core/Cameras/camera'
import type { Works } from './scene.ts'
import { steel, rubber, Model, brass, type Paint, type V } from './model.ts'
import { weapon } from './arms.ts'
import { barrel, blade, sightAngles, weapons, type Weapon } from '../arms.ts'
import type { Battle, Flash, Missile } from '../combat.ts'
import type { Player } from '../player.ts'
import { distance } from '../combat.ts'
import { clamp, smooth } from '../geography.ts'
import { canvas, carbon, seam, ink } from '../people/cloth.ts'
import { Burst } from './plume.ts'

// Weapon, gloves and the section of sleeve in the field of view share
// a grip transform. The muzzle follows the recoil and breath animation.
function wielded(w: Weapon, suited: boolean) {
  const jacket = suited ? carbon : canvas
  const m = weapon(w)
  const knife = blade(w)
  const big = w === 'cutter' || w === 'launcher'
  const pistol = w === 'maula'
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
  forearm(knife ? [0.091, -0.31, -0.119] : [0.12, -0.167, -0.46], [0.039, -0.035, -0.091])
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
  const beams = new Map<Flash | Missile, Mesh>()
  const dot = byId('dot'),
    aim = byId('rifle'),
    name = byId('armed'),
    vignette = byId('hitShade')
  let equipped = '',
    draw = 0
  function render(p: Player, time: number, dt: number, show: boolean, scope: boolean) {
    const { j } = battle
    const w = show && !scope ? j.equipped : undefined
    const suited = j.marks.includes('stillsuit')
    const key = w ? (suited ? 'suited ' : 'held ') + w : ''
    if (equipped !== key) {
      if (equipped) hands.get(equipped)?.setEnabled(false)
      equipped = key
      draw = 0
    }
    const label = [show && j.equipped ? weapons[j.equipped].title : '', j.shield ? 'Shield on' : '']
      .filter(Boolean)
      .join('   ·   ')
    if (name.textContent !== label) name.textContent = label
    name.hidden = !label
    aim.hidden = !scope
    dot.hidden = !w || blade(w)
    dot.classList.toggle('hit', battle.hitMarker > 0)
    vignette.hidden = battle.injury === 0
    if (!vignette.hidden) vignette.style.opacity = String(clamp(battle.injury * 1.12))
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
      const thrust = Math.sin(phase * Math.PI) ** 2
      const kick = phase === 1 ? 0 : Math.exp(-elapsed * 11) * Math.sin(elapsed * 31)
      const shift =
        0.048 * p.sprint + 0.017 * Math.sin(p.phase * Math.PI) * clamp(Math.hypot(p.vx, p.vz) * 0.27)
      const lower =
        0.34 * (1 - smooth(draw)) + shift * 0.54 + p.bob * 0.24 + 0.004 * Math.sin(time * 1.43)
      const cb = blade(w),
        big = w === 'cutter' || w === 'launcher'
      const far = w === 'maula'
      const hand = big ? 0.259 : cb ? 0.217 : far ? 0.177 : 0.18
      const lift = big ? 0.397 : cb ? 0.186 : far ? 0.186 : 0.243
      const reach = big ? 0.497 : cb ? 0.406 : far ? 0.476 : 0.436
      const scale = Math.min(1, Math.max(0.52, camera.getEngine().getAspectRatio(camera)))
      item.position.set(
        hand * scale + shift - (cb ? 0.24 * thrust : 0),
        -lift - lower + (cb ? 0.11 * thrust : 0.018 * kick),
        reach - kick * 0.058 + (cb ? 0.23 * thrust : 0),
      )
      item.scaling.setAll(big ? 0.82 : 1)
      if (cb) {
        item.rotation.set(
          (w === 'sword' ? 1.022 : 0.61) + thrust * 0.855 + lower * 0.5,
          -0.123 - 0.72 * thrust,
          0.058 + shift + thrust * 0.86,
        )
      } else {
        const bore = barrel(w)
        const flash = battle.flashes.find((f) => f.mine && f.kind === w)
        const depth = flash ? distance(flash.from, flash.to) : weapons[w].range
        const roll = -0.056 + shift
        const { pitch, yaw } = sightAngles(item.position, bore.height * item.scaling.y, roll, depth)
        item.rotation.set(pitch, yaw, roll)
        const point = new Vector3(0, bore.height, bore.muzzle)
        muzzle = Vector3.TransformCoordinates(point, item.computeWorldMatrix(true))
      }
    }
    const needed = new Set<Flash | Missile>()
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
      const dart = f.kind === 'maula'
      if (!beam) {
        const color: Paint = f.mine ? [1.46, 2.79, 3.26, 3] : [3.17, 0.5, 0.19, 3]
        beam = works.instance('trace ' + f.kind + f.mine, () => traceModel(dart ? brass : color, dart))
        beams.set(f, beam)
      }
      const size =
        (dart ? 0.012 : f.kind === 'cutter' ? 0.053 : 0.013) * clamp((f.remaining / f.duration) * 2)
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
  let hooks: Mesh | undefined
  function hold(enabled: boolean, t: number, lean: number) {
    if (enabled && !hooks) {
      hooks = works.instance('maker hooks', () => {
        const m = new Model()
        for (const s of [-1, 1]) {
          const a: V = [s * 0.38, -0.224, 0.571]
          const b: V = [s * 0.497, -0.81, 1.181]
          m.rail(rubber, a, b, 0.021)
          m.rail(steel, [a[0], a[1] + 0.076, a[2] - 0.061], a, 0.026, 8)
          m.rail(brass, a, [s * 0.386, -0.29, 0.636], 0.029)
          m.rail(canvas, [s * 0.58, -0.39, 0.14], [s * 0.398, -0.265, 0.52], 0.093, 14, 0.051)
          m.oval(carbon, s * 0.388, -0.26, 0.579, 0.067, 0.083, 0.071)
          for (let j = 0; j < 4; j++)
            m.rail(
              ink,
              [s * 0.414, -0.202 - 0.031 * j, 0.627],
              [s * 0.331, -0.216 - 0.032 * j, 0.614],
              0.014,
            )
          m.rail(brass, b, [s * 0.508, -1.43, 1.84], 0.014)
        }
        return m
      })
      hooks.parent = camera
    }
    hooks?.setEnabled(enabled)
    if (hooks && enabled) hooks.rotation.set(0.011 * Math.sin(t * 6.21), 0, lean * 0.116)
  }
  return { render, hold }
}
