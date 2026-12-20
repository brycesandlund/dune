import { test } from 'node:test'
import assert from 'node:assert/strict'
import { session } from '../src/session.ts'
import { runStore } from '../runs.mjs'
import { district } from '../src/sites.ts'
import { newJourney } from '../src/journey.ts'
import { Worm } from '../src/worm.ts'

// Drop a request on its way to SQLite and another on the way back.
test('retry restores an ordered series of finds and commits death only once', async (t) => {
  const db = runStore(':memory:')
  t.after(() => db.close())
  let offline = false,
    loseReply = false
  const sent = []
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, '/api/run')
    if (offline) throw new Error('offline')
    const packet = options.body && JSON.parse(options.body)
    if (packet) sent.push(packet)
    const row = db.update('player', packet)
    if (loseReply) {
      loseReply = false
      throw new Error('reply interrupted')
    }
    return Response.json(row, { status: row ? 200 : 409 })
  })
  const account = await session()
  const run = account.run
  const worm = new Worm(run.seed)
  const get = () => db.update('player')
  const p = { ...district(run.seed, 0, 0)[0], yaw: 0, pitch: 0.25 }
  const life = { time: run.time + 5, water: 0.65 }
  run.journey = newJourney()
  offline = true
  run.found.push(p.id)
  await account.save(p, life, worm)
  assert.equal(account.failed, true)
  Object.assign(p, district(run.seed, 0, 0)[1])
  run.found.push(p.id)
  life.time += 37
  assert.equal(get().seq, 0)
  offline = false
  loseReply = true
  await account.save(p, life, worm)
  assert.equal(get().seq, 1)
  assert.equal(get().found.length, 1)
  assert.equal(account.failed, true)
  life.time += 2
  const pending = account.save(p, life, worm)
  run.journey.defeat = 'combat'
  await Promise.all([pending, account.save(p, life, worm)])
  assert.equal(account.failed, false)
  assert.equal(get().seq, 4)
  assert.deepEqual(get().found, run.found)
  assert.equal(get().journey.defeat, 'combat')
  assert.equal(sent[0].receipt, sent[1].receipt)
  assert.equal(db.update('player', { ...sent[0], seq: 8 }), null)
  await account.restart()
  assert.notEqual(get().id, run.id)
  assert.equal(db.update('player', sent[4]), null)
})

test('damage deltas survive retry and reload, without repairing an older wall', async (t) => {
  const db = runStore(':memory:')
  t.after(() => db.close())
  const sent = []
  let fail = false
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    const packet = options?.body && JSON.parse(options.body)
    if (packet) sent.push(structuredClone(packet))
    const row = db.update('wall', packet)
    if (fail) {
      fail = false
      throw new Error('interrupted')
    }
    return Response.json(row, { status: row ? 200 : 409 })
  })
  const account = await session()
  const { run } = account
  const worm = new Worm(run.seed)
  const life = { time: run.time + 1, water: run.water }
  run.journey = newJourney()
  run.journey.damage = { 'a0.83': 51, 'y-920,186.3': 101 }
  fail = true
  await account.save(run, life, worm)
  assert.equal(account.failed, true)
  run.journey.damage['a0.83'] = 100
  life.time += 2
  await account.save(run, life, worm)
  assert.equal(account.failed, false)
  assert.deepEqual(sent[1], sent[0], 'retry reuses the frozen delta and receipt')
  assert.deepEqual(sent[2].impacts, { 'a0.83': 100 })
  assert.equal(sent[2].journey.damage, undefined)
  const restored = await session()
  assert.deepEqual(restored.run.journey, run.journey)
  await restored.save(restored.run, life, worm)
  assert.deepEqual(sent.at(-1).impacts, {})
  const row = db.update('wall')
  const packet = { ...row, seq: row.seq + 1, receipt: undefined, journey: newJourney() }
  for (const impacts of [
    { 'a0.83': 58 },
    { 'a0.83': 102 },
    { bad: 1 },
    [55],
    { 'g0.17': 2.5 },
    null,
    undefined,
  ]) {
    assert.equal(db.update('wall', { ...packet, impacts }), null)
  }
  assert.equal(db.update('wall', { ...packet, impacts: { 'a0.83': 101 } }).journey.damage['a0.83'], 101)
})
