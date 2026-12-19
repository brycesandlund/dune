import test from 'node:test'
import assert from 'node:assert/strict'
import { newJourney, has, award } from '../src/journey.ts'
import { Ritual, gesture, pour } from '../src/ritual.ts'
import { burrows } from '../src/landmarks.ts'

test('the keeper never administers the water by approaching, waiting or backing out', () => {
  const rite = new Ritual(),
    j = newJourney()
  assert.equal(rite.start(burrows[2], j), false)
  assert.equal(rite.start(burrows[0], j), true)
  rite.accept()
  rite.step(50, j)
  assert(rite.ready)
  assert(!rite.sample().tip)
  assert(!j.defeat)
  rite.leave()
  rite.accept()
  assert.equal(rite.step(3, j), 'left')
  assert.equal(rite.sample().lift, 0)
  assert(!j.defeat)
  assert.deepEqual(j.marks, [])
})
test('the spout clears the eye on the way to the lips', () => {
  for (let tick = 0; tick <= 4 * 120; tick++) {
    const { lift, offer, tip } = gesture(1.75, tick / 120, 0)
    const { x, y, z, tilt, turn } = pour(lift, offer, tip)
    const eyeHeight = 1.438 - 0.036 * offer,
      eyeZ = 1.43 - 0.528 * offer,
      eyeX = 0.048 * (1 - offer)
    for (let j = 0; j <= 32; j++) {
      const dist = (0.307 * j) / 32
      const dx = x + Math.sin(turn) * Math.sin(tilt) * dist - eyeX
      const dy = y + Math.cos(tilt) * dist - eyeHeight
      const dz = z + Math.cos(turn) * Math.sin(tilt) * dist - eyeZ
      assert(Math.hypot(dx, dy, dz) > 0.08)
      if (tip === 1 && j === 32) assert(Math.hypot(dx, dy + 0.096, dz) < 0.006)
    }
  }
})
for (const trained of [false, true])
  test(
    'the water of life resolves once, after the pour, ' + (trained ? 'with' : 'without') + ' training',
    () => {
      const rite = new Ritual(),
        j = newJourney()
      if (trained) award(j, 'voice')
      assert(rite.start(burrows[1], j))
      rite.step(2, j)
      rite.accept()
      rite.leave()
      const events = []
      for (let i = 0; i < 130; i++) {
        if (i === 21) {
          assert(rite.sample().draw > 0)
          assert.equal(rite.sample().tip, 0)
        }
        if (i === 63) {
          assert(rite.sample().tip > 0.6)
          assert(!j.defeat)
          assert(!has(j, 'memory'))
        }
        if (i === 40) {
          const v = rite.sample()
          rite.step(0, j)
          assert.deepEqual(rite.sample(), v)
        }
        const event = rite.step(0.05, j)
        if (event) events.push(event)
      }
      assert.deepEqual(
        events,
        trained ? ['stopper', 'sip', 'memory', 'awaken'] : ['stopper', 'sip', 'poison'],
      )
      assert.equal(has(j, 'memory'), trained)
      assert.equal(j.defeat, trained ? undefined : 'water of life')
      assert(!rite.active)
      assert.equal(rite.sample().tip, 0)
      assert(!rite.start(burrows[0], j))
    },
  )
