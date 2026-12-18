import test from 'node:test'
import assert from 'node:assert/strict'
import { runStore } from '../runs.mjs'
import { Terrain } from '../src/terrain.ts'
import { Player } from '../src/player.ts'
import { nextCenter } from '../src/stream.ts'
import { Worm, validWorm, disturbance, wormView, encounters, maxWormRadius } from '../src/worm.ts'
import { Wake, wakeInterval } from '../src/wake.ts'
import { wormSound, wormSource } from '../src/wormSound.ts'
import { carapace, ejecta } from '../src/leviathan.ts'

const sand = { worm: 1, drum: 0, rock: false }
const drum = { ...sand, drum: 1 }
const rock = { ...sand, worm: 0, rock: true }
const person = () => ({ x: 0, z: 0, yaw: 0, free: false, airborne: false })
const ground = { conditions: () => sand, sample: () => 0 }
function setup(seed = 7109, preview) {
  const p = person(),
    worm = new Worm(seed)
  worm.summon(ground, p, preview)
  return { p, worm, w: worm.state.charge }
}

test('a grazing giant carries the player over the shoulder and settles back onto the dune', () => {
  const { worm, w } = setup(7109, 'overlook')
  const p = new Player({ ...ground, sandWeight: () => 1 })
  p.x = w.dz * (w.radius + 1)
  p.z = -w.dx * (w.radius + 1)
  const idle = new Set()
  let peak = 0
  while (worm.state.charge && !worm.caught) {
    const before = p.y
    p.move(1 / 30, idle, () => assert.fail('a passing wave is not a step'), 1)
    worm.advance(1 / 30, ground, p, 0)
    p.follow(worm.state.charge ? wormView(w, ground, p) : undefined)
    assert.ok(Math.abs(p.y - before) < 2)
    assert.ok(Math.abs(p.surfaceAt(p.x, p.z) - p.y) < 1e-6)
    peak = Math.max(peak, p.y)
  }
  assert.ok(!worm.caught && peak > 30)
  assert.ok(Math.abs(p.y) < 1e-6)
})

test('moving sand carries jumps, leaves rock still and releases the flight camera', () => {
  const { w } = setup(7109, 'overlook')
  const p = new Player({ ...ground, sandWeight: () => 1 })
  Object.assign(w, { age: 78, locked: true, remaining: 90, x: p.x - w.dx * 90, z: p.z - w.dz * 90 })
  const view = wormView(w, ground, p)
  p.follow(view)
  const trough = p.y
  assert.ok(trough < -10)
  p.jump()
  p.move(0.1, new Set(), () => assert.fail(), 1)
  p.follow({ ...view, fade: 0.5 })
  assert.ok(p.airborne && Math.abs(p.y - (trough * 0.5 + 0.3125)) < 1e-6)
  p.toggleFlight()
  const altitude = p.y
  p.follow(view)
  assert.equal(p.y, altitude)
  p.toggleFlight()
  p.ground.sandWeight = () => 0
  p.follow(view)
  assert.equal(p.y, 0)
})

