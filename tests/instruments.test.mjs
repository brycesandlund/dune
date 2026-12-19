import assert from 'node:assert/strict'
import test from 'node:test'
import { DAY, nextHorizon, hydrationEstimate, waterRate } from '../src/cycle.ts'
import { Exploration, CELL, cellKey, validVisit } from '../src/exploration.ts'
import { district, equipment, labels, station } from '../src/sites.ts'
import { zoomRadius } from '../src/paracompass.ts'
import { runStore } from '../runs.mjs'

test('the chronometer switches to the next crossing at both horizons and wraps overnight', () => {
  for (const day of [0, 1, 354]) {
    const dawn = (day + 0.25) * DAY
    const dusk = (day + 0.75) * DAY
    assert.equal(nextHorizon(day * DAY), 'Sunrise 06:00')
    assert.equal(nextHorizon(dawn - 0.01), 'Sunrise 06:00')
    assert.equal(nextHorizon(dawn), 'Sunset 18:00')
    assert.equal(nextHorizon(dusk - 0.01), 'Sunset 18:00')
    assert.equal(nextHorizon(dusk), 'Sunrise 06:00')
  }
})

test('monitor uses real play time at current loss, including low water and suspended drain', () => {
  assert.equal(hydrationEstimate(0.45, 0.03 / 60), '≈15 min left')
  assert.equal(hydrationEstimate(0.45, 0.005 / 60), '≈1h 30m left')
  assert.equal(hydrationEstimate(0.01, 0.03 / 60), '≈20 sec left')
  assert.equal(hydrationEstimate(0.01, 0), 'Paused')
  const rate = waterRate(60, 1, 6.6)
  assert.equal(hydrationEstimate(rate * 123, rate), '≈2 min left')
})

test('the starting district always has five independent finds around the original water post', () => {
  for (const seed of [7109, 1, 123, 87139, 2147483646]) {
    const [water, ...items] = district(seed, 0, 0)
    assert.deepEqual(water, { id: '0,0', ...station(seed, 0, 0) })
    assert.deepEqual(items.map((s) => s.item).sort(), Object.keys(labels).sort())
    assert.deepEqual(district(seed, 0, 0), [water, ...items])
    for (const [index, site] of items.entries()) {
      assert.ok(Math.hypot(site.x - water.x, site.z - water.z) < 90)
      assert.ok(Math.max(Math.abs(site.x), Math.abs(site.z)) < 220)
      for (const other of items.slice(index + 1))
        assert.ok(Math.hypot(site.x - other.x, site.z - other.z) > 18)
    }
  }
  assert.deepEqual(equipment(['-2,5']), {
    scope: false,
    thumper: false,
    thermometer: true,
    paracompass: false,
    hydration: false,
    chronometer: false,
  })
})

test('route cells survive revisits and reloads and stay distinct across the world', () => {
  const route = new Exploration()
  for (const x of [-1e6, -CELL, 0, CELL, 1e6]) {
    for (const z of [-1e6, -CELL, 0, CELL, 1e6]) {
      route.visit(x, z)
      assert.ok(validVisit(route.route.at(-1), x, z, 0))
    }
  }
  const restored = new Exploration(route.route.slice())
  restored.visit(1, -1)
  assert.equal(restored.route.length, 25)
  assert.deepEqual(restored.cells, route.cells)
  assert.equal(validVisit(1.23, 0, 0, 1), false)
  assert.equal(validVisit(cellKey(100, -100), 0, 0, 5), false)
})

