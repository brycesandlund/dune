import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Camera } from '@babylonjs/core/Cameras/camera'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { Quaternion, Vector2, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Model, sides, iron, rubber, steel, shade, type Paint } from '../works/model.ts'
import { body, sleeve, leg, shoe, hip, neck, shoulder, arm, reach, thigh, calf } from '../people/kit.ts'
import { face } from '../people/faces.ts'
import { drape } from '../people/cloth.ts'
import { weapon } from '../works/arms.ts'
import { bladeSleeve, wielded } from '../works/effects.ts'
import { bladePose } from '../melee.ts'
import { clamp, mix, smooth } from '../geography.ts'
import { blackSun } from './terraces.ts'
import { period, windup, type Trial } from './duel.ts'

function convict(i: number) {
  const m = new Model()
  const skin: Paint = [0.32, 0.24, 0.23]
  drape(
    m,
    skin,
    [
      [-0.13, 0.077, 0.071],
      [0.059, 0.067, 0.075],
    ],
    0.02,
  )
  face(m, [1, 0, 3][i], false)
  for (let k = 0; k < m.colors.length; k += 4) {
    if (m.colors[k + 3] === 7) for (let j = 0; j < 3; j++) m.colors[k + j] *= 1.81
  }
  for (const s of sides) {
    m.oval(skin, s * 0.08, 0.117, -0.005, 0.016, 0.032, 0.018)
    m.rail(rubber, [s * 0.012, 0.155, 0.099], [s * 0.059, 0.157, 0.078], 0.006, 7, 0.003)
    if (i === 2) m.rail(iron, [s * 0.03, 0.19, 0.095], [s * 0.056, 0.204, 0.069], 0.002)
  }
  m.oval(shade(skin, 0.58), 0, 0.067, 0.1, 0.026, 0.004, 0.008)
  // Iron slave collar with a distinct set of notches for each entrant.
  m.post(rubber, 0, -0.035, 0, 0.092, 0.072, 16)
  for (const s of sides) m.post(steel, 0, -0.035 + s * 0.035, 0, 0.093, 0.006, 16)
  for (let n = 0; n <= i; n++)
    m.box([1, 1, 1], 0.012 * (n - i * 0.5), -0.001, 0.093, 0.005, 0.033, 0.003)
  if (i === 1)
    drape(
      m,
      iron,
      [
        [0.161, 0.088, 0.106],
        [0.179, 0.088, 0.108],
        [0.188, 0.087, 0.105],
      ],
      0.017,
    )
  return m
}
function edge(twoHanded = false) {
  const m = twoHanded ? wielded('sword', true) : weapon('sword')
  for (let k = 0; k < m.colors.length; k += 4) {
    if (m.positions[(k * 3) / 4 + 1] > 0.107) {
      m.colors[k] = m.colors[k + 1] = m.colors[k + 2] = 0.8
      m.colors[k + 3] = 2
    }
  }
  return m
}
export function fighter(scene: Scene, shader: ShaderMaterial, i: number, standIn = false) {
  function part(m: Model, base?: Mesh, x = 0, y = 0, z = 0) {
    const mesh = m.mesh(scene, shader, 'duellist')
    if (base) mesh.parent = base
    mesh.position.set(x, y, z)
    return mesh
  }
  const torso = body(true, i)
  const stripe: Paint = [0.68, 0.63, 0.56]
  for (let n = 0; n <= i; n++)
    torso.box(stripe, 0.114 - 0.017 * n, 0.398, 0.126, 0.009, 0.069, 0.012, 0.003)
  const root = part(torso)
  const scale = [0.974, 1.015, 1.05][i]
  root.scaling.setAll(scale)
  root.setEnabled(false)
  const head = part(convict(i), root, 0, neck, 0.018)
  const limbs = sides.map((s) => {
    const upper = part(leg(true, true, s, i), root, 0.1 * s)
    const shin = part(leg(true, false, s, i), upper, 0, -thigh)
    const boot = part(shoe(true), shin, 0, -calf)
    const deltoid = part(sleeve(true, false, s, i), root, 0.225 * s, shoulder)
    const forearm = part(sleeve(true, true, s, i), deltoid, 0, -arm)
    return { s, upper, shin, boot, deltoid, forearm }
  })
  const knife = part(edge(), root)
  // Two-link solve keeps the sword firmly in the palm through the lunge.
  const down = new Vector3(0, -1, 0),
    axis = Vector3.Zero(),
    hand = Vector3.Zero(),
    bend = Vector3.Zero(),
    fore = Vector3.Zero(),
    q = Quaternion.Identity()
  function grip(x: number, y: number, z: number) {
    const { deltoid: a, forearm: b } = limbs[1]
    hand.set(x, y, z).subtractToRef(a.position, axis)
    const d = clamp(axis.length(), 0.05, arm + reach - 0.0009)
    axis.normalize()
    bend.set(0.62, -1, -0.45)
    bend.subtractInPlace(axis.scale(Vector3.Dot(bend, axis))).normalize()
    const u = (d * d + arm * arm - reach * reach) / (2 * d)
    bend.scaleInPlace(Math.sqrt(Math.max(0, arm * arm - u * u))).addInPlace(axis.scale(u))
    axis.scaleInPlace(d).subtractToRef(bend, fore)
    knife.position.copyFrom(a.position).addInPlace(axis)
    const r = (a.rotationQuaternion ??= Quaternion.Identity())
    Quaternion.FromUnitVectorsToRef(down, bend.normalize(), r)
    Quaternion.FromUnitVectorsToRef(down, fore.normalize(), q)
    r.conjugate().multiplyToRef(q, (b.rotationQuaternion ??= Quaternion.Identity()))
  }
  // Project actual joint positions onto the sand. The shader joins the
  // projected points and softens the shadow as it leaves the feet.
  const cast = new Array<number>(32).fill(0)
  let settledAt: number | undefined
  const point = Vector3.Zero()
  function project(slot: number, mesh: Mesh, y = 0, z = 0) {
    Vector3.TransformCoordinatesFromFloatsToRef(0, y, z, mesh.computeWorldMatrix(true), point)
    cast[slot * 2] = point.x - (point.y * blackSun.x) / blackSun.y
    cast[slot * 2 + 1] = point.z - (point.y * blackSun.z) / blackSun.y
  }
  return (m: Trial) => {
    const fallenAt = standIn ? (m.stage === 'dead' ? m.since : undefined) : m.fallen[i]?.at
    const visible = fallenAt !== undefined || (standIn ? m.stage === 'entry' : i === m.round)
    root.setEnabled(visible)
    if (!visible) return
    const f = m.foe
    const time = m.age,
      daze = standIn || i === 2 ? 0 : 1
    const fall = fallenAt === undefined ? 0 : smooth(clamp((time - fallenAt) / 0.79))
    // A body stays in the ring through the following bouts. Once it has
    // settled, reuse its pose and projected silhouette.
    if (fallenAt !== undefined && fall === 1) {
      if (settledAt === fallenAt) return cast
      settledAt = fallenAt
    }
    const wind = f.wind > 0 ? smooth(clamp(1 - f.wind / windup(m))) : 0
    const swing = f.swing > 0 ? clamp(1 - f.swing / 0.38) : 0
    const ready = (wind + (f.swing > 0 ? 1 - smooth(clamp(swing / 0.34)) : 0)) * (1 - fall)
    const strike = smooth(clamp(swing / 0.33)) * (1 - smooth(clamp((swing - 0.38) / 0.62))) * (1 - fall)
    const stagger = Math.max(f.parried / 1.17, f.hurt / 0.31) * (1 - fall)
    const block = (f.deflect / 0.27) * (1 - fall)
    const pace = clamp(f.speed * 0.31) * (1 - fall)
    const stride = Math.sin(f.stride) * pace
    const lean = daze * 0.18 + 0.092 * (1 - daze) + strike * 0.28 - 0.46 * stagger
    const tilt =
      daze * (0.102 * Math.sin(2.94 * time) + 0.052) + 0.063 * stride - 0.14 * ready + 0.16 * stagger
    const a = standIn ? m : (m.fallen[i] ?? f)
    const y =
      hip -
      0.044 -
      0.056 * stride * stride -
      0.05 * wind -
      0.13 * strike -
      0.031 * stagger +
      0.012 * Math.sin(time * 3)
    root.position.set(a.x, mix(y * scale, 0.139, fall), a.z)
    root.rotation.set(
      mix(lean, -1.59, fall),
      a.yaw + (0.25 * ready - 0.19 * strike) * (1 - fall),
      mix(tilt, i % 2 ? -0.24 : 0.21, fall),
    )
    head.rotation.set(
      mix(-lean * 0.86 + 0.142 * daze - 0.12 * ready, 0.04, fall),
      -0.13 * ready - 0.3 * fall,
      -0.65 * tilt * (1 - fall),
    )
    for (const { s, upper, shin, boot, deltoid, forearm } of limbs) {
      const step = s * stride
      const knee = 0.31 + 0.18 * pace + 0.44 * strike + 0.39 * Math.max(0, -step)
      const pitch = -knee * 0.5 + 0.53 * step - 0.16 * s - strike * 0.32 * s
      upper.rotation.set(
        mix(pitch - lean, 0.09 + 0.038 * i * s, fall),
        0,
        s * mix(0.127, 0.27 + 0.076 * i, fall),
      )
      shin.rotation.x = mix(knee, 0.034, fall)
      boot.rotation.x = mix(-pitch - knee, -0.54, fall)
      if (s === 1) continue
      deltoid.rotation.set(
        mix(-0.76 + 0.52 * step + 0.83 * strike + 0.5 * stagger, -0.2, fall),
        -0.31,
        -mix(0.36 + 0.7 * strike, 1.37, fall),
      )
      forearm.rotation.set(mix(-1.42 + 0.58 * daze + 0.71 * strike, 0.55, fall), 0, mix(0.43, 0.3, fall))
    }
    const thrust = f.thrust
    const whiff = thrust ? 0.22 : -0.38
    grip(
      mix(
        0.245 +
          ready * (thrust ? 0.099 : 0.52) +
          (whiff - 0.245) * strike -
          0.21 * block +
          0.38 * stagger,
        0.83,
        fall,
      ),
      mix(
        0.31 +
          0.105 * (1 - daze) -
          0.042 * stride +
          ready * (thrust ? -0.06 : 0.53) +
          0.14 * strike +
          0.19 * block,
        0.34,
        fall,
      ),
      mix(0.395 - 0.24 * ready + 0.25 * strike - 0.36 * stagger, 0.047, fall),
    )
    knife.rotation.set(
      mix(
        0.6 +
          0.48 * daze +
          ready * (thrust ? 0.74 : -1.29) +
          strike * (thrust ? 0.91 : 1.24) -
          block * 0.59 +
          stagger,
        -0.085,
        fall,
      ),
      mix(0.05 + 0.63 * ready - 0.83 * strike * (thrust ? 0.14 : 1), 0.112, fall),
      mix(
        0.39 - 1.1 * ready + 0.66 * block + 0.61 * strike * (thrust ? -0.55 : 1) - 0.86 * stagger,
        -1.03 + 0.22 * i,
        fall,
      ),
    )
    project(0, root)
    project(1, head, 0.139)
    for (const [k, limb] of limbs.entries()) {
      project(2 + 2 * k, limb.shin)
      project(3 + 2 * k, limb.boot)
      project(6 + 4 * k, limb.deltoid)
      project(7 + 4 * k, limb.forearm)
      project(8 + 4 * k, limb.forearm)
      project(9 + 4 * k, limb.forearm, -reach)
    }
    project(14, knife)
    project(15, knife, 0.974, 0.033)
    return cast
  }
}

