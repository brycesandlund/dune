import test from 'node:test'
import assert from 'node:assert/strict'
import { DuneSong, sandDescent } from '../src/sound.ts'
import { Player } from '../src/player.ts'

test('only steep downhill travel on sand drives the song', () => {
  const p = new Player({ sample: (_, z) => -0.5 * z, light: {} })
  p.vz = 3
  assert.equal(sandDescent(p), 1.5)
  p.airborne = true
  assert.equal(sandDescent(p), 0)
  p.airborne = false
  p.vz = -3
  assert.equal(sandDescent(p), 0)
  p.vz = 3
  p.ground.light = new Proxy({}, { get: () => 255 })
  assert.equal(sandDescent(p), 0)
})
test('a sustained slide rings out once and fades even if descent continues', () => {
  const song = new DuneSong()
  const levels = Array.from({ length: 150 }, () => song.update(0.1, 2))
  assert.ok(levels.slice(0, 11).every((x) => x === 0))
  assert.ok(Math.max(...levels) > 0.99)
  assert.ok(levels.slice(65).every((x) => x === 0))
})