test('the same movement builds pressure according to substrate, pace and impacts', () => {
  const walk = disturbance(sand, 3, 0, 1)
  assert.ok(Math.abs(44 * walk - 1) < 1e-6)
  assert.ok(disturbance(sand, 6.6, 0, 1) > walk)
  assert.ok(disturbance(sand, 1.55, 0, 1) < walk / 4)
  assert.ok(disturbance(drum, 3, 0, 1) > walk * 10)
  assert.ok(disturbance(drum, 0, 3.65, 0.01) > 0.9)
  assert.ok(disturbance(sand, 0, 0, 1) < 0)
  for (const bed of [rock, { ...sand, worm: 0.54 }]) assert.ok(disturbance(bed, 6, 4, 1) < 0)
})
test('standing still breaks the rhythm, flight and airtime do not count, landings do', () => {
  const worm = new Worm(100),
    p = person()
  const move = (seconds, speed) => {
    for (let i = 0; i < seconds * 30; i++) worm.advance(1 / 30, ground, p, speed)
  }
  move(20, 3)
  assert.ok(worm.state.pressure > 0.45)
  move(8, 0)
  assert.equal(worm.state.pressure, 0)
  p.free = true
  move(90, 14)
  p.free = false
  p.airborne = true
  move(1, 6.6)
  assert.equal(worm.state.pressure, 0)
  assert.equal(worm.state.charge, null)
  p.airborne = false
  const crust = { ...ground, conditions: () => drum }
  worm.advance(1 / 60, crust, p, 0, 3.65)
  for (let i = 0; i < 25; i++) worm.advance(1 / 60, crust, p, 3)
  assert.ok(worm.state.charge)
})
test('distant, buried wormsign precedes the breach, shake and fatal contact at different frame rates', () => {
  const sizes = new Set()
  for (const seed of [114, 231, 7109, 721, 7211, 345, 221, 2099, 120]) {
    for (const fps of [20, 60, 120]) {
      const { worm, w, p } = setup(seed)
      sizes.add(Math.floor(w.radius / 5))
      assert.ok(w.radius >= 9 && w.radius <= maxWormRadius && w.remaining >= 555)
      const dt = 1 / fps
      for (let i = 0; i < 2 * fps; i++) worm.advance(dt, ground, p, 0)
      const sign = wormView(w, ground, p)
      assert.ok(sign.range > 480 && sign.fade === 1 && sign.lift === 0 && sign.shake === 0)
      for (let i = 0; i < 305 * fps && w.remaining > 10; i++) worm.advance(dt, ground, p, 0)
      const breach = wormView(w, ground, p)
      assert.ok(breach.shake > 0 && breach.shake <= 0.36 && breach.lift > 0.6)
      p.airborne = true
      for (let i = 0; i < 4 * fps; i++) worm.advance(dt, ground, p, 3)
      assert.equal(worm.caught, true)
      assert.ok(validWorm(worm.state))
    }
  }
  assert.ok(sizes.size >= 3)
})
test('giants over 400 m can spawn, reload and strike from either direction within five minutes', () => {
  for (const [seed, below] of [
    [206, false],
    [395, true],
  ]) {
    const { worm, p, w } = setup(seed)
    assert.ok(w.radius > 200 && w.radius <= maxWormRadius)
    assert.equal(w.below, below)
    assert.ok(w.remaining > 2200 && w.remaining < 2700)
    for (let i = 0; i < 300 * 30 && !w.locked; i++) worm.advance(1 / 30, ground, p, 0)
    assert.ok(w.locked && validWorm(worm.state))
    const resumed = new Worm(seed, structuredClone(worm.state))
    for (let i = 0; i < 40 * 30 && !resumed.caught; i++) resumed.advance(1 / 30, ground, p, 0)
    assert.ok(resumed.caught && resumed.state.charge.age <= 300.1)
    assert.ok(validWorm(resumed.state))
  }
})
test('sprinting on commitment clears smaller heads but can be too late for a giant', () => {
  let misses = 0,
    late = 0
  let diameter = 0
  for (let seed = 1; seed <= 128; seed++) {
    const { worm, w, p } = setup(seed)
    diameter += 2 * w.radius
    for (let n = 0; n < 335 * 30 && worm.state.charge && !worm.caught; n++) {
      const speed = w.locked ? 6.6 : 0
      p.x += (w.dz * speed) / 30
      p.z -= (w.dx * speed) / 30
      worm.advance(1 / 30, ground, p, speed)
    }
    if (worm.caught) {
      // Measure the actual sprint, including strikes from below.
      assert.ok(Math.hypot(p.x, p.z) < w.radius)
      late++
      continue
    }
    misses++
    assert.equal(worm.state.charge, null)
    assert.equal(worm.state.cooldown, 24)
    for (let n = 0; n < 90; n++) worm.advance(1 / 30, { ...ground, conditions: () => drum }, p, 5)
    assert.equal(worm.state.pressure, 0)
  }
  assert.ok(diameter / 128 > 70)
  assert.ok(misses > 32 && late > 24)
})
test('loud footfalls redirect the pursuit until commitment, running straight away is fatal', () => {
  const { worm, p, w } = setup(2)
  const { dx, dz } = w
  for (let i = 0; i < 120; i++) {
    p.x += dz * 0.2
    p.z -= dx * 0.2
    worm.advance(1 / 30, ground, p, 6)
  }
  assert.ok(Math.abs((p.x - w.x) * w.dz - (p.z - w.z) * w.dx) < 0.01)
  for (let i = 0; i < 75 * 30; i++) {
    p.x += w.dx * 0.21
    p.z += w.dz * 0.21
    worm.advance(1 / 30, ground, p, 6.3)
  }
  assert.ok(worm.caught)
})
test('a shelf across the course turns the worm away and bedrock prevents attacks', () => {
  const { worm, p, w } = setup()
  const sheltered = { ...ground, conditions: (x, z) => (Math.hypot(x, z) < 56 ? rock : sand) }
  for (let i = 0; i < 75 * 30; i++) worm.advance(1 / 30, sheltered, p, 6.6)
  assert.ok(w.dive > 0 && !worm.caught)
  assert.equal(worm.state.charge, null)
  worm.summon(sheltered, p)
  assert.equal(worm.state.charge, null)
})
test('anonymous saves preserve the same attack, reject broken state and retire even a full reservoir', (t) => {
  const store = runStore(':memory:')
  t.after(() => store.close())
  const save = (change) => store.update('worm', change)
  const run = save()
  const p = { ...person(), x: run.x, z: run.z }
  const worm = new Worm(run.seed)
  worm.summon(ground, p)
  for (let n = 0; n < 240; n++) worm.advance(1 / 30, ground, p, 0)
  const progress = { ...run, seq: 1, worm: worm.state }
  for (const bad of [
    null,
    { ...worm.state, pressure: 2 },
    { ...worm.state, charge: { ...worm.state.charge, dx: 70 } },
  ]) {
    assert.equal(save({ ...progress, worm: bad }), null)
  }
  assert.ok(save(progress))
  const loaded = new Worm(run.seed, save().worm)
  for (let i = 0; i < 305 * 30; i++) {
    worm.advance(1 / 30, ground, p, 0)
    loaded.advance(1 / 30, ground, p, 0)
  }
  assert.deepEqual(worm.state, loaded.state)
  assert.ok(worm.caught && loaded.caught)
  assert.ok(save({ ...progress, seq: 2, swallowed: true }))
  assert.equal(save().water, 1)
  assert.ok(save().swallowed)
  assert.equal(save({ ...progress, seq: 3 }), null)
  const fresh = save({ id: run.id, restart: true })
  assert.notEqual(fresh.id, run.id)
  assert.ok(!fresh.swallowed && !fresh.worm)
  assert.equal(save({ ...progress, seq: 4 }), null)
})
test('creature and spray have finite vertex data and complete indexed triangles', () => {
  for (const mesh of [carapace(), ejecta()]) {
    const vertices = mesh.positions.length / 3
    assert.ok(mesh.positions.every(Number.isFinite) && mesh.colors.every(Number.isFinite))
    assert.equal(mesh.colors.length, vertices * 4)
    assert.equal(mesh.indices.length % 3, 0)
    assert.ok(mesh.indices.every((i) => Number.isInteger(i) && i >= 0 && i < vertices))
  }
})