export function arms(scene: Scene, shader: ShaderMaterial, camera: Camera) {
  const blade = edge(true).mesh(scene, shader, 'pit sword')
  const cuff = bladeSleeve(true).mesh(scene, shader, 'glove')
  blade.parent = cuff.parent = camera
  const sleeve = bladeSleeve(true).mesh(scene, shader, 'shield arm')
  sleeve.parent = camera
  const openHand = new Model()
  openHand.oval(rubber, 0, -0.047, -0.039, 0.057, 0.029, 0.081, 11)
  openHand.rail(iron, [0.046, -0.054, -0.046], [0.073, -0.018, 0.011], 0.015, 9, 0.013)
  for (let k = 0; k < 4; k++) {
    const x = (k - 1.5) * 0.027
    const reach = 0.109 - 0.007 * (k - 1) ** 2
    openHand.rail(rubber, [x, -0.048, -0.022], [x * 1.21, -0.039, reach - 0.03], 0.014, 9, 0.012)
    openHand.rail(iron, [x * 1.21, -0.039, reach - 0.03], [x * 1.27, -0.018, reach], 0.013, 9, 0.009)
  }
  const palm = openHand.mesh(scene, shader, 'throwing hand')
  palm.parent = camera
  const device = Vector2.Zero()
  const belt = new Model()
  belt.box(iron, 0, 0, 0, 0.16, 0.049, 0.105, 0.022)
  belt.box(rubber, 0, 0.025, 0, 0.125, 0.015, 0.085, 0.01)
  for (let i = -2; i <= 2; i++) belt.box(steel, i * 0.02, 0.034, 0, 0.008, 0.01, 0.071)
  for (const side of sides) {
    belt.box(steel, 0.077 * side, 0.004, 0, 0.014, 0.047, 0.078, 0.006)
    belt.box([1.6, 1.6, 1.6, 2], 0.063 * side, 0.021, -0.03, 0.012, 0.012, 0.038, 0.004)
  }
  const generator = belt.mesh(scene, shader, 'discarded field')
  return (m: Trial, entry: boolean) => {
    const d = m.dropped
    const cast = d ? m.age - d.at : -1
    generator.setEnabled(!!d)
    const throwing = !!d && cast < 0.67
    palm.setEnabled(throwing)
    sleeve.setEnabled(throwing)
    if (throwing) {
      const lift = smooth(clamp(cast / 0.208))
      const lower = smooth(clamp((cast - 0.21) / 0.45))
      palm.position.set(
        -0.311 + 0.111 * lift - 0.214 * lower,
        -0.428 + 0.369 * lift - 0.34 * lower,
        0.336 + 0.164 * lift - 0.191 * lower,
      )
      palm.rotation.set(0.37 - 0.49 * lift + 0.73 * lower, 0, 0.42 * (1 - lift) - 0.35 * lower)
      sleeve.position.set(-0.414, -0.45, 0.033)
      const axis = palm.position.subtract(sleeve.position).addInPlaceFromFloats(0, -0.052, -0.079)
      sleeve.scaling.z = axis.length()
      sleeve.rotation.set(-Math.asin(axis.y / sleeve.scaling.z), Math.atan2(axis.x, axis.z), 0)
    }
    if (d) {
      if (cast < 0.21) {
        generator.parent = palm
        generator.position.setAll(0)
        generator.rotation.setAll(0)
      } else {
        // Once free, the generator follows a world-space arc regardless
        // of where the player looks. Settle at rest after a single bounce.
        generator.parent = null
        const pitch = d.pitch,
          turn = d.yaw
        const h = 1.63 - 0.059 * Math.cos(pitch) - 0.5 * Math.sin(pitch)
        const vy = 1.96 - 1.15 * Math.sin(pitch)
        const land = (vy + Math.sqrt(vy * vy + 20 * (h - 0.032))) / 10
        const t = Math.min(cast - 0.21, land)
        const bounce = clamp((cast - 0.21 - land) / 0.24)
        const side = -0.2 - 1.24 * t - 0.13 * bounce
        const forward = -0.059 * Math.sin(pitch) + (0.5 + 1.43 * t) * Math.cos(pitch) + 0.092 * bounce
        generator.position.set(
          d.x + forward * Math.sin(turn) + side * Math.cos(turn),
          h + vy * t - 5 * t * t + 0.101 * Math.sin(bounce * Math.PI),
          d.z + forward * Math.cos(turn) - side * Math.sin(turn),
        )
        const u = t / land
        generator.rotation.set(
          (pitch - 0.12) * (1 - u),
          turn + u * 2.9 + bounce * 0.4,
          -Math.PI * 2 * u - 0.47 * Math.sin(bounce * Math.PI),
        )
      }
    }
    if (d && cast > 0.21)
      device.set(
        generator.position.x - (generator.position.y * blackSun.x) / blackSun.y,
        generator.position.z - (generator.position.y * blackSun.z) / blackSun.y,
      )
    else device.set(-5000, 0)
    shader.setVector2('device', device)
    blade.setEnabled(!entry)
    cuff.setEnabled(!entry)
    if (entry) return
    const move = bladePose(1 - clamp(m.swing / period(m)), m.stab, true)
    // Keep the resting point away from the opponent's face.
    const rest = 1 - Math.sin(clamp(m.swing / period(m)) * Math.PI) ** 2
    move.pitch -= 0.12 * rest
    move.roll -= 0.224 * rest
    const guard = smooth(clamp((0.76 - m.guard) / 0.1)) * smooth(clamp(m.guard / 0.24))
    const sway = 0.014 * Math.sin(m.phase) * clamp(Math.hypot(m.vx, m.vz) / 3)
    const lower =
      (m.stage === 'won' || m.stage === 'dead' ? smooth(clamp(m.age - m.since)) * 0.45 : 0) +
      m.hurt * 0.13 +
      0.015 * Math.sin(2.6 * m.age)
    const scale = clamp(camera.getEngine().getAspectRatio(camera), 0.54, 1)
    blade.position.set(
      mix(move.x, 0.21, guard) * scale + sway,
      mix(move.y, -0.126, guard) - lower,
      move.z,
    )
    blade.rotationQuaternion = Quaternion.RotationYawPitchRoll(
      0,
      mix(move.pitch, 0.79, guard),
      mix(move.roll, 0.89, guard),
    ).multiply(Quaternion.RotationAxis(Vector3.Up(), move.twist))
    const wrist = Vector3.TransformCoordinates(
      new Vector3(0.034, -0.02, -0.062),
      blade.computeWorldMatrix(true),
    )
    const point = Vector3.TransformCoordinates(wrist, camera.getViewMatrix())
    cuff.position.set((0.33 + move.x * 0.26) * scale, -0.415 - lower, 0.037)
    const axis = point.subtract(cuff.position)
    cuff.scaling.z = axis.length()
    cuff.rotation.set(-Math.asin(axis.y / cuff.scaling.z), Math.atan2(axis.x, axis.z), 0)
  }
}