test('server preserves pre-compass travel and independent equipment, then resets both on death', (t) => {
  const store = runStore(':memory:')
  t.after(() => store.close())
  const save = (change) => store.update('gear', change)
  const run = save()
  const seen = new Exploration()
  seen.visit(run.x, run.z)
  const progress = save({ ...run, seq: 1, visits: seen.route, water: 0.5 })
  assert.deepEqual(progress.explored, seen.route)
  const [, ...items] = district(run.seed, 0, 0)
  const first = items.find((s) => s.item === 'paracompass')
  const pickup = { ...progress, seq: 2, found: [first.id] }
  assert.equal(save(pickup), null)
  const near = { ...pickup, x: first.x, z: first.z, time: run.time + 30 }
  assert.equal(save({ ...near, water: 0.51 }), null)
  assert.equal(save({ ...near, found: ['unknown:0,0'] }), null)
  assert.equal(save({ ...near, visits: [cellKey(500, 0)] }), null)
  seen.visit(first.x, first.z)
  const acquired = save({ ...near, visits: seen.route })
  assert.deepEqual(acquired.explored, seen.route)
  assert.deepEqual(equipment(acquired.found), {
    scope: false,
    thumper: false,
    paracompass: true,
    thermometer: false,
    chronometer: false,
    hydration: false,
  })
  // A pagehide request can include cells from an overlapping checkpoint.
  const repeat = save({ ...acquired, seq: 3, visits: seen.route, explored: [] })
  assert.deepEqual(repeat.explored, seen.route)
  const duplicate = Array.from({ length: 100 }, (_, i) => district(run.seed, i + 1, 0)[1]).find(
    (s) => s.item === first.item,
  )
  assert.equal(
    save({ ...repeat, seq: 4, x: duplicate.x, z: duplicate.z, found: [first.id, duplicate.id] }),
    null,
  )
  let state = repeat
  for (const item of items.filter((s) => s !== first)) {
    state = save({
      ...state,
      seq: state.seq + 1,
      x: item.x,
      z: item.z,
      found: [...state.found, item.id],
    })
  }
  assert.deepEqual(save(), state)
  assert.deepEqual(equipment(state.found), {
    scope: true,
    thumper: true,
    paracompass: true,
    thermometer: false,
    chronometer: true,
    hydration: true,
  })
  save({ ...state, seq: state.seq + 1, water: 0 })
  const next = save({ id: run.id, restart: true })
  assert.deepEqual(next.found, [])
  assert.deepEqual(next.explored, [])
})

test('paracompass normalizes wheel units, reverses small scrolls and bounds large ones', () => {
  const start = 90
  const closer = zoomRadius(start, -96, 0)
  assert.ok(closer < start)
  assert.equal(zoomRadius(start, -3, 1), closer)
  assert.ok(Math.abs(zoomRadius(closer, 96, 0) - start) < 0.0001)
  let low = start,
    high = start
  for (let i = 0; i < 10; i++) {
    low = zoomRadius(low, -1, 2)
    high = zoomRadius(high, 1, 2)
  }
  assert.equal(low, 45)
  assert.equal(high, 270)
})

test('the scope preserves the paracompass bearing and magnifies the projection at every power', async () => {
  const { lensFov, bearingLabel, powers } = await import('../src/fieldTools.ts')
  const { northRotation } = await import('../src/paracompass.ts')
  assert.equal(bearingLabel(-northRotation), '000° N')
  assert.equal(bearingLabel(-northRotation - Math.PI / 2), '270° W')
  assert.deepEqual(powers, [2, 4, 8])
  for (const zoom of [1, ...powers]) {
    const projection = lensFov(1.08, zoom)
    assert.ok(Math.abs(Math.tan(1.08 / 2) / Math.tan(projection / 2) - zoom) < 1e-6)
  }
})

test('a planted call needs the recovered device and resumes at the same point after a checkpoint', async (t) => {
  const { Worm } = await import('../src/worm.ts')
  const store = runStore(':memory:')
  t.after(() => store.close())
  const save = (change) => store.update('planted', change)
  const run = save()
  const find = district(run.seed, 0, 0).find((s) => s.item === 'thumper')
  const worm = new Worm(run.seed)
  const terrain = { sample: () => 0, conditions: () => ({ worm: 1, drum: 0, rock: false }) }
  worm.plant(terrain, run, 80)
  assert.ok(worm.state.charges[0]?.thumper)
  assert.equal(save({ ...run, seq: 1, worm: worm.state }), null)
  const acquired = save({ ...run, x: find.x, z: find.z, seq: 1, found: [find.id] })
  assert.ok(acquired)
  const planted = save({ ...acquired, seq: 2, worm: worm.state })
  assert.ok(planted)
  assert.deepEqual(save().worm, worm.state)
  // A second call can carry beyond its stake. Both anchors must survive.
  const p = { ...acquired, yaw: Math.PI / 2 }
  assert.equal(
    worm.plant(terrain, p, 100, () => ({ x: p.x + 170, z: p.z })),
    undefined,
  )
  const [first, second] = worm.state.charges
  assert.equal(first.runout, undefined)
  assert.ok(second.runout > 160)
  assert.ok(save({ ...planted, seq: 3, worm: worm.state }))
  assert.deepEqual(save().worm, worm.state)
})
