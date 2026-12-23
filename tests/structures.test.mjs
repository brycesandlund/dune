import test from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { Model, iron } from '../src/works/model.ts'
import { Breakup } from '../src/works/aftermath.ts'
import { newJourney, releaseReserve, validDamage } from '../src/journey.ts'
import {
  arrival,
  wavefront,
  scarRadius,
  sweepSeconds,
  scarOf,
  targets,
  targetAt,
} from '../src/strikes.ts'
import { District } from '../src/structures.ts'
import { foundation, obstruction, resolve } from '../src/works/space.ts'
import { atBasin } from '../src/works/operation.ts'
import { city, cityLevel, burrows, slopeFloor, under } from '../src/landmarks.ts'
import { boroughs, citadelX } from '../src/boroughs.ts'
import { walls, citadel, streets } from '../src/works/boroughs.ts'
import { districtPlan } from '../src/works/metropolis.ts'
import { gallery, precinct } from '../src/works/caverns.ts'
import { refinery, wreck, derelict, condenser } from '../src/works/salvage.ts'
import { industrialFloor } from '../src/works/yards.ts'

const site = { x: 10, z: -100, cos: 1, sin: 0 }
const report = () => ({ hits: 0, lost: 0 })
const row = (xs, journey = newJourney(), origin = site) => {
  const { section, solid, boxes } = foundation(4)
  for (const x of xs) {
    section(null)
    solid(x, 0, 12, 10, 41)
  }
  return new District('b12', origin, boxes, 4, journey)
}
test('pressure front and damage share one decelerating sweep across the full 8.06 km diameter', () => {
  assert.equal(scarRadius, 403 * 10)
  assert.equal(wavefront(-0.2), 0)
  assert.equal(wavefront(sweepSeconds), scarRadius)
  assert.equal(arrival(scarRadius + 0.01), Infinity)
  for (let i = 0; i <= 500; i++) {
    const d = (scarRadius * i) / 500
    assert.ok(Math.abs(wavefront(arrival(d)) - d) < 1e-7)
  }
  assert.ok(wavefront(sweepSeconds * 0.5) > scarRadius / 2)
  const j = newJourney()
  releaseReserve(j, targetAt(site.x, site.z), 3100)
  const xs = [50, 1300, scarRadius, scarRadius + 23]
  const town = row(xs, j)
  for (let t = 0; t <= 16; t += 0.0625) {
    town.step(100 + t, site, t)
    for (const [k, u] of town.units) {
      const d = xs[k - 1]
      const hit = wavefront(t) >= d && d <= scarRadius
      assert.equal(!!u.cause, hit, 'range ' + d + ' at ' + t)
      if (hit) assert.equal(u.cause, 'wave')
    }
  }
  const back = row(xs, j)
  back.step(302, site)
  assert.deepEqual(back.boxes, town.boxes)
  assert.equal(j.damage, undefined, 'the city footprint is reconstructed from one order')
  const old = { marks: ['strike/@10,-100'], shield: false }
  assert.equal(scarOf(old), 403)
  const legacy = row([401, 405, 2900], old)
  legacy.step(0, site)
  assert.deepEqual(
    [...legacy.units.values()].map((x) => x.fall),
    [1, 0, 0],
  )
})
test('a newly streamed lot starts in the right phase even if several crossings were missed', () => {
  const j = newJourney()
  releaseReserve(j, 'city', 0)
  const town = row([31, 400, 600, 2000], j)
  town.step(211, site, arrival(600) + 0.31)
  assert.ok(town.units.get(3).fall > 0.1 && town.units.get(3).fall < 0.5)
  assert.equal(town.units.get(1).fall, 1)
  assert.equal(town.units.get(4).health, 100)
  town.step(222, site, 14)
  assert.ok([...town.units.values()].every((x) => x.fall === 1))
})
test('direct hits accumulate, one sweep only cuts each structure once and the gap stays open', () => {
  const j = newJourney()
  const q = { ...site, sin: Math.sin(0.67), cos: Math.cos(0.67) }
  const a = row([0, 49], j, q)
  const point = { ...atBasin(q, -6, 0), y: 22 }
  const hit = report()
  a.impact({ ...point, y: 58 }, 'lasgun', 0.1, hit)
  a.impact(point, 'maula', 0.1, hit)
  assert.equal(hit.hits, 0)
  a.impact(point, 'lasgun', 0.1, hit)
  const saved = structuredClone(j)
  assert.ok(saved.damage['b12.1'] > 0 && saved.damage['b12.1'] < 100)
  const town = row([0, 49], saved, q)
  assert.equal(a.units.get(1).health, town.units.get(1).health)
  const line = new Set()
  const solid = { site: q, boxes: town.boxes, reach: 120 }
  const fire = { ...atBasin(q, -30, 0), y: 24 }
  const aim = { x: q.cos, y: 0, z: q.sin }
  const range = () => Math.round(obstruction(fire, aim, 300, solid))
  assert.equal(range(), 24)
  for (let i = 0; i < 50; i++) town.impact(point, 'cutter', 1 + i * 0.01, hit, line)
  assert.equal(hit.hits, 2)
  assert.equal(hit.lost, 1)
  assert.equal(hit.debris.length, 1)
  town.step(1.12)
  assert.equal(range(), 24)
  town.step(4)
  assert.equal(range(), 73)
  const u = town.units.get(1)
  const p = { ...atBasin(q, u.cover[0].x, u.cover[0].z), y: 4 }
  assert.ok(resolve({ ...p }, solid))
  town.impact(p, 'launcher', 4.4, hit)
  town.step(5)
  assert.equal(saved.damage['b12.1'], 101)
  assert.equal(resolve({ ...p }, solid), false)
  assert.equal(town.units.get(2).health, 100)
  assert.deepEqual(row([0, 49], saved, q).boxes, town.boxes)
})
test('splash falls off from solid surfaces, including across two adjoining bays', () => {
  for (const kind of ['launcher', 'crash']) {
    const town = row([-6, 6, 27, 92])
    const hit = report()
    town.impact({ ...site, y: 17 }, kind, 11, hit)
    assert.equal(hit.hits, kind === 'launcher' ? 2 : 3)
    assert.ok(town.units.get(1).health < 100)
    assert.equal(town.units.get(1).health, town.units.get(2).health)
    assert.ok(town.units.get(1).health < town.units.get(3).health)
    assert.equal(town.units.get(4).health, 100)
    if (kind === 'launcher') town.impact({ ...site, y: 17 }, kind, 14, hit)
    assert.equal(hit.lost, 2)
  }
})
test('only an open mouth swallows a footprint and the cleared path survives restreaming', () => {
  for (const radial of [false, true]) {
    const j = newJourney()
    const q = { ...site, cos: 0, sin: -1 }
    const town = row([0, 45, 132], j, q)
    const w = { ...atBasin(q, 9, 0), r: 20, speed: 31, stroke: 0, bites: false, radial, dx: 0, dz: -1 }
    assert.equal(town.bite(w, 0), false)
    w.bites = true
    assert.equal(town.bite(w, 0.1), true)
    assert.equal(town.bite(w, 0.2), false)
    town.step(3)
    assert.equal(town.boxes.length, 2)
    assert.deepEqual(j.damage, { 'b12.1': 101 })
    assert.deepEqual(row([0, 45, 132], j, q).boxes, town.boxes)
  }
  // Two pillars and a walkable void belong to the same piece of architecture.
  const { boxes, solid } = foundation(0)
  for (const x of [-19, 19]) solid(x, 0, 3, 4, 17)
  const town = new District('a2', site, boxes, 0, newJourney())
  const w = { ...site, r: 9, stroke: 0, radial: true, bites: true }
  assert.equal(town.bite(w, 0), false)
  assert.equal(town.bite({ ...w, x: site.x + 12 }, 0), true)
})

