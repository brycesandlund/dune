import test from 'node:test'
import assert from 'node:assert/strict'
import { waterRate, DAY } from '../src/cycle.ts'
import { Room } from '../server/room.ts'
import { STEP_SECONDS } from '../src/online/protocol.ts'
import { frontAt, stormAt, stormSpeed, stormExposure, stormSunlight } from '../src/storm.ts'

test('a front travels across the world without following the camera or resetting at tile boundaries', () => {
  for (const z of [-9e5, -161, 0, 4900, 1e6]) {
    const seed = 7109
    const start = 2000
    const storm = frontAt(seed, start, z)
    for (const shift of [-1500, 0, 1200]) {
      assert.equal(frontAt(seed, start, storm + shift), storm)
      assert.ok(Math.abs(frontAt(seed, start + 10, storm + shift) - storm + stormSpeed * 10) < 1e-6)
    }
    const outside = stormAt(seed, start, storm - 1450)
    const inside = stormAt(seed, start, storm + 425)
    assert.deepEqual(outside, inside)
    assert.equal(stormExposure(outside, storm + 425).wind, 1)
    assert.equal(stormExposure(inside, storm - 1450).wind, 0)
  }
  assert.notEqual(frontAt(7109, 100, 0), frontAt(502, 100, 0))
})

test('storms are rare and irregular with a warning, a dense core and a clearing tail', () => {
  const hits = []
  let inside = false
  for (let t = 0; t < 24000; t++) {
    const weather = stormAt(127, t, 120)
    const { wind } = stormExposure(weather, 120)
    const depth = 120 - weather.front,
      width = weather.width
    const now = depth >= 0 && depth < width
    if (now && !inside) hits.push(t)
    if (now) assert.equal(wind, 1)
    inside = now
  }
  assert.ok(hits.length >= 9 && hits.length <= 11)
  const gaps = hits.slice(1).map((n, i) => n - hits[i])
  assert.ok(Math.min(...gaps) > 1000 && Math.max(...gaps) < 3800 && new Set(gaps).size > 1)
  const at = (t) => stormExposure(stormAt(127, hits[1] + t, 120), 120)
  assert.equal(at(-120).rumble, 0)
  assert.ok(at(-90).rumble > 0 && at(-90).rumble < at(-30).rumble)
  assert.ok(at(-30).rumble < at(-5).rumble)
  assert.equal(at(-30).wind, 0)
  assert.ok(at(-5).wind > 0 && at(-5).wind < 1)
  assert.equal(at(32).wind, 1)
  assert.ok(at(55).rumble < at(0).rumble)
  const seconds = stormAt(127, hits[1], 120).width / stormSpeed
  assert.equal(at(seconds + 15).wind, 0)
  assert.equal(at(seconds + 30).rumble, 0)
})

test('a triggered front stays on the same trajectory when an observer flies through it', () => {
  const preview = 5000
  const a = stormAt(9, 150, 0, preview)
  const b = stormAt(9, 150, 2700, preview)
  assert.deepEqual(a, b)
  assert.equal(a.front, 1700)
  assert.equal(stormExposure(a, 0).wind, 0)
  assert.equal(stormExposure(b, 2700).wind, 1)
  assert.equal(stormAt(9, 160, -140, preview).front, 1700 - stormSpeed * 10)
})

import { dustWeather, weatherAt } from '../src/storm.ts'
test('weather is shared by world clock, bounded and continuous across bands', () => {
  const sample = (seed) => Array.from({ length: 1800 }, (_, i) => dustWeather(seed, i))

  const levels = sample(71)
  assert.deepEqual(levels, sample(71))
  assert.notDeepEqual(levels, sample(72))
  assert.ok(Math.max(...levels) > 0.6 && Math.max(...levels) < 1 && Math.min(...levels) > 0.07)
  for (let i = 1; i < levels.length; i++) assert.ok(Math.abs(levels[i] - levels[i - 1]) < 0.07)
})

test('light haze persists between passing dust banks without turning every day into a storm', () => {
  let thick = 0,
    clear = 0,
    total = 0
  for (let seed = 0; seed < 100; seed++) {
    for (let t = 0; t < 1800; t += 4) {
      const density = dustWeather(seed, t)
      assert.ok(density >= 0.114 && density < 1)
      if (density > 0.4) thick++
      if (density < 0.22) clear++
      total++
    }
  }
  assert.ok(thick / total > 0.26 && thick / total < 0.36)
  assert.ok(clear / total > 0.5)
})

