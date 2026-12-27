import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DAY,
  START,
  Survival,
  airTemperature,
  heavens,
  timeLabel,
  waterRate,
  openingTime,
} from '../src/cycle.ts'
import { newWar } from '../src/campaign/state.ts'
import { projection } from '../src/shadow.ts'
import { Terrain, N, STEP } from '../src/terrain.ts'

test('eighteen active minutes give two equal half-days with independent lunar orbits', () => {
  assert.equal(DAY, 1080)
  assert.equal(timeLabel(START), '06:00')
  assert.equal(timeLabel(DAY), '00:00')
  let daylight = 0
  for (let t = 0.5; t < DAY; t++) {
    const sky = heavens(t, 55)
    const sun = sky.solar
    if (sun.y > 0) daylight++
    for (const d of [sun, sky.first.dir, sky.second.dir, sky.key])
      assert.ok(Math.abs(Math.hypot(d.x, d.y, d.z) - 1) < 1e-10)
  }
  assert.equal(daylight, DAY / 2)
  const a = heavens(0, 4),
    b = heavens(DAY, 4)
  assert.ok(Math.abs(a.solar.y - b.solar.y) < 1e-9)
  assert.ok(Math.abs(a.first.phase - b.first.phase) < 0.14)
  assert.ok(Math.abs(a.second.phase - b.second.phase) > 0.2)
  assert.ok(a.moonPower > 1)
  assert.equal(heavens(0, 25).moonPower, 0)
})
test('the sun indicator switches at sunrise and sunset, even on later days', () => {
  for (const day of [0, 1, 353]) {
    const dawn = DAY * (day + 0.25)
    const dusk = DAY * (day + 0.75)
    assert.equal(heavens(dawn - 0.01, 4).sunUp, false)
    assert.equal(heavens(dawn, 4).sunUp, true)
    assert.equal(heavens(dusk - 0.01, 4).sunUp, true)
    assert.equal(heavens(dusk, 4).sunUp, false)
  }
})

test('open desert drops below freezing before sunrise and stays hottest after noon', () => {
  const air = (hour) => airTemperature((hour / 24) * DAY)
  assert.equal(air(5), -5)
  assert.equal(air(14), 60)
  assert.ok(air(6) < 0 && air(0) < 6 && air(12) > 47)
  for (let i = 0; i < 1440; i++) {
    const t = i / 60
    const now = air(t)
    const next = air(t + 1 / 60)
    assert.ok(now >= -5 && now <= 60)
    assert.ok(Math.abs(next - now) < 0.181)
    assert.ok(t >= 5 && t < 14 ? next > now : next < now)
  }
  assert.ok(waterRate(56, 1, 3.05) > waterRate(49, 1, 3.05))
  assert.ok(waterRate(-5, 0, 0) > 0)
})

test('daily highs vary with the saved calendar and stay continuous across midnight and dawn', () => {
  const highs = new Set()
  const at = (hour) => (hour / 24) * DAY
  for (const calendar of [0, 55, 352]) {
    const life = new Survival()
    life.calendar = calendar
    for (let day = 0; day < 32; day++) {
      life.time = day * DAY + at(14)
      const high = life.air
      highs.add(high)
      assert.ok(high >= 56 && high <= 60)
      assert.equal(airTemperature(life.time, calendar), high)
      for (const hour of [0, 5]) {
        const t = (day + 1) * DAY + at(hour)
        assert.ok(
          Math.abs(airTemperature(t - 0.01, calendar) - airTemperature(t + 0.01, calendar)) < 0.01,
        )
      }
      assert.equal(airTemperature(day * DAY + at(5), calendar), -5)
    }
  }
  assert.ok(highs.has(56) && highs.has(60))
  assert.notEqual(airTemperature(at(14), 0), airTemperature(at(14), 55))
})

