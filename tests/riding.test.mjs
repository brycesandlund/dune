import assert from 'node:assert/strict'
import test from 'node:test'
import { Worm, validWorm } from '../src/worm.ts'
import { Player } from '../src/player.ts'
import { newJourney, draw, hooksDrawn, verifyJourney } from '../src/journey.ts'
import { Riding, flank, fallRisk } from '../src/riding.ts'
const ground = {
  sample: () => 1.25,
  sandWeight: () => 1,
  conditions: () => ({ rock: false, drum: 1, worm: 1 }),
}
function setup(r = 29, side = 1, fate = 0) {
  const p = new Player(ground),
    j = newJourney(),
    worm = new Worm(7109)
  const w = {
    x: 0,
    z: 0,
    dx: 0,
    dz: 1,
    age: 25,
    speed: 23,
    radius: r,
    remaining: -0.58 * r,
    below: false,
    dive: 0,
    locked: true,
  }
  worm.state.charges.push(w)
  worm.state.count++
  const ride = new Riding(
    worm,
    p,
    j,
    () => {},
    () => {},
    () => fate,
  )
  Object.assign(p, {
    x: side * (r + 1),
    z: -r * 0.58,
    y: r * 1.25,
    airborne: true,
    pitch: -1.53,
    yaw: 5.2,
  })
  return { worm, w, p, j, ride }
}
test('only a trained rider leaping beside the exposed flank can engage the hooks, at every scale', () => {
  for (const radius of [8, 29, 122, 225])
    for (const side of [-1, 1]) {
      const { worm, w, p, j, ride } = setup(radius, side)
      assert.equal(flank(w, p), side)
      assert.equal(flank({ ...w, below: true }, p), 0)
      assert.equal(flank({ ...w, locked: false }, p), 0)
      assert.equal(flank(w, { x: 0, z: 0 }), 0)
      assert.ok(!ride.use(worm, p))
      j.marks.push('ride')
      p.airborne = false
      assert.ok(!ride.use(worm, p))
      p.airborne = true
      const before = [p.x, p.y, p.z]
      assert.ok(ride.use(worm, p) && validWorm(worm.state))
      assert.equal(p.mounted, true)
      assert.ok(Math.hypot(p.x - before[0], p.y - before[1], p.z - before[2]) < 0.001)
      const duplicate = structuredClone(worm.state)
      duplicate.charges.push({ ...w })
      duplicate.count++
      assert.ok(!validWorm(duplicate))
    }
})
test('missing corrections loses the rider. Balanced rides resume and release back onto sand', () => {
  for (const balance of [false, true]) {
    let { worm, w, p, j, ride } = setup()
    j.marks.push('ride')
    assert.ok(ride.use(worm, p))
    let peak = p.y
    for (let i = 0; i < 800 && !j.defeat && ride.active; i++) {
      if (balance && i === 182) {
        const saved = { x: p.x, y: p.y, z: p.z }
        worm = new Worm(7109, structuredClone(worm.state))
        w = worm.state.charges[0]
        p = new Player(ground)
        ride = new Riding(
          worm,
          p,
          j,
          () => {},
          () => {},
        )
        assert.ok(p.mounted && Math.hypot(p.x - saved.x, p.y - saved.y, p.z - saved.z) < 0.001)
      }
      if (balance && i === 610) ride.use(worm, p)
      const lean = w.hooks.roll + 0.56 * w.hooks.speed
      const keys = new Set(balance && Math.abs(lean) > 0.05 ? [lean > 0 ? 'KeyA' : 'KeyD'] : [])
      worm.advance(1 / 60, ground, p, 0)
      ride.step(worm, p, 1 / 60, keys)
      peak = Math.max(peak, p.y)
      assert.ok(validWorm(worm.state))
    }
    assert.equal(ride.active, undefined)
    if (balance) {
      assert.ok(!j.defeat && !p.mounted && !w.hooks && !worm.caught)
      assert.ok(p.z > 210 && w.dive > 0 && peak > 31)
      assert.equal(p.y, 1.25)
    } else assert.equal(j.defeat, 'fall')
  }
})

test('Stilgar grants the pair for the life of a run. Holstered hooks cannot grab a flank', () => {
  const { p, ride, j, worm } = setup()
  const start = newJourney()
  assert.equal(draw(j, 'hooks'), false)
  assert.equal(verifyJourney(start, { ...j, hooks: true }, 7109, p), null)
  j.marks.push('ride')
  assert.ok(hooksDrawn(j))
  assert.ok(draw(j) && !hooksDrawn(j) && !ride.use(worm, p))
  assert.ok(draw(j, 'hooks') && ride.use(worm, p))
  assert.equal(verifyJourney(j, structuredClone(j), 7109, p), 0)
})

test('missed casts near the jaws and bad spills are increasingly lethal, voluntary releases are safe', () => {
  for (const riding of [false, true]) {
    assert.ok(fallRisk(8, riding) > 0 && fallRisk(8, riding) < fallRisk(40, riding))
    assert.ok(fallRisk(40, riding) < fallRisk(225, riding) && fallRisk(225, riding) < 1)
    for (const r of [8, 225]) {
      const { p, j, ride, worm, w } = setup(r, 1, 0.6)
      j.marks.push('ride')
      p.z = 0
      p.x = 4 * r
      assert.equal(ride.use(worm, p), false)
      p.x = r + 1
      if (riding) p.z = -0.58 * r
      assert.ok(ride.use(worm, p))
      if (riding) {
        w.hooks.roll = 0.97
        w.hooks.time = 2
        w.hooks.speed = 1
        for (let i = 0; i < 100 && ride.active; i++) {
          worm.advance(1 / 60, ground, p, 0)
          ride.step(worm, p, 1 / 60, new Set())
          assert.ok(validWorm(worm.state))
        }
      }
      if (r === 8) assert.ok(!j.defeat && p.footing.down && !ride.active)
      else assert.equal(j.defeat, 'fall')
    }
  }
})

test('a held lean steers the animal both ways, while looking around alone does not turn it', () => {
  for (const sign of [-1, 0, 1]) {
    const { worm, w, p, ride, j } = setup()
    j.marks.push('ride')
    ride.use(worm, p)
    for (let i = 0; i < 345; i++) {
      p.yaw += 0.003
      const error = w.hooks.roll + w.hooks.speed * 0.52 - sign * 0.44
      worm.advance(1 / 60, ground, p, 0)
      ride.step(worm, p, 1 / 60, new Set([error > 0 ? 'KeyA' : 'KeyD']))
    }
    assert.ok(ride.active && !j.defeat)
    assert.ok(sign ? w.dx * sign > 0.7 && w.x * sign > 38 : Math.abs(w.dx) < 0.04)
  }
})
