import test from 'node:test'
import assert from 'node:assert/strict'
import { Terrain, METRES } from '../src/terrain.ts'
import { basinsIn, noiseSeed } from '../src/geography.ts'
import { impact } from '../src/sound.ts'
import { spindrift } from '../src/stream.ts'

const ground = new Terrain()

function survey(t, site) {
  let samples = 0,
    total = 0,
    grade = 0
  for (let i = -90; i <= 90; i += 2)
    for (let j = -40; j <= 40; j += 2) {
      const x = site.x + site.cos * i - site.sin * j,
        z = site.z + site.sin * i + site.cos * j
      const { rock, flat, spice } = t.conditions(x, z)
      assert.equal(rock, false)
      assert.equal(flat, 1)
      const dx = t.sample(x + 0.5, z) - t.sample(x - 0.5, z),
        dz = t.sample(x, z + 0.5) - t.sample(x, z - 0.5)
      grade = Math.max(grade, Math.hypot(dx, dz))
      total += spice
      samples++
    }
  assert.ok((Math.atan(grade) * 180) / Math.PI < 3)
  if (site.rich) assert.ok(total / samples > 0.2)
  else assert.equal(total, 0)
}

test('both starting basins have a clear 180 x 80 m apron, only one has ore', () => {
  const [rich, plain] = ground.sites
  assert.equal(rich.rich, true)
  assert.equal(plain.rich, false)
  survey(ground, rich)
  survey(ground, plain)
})

test('wind streamers have mineral sources inside the deposit and none on bare flats', () => {
  const ore = spindrift(ground, -320, 320)
  assert.ok(ore)
  let count = 0
  for (let i = 0; i < ore.normals.length; i += 12)
    if (ore.normals[i + 1] < 0) {
      count++
      assert.ok(ground.conditions(ore.positions[i], ore.positions[i + 2]).spice > 0.1)
    }
  assert.ok(count > 10)
  const plain = spindrift(ground, 160, -320)
  assert.ok(!plain || plain.normals.every((n, i) => i % 3 !== 1 || n >= 0))
})

test('rock, shallow sand, deep dunes and spice fields have distinct substrate responses', () => {
  const rock = ground.conditions(310, 465),
    shelf = ground.conditions(40, 415),
    drum = ground.conditions(-20, 50),
    field = ground.conditions(-173, 347)
  assert.equal(rock.rock, true)
  assert.equal(rock.worm, 0)
  assert.equal(rock.drum + rock.spice, 0)
  assert.equal(shelf.rock, false)
  assert.equal(shelf.wormTerritory, false)
  assert.equal(drum.wormTerritory, true)
  assert.equal(drum.spice + drum.flat, 0)
  assert.ok(drum.drum > 0.9)
  assert.ok(field.wormTerritory && field.spice > 0.4)
  assert.equal(field.drum, 0)
  const strike = (q, land = false) => impact(q.worm, q.drum, land)
  assert.equal(strike(rock), 0)
  assert.ok(strike(drum, true) > strike(drum) && strike(drum) > strike(field))
})

test('a generated deposit survives a diagonal shift and returns from eviction with identical terrain and dust', () => {
  // The western deposit is now part of the city. Probe a seeded outlying
  // field rather than either of the two fixed starting basins.
  const site = ground.sites.find((b) => b.rich && Math.abs(b.x) > 1200)
  assert.ok(site)
  const cx = Math.round(site.x / METRES) * METRES,
    cz = Math.round(site.z / METRES) * METRES
  const t = new Terrain(7109, undefined, cx, cz)
  survey(t, site)
  const facts = () => [
    t.conditions(site.x, site.z),
    t.sample(site.x, site.z),
    spindrift(t, Math.floor(site.x / METRES) * METRES, Math.floor(site.z / METRES) * METRES),
  ]
  const before = facts()
  t.shift(cx + METRES, cz - METRES)
  assert.deepEqual(facts(), before)
  t.shift(3200, -160)
  assert.ok(t.conditions(3152, -84).drum > 0.8)
  t.shift(cx, cz)
  assert.deepEqual(facts(), before)
})

test('the seed selects stable outer basins, with room between neighbouring sites', () => {
  const layout = (seed) => basinsIn(seed, -1500, 1100, 5200, noiseSeed(seed)).slice(2)
  const sites = layout(7109)
  assert.deepEqual(sites, layout(7109))
  assert.notDeepEqual(sites, layout(88))
  assert.ok(sites.some((b) => b.rich) && sites.some((b) => !b.rich))
  for (const [i, a] of sites.entries())
    for (const b of sites.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > a.length + b.length)
})