test('wind advances the same drift on late joins and strengthens in dusty weather', () => {
  let clear = 0,
    clearCount = 0,
    dusty = 0,
    dustyCount = 0
  for (let seed = 0; seed < 12; seed++) {
    assert.equal(weatherAt(seed, 0).drift, 0)
    for (let t = 0; t <= 5400; t++) {
      const { wind, dust, drift } = weatherAt(seed, t)
      assert.ok(wind > 0.39 && wind < 1.65)
      const speed = (weatherAt(seed, t + 0.001).drift - drift) / 0.001
      assert.ok(Math.abs(speed - wind) < 0.00004)
      if (dust > 0.58) {
        dusty += wind
        dustyCount++
      }
      if (dust < 0.22) {
        clear += wind
        clearCount++
      }
    }
  }
  assert.ok(dusty / dustyCount > clear / clearCount + 0.25)
})

test('successive fronts vary on both sides of the old density and keep their identity across observers', () => {
  const heights = []
  for (let i = 0; i < 80; i++) {
    const t = i * 2400
    const storm = stormAt(7109, t, 0)
    heights.push(storm.height)
    const { force } = stormExposure(storm, storm.front + 30)
    assert.ok(force >= 0.74 && force <= 1.26)
    assert.equal(force > 1, storm.height > 720)
    assert.ok(storm.height >= 555 && storm.height <= 885)
    assert.equal(storm.height, stormAt(7109, t + 30, storm.front + 400).height)
    assert.deepEqual(storm, stormAt(7109, t, storm.front - 2200))
  }
  assert.ok(Math.min(...heights) < 590 && Math.max(...heights) > 850)
  assert.ok(new Set(heights).size > 70)
})

test('each roaming storm has a stable, independent duration', () => {
  const spans = new Set()
  for (let i = 0; i < 64; i++) {
    const time = i * 2400
    const wall = stormAt(681, time, 0)
    const duration = wall.width / stormSpeed
    assert.ok(duration >= 35 && duration <= 94)
    spans.add(Math.round(duration))
    assert.equal(stormAt(681, time + duration, wall.front).width, wall.width)
    assert.equal(stormExposure(wall, wall.front + wall.width - 1).wind, 1)
  }
  assert.ok(spans.size > 25)
})

test('storm shadow saves water in sunlight and clears above the wall', () => {
  const wall = { front: 0, height: 720, width: 1400 }
  const sun = { x: 0, y: 1, z: 0 }
  const p = { x: 0, y: 0, z: 650 }
  const fraction = stormSunlight(wall, p, sun)
  assert.ok(fraction > 0 && fraction < 0.1)
  for (const suit of [false, true]) {
    const shaded = waterRate(56, fraction, 4, suit)
    assert.ok(shaded < waterRate(56, 1, 4, suit) * 0.6 && shaded > waterRate(56, 0, 4, suit))
  }
  assert.equal(stormSunlight(wall, { ...p, y: 1000 }, sun), 1)
  assert.equal(stormSunlight(wall, { ...p, z: -500 }, sun), 1)
  assert.ok(stormSunlight(wall, { ...p, z: -500 }, { x: 0, y: 0.5, z: 0.866 }) < 0.13)
  assert.ok(stormSunlight({ ...wall, height: 980 }, { x: -600, y: 0, z: 0 }, sun) < 0.1)
})

test('the shared clock gives a player under a front less water loss than a player outside it', () => {
  const room = new Room(10, undefined, DAY / 2)
  const mid = room.join('inside', 'woman', 0),
    clear = room.join('outside', 'man', 0)
  const wall = stormAt(room.seed, room.time, 0)
  for (const [t, z] of [
    [mid, wall.front + wall.width / 2],
    [clear, wall.front + wall.width + 1800],
  ]) {
    Object.assign(t.p, { x: 0, z, y: room.field.floor(0, z) })
  }
  for (let i = 1; i <= 50; i++) room.tick(i * STEP_SECONDS * 1000)
  assert.equal(mid.visibility, 1)
  assert.equal(clear.visibility, 1)
  assert.ok(clear.life.sunlight > 0.9 && mid.life.sunlight < 0.1)
  const ratio = (1 - mid.life.water) / (1 - clear.life.water)
  assert.ok(ratio > 0.44 && ratio < 0.6, ratio)
})