test('steady sprinting triggers sooner than walking regardless of the frame rate', () => {
  for (const fps of [20, 60, 120]) {
    for (const [speed, expected] of [
      [3.05, 44],
      [6.6, 44 / 1.92],
    ]) {
      const p = person()
      const worm = new Worm(7109)
      let frames = 0
      while (!worm.state.charge && frames < 46 * fps) {
        p.z += speed / fps
        worm.advance(1 / fps, ground, p, speed)
        frames++
      }
      assert.ok(Math.abs(frames / fps - expected) <= 1.01 / fps)
    }
  }
})

test('quiet lateral movement on loose sand leaves the worm headed for the last impact', () => {
  const { p, w, worm } = setup()
  const { dx, dz } = w
  for (let i = 0; i < 180; i++) {
    p.x += (dz * 1.55) / 30
    p.z -= (dx * 1.55) / 30
    worm.advance(1 / 30, ground, p, 1.55)
  }
  assert.equal(w.dx, dx)
  assert.equal(w.dz, dz)
  worm.advance(1 / 30, { ...ground, conditions: () => drum }, p, 1.55)
  assert.notEqual(w.dx, dx)
})

test('large worms stalk for minutes with a variable deadline and remain saveable', () => {
  const sizes = []
  const arrivals = []
  for (const seed of [1, 71]) {
    const { worm, w, p } = setup(seed)
    assert.ok(w.radius > 70 && w.remaining > 700)
    sizes.push(w.radius)
    for (let i = 0; i < 300 * 30 && !worm.caught; i++) {
      worm.advance(1 / 30, ground, p, 0)
      const v = wormView(w, ground, p)
      if (v.range >= v.r + 42 || (v.radial && v.elapsed < -2.5)) assert.equal(v.shake, 0)
      if (i === 180 * 30) assert.ok(validWorm(structuredClone(worm.state)))
    }
    assert.ok(worm.caught && w.age > 240 && w.age <= 300)
    arrivals.push(w.age)
  }
  assert.ok(Math.abs(sizes[0] - sizes[1]) < 1 && Math.abs(arrivals[0] - arrivals[1]) > 20)
})
test('a sinkhole holds its centre through a reload and swallows only the area inside the rim', () => {
  const { worm, w, p } = setup(1, 'sinkhole')
  for (let i = 0; i < 30 * 30; i++) worm.advance(1 / 30, ground, p, 0)
  const start = wormView(w, ground, p)
  assert.ok(start.radial && start.range < 0.01 && start.shake === 0)
  for (const [distance, swallowed] of [
    [0.85, true],
    [1.05, false],
  ]) {
    const copy = new Worm(1, structuredClone(worm.state))
    const player = { ...p, x: distance * w.radius, airborne: true }
    for (let i = 0; i < 15 * 30 && copy.state.charge && !copy.caught; i++) {
      const view = wormView(copy.state.charge, ground, player)
      assert.ok(view.radial && Math.hypot(view.x - start.x, view.z - start.z) < 0.001)
      copy.advance(1 / 30, ground, player, 6.6)
    }
    assert.equal(copy.caught, swallowed)
    if (!swallowed) assert.equal(copy.state.charge, null)
  }
})
test('old straight charges load, invalid sizes, timing and attack types do not', () => {
  const { worm, w } = setup(2)
  delete w.strikeAt
  delete w.below
  assert.ok(validWorm(worm.state))
  for (const fields of [
    { below: 1 },
    { radius: maxWormRadius + 1 },
    { strikeAt: -1 },
    { strikeAt: 301 },
    { strikeAt: NaN },
  ]) {
    assert.equal(validWorm({ ...worm.state, charge: { ...w, ...fields } }), false)
  }
})
test('the rumble drops in pitch with size and falls silent when the encounter ends', () => {
  const gains = (sound) => [
    ...sound.bass,
    ...sound.noise,
    sound.voice,
    sound.rattle,
    sound.grind,
    sound.gravel,
  ]
  const silent = wormSound(undefined, 0, 0, 0)
  assert.ok(gains(silent).every((v) => v === 0))
  const { w, p } = setup(1, 'colossus')
  w.age = 3
  const view = wormView(w, ground, p)
  const huge = wormSound(view, 0, 0, 3)
  const small = wormSound({ ...view, r: 10 }, 0, 0, 3)
  assert.ok(huge.sub < 29 && huge.sub < small.sub)
  assert.ok(gains(huge).every((v) => Number.isFinite(v) && v >= 0) && huge.bass[0] > 0)
  const end = wormSound(undefined, 0, 3, 3)
  assert.ok(gains(end).every((v) => v < 0.001))
})

