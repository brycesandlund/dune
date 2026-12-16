import test from 'node:test'
import assert from 'node:assert/strict'
import { runStore } from '../runs.mjs'
import { station, reserve } from '../src/sites.ts'
test('one anonymous session cannot rewind, duplicate supplies or revive a retired run', (t) => {
  const store = runStore(':memory:')
  t.after(() => store.close())
  const save = (change) => store.update('one', change)
  const run = save()
  assert.notEqual(store.update('another').id, run.id)
  assert.equal(save({ ...run, restart: true }), null)
  const progress = { ...run, time: run.time + 500, water: 0.42, seq: 1 }
  assert.deepEqual(save(progress), progress)
  assert.equal(save({ ...run, seq: 2 }), null)
  assert.equal(save({ ...progress, seq: 2, water: 0.99 }), null)
  const supply = { ...progress, seq: 2, water: 0.42 + reserve, found: ['0,0'] }
  assert.equal(save(supply), null)
  const near = { ...supply, ...station(run.seed, 0, 0) }
  assert.deepEqual(save(near), near)
  assert.equal(save({ ...near, seq: 3, water: 0.95, found: ['0,0', '0,0'] }), null)
  assert.deepEqual(save(), near)
  assert.equal(save({ ...near, seq: 3, water: 0 }).water, 0)
  assert.equal(save({ ...near, seq: 4 }), null)
  const next = save({ id: run.id, restart: true })
  assert.notEqual(next.id, run.id)
  assert.equal(next.water, 1)
  assert.deepEqual(next.found, [])
  assert.equal(save({ ...progress, seq: 5 }), null)
  assert.deepEqual(save(), next)
})
