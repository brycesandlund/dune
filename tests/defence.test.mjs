import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/combat.ts'
import { Defence, fronts } from '../src/defence.ts'
import { newJourney } from '../src/journey.ts'

function field(where) {
  const people = new Map()
  const map = { people, hulls: [], trace: (_p, _v, d) => d, sample: () => 0, collide: () => {} }
  const j = newJourney()
  const battle = new Battle(
    map,
    j,
    () => {},
    () => {},
    () => {},
  )
  const player = { ...fronts[where], eye: 1.7, y: 0, bob: 0 }
  const trial = new Defence(where, battle)
  const tick = (shots = false) => {
    const dt = 0.05
    for (const p of people.values()) p.update(dt, player, map, map, false)
    trial.step(dt, player)
    if (shots) {
      const target = trial.attackers.find((p) => p.hp > 0)
      if (target) {
        player.yaw = Math.atan2(target.x - player.x, target.z - player.z)
        player.pitch = Math.atan2(0.444, Math.hypot(target.x - player.x, target.z - player.z))
        battle.shoot(player)
      }
    }
    battle.step(dt, player, true)
  }
  return { trial, tick, battle, player }
}
for (const front of Object.keys(fronts)) {
  test(front + ' watch responds to a call for help and repels two columns with player support', () => {
    const { trial, tick, battle } = field(front)
    for (let i = 0; i < 100; i++) tick()
    assert.equal(trial.attackers.length, 0)
    trial.enlist(trial.allies[0], "Don't fight")
    assert.equal(trial.state, 'waiting')
    trial.enlist(trial.allies[0], 'Will you help me hold the gate?')
    assert.ok(trial.joined)
    assert.ok(trial.air.active)
    trial.begin(false)
    assert.equal(trial.attackers.length, 4)
    for (let i = 0; i < 830; i++) tick(true)
    assert.equal(trial.attackers.length, 8)
    assert.equal(battle.j.defeat, undefined)
    assert.equal(trial.state, 'won')
    assert.ok(!trial.air.active)
  })
  test(front + ' assault can overrun an abandoned position without a defender present', () => {
    const { trial, tick, player } = field(front)
    trial.begin(false)
    player.x += 230
    for (let i = 0; i < 1100; i++) tick()
    assert.equal(trial.state, 'overrun')
    assert.ok(!trial.joined)
    assert.ok(!trial.air.active)
  })
}
