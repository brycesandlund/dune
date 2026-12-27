import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runStore } from '../runs.mjs'
import { guardPost } from '../src/people/patrol.ts'
import { burrows, buriedLoot, camp, localBasins, mentors, supplies } from '../src/landmarks.ts'
import { launch, newJourney, recovered, recordFall, verifyJourney, well, has } from '../src/journey.ts'
import { answer, direction } from '../src/people/lessons.ts'
import { validAirframe, pad } from '../src/flight.ts'

test('gear, courses, water and the reserve are tied to the run and location', (t) => {
  const db = runStore(':memory:')
  t.after(() => db.close())
  const save = (change) => db.update('test', change)
  let run = save()
  const at = (p, k, extra = 0, patch = {}) => {
    const j = run.journey ?? newJourney()
    return save({
      ...run,
      x: p.x,
      z: p.z,
      seq: run.seq + 1,
      time: run.time + 201,
      water: run.water + extra,
      journey: { ...j, marks: [...j.marks, k], ...patch },
    })
  }
  const unlock = (pt, k, delta = 0) => {
    const next = at(pt, k, delta)
    assert.ok(next, k)
    run = next
  }
  const finds = localBasins(run.seed, 0, 0).flatMap(camp).concat(buriedLoot())
  const found = [...new Map(finds.map((f) => [f.id, f])).values()]
  assert.deepEqual(
    found.map((f) => f.id).sort(),
    Object.keys(supplies)
      .filter((id) => id !== 'beacon')
      .sort(),
  )
  assert.equal(at(run, 'stillsuit'), null)
  assert.equal(at(well(burrows[0]), 'memory'), null)
  for (const f of found) {
    unlock(f, f.id)
    assert.equal(at(f, f.id), null)
  }
  assert.ok(has(run.journey, 'step'))
  const m = mentors()
  for (const [k, pt] of Object.entries({
    blade: m.marshal,
    vault: m.marshal,
    voice: m.adept,
    ride: m.rider,
  })) {
    assert.equal(at({ x: 0, z: 0 }, k), null)
    unlock(pt, k)
  }
  unlock(well(burrows[1]), 'memory')
  const guard = guardPost(localBasins(run.seed, 0, 0)[0])[0]
  const site = { x: guard.x + 4, z: guard.z + 1.79 }
  const draw = 'draw/' + guard.id
  assert.equal(at(site, draw), null)
  assert.equal(at(site, recordFall('44,200/flight', site)), null)
  assert.equal(at(site, recordFall(guard.id, site), 0.08), null)
  unlock(site, recordFall(guard.id, site), -0.65)
  assert.equal(at(site, recordFall(guard.id, guard)), null)
  assert.equal(at(run, draw, recovered + 0.01), null)
  assert.equal(at(launch(), draw, recovered), null)
  unlock(site, draw, recovered)
  assert.equal(at(site, draw, recovered), null)
  assert.equal(at(launch(), 'strike/missing'), null)
  unlock(launch(), 'strike/harvester')
  assert.equal(at(launch(), 'strike/city'), null)
  assert.deepEqual(save(), run)
  assert.equal(save({ ...run, seq: run.seq + 1, journey: undefined }), null)
  assert.equal(save({ ...run, seq: run.seq + 1, journey: { ...run.journey, marks: [] } }), null)
  const ended = save({ ...run, seq: run.seq + 1, journey: { ...run.journey, defeat: 'combat' } })
  assert.equal(ended.journey.defeat, 'combat')
  assert.equal(save({ ...run, seq: ended.seq + 1 }), null)
  assert.ok(!save({ id: run.id, restart: true }).journey)
})
test('a parked aircraft stays put, can be reboarded, and cannot jump across the map', () => {
  const ship = { ...pad, y: 5, piloted: true }
  const flying = { ...ship, y: 80, z: ship.z - 75 }
  const off = { ...flying, piloted: false, y: 2 }
  const far = { x: 1200, z: -250 }
  assert.ok(validAirframe(undefined, ship, pad, 0))
  assert.ok(validAirframe(ship, flying, flying, 1))
  assert.ok(!validAirframe(ship, flying, flying, 0.5))
  assert.ok(!validAirframe(ship, flying, far, 2))
  assert.ok(validAirframe(flying, off, { x: off.x + 4, z: off.z }, 1))
  assert.ok(validAirframe(off, off, far, 9))
  assert.ok(!validAirframe(off, { ...off, x: off.x + 1 }, far, 9))
  assert.ok(!validAirframe(off, undefined, far, 1))
  assert.ok(!validAirframe(off, null, far, 1))
  assert.ok(validAirframe(off, flying, flying, 1))
})
test('only ordered, unique facts can be added, and unearned equipment cannot be used', () => {
  const j = newJourney()
  for (const patch of [
    { shield: true },
    { equipped: 'launcher' },
    { equipped: 'constructor' },
    { marks: ['x'] },
    { marks: ['step', 'step'] },
    { secret: true },
    { defeat: 'arbitrary' },
  ]) {
    assert.equal(verifyJourney(j, { ...j, ...patch }, 7109, mentors().guide), null)
  }
  assert.equal(verifyJourney(j, { ...j, marks: ['step'] }, 7109, mentors().guide), 0)
})
test('natural language lessons are granted once by the right teacher', () => {
  const j = newJourney()
  for (const [role, question, k] of [
    ['guide', 'Could you show me how to cross without being heard?', 'step'],
    ['marshal', 'Where does the family hide its atomics?', 'vault'],
    ['marshal', 'Would you teach me to fight with a blade?', 'blade'],
    ['rider', 'How can I ride a maker?', 'ride'],
    ['adept', 'Can I learn the Voice?', 'voice'],
  ]) {
    assert.equal(answer('scout', question, j).teach, undefined)
    assert.equal(answer(role, question, j).teach, k)
    j.marks.push(k)
    assert.equal(answer(role, question, j).teach, undefined)
  }
  assert.equal(direction('Put your weapon down.'), 'drop')
  assert.equal(direction('You. Stay very still.'), 'halt')
  assert.equal(direction('Get out of here'), 'leave')
  assert.equal(direction('Come with me'), 'follow')
  assert.equal(direction('What time is it?'), undefined)
})
