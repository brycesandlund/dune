import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { barrel, sightAngles, weapons } from '../src/arms.ts'
import { Battle, reticle } from '../src/combat.ts'
import { fieldTools } from '../src/fieldTools.ts'
import { newJourney } from '../src/journey.ts'

test('the actual bore crosses the reticle during draw, stride and recoil at every range', () => {
  for (const w of ['lasgun', 'cutter', 'maula', 'launcher']) {
    const { height, muzzle } = barrel(w)
    const scale = w === 'cutter' || w === 'launcher' ? 0.82 : 1
    for (const [x, y, z, roll] of [
      [0.18, -0.243, 0.436, -0.056],
      [0.09, -0.583, 0.436, -0.056],
      [0.225, -0.22, 0.396, 0.01],
      [0.305, -0.428, 0.497, -0.073],
    ])
      for (const range of [2.4, 7, 48, weapons[w].range]) {
        const grip = new Vector3(x, y, z)
        const { pitch, yaw } = sightAngles(grip, height * scale, roll, range)
        const rot = Matrix.RotationYawPitchRoll(yaw, pitch, roll)
        const tip = Vector3.TransformNormal(new Vector3(0, height, muzzle).scale(scale), rot).add(grip)
        const axis = Vector3.TransformNormal(Vector3.Forward(), rot)
        const atTarget = tip.add(axis.scale((range - tip.z) / axis.z))
        assert.ok(tip.z > 0 && tip.z < range)
        assert.ok(Math.hypot(atTarget.x, atTarget.y) < 1e-6, w + ' at ' + range)
      }
  }
})

test('firing uses the rendered eye and heading and preserves them when the view moves', () => {
  const map = { sample: () => -1000, trace: () => 110, people: new Map(), hulls: [] }
  const player = { x: 2, y: 3, z: 4, eye: 1.7, bob: 0, yaw: 0, pitch: 0 }
  const camera = { position: { x: 2.16, y: 4.74, z: 4.41 }, rotation: { x: 0.76, y: 1.05, z: 0.1 } }
  const battle = new Battle(
    map,
    newJourney(),
    () => {},
    () => {},
    () => {},
  )
  battle.shoot(player, 'lasgun', camera)
  const [flash] = battle.flashes
  const direction = reticle(camera.rotation.y, camera.rotation.x)
  const origin = { ...camera.position }
  camera.position.x += 13
  camera.rotation.y -= 0.8
  assert.deepEqual(flash.from, origin)
  for (const key of ['x', 'y', 'z'])
    assert.ok(Math.abs(flash.to[key] - origin[key] - direction[key] * 110) < 1e-5)
})

test('wheel and Page keys use only the raised optic, including at the zoom limits', (t) => {
  const nodes = new Map()
  const getElementById = (id) => {
    if (!nodes.has(id)) nodes.set(id, { animate() {} })
    return nodes.get(id)
  }
  const original = globalThis.document
  t.after(() => {
    if (!original) delete globalThis.document
    else globalThis.document = original
  })
  globalThis.document = { getElementById }
  const tools = fieldTools(
    false,
    () => ({ scope: true, thumper: true }),
    () => {},
  )
  assert.equal(tools.scroll(-80, 0), false)
  tools.aim(true)
  assert.equal(tools.rifleZoom, 4)
  assert.equal(tools.handsFree, true)
  tools.scroll(-15, 0)
  assert.equal(tools.rifleZoom, 4)
  assert.ok(tools.scroll(-36, 0))
  assert.equal(getElementById('riflePower').textContent, '8×')
  assert.ok(tools.scroll(-3, 1))
  assert.equal(tools.rifleZoom, 8)
  tools.key('PageDown')
  tools.scroll(1, 2)
  assert.equal(tools.rifleZoom, 2)
  assert.ok(tools.key('PageUp'))
  tools.key('PageUp')
  tools.aim(false)
  assert.equal(tools.rifleZoom, 1)
  assert.equal(tools.scroll(-80, 0), false)
  tools.key('KeyQ')
  assert.equal(tools.zoom, 2)
  tools.scroll(-3, 1)
  tools.aim(false)
  assert.equal(tools.zoom, 4)
  tools.key('KeyQ')
  tools.aim(true)
  assert.equal(tools.rifleZoom, 8)
  tools.key('KeyT')
  assert.equal(tools.rifleZoom, 1)
  assert.equal(tools.handsFree, false)
  tools.close()
  assert.equal(tools.scroll(10, 0), false)
})
