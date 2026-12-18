import { coat } from './civic.ts'
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Works } from '../works/scene.ts'
import { sides, type Model } from '../works/model.ts'
import { clamp, mix, smooth } from '../geography.ts'
import { weapon } from '../works/arms.ts'
import { blade } from '../arms.ts'
import { head } from './faces.ts'
import { body, cloak, arm, neck, shoulder, hip, leg, shoe, sleeve, thigh, calf, reach } from './kit.ts'
import type { Person } from './patrol.ts'

export function rig(person: Person, works: Works) {
  const local = person.local,
    v = person.post.variant,
    w = person.post.weapon
  const role = person.post.role,
    civic = role === 'marshal' || role === 'artisan'
  const group = (civic ? role : local ? 'guide' : 'sentry') + v + '/'
  const parts: Mesh[] = []
  function mount(name: string, make: () => Model, parent?: Mesh, x = 0, y = 0, z = 0) {
    const mesh = works.instance(group + name, make)
    parts.push(mesh)
    if (parent) mesh.parent = parent
    mesh.position.set(x, y, z)
    return mesh
  }
  const chest = mount('body', () => (civic ? coat(v, role === 'marshal') : body(local, v)))
  const mantle = local && !civic ? mount('cloak', () => cloak(v), chest, 0, 0.49, -0.18) : undefined
  const headMesh = mount('head', () => head(local, v), chest, 0, neck, 0.009)
  chest.scaling.setAll(person.scale)
  const limbs = sides.map((s) => {
    const upper = mount('upper' + s, () => leg(local, true, s, v), chest, s * 0.1, 0.0)
    const shin = mount('shin', () => leg(local, false, s, v), upper, 0, -thigh)
    const foot = mount('boot', () => shoe(local), shin, 0, -calf)
    const sleeveTop = mount(
      'shoulder' + s,
      () => sleeve(local, false, s, v),
      chest,
      s * 0.232,
      shoulder,
      -0.014,
    )
    const hand = mount('hand' + s, () => sleeve(local, true, s, v), sleeveTop, 0, -arm)
    return { s, upper, shin, foot, sleeveTop, hand }
  })
  const edged = blade(w)
  const gun = mount(w, () => weapon(w), edged ? limbs[0].hand : chest)
  const down = new Vector3(0, -1, 0)
  const foregrip = new Vector3(),
    rot = Quaternion.Identity()
  const u = Vector3.Zero(),
    elbow = Vector3.Zero(),
    pole = Vector3.Zero()
  const grasp = (top: Mesh, hand: Mesh, target: Vector3, s: number) => {
    target.subtractToRef(top.position, u)
    const d = clamp(u.length(), 0.012, arm + reach - 0.003)
    u.normalize()
    pole.set(0.58 * s, -1, -0.54)
    pole.subtractInPlace(u.scale(Vector3.Dot(pole, u))).normalize()
    const projection = 0.5 * (d + (arm * arm - reach * reach) / d)
    u.scaleToRef(projection, elbow)
    elbow.addInPlace(pole.scale(Math.sqrt(Math.max(0.0, arm * arm - projection * projection))))
    u.scaleInPlace(d).subtractInPlace(elbow).normalize()
    const upper = (top.rotationQuaternion ??= Quaternion.Identity())
    const lower = (hand.rotationQuaternion ??= Quaternion.Identity())
    Quaternion.FromUnitVectorsToRef(down, elbow.normalize(), upper)
    Quaternion.FromUnitVectorsToRef(down, u, rot)
    upper.conjugate().multiplyToRef(rot, lower)
  }
  const reachPoint = Vector3.Zero()
  const upperRest = Quaternion.Identity(),
    lowerRest = Quaternion.Identity()
  const move = (time: number) => {
    const gait = person.stride * Math.PI
    const run = person.running
    const walk = clamp(person.speed / 1.15)
    const breath = Math.sin(time * 1.98 + person.post.variant * 1.8)
    const fall = smooth(person.fall)
    const footing = person.footing
    const brace = footing.brace * (1 - fall)
    const kneel = footing.drop * (1 - fall)
    const tip = footing.pitch * (1 - fall)
    const roll = footing.roll * (1 - fall)
    const heave = (0.016 + 0.026 * run) * walk * Math.cos((gait - 0.54) * 2)
    const scale = person.scale
    const height = hip + 0.004 * breath - 0.026 * walk - heave - 0.832 * fall - footing.sink * (1 - fall)
    chest.position.set(person.x, person.y + height * scale, person.z)
    const lean = (0.057 + 0.124 * run) * walk
    chest.rotation.set(
      0.012 * breath + lean - 1.49 * fall + tip,
      person.yaw + 0.057 * walk * Math.cos(gait),
      0.029 * walk * Math.sin(gait) + 0.52 * fall + roll,
    )
    if (mantle) {
      mantle.rotation.x = -tip * 0.575
      mantle.rotation.z = -roll * 0.74
    }
    headMesh.rotation.set(
      person.pitch - lean * 0.78 + 0.019 * breath + 0.45 * person.hurt - 0.54 * brace,
      person.gaze + 0.092 * Math.sin(0.93 * time + v * 3.23),
      0.033 * Math.sin(time + v),
    )
    const aim = person.aiming
    if (!edged) {
      gun.scaling.setAll(w === 'maula' ? 1 : 0.816)
      const pistol = w === 'maula'
      const yaw = (pistol ? 0.23 : 0.81) * (1 - aim) + 0.046 * aim
      const pitch = (pistol ? 0.45 : 0.275) * (1 - aim) + aim * person.pitch + 0.015 * breath
      gun.position.set(-0.138, 0.288 + 0.147 * aim + 0.008 * walk * Math.cos(gait), 0.246 + 0.047 * aim)
      gun.rotation.set(pitch, yaw, 0.046)
      if (brace) {
        // Keep the weapon in the trailing hand, clear of the supporting arm.
        gun.position.x -= 0.22 * brace
        gun.position.y -= 0.158 * brace
        gun.position.z += 0.094 * brace
        gun.rotation.set(mix(pitch, -tip, brace), mix(yaw, -0.27, brace), 0.046 - 0.8 * brace)
      }
      const offset = pistol ? 0.13 : 0.235
      foregrip.set(
        gun.position.x + Math.sin(yaw) * offset + 0.017,
        gun.position.y - Math.sin(pitch) * offset + 0.014,
        gun.position.z + Math.cos(yaw) * offset,
      )
    }
    const yaw = person.yaw
    // Support lasts for a shorter share of each running stride. Keep
    // ground speed at contact and release, then swing the leg through.
    const length = person.stepLength / scale
    const support = 0.68 / length
    for (const { s, upper, shin, foot, sleeveTop, hand } of limbs) {
      const phase = gait + (s === 1 ? 0 : Math.PI)
      const f = (phase / Math.PI) % 2
      const t = clamp((f - support) / (2 - support))
      const push = (2 - support) * length * t * (1 - t) * (1 - 2 * t)
      const travel =
        f < support ? 0.34 - length * f : 0.68 * smooth(t) - 0.34 - push / (1 + 10 * t * (1 - t))
      const forward = travel * walk + 0.067 * s * (1 - walk)
      const rise =
        walk * (0.11 + 0.147 * run) * Math.sin(t * Math.PI) ** 2 * (1 + 0.63 * Math.cos(t * Math.PI))
      const x = person.x + scale * (forward * Math.sin(yaw) + s * 0.137 * Math.cos(yaw))
      const z = person.z + scale * (forward * Math.cos(yaw) - s * 0.137 * Math.sin(yaw))
      const under = works.floor(x, z) - 0.03
      const drop = clamp((chest.position.y - under) / scale - 0.088 - rise, 0.54, 0.881)
      const span = clamp(Math.hypot(forward, drop), 0.18, thigh + calf - 0.0002)
      const bend = Math.acos(
        clamp((span * span - thigh * thigh - calf * calf) / (2 * thigh * calf), -1, 1),
      )
      const swing = -Math.atan2(forward, drop) - bend * 0.5
      upper.rotation.x = (swing - lean) * (1 - fall) + fall * s * 0.12
      upper.rotation.z = s * 0.052
      shin.rotation.x = bend * (1 - fall) + fall * (s === 1 ? 0.46 : 0.08)
      foot.rotation.x = -swing - bend + rise * 1.88
      if (kneel) {
        const knee = 0.515 + 0.119 * s * footing.side
        upper.rotation.x = mix(upper.rotation.x - tip, -tip - knee, kneel)
        upper.rotation.z += kneel * (s * 0.226 - roll)
        shin.rotation.x = mix(shin.rotation.x, 1.7 + knee - Math.atan(footing.grade), kneel)
        foot.rotation.x = mix(foot.rotation.x, -0.3, kneel)
      } else upper.rotation.x -= tip
      if (!edged && !person.disarmed && fall < 0.18 && (s === -1 || w !== 'maula')) {
        grasp(sleeveTop, hand, s === -1 ? gun.position : foregrip, s)
      } else {
        sleeveTop.rotationQuaternion = hand.rotationQuaternion = null
        sleeveTop.rotation.set(
          0.158 + Math.cos(phase) * walk * (0.32 + run * 0.38),
          0,
          (0.103 + fall * 0.68 + person.hurt * 0.56) * s,
        )
        hand.rotation.set(-0.255 - walk * 0.27 - run * 0.54, 0, 0)
      }
      if (brace && (person.disarmed || s === 1 || edged)) {
        // Invert the leaning chest transform to reach a patch of ground
        // ahead, on the high and low side of the slope independently.
        const x = s * (0.355 + 0.061 * footing.landing)
        const z = 0.64 + s * footing.side * 0.047
        const y =
          (works.floor(
            person.x + scale * (x * Math.cos(yaw) + z * Math.sin(yaw)),
            person.z + scale * (z * Math.cos(yaw) - x * Math.sin(yaw)),
          ) -
            chest.position.y) /
            scale +
          0.058
        const up = y * Math.cos(tip) + z * Math.sin(tip)
        reachPoint.set(
          x * Math.cos(roll) + up * Math.sin(roll),
          up * Math.cos(roll) - x * Math.sin(roll),
          z * Math.cos(tip) - y * Math.sin(tip),
        )
        if (sleeveTop.rotationQuaternion) {
          upperRest.copyFrom(sleeveTop.rotationQuaternion)
          lowerRest.copyFrom(hand.rotationQuaternion!)
        } else {
          Quaternion.FromEulerVectorToRef(sleeveTop.rotation, upperRest)
          Quaternion.FromEulerVectorToRef(hand.rotation, lowerRest)
        }
        grasp(sleeveTop, hand, reachPoint, s)
        Quaternion.SlerpToRef(
          upperRest,
          sleeveTop.rotationQuaternion!,
          brace,
          sleeveTop.rotationQuaternion!,
        )
        Quaternion.SlerpToRef(lowerRest, hand.rotationQuaternion!, brace, hand.rotationQuaternion!)
      }
    }
    gun.setEnabled(!person.disarmed && fall < 0.18)
    if (edged) {
      gun.position.set(0, -reach, 0.029)
      gun.rotation.set(1.93 - 1.93 * brace, -0.05 - 0.65 * brace, -0.18)
    }
  }
  return { parts, move, far: false, dispose: () => chest.dispose(false, false) }
}
