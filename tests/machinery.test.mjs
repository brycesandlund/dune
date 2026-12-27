import test from 'node:test'
import assert from 'node:assert/strict'
import { START } from '../src/cycle.ts'
import { cutting } from '../src/works/machinery.ts'
import { Worm, wormView, biteScale } from '../src/worm.ts'
import {
  atBasin,
  cutEnds,
  disabledOperation,
  operation,
  haulCycle,
  sweptBed,
  pickupVisit,
  extractionLead,
} from '../src/works/operation.ts'
import { catchesHarvester, chassis, groundRise, escape, engulfing } from '../src/works/disturbance.ts'
import { foundation, resolve, obstruction } from '../src/works/space.ts'
import { section, surgeSlice } from '../src/surge.ts'

const plain = { sample: () => 0, sandWeight: () => 1 }
const site = { x: 0, z: 0, cos: 1, sin: 0 }
const crest = {
  x: 0,
  z: 0,
  dx: 0,
  dz: 1,
  r: 50,
  fade: 1,
  lift: 1,
  speed: 27,
  bites: true,
  radial: false,
  range: 390,
  height: 0,
}
test('every extraction locks the sling above its cargo before moving it, including across midnight', () => {
  for (const t of [START, 0, 3600, START + haulCycle * 7]) {
    let last = operation(t)
    for (let i = 1; i <= 10 * haulCycle; i++) {
      const job = operation(t + i / 10)
      if (job.elevation > 0) {
        assert.equal(job.x, job.carrierX)
        assert.equal(job.clampLine, 1)
        assert.equal(job.cables, 19)
        assert.equal(job.cutting, 0)
        assert.equal(job.drive, last.drive)
      }
      if (job.cutting > 0) assert.equal(job.elevation, 0)
      // 106 m on the ground, then the much faster airborne return.
      const speed = Math.abs(last.x - job.x) * 10
      assert.ok(job.drive >= last.drive)
      if (job.cutting > 0) assert.ok(Math.abs(job.drive - last.drive - job.x + last.x) < 1e-10)
      assert.ok(speed <= (last.elevation || job.elevation ? 4.42 : 1.63))
      assert.ok(Math.abs(last.carrierX - job.carrierX) < 0.45)
      assert.ok(Math.abs(last.elevation - job.elevation) < 0.28)
      assert.ok(Math.abs(last.cables - job.cables) < 0.34)
      last = job
    }
    const start = operation(t)
    assert.ok(Math.abs(last.drive - start.drive - 106) < 1e-10)
    assert.deepEqual({ ...last, drive: start.drive }, start)
  }
})
test('treads and the cleared bed stay put through the airborne return flight', () => {
  const state = (t) => sweptBed(operation(START + t), 0)
  assert.ok(state(41).travel > state(33).travel)
  assert.equal(state(cutEnds).travel, 106)
  assert.equal(state(166).travel, 106)
  assert.ok(state(166).wake > 0 && state(166).wake < state(cutEnds).wake)
  assert.equal(state(166).landing, 0)
  assert.equal(state(240).landing, 1)
  assert.equal(state(240).wake, 0)
  assert.equal(state(haulCycle).travel, 0)
  assert.equal(sweptBed(operation(START + 30), 120).wake, 0)
})

test('the same rising mouth encloses the late crawler and misses the high load', () => {
  const desert = { ...plain, conditions: () => ({ rock: false, worm: 1 }) }
  const observer = { free: true, x: 0, z: -200 }
  const basin = { x: -173, z: 322, cos: Math.cos(0.26), sin: Math.sin(0.26) }
  const target = atBasin(basin, 53, 0)
  for (const rescued of [true, false])
    for (const fps of [20, 60, 120]) {
      let worm = new Worm(7109)
      assert.ok(worm.extraction(desert, target, extractionLead, 88))
      const start = pickupVisit(rescued)
      let lost = Infinity,
        end = Infinity,
        seen = false
      for (let frame = 1; frame <= fps * (extractionLead + 8); frame++) {
        worm.advance(1 / fps, desert, observer, 0)
        const time = start + frame / fps
        const mouth = wormView(worm.state.charges[0], desert, observer)
        const op = disabledOperation(time, 0, lost, Infinity)
        if (catchesHarvester(mouth, basin, { ...op, elevation: 0 })) seen = true
        if (catchesHarvester(mouth, basin, op)) lost = Math.min(time, lost)
        const truck = chassis(basin, op.x, op.elevation, time - lost, [mouth], desert)
        if (rescued) assert.equal(truck.hidden, false)
        else if (Number.isFinite(lost)) {
          if (time - lost < 2) assert.ok(!truck.hidden && truck.height > -42)
          if (truck.hidden) {
            assert.equal(mouth.closure, 1)
            assert.ok(truck.height < -80)
            end = Math.min(end, time)
          } else assert.equal(end, Infinity)
        }
        if (frame === fps * (extractionLead + 1)) worm = new Worm(7109, structuredClone(worm.state))
      }
      assert.ok(seen)
      if (rescued) assert.equal(lost, Infinity)
      else {
        assert.ok(Math.abs(lost - start - extractionLead) < 0.06)
        assert.ok(Math.abs(end - lost - 1.23 * biteScale(88)) < 0.06)
      }
    }
})

