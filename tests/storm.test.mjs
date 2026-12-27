import test from 'node:test'
import assert from 'node:assert/strict'
import { frontAt, stormAt, stormSpeed, stormExposure } from '../src/storm.ts'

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
  assert.equal(at(75).wind, 0)
  assert.equal(at(90).rumble, 0)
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