// Independently walk authored vertex ranges and their collision tags.
// This catches floating trim, gaps without collision and duplicate keys.
test('all city, industrial and underground models have a matching damage group for every solid', () => {
  const j = newJourney()
  releaseReserve(j, 'city')
  const ids = new Set()
  let total = 0
  function check(key, { boxes, model }, origin = city, extra = [], level = cityLevel) {
    const town = new District(key, { cos: 1, sin: 0, ...origin }, boxes, level, j)
    const rangeIDs = new Set()
    for (const m of [model].flat().concat(extra)) {
      const ends = [{ part: 0, start: 0 }, ...m.sections, { start: m.positions.length }]
      for (let i = 0; i + 1 < ends.length; i++) {
        const { part, start } = ends[i]
        if (start === ends[i + 1].start) continue
        assert.ok(town.units.has(part), key + ' missing contact ' + part)
        if (!extra.includes(m)) rangeIDs.add(part)
      }
    }
    for (const u of town.units.values()) {
      assert.ok(rangeIDs.has(u.part), u.id + ' missing model')
      assert.ok(validDamage(undefined, { [u.id]: 100 }), u.id)
      assert.equal(ids.has(u.id), false)
      ids.add(u.id)
    }
    if (/^[abw]/.test(key)) {
      town.step(110, targets.city)
      for (const u of town.units.values()) {
        assert.equal(u.cause, 'wave', u.id)
        total++
      }
    }
  }
  for (let i = 0; i < 7; i++) check('a' + i, districtPlan(i))
  check('w0', walls())
  check('w1', citadel(), { x: city.x + citadelX, z: city.z })
  for (const [i, b] of boroughs.entries()) {
    check('b' + i, streets(b), { x: city.x + b.x, z: city.z + b.z }, [streets(b, true).model])
  }
  assert.ok(total > 2000)
  for (const [i, b] of burrows.entries())
    check(
      'g' + i,
      { boxes: precinct(b), model: gallery(b) },
      { x: b.x, z: b.z, cos: b.turn, sin: 0 },
      [],
      b.level,
    )
  for (const [i, kind] of ['tower', 'traps', 'derelict'].entries()) {
    const model = kind === 'tower' ? [refinery(), wreck()] : kind === 'traps' ? condenser() : derelict()
    check('y-224,' + i, { boxes: industrialFloor(4, kind), model }, site, [], 4)
  }
})

