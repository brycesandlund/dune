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
