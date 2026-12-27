import test from 'node:test'
import assert from 'node:assert/strict'
import { generateName, restoredName, travellerName, validAppearance } from '../src/people/names.ts'
import { nameplates } from '../src/people/nameplates.ts'
import { stickDirection } from '../src/thumbstick.ts'
import { renderSize, autoLimits } from '../src/resolution.ts'
import { Room } from '../server/room.ts'
import { GRACE_MS, REVIVE_MS } from '../src/online/protocol.ts'

test('each inspiration can still generate a Fremen name and restore a saved code', () => {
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

test('overhead labels pick out story speakers and fellow travellers in a crowd', (t) => {
  const labels = []
  const root = {
    appendChild: (node) => {
      labels.push(node)
      return node
    },
  }
  const document = { getElementById: () => root, createElement: () => ({ style: {} }) }
  for (const [key, value] of Object.entries({ document, innerWidth: 1400, innerHeight: 800 })) {
    const before = globalThis[key]
    globalThis[key] = value
    t.after(() => {
      if (before === undefined) delete globalThis[key]
      else globalThis[key] = before
    })
  }
  const camera = {
    position: { x: 0, y: 1.7, z: 0 },
    fov: 1,
    getScene: () => ({
      getTransformMatrix: () => ({ m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0] }),
    }),
  }
  const person = (id, role, x) => ({
    post: { id, role },
    label: id,
    hp: 1,
    x,
    y: 0,
    z: 10,
    target: (y) => ({ x, y, z: 10 }),
  })
  const friend = { ...person('player', 'guard', 8), traveller: { name: 'Kiram' } }
  const world = {
    people: [
      person('guide', 'guide', -8),
      person('adept', 'adept', -6),
      person('rider', 'rider', -4),
      person('marshal', 'marshal', -2),
      person('prefect', 'guard', 0),
      person('tribe/0', 'tribe', 2),
      person('tribe/1', 'tribe', 4),
      person('watch/0', 'guard', 6),
      friend,
    ],
    trace: (_p, _d, max) => max,
    sample: () => 0,
    hulls: [],
    get fieldLife() {
      assert.fail('background pedestrians need no nameplate pass')
    },
  }
  world.people[6].replicaHostile = false
  world.people[7].replicaHostile = true
  const draw = nameplates(camera, world, { marks: [] })
  draw(true)
  const visible = () =>
    labels
      .filter((l) => !l.hidden && l.textContent)
      .map((l) => l.textContent)
      .sort()
  assert.deepEqual(visible(), ['Kiram', 'adept', 'guide', 'marshal', 'prefect', 'rider', 'tribe/0'])
  assert.deepEqual(
    labels
      .filter((l) => !l.hidden && !l.textContent)
      .map((l) => l.className)
      .sort(),
    ['enemy', 'friendly'],
  )
  world.people = [friend]
  draw(true)
  assert.deepEqual(visible(), ['Kiram'])
  assert.equal(labels[0].className, 'companion')
  draw(false)
  assert.equal(root.hidden, true)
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

test('lower graphics tiers reduce the frame budget on desktop and in both phone orientations', () => {
  for (const [phone, w, h] of [
    [true, 390, 844],
    [true, 844, 390],
    [false, 1920, 1080],
  ]) {
    const budgets = ['low', 'medium', 'high'].map((q) => autoLimits(phone, w, h, q))
    for (const k of ['initial', 'min', 'max'])
      assert.ok(budgets[0][k] < budgets[1][k] && budgets[1][k] < budgets[2][k])
  }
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
