import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { shaderHooks } from './shader-hooks.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js'
import { maxWorms } from '../src/worm.ts'

const hooks = shaderHooks()
const { castShadows } = await import('../src/works/sun.ts')
const { wormRenderer, dustFields } = await import('../src/wormRenderer.ts')
hooks.deregister()

test('concurrent worms share geometry but keep independent wakes as camera priority changes', (t) => {
  const engine = new NullEngine()
  t.after(() => engine.dispose())
  // The headless backend supports 2D textures. Flatten each volume to
  // test material bindings and uploads without requiring a real GPU.
  const lit = new Set()
  engine.createRawTexture3D = (pixels, w, h, d, format) =>
    engine.createRawTexture(pixels, w, h * d, format, false, false, 2)
  engine.updateRawTexture3D = (texture, pixels) => {
    if (pixels.some((v) => v > 0)) lit.add(texture)
  }
  const scene = new Scene(engine)
  const grain = RawTexture.CreateRGBATexture(new Uint8Array(4), 1, 1, scene)
  const land = new ShaderMaterial('land', scene, {}, {})
  const air = new ShaderMaterial('air', scene, {}, {})
  const shadows = castShadows(scene, [land])
  const renderer = wormRenderer(scene, grain, [land], air, { sample: () => 0 }, shadows)
  const ids = Array.from({ length: maxWorms }, () => ({}))
  const head = {
    age: 15,
    z: 350,
    y: 0,
    height: 0,
    r: 75,
    dx: 0,
    dz: -1,
    lift: 0.6,
    fade: 1,
    radial: false,
    closure: 0,
    stroke: -1,
    elapsed: -3,
    near: 0.72,
    impact: 0,
  }
  const views = ids.map((id, i) => [id, { ...head, x: 200 * i, range: 350 + 200 * i }])
  const draw = (entries) => {
    renderer.update(new Map(entries))
    renderer.illuminate({ x: 0, y: 1, z: 0 }, { x: 0, y: 1.7, z: 0 }, 0.75, 1, 0)
    shadows.draw([], Vector3.Zero(), new Vector3(0.6, 0.8, 0))
    const count = entries.reduce((sum, [, v]) => sum + (v.radial ? 1 : 3), 0)
    assert.equal(scene.meshes.filter((m) => m.isEnabled()).length, count)
    return renderer.materials.filter((m) => m.name === 'sandworm')
  }
  const bodies = draw(views)
  assert.equal(lit.size, maxWorms)
  assert.equal(new Set(scene.meshes.filter((m) => m.name === 'sandworm').map((m) => m.geometry)).size, 1)
  assert.equal(
    new Set(scene.meshes.filter((m) => m.name === 'suspended sand').map((m) => m.geometry)).size,
    maxWorms,
  )
  const left = draw(views.slice(1).reverse())
  assert.equal(left.length, maxWorms - 1)
  for (let i = 0; i < left.length; i++) {
    assert.equal(left[i], bodies[maxWorms - 1 - i])
    assert.ok(left[i].hasTexture(land._textures[dustFields[i]]))
  }
  // Only the exposed crown enters the near and wide shadow maps.
  // Recycled slots must clear both lists when a charge ends.
  const cascades = scene.customRenderTargets
  const counts = () => cascades.map((t) => t.renderList.length)
  assert.deepEqual(counts(), [0, 0])
  const bite = {
    ...head,
    x: 0,
    z: 0,
    radial: true,
    stroke: 0.57,
    closure: 0.48,
    lift: 1,
    elapsed: 1.8,
    range: 0,
  }
  const [jaw] = draw([[ids[0], bite]])
  assert.deepEqual(counts(), [1, 1])
  for (const map of cascades) {
    assert.ok(jaw.hasTexture(map))
    assert.equal(map.renderList[0].material, jaw)
  }
  draw([[ids[0], { ...bite, z: 300, range: 300 }]])
  assert.deepEqual(counts(), [0, 1])
  draw([])
  assert.deepEqual(counts(), [0, 0])
  draw(views)
  assert.deepEqual(counts(), [0, 0])
  assert.equal(scene.meshes.length, maxWorms * 3)
})
