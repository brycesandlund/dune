import test from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../src/player.ts'
import { Person } from '../src/people/patrol.ts'
import { Pose } from '../src/pose.ts'
import { traceShot } from '../src/combat.ts'
import { groundRise } from '../src/wake.ts'
import { Worm, wormView } from '../src/worm.ts'

const sand = {
  sample: () => 0,
  sandWeight: () => 1,
  conditions: () => ({ rock: false, worm: 1, drum: 0 }),
}
const guardAt = (z) =>
  new Person({ x: 0, z, yaw: 0, route: [], role: 'guard', variant: 0, id: 'edge', weapon: 'lasgun' })
const walker = (z, map = sand) => Object.assign(new Player(map), { x: 0, z, yaw: 0 })
const at = (p, t, r = 225, speed = 56) =>
  wormView(
    {
      x: 0,
      z: t * speed,
      dx: 0,
      dz: 1,
      radius: r,
      speed,
      age: 50 + t,
      locked: true,
      remaining: -speed * t,
      below: false,
      dive: 0,
    },
    sand,
    p,
  )

test('the same breach sweeps the rim, topples its occupants in order, and leaves them able to get up', () => {
  for (const fps of [20, 60, 120]) {
    const dt = 1 / fps
    const worm = new Worm(7109)
    assert.ok(worm.extraction(sand, { x: 0, z: 0 }, 15, 88))
    const player = walker(-96)
    const low = walker(-96)
    low.eye = 1.02
    const guard = guardAt(-91)
    const events = []
    let before = [],
      peak = 0
    for (let frame = 1; frame <= 35 * fps; frame++) {
      worm.advance(dt, sand, player, 0)
      const waves = worm.state.charges.map((w) => wormView(w, sand, player))
      const reaction = guard.rideSand(dt, sand, before, waves)
      if (reaction === 'slip') events.push('guard')
      const result = player.rideSand(dt, before, waves)
      if (result) events.push(result)
      low.rideSand(dt, before, waves)
      assert.equal(low.footing.down, false)
      assert.equal(low.y, player.y)
      const bed = (p) => groundRise(waves, sand, p.x, p.z)
      assert.equal(player.y, bed(player))
      assert.equal(guard.y, bed(guard) - 0.031)
      peak = Math.max(peak, player.y)
      if (result === 'land') {
        assert.ok(player.eye < 0.8 && player.eye > 0.3)
        const pose = new Pose()
        pose.update(player, frame * dt, 0)
        for (const i of [9, 16]) {
          const [x, y, z, weight] = pose.joints.slice(4 * i, 4 * i + 4)
          assert.equal(weight, 1)
          assert.ok(Math.abs(y - player.surfaceAt(x, z)) < 0.12)
        }
        player.jump()
        assert.equal(player.airborne, false)
        const original = player.eye
        player.rideSand(0, waves, waves)
        assert.equal(player.eye, original)
      }
      before = waves
    }
    assert.deepEqual(events, ['guard', 'slip', 'land'])
    assert.ok(peak > 7 && !worm.caught)
    assert.ok(player.footing.waiting && player.footing.down)
    player.footing.rise()
    assert.ok(!player.footing.waiting)
    for (let i = 0; i < fps * 1.2; i++) player.rideSand(dt, [], [])
    assert.equal(player.footing.down, false)
    assert.equal(player.eye, 1.7)
    assert.equal(player.y, 0)
    assert.equal(guard.hp, 1)
    assert.equal(guard.footing.down, false)
    player.jump()
    assert.ok(player.airborne)
  }
})

test('a giant passing sideways causes one fall per crossing, and a riding-practice wave keeps you standing', () => {
  for (const fps of [20, 60, 120]) {
    for (const [radius, speed, expected] of [
      [225, 56, 1],
      [29, 22, 0],
    ]) {
      const p = walker(0)
      p.x = 1.069 * radius
      let waves = [],
        slips = 0
      for (let pass = 1; pass <= 2; pass++) {
        for (let i = -9 * fps; i < 28 * fps; i++) {
          const before = waves
          waves = [at(p, i / fps, radius, speed)]
          if (p.rideSand(1 / fps, before, waves) === 'slip') slips++
          if (p.footing.waiting) p.footing.rise()
        }
        assert.equal(slips, pass * expected)
        assert.equal(p.footing.down, false)
      }
    }
  }
})

test('the wave does not trip a walker on rock or a traveller above the sand', () => {
  const bare = walker(0, { ...sand, sandWeight: () => 0 })
  const sky = Object.assign(walker(0), { free: true, y: 100 })
  const rider = Object.assign(walker(0), { mounted: true, y: 6 })
  const jumper = walker(0)
  jumper.jump()
  const people = [bare, sky, rider, jumper]
  let before = []
  for (let i = -6 * 60; i < 6 * 60; i++) {
    const waves = [at(bare, i / 60)]
    for (const p of people) {
      p.rideSand(1 / 60, before, waves)
      assert.ok(!p.footing.down)
    }
    assert.equal(bare.y, 0)
    assert.equal(sky.y, 100)
    assert.equal(rider.y, 6)
    before = waves
  }
})

test('a moving crest against a rock ledge cannot tip the rock surface or stretch the local plane', () => {
  const shelf = { ...sand, sandWeight: (x) => Number(x > 0) }
  const p = walker(0, shelf)
  const view = { ...at(p, 0), x: 218 }
  p.follow(view)
  assert.equal(p.surfaceAt(0.2, 0), 0)
  p.x = 0.15
  p.follow(view)
  assert.ok(p.y > 1)
  assert.ok(Math.abs(p.surfaceAt(p.x + 0.35, p.z) - p.y) <= 0.35 + 1e-10)
})

test('knocked-down guards stop aiming and walking, have a low hitbox, then resume patrol', () => {
  const guard = guardAt(0)
  const player = walker(-18)
  guard.post.route = [{ x: 0, z: 20 }]
  guard.aiming = 1
  const map = {
    ...sand,
    collide() {},
    trace: (_p, _v, range) => range,
    people: new Map([['g', guard]]),
    hulls: [],
  }
  const trace = (y) => traceShot(map, { x: 0, z: -7, y: guard.y + y }, { x: 0, y: 0, z: 1 }, 20)
  const head = 1.666 * guard.scale
  assert.equal(trace(head).person, guard)
  let before = []
  for (let i = -420; i <= 0; i++) {
    const waves = [at(player, i / 60)]
    const result = guard.rideSand(1 / 60, sand, before, waves)
    before = waves
    if (result === 'land') break
  }
  assert.ok(guard.footing.down)
  guard.update(1 / 60, player, sand, map, false)
  assert.equal(guard.z, 0)
  assert.equal(guard.aiming, 0)
  assert.equal(trace(head).person, undefined)
  assert.equal(trace(0.51).person, guard)
  for (let i = 0; i < 200; i++) guard.rideSand(1 / 60, sand, [], [])
  guard.update(1 / 30, player, sand, map, false)
  assert.ok(guard.z > 0)
  assert.equal(trace(head).person, guard)
})
