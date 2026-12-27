import { flaskCount } from './stores.ts'
import { has, inHand, type HandItem, type Journey } from './journey.ts'
import { loadout, passiveKit, switchable } from './loadout.ts'
import type { Equipment } from './sites.ts'
import type { Player } from './player.ts'
import './inventory.css'

// Side elevations, all on the same 60 × 36 plate.
const glyph: Record<HandItem, string> = {
  crysknife:
    'M6 27l15-7 2 4-14 8z M19 17l6 10M21 19Q38 17 54 4Q47 18 23 24M27 21l15-7M10 25l2 4m2-6 2 4m1-6 2 4',
  maula:
    'M11 10h37l3 2v5H29l-3 6h-5l-3 7H9l5-14h-3z M20 23l2-6h8m-16-3h34m-31 5-3 7M15 10V7h3v3m27-1V7m-21 3v4m4-4v4m4-4v4',
  lasgun:
    'M3 15l8-2h23l5 2v4H20l-3 8h-5l2-9-11 4z M39 16h17v2H39M16 6l4 1h7l5-1v5l-5-1h-7l-4 1z M21 11v2m5-2v2M23 20v4l4 1 2-6 M31 15v3m3-3v3m3-3v3m14-4v6',
  sword: 'M6 29 17 23M4 27l4 5m5-13 8 11M16 22 49 6l8-1-6 5-32 16M25 20l20-10M9 25l2 4m1-6 2 4',
  cutter:
    'M3 13h7l3-3h17l4 3h16v7H32l-2 3H8l-5-3z M35 13v7m3-7v7m3-7v7m3-7v7m3-7v7m4-5h6v3h-6 M12 14h18v5H12z M15 23l-1 6h5l3-6m6 1 7 6m-7-6 8 1M15 10V6h10v4',
  launcher:
    'M6 10h45v11H6z M2 8l6 3v9l-6 3zM51 12h5v7h-5M15 10v11m3-11v11m21-11v11m3-11v11M28 21l-3 7h5l3-7m-8-11V6h12v4M21 15h15M10 13h3m-3 4h3',
  extractor:
    'M19 6h22v6H19zM20 12v18h8V12m4 0v18h8V12M20 16h8m-8 10h8m4 0h8m-8-10h8M24 19v4m12-4v4m-17-15h-4l-3 5v13l-1 4M23 9h3m2 0h3m2 0h3',
  hooks:
    'M7 28l24-18q12-8 13 6l-6-3-24 18z M13 26l8-6m-2 6 18-4q14-3 15 7l-8-3-23 4M11 30c-3 4-10-1-6-4 1-1 3-1 5 0',
  thumper:
    'M24 4h12v5H24zM26 9v5h8V9m-12 5h16v4H22z M25 18v7h10v-7 M28 25l2 8 2-8M12 25q-6-9 0-18m35 0q6 9 0 18 M17 22q-4-6 0-12m25 0q4 6 0 12',
  scope:
    'M12 11l15-1 2 5v10H7V15zM48 11l-15-1-2 5v10h22V15z M12 11V7h12v3m12 0V7h12v4M7 21h22m2 0h22M15 14v4m5-4v4m20-4v4m5-4v4M10 25v3h16v-3m8 0v3h16v-3',
  seeker:
    'M5 18h11l6-5h14l8 5-8 5H22l-6-5m28 0h13M23 13 14 5l15 8m-6 10-9 8 15-8 M32 13V23m4-10v10M5 14v8',
  beacon:
    'M22 12h16v20H22z M25 12V4h2v8m6 0V8h3v4 M30 15l4 4-4 4-4-4z M26 26h8m-8 3h8 M17 10q-6 7 0 14m-4-18q-10 11 0 22m30-18q6 7 0 14m4-18q10 11 0 22',
  burner:
    'M21 7h18v5l4 15v4H17v-4l4-15z M17 27h26M21 12h18m-13-5V4h8v3M26 12l-3 15m11-15 3 15M30 12v15 M21 9h18',
}
const el = (id: string) => document.getElementById(id)!
// Inventory is a view of the hand order. There is no menu cursor or
// independent choice that can diverge from the grip in the world.
export function inventory(j: Journey, kit: Equipment, p: Player, shared: boolean, touch: boolean) {
  const list = el('packList')
  const rows = loadout(j, kit, shared)
  const active = inHand(j)
  const enabled = switchable(p)
  const worn = shared ? passiveKit(j, kit) : [flaskCount(j), ...passiveKit(j, kit)]
  if (has(j, 'shield'))
    worn.push((touch ? 'Shield belt ' : 'Shield belt  [H]  ') + (j.shield ? 'on' : 'off'))
  if (shared && has(j, 'suspensor'))
    worn.push((touch ? 'Suspensor ' : 'Suspensor  [V]  ') + Math.ceil((j.fuel ?? 1) * 100) + '% fuel')
  el('packNotes').hidden = !has(j, 'notes')
  el('packMemory').hidden = !enabled || !has(j, 'memory')
  const state = JSON.stringify([rows, active, enabled, worn, p.airborne, p.floating])
  if (list.dataset.state === state) return
  const opening = !list.dataset.state
  list.dataset.state = state
  list.replaceChildren()
  for (const row of rows) {
    const slot = document.createElement('li')
    slot.dataset.item = row.id
    if (row.id === active) slot.setAttribute('aria-current', 'true')
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('aria-hidden', 'true')
    svg.setAttribute('viewBox', '0 0 60 36')
    const path = document.createElementNS(svg.namespaceURI, 'path')
    path.setAttribute('d', glyph[row.id])
    svg.append(path)
    const label = document.createElement('span')
    label.textContent = row.label
    const use = document.createElement('small')
    use.textContent = row.use
    label.append(use)
    slot.append(svg, label)
    if (row.id === active) {
      const badge = document.createElement('strong')
      badge.textContent = 'Active'
      slot.append(badge)
    }
    list.append(slot)
  }
  const hint = el('packHint')
  hint.textContent = !enabled
    ? 'Return to your feet to change items.'
    : !rows.length
      ? 'Find equipment at striped flags and in lit cases near wrecks or machinery.'
      : p.airborne
        ? 'Land before dropping equipment.'
        : ''
  hint.hidden = !hint.textContent
  el('packWorn').hidden = !worn.length
  el('packGear').textContent = worn.join('   ·   ')
  const next = el('packNext') as HTMLButtonElement
  const drop = el('packDrop') as HTMLButtonElement
  next.hidden = rows.length < 2
  drop.hidden = !active
  next.disabled = !enabled || next.hidden
  drop.disabled = !enabled || drop.hidden || p.airborne || !!p.floating
  if (!opening) list.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' })
}