test('a giant beyond the terrain window survives a checkpoint and accelerates into a fatal breach', () => {
  const { worm, w, p } = setup(7109, 'colossus')
  assert.ok(w.remaining > 2200 && w.speed > 50)
  for (let i = 0; i < 6 * 60; i++) worm.advance(1 / 60, ground, p, 0)
  const first = wormView(w, ground, p)
  assert.ok(first.range > 2000 && first.fade === 1 && first.shake === 0 && !w.locked)
  assert.ok(validWorm(worm.state))
  const loaded = new Worm(7109, structuredClone(worm.state))
  const charge = loaded.state.charge
  let high = 0,
    impact = 0,
    crestTime = 0,
    impactTime = 0
  for (let i = 0; i < 70 * 60 && !loaded.caught; i++) {
    loaded.advance(1 / 60, ground, p, 0)
    const view = wormView(charge, ground, p)
    if (view.y > high) {
      high = view.y
      crestTime = view.age
    }
    if (view.impact > impact) {
      impact = view.impact
      impactTime = view.age
    }
  }
  assert.ok(high > w.radius * 0.9 && impact > 0.95 && impactTime > crestTime)
  assert.ok(loaded.caught && charge.age > 66 && charge.age < 70)
  for (const fields of [{ speed: 65 }, { remaining: 4000 }]) {
    assert.equal(validWorm({ ...worm.state, charge: { ...w, ...fields } }), false)
  }
})

