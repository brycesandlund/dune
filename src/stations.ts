import type { Works } from './works/scene.ts'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { CreateCylinderVertexData } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.pure'
import { groundRise } from './works/disturbance.ts'
import { stakeDistance, type Charge, type WormView } from './worm.ts'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Scene } from '@babylonjs/core/scene'
import type { Terrain } from './terrain.ts'
import { chamber } from './landmarks.ts'
import { mapped, type Journey } from './journey.ts'
import { supply, waterStores, type Stock } from './provisions.ts'
import { district, surveySpacing, type Equipment, type Instrument, type Site } from './sites.ts'

const pennants = {
  chronometer: [1, 0.68, 0.13],
  paracompass: [0.12, 0.73, 0.65],
  hydration: [0.17, 0.52, 1],
  scope: [0.92, 0.91, 0.85],
  thumper: [0.86, 0.09, 0.16],
}

// Desert survey post. All rigid parts and the woven wind vane share a
// single mesh. The case is half buried to seat it on uneven ground.
function post(
  scene: Scene,
  material: ShaderMaterial,
  spent: boolean,
  item?: Instrument,
  planted?: 'stake' | 'hammer',
  flasks = 0,
) {
  const positions: number[] = [],
    colors: number[] = [],
    normals: number[] = [],
    indices: number[] = []
  const flag = item ? pennants[item] : [0.84, 0.268, 0.09]
  const lamp = item ? flag.map((channel) => 0.25 + 0.75 * channel) : [1, 0.72, 0.29]
  const iron = [0.23, 0.205, 0.18],
    bronze = [0.64, 0.44, 0.22],
    canvas = [0.83, 0.73, 0.56],
    dark = [0.085, 0.078, 0.07]
  function part(shape: VertexData, x: number, y: number, z: number, tint: number[], kind = 0) {
    const offset = positions.length / 3,
      p = shape.positions!
    for (let i = 0; i < p.length; i += 3) {
      positions.push(x + p[i], y + p[i + 1], z + p[i + 2])
      colors.push(...tint, kind)
    }
    normals.push(...shape.normals!)
    for (const k of shape.indices!) indices.push(offset + k)
  }
  function box(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    tint: number[],
    kind = 0,
  ) {
    part(VertexData.CreateBox({ width, height, depth }), x, y, z, tint, kind)
  }
  function build(name: string) {
    const mesh = new Mesh(name, scene)
    const data = new VertexData()
    Object.assign(data, { positions, normals, colors, indices })
    data.applyToMesh(mesh)
    mesh.material = material
    return mesh
  }
  if (planted) {
    // Each stake has its own beat, shared by the falling weight and audio.
    function ring(y: number, height: number, diameter: number, tint: number[], kind = 0) {
      part(CreateCylinderVertexData({ height, diameter, tessellation: 24 }), 0, y, 0, tint, kind)
    }
    if (planted === 'hammer') {
      ring(0.645, 0.11, 0.208, iron)
      ring(0.6, 0.025, 0.212, dark)
      ring(0.681, 0.022, 0.212, bronze)
      return build('thumper piston')
    }
    ring(0.06, 0.82, 0.113, iron)
    ring(0.145, 0.18, 0.18, dark)
    ring(0.28, 0.16, 0.136, bronze)
    for (let i = 0; i < 6; i++) ring(0.22 + 0.022 * i, 0.009, 0.157, iron)
    ring(0.39, 0.05, 0.17, flag)
    ring(0.453, 0.043, 0.19, bronze)
    ring(0.637, 0.39, 0.052, bronze)
    ring(0.82, 0.046, 0.09, dark)
    ring(0.848, 0.016, 0.054, lamp, 1)
    return build('thumper')
  }
  // Brass dial with a recessed face. Its hands, compass needle and
  // graduations are small raised pieces on the instrument panel.
  function hand(
    angle: number,
    length: number,
    width: number,
    color: number[],
    depth: number,
    start = 0,
  ) {
    const shape = VertexData.CreateBox({ width, height: length, depth: 0.003 })
    const p = shape.positions!
    const normal = shape.normals!
    const c = Math.cos(angle),
      s = Math.sin(angle)
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i],
        y = p[i + 1] + start
      p[i] = c * x + s * y
      p[i + 1] = c * y - s * x
      const nx = normal[i],
        ny = normal[i + 1]
      normal[i] = c * nx + s * ny
      normal[i + 1] = c * ny - s * nx
    }
    part(shape, 0, 1.045, depth, color)
  }
  // Octagonal mast, brass compression fittings and beacon.
  function cylinder(y: number, height: number, diameter: number, col: number[], kind = 0) {
    const count = 12
    for (let i = 0; i <= count; i++) {
      const angle = (i * Math.PI * 2) / count
      const dx = Math.cos(angle),
        dz = Math.sin(angle)
      const k = positions.length / 3
      for (const dy of [-0.5, 0.5]) {
        positions.push((dx * diameter) / 2, y + dy * height, 0.05 + (dz * diameter) / 2)
        colors.push(...col, kind)
        normals.push(dx, 0, dz)
      }
      if (i < count) indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  }
  // A depleted post retracts into the case. Never leave an empty marker
  // standing over a duplicate instrument or another player's pickup.
  if (!spent) {
    cylinder(0.48, 2.5, 0.106, iron)
    cylinder(2, 0.99, 0.061, bronze)
    cylinder(2.55, 0.29, 0.038, dark)
    for (const y of [0.64, 0.69, 1.48, 1.56, 1.68, 2.03, 2.36])
      cylinder(y, 0.042, y < 1.7 ? 0.146 : 0.09, bronze)
    cylinder(1.61, 0.074, 0.133, lamp, 1)
    box(0, 1.02, -0.06, 0.285, 0.39, 0.16, iron)
    box(0, 1.02, -0.145, 0.252, 0.349, 0.02, bronze)
    box(0, 1.045, -0.162, 0.207, 0.193, 0.015, dark)
    if (item === 'thumper' || item === 'scope') {
      // A folded instrument in a pair of clips above the case.
      function barrel(x: number, length: number, diameter: number, tint: number[]) {
        const shape = CreateCylinderVertexData({ height: length, diameter, tessellation: 20 })
        for (const data of [shape.positions!, shape.normals!]) {
          for (let i = 0; i < data.length; i += 3) {
            const y = data[i + 1]
            data[i + 1] = -data[i]
            data[i] = y
          }
        }
        part(shape, x, 0.702, -0.24, tint)
      }
      for (const side of [-1, 1]) {
        box(0.14 * side, 0.61, -0.24, 0.051, 0.11, 0.124, iron)
        barrel(0.14 * side, 0.06, 0.132, bronze)
      }
      barrel(0, 0.44, 0.096, dark)
      if (item === 'scope') {
        barrel(0.215, 0.083, 0.128, iron)
        barrel(-0.237, 0.116, 0.158, iron)
        barrel(-0.297, 0.014, 0.164, bronze)
        barrel(-0.305, 0.004, 0.136, [0.09, 0.23, 0.28])
        barrel(0.02, 0.11, 0.114, canvas)
      } else {
        barrel(-0.042, 0.15, 0.07, bronze)
        barrel(0.022, 0.088, 0.138, iron)
        barrel(0.04, 0.024, 0.14, flag)
        barrel(-0.23, 0.12, 0.154, iron)
        for (let i = 0; i < 5; i++) barrel(-0.28 + i * 0.02, 0.009, 0.16, bronze)
      }
      for (let i = 0; i < 5; i++)
        box((i - 2) * 0.036, 1.048, -0.175, 0.02, 0.069, 0.014, i === 2 ? lamp : bronze, i === 2 ? 1 : 0)
    } else if (item && item !== 'hydration') {
      const compass = item === 'paracompass'
      for (let i = 0; i < 24; i++) {
        const major = i % (compass ? 6 : 2) === 0
        hand(
          (i * Math.PI) / 12,
          major ? 0.018 : 0.008,
          major ? 0.006 : 0.003,
          major ? canvas : bronze,
          -0.172,
          0.077,
        )
      }
      hand(compass ? -0.54 : 0.95, 0.064, 0.009, lamp, -0.174, 0.03)
      hand(compass ? Math.PI - 0.54 : -1.3, 0.046, 0.009, canvas, -0.178, 0.021)
      box(0, 1.045, -0.18, 0.014, 0.014, 0.009, bronze)
    } else {
      for (let i = 0; i < 6; i++)
        box(
          -0.077 + i * 0.03,
          1.035,
          -0.171,
          0.014,
          0.065 + i * 0.01,
          0.005,
          item ? lamp : canvas,
          item ? 1 : 0,
        )
    }
    for (const x of [-0.08, 0, 0.08]) box(x, 0.907, -0.167, 0.041, 0.022, 0.016, dark)
  }
  box(0, 0.062, -0.19, 0.86, 0.74, 0.46, iron)
  box(0, 0.449, -0.19, 0.9, 0.069, 0.495, dark)
  box(0, 0.514, -0.19, 0.88, 0.088, 0.48, spent ? dark : item ? flag : canvas)
  for (const x of [-0.28, 0.28]) {
    box(x, 0.244, -0.19, 0.061, 0.64, 0.494, dark)
    box(x, 0.407, -0.446, 0.086, 0.105, 0.035, bronze)
    box(x, 0.408, -0.466, 0.043, 0.068, 0.016, iron)
  }
  for (let i = 0; i < 7; i++) box(0, 0.19 + 0.026 * i, -0.425, 0.25, 0.012, 0.013, dark)
  for (const side of [-1, 1]) {
    box(side * 0.433, 0.328, -0.19, 0.038, 0.076, 0.21, bronze)
    box(side * 0.43, 0.071, -0.19, 0.031, 0.48, 0.05, iron)
  }
  // Recessed canteens on the front tray. Only three fit in the rack,
  // so large parties draw the spares from inside the case first.
  if (!item) {
    box(0, 0.564, -0.28, 0.8, 0.032, 0.284, bronze)
    for (const x of [-0.256, 0, 0.256]) {
      box(x, 0.582, -0.28, 0.22, 0.019, 0.23, dark)
      if (x > (flasks - 2) * 0.256) continue
      const ring = (height: number, y: number, bottom: number, top: number, tint: number[], kind = 0) =>
        part(
          CreateCylinderVertexData({
            height,
            diameterBottom: bottom,
            diameterTop: top,
            tessellation: 12,
          }),
          x,
          y,
          -0.28,
          tint,
          kind,
        )
      ring(0.229, 0.708, 0.185, 0.185, [0.088, 0.288, 0.33])
      ring(0.039, 0.841, 0.185, 0.099, canvas)
      ring(0.044, 0.88, 0.108, 0.108, bronze)
      ring(0.027, 0.802, 0.191, 0.191, [0.26, 0.95, 1], 1)
      ring(0.026, 0.61, 0.193, 0.193, iron)
      box(x, 0.712, -0.372, 0.026, 0.102, 0.008, canvas)
    }
  }
  // Split streamer with a pale transverse stripe.
  if (!spent)
    for (let i = 0; i < 32; i++) {
      const k = positions.length / 3
      for (const t of [i / 32, (i + 1) / 32]) {
        for (const h of [0, 0.5, 1]) {
          positions.push(
            0.018 + ((item ? 1.28 : 0.94) - 0.18 * Math.max(0, 1 - Math.abs(h - 0.5) * 2) * t ** 4) * t,
            2.04 + (item ? 0.46 : 0.32) * h - 0.09 * t,
            0.05,
          )
          const stripe = (i >= 4 && i <= 6) || (item && i >= 9 && i <= 10)
          colors.push(...(stripe ? (item === 'scope' ? iron : canvas) : flag), 2)
          normals.push(0, 0, -1)
        }
      }
      for (let j = k; j <= k + 1; j++) indices.push(j, j + 1, j + 3, j + 1, j + 4, j + 3)
    }
  return build('survey post')
}
export function stations(scene: Scene, material: ShaderMaterial, terrain: Terrain) {
  const devices: { stake: Mesh; hammer: Mesh }[] = []
  const strikes = new Map<Charge, { x: number; z: number; beat: number }>()
  let moving = false
  let closestStake: Mesh | undefined
  function thumpers(views: ReadonlyMap<Charge, WormView>, eye: { x: number; z: number }) {
    const waves = [...views.values()]
    if (waves.length || terrain.scour.count || moving) {
      for (const post of active.values()) {
        const { x, z } = post.position
        post.position.y = terrain.sample(x, z) + groundRise(waves, terrain, x, z)
      }
      moving = !!(waves.length || terrain.scour.count)
    }
    strikes.clear()
    closestStake = undefined
    let distance = Infinity
    for (const w of views.keys()) {
      const metres = stakeDistance(w)
      if (!w.thumper || w.dive || w.hooks || metres <= 0) continue
      const slot = strikes.size
      if (!devices[slot]) {
        const stake = post(scene, material, false, 'thumper', 'stake')
        const hammer = post(scene, material, false, 'thumper', 'hammer')
        hammer.parent = stake
        devices.push({ stake, hammer })
      }
      const { stake, hammer } = devices[slot]
      const x = w.x + w.dx * metres,
        z = w.z + w.dz * metres
      const y = terrain.sample(x, z) + groundRise(waves, terrain, x, z)
      stake.position.set(x, y, z)
      stake.setEnabled(true)
      const beat = w.age / 1.36
      const phase = beat - Math.floor(beat)
      hammer.position.y =
        -0.112 * (Math.max(0, 1 - phase * 1.55) ** 2 + Math.max(0, 1 - (1 - phase) * 11) ** 2)
      strikes.set(w, { x, z, beat: Math.floor(beat) })
      const d = (x - eye.x) ** 2 + (z - eye.z) ** 2
      if (d < distance) {
        distance = d
        closestStake = stake
      }
    }
    for (let i = strikes.size; i < devices.length; i++) devices[i].stake.setEnabled(false)
    return strikes
  }
  const models = new Map<Instrument | number, Mesh>()
  const empty = post(scene, material, true)
  empty.setEnabled(false)
  function template(item: Instrument | undefined, count: number) {
    const key = item ?? Math.min(count, 3)
    let model = models.get(key)
    if (!model) {
      model = post(scene, material, false, item, undefined, count)
      model.setEnabled(false)
      models.set(key, model)
    }
    return model
  }
  const ridge = district(terrain.seed, 0, 0)
  const active = new Map<string, Mesh>()
  let flags: Site[] = []
  let last = ''
  function refresh(
    x: number,
    z: number,
    found: string[],
    gear: Equipment,
    stock: Stock & { spent: Set<string> },
    notes: Journey,
    scoped = false,
  ) {
    const a = Math.round(x / surveySpacing),
      b = Math.round(z / surveySpacing)
    const reach = scoped ? 2 : 1
    const signature = [
      a,
      b,
      ...found,
      notes.marks.length,
      terrain.cx,
      terrain.cz,
      reach,
      stock.provisions,
      ...stock.spent,
    ].join('/')
    if (signature === last) return
    last = signature
    flags = []
    const keep = new Set<string>()
    const show = (site: Site) => {
      const { id, item } = site
      const count = item && gear[item] ? 0 : supply(stock, id, !item).count
      const hall = !item && chamber(site.x, site.z)
      if (count && (!hall || mapped(notes, hall))) flags.push(site)
      keep.add(id)
      const old = active.get(id)
      if (old && old.metadata.count === count) return
      old?.dispose()
      const mesh = (count ? template(item, count) : empty).clone(id)
      mesh.metadata = { count, site }
      mesh.setEnabled(true)
      mesh.position.set(site.x, terrain.sample(site.x, site.z), site.z)
      active.set(id, mesh)
    }
    for (let i = a - reach; i <= a + reach; i++)
      for (let j = b - reach; j <= b + reach; j++)
        for (const site of !i && !j ? ridge : district(terrain.seed, i, j)) show(site)
    for (const site of waterStores(terrain.sites))
      if (
        Math.abs(site.x - a * surveySpacing) < (reach + 0.5) * surveySpacing &&
        Math.abs(site.z - b * surveySpacing) < (reach + 0.5) * surveySpacing
      )
        show(site)
    for (const [id, mesh] of active)
      if (!keep.has(id)) {
        mesh.dispose()
        active.delete(id)
      }
  }
  function intact(works: Works) {
    for (const mesh of active.values()) {
      const p = mesh.position
      mesh.setEnabled(
        works.fixture('p' + Math.round(p.x) + ',' + Math.round(p.z), p, 0.452, 0.312, 0.84, 0, -0.162),
      )
    }
  }
  function nearby(player: { x: number; y: number; z: number }) {
    let nearest: Site | undefined,
      best = 2.6
    for (const mesh of active.values()) {
      if (!mesh.isEnabled() || !mesh.metadata.count) continue
      const pos = mesh.position
      const dx = player.x - pos.x,
        dz = player.z - pos.z
      const distance = Math.hypot(dx, dz, player.y - pos.y)
      if (distance < best) {
        best = distance
        nearest = mesh.metadata.site
      }
    }
    return nearest
  }
  function closest(x: number, z: number) {
    let nearest: Mesh | undefined
    let distance = Infinity
    for (const mesh of active.values()) {
      if (!mesh.isEnabled() || !mesh.metadata.count) continue
      const d = (mesh.position.x - x) ** 2 + (mesh.position.z - z) ** 2
      if (d < distance) {
        distance = d
        nearest = mesh
      }
    }
    return nearest?.position
  }
  return {
    thumpers,
    get beacon() {
      return closestStake?.position
    },
    refresh,
    intact,
    nearby,
    closest,
    get flags() {
      return flags.filter((s) => active.get(s.id)?.isEnabled())
    },
  }
}
