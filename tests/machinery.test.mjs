import test from 'node:test'
import assert from 'node:assert/strict'
import { START } from '../src/cycle.ts'
import { atBasin, disabledOperation, operation, haulCycle, sweptBed } from '../src/works/operation.ts'
import { chassis, groundRise, escape, engulfing } from '../src/works/disturbance.ts'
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
      }
      if (job.cutting > 0) assert.equal(job.elevation, 0)
      assert.ok(Math.abs(last.x - job.x) < 0.65 && Math.abs(last.carrierX - job.carrierX) < 0.69)
      assert.ok(Math.abs(last.elevation - job.elevation) < 0.42)
      assert.ok(Math.abs(last.cables - job.cables) < 0.34)
      last = job
    }
    assert.deepEqual(last, operation(t))
  }
})
test('treads and the cleared bed stay put through the airborne return flight', () => {
  const state = (t) => sweptBed(operation(START + t), 0)
  assert.ok(state(41).travel > state(33).travel)
  assert.equal(state(75).travel, 106)
  assert.equal(state(121).travel, 106)
  assert.ok(state(121).wake > 0 && state(121).wake < state(75).wake)
  assert.equal(state(121).landing, 0)
  assert.equal(state(168).landing, 1)
  assert.equal(state(168).wake, 0)
  assert.equal(state(196).travel, 0)
  assert.equal(sweptBed(operation(START + 30), 120).wake, 0)
})

test('a disabled crawler settles at the point where it lost power and the two ships separate', () => {
  const loss = START + 117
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
