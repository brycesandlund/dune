import test from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js'
import { Scene } from '@babylonjs/core/scene.js'
import '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import { shaderHooks } from './shader-hooks.mjs'
import { award, newJourney } from '../src/journey.ts'
import { district, equipment } from '../src/sites.ts'
import { armory } from '../src/landmarks.ts'
import { rackId } from '../src/online/protocol.ts'
import { refitId } from '../src/stores.ts'

const hooks = shaderHooks()
const { stations } = await import('../src/stations.ts')
const { Lockers } = await import('../src/works/lockers.ts')
hooks.deregister()

const terrain = { seed: 7109, sample: () => 0, sites: [] }
function sceneFor(t) {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  t.after(() => {
    scene.dispose()
    engine.dispose()
  })
  return scene
}
test('a depleted or already carried instrument retracts its physical flag, lamp and map marker together', (t) => {
  const scene = sceneFor(t)
  const field = stations(scene, null, terrain)
  const stock = { provisions: 1, spent: new Set() }
  const notes = newJourney()
  const [water, tool, other] = district(terrain.seed, 0, 0)
  const refresh = (found = []) => field.refresh(0, 0, found, equipment(found), stock, notes)
  const check = (site, live) => {
    const p = { x: site.x, z: site.z, y: 0 }
    const m = scene.getMeshByName(site.id)
    assert.equal(m.getBoundingInfo().boundingBox.maximum.y > 2, live)
    assert.equal(
      m.getVerticesData('color').some((v, i) => i % 4 === 3 && v > 0),
      live,
    )
    assert.equal(
      field.flags.some((q) => q.id === site.id),
      live,
    )
    assert.equal(field.nearby(p)?.id, live ? site.id : undefined)
    assert.equal(field.closest(p.x, p.z) === m.position, live)
  }
  refresh()
  check(tool, true)
  stock.spent.add(tool.id)
  refresh()
  check(tool, false)
  stock.provisions = 2
  refresh([tool.id])
  check(tool, false)
  check(other, true)
  refresh([other.id])
  check(tool, true)
  check(other, false)
  check(water, true)
  for (let n = 0; n < 5; n++) {
    stock.spent.add(n ? water.id + '#' + n : water.id)
    refresh()
    check(water, n < 4)
  }
  stock.spent.delete(water.id)
  refresh()
  check(water, true)
})

test('case lights match pickup and refill availability, including a stationary change of watch', (t) => {
  const scene = sceneFor(t)
  const templates = new Map()
  const works = {
    casters: [],
    floor: () => 0,
    fixture: () => true,
    instance(name, make) {
      if (!templates.has(name)) templates.set(name, make().mesh(scene, null, name + ' template'))
      return templates.get(name).clone(name, null, true)
    },
  }
  const field = new Lockers(terrain, works)
  const j = { ...newJourney(), war: { occupied: 100 } }
  const site = armory('atreides').find((q) => q.id === 'lasgun')
  const eye = { x: site.x, y: 1, z: site.z }
  const inspect = (time, item, ammo = false) => {
    field.update(eye, j, time)
    const got = field.contact(eye, j)
    assert.equal(got?.id, item)
    const base = scene.meshes.find(
      (m) => m.name === 'rack kit' && m.position.x === eye.x && m.position.z === eye.z,
    )
    const visible = (prefix) =>
      base
        .getChildMeshes()
        .some((m) => m.name.startsWith(prefix) && m.isEnabled() && m.getTotalVertices() > 0)
    assert.equal(visible('rack lights'), !!item)
    assert.equal(visible('supply'), !!item && !ammo)
    assert.equal(visible('ammo pack'), ammo)
  }
  inspect(80, 'lasgun')
  const key = rackId(site)
  field.spent.add(key)
  inspect(80)
  award(j, 'lasgun')
  inspect(80)
  j.ammo = { lasgun: { loaded: 8, spare: 20 } }
  inspect(80, 'lasgun', true)
  field.spent.add(refitId(key))
  inspect(80)
  field.spent.clear()
  inspect(110, 'launcher')
  j.war.victory = 120
  inspect(121, 'launcher')
})
