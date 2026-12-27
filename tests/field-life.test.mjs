import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FieldLife } from '../src/campaign/fieldLife.ts'
import { Room } from '../server/room.ts'
import { act } from '../server/commands.ts'
import { DAY, START, dayAtDawn } from '../src/cycle.ts'
import { burrows, city, cityLevel, fountain, under } from '../src/landmarks.ts'
import { district, equipment } from '../src/sites.ts'
import { rand, basinsIn, noiseSeed } from '../src/geography.ts'
import { footTraffic, garrison } from '../src/campaign/people.ts'
import { speaker } from '../src/campaign/house.ts'
import { crossing, south, sura, trail } from '../src/campaign/atlas.ts'
import { crosswind, lean } from '../src/riding.ts'
import { columnCry, squadCenter } from '../src/campaign/acoustics.ts'
import { wildlife } from '../src/campaign/fauna.ts'
import { pedestrians } from '../src/campaign/population.ts'
import { figure } from '../src/campaign/march.ts'
import { mapped } from '../src/journey.ts'
import { newWar } from '../src/campaign/state.ts'

test('wildlife occurs in sparse pockets with all three species still discoverable', () => {
  // Count appearances over a fixed patch. Flat ground is an upper bound
  // since steep slopes and buried dens suppress the corresponding animals.
  const counts = new Map()
  let total = 0,
    empty = 0
  const make = (name) => ({
    put() {
      counts.set(name, 1 + (counts.get(name) ?? 0))
      total++
    },
  })
  const life = new FieldLife(7109, { floor: () => 0, destroyed: () => false, sounds: [] })
  const render = wildlife(make, life)
  for (let i = 0; i < 400; i++) {
    const before = total
    const p = { x: 3100 + (i % 20) * 183, z: 1100 + Math.floor(i / 20) * 153, y: 1.7 }
    life.update(4400, [p])
    render(p, 4400, 0)
    if (total === before) empty++
  }
  assert.equal(counts.size, 3)
  assert.ok(empty > 200, 'most desert sightings should be empty')
  assert.ok(total < 300)
})

test('the world counts dawns across midnight and long sessions', () => {
  assert.equal(dayAtDawn(START), 1)
  assert.equal(dayAtDawn(DAY), 1)
  for (const day of [1, 2, 11, 153]) {
    const rise = DAY * (day + 0.25)
    assert.equal(dayAtDawn(rise - 0.01), day)
    assert.equal(dayAtDawn(rise), day + 1)
  }
})

test('new arrivals share a distant survey pennant on open sand, far from harvesters', () => {
  for (const seed of [0, 1, 2, 7109, 8701]) {
    const r = new Room(seed)
    r.random = rand(seed + 13)
    const landmark = r.startingFlag()
    for (const id of ['first', 'companion']) {
      const { p, found } = r.join(id, 'woman', 0)
      assert.equal(r.field.ground.conditions(p.x, p.z).rock, false)
      assert.deepEqual(found, [])
      const distance = (q) => Math.hypot(p.x - q.x, p.z - q.z)
      assert.ok(distance(landmark) >= 83 && distance(landmark) <= 139)
      assert.ok(
        basinsIn(seed, p.x, p.z, 2200, noiseSeed(seed)).every((q) => distance(q) > (q.rich ? 800 : 400)),
      )
      assert.ok([...r.field.stations.values()].every((q) => !q.item || distance(q) > 75))
    }
  }
})

test('quiet nights thin the streets and southern camp with identical crowds on every client', () => {
  const war = newWar(123)
  for (const town of [city, south]) {
    const walkers = (time) => {
      const out = []
      pedestrians(war, time, { ...town, y: 9 }, { active: false }, (q, d, stride) => {
        if (stride) out.push(q.id)
      })
      return out
    }
    const day = walkers(DAY / 2),
      night = walkers(0)
    assert.ok(day.length >= 60)
    assert.ok(night.length > 0 && night.length < day.length * 0.42)
    assert.deepEqual(night, walkers(0))
  }
})

test('the close crowd model keeps the same cloth, body and animation joints', () => {
  for (const side of [undefined, 'hawk', 'legion', 'iron', 'tribes']) {
    for (let id = 0; id < (side === 'tribes' ? 3 : side ? 1 : 8); id++) {
      const street = figure(id, side, true)
      const close = figure(id, side, true, true)
      const count = street.positions.findIndex((v, i) => close.positions[i] !== v)
      // Main outfit triangles precede the head and its trim.
      assert.ok(count > street.positions.length * 0.7)
      assert.equal(count % 3, 0)
      for (let i = 0; i < (count / 3) * 4; i++) assert.equal(close.colors[i], street.colors[i])
      assert.ok(close.positions.length > street.positions.length)
    }
  }
})

test('only entering a passage charts it in that traveller’s notes', () => {
  const r = new Room(7109)
  const a = r.join('a', 'woman', 0),
    b = r.join('b', 'man', 0)
  for (const hall of burrows) {
    const p = under(hall, 2, -52)
    Object.assign(a.p, p, { y: r.field.floor(p.x, p.z) + 200, airborne: true })
    r.tick(40)
    assert.ok(!mapped(a.j, hall))
    Object.assign(a.p, p, { y: r.field.floor(p.x, p.z), airborne: false, vy: 0 })
    r.tick(80)
    assert.ok(mapped(a.j, hall))
    assert.ok(!mapped(b.j, hall))
  }
})

