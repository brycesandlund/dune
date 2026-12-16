import test from 'node:test'
import assert from 'node:assert/strict'
import { DAY, START, Survival, airTemperature, heavens, timeLabel, waterRate } from '../src/cycle.ts'
import { projection } from '../src/shadow.ts'
import { Terrain, N, STEP } from '../src/terrain.ts'

test('one active hour gives two equal half-days with independent lunar orbits', () => {
  assert.equal(DAY, 3600)
  assert.equal(timeLabel(START), '15:36')
  assert.equal(timeLabel(DAY), '00:00')
  let daylight = 0
  const loss = [0, 0]
  for (let t = 0.5; t < DAY; t++) {
    const sky = heavens(t, 55)
    const sun = sky.solar
    if (sun.y > 0) daylight++
    loss[Number(sun.y > 0)] += waterRate(airTemperature(t), Math.sqrt(Math.max(0, sun.y)), 3.05)
    for (const d of [sun, sky.first.dir, sky.second.dir, sky.key])
      assert.ok(Math.abs(Math.hypot(d.x, d.y, d.z) - 1) < 1e-10)
  }
  assert.equal(daylight, 1800)
  assert.ok(Math.abs(loss[1] - 1) < 0.02)
  assert.ok(loss[0] > 0.25 && loss[0] < 0.34)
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
  assert.equal(air(14), 56)
  assert.ok(air(6) < 0 && air(0) < 6 && air(12) > 47)
  for (let i = 0; i < 1440; i++) {
    const t = i / 60
    const now = air(t)
    const next = air(t + 1 / 60)
    assert.ok(now >= -5 && now <= 56)
    assert.ok(Math.abs(next - now) < 0.18)
    assert.ok(t >= 5 && t < 14 ? next > now : next < now)
  }
  assert.ok(waterRate(56, 1, 3.05) > waterRate(49, 1, 3.05))
  assert.ok(waterRate(-5, 0, 0) > 0)
})

test('lagged air temperature, shelter, exercise and jumps affect survival', () => {
  assert.ok(airTemperature(2100) > airTemperature(1800))
  assert.ok(airTemperature(750) < airTemperature(900))
  assert.equal(airTemperature(0), airTemperature(DAY))
  const life = new Survival()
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
