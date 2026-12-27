import test from 'node:test'
import assert from 'node:assert/strict'
import { basinsIn, noiseSeed, floorHeight } from '../src/geography.ts'
import { weapons } from '../src/arms.ts'
import { rackId } from '../src/online/protocol.ts'
import { crewCamp } from '../src/landmarks.ts'
import { guardPost } from '../src/people/patrol.ts'
import { atBasin } from '../src/works/operation.ts'
import { resolve, obstruction } from '../src/works/space.ts'
import { industrialFloor, rigging } from '../src/works/yards.ts'

const noise = noiseSeed(7109)
const sites = basinsIn(7109, 0, 0, 4000, noise).filter((b) => !b.rich)
const nearest = (kind) =>
  sites.filter((b) => b.yard === kind).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]
function works(site) {
  return { site, boxes: industrialFloor(site.level, site.yard), reach: 200 }
}

test('each extra traveller opens a different case before any duplicate weapon, without moving old racks', () => {
  for (const b of basinsIn(7109, 0, 0, 4000, noise)) {
    let previous = []
    for (let players = 1; players <= 16; players++) {
      const camp = crewCamp(b, players)
      if (previous.length) {
        assert.deepEqual(camp.slice(0, previous.length), previous)
        assert.equal(new Set(camp.map(rackId)).size, camp.length)
      }
      const guns = camp.filter((p) => p.id in weapons).map((p) => p.id)
      assert.equal(
        camp.some((q) => q.id === 'beacon'),
        !b.rich && players > 1,
      )
      const count = [
        'maula',
        guns.includes('crysknife') ? 'crysknife' : 'sword',
        'lasgun',
        'launcher',
      ].map((id) => guns.filter((g) => g === id).length)
      assert.equal(guns.length, 3 + players - 1)
      assert.ok(Math.max(...count) - Math.min(...count) <= 1)
      previous = camp
    }
  }
})

test('field notes occasionally appear at remote works and never in the starting yards or harvesters', () => {
  let eligible = 0,
    journals = 0
  for (let seed = 0; seed < 30; seed++) {
    const terrainNoise = noiseSeed(seed)
    for (const site of basinsIn(seed, 0, 0, 5000, terrainNoise)) {
      const book = crewCamp(site, 1).find((it) => it.id === 'notes')
      if (site.rich || Math.hypot(site.x, site.z) < 1000) {
        assert.ok(!book)
        continue
      }
      eligible++
      assert.deepEqual(
        crewCamp(site, 16).filter((it) => it.id === 'notes'),
        book ? [book] : [],
      )
      if (!book) continue
      journals++
      const at = { ...book, y: floorHeight(terrainNoise, book.x, book.z, site) }
      assert.equal(resolve(at, works(site), 1.5), false)
    }
  }
  assert.ok(eligible > 300 && journals / eligible > 0.12 && journals / eligible < 0.28)
})

test('salvage yards give a beacon room to stand and to reach from all sides', () => {
  for (const seed of [0, 18, 2239, 7109, 123456]) {
    const n = noiseSeed(seed)
    for (const site of basinsIn(seed, 0, 0, 5000, n)) {
      const cases = crewCamp(site, 16)
      const beacon = cases.find((q) => q.id === 'beacon')
      if (site.rich) {
        assert.ok(!beacon)
        continue
      }
      assert.ok(beacon)
      const at = { ...beacon, y: floorHeight(n, beacon.x, beacon.z, site) }
      assert.equal(resolve(at, works(site), 2.25), false)
      for (const q of cases) if (q !== beacon) assert.ok(Math.hypot(q.x - at.x, q.z - at.z) > 4)
    }
  }
})

test('the original works, stripped wind traps and wrecked freight fan stream independently', () => {
  assert.equal(nearest('tower').x, 224)
  for (const kind of ['derelict', 'traps', 'tower']) {
    const site = nearest(kind)
    assert.ok(site)
    const shifted = basinsIn(7109, site.x, site.z, 872, noise).find(
      (b) => b.x === site.x && b.z === site.z,
    )
    assert.deepEqual(shifted, site)
    const source = rigging(site)
    assert.ok(Math.hypot(source.x - site.x, source.z - site.z) < 60)
    assert.ok(source.y > site.level)
  }
})

test('on every abandoned site the cases and resting positions are clear of steel', () => {
  for (const s of sites) {
    const yard = works(s)
    for (const point of [...crewCamp(s, 16), ...guardPost(s).flatMap((p) => [p, ...p.route])]) {
      const q = { ...point, y: floorHeight(noise, point.x, point.z, s) }
      assert.equal(resolve(q, yard, 0.42), false, s.yard + ' ' + JSON.stringify(point))
    }
  }
})

test('drifts build against the derelict, with room to walk under blades on either side of the hub', () => {
  const s = nearest('derelict')
  const wreck = works(s)
  const at = (x, z) => {
    const p = atBasin(s, x, z)
    return { ...p, y: floorHeight(noise, p.x, p.z, s) }
  }
  assert.ok(at(-72, 13).y > s.level + 2)
  for (const x of [-65, -25])
    for (let z = 0; z < 15; z += 0.4) assert.equal(resolve(at(x, z), wreck), false)
  assert.ok(resolve(at(-45, 11), wreck))
  const p = at(-45, -24)
  p.y += 2.2
  const hit = obstruction(p, { x: -s.sin, y: 0, z: s.cos }, 65, wreck)
  assert.ok(hit > 20 && hit < 32)
})