test('palace ruins leave passages and only touched piles disappear after weapons or bites', () => {
  const j = newJourney()
  releaseReserve(j, 'city', 201)
  const origin = { ...city, cos: 1, sin: 0 }
  const load = () => {
    const town = new District('a1', origin, districtPlan(1).boxes, cityLevel, j)
    town.step(261, targets.city)
    return town
  }
  const town = load()
  const keep = town.units.get(0)
  const count = keep.cover.length
  assert.ok(count > 10)
  for (const { x, z, a, b, ruin } of keep.pieces) {
    assert.ok(a <= 29 && b <= 29)
    assert.ok(Math.abs(ruin.x - x) + ruin.a < a)
    assert.ok(Math.abs(ruin.z - z) + ruin.b < b)
  }
  const at = (i) => {
    const q = keep.pieces.at(i).ruin
    return { ...atBasin(origin, q.x, q.z), y: cityLevel + 0.6 }
  }
  const reportOne = report()
  town.impact(at(0), 'launcher', 268, reportOne)
  assert.equal(reportOne.lost, 1)
  assert.equal(town.bite({ ...at(-1), bites: true, r: 8, radial: true }, 268.51), true)
  town.step(268.54, targets.city)
  assert.equal(keep.cover.length, count - 1)
  town.step(269.1, targets.city)
  assert.equal(keep.cover.length, count - 2)
  assert.equal(validDamage(undefined, j.damage), true)
  assert.equal(validDamage(undefined, { 'a1.0.3': 42 }), false)
  assert.deepEqual(load().boxes, town.boxes)
  const lot = { site: origin, boxes: town.boxes, reach: 1200 }
  assert.equal(resolve(at(0), lot), false)
  assert.equal(resolve(at(-1), lot), false)
  assert.equal(resolve(at(12), lot), true)
})
test('a cut through a tower brings down its span, including when only the footing is saved', () => {
  for (const [prefix, boxes, level] of [
    ['a0', districtPlan(0).boxes, cityLevel],
    ['w1', citadel().boxes, cityLevel],
    ['y10,-100', industrialFloor(4, 'tower'), 4],
  ]) {
    const j = newJourney()
    const town = new District(prefix, site, boxes, level, j)
    const bridge = boxes.find((q) => q.bearings)
    const [pier, other] = bridge.bearings.map((part) => town.units.get(part))
    const span = town.units.get(bridge.part)
    const hit = report()
    const q = pier.blocks[0]
    const at = { ...atBasin(site, q.x, q.z), y: (Math.max(q.low, level) + q.high) / 2 }
    for (let i = 0; i < 6 && pier.health > 0; i++) town.impact(at, 'cutter', 7, hit)
    assert.equal(pier.health, 0)
    town.step(7.1)
    assert.equal(span.health, 100)
    town.step(7.62)
    assert.ok(span.fall > 0 && span.fall < 1)
    assert.ok(span.dx * (pier.x - span.x) + span.dz * (pier.z - span.z) > 0)
    assert.equal(other.health, 100)
    assert.equal(j.damage[span.id], undefined)
    town.step(15)
    const loaded = new District(prefix, site, boxes, level, structuredClone(j))
    loaded.step(16)
    assert.equal(loaded.units.get(span.part).fall, 1)
    assert.deepEqual(loaded.boxes, town.boxes)
  }
})