test('no free water on open desert survey flags', () => {
  const ids = new Set()
  for (let x = 1; x <= 20; x++)
    for (let z = 0; z < 20; z++) {
      const posts = district(7109, x, z)
      assert.equal(posts.length, 1)
      const [post] = posts
      assert.ok(post.item)
      assert.ok(!ids.has(post.id))
      assert.equal(equipment([post.id]).thermometer, false)
      ids.add(post.id)
    }
})

test('refills require a real, intact sietch fountain and can be repeated without the ritual', () => {
  const room = new Room(7109)
  const t = room.join('first', 'man', 0)
  const use = () => act(room, t, { kind: 'refill' })
  for (const [i, b] of burrows.entries()) {
    const place = under(b, fountain.x, fountain.z)
    Object.assign(t.p, place, { y: b.level + 12 })
    t.life.water = 0.26
    use()
    assert.equal(t.life.water, 0.26)
    Object.assign(t.p, { x: place.x + 6, y: b.level })
    use()
    assert.equal(t.life.water, 0.26)
    t.p.x = place.x + 1.3
    for (let n = 0; n < 2; n++) {
      t.life.water = 0.26
      use()
      assert.equal(t.life.water, b.vault ? 0.26 : 1)
    }
    assert.ok(!t.j.marks.includes('memory'))
    t.life.water = 0.35
    room.history.damage ??= {}
    room.history.damage['g' + i + '.' + fountain.section] = 100
    use()
    assert.equal(t.life.water, 0.35)
  }
})

test('short lanes idle and even the shortest walkable lane has continuous position and heading', () => {
  const route = { span: 0.02, pace: 1.4, angle: 1, phase: 0.83 }
  assert.deepEqual(footTraffic(route, 0), footTraffic(route, 98811))
  for (const span of [1.8, 13, 86]) {
    route.span = span
    let last = footTraffic(route, 0),
      turned = false
    for (let i = 1; i < 8000; i++) {
      const now = footTraffic(route, i / 25)
      assert.ok(Math.abs(now.walk) <= span + 0.0001)
      assert.ok(Math.abs(last.walk - now.walk) <= route.pace / 25 + 0.0001)
      assert.ok(Math.abs(last.yaw - now.yaw) < 0.2)
      if (now.yaw !== last.yaw) {
        turned = true
        assert.equal(now.stride, 0)
      }
      last = now
    }
    assert.ok(turned)
  }
})

test('the compass target is the only southern council speaker', () => {
  const speakers = []
  garrison(south, (post) => {
    if (speaker(post) === 'elder') speakers.push(post)
  })
  assert.equal(speakers.length, 1)
  assert.deepEqual({ x: speakers[0].x, z: speakers[0].z }, sura)
})

test('even secured riders can slip. The storm demands faster corrections and is traversable', () => {
  const clear = crosswind(trail),
    storm = crosswind(crossing)
  assert.equal(clear, 0)
  assert.equal(storm, 1)
  assert.equal(crosswind(south), 0)
  function ride(wind, steer) {
    const h = { time: 6, side: 1, roll: 0, speed: 0, secured: true }
    let move = 0
    for (let tick = 0; tick < 40 * 40; tick++) {
      if (steer && tick % 14 === 0) {
        const slip = h.roll + 0.39 * h.speed
        move = Math.abs(slip) > 0.15 ? -Math.sign(slip) : 0
      }
      h.time += 1 / 40
      if (lean(h, 1 / 40, move, 29, wind)) return tick / 40
    }
    return 40
  }
  assert.ok(ride(storm, false) < ride(clear, false))
  assert.ok(ride(clear, false) < 40)
  assert.equal(ride(storm, true), 40)
})

test('a group cry follows a live infantry wave and falls silent when its transport is lost', () => {
  const war = newWar(7109)
  const listener = { position: { x: city.x + 468, y: cityLevel + 1.7, z: city.z }, rotation: { y: 0 } }
  const t = war.invasion + 65.02
  const cry = columnCry(war, listener, t, t - 0.05)
  assert.ok(cry.gain > 0 && Math.abs(cry.pan) <= 1)
  assert.equal(columnCry(war, listener, t + 0.05, t), undefined)
  assert.equal(columnCry(war, listener, t, t - 45), undefined)
  assert.equal(columnCry(war, { ...listener, position: { x: 0, z: 0, y: 9 } }, t, t - 0.05), undefined)
  war.casualties['inv-air-0'] = war.invasion
  assert.equal(columnCry(war, listener, t, t - 0.05), undefined)
  const fighters = [0, 8, 62].map((x) => ({ x, y: 1, z: 0, local: false }))
  assert.equal(squadCenter(fighters), undefined)
  fighters[2].x = 16
  fighters[2].local = true
  assert.equal(squadCenter(fighters), undefined)
  fighters[2].local = false
  assert.deepEqual(squadCenter(fighters), { x: 8, y: 1, z: 0 })
})
