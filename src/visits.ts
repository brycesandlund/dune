// Resolve access before reading any unsaved scene switches. Renderer
// preferences remain shareable, including on a phone using the LAN link.
export async function diagnosticAccess() {
  try {
    const res = await fetch('/api/access', { cache: 'no-store', signal: AbortSignal.timeout(3000) })
    return res.ok && (await res.json()).diagnostics === true
  } catch {
    return false
  }
}
export function playParams(search: string, allowed: boolean) {
  const params = new URLSearchParams(search)
  if (!allowed)
    for (const key of Array.from(params.keys()))
      if (!['res', 'webgl', 'noaa'].includes(key)) params.delete(key)
  return params
}

// Preview locations always open without a save session. Keep these easy
// to reach via the pause menu, with ordinary links for sharing a view.
const places = [
  [
    'Campaign',
    [
      ['war-arrival', 'A new traveller'],
      ['war-fountain', 'Sietch drinking water'],
      ['war-visions', 'Visions in the spice field'],
      ['war-meal', 'A meal in Sietch Tabr'],
      ['war-skyline', 'The skyline'],
      ['war-valley', 'Arrakeen from the west road'],
      ['war-market', 'Atreides market'],
      ['war-invasion', 'Night invasion'],
      ['war-defence', 'Anti-aircraft batteries'],
      ['war-duel', 'The shield wall'],
      ['war-occupation', 'Occupied Arrakeen'],
      ['war-reinforcements', 'Reinforcements at dawn'],
      ['war-laststand', 'The last occupier'],
      ['war-raid', 'Harvester ambush'],
      ['war-siege', 'Siege of Rih'],
      ['war-patrol', 'Patrol landing'],
      ['war-pass', 'Call a worm at South Pass'],
      ['war-riding', 'Breach on a worm'],
      ['war-crossing', 'Through the storm'],
      ['war-south', 'Southern tribes'],
      ['war-oath', 'The council'],
      ['war-retake', 'Retake the north'],
      ['war-victory', 'The desert standard'],
      ['war-burner', 'Burner & suspensors'],
      ['war-wildlife', 'Desert wildlife'],
    ],
  ],
  [
    'Conversations and the Trial',
    [
      ['war-ordan', 'Ordan · The invitation'],
      ['war-trial', 'The Trial · Blade practice'],
      ['war-conquest', 'The last defender'],
      ['war-nima', 'Chani · Sandwalking'],
      ['war-elya', 'Sister Jessica · The Voice'],
      ['war-hadir', 'Stilgar · Maker hooks'],
      ['war-varro', 'Captain Gurney · Sword and vault'],
      ['war-sura', 'Sura · Southern council'],
    ],
  ],
  [
    'The deep desert',
    [
      ['ridge', 'Starting ridge'],
      ['mountains', 'High ranges'],
      ['storm', 'Storm front'],
      ['colossus', 'Lateral breach'],
      ['sinkhole', 'Strike from below'],
      ['swarm', 'Multiple worms'],
      ['overlook', 'Aerial approach'],
      ['hooks', 'Riding practice'],
    ],
  ],
  [
    'The concession',
    [
      ['ruins', 'Abandoned works'],
      ['foundations', 'Worm at the refinery'],
      ['passage', 'Between the tanks'],
      ['ladder', 'Refinery roof'],
      ['wreck', 'Downed courier'],
      ['derelict', 'Freight wreck'],
      ['traps', 'Wind traps'],
      ['ornithopter', 'Ornithopter on the pad'],
      ['pilot', 'Pilot an ornithopter'],
      ['harkonnen', 'Harkonnen post'],
      ['shields', 'Gunship shields'],
      ['harvester', 'Spice harvester'],
      ['carryall', 'Carry-all'],
      ['extraction', 'Late pickup'],
      ['footing', 'On the rim'],
      ['rescue', 'Successful rescue'],
    ],
  ],
  [
    'People and places',
    [
      ['fremen', 'Fremen guide'],
      ['entrance', 'Canyon entrance'],
      ['sietch', 'Sietch Tabr'],
      ['suit', 'Stillsuit fitting'],
      ['ritual', 'Water of life'],
      ['rih', 'Sietch Rih'],
      ['adept', 'Voice training'],
      ['rider', 'Worm rider'],
      ['arrakeen', 'Arrakeen from above'],
      ['citylights', 'Night approach'],
      ['city', 'Arrakeen east gate'],
      ['marshal', 'Swordmaster'],
      ['vault', 'Hidden reserve'],
      ['reserve', 'Reserve console'],
      ['aftershock', 'Shock wave on the avenue'],
      ['demolition', 'Breach the wall'],
      ['gate', 'Defend Arrakeen'],
      ['pass', 'Defend Sietch Tabr'],
    ],
  ],
] as const

export function fieldVisits(params: URLSearchParams) {
  const dialog = document.querySelector<HTMLDialogElement>('#visitList')!
  const select = dialog.querySelector<HTMLSelectElement>('#loadout')!
  const grid = dialog.querySelector('#visitListGrid')!
  const region = params.has('campaign')
    ? 'war-' + params.get('campaign')
    : params.has('storm')
      ? 'storm'
      : params.get('region') || 'ridge'
  const spot = document.querySelector('#here')!
  const saved = new URL(location.pathname, location.href)
  // Preserve the chosen renderer and pixel budget across visits.
  for (const key of ['webgl', 'res']) if (params.has(key)) saved.searchParams.set(key, params.get(key)!)
  select.value = params.get('kit') || ''
  const links = new Map<string, HTMLAnchorElement>()
  for (const [heading, list] of places) {
    const col = document.createElement('section')
    const h = document.createElement('h3')
    h.textContent = heading
    col.append(h)
    for (const [id, title] of list) {
      const a = document.createElement('a')
      a.textContent = title
      if (region === id) {
        spot.textContent = title
        a.setAttribute('aria-current', 'location')
      }
      links.set(id, a)
      col.append(a)
    }
    grid.append(col)
  }
  function refresh() {
    const show = new URLSearchParams(location.search).has('stream')
    for (const [id, a] of links) {
      const u = new URL(saved)
      if (show) u.searchParams.set('stream', '')
      if (id.startsWith('war-')) u.searchParams.set('campaign', id.slice(4))
      else if (id === 'storm') u.searchParams.set('storm', '')
      else u.searchParams.set('region', id)
      if (id === 'overlook') u.searchParams.set('aerial', '')
      if (select.value) u.searchParams.set('kit', select.value)
      a.href = u.href
    }
  }
  document.getElementById('visit')!.onclick = () => {
    refresh()
    dialog.showModal()
  }
  document.getElementById('leaveVisits')!.onclick = () => dialog.close()
  document.getElementById('leaveTest')!.onclick = () => location.replace(saved)
  select.onchange = refresh
  return dialog
}