test('leaving quietly before the final charge avoids even the fastest preview', () => {
  const { worm, p } = setup(7109, 'colossus')
  for (let i = 0; i < 80 * 30 && worm.state.charge; i++) {
    p.z += 1.55 / 30
    worm.advance(1 / 30, ground, p, 1.55)
  }
  assert.ok(!worm.caught && !worm.state.charge)
})

test('spray follows the previous vents around a turn and resets for another encounter', () => {
  const wake = new Wake()
  const sample = (age, x, z) => wake.sample({ age, x, z, r: 10, height: 7, lift: 0, impact: 0 })
  sample(0, 900000, 5300)
  sample(0.5, 900010, 5300)
  const data = sample(1, 900010, 5320)
  assert.deepEqual(data.slice(0, 4), [0, 0, 0, -1])
  assert.deepEqual(data.slice(4, 8), [0, -1, 0, -1])
  assert.deepEqual(data.slice(12, 16), [-0.5, -2, 0, -1])
  assert.deepEqual(data.slice(-4), [-1, -2, 0, -1])
  assert.deepEqual(sample(0, -100, 20).slice(-4), [0, 0, 0, -1])
})

test('overlook frames a maximum-range charge from the ridge all the way to contact', () => {
  const p = { ...person(), ...encounters.overlook.start }
  const ground = new Terrain(7109, undefined, nextCenter(p.x, 0), nextCenter(p.z, 0))
  const worm = new Worm(ground.seed)
  worm.summon(ground, p, 'overlook')
  const w = worm.state.charge
  const eye = ground.sample(p.x, p.z) + 1.7
  assert.equal(w.radius, maxWormRadius)
  assert.equal(w.radius * 2, 450)
  assert.ok(validWorm(worm.state))
  assert.equal(w.remaining, 2621)
  assert.ok(Math.abs(Math.atan2(-w.dx, -w.dz) - p.yaw) < 0.001)
  // Check the view from the player's eye over every intervening crest.
  let horizon = -Infinity
  let low = eye
  for (let d = 1; d <= w.remaining; d += 2) {
    const y = ground.sample(p.x - w.dx * d, p.z - w.dz * d)
    if (d < 400) low = Math.min(low, y)
    assert.ok(y + w.radius > eye + horizon * d)
    horizon = Math.max(horizon, (y - eye) / d)
  }
  assert.ok(eye - low > 60)
  for (let i = 0; i < 85 * 30 && !worm.caught && worm.state.charge; i++)
    worm.advance(1 / 30, ground, p, 0)
  assert.ok(worm.caught && w.dive === 0 && w.age > 79 && w.age < 81)
})

test('a giant carries bass at maximum range, ducks wind on approach and releases it afterwards', () => {
  const { w, p } = setup(7109, 'overlook')
  w.age = 5
  const view = wormView(w, ground, p)
  const far = wormSound(view, 0, 0, 0)
  const near = wormSound({ ...view, range: 120 }, 0, 0, 0)
  const quiet = wormSound(undefined, 0, 0, 0)
  assert.ok(far.bass[0] > 0.04 && near.bass[0] > far.bass[0])
  assert.ok(far.bass[4] > 0 && far.sub * 4 > 90)
  assert.ok(near.windGain > 0 && near.windGain < 0.25 && near.windGain < far.windGain)
  assert.equal(quiet.windGain, 1)
})

test('old airborne sand stays above its launch site for the longest dust lifetime', () => {
  const wake = new Wake()
  let track
  for (let age = 0; age <= 26; age += 0.125) {
    track = wake.sample({ age, x: 30 * age, z: 0, height: age, r: maxWormRadius, impact: 0, lift: 0 })
  }
  // Keep both interpolation taps through the longest suspension time.
  const lifetime = 15.7 * (0.36 + 0.64 * Math.sqrt(maxWormRadius / 75))
  const tap = Math.ceil(lifetime / wakeInterval)
  assert.equal(track[tap * 4], (-tap * wakeInterval * 30) / maxWormRadius)
  assert.equal(track[tap * 4 + 2], (-tap * wakeInterval) / maxWormRadius)
})