test('a disabled crawler settles at the point where it lost power and the two ships separate', () => {
  const loss = START + 167
  const job = operation(loss)
  assert.equal(job.elevation, 56)
  assert.equal(disabledOperation(loss + 1, 0, loss, Infinity).elevation, 51.1)
  const down = disabledOperation(loss + 28, 0, loss, Infinity)
  assert.equal(down.x, job.x)
  assert.equal(down.elevation, 0)
  assert.equal(down.cables, 0)
  assert.ok(down.clearance > 100)
  const wreck = disabledOperation(loss + 28, 0, Infinity, loss)
  assert.equal(wreck.elevation, 0)
  assert.ok(wreck.clearance >= 30 && wreck.clearance < 40)
  assert.deepEqual(wreck, disabledOperation(loss + haulCycle * 5, 0, Infinity, loss))
})
test('the same rotated industrial opening admits a runner, a sightline and an unobstructed shot', () => {
  const { solid, boxes } = foundation(4)
  solid(0, 5, 10, 1, 10, 3)
  solid(4, 5, 2, 1, 3)
  for (const a of [0, 0.11, -0.13, Math.PI / 2, Math.PI]) {
    const base = { x: 999, z: -990, cos: Math.cos(a), sin: Math.sin(a) }
    const shed = { site: base, boxes, reach: 12 }
    const beam = { x: -base.sin, y: 0, z: base.cos }
    const ray = (x, y) => obstruction({ ...atBasin(base, x, 0), y }, beam, 60, shed)
    assert.equal(ray(0, 5.7), 60)
    assert.ok(Math.abs(ray(0, 8) - 4.5) < 1e-10)
    assert.ok(Math.abs(ray(4, 5.7) - 4.5) < 1e-10)
    const step = (x) => ({ ...atBasin(base, x, 4.41), y: 4 })
    assert.equal(resolve(step(0), shed), false)
    assert.equal(resolve(step(4), shed), true)
  }
})
test('the chassis responds on its six contacts, decouples in flight and disappears only after it sinks', () => {
  const foot = chassis(site, 36, 0, 0, [crest], plain)
  assert.ok(foot.height > 1 && foot.roll > 0.05 && Math.abs(foot.pitch) > 0.01)
  assert.equal(groundRise([crest], { sandWeight: () => 0 }, 63, 0), 0)
  assert.equal(chassis(site, 36, 20, 0, [crest], plain).height, 0)
  assert.equal(chassis(site, 36, 0, 0.75, [crest], plain).hidden, false)
  assert.equal(chassis(site, 36, 0, 1.6, [crest], plain).hidden, true)
  assert.ok(engulfing(crest, 0, 0) && !engulfing(crest, 56, 0))
  assert.ok(engulfing(crest, 56, 0, 15) && !engulfing({ ...crest, bites: false }, 0, 0))
  assert.ok(escape([crest], -13, 60).x < -13)
  assert.equal(escape([crest], 39, -43), undefined)
})
test('displaced sand follows the two shoulders, leaves space for the mouth and keeps concurrent fields isolated', () => {
  const size = section ** 2 * 4
  const buf = new Uint8Array(size * 2)
  const at = (side, front, channel = 1) =>
    buf[
      4 *
        (Math.round((0.72 + front / 6) * (section - 1)) * section +
          Math.round((0.5 + side / 6) * (section - 1))) +
        channel
    ]
  surgeSlice(buf, 0, crest, plain)
  assert.ok(at(1.48, -0.97) > 218 && at(-1.48, -0.97) > 218)
  assert.ok(at(0, 0.92) > 146 && at(0, 0) < 4 && at(0, -2) < 4)
  const h = at(1.48, -0.97, 0)
  surgeSlice(buf, 0, crest, { sample: () => 15 })
  assert.ok(at(1.48, -0.97, 0) - h > 20)
  const copy = buf.slice(0, size)
  const radial = { ...crest, radial: true, elapsed: 0.5 }
  surgeSlice(buf, 1, radial, plain)
  assert.ok(buf.slice(size).some((n) => n > 215))
  surgeSlice(buf, 1, { ...radial, elapsed: -1.1 }, plain)
  assert.ok(buf.slice(size).every((n) => !n))
  assert.deepEqual(buf.slice(0, size), copy)
  surgeSlice(buf, 0, radial, plain)
  assert.ok(at(0, 0) === 0 && at(1.05, 0) > 205)
  surgeSlice(buf, 0, { ...crest, range: 5000 }, plain)
  assert.ok(buf.every((n) => !n))
})

test('a live cutter draws one independent approach per cut even if streamed in late', () => {
  const desert = { ...plain, conditions: () => ({ rock: false, worm: 1 }), seed: 7109 }
  const time = (n, s) => START + n * haulCycle + s
  const machine = { site, offset: 0 }
  let calls = 0,
    early = 0,
    late = 0
  for (let i = 0; i < 320; i++) {
    const worm = new Worm(7109)
    cutting(desert, [machine], worm, time(i, 53.01), 0.04)
    const w = worm.state.charges[0]
    if (!w) continue
    calls++
    assert.ok(w.harvest && w.below)
    const arrival = 53.01 + w.remaining / w.speed
    if (arrival < 112) early++
    if (arrival > 121) late++
    // Repeated observations, other clients and a stopped crawler cannot add calls.
    worm.state.charges.length = 0
    cutting(desert, [machine, { site, offset: 0, stopped: true }], worm, time(i, 64), 0.04)
    assert.equal(worm.state.charges.length, 0)
    cutting(desert, [{ site, offset: 0 }], worm, time(i, 72), 0.04)
    const arrived = worm.state.charges[0]
    assert.ok(Math.abs(72 + arrived.remaining / arrived.speed - arrival) < 1e-6)
    assert.equal(worm.extraction(desert, atBasin(site, 53, 0), 42, 76), false)
    assert.ok(worm.extraction(desert, atBasin(site, 1900, 0), 42, 76))
  }
  assert.ok(calls >= 185 && calls <= 255)
  assert.ok(early > 60 && late > 24)
})
