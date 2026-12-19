import test from 'node:test'
import assert from 'node:assert/strict'
import { START } from '../src/cycle.ts'
import { Terrain } from '../src/terrain.ts'
import { Worm, stakeDistance, validWorm, wormView } from '../src/worm.ts'
import {
  atBasin,
  crawler,
  operation,
  pickup,
  cuttingSignal,
  thumperTarget,
} from '../src/works/operation.ts'
import { catchesHarvester, chassis, engulfing } from '../src/works/disturbance.ts'

const sand = { rock: false, worm: 1, drum: 0 }
const flat = { conditions: () => sand, sample: () => 0, sandWeight: () => 1 }
const observer = { x: 400, z: -400, free: true }
const field = (a = 0) => ({ x: 31, z: 163, cos: Math.cos(a), sin: Math.sin(a) })
const machine = (site) => ({ site, offset: 0, stopped: false, grounded: false })

test('lining up the deck uses its angle, current cut and ground contact', () => {
  for (const a of [0, 0.65, Math.PI / 2, -2.88]) {
    const site = field(a)
    const engine = { ...machine(site), offset: 18 }
    const at = (time, cross = 0, distance = 220) => ({
      ...atBasin(site, operation(time, engine.offset).x + crawler.centre + cross, -distance),
      yaw: -a,
    })
    const face = at(START)
    const onLine = (p, m = engine, time = START) => thumperTarget([m], p, time)
    assert.ok(onLine(at(START, 56)))
    assert.ok(onLine(at(START, 91)))
    assert.equal(onLine(at(START, -58)), undefined)
    assert.equal(onLine(at(START, 174)), undefined)
    assert.equal(onLine(at(START, 0, 451)), undefined)
    assert.equal(onLine({ ...face, yaw: face.yaw + Math.PI }), undefined)
    for (const key of ['grounded', 'stopped'])
      assert.equal(onLine(face, { ...engine, [key]: true }), undefined)
    const air = START + 140
    assert.equal(onLine(at(air), engine, air), undefined)
    const load = onLine(face)
    assert.deepEqual(
      load.at(42),
      atBasin(site, operation(START + 42, engine.offset).x + crawler.centre, 0),
    )
    // Even a slow worm stays on the pickup side while the carry-all flies back.
    assert.deepEqual(load.at(163), atBasin(site, operation(START + pickup).x + crawler.centre, 0))
    const next = START + 250
    assert.deepEqual(
      onLine(at(next), engine, next).at(50),
      atBasin(site, operation(next + 50, engine.offset).x + crawler.centre, 0),
    )
  }
})

test('a thumper checks the route behind the stake and the crossing ahead before committing', () => {
  const p = { x: 0, z: 0, yaw: 0 }
  const worm = new Worm(7109)
  const blocked = (at) => ({
    ...flat,
    conditions: (_x, z) => (Math.abs(z - at) < 2 ? { rock: true, worm: 0 } : sand),
  })
  const target = () => ({ x: 0, z: 210 })
  for (const z of [-160, 130]) {
    assert.match(worm.plant(blocked(z), p, 100, target), /bearing/)
    assert.equal(worm.state.count, 0)
  }
  assert.equal(worm.plant(blocked(350), p, 100, target), undefined)
  const w = worm.state.charges[0]
  assert.ok(w.z < 0 && w.dz > 0 && w.runout > 180)
  assert.ok(validWorm(worm.state))
  for (const patch of [{ runout: -1 }, { runout: Infinity }, { runout: 700 }, { thumper: false }])
    assert.equal(validWorm({ ...worm.state, charges: [{ ...w, ...patch }] }), false)
})

test('the bite can catch the end of a rotated crawler, but a near miss, high load or small mouth is safe', () => {
  const op = { x: 9, elevation: 0 }
  for (const a of [0, -0.37, Math.PI / 2, 2.54]) {
    const site = field(a)
    const centre = atBasin(site, op.x, 0)
    const at = (u, v, radial) => ({
      ...atBasin(site, op.x + u, v),
      r: 27,
      dx: -site.sin,
      dz: site.cos,
      bites: true,
      radial,
      elapsed: 1.6,
      stroke: 0.51,
    })
    for (const radial of [true, false]) {
      const lip = at(55, -21, radial)
      assert.equal(engulfing(lip, centre.x, centre.z, 9), false)
      assert.ok(catchesHarvester(lip, site, op))
      assert.ok(catchesHarvester(at(-51, -21, radial), site, op))
      assert.equal(catchesHarvester(at(90, -21, radial), site, op), false)
      assert.equal(catchesHarvester(at(54, -50, radial), site, op), false)
      assert.equal(catchesHarvester(lip, site, { ...op, elevation: 11 }), false)
      for (const patch of [{ r: 23 }, { bites: false }])
        assert.equal(catchesHarvester({ ...lip, ...patch }, site, op), false)
      if (radial) assert.equal(chassis(site, op.x, 0, 1.6, [{ ...lip, fade: 0 }], flat).hidden, false)
    }
  }
})