test('the rolling bass falls after a pulse and the sound widens as the front reaches the listener', () => {
  const { w, p } = setup(7109, 'overlook')
  const view = wormView(w, ground, p)
  const at = (age, range = 140) => wormSound({ ...view, age, range, fade: 1 }, 0, 0, 0)
  const onset = at(0.36)
  const tail = at(3.1)
  assert.ok(onset.undertone > tail.undertone * 1.3 && tail.undertone > 25)
  assert.ok(onset.bass.at(-2) > tail.bass.at(-2))
  assert.ok(onset.spread > at(0.36, 2100).spread)
  const silent = wormSound({ ...view, fade: 0 }, 0, 0, 0)
  assert.ok([...silent.bass, ...silent.noise, silent.voice].every((gain) => gain === 0))
})

const listener = (yaw, pitch = 0, y = 0) => ({
  position: { x: 0, y, z: 0 },
  rotation: { x: pitch, y: yaw },
})

test('the acoustic bearing follows the camera through a turn, including the radial strike', () => {
  const { w, p } = setup(7109, 'overlook')
  for (const radial of [false, true]) {
    const head = { ...wormView(w, ground, p), x: 0, y: -16, z: 280, radial }
    const front = wormSource(head, listener(0))
    const back = wormSource(head, listener(Math.PI))
    const left = wormSource(head, listener(Math.PI / 2))
    const right = wormSource(head, listener(-Math.PI / 2))
    assert.ok(left.pan < -0.6 && right.pan > 0.6)
    assert.equal(left.gain, right.gain)
    assert.ok(front.gain > left.gain && left.gain > back.gain)
    assert.ok(front.gain > back.gain * 2 && front.cutoff > back.cutoff)
    assert.equal(front.pan, 0)
    assert.ok(Math.abs(back.pan) < 1e-6)
  }
})

test('the listener hears the surface of buried sand, the raised jaw and the approach from above', () => {
  const { w, p } = setup(7109, 'overlook')
  const head = { ...wormView(w, ground, p), x: 0, y: -45, z: 0 }
  const farToNear = [2500, 1200, 600, 280, 100, 30].map((z) => wormSource({ ...head, z }, listener(0)))
  for (let i = 1; i < farToNear.length; i++) {
    assert.ok(farToNear[i].gain > farToNear[i - 1].gain)
    assert.ok(farToNear[i].cutoff > farToNear[i - 1].cutoff)
  }
  const down = wormSource(head, listener(0, Math.PI / 2, 200))
  const up = wormSource(head, listener(0, -Math.PI / 2, 200))
  assert.equal(down.distance, 200)
  assert.ok(down.gain > up.gain)
  assert.equal(wormSource({ ...head, y: 68 }, listener(0, 0, 200)).distance, 132)
  const inside = wormSource(head, listener(Math.PI / 2))
  assert.ok(Math.abs(inside.pan) < 1e-6 && inside.gain === 1)
})

test('pressure alone can stir the ground without projecting a worm call', () => {
  const warning = wormSound(undefined, 1, 0, 4)
  assert.equal(warning.voice, 0)
  assert.ok(warning.bass.every((gain) => gain === 0))
  assert.ok(warning.noise.some((gain) => gain > 0))
})

test('the exposed head rises above sprinting without changing quiet or distant footsteps', () => {
  const { w, p } = setup(7109, 'colossus')
  const head = { ...wormView(w, ground, p), fade: 1, lift: 1, range: 320, impact: 0 }
  const mix = (overrides) => wormSound({ ...head, ...overrides }, 0, 0, 0)
  for (const quiet of [
    wormSound(undefined, 0, 0, 0),
    mix({ lift: 0 }),
    mix({ fade: 0 }),
    mix({ range: 1000 }),
  ]) {
    assert.equal(quiet.stepGain, 1)
    assert.equal(quiet.breachGain, 1)
    assert.equal(quiet.presenceDb, 0)
  }
  const loud = mix({})
  assert.ok(loud.stepGain > 0 && loud.stepGain < 0.2)
  assert.ok(loud.breachGain > 4)
  const boostDb = 20 * Math.log10(loud.breachGain) + loud.presenceDb
  assert.ok(boostDb > 19 && boostDb < 21)
  assert.ok(mix({ impact: 1 }).breachGain < loud.breachGain)
  assert.equal(mix({ range: 0 }).breachGain, 1)
  // The extra gain tapers as the head advances. Its total level should
  // still climb between the breach and contact.
  const bass = (z) => {
    const sound = mix({ range: z })
    const source = wormSource({ ...head, x: 0, y: 0, z }, listener(0))
    return sound.bass[0] * sound.breachGain * source.gain
  }
  assert.ok(bass(320) < bass(150) && bass(150) < bass(75) && bass(75) < bass(0))
})

