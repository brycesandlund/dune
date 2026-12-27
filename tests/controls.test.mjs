import test from 'node:test'
import assert from 'node:assert/strict'
import { controlGuide } from '../src/controls.ts'
import { award, newJourney, draw } from '../src/journey.ts'
import { equipment } from '../src/sites.ts'
import { canCycle, discard, passiveKit, toolHint } from '../src/loadout.ts'

const game = { mode: 'world', touch: false }
const pack = (j, found = [], ctx = {}) =>
  Object.fromEntries(controlGuide(j, equipment(found), { ...game, ...ctx }).flatMap((g) => g.actions))

test('a fresh traveller learns only basic movement, chat, interactions and menus', () => {
  for (const touch of [false, true]) {
    const rows = pack(newJourney(), [], { touch })
    assert.equal(rows.Controls, touch ? 'Pause → Controls' : 'Hold Tab')
    assert.ok(rows.Move && rows.Sprint && rows.Talk && rows['Inventory / share water'])
    assert.equal(rows['Speak nearby'], touch ? 'Chat icon' : 'Y')
    assert.doesNotMatch(
      JSON.stringify(rows),
      /beacon|hook|worm|weapon|jump then|suspensor|sandwalk|flight|gear|thumper|memory|notes|shield|diagnostic|sword|blade|crew|game speed|scope|food|vision|reload|voice/i,
    )
  }
})
test('the guide follows drops, applies the handbook lesson and keeps the two books separate', () => {
  const j = newJourney(),
    found = ['scope:post']
  award(j, 'handbook')
  draw(j, 'scope', equipment(found))
  assert.doesNotMatch(toolHint('scope'), /Q to cycle/)
  assert.doesNotMatch(toolHint('scope', 'scope'), /Q to cycle/)
  assert.match(toolHint('scope', 'maula'), /Q to cycle/)
  const first = pack(j, found)
  assert.ok(first['Field scope'] && first.Sandwalk && first['Drop active item'])
  assert.match(first.Sandwalk, /X to turn on/)
  assert.match(pack(j, found, { sandwalkOn: true }).Sandwalk, /X to turn off/)
  assert.ok(!first['Next item'] && !first['Field notes'])
  assert.equal(canCycle(j, equipment(found), true), false)
  award(j, 'maula')
  const next = pack(j, found)
  assert.ok(next['Next item'] && next.Fire && next.Reload)
  assert.equal(canCycle(j, equipment(found), true), true)
  assert.ok(!next['Weapon sight'])
  discard(j, found, 'scope')
  assert.ok(!pack(j, found)['Field scope'] && !pack(j, found)['Next item'])
  assert.equal(canCycle(j, equipment(found), true), false)
  award(j, 'lasgun')
  assert.ok(pack(j, found)['Weapon sight'])
  award(j, 'notes')
  assert.equal(pack(j, found)['Field notes'], 'N')
  assert.ok(passiveKit(j, equipment(found)).includes('Field notes'))
  assert.equal(pack(j, found, { touch: true })['Field notes'], 'Pack → Field notes')
  const notesOnly = newJourney()
  award(notesOnly, 'notes')
  assert.ok(!pack(notesOnly).Sandwalk)
})
test('touch hints and buttons require the same gear and training as the keyboard guide', () => {
  const j = newJourney()
  j.hookPair = true
  assert.ok(!pack(j)['Cast hooks at the flank'])
  for (const mark of [
    'ride',
    'voice',
    'memory',
    'crysknife',
    'suspensor',
    'shield',
    'burner',
    'beacon',
    'extractor',
  ])
    award(j, mark)
  const hints = pack(j, ['thumper:post'], { touch: true })
  assert.ok(
    hints['Balance and turn'] &&
      hints['Cast hooks at the flank'] &&
      hints['The Voice'] &&
      hints['Slice / stab'],
  )
  assert.equal(hints['Ancestral memory'], 'Pack → Ask')
  assert.equal(hints['Tune / cancel thumper'], 'Tune / Cancel')
  assert.equal(hints['Send / cancel beacon'], 'Signal / Cancel')
  assert.equal(pack(j)['Send / cancel beacon'], 'Left click')
  assert.ok(!pack(j, [], { mode: 'field' })['Send / cancel beacon'])
  assert.ok(hints.Suspensors && hints['Shield belt'] && hints['Plant stone burner'])
  assert.ok(!hints['Field notes'])
  j.hookPair = false
  assert.ok(!pack(j)['Cast hooks at the flank'] && !pack(j)['Balance and turn'])
  assert.ok(pack(j, [], { meal: true })['Accept food'])
})
test('travel and practice controls stay local to the current seat, mount or test mode', () => {
  const j = newJourney()
  const pilot = pack(j, [], { seat: 0 })
  const navigator = pack(j, [], { seat: 3, touch: true })
  const engineer = pack(j, [], { seat: 4 })
  assert.ok(pilot.Boost && pilot.Fire && pilot['Switch weapons'])
  assert.ok(!navigator.Fire && !navigator.Boost && navigator['Mark target'])
  assert.ok(!engineer.Fire && !engineer.Zoom && engineer['Reload mounts'])
  assert.ok(!pack(j)['Balance and turn'] && pack(j, [], { riding: true })['Balance and turn'])
  assert.ok(!pack(j).Parry && pack(j, [], { trial: { stage: 'fight' } }).Parry)
  assert.ok(!pack(j, [], { trial: { stage: 'fight', dropped: true } })['Shed shield'])
  const scene = pack(j, [], { mode: 'rehearsal' }),
    visit = pack(j, [], { mode: 'field' })
  assert.ok(scene['Game speed'] && !scene['Free camera'])
  assert.ok(visit['Free camera'] && !visit['Speak nearby'])
})
