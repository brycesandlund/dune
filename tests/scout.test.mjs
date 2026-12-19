import assert from 'node:assert/strict'
import test from 'node:test'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { Ray } from '@babylonjs/core/Culling/ray.js'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { shaderHooks } from './shader-hooks.mjs'

const hooks = shaderHooks()
const { scout, scoutGlass, landingGear } = await import('../src/works/skimmer.ts')
hooks.deregister()

test('the amber panes have real openings behind them, with the seat visible through the windshield', (t) => {
  const engine = new NullEngine()
  t.after(() => engine.dispose())
  const scene = new Scene(engine)
  const material = new ShaderMaterial('test', scene, 'scout')
  const [body, glass] = [scout, scoutGlass, landingGear].map((build) => {
    const model = build()
    const n = model.positions.length / 3
    assert.ok(model.positions.every(Number.isFinite) && model.normals.every(Number.isFinite))
    assert.ok(model.indices.every((i) => Number.isInteger(i) && i >= 0 && i < n))
    assert.equal(model.colors.length, 4 * n)
    const mesh = model.mesh(scene, material, build.name)
    mesh.computeWorldMatrix(true)
    return mesh
  })
  const front = new Ray(new Vector3(0, 3.31, 5), new Vector3(0, 0, -1))
  const canopy = front.intersectsMesh(glass)
  const seat = front.intersectsMesh(body)
  assert.ok(canopy.hit && seat.hit)
  assert.ok(seat.distance > canopy.distance + 2 && Math.abs(seat.pickedPoint.z) < 0.5)
  for (const side of [-1, 1]) {
    const across = new Ray(new Vector3(side * 4.5, 3.19, 0.708), new Vector3(-side, 0, 0))
    assert.ok(across.intersectsMesh(glass).hit)
    assert.ok(!across.intersectsMesh(body).hit)
  }
})