test('with a stillsuit, a daylight walk costs about 31 percent and the night about 8 percent', () => {
  // Walk from sunrise through the next dawn with no shelter or jumps.
  for (const calendar of [0, 55, 352]) {
    const loss = [0, 0]
    for (let t = DAY / 4 + 0.5; t < DAY * 1.25; t++) {
      const sky = heavens(t, calendar)
      const sun = Math.sqrt(Math.max(0, sky.solar.y))
      loss[Number(sky.sunUp)] += waterRate(airTemperature(t, calendar), sun, 3.05, true)
    }
    assert.ok(loss[1] > 0.303 && loss[1] < 0.309)
    assert.ok(loss[0] > 0.078 && loss[0] < 0.081)
  }
  assert.ok(waterRate(60, 1, 3.05) > waterRate(56, 1, 3.05))
})

test('lagged air temperature, shelter, exercise and jumps affect survival', () => {
  assert.ok(airTemperature((DAY * 14) / 24) > airTemperature(DAY / 2))
  assert.ok(airTemperature((DAY * 5) / 24) < airTemperature(DAY / 4))
  const life = new Survival()
  life.time = DAY / 2
  const sky = heavens(life.time, life.calendar)
  life.sample(sky.solar, 1, 3.05)
  const walk = life.rate
  life.sample(sky.solar, 0, 3.05)
  assert.ok(life.rate < walk)
  life.sample(sky.solar, 1, 6.6)
  assert.ok(life.rate > walk)
  life.advance(1, 1)
  assert.ok(life.water < 1 - life.rate)
  life.advance(10000)
  assert.equal(life.water, 0)
  const end = life.time
  life.advance(3)
  assert.equal(life.time, end)
})
test('terrain occluder and player shade agree across all quadrants and scan directions', () => {
  const terrain = new Terrain()
  terrain.height.fill(0)
  terrain.light.fill(0)
  const mid = (N - 1) / 2
  for (let j = -5; j <= 5; j++) terrain.height.fill(35, (mid + j) * N + mid - 5, (mid + j) * N + mid + 6)
  for (const [x, z] of [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
    [0.7, 1],
    [-0.7, -1],
    [1, -0.64],
    [-1, 0.93],
    [1, 1],
  ]) {
    const light = projection({ x, y: 0.24, z })
    terrain.illuminate(light.angle, light)
    assert.equal(terrain.visibility(-25 * x * STEP, -25 * z * STEP, light), 0)
    assert.equal(terrain.visibility(25 * x * STEP, 25 * z * STEP, light), 1)
    assert.equal(terrain.visibility(-25 * z * STEP, 25 * x * STEP, light), 1)
  }
})

test('an exposed crossing now demands water, especially at a sprint', () => {
  const life = new Survival()
  life.calendar = 0
  life.time = DAY / 2
  for (let i = 0; i < 360; i++) {
    life.sample(heavens(life.time, 0).solar, 1, 3.05)
    life.advance(1)
  }
  assert.ok(life.water < 0.55 && life.water > 0.35)
  const walk = waterRate(60, 1, 3.05)
  assert.ok(1 / walk > 530 && 1 / walk < 540)
  assert.ok(waterRate(60, 1, 6.6) / 6.6 > walk / 3.05)
  assert.ok(waterRate(60, 0, 3.05) < walk * 0.55)
  life.stillsuit = true
  life.sample({ x: 0, y: 1, z: 0 }, 1, 3.05)
  assert.equal(life.rate, waterRate(life.air, 1, 3.05, true))
  assert.ok(life.rate < walk * 0.5)
})

test('fresh worlds open throughout the first morning with at least nine hours of daylight', () => {
  const times = Array.from({ length: 100 }, (_, seed) => openingTime(seed))
  assert.ok(new Set(times).size > 70)
  for (const [seed, time] of times.entries()) {
    assert.equal(time, openingTime(seed))
    const { invasion } = newWar(seed, time)
    assert.ok(invasion >= (19.5 * DAY) / 24 && invasion < (26.5 * DAY) / 24)
    assert.ok(heavens(invasion, seed).solar.y < 0)
    assert.ok(time >= DAY / 4 && time < (DAY * 9) / 24)
  }
  assert.ok(Math.min(...times) < (DAY * 6.25) / 24 && Math.max(...times) > (DAY * 8.75) / 24)
})
