import { has, ownsHooks, type Journey } from './journey.ts'
import { loadout } from './loadout.ts'
import { isGun } from './stores.ts'
import { stations } from './flight.ts'
import type { Equipment } from './sites.ts'

type Context = {
  mode: 'world' | 'rehearsal' | 'field'
  touch: boolean
  seat?: number
  riding?: boolean
  sandwalkOn?: boolean
  meal?: boolean
  trial?: { stage: string; dropped?: boolean }
}

type Group = { title: string; actions: [string, string][] }

// Describe the traveller's own controls, including things they can switch
// to. Keep the quick reference independent of the discoverable journal.
export function controlGuide(j: Journey, kit: Equipment, ctx: Context) {
  const { mode, touch, seat, riding, trial } = ctx
  const shared = mode !== 'field'
  const groups: Group[] = []
  function group(title: string) {
    const section: Group = { title, actions: [] }
    groups.push(section)
    return (action: string, keyboard: string, gesture?: string) => {
      const input = touch ? gesture : keyboard
      if (input) section.actions.push([action, input])
    }
  }

  const move = group('Movement')
  if (!riding && (seat === undefined || seat === 0)) {
    move('Move', 'W A S D', 'Drag on the left')
    if (!trial) move(seat === 0 ? 'Boost' : 'Sprint', 'Shift', 'Push past the ring')
  }
  move('Look around', 'Mouse / arrows', 'Swipe on the right')
  if (trial) {
    const pit = group('The ring')
    if (trial.stage === 'entry') pit('Enter the ring', 'E', 'Enter the ring')
    pit('Field glasses', 'Q', 'Glasses icon')
    pit('Cut / thrust', 'Left / right click', 'Cut / Thrust')
    pit('Parry', 'Space', 'Parry')
    if (!trial.dropped) pit('Shed shield', 'H', 'Shed shield')
  } else if (seat !== undefined) {
    const crew = group(stations[seat].role)
    if (seat === 0) {
      crew('Lift / descend', 'Space / C', 'Hold Up / Down')
      crew('Refuel at a pad', 'Land and exit', 'Land and exit')
      crew('Switch weapons', 'Q', 'Switch')
    }
    if (seat === 3) crew('Mark target', 'Left click', 'Mark')
    else if (seat === 4) crew('Reload mounts', 'Left click', 'Refill')
    else {
      crew('Fire', 'Left click', 'Hold Fire')
      crew('Reload', 'R', 'Reload')
    }
    if (seat !== 4) crew('Zoom', 'Hold right click', 'Aim')
    crew('Leave on the ground', 'E', 'Exit')
  } else if (!riding) {
    move('Jump / get up', 'Space', 'Jump / tap prompt')
    move('Crouch', 'C', 'Tap Crouch')
    if (has(j, 'step'))
      move(
        'Sandwalk',
        `X to turn ${ctx.sandwalkOn ? 'off' : 'on'} · Shift to sprint`,
        `Tap Sandwalk · ${ctx.sandwalkOn ? 'On' : 'Off'}`,
      )
    if (shared && has(j, 'suspensor')) {
      move('Suspensors', 'V', 'Float')
      move('Rise / sink', 'Space / C', 'Hold Up / Down')
    }

    const interact = group('Interactions')
    interact(shared ? 'Interact / revive' : 'Interact', 'E', 'Tap a prompt')
    interact('Loot a fallen traveller', 'Look at pack + E', 'Look at pack and tap Loot')
    interact('Talk', 'Enter', 'Tap Talk')
    interact(
      'Punch',
      shared ? 'F or left click empty-handed' : 'Left click empty-handed',
      'Hold Punch empty-handed',
    )
    if (has(j, 'voice')) interact('The Voice', 'Type V: in dialogue', 'Type V: in dialogue')
    if (has(j, 'memory')) interact('Ancestral memory', 'Shift + Enter', 'Pack → Ask')
    if (ctx.meal) interact('Accept food', 'B', 'Tap the offer')
    if (shared) interact('Speak nearby', 'Y', 'Chat icon')
    interact(shared ? 'Inventory / share water' : 'Inventory', 'I', 'Pack icon')

    const items = loadout(j, kit, shared).map((slot) => slot.id)
    const gear = group('Equipment')
    if (items.length > 1) gear('Next item', 'Q', 'Next')
    if (items.length) gear('Drop active item', 'G', 'Pack → Drop')
    if (kit.paracompass) gear('Map range', 'Scroll', 'Tap the map')
    if (has(j, 'notes')) gear('Field notes', 'N', 'Pack → Field notes')
    if (has(j, 'shield')) gear('Shield belt', 'H', 'Shield')
    if (items.some(isGun)) {
      gear('Fire', 'Left click', 'Hold Fire')
      gear('Reload', 'R', 'Reload')
    }
    if (items.includes('crysknife') || items.includes('sword'))
      gear('Slice / stab', 'Left / right click', 'Slice / Stab')
    if (items.includes('extractor')) gear('Draw water from a body', 'E or left click', 'Draw')
    if (items.includes('beacon')) gear('Send / cancel beacon', 'Left click', 'Signal / Cancel')
    if (items.includes('seeker')) {
      gear('Hunter-Seeker · launch / strike', 'Left click', 'Launch / Strike')
      gear('Steer / rise / sink', 'WASD · Space / C', 'Stick · Up / Down')
      gear('Recall dart', 'E or right click', 'Recall')
    }
    if (items.includes('burner'))
      gear('Plant stone burner', 'Left click · 12 s fuse', 'Plant · 12 s fuse')
    if (items.includes('thumper')) {
      gear('Tune / cancel thumper', 'Left / right click', 'Tune / Cancel')
      gear('Set diameter', 'Scroll or ↑ / ↓', '− / +')
      gear('Plant on deep sand', 'Left click or Enter', 'Plant')
    }
    const rifle = items.includes('lasgun') || items.includes('cutter')
    if (rifle) gear('Weapon sight', 'Hold right click', 'Aim')
    if (items.includes('scope')) gear('Field scope', 'Left click', 'Look / Lower')
    if (rifle || items.includes('scope')) gear('Zoom · 2× / 4× / 8×', 'Scroll or PgUp / PgDn', '− / +')
  }

  // Let a trained rider read the instructions while still on the ground.
  if (riding || (!trial && seat === undefined && has(j, 'ride') && ownsHooks(j))) {
    const ride = group('Worm riding')
    if (!riding) ride('Cast hooks at the flank', 'Jump then E', 'Leap then Cast')
    ride('Balance and turn', 'A / D', 'Steer left / right')
    ride('Breach / dive', 'W / S', 'Leap / Dive')
    ride('Dismount', 'E', 'Dismount')
  }
  if (!touch && mode !== 'world' && !trial) {
    const test = group('Diagnostics')
    test('Game speed', '− / +')
    if (mode === 'field') {
      test('Send a sandstorm', 'Shift + G')
      if (!ctx.meal) test('Call a worm on deep sand', 'B')
      test('Free camera', 'F')
      test('Rise / descend', 'Space / C')
    }
  }
  const game = group('Game')
  if (!trial) game('Save screenshot', 'P')
  game('Sound', 'M', 'Speaker icon')
  game('Controls', 'Hold Tab', 'Pause → Controls')
  game('Menu', 'Esc', 'Pause icon')
  return groups.filter((g) => g.actions.length)
}

export function renderGuide(container: HTMLElement, groups: Group[]) {
  const fragment = document.createDocumentFragment()
  for (const { title, actions } of groups) {
    const heading = document.createElement('h3')
    heading.textContent = title
    const list = document.createElement('dl')
    for (const [action, input] of actions) {
      const term = document.createElement('dt')
      const key = document.createElement('dd')
      term.textContent = action
      key.textContent = input
      list.append(term, key)
    }
    const section = document.createElement('section')
    section.append(heading, list)
    fragment.append(section)
  }
  container.replaceChildren(fragment)
}