test('a charge keeps building through the last radius with the original sand-to-bass balance', () => {
  const { w, p } = setup(7109, 'colossus')
  const head = { ...wormView(w, ground, p), y: 0, x: 0, dx: 0, dz: -1, age: 50, lift: 1, fade: 1 }
  const level = (z) => {
    const source = wormSource({ ...head, z }, listener(0))
    const mix = wormSound(head, 0, 0, 0, source.distance)
    return { bass: source.gain * mix.bass[0], air: source.gain * mix.noise[3] }
  }
  const distant = level(1000)
  const ridge = level(300)
  const lip = level(head.r)
  const contact = level(0)
  assert.ok(ridge.bass > distant.bass * 2)
  assert.ok(lip.bass > ridge.bass * 2)
  assert.ok(contact.bass > lip.bass * 1.4)
  // Hold the pulse phase fixed to isolate the approach from individual
  // impacts. The original high sand band gains about 6 dB over the bass.
  const riseDb = 20 * Math.log10(level(30).bass / level(600).bass)
  const airDb = 20 * Math.log10(contact.air / contact.bass / (ridge.air / ridge.bass))
  assert.ok(riseDb > 20 && riseDb < 25)
  assert.ok(airDb > 5 && airDb < 7)
})

test('the grind follows the moving head after emergence and ends on a dive or catch', () => {
  const { w, p, worm } = setup(7109, 'overlook')
  let seconds = 0
  for (let i = 0; !worm.caught && i < 85 * 30; i++) {
    worm.advance(1 / 30, ground, p, 0)
    const view = wormView(w, ground, p)
    const sound = wormSound(view, 0, 0, 0)
    assert.equal(sound.rattle, 0)
    if (view.lift <= 0.33) {
      assert.equal(sound.grind + sound.gravel, 0)
    } else {
      seconds += 1 / 30
      assert.ok(sound.grind > 0 && sound.gravel > 0)
    }
  }
  assert.ok(worm.caught && seconds > 12)
  const head = wormView(w, ground, p)
  const mix = (state, caught = 0) => wormSound({ ...head, ...state }, 0, caught, 0)
  assert.ok(mix({ speed: 20 }).grind < mix({ speed: 50 }).grind)
  assert.notEqual(mix({ x: head.x + 3 }).scrape, mix({}).scrape)
  for (const end of [mix({ speed: 0 }), mix({ fade: 0 }), mix({}, 0.3)]) {
    assert.equal(end.grind + end.gravel, 0)
  }
})

test('grains rattle only during the underground warning and fall silent as the pit opens', () => {
  const { w, p } = setup(7109, 'sinkhole')
  w.locked = true
  w.age = 22
  const at = (seconds) => {
    const view = wormView({ ...w, remaining: seconds * w.speed }, ground, p)
    const sound = wormSound(view, 0, 0, 0)
    assert.equal(sound.grind + sound.gravel, 0)
    return sound.rattle
  }
  assert.equal(at(21), 0)
  assert.ok(at(6) > 0 && at(4) > at(6))
  assert.ok(at(2) < at(4))
  assert.equal(at(1), 0)
  assert.equal(at(-5), 0)
})

test('a passing head drops in pitch and a swallowed listener stays inside the roar', () => {
  const { w, p } = setup(7109, 'overlook')
  const head = { ...wormView(w, ground, p), x: 90, y: 0, dx: 0, dz: -1 }
  const at = (z, caught = 0) => wormSource({ ...head, z }, listener(0), caught)
  assert.ok(at(210).doppler > 1)
  assert.equal(at(0).doppler, 1)
  assert.ok(at(-210).doppler < 1)
  const inside = at(-210, 0.5)
  assert.equal(inside.pan, 0)
  assert.equal(inside.gain, 1)
  assert.equal(inside.doppler, 1)
  assert.equal(inside.distance, 0)
})

