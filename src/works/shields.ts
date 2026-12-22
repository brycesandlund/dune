import { Ray } from '@babylonjs/core/Culling/ray.core'
import { Matrix, Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector'
import { Constants } from '@babylonjs/core/Engines/constants'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture'
import type { Scene } from '@babylonjs/core/scene'
import type { Camera } from '@babylonjs/core/Cameras/camera'
import type { Battle, ShieldContact } from '../combat.ts'
import type { Person } from '../people/patrol.ts'
import type { Flight } from '../flight.ts'
import { clamp, smooth } from '../geography.ts'
import type { hangar } from './wings.ts'
import { Model, iron, tau, type V } from './model.ts'
import vertexSource from '../shaders/shield.vert.glsl?raw'
import fragmentSource from '../shaders/shield.glsl?raw'
import beltPixel from '../shaders/belt.glsl?raw'

type Patrol = ReturnType<typeof hangar>['patrol']

// Continuous sections with extra samples near the ends. Close the
// surface around the gearbox, cockpit, skids and tail of the interceptor.
function membrane(span = 0, side = 1) {
  const model = new Model()
  const rings: V[][] = []
  const n = span ? 24 : 54
  for (let i = 0; i <= n; i++) {
    const v = (i / n - 0.5) * (Math.PI - 0.001)
    const t = (Math.sin(v) + 1) * 0.5
    const r = Math.pow(Math.cos(v), span ? 0.34 : 0.41)
    const points: V[] = []
    const m = span ? 14 : 42
    for (let j = 0; j < m; j++) {
      const a = (tau * j) / m
      const u = r * Math.cos(a),
        w = r * Math.sin(a)
      if (span) {
        // Follow the washout and camber of the blade all the way to the tip.
        const chord = 0.998 + 0.274 * Math.sin(t * Math.PI) - 0.245 * t * t
        const y = 0.052 + 0.074 * Math.sin(t * Math.PI) + side * w * 0.121 * t
        points.push([
          side * ((span + 0.85) * t - 0.56),
          y + 0.345 * u,
          -1.672 * t * t + side * w * chord,
        ])
      } else {
        const z = -17.02 + t * 21.57
        const body = smooth(clamp((z + 13) / 5))
        const fin = Math.exp(-(((z + 15.15) / 2.09) ** 2))
        const nose = smooth(clamp((z - 0.78) / 1.74))
        const width = 1.56 + body * 2.17 + 3.56 * fin + 0.416 * nose
        const height = 1.38 + body * 1.67 + 1.38 * fin
        // Carry the lower corners around the skids. Lift the top of
        // the field over the antenna and the splayed tailplanes.
        const keel = body * smooth(clamp((-w - 0.17) * 1.82))
        const mast = Math.exp(-(((z + 5.83) / 1.56) ** 2)) * Math.max(0, w)
        points.push([
          u * width * (1 + 0.26 * w * w),
          2.38 + 1.16 * fin + w * height - 0.58 * keel + 0.57 * mast,
          z,
        ])
      }
    }
    rings.push(points)
  }
  model.join(iron, rings, true)
  return model
}

function personal(scene: Scene, grain: BaseTexture) {
  const mat = new ShaderMaterial(
    'personal shield',
    scene,
    {
      vertexSource: `precision highp float;
    attribute vec3 position;
    varying vec2 centre;
    void main(){centre=position.xy;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentSource: beltPixel,
    },
    {
      attributes: ['position'],
      uniforms: ['view', 'charge', 'impact', 'aspect', 'clockTime', 'motion'],
      samplers: ['grain'],
      needAlphaBlending: true,
    },
  )
  mat.backFaceCulling = false
  mat.disableDepthWrite = true
  mat.depthFunction = Constants.ALWAYS
  mat.setTexture('grain', grain)
  const model = new Model()
  model.face(iron, [-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0])
  const mesh = model.mesh(scene, mat, 'belt field')
  mesh.alwaysSelectAsActiveMesh = true
  mesh.alphaIndex = 9900
  mesh.setEnabled(false)
  return { mat, mesh }
}

function film(scene: Scene, grain: BaseTexture, name: string) {
  const material = new ShaderMaterial(
    name,
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ['position', 'normal'],
      uniforms: [
        'world',
        'worldViewProjection',
        'eye',
        'toBody',
        'sun',
        'sandstorm',
        'hitA',
        'hitB',
        'activeField',
      ],
      samplers: ['grain'],
      needAlphaBlending: true,
    },
  )
  material.setTexture('grain', grain)
  material.backFaceCulling = false
  material.disableDepthWrite = true
  return material
}

// An oblong skin just clear of the robe, arms and head, with a little
// more room in front of the chest for the weapon. Reuse a bounded set of
// these meshes across all travellers who activate a belt.
function wearable(scene: Scene, grain: BaseTexture) {
  const mat = film(scene, grain, 'traveller shield')
  const model = new Model()
  const rings: V[][] = []
  for (let i = 0; i <= 24; i++) {
    const angle = (i / 24 - 0.5) * (Math.PI - 0.001)
    const height = (1 + Math.sin(angle)) / 2
    const r = Math.cos(angle) ** 0.68
    const shoulder = Math.exp(-(((height - 0.72) / 0.21) ** 2))
    const ring: V[] = []
    for (let j = 0; j < 28; j++) {
      const a = (tau * j) / 28
      ring.push([
        Math.cos(a) * r * (0.445 + 0.147 * shoulder),
        height * 2.12 - 0.12,
        Math.sin(a) * r * (0.505 + 0.112 * shoulder) + 0.076 * shoulder,
      ])
    }
    rings.push(ring)
  }
  model.join(iron, rings, true)
  const mesh = model.mesh(scene, mat, 'charged belt')
  mat.setVector4('hitB', new Vector4(0, 0, 0, -1))
  return { mesh, mat, body: Matrix.Identity(), impact: new Vector4() }
}

export function shields(scene: Scene, grain: BaseTexture, patrol: Patrol, flight: Flight) {
  const material = film(scene, grain, 'interceptor shield')
  const suits: ReturnType<typeof wearable>[] = []
  const wearers = new Map<string, { x: number; y: number; z: number; age: number }>()
  function travellers(people: Map<string, Person>, eye: Vector3, sun: Vector3, storm: Vector4) {
    let used = 0
    for (const [id, p] of people) {
      const who = p.traveller
      if (!who) continue
      const hit = wearers.get(id)
      if ((!who.shield && !hit) || Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) > 185) continue
      const { mat, mesh, body, impact } = (suits[used] ??= wearable(scene, grain))
      used++
      mesh.setEnabled(true)
      mesh.position.set(p.x, p.y, p.z)
      mesh.rotation.y = p.yaw
      mesh.scaling.set(p.scale, p.scale * (1 - 0.325 * who.crouch), p.scale)
      // Express world-space directions in the same units as an aircraft
      // field so both deflection waves cross their shell at a readable pace.
      const scale = 6.4
      body.setRowFromFloats(0, scale, 0, 0, 0)
      body.setRowFromFloats(1, 0, scale, 0, 0)
      body.setRowFromFloats(2, 0, 0, scale, 0)
      body.setTranslationFromFloats(-p.x * scale, -p.y * scale, -p.z * scale)
      if (hit) impact.set(hit.x * 3.4, mesh.scaling.y * 8.3 + hit.y * 3.4, hit.z * 3.4, hit.age)
      else impact.set(0, 0, 0, -1)
      mat.setMatrix('toBody', body)
      mat.setVector4('hitA', impact)
      mat.setFloat('activeField', who.shield ? 1 : 0)
      mat.setVector4('sandstorm', storm)
      mat.setVector3('eye', eye)
      mat.setVector3('sun', sun)
    }
    for (let i = used; i < suits.length; i++) suits[i].mesh.setEnabled(false)
  }
  const hull = membrane().mesh(scene, material, 'armoured field')
  const skin = [hull]
  hull.parent = patrol.root
  for (const { mesh, s, length } of patrol.foils) {
    const foil = membrane(length, s).mesh(scene, material, 'foil field')
    foil.parent = mesh
    skin.push(foil)
  }
  // Only projectiles test the film. Use the same triangles the player
  // aimed at so gaps between beating wings remain genuine misses.
  const ray = new Ray(Vector3.Zero(), Vector3.Zero())
  const inverse = Matrix.Identity()
  flight.hull.fieldTrace = (origin, direction, range) => {
    const s = flight.sentry
    if (!s.live || Math.hypot(s.x - origin.x, s.y - origin.y, s.z - origin.z) > range + 19) return
    ray.origin.copyFromFloats(origin.x, origin.y, origin.z)
    ray.direction.copyFromFloats(direction.x, direction.y, direction.z)
    ray.length = range
    let point: Vector3 | undefined
    let part = 0
    for (let i = 0; i < skin.length; i++) {
      const hit = ray.intersectsMesh(skin[i])
      if (hit.hit && hit.pickedPoint && hit.distance < ray.length) {
        ray.length = hit.distance
        point = hit.pickedPoint
        part = i
      }
    }
    if (!point) return
    skin[part].getWorldMatrix().invertToRef(inverse)
    const local = Vector3.TransformCoordinates(point, inverse)
    return { range: ray.length, contact: { part, local } }
  }
  // Neither shell casts a shadow. Depth testing against the machine,
  // terrain and pilot's weapon is left on for the distant shell.
  const belt = personal(scene, grain)
  const hits = [new Vector4(), new Vector4()]
  const anchors: ShieldContact[] = []
  const impact = new Vector4()
  const beltLight = Vector4.Zero()
  const airLight = Vector4.Zero()
  const contact = Vector3.Zero()
  const bodyPoint = Vector3.Zero()
  let power = 0
  function update(
    battle: Battle,
    camera: Camera,
    dt: number,
    time: number,
    motion: number,
    onFoot: boolean,
  ) {
    const { flashes, j } = battle
    wearers.clear()
    impact.set(0, 0, 1, -1)
    for (const hit of hits) hit.set(0, 0, 0, -1)
    anchors.length = 0
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i],
        field = f.field
      if (!field) continue
      const age = f.duration - f.remaining
      if ('direction' in field) {
        const d = field.direction
        if (field.holder) {
          if (!wearers.has(field.holder)) wearers.set(field.holder, { ...d, age })
        } else if (impact.w < 0) impact.set(d.x, d.y, d.z, age)
      } else if (field.hull === flight.hull.id && field.contact && anchors.length < hits.length) {
        hits[anchors.length].w = age + Number(field.pierced)
        anchors.push(field.contact)
      }
    }
    power = clamp(power + dt * (j.shield ? 1.34 : -2.02))
    belt.mesh.setEnabled(onFoot && (power > 0 || impact.w >= 0))
    // A short pulse on the glove, sleeve and barrel grounds the field
    // in the player's space. It leaves only a faint edge once charged.
    const arc = impact.w < 0 ? 0 : 0.52 * Math.exp(-impact.w * 7.2)
    const bloom = (0.15 * Math.sin(Math.PI * power) ** 2 + arc) * (0.56 + 0.44 * motion)
    beltLight.set(impact.x, impact.y, impact.z, onFoot ? 0.023 * power + bloom : 0)
    if (belt.mesh.isEnabled()) {
      belt.mat.setFloat('charge', power)
      belt.mat.setVector4('impact', impact)
      belt.mat.setFloat('clockTime', time)
      belt.mat.setFloat('aspect', camera.getEngine().getAspectRatio(camera))
      belt.mat.setFloat('motion', motion)
    }
  }
  // Called after the aircraft has moved for this frame, including on
  // diagnostic flyovers. The two travelling hits are independent.
  function pose(hasBody: boolean) {
    if (!hasBody) {
      // The relay and free camera have no personal shield.
      belt.mesh.setEnabled(false)
      beltLight.w = 0
    }
    airLight.w = 0
    const live = flight.sentry.live && !!flight.hull.shield
    const visible = live || hits[0].w >= 0
    for (const m of skin) m.setEnabled(visible)
    if (!visible) return
    const frame = patrol.root.computeWorldMatrix(true)
    frame.invertToRef(inverse)
    // Anchor each wave to the struck surface, including the foils.
    // Both waves cross the other parts in the same body space.
    for (let i = 0; i < anchors.length; i++) {
      const { part, local } = anchors[i]
      const m = part ? skin[part].computeWorldMatrix(true) : frame
      Vector3.TransformCoordinatesFromFloatsToRef(local.x, local.y, local.z, m, contact)
      Vector3.TransformCoordinatesToRef(contact, inverse, bodyPoint)
      const age = hits[i].w
      hits[i].set(bodyPoint.x, bodyPoint.y, bodyPoint.z, age)
      if (i === 0) {
        const pierced = age >= 1
        const pulse = Math.exp(-6.5 * (age - Number(pierced)))
        airLight.set(contact.x, contact.y, contact.z, pulse * (pierced ? -1.24 : 0.88))
      }
    }
    material.setVector4('hitA', hits[0])
    material.setVector4('hitB', hits[1])
    material.setMatrix('toBody', inverse)
    material.setFloat('activeField', Number(live))
  }
  return { update, material, pose, beltLight, airLight, travellers }
}
