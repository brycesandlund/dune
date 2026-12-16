import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Scene } from '@babylonjs/core/scene'
import type { Terrain } from './terrain.ts'
import { station } from './sites.ts'

// Desert survey post. All rigid parts and the woven wind vane share a
// single mesh. The case is half buried to seat it on uneven ground.
function post(scene: Scene, material: ShaderMaterial, spent: boolean) {
  const positions: number[] = [],
    colors: number[] = [],
    normals: number[] = [],
    indices: number[] = []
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
  cylinder(0.48, 2.5, 0.106, iron)
  cylinder(2, 0.99, 0.061, bronze)
  cylinder(2.55, 0.29, 0.038, dark)
  for (const y of [0.64, 0.69, 1.48, 1.56, 1.68, 2.03, 2.36])
    cylinder(y, 0.042, y < 1.7 ? 0.146 : 0.09, bronze)
  cylinder(1.61, 0.074, 0.133, spent ? dark : [1, 0.8, 0.34], spent ? 0 : 1)
  box(0, 1.02, -0.06, 0.285, 0.39, 0.16, iron)
  box(0, 1.02, -0.145, 0.252, 0.349, 0.02, bronze)
  box(0, 1.045, -0.162, 0.207, 0.193, 0.015, dark)
  for (let i = 0; i < 6; i++)
    box(-0.077 + i * 0.03, 1.035, -0.171, 0.014, 0.065 + i * 0.01, 0.005, canvas)
  for (const x of [-0.08, 0, 0.08]) box(x, 0.907, -0.167, 0.041, 0.022, 0.016, dark)
  box(0, 0.062, -0.19, 0.86, 0.74, 0.46, iron)
  box(0, 0.449, -0.19, 0.9, 0.069, 0.495, dark)
  box(0, 0.514, -0.19, 0.88, 0.088, 0.48, canvas)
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
  // Split streamer with a pale transverse stripe.
  if (!spent)
    for (let i = 0; i < 32; i++) {
      const k = positions.length / 3
      for (const t of [i / 32, (i + 1) / 32]) {
        for (const h of [0, 0.5, 1]) {
          positions.push(
            0.018 + (0.94 - 0.18 * Math.max(0, 1 - Math.abs(h - 0.5) * 2) * t ** 4) * t,
            2.04 + 0.32 * h - 0.09 * t,
            0.05,
          )
          colors.push(...(i >= 4 && i <= 6 ? canvas : [0.84, 0.268, 0.09]), 2)
          normals.push(0, 0, -1)
        }
      }
      for (let j = k; j <= k + 1; j++) indices.push(j, j + 1, j + 3, j + 1, j + 4, j + 3)
    }
  const mesh = new Mesh('survey post', scene)
  const data = new VertexData()
  Object.assign(data, { positions, normals, colors, indices })
  data.applyToMesh(mesh)
  mesh.material = material
  return mesh
}
export function stations(scene: Scene, material: ShaderMaterial, terrain: Terrain) {
  const base = post(scene, material, false)
  const empty = post(scene, material, true)
  base.setEnabled(false)
  empty.setEnabled(false)
  const active = new Map<string, Mesh>()
  let last = ''
  function refresh(x: number, z: number, found: string[]) {
    const a = Math.round(x / 440),
      b = Math.round(z / 440)
    const signature = [a, b, found.length, terrain.cx, terrain.cz].join('/')
    if (signature === last) return
    last = signature
    const keep = new Set<string>()
    for (let i = a - 1; i <= a + 1; i++)
      for (let j = b - 1; j <= b + 1; j++) {
        const id = i + ',' + j
        const used = found.includes(id)
        const site = station(terrain.seed, i, j)
        keep.add(id)
        const old = active.get(id)
        if (old && old.metadata.spent === used) continue
        old?.dispose()
        const mesh = (used ? empty : base).clone(id)
        mesh.metadata = { spent: used }
        mesh.setEnabled(true)
        mesh.position.set(site.x, terrain.sample(site.x, site.z), site.z)
        active.set(id, mesh)
      }
    for (const [id, mesh] of active)
      if (!keep.has(id)) {
        mesh.dispose()
        active.delete(id)
      }
  }
  function nearby(player: { x: number; y: number; z: number }) {
    for (const [id, mesh] of active) {
      const pos = mesh.position
      const dx = player.x - pos.x,
        dz = player.z - pos.z
      const distance = Math.hypot(dx, dz)
      if (distance < 0.72) {
        player.x = pos.x + 0.72 * (distance ? dx / distance : 1)
        player.z = pos.z + 0.72 * (distance ? dz / distance : 0)
      }
      if (!mesh.metadata.spent && Math.hypot(distance, player.y - pos.y) < 2.6) return id
    }
  }
  function closest(x: number, z: number) {
    return active.get(Math.round(x / 440) + ',' + Math.round(z / 440))?.position
  }
  return { refresh, nearby, closest }
}
