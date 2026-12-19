import test from 'node:test'
import assert from 'node:assert/strict'
import { runStore } from '../runs.mjs'
import { launch, newJourney, releaseReserve, released, verifyJourney } from '../src/journey.ts'
import { locate, magnify } from '../src/survey.ts'
import {
  isTarget,
  targetAt,
  targetPoint,
  targets,
  struck,
  scarRadius,
  worldLimit,
} from '../src/strikes.ts'
import { outlook } from '../src/reserve.ts'
import { Flight, pad } from '../src/flight.ts'
import { burrows } from '../src/landmarks.ts'

test('reserve chart keeps the selected metre anchored through pointer zoom and chart limits', () => {
  const grid = { x: 637.041, z: 178.818, scale: 6.9 }
  for (const [u, v] of [
    [-160, -390],
    [325, 212],
    [-5.47, 83.1],
    [17, 18],
  ]) {
    const target = locate(grid, u, v)
    for (const k of [0.01, 0.8, 1.32, 100]) {
      const next = magnify(grid, u, v, k)
      assert.deepEqual(locate(next, u, v), target)
      assert.ok(next.scale >= 0.62 && next.scale <= 27)
    }
  }
  assert.deepEqual(locate(grid, -199999, 300000), { x: -worldLimit, z: -worldLimit })
  assert.deepEqual(locate(grid, 199999, -300000), { x: worldLimit, z: worldLimit })
})
test('old landmark orders and signed map points use the same physical footprint', () => {
  for (const [name, p] of Object.entries(targets)) {
    const k = targetAt(p.x, p.z)
    assert.ok(isTarget(k) && isTarget(name))
    assert.deepEqual(targetPoint(name), p)
    assert.equal(targetPoint(k).x, p.x)
    assert.equal(targetPoint(k).z, p.z)
    for (const [d, hit] of [
      [0, true],
      [scarRadius, true],
      [scarRadius + 0.5, false],
    ]) {
      assert.equal(struck(name, p.x - d, p.z), hit)
      assert.equal(struck(k, p.x, p.z + d), hit)
    }
  }
  for (const key of [
    '',
    'constructor',
    'toString',
    '@00,10',
    '@1,+1',
    '@1,-0',
    '@3,1,5',
    '@1,1.2',
    '@1,',
    '@NaN,0',
    '@0,Infinity',
    '@1000001,1',
    '@1,-1000001',
    '@0,2e3',
  ])
    assert.equal(isTarget(key), false, key)
  assert.equal(targetAt(NaN, 10), undefined)
  assert.ok(isTarget(targetAt(-worldLimit, worldLimit)))
})
test('a remote release is saved once at the console, never at the camera', (t) => {
  const db = runStore(':memory:')
  t.after(() => db.close())
  const run = db.update('chart')
  const point = targetAt(3144, -863)
  const j = structuredClone(run.journey ?? newJourney())
  assert.ok(releaseReserve(j, point))
  const data = { ...run, ...launch(), seq: run.seq + 1, time: run.time + 201, journey: j }
  assert.equal(db.update('chart', { ...data, x: 0, z: 0 }), null)
  const saved = db.update('chart', data)
  assert.ok(saved)
  const back = db.update('chart')
  assert.equal(released(back.journey), point)
  assert.equal(back.x, launch().x)
  assert.equal(back.z, launch().z)
  assert.equal(releaseReserve(j, 'city'), false)
  j.marks.push('strike/city')
  assert.equal(verifyJourney(back.journey, j, run.seed, launch()), null)
})
test('a parked scout is destroyed at release, flying over a previous strike is safe', () => {
  const land = { sample: () => 0, canopy: () => 0 }
  const j = newJourney()
  assert.ok(releaseReserve(j, 'refinery'))
  assert.ok(new Flight(j, land).wrecked)
  assert.equal(verifyJourney(newJourney(), j, 7109, launch()), 0)
  assert.equal(new Flight(j, land).nearby({ ...pad, y: 0 }), false)
  assert.equal(
    verifyJourney(newJourney(), { marks: ['strike/refinery'], shield: false }, 7109, launch()),
    null,
  )
  const safe = newJourney()
  safe.flight = { x: 404, y: 5, z: 540, yaw: -2, piloted: false }
  assert.ok(releaseReserve(safe, 'refinery'))
  assert.ok(!new Flight(safe, land).wrecked)
  safe.flight = { ...pad, y: 8, piloted: true }
  assert.ok(!new Flight(safe, land).wrecked)
  assert.equal(verifyJourney(newJourney(), { ...j, flight: safe.flight }, 7109, launch()), null)
})
test('observation camera clears terrain and frames a cavern roof, leaving the player below', () => {
  const ridge = { sample: (x, z) => (x > 79 && z < -10 ? 345 : 0), canopy: () => 0 }
  const shot = outlook(ridge, targetAt(0, 0))
  assert.ok(shot.height < 500)
  assert.ok(shot.angle !== 2.23)
  const b = burrows[0]
  const above = outlook({ sample: () => 0, canopy: () => 218 }, targetAt(b.x, b.z))
  assert.equal(above.y, 218)
})
