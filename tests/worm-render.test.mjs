import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { shaderHooks } from './shader-hooks.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js'
import { Wake } from '../src/wake.ts'
import { maxWorms } from '../src/worm.ts'
import { inWormView, PlumeClock } from '../src/wormDetail.ts'

test('distant off-camera approaches skip work, retaining camera edges and near passes', () => {
  const camera = {
    position: { x: 0, y: 2, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    maxZ: 4400,
    fov: 1.12,
  }
  const visible = (x, z, radial = false) =>
    inWormView({ x, z, height: 0, r: 25, speed: 40, age: 1, radial }, camera, 1.78)
  assert.equal(visible(0, 1000), true)
  assert.equal(visible(0, -1000), false)
  assert.equal(visible(0, -235), true)
  assert.equal(visible(0, 6000), false)
  assert.equal(visible(1300, 1000), true)
  assert.equal(visible(-2900, 900), false)
  assert.equal(visible(0, -101, true), true)
  camera.rotation.y = Math.PI / 2
  assert.equal(visible(0, 1000), false)
  assert.equal(visible(1000, 0), true)
})

test('a head that stops behind the camera retains visible airborne sand until the wake dissipates', () => {
  const camera = {
    position: { x: 0, y: 2, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    maxZ: 4400,
    fov: 1.12,
  }
  const wake = new Wake()
  const view = { x: 0, z: -370, height: 0, r: 20, speed: 0, radial: false, impact: 0, lift: 0 }
  for (let i = 0; i <= 20; i++) wake.sample({ ...view, z: 30 - i * 20, age: i * 0.25 })
  const stop = { ...view, age: 5 }
  assert.equal(inWormView(stop, camera, 1.78), false)
  assert.equal(wake.span, 400)
  assert.equal(inWormView(stop, camera, 1.78, wake.span), true)
  wake.sample({ ...stop, age: 30 })
  assert.equal(wake.span, 0)
  assert.equal(inWormView(stop, camera, 1.78, wake.span), false)
})

test('lighting is staggered without decimating nearby animation, even after pausing or reusing a slot', () => {
  const a = new PlumeClock(0),
    b = new PlumeClock(0.6)
  for (const c of [a, b]) assert.equal(c.next(0, 6), 'light')
  assert.equal(a.next(0.017, 6), 'move')
  assert.equal(b.next(0.017, 6), 'light')
  assert.equal(a.next(0.017, 6), 'hold')
  assert.equal(a.next(0.02, 40), 'hold')
  assert.equal(a.next(0.09, 40), 'light')
  assert.equal(a.next(0.098, 40), 'hold')
  assert.equal(a.next(0.04, 40), 'light')
  a.reset()
  assert.equal(a.next(0.04, 40), 'light')
})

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
    speed: 41,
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
    renderer.update(
      new Map(entries),
      { position: { x: 0, y: 1.7, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, maxZ: 4400, fov: 1.12 },
      1.78,
    )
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