test('the collapsed entrance of every refuge leaves a walkable path in both directions', () => {
  const j = newJourney()
  releaseReserve(j, 'city', 201)
  for (const [index, b] of burrows.entries()) {
    const origin = { x: b.x, z: b.z, cos: b.turn, sin: 0 }
    const town = new District('g' + index, origin, precinct(b), b.level, j)
    const rooms = { site: origin, reach: 244, boxes: town.boxes }
    town.step(401, targets.city)
    assert.equal(town.units.get(70).fall, 1)
    for (const x of [-0.9, 0, 0.9]) {
      for (let z = -163; z <= -1; z += 0.25) {
        const p = { ...under(b, x, z), y: slopeFloor(b, z) }
        assert.equal(resolve(p, rooms), false, b.name + ' at ' + z)
      }
    }
  }
})

test('mesh animation only changes the hit section, settles identically on reload and retires empty batches', () => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  try {
    const j = newJourney()
    const mount = () => {
      const town = row([0, 49], structuredClone(j))
      const meshes = []
      const debris = new Breakup(scene, null, town, 4, meshes)
      const m = new Model()
      for (const [part, u] of town.units) {
        m.section(part)
        m.box(iron, u.x, 20, 0, 12, 40, 10)
      }
      const wall = debris.add(m, 'wall')
      const paint = (time) => {
        town.step(time)
        debris.refresh(site)
      }
      const pos = () => wall.getVerticesData('position').slice()
      const pile = () =>
        meshes
          .find((x) => x.name === 'fractured stone')
          ?.getVerticesData('position')
          .slice()
      return { town, paint, pos, pile, wall }
    }
    const first = mount()
    const start = first.pos()
    const cut = { ...site, x: site.x - 6, y: 18 }
    first.town.impact(cut, 'cutter', 1, report())
    first.paint(1.94)
    const n = start.length / 2
    assert.notDeepEqual(first.pos().slice(0, n), start.slice(0, n))
    assert.deepEqual(first.pos().slice(n), start.slice(n))
    assert.ok(first.pile().some((y) => y > 0))
    first.paint(5)
    assert.ok(
      first
        .pos()
        .slice(0, n)
        .every((x) => x === 0),
    )
    assert.deepEqual(first.pos().slice(n), start.slice(n))
    j.damage = { 'b12.1': 100 }
    const second = mount()
    second.paint(6)
    assert.deepEqual(second.pos(), first.pos())
    assert.deepEqual(second.pile(), first.pile())
    second.town.impact({ ...cut, x: cut.x + 49 }, 'cutter', 7, report())
    second.paint(12)
    assert.equal(second.wall.isEnabled(), false)
    assert.ok(second.pile().every(Number.isFinite))
  } finally {
    scene.dispose()
    engine.dispose()
  }
})
