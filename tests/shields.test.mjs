import assert from 'node:assert/strict'
import test from 'node:test'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { shaderHooks } from './shader-hooks.mjs'

const hooks = shaderHooks()
const { hangar } = await import('../src/works/wings.ts')
const { shields } = await import('../src/works/shields.ts')
hooks.deregister()

test('the lit impact stays on a beating wing through a turn, then goes dark', (t) => {
  const engine = new NullEngine()
  t.after(() => engine.dispose())
  const scene = new Scene(engine)
  const grain = RawTexture.CreateRGBATexture(new Uint8Array(4), 1, 1, scene)
  const works = { instance: (name, make) => make().mesh(scene, null, name), casters: [] }
  const sentry = { x: 12, y: 75, z: 135, live: true }
  const hull = { id: 'gunship', shield: true }
  const flight = { sentry, hull }
  const { patrol } = hangar(scene, works, flight)
  const fields = shields(scene, grain, patrol, flight)
  function fly(t) {
    sentry.x = 12 + t * 20
    patrol.pose(sentry.x, sentry.y, sentry.z, 0.72 + t, 0, -0.47 + t, 1, t, false)
    for (const m of scene.meshes) m.computeWorldMatrix(true)
    fields.pose(true)
  }
  fly(0)
  // Two metres above the last third of each blade, along its local normal.
  for (const [i, foil] of patrol.foils.entries()) {
    const wing = foil.mesh
    const frame = wing.getWorldMatrix()
    const tip = new Vector3(foil.s * foil.length * 0.81, 2, -1.1)
    const origin = Vector3.TransformCoordinates(tip, frame)
    const dir = Vector3.TransformNormal(Vector3.Down(), frame)
    assert.equal(hull.fieldTrace(origin, dir, 1), undefined)
    const { range, contact } = hull.fieldTrace(origin, dir, 3)
    assert.equal(contact.part, i + 1)
    const point = origin.add(dir.scale(range))
    const at = () => Vector3.TransformCoordinates(contact.local, wing.getWorldMatrix())
    assert.ok(Vector3.Distance(at(), point) < 0.0001)
    const flash = { duration: 0.91, remaining: 0.8, field: { hull: hull.id, contact, pierced: false } }
    const step = (f) => fields.update({ j: { shield: false }, flashes: f }, null, 1 / 60, 0, 1, false)
    step([flash])
    fly(0.29)
    assert.ok(Vector3.Distance(at(), point) > 1)
    assert.ok(Vector3.Distance(at(), fields.airLight) < 0.0001)
    assert.ok(fields.airLight.w > 0)
    step([])
    fly(0)
    assert.equal(fields.airLight.w, 0)
  }
  sentry.live = false
  fly(0.4)
  assert.equal(hull.fieldTrace(Vector3.Zero(), Vector3.Forward(), 300), undefined)
})