test('a submerged strike builds from depth even when the eye is directly above the pit', () => {
  const { w, p } = setup(7109, 'sinkhole')
  const head = { ...wormView(w, ground, p), radial: true, x: 0, z: 0, y: -10 }
  const at = (elapsed) => wormSource({ ...head, elapsed }, listener(0, 0, 1.7))
  assert.ok(at(-16).gain < at(-6).gain && at(-6).gain < at(0).gain)
  assert.ok(at(-16).cutoff < at(0).cutoff)
  assert.equal(at(-6).doppler, 1)
})

test('a thumper needs deep sand, a clear approach, and a free encounter slot', () => {
  const worm = new Worm(7109)
  const p = person()
  worm.state.pressure = 0.37
  for (const bed of [rock, { ...sand, worm: 0.54 }]) {
    assert.match(worm.plant({ ...ground, conditions: () => bed }, p, 100), /deep sand/)
  }
  assert.match(worm.plant(ground, { ...p, airborne: true }, 100), /on foot/)
  const blocked = { ...ground, conditions: (_x, z) => (z > 35 ? rock : sand) }
  assert.match(worm.plant(blocked, p, 100), /bearing/)
  assert.deepEqual(worm.state, { pressure: 0.37, cooldown: 0, count: 0, charge: null })
  assert.equal(worm.plant(ground, p, 100), undefined)
  const before = structuredClone(worm.state)
  assert.match(worm.plant(ground, p, 100), /already/)
  assert.deepEqual(worm.state, before)
  assert.ok(!validWorm({ ...before, charge: { ...before.charge, thumper: 3 } }))
})

test('thumper calls vary around the requested size and bearing without following the player', () => {
  const p = { ...person(), x: 35, z: -125, yaw: 3.07 }
  let left = 0,
    small = 0,
    radial = 0
  const anchor = { x: p.x + 1.5 * Math.sin(p.yaw), z: p.z + 1.5 * Math.cos(p.yaw) }
  for (let seed = 1; seed <= 60; seed++) {
    const worm = new Worm(seed)
    worm.plant(ground, p, 100)
    const w = worm.state.charge
    assert.ok(w.thumper && w.radius >= 42 && w.radius <= 58)
    const offset = Math.atan2(-w.dx, -w.dz) - p.yaw
    assert.ok(Math.cos(offset) >= Math.cos(Math.PI / 12))
    if (Math.sin(offset) < 0) left++
    if (w.radius < 50) small++
    if (w.below) radial++
    const resumed = new Worm(seed, structuredClone(worm.state))
    const approach = resumed.state.charge
    const walker = { ...p }
    for (let i = 0; i < 340 * 20 && resumed.state.charge && !resumed.caught; i++) {
      if (i < 360) {
        walker.x += w.dz * 0.31
        walker.z -= w.dx * 0.31
      }
      resumed.advance(0.05, ground, walker, 6.2, 0.4)
    }
    assert.ok(!resumed.caught && !resumed.state.charge && resumed.state.cooldown > 0)
    assert.ok(Math.abs(approach.x + approach.dx * approach.remaining - anchor.x) < 0.0001)
    assert.ok(Math.abs(approach.z + approach.dz * approach.remaining - anchor.z) < 0.0001)
  }
  for (const n of [left, small, radial]) assert.ok(n > 0 && n < 60)
})
test('a rising mouth reverses smoothly with no dwell at its highest point', () => {
  const { w, p } = setup(1, 'sinkhole')
  const at = (seconds) =>
    wormView({ ...w, locked: true, age: 36, remaining: -seconds * w.speed }, ground, p).y
  const peak = at(0.45)
  assert.ok(at(0) > 0 && at(0) < peak)
  for (let i = 1; i <= 60; i++) {
    const t = i * 0.05
    assert.ok(at(0.45 + t) < at(0.45 + t - 0.05))
    assert.ok(Math.abs(at(0.45 + t) - at(0.45 - t)) < 0.00001)
  }
  assert.ok(at(3.45) < -w.radius)
})
