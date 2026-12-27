import test from 'node:test'
import assert from 'node:assert/strict'
import { generateName, restoredName, travellerName, validAppearance } from '../src/people/names.ts'
import { stickDirection } from '../src/thumbstick.ts'
import { renderSize, autoLimits } from '../src/resolution.ts'
import { Room } from '../server/room.ts'
import { GRACE_MS, REVIVE_MS } from '../src/online/protocol.ts'

test('each prompt generates one Fremen name. Only a valid code and clothing travel with the player', () => {
  for (const sex of ['man', 'woman']) {
    for (const idea of [
      '',
      'short and swift',
      'fierce storm',
      'A silent hunter',
      'River water',
      'sun and rock',
      '⛰️',
      'PlayerName',
    ]) {
      const nameCode = generateName(sex, idea)
      assert.equal(nameCode, generateName(sex, '  ' + idea.toUpperCase() + ' '))
      assert.notEqual(nameCode, generateName(sex, idea, 0, nameCode))
      const name = travellerName(sex, nameCode)
      assert.match(name, /^[A-Z][a-z]+$/)
      assert.notEqual(name, idea)
      assert.equal(travellerName(sex, restoredName(sex, name)), name)
      assert.ok(validAppearance({ nameCode, outfit: 95 }, sex))
      assert.ok(!validAppearance({ nameCode, name, outfit: 0 }, sex))
      assert.ok(new Set(Array.from({ length: 10 }, (_, i) => generateName(sex, idea, i))).size > 5)
    }
    assert.notEqual(travellerName(sex, restoredName(sex, 'Nickname')), 'Nickname')
    for (let outfit = 0; outfit < 96; outfit++)
      assert.ok(validAppearance({ nameCode: 120, outfit }, sex))
    for (const nameCode of [-1, 1.1, 1e9, undefined, '1', NaN])
      assert.ok(!validAppearance({ nameCode, outfit: 0 }, sex))
    for (const outfit of [96, NaN, 1.1, -1, undefined, '2'])
      assert.ok(!validAppearance({ nameCode: 14, outfit }, sex))
  }
})

test('thumb travel resolves all eight headings with a dead zone and a forward sprint', () => {
  const radius = 50
  const heading = (x, y) => {
    const s = stickDirection(x, y, radius)
    assert.ok(Math.hypot(s.x, s.y) <= radius + 0.71)
    return ['up', 'right', 'down', 'left', 'sprint'].filter((k) => s[k]).join(' ')
  }
  assert.equal(heading(4, -7), '')
  assert.equal(heading(0, -35), 'up')
  assert.equal(heading(-4, -92), 'up sprint')
  assert.equal(heading(24, -24), 'up right')
  assert.equal(heading(45, 0), 'right')
  assert.equal(heading(110, 110), 'right down')
  assert.equal(heading(0, 80), 'down')
  assert.equal(heading(-66, 70), 'down left')
  assert.equal(heading(-54, 3), 'left')
  assert.equal(heading(-50, -70), 'up left sprint')
  assert.equal(heading(0, 0), '')
})

test('rotating a phone keeps the same Auto pixel budgets and leaves Native alone', () => {
  const pixels = (w, h, key) => {
    const { width, height } = renderSize('0', w, h, 3, autoLimits(true, w, h)[key], 8192)
    return width * height
  }
  for (const key of ['min', 'initial', 'max']) {
    const portrait = pixels(390, 844, key),
      landscape = pixels(844, 390, key)
    assert.ok(Math.abs(landscape / portrait - 1) < 0.005)
    assert.ok(portrait < 1560000)
  }
  assert.deepEqual(renderSize('native', 390, 844, 3, autoLimits(true, 390, 844).initial, 8192), {
    width: 1170,
    height: 2532,
  })
  assert.equal(autoLimits(false, 1920, 1080).initial, 1440)
})

test('an original start survives logout, a new host and repeated lives. Expired or offline travellers cannot restart', () => {
  const room = new Room(7109)
  const t = room.join('first', 'woman', 0)
  const { id, name, outfit } = t.identity
  const origin = { ...t.origin }
  t.p.x += 180
  t.p.z -= 45
  room.down(t, 'combat', 100)
  room.leave('first', 200)
  assert.equal(room.respawn('first', id, 240), undefined)
  room.expire(GRACE_MS + 201)
  const clock = GRACE_MS + REVIVE_MS
  const reloaded = new Room(7109, JSON.parse(JSON.stringify(room.save())))
  const saved = JSON.parse(JSON.stringify(room.departures.get('first')))
  const back = reloaded.join('first', 'woman', clock, saved)
  assert.equal(back.down.left, REVIVE_MS - 100)
  const fresh = reloaded.respawn('first', id, clock + 10)
  assert.ok(fresh && !fresh.down)
  assert.deepEqual(fresh.origin, origin)
  assert.equal(fresh.p.x, origin.x)
  assert.equal(fresh.p.z, origin.z)
  assert.equal(fresh.identity.name, name)
  assert.equal(fresh.identity.outfit, outfit)
  fresh.p.x -= 101
  reloaded.down(fresh, 'worm', clock + 100)
  const next = reloaded.respawn('first', fresh.identity.id, clock + 120)
  assert.deepEqual(next.origin, origin)
  assert.equal(next.p.x, origin.x)
  reloaded.down(next, 'thirst', clock + 200)
  assert.equal(reloaded.respawn('first', next.identity.id, clock + 200 + REVIVE_MS), undefined)
})
