import test from 'node:test'
import assert from 'node:assert/strict'
import { Terrain, STEP, N, HALF } from '../src/terrain.ts'
import { Player } from '../src/player.ts'

const ground = new Terrain()
const noop = () => {}
function travel(player, buttons, seconds, rate = 60, step = noop) {
  const keys = new Set(buttons)
  for (let i = 0; i < rate * seconds; i++) player.move(1 / rate, keys, step, 1)
}

test('seeded elevation agrees with mesh vertices and stays finite at borders', () => {
  const other = new Terrain(9912)
  const again = new Terrain(7109)
  assert.notEqual(other.sample(0, 0), ground.sample(0, 0))
  for (let i = 0; i < N; i += 32) {
    const x = i * STEP - HALF
    assert.equal(ground.sample(x, x), again.sample(x, x))
    assert.ok(Number.isFinite(ground.sample(x, x)))
    if (i < N - 1) assert.equal(ground.sample(x, x), ground.height[i * N + i])
  }
})

test('raising the sun reduces shadows without changing the surface', () => {
  function sunlit(angle) {
    ground.illuminate(angle)
    let total = 0
    for (let i = 0; i < ground.shadows.length; i++) total += ground.shadows[i]
    return total
  }
  const surface = ground.height.slice()
  assert.ok(sunlit(0.15) < sunlit(0.83))
  assert.deepEqual(ground.height, surface)
})

test('footfalls alternate sides, stay grounded and stop when idle', () => {
  const p = new Player(ground),
    sides = []
  travel(p, ['KeyW'], 3, 60, (x, z, yaw, side) => sides.push(side))
  assert.ok(sides.length > 5)
  assert.ok(sides.every((side, i) => side === (i % 2 ? 1 : -1)))
  travel(p, [], 2)
  assert.ok(Math.abs(p.y - ground.sample(p.x, p.z)) < 0.01)
  travel(p, ['KeyC'], 1)
  assert.ok(p.eye < 1.05)
})

test('movement at different refresh rates and sprinting', () => {
  const a = new Player(ground),
    b = new Player(ground),
    c = new Player(ground)
  travel(a, ['KeyW'], 3, 30)
  travel(b, ['KeyW'], 3, 120)
  travel(c, ['KeyW', 'ShiftLeft'], 3)
  assert.ok(Math.abs(a.z - b.z) < 0.18)
  assert.ok(c.z - b.z > 5)
})

test('both sprint keys give the same pace on foot, including diagonal movement', () => {
  for (const [shift, hz] of [
    ['ShiftRight', 120],
    ['ShiftLeft', 25],
  ]) {
    const p = new Player({ sample: () => 0 })
    const speed = () => Math.hypot(p.vx, p.vz)
    travel(p, ['KeyW', 'KeyD', shift], 2, hz)
    assert.ok(Math.abs(speed() - 7.7) < 0.001)
    travel(p, ['KeyW', 'KeyD'], 2, hz)
    assert.ok(Math.abs(speed() - 3.05) < 0.001)
    travel(p, ['KeyW', 'KeyC', shift], 2, hz)
    assert.ok(Math.abs(speed() - 1.55) < 0.001)
  }
})

test('free camera crosses the former map boundary and returns to the surface', () => {
  const p = new Player(ground)
  p.toggleFlight()
  travel(p, ['KeyW', 'ShiftLeft', 'Space'], 20, 60, () => assert.fail('footsteps during flight'))
  assert.ok(p.z > 960)
  assert.ok(p.y > 600 && p.y <= 1250)
  p.toggleFlight()
  assert.equal(p.y, ground.sample(p.x, p.z))
  p.look(0, 1e6, 1)
  assert.ok(p.pitch < Math.PI / 2)
})

test('jump is ballistic, ignores midair presses and lands with one footfall', () => {
  for (const rate of [30, 60, 120]) {
    const p = new Player({ sample: () => 0 })
    const contacts = []
    const step = () => contacts.push(p.y)
    p.jump()
    travel(p, ['KeyW'], 0.3, rate, step)
    assert.ok(p.y > 0.55 && p.airborne)
    p.jump()
    travel(p, ['KeyW'], 0.3, rate, step)
    assert.deepEqual(contacts, [])
    travel(p, ['KeyW'], 0.2, rate, step)
    assert.deepEqual(contacts, [0])
    assert.equal(p.airborne, false)
    p.toggleFlight()
    p.jump()
    assert.equal(p.airborne, false)
  }
})
