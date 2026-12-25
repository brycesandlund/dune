import test from 'node:test'
import assert from 'node:assert/strict'
import { runStore } from '../runs.mjs'
import { station, reserve, district } from '../src/sites.ts'
import { Worm, maxWorms } from '../src/worm.ts'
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
  assert.equal(next.water, run.water)
  assert.deepEqual(next.found, [])
  assert.equal(save({ ...progress, seq: 5 }), null)
  assert.deepEqual(save(), next)
})

test('a fresh run starts full and must visit a flag to refill after travel', (t) => {
  const store = runStore(':memory:')
  t.after(() => store.close())
  const run = store.update('ridge')
  assert.equal(run.water, 1)
  const thirsty = store.update('ridge', { ...run, seq: 1, water: 0.6 })
  const atFlag = { ...thirsty, seq: 2, ...station(run.seed, 0, 0), time: run.time + 16 }
  const water = thirsty.water + reserve
  assert.ok(water < 1)
  assert.equal(store.update('ridge', { ...atFlag, water }), null)
  const pickup = store.update('ridge', { ...atFlag, water, found: ['0,0'] })
  assert.equal(pickup.water, water)
  assert.equal(store.update('ridge', { ...pickup, seq: 3, water: 1 }), null)
  assert.equal(store.update('ridge').water, water)
})

test('checkpoints validate gear and motion for every active worm before accepting the group', (t) => {
  const store = runStore(':memory:')
  t.after(() => store.close())
  const save = (change) => store.update('concurrent', change)
  const run = save()
  const terrain = { sample: () => 0, conditions: () => ({ worm: 1, drum: 0, rock: false }) }
  const worm = new Worm(run.seed)
  worm.summon(terrain, run)
  assert.equal(worm.plant(terrain, run, 250), undefined)
  const [natural, bait] = worm.state.charges
  assert.equal(save({ ...run, seq: 1, worm: worm.state }), null)
  const find = district(run.seed, 0, 0).find((site) => site.item === 'thumper')
  const equipped = save({ ...run, x: find.x, z: find.z, found: [find.id], seq: 1 })
  const progress = { ...equipped, seq: 2, worm: worm.state }
  for (const charges of [
    null,
    [natural, null],
    [natural, { ...bait, speed: NaN }],
    [natural, { ...bait, thumper: 1 }],
    Array(maxWorms + 1).fill(natural),
    Array(maxWorms).fill(bait),
  ]) {
    assert.equal(save({ ...progress, worm: { ...worm.state, count: 10, charges } }), null)
    assert.deepEqual(save(), equipped)
  }
  assert.ok(save(progress))
  const loaded = new Worm(run.seed, save().worm)
  assert.equal(loaded.state.charges.length, 2)
  for (let i = 0; i < 20 * 30; i++) {
    worm.advance(1 / 30, terrain, run, 0)
    loaded.advance(1 / 30, terrain, run, 0)
  }
  assert.deepEqual(loaded.state, worm.state)
})