test('both attacks cross the planted stake and reach a moving harvester after a save on the spice field', () => {
  const terrain = new Terrain(7109, undefined, -160, 320)
  const site = terrain.sites.find((s) => s.x === -173)
  const face = { x: -95, z: 238, yaw: -0.92 }
  // From this side of the field, the first apparently open route grazes
  // a thin shelf at (-700, -210). A point-only trace dives 700 m early.
  const yaw = Math.PI / 6
  const deck = atBasin(site, operation(START + 5).x, 0)
  const shelf = { x: deck.x - 85 * Math.sin(yaw), z: deck.z - 85 * Math.cos(yaw), yaw }
  const strikes = new Set()
  for (const [p, count, now] of [
    [face, 0, START + 4],
    [face, 5, START + 4],
    [shelf, 2, START + 5],
  ]) {
    const target = thumperTarget([machine(site)], p, now)
    let worm = new Worm(7109, { pressure: 0, charges: [], count })
    assert.equal(worm.plant(terrain, p, 100, target.at), undefined)
    const start = worm.state.charges[0]
    assert.ok(start.runout > 100)
    assert.ok(start.dx * Math.sin(p.yaw) + start.dz * Math.cos(p.yaw) >= Math.cos(Math.PI / 12))
    const stake = (w) => {
      assert.ok(Math.abs(w.x + w.dx * stakeDistance(w) - p.x - 1.5 * Math.sin(p.yaw)) < 1e-5)
      assert.ok(Math.abs(w.z + w.dz * stakeDistance(w) - p.z - 1.5 * Math.cos(p.yaw)) < 1e-5)
    }
    stake(start)
    let contact = false
    for (let step = 1; step < 2400; step++) {
      worm.advance(0.05, terrain, observer, 0)
      if (step === 500) worm = new Worm(7109, JSON.parse(JSON.stringify(worm.state)))
      const w = worm.state.charges[0]
      assert.ok(w && !w.dive)
      if (step % 100 === 0) stake(w)
      if (!w.locked) continue
      const view = wormView(w, terrain, observer)
      const job = operation(now + w.age)
      if (!catchesHarvester(view, site, job)) continue
      assert.ok(stakeDistance(w) < 0 && job.cutting > 0)
      strikes.add(view.radial)
      contact = true
      break
    }
    assert.ok(contact && validWorm(worm.state))
  }
  assert.equal(strikes.size, 2)
})

test('a running cutter draws both kinds of natural charge off a runner, without moving a planted strike', () => {
  const m = machine(field())
  const p = { x: -180, z: 0, yaw: 0 }
  const signal = (t) => cuttingSignal([m], p, START + t)
  assert.equal(signal(0), undefined)
  assert.equal(signal(120), undefined)
  assert.equal(cuttingSignal([m], { x: -1200, z: -100 }, START + 30), undefined)
  for (const key of ['stopped', 'grounded'])
    assert.equal(cuttingSignal([{ ...m, [key]: true }], p, START + 30), undefined)
  for (const below of [true, false]) {
    const charge = {
      x: -180,
      z: -970,
      dx: 0,
      dz: 1,
      radius: 47,
      age: 0,
      dive: 0,
      remaining: 970,
      speed: 32,
      strikeAt: 38,
      locked: false,
      below,
    }
    const w = new Worm(12, { count: 1, charges: [charge], pressure: 0 })
    let contact = false
    const chase = w.state.charges[0]
    for (let i = 0; i < 850; i++) {
      const t = 12 + i * 0.05
      w.advance(0.05, flat, p, 4, 0, false, signal(t))
      w.state.pressure = 0
      const view = wormView(chase, flat, p)
      if (catchesHarvester(view, m.site, operation(START + t))) {
        contact = true
        break
      }
    }
    assert.ok(!w.caught && contact && chase.trackingCutter && validWorm(w.state))
    const planted = new Worm(12, {
      count: 1,
      charges: [
        {
          ...charge,
          dx: 0,
          dz: 1,
          age: 0,
          locked: false,
          remaining: 970,
          z: -970,
          x: -180,
          trackingCutter: undefined,
          thumper: true,
        },
      ],
      pressure: 0,
    })
    planted.advance(0.05, flat, p, 4, 0, false, signal(30))
    assert.equal(planted.state.charges[0].dx, 0)
  }
})
