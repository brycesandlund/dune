import { dye, gaiter, ridingCoat, linenSleeve, wrapDye } from './dyes.ts'
import { speaker } from '../campaign/house.ts'
import { headdress, insignia, riderWrap, robeFor } from './insignia.ts'
import { coat } from './civic.ts'
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { climbContact, ladderYaw, gripWeight } from '../works/access.ts'
import type { Works } from '../works/scene.ts'
import { hookHead } from '../works/hooks.ts'
import { brass, iron, sides, Model } from '../works/model.ts'
import { clamp, mix, smooth } from '../geography.ts'
import { punchPose } from '../melee.ts'
import { weapon } from '../works/arms.ts'
import { carriedTool } from '../works/lockers.ts'
import { blade } from '../arms.ts'
import { guardHelm, head } from './faces.ts'
import { body, cloak, arm, neck, shoulder, hip, leg, shoe, sleeve, thigh, calf, reach } from './kit.ts'
import type { Person } from './patrol.ts'

export function rig(person: Person, works: Pick<Works, 'floor' | 'instance' | 'ladder'>) {
  const local = person.local,
    v = person.post.variant,
    device = person.traveller?.tool,
    w = device ? 'maula' : person.held
  const visitor = person.traveller
  const robe = robeFor(person)
  const portrait = !visitor && speaker(person.post)
  const hawk = person.allied && !person.liberated
  const role = person.post.role,
    civic = !!robe || role === 'marshal' || role === 'artisan'
  const group = person.post.sardaukar
    ? 'legion/' + v + '/'
    : hawk
      ? 'hawk' + v + '/'
      : robe
        ? 'robe' + robe.outfit + '/'
        : (civic ? role : local ? 'guide' : 'sentry') + v + '/'
  const parts: Mesh[] = []
  function mount(name: string, make: () => Model, parent?: Mesh, x = 0, y = 0, z = 0) {
    const detail = portrait && (name === 'head' || name === 'body') ? portrait : undefined
    const prefix =
      name === w || name === device ? 'equipment/' : detail ? 'portrait/' + detail + '/' : group
    const mesh = works.instance(prefix + name, () => {
      const part = make()
      if (person.post.sardaukar && prefix === group && name !== 'boot') {
        // Chalk-coloured armour, preserving dark seals and the amber visor.
        const c = part.colors
        for (let i = 0; i < c.length; i += 4) {
          if (c[i] < 0.04 || c[i] > 2 * c[i + 2] || c[i + 3] > 0) continue
          c[i] *= 3.5
          c[i + 1] *= 3.36
          c[i + 2] *= 3.25
        }
      }
      if (robe && name === 'head') dye(part, wrapDye(robe.outfit), v === 3 ? 0.78 : 1)
      if (!detail) return part
      if (detail === 'rider' && name === 'head') dye(part, riderWrap)
      return name === 'head' ? headdress(part, detail) : insignia(part, detail)
    })
    parts.push(mesh)
    if (parent) mesh.parent = parent
    mesh.position.set(x, y, z)
    return mesh
  }
  const chest = mount('body', () =>
    hawk ? coat(v, true) : civic ? coat(v, role === 'marshal', robe?.outfit) : body(local, v),
  )
  const mantle =
    local && !hawk && !civic ? mount('cloak', () => cloak(v), chest, 0, 0.49, -0.18) : undefined
  const headMesh = mount('head', () => (hawk ? guardHelm(v) : head(local, v)), chest, 0, neck, 0.009)
  chest.scaling.setAll(person.scale)
  if (visitor?.woman || robe?.woman) {
    chest.scaling.x *= 0.89
    chest.scaling.z *= 0.94
    headMesh.scaling.set(1.06, 0.965, 1.02)
  }
  const limbs = sides.map((s) => {
    const upper = mount(
      'upper' + s,
      () => (robe ? ridingCoat(robe.outfit, s) : leg(local, true, s, v)),
      chest,
      s * 0.1,
      0.0,
    )
    const shin = mount(
      'shin' + (robe ? s : ''),
      () => (robe ? gaiter(robe.outfit, s) : leg(local, false, s, v)),
      upper,
      0,
      -thigh,
    )
    const foot = mount('boot', () => shoe(local), shin, 0, -calf)
    const sleeveTop = mount(
      'shoulder' + s,
      () => (robe ? linenSleeve(robe.outfit, s, false) : sleeve(local, false, s, v)),
      chest,
      s * 0.232,
      shoulder,
      -0.014,
    )
    const hand = mount(
      'hand' + s,
      () => (robe ? linenSleeve(robe.outfit, s, true) : sleeve(local, true, s, v)),
      sleeveTop,
      0,
      -arm,
    )
    const hook = visitor?.hooks
      ? mount('hook' + s, () => hookHead(s), hand, 0, -reach, 0.139)
      : undefined
    const grip = visitor?.hooks
      ? mount(
          'handle',
          () => {
            const m = new Model()
            m.rail(iron, [0, 0, -0.144], [0, 0, 0.139], 0.016, 10)
            for (const z of [-0.101, 0.115]) m.rail(brass, [0, 0, z], [0, 0, z + 0.011], 0.019, 10)
            return m
          },
          hand,
          0,
          -reach,
          0,
        )
      : undefined
    const line = visitor?.hooks
      ? mount(
          'rider line' + s,
          () => {
            const m = new Model()
            m.rail([0.127, 0.08, 0.052, 4], [0, 0, 0], [s * 0.8, -0.88, 1.6], 0.011, 7)
            return m
          },
          chest,
        )
      : undefined
    if (hook) hook.rotation.x = Math.PI / 2
    return { s, upper, shin, foot, sleeveTop, hand, hook, grip, line }
  })
  const edged = blade(w)
  const gun = device
    ? mount(device, () => carriedTool(device), chest)
    : mount(w, () => weapon(w), edged ? limbs[0].hand : chest)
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
  const move = (time: number, reply = Infinity, grant = false) => {
    const gait = person.stride * Math.PI
    const run = person.running
    const walk = clamp(person.speed / 1.15) * (1 - person.fall)
    const breath = Math.sin(time * 1.98 + person.post.variant * 1.8)
    const fall = smooth(person.fall)
    const footing = person.footing
    const brace = footing.brace * (1 - fall)
    const kneel = footing.drop * (1 - fall)
    const riding = !!visitor?.riding
    // The peer supplies only the climb state. Resolve the same moving
    // ladder locally and plant limbs using interpolated body height.
    const ladder = visitor?.climbing && !fall ? works.ladder(person) : undefined
    const weight = ladder ? gripWeight(ladder, person.y + 0.025) : 0
    const climbing = ladder && weight > 0.04
    const level = ladder ? person.y + 0.025 - ladder.bottom : 0
    const jab = visitor?.punch !== undefined && !fall && !brace ? punchPose(visitor.punch) : undefined
    const crouch = (riding ? 0.42 : (visitor?.crouch ?? 0)) * (1 - fall) * (1 - kneel)
    const tip = footing.pitch * (1 - fall) + crouch * 0.535
    const roll = footing.roll * (1 - fall)
    const heave = (0.016 + 0.026 * run) * walk * Math.cos((gait - 0.54) * 2)
    const scale = person.scale
    const height =
      hip -
      crouch * 0.427 +
      0.004 * breath -
      0.026 * walk -
      heave -
      0.766 * fall -
      footing.sink * (1 - fall)
    chest.position.set(person.x, person.y + height * scale, person.z)
    const lean = (0.057 + 0.124 * run) * walk
    chest.rotation.set(
      0.012 * breath + lean - 1.49 * fall + tip,
      ladder ? ladderYaw(ladder) : person.yaw + 0.057 * walk * Math.cos(gait),
      0.029 * walk * Math.sin(gait) + 0.16 * fall + roll,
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
    // A small beat as they acknowledge a thought, then a longer nod
    // when a lesson or pledge is granted. Only the free arm gestures.
    const beat = reply < 1.85 ? smooth(clamp(reply / 0.36)) * smooth(clamp((1.85 - reply) / 0.84)) : 0
    if (beat) {
      headMesh.rotation.x += beat * ((grant ? 0.129 : 0.064) * Math.sin(6.4 * reply - 0.73) + 0.022)
      headMesh.rotation.z += beat * (grant ? 0.029 : -0.071)
      headMesh.rotation.y += beat * 0.063 * Math.sin(3.2 * reply + v)
      chest.rotation.x += 0.03 * beat
    }
    // Once prone, align the whole figure with the slope under the
    // shoulders and heels. The normal points out of the sand, even if
    // the body fell across a dune instead of along its steepest slope.
    if (fall > 0) {
      const { x, z } = person
      const r = 0.55 * scale
      const dx = works.floor(x - r, z) - works.floor(x + r, z)
      const dz = works.floor(x, z - r) - works.floor(x, z + r)
      reachPoint.set(clamp(dx, -2 * r, 2 * r) * fall, 2 * r, clamp(dz, -2 * r, 2 * r) * fall).normalize()
      Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, reachPoint, rot)
      Quaternion.FromEulerVectorToRef(chest.rotation, upperRest)
      rot.multiplyToRef(upperRest, (chest.rotationQuaternion ??= Quaternion.Identity()))
    } else chest.rotationQuaternion = null
    const aim = person.aiming
    if (!edged) {
      gun.scaling.setAll(w === 'maula' ? 1 : 0.816)
      const pistol = w === 'maula'
      // The two armed negotiators keep their pistols low until provoked.
      const rest = pistol && portrait ? 1 - aim : 0
      const yaw = (pistol ? 0.23 : 0.81) * (1 - aim) + 0.046 * aim - 0.4 * rest
      const pitch =
        (pistol ? 0.45 : 0.275) * (1 - aim) + aim * person.pitch + 0.015 * breath + 0.875 * rest
      gun.position.set(
        -0.138 - 0.123 * rest,
        0.288 + 0.147 * aim + 0.008 * walk * Math.cos(gait) - 0.219 * rest,
        0.246 + 0.047 * aim - 0.084 * rest,
      )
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
    for (const { s, upper, shin, foot, sleeveTop, hand, hook, grip, line } of limbs) {
      const phase = gait + (s === 1 ? 0 : Math.PI)
      const f = (phase / Math.PI) % 2
      const t = clamp((f - support) / (2 - support))
      const push = (2 - support) * length * t * (1 - t) * (1 - 2 * t)
      const travel =
        f < support ? 0.34 - length * f : 0.68 * smooth(t) - 0.34 - push / (1 + 10 * t * (1 - t))
      const step = climbing ? climbContact(level, 0.57, -s) : undefined
      const forward = mix(
        travel * walk + 0.067 * s * (1 - walk),
        step ? (step.z - 0.064) / chest.scaling.z : 0,
        weight,
      )
      const rise =
        walk * (0.11 + 0.147 * run) * Math.sin(t * Math.PI) ** 2 * (1 + 0.63 * Math.cos(t * Math.PI))
      const x = person.x + scale * (forward * Math.sin(yaw) + s * 0.137 * Math.cos(yaw))
      const z = person.z + scale * (forward * Math.cos(yaw) - s * 0.137 * Math.sin(yaw))
      const under = step
        ? person.y + weight * (0.055 + step.y)
        : riding || visitor?.airborne
          ? person.y + (visitor?.airborne && !ladder ? 0.12 + 0.07 * s : 0)
          : works.floor(x, z) - 0.03
      const drop = clamp(
        (chest.position.y - under) / scale - 0.088 - rise,
        step ? 0.18 : 0.54 - crouch * 0.24,
        0.881,
      )
      const span = clamp(Math.hypot(forward, drop), 0.18, thigh + calf - 0.0002)
      const bend = Math.acos(
        clamp((span * span - thigh * thigh - calf * calf) / (2 * thigh * calf), -1, 1),
      )
      const swing = -Math.atan2(forward, drop) - bend * 0.5
      upper.rotation.x = (swing - lean) * (1 - fall) - fall * (s === 1 ? 0.275 : 0.105)
      upper.rotation.z = s * 0.052
      shin.rotation.x = bend * (1 - fall) + fall * (s === 1 ? 0.46 : 0.08)
      foot.rotation.x = mix(-swing - bend + rise * 1.88, -0.24, fall)
      if (kneel) {
        const knee = 0.515 + 0.119 * s * footing.side
        upper.rotation.x = mix(upper.rotation.x - tip, -tip - knee, kneel)
        upper.rotation.z += kneel * (s * 0.226 - roll)
        shin.rotation.x = mix(shin.rotation.x, 1.7 + knee - Math.atan(footing.grade), kneel)
        foot.rotation.x = mix(foot.rotation.x, -0.3, kneel)
      } else upper.rotation.x -= tip
      if (hook && grip && line) {
        hook.setEnabled(!climbing && !jab && !riding && fall < 0.18)
        grip.setEnabled(!climbing && !jab && fall < 0.18)
        line.setEnabled(riding)
      }
      if (climbing) {
        const rung = climbContact(level, 1.69, s)
        reachPoint.set(
          (s * 0.235) / chest.scaling.x,
          mix(-0.12, (rung.y + 0.056) / scale - height, weight),
          mix(0.061, (rung.z + 0.068) / chest.scaling.z, weight),
        )
        grasp(sleeveTop, hand, reachPoint, s)
      } else if (riding && line) {
        upper.rotation.z = s * 0.19
        reachPoint.set(s * 0.241, 0.237 + 0.035 * Math.sin(time * 3.1 + s), 0.488)
        grasp(sleeveTop, hand, reachPoint, s)
        line.position.copyFrom(reachPoint)
      } else if (jab) {
        if (s === 1) {
          const reach = jab.z - 0.045
          reachPoint.set(
            jab.x,
            0.57 + jab.y - Math.sin(person.pitch) * reach,
            Math.cos(person.pitch) * reach,
          )
        } else reachPoint.set(-0.17, 0.42, 0.28)
        grasp(sleeveTop, hand, reachPoint, s)
      } else if (!edged && !person.disarmed && fall < 0.18 && (s === -1 || w !== 'maula')) {
        grasp(sleeveTop, hand, s === -1 ? gun.position : foregrip, s)
      } else {
        sleeveTop.rotationQuaternion = hand.rotationQuaternion = null
        sleeveTop.rotation.set(
          0.158 -
            crouch * 0.52 -
            (visitor?.hooks ? 0.58 : 0) +
            Math.cos(phase) * walk * (0.32 + run * 0.38),
          0,
          (0.132 + crouch * 0.193 + fall * 0.68 + person.hurt * 0.56) * s,
        )
        hand.rotation.set(-0.255 - walk * 0.27 - run * 0.54, 0, 0)
        if (s === 1 && beat && (edged || w === 'maula')) {
          const lift = beat * (grant ? 1.17 : 0.76)
          sleeveTop.rotation.x -= lift * 0.53
          sleeveTop.rotation.z += lift * 0.15
          hand.rotation.x -= lift * (1.07 + 0.11 * Math.sin(7.7 * reply))
          hand.rotation.y -= lift * 0.65
        }
      }
      if (!climbing && edged && !person.disarmed && s === -1) {
        const cut = Math.sin(person.strike * Math.PI)
        // Carry the blade high on approach, then cut across the body.
        sleeveTop.rotation.x -= aim * (visitor ? 1.08 : 0.66) + 1.24 * cut
        sleeveTop.rotation.z += cut * (1.05 - 2.1 * person.strike)
        hand.rotation.x -= aim * (visitor ? 0.83 : 0.68) - cut * 0.41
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
    gun.setEnabled(!climbing && !person.disarmed && fall < 0.18)
    if (edged) {
      gun.position.set(0, -reach, 0.029)
      gun.rotation.set(1.93 - 1.93 * brace, -0.05 - 0.65 * brace, -0.18)
    }
  }
  return { parts, move, held: person.held, far: false, dispose: () => chest.dispose(false, false) }
}
