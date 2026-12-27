import { cityGates, insideValley } from './plateau.ts'
import { groups, enemyPositions } from './campaign/resistance.ts'
import { trade } from './trade.ts'
import { merchant, salvagePay } from './market.ts'
import { occupied, enlisted, speaker, prefect, writ, opposes } from './campaign/house.ts'
import type { Thread } from '../server/parley.ts'
import { practiceProvider, practiceVoice } from './online/practice.ts'
import type { Channel } from './online/channel.ts'
import { welcome, councilGuide } from './campaign/talk.ts'
import {
  lastHooks,
  chapter,
  objective,
  scouts,
  siegeUnderway,
  standard,
  councilLost,
} from './campaign/state.ts'
import { needsRefit, flaskCount } from './stores.ts'
import { council, trail, inSouth } from './campaign/atlas.ts'
import { rackSupply, supply, type Stock } from './provisions.ts'
import { rackId, type Action } from './online/protocol.ts'
import type { Defence } from './defence.ts'
import {
  scarRadius,
  scarOf,
  targets,
  targetPoint,
  struck,
  type Target,
  type Landmark,
} from './strikes.ts'
import type { Terrain } from './terrain.ts'
import { survey } from './survey.ts'
import './field.css'
import { weapons } from './arms.ts'
import { switchable } from './loadout.ts'
import { inventory } from './inventory.ts'
import { waypoint, places, pinSight, sightName } from './visionMap.ts'
import { bearingLabel } from './fieldTools.ts'
import type { Equipment } from './sites.ts'
import {
  has,
  mapped,
  released,
  hitsAircraft,
  releaseReserve,
  award,
  draw,
  skills,
  type Journey,
  type Skill,
} from './journey.ts'
import {
  buriedLoot,
  crewCamp,
  supplies,
  burrows,
  city,
  under,
  chamber,
  pad,
  type Supply,
} from './landmarks.ts'
import { respond, compel, greeting, type Partner, type Lesson } from './people/lessons.ts'
import type { Person, Point } from './people/patrol.ts'
import type { Player } from './player.ts'
import type { Company } from './people/company.ts'

const $ = (id: string) => document.getElementById(id)!
function add(container: HTMLElement, tag: string, text: string, cls = '') {
  const el = document.createElement(tag)
  el.textContent = text
  el.className = cls
  container.append(el)
  return el
}
const northGate = under(burrows[0], 0, -148)
const reserveGate = under(burrows[2], 0, -148)
export function field(
  j: Journey,
  company: Company,
  save: () => void,
  resume: () => void,
  quiet: () => void,
  ignite: (k: Target) => void,
  equipment: () => Equipment,
  nextItem: () => void,
  dropItem: () => void,
  terrain: Terrain,
  now: () => number,
  defence?: Defence,
  send?: (a: Action) => void,
  lockers?: Stock,
  account?: Channel,
  flags?: () => import('./sites.ts').Site[],
) {
  const touch = matchMedia('(pointer: coarse)').matches
  const form = $('talk') as HTMLFormElement
  const words = $('words') as HTMLInputElement
  const log = $('exchange')
  const status = $('replyStatus')
  const sheet = $('field')
  const pack = $('inventory')
  const counter = trade(j, send)
  const { market } = counter
  $('marketClose').onclick = () => close()
  $('marketTalk').onclick = () => {
    const trader = company.focus
    close(false)
    if (trader?.hp && trader.hp > 0) talk(trader, true)
    else resume()
  }
  let owner = account?.identity.id
  let readerPosition: Player
  const threads = new Map<string, HTMLElement[]>()
  let partner: Partner = 'memory'
  let key = ''
  let prior = ''
  let generation = 0
  let pending: { turn: number; deliver: (response: Lesson) => void; timer: number } | undefined
  function cancelReply() {
    status.hidden = true
    form.removeAttribute('aria-busy')
    previewRequest?.abort()
    previewRequest = undefined
    if (pending) clearTimeout(pending.timer)
    pending = undefined
  }
  function reply(turn: number, response: Lesson) {
    if (!pending || turn !== pending.turn || generation !== turn) return
    const { deliver } = pending
    cancelReply()
    deliver(response)
  }
  let waiting: { node: HTMLElement; fallback: string } | undefined
  let reader: Promise<void> | undefined
  let previewProvider: string | undefined
  let previewRequest: AbortController | undefined
  const previewThread: Thread = { turns: [], memory: '' }
  let local = false
  function finish(text?: string) {
    if (!waiting) return
    waiting.node.textContent = text || waiting.fallback
    prior = waiting.node.textContent
    waiting = undefined
    log.scrollTop = log.scrollHeight
  }
  const line = (text: string, cls = '') => {
    const p = add(log, 'p', text, cls)
    const messages = threads.get(key)!
    messages.push(p)
    if (messages.length > 12) messages.shift()?.remove()
    log.scrollTop = log.scrollHeight
    if (!cls) prior = text
  }
  const visible = () => !sheet.hidden || !form.hidden || !bay.hidden || !pack.hidden || !market.hidden
  function close(relock = true) {
    if (!visible()) return
    generation++
    if (pending) {
      send?.({ kind: 'silence', turn: pending.turn })
      const messages = threads.get(key)
      if (messages?.at(-1)?.classList.contains('you')) messages.pop()?.remove()
    }
    cancelReply()
    finish()
    words.blur()
    company.focus = undefined
    sheet.hidden = form.hidden = bay.hidden = pack.hidden = market.hidden = true
    if (relock) resume()
  }
  const bay = $('reserve')
  let armed: Target | undefined
  const list = $('destinations')
  const unseal = $('unseal') as HTMLButtonElement
  const map = survey(terrain, (order) => {
    armed = order
    unseal.disabled = !order
    $('seals').textContent = order
      ? targetPoint(order).label +
        '  ·  ' +
        (scarRadius / 1000).toFixed(2) +
        ' km radius. Damage is permanent.' +
        (hitsAircraft(j, order) ? ' You’ll lose your parked ornithopter.' : '')
      : 'One charge  ·  ' +
        (scarRadius / 1000).toFixed(2) +
        ' km radius. Mark a position or enter whole metres.'
    for (const b of list.querySelectorAll('button')) {
      const p = targets[b.value as Landmark]
      const inside = struck(order, p.x, p.z)
      b.setAttribute('aria-pressed', String(b.value === order))
      b.lastElementChild!.textContent = inside ? 'In range' : '↗'
    }
  })
  for (const [i, k] of (Object.keys(targets) as Landmark[]).entries()) {
    const button = document.createElement('button')
    button.value = k
    add(button, 'small', '0' + (i + 1))
    add(button, 'span', targets[k].label)
    add(button, 'span', '↗')
    button.onclick = () => map.focus(k)
    list.append(button)
  }
  function reserve() {
    if (visible() || released(j)) return
    bay.hidden = false
    quiet()
    map.reset()
  }
  $('cancel').onclick = () => close()
  $('unseal').onclick = () => {
    if (bay.hidden || !armed) return
    if (send) {
      send({ kind: 'strike', target: armed })
      close()
      return
    }
    if (!releaseReserve(j, armed, now())) return
    save()
    close()
    ignite(armed)
  }
  function receipt(text: string) {
    if (!pack.hidden) $('waterReceipt').textContent = text
    if (!market.hidden) $('marketReceipt').textContent = text
  }
  function visionsInPack(p: Player, map: boolean) {
    const group = $('packVisions')
    group.hidden = !j.sights?.length
    if (!j.sights?.length) return
    const list = $('remembered')
    const active = j.sights.at(-1)
    // Keep the rows stable while pinning from a keyboard or touchscreen.
    const sights = [...j.sights].sort((a, b) => places[a.scene].localeCompare(places[b.scene]))
    const signature = sights.map((s) => s.scene).join('/') + map
    if (list.dataset.visions !== signature) {
      list.dataset.visions = signature
      list.replaceChildren()
      for (const { scene } of sights) {
        const row = add(list, 'div', '')
        add(row, 'span', '↑')
        add(row, 'div', '')
        if (map)
          add(row, 'button', 'Pin').onclick = () => {
            if (send) send({ kind: 'pin', scene })
            else if (pinSight(j, scene)) save()
          }
      }
    }
    for (const [i, s] of sights.entries()) {
      const row = list.children[i]
      const q = waypoint(s, p, j.war?.lost)
      const dx = q.x - p.x,
        dz = q.z - p.z,
        angle = Math.atan2(dx, dz)
      const heading = angle - p.yaw
      const arrow = row.firstElementChild as HTMLElement
      arrow.style.transform = 'rotate(' + heading + 'rad)'
      const dest = sightName(q)
      const label = dest + '\n' + Math.round(Math.hypot(dx, dz)) + ' m  ·  ' + bearingLabel(angle)
      const detail = row.children[1]
      if (detail.textContent !== label) detail.textContent = label
      const button = row.querySelector('button')
      if (button && button.getAttribute('aria-pressed') !== String(s === active)) {
        button.setAttribute('aria-pressed', String(s === active))
        button.setAttribute('aria-label', 'Pin ' + places[s.scene] + ' on the map')
        button.textContent = s === active ? 'Pinned' : 'Pin'
      }
    }
  }
  function refreshInventory() {
    if (owner !== account?.identity.id) {
      owner = account?.identity.id
      close(false)
      threads.clear()
      prior = ''
    }
    if (!pack.hidden) {
      const kit = equipment()
      inventory(j, kit, readerPosition, !!send, touch)
      visionsInPack(readerPosition, kit.paracompass)
      if (account) counter.share(account.latest.self, kit)
    }
    if (!market.hidden) {
      if (
        !company.focus ||
        company.focus.hp <= 0 ||
        company.focus.footing.down ||
        opposes(j, company.focus)
      )
        close()
      else counter.shop(equipment())
    }
  }
  function inspect(p: Player) {
    if (visible()) close(false)
    readerPosition = p
    pack.hidden = false
    quiet()
    $('waterReceipt').textContent = ''
    pack.querySelector('.packScroll')!.scrollTop = 0
    delete $('packList').dataset.state
    refreshInventory()
    $('packClose').focus({ preventScroll: true })
  }
  $('packNext').onclick = nextItem
  $('packDrop').onclick = dropItem
  $('packClose').onclick = () => close()
  $('openPack').onclick = () => inspect(readerPosition)
  $('packNotes').onclick = () => notes(readerPosition)
  $('packMemory').onclick = () => {
    if (!has(j, 'memory') || !switchable(readerPosition)) return
    close(false)
    talk()
  }
  function notes(p: Player) {
    if (!has(j, 'notes')) return
    if (visible()) close(false)
    readerPosition = p
    sheet.hidden = false
    quiet()
    const out = $('notes')
    out.replaceChildren()
    const title = (t: string) => add(out, 'h3', t)
    const route = (where: string, pt: Point, aircraft = false) => {
      const a = pt.x - p.x,
        b = pt.z - p.z,
        heading = Math.atan2(a, b)
      const row = add(out, 'div', '', 'way')
      const arrow = add(row, 'span', '↑', 'bearing')
      arrow.style.transform = 'rotate(' + (heading - p.yaw) + 'rad)'
      const lost = released(j)
      add(
        row,
        'span',
        where +
          (aircraft
            ? j.marks.includes('wreck/scout') || (j.damage?.['dock.0'] ?? 0) >= 100
              ? '  ·  Wreck'
              : ''
            : struck(lost, pt.x, pt.z, scarOf(j))
              ? '  ·  Ruins'
              : ''),
      )
      add(row, 'small', Math.round(Math.hypot(a, b)) + ' m  ·  ' + bearingLabel(heading))
    }
    sheet.scrollTop = 0
    for (const group of ['beacons', 'signals'] as const) {
      const calls = account?.ledger[group]
      if (!calls?.length) continue
      title(
        group === 'signals'
          ? 'Signal beacons'
          : touch
            ? 'Rescue  ·  Tap Revive'
            : 'Rescue  ·  E to revive',
      )
      for (const b of calls) {
        if (inSouth(b) !== inSouth(p)) {
          route(
            b.name + (inSouth(b) ? '  ·  South Pass' : '  ·  Return north'),
            inSouth(p) ? council : trail,
          )
        } else {
          route(b.name, b)
          const hall = chamber(b.x, b.z)
          if (hall && chamber(p.x, p.z) !== hall) route(hall.name + ' entrance', under(hall, 0, -148))
        }
      }
    }
    if (j.sights?.length) {
      title('Spice visions')
      for (const s of [...j.sights].reverse()) {
        const q = waypoint(s, p, j.war?.lost)
        route(sightName(q), q)
      }
    }
    // Don't direct a thirsty traveller into a cliff or spoil the hidden vault.
    const inside = chamber(p.x, p.z)
    const water = flags?.()
      .filter((q) => !q.item)
      .flatMap((site) => {
        const hall = chamber(site.x, site.z)
        if (hall && hall !== inside && !mapped(j, hall)) return []
        const gate = hall && hall !== inside ? under(hall, 0, -148) : site
        const distance =
          Math.hypot(p.x - gate.x, p.z - gate.z) + Math.hypot(site.x - gate.x, site.z - gate.z)
        return [{ gate, distance, site, hall }]
      })
      .sort((a, b) => a.distance - b.distance)[0]
    if (water && lockers) {
      const { count } = supply(lockers, water.site.id, true)
      title('Water  ·  ' + flaskCount(j))
      const label = water.gate === water.site ? 'Orange flag' : water.hall?.name + ' entrance'
      route(label + '  ·  ' + count + (count === 1 ? ' flask' : ' flasks'), water.gate)
    }
    const canDraw = switchable(p)
    if (j.war) {
      const w = j.war,
        t = now()
      const state = chapter(w, t)
      const goal = objective(w, t, p, has(j, 'ride'))
      title(inSouth(p) ? 'Southern hemisphere   /   The tribes' : 'Arrakeen   /   ' + standard(w, t))
      if (enlisted(j) || state === 'conquest') {
        if (state === 'conquest')
          add(
            out,
            'p',
            enlisted(j)
              ? 'Victory. No one remains to oppose the House.'
              : 'Arrakis has fallen to House Harkonnen.',
          )
        else if (state === 'free') add(out, 'p', 'Arrakeen is free. Your House has lost the north.')
        else {
          add(
            out,
            'p',
            'You serve House Harkonnen. Defeat the remaining Atreides and Fremen. The siege fleet can destroy northern refuges in your absence.',
          )
          for (const [i, g] of groups().entries()) {
            const n = w.resistance?.[i]
            if (!n) continue
            const label = g.name + '   ·   ' + n + ' left'
            if (inSouth(g.point) === inSouth(p)) route(label, g.point)
            else add(out, 'p', label)
          }
          if (inSouth(p)) add(out, 'p', 'Use the cistern to return to South Pass.')
          else if (w.resistance?.[1]) {
            route('South Pass', trail)
            add(
              out,
              'p',
              'Open the cache for hooks and a thumper. Ride a worm through the storm belt to reach the southern council.',
            )
          }
        }
      } else {
        const report = scouts(w, t)
        if (report && !inSouth(p)) {
          route(report.name, report.point)
          add(out, 'p', report.info)
        }
        const siege = siegeUnderway(w)
        if (siege && state === 'liberation' && !inSouth(p)) {
          const hall = burrows[siege.index]
          route(hall.name + ' under fire', under(hall, 0, -180))
          add(
            out,
            'p',
            siege.support
              ? 'Evacuate before the fleet brings down the cliff.'
              : 'Bring down the siege ship or take the palace to save the sietch.',
          )
        }
        if (goal.name === burrows[0].name && !mapped(j, burrows[0])) {
          route('Tabr foothills', under(burrows[0], -113, -235))
          add(
            out,
            'p',
            'Look for a narrow break in the rock along the southern face. Passages are charted once you enter.',
          )
        } else route(goal.name, goal.point)
        const description = {
          peace:
            'The Atreides hold the city and the spice fields. Prepare for the crossing before the next siege.',
          invasion: 'The fleet has broken through. Bring a siege laser or rockets to the eastern gate.',
          occupation: councilLost(w)
            ? 'The council has fallen. Defeat every remaining occupier to free the north.'
            : 'Rally the tribes beyond the storm or eliminate every Harkonnen and Sardaukar. Wreck their harvesters to delay the sieges.',
          liberation: 'Advance with your troops. Use each desert standard to give the next order.',
          free:
            w.rallyAt === undefined
              ? 'The occupation is over. No further troops will land.'
              : 'The tribes hold Arrakeen and the northern spice fields.',
        }
        add(out, 'p', inSouth(p) ? councilGuide(w, t, j) : goal.task + '   ·   ' + description[state])
        if (state === 'occupation' && w.garrison && !inSouth(p)) {
          const g = w.garrison
          title('Occupation   /   Day ' + g.day)
          add(out, 'p', g.harkonnen + ' Harkonnen   ·   ' + g.sardaukar + ' Sardaukar')
          add(
            out,
            'p',
            'Each bearing leads to a surviving position. More troops arrive at dawn. Check the harvester decks and watch for incoming transports.',
          )
          for (const unit of enemyPositions(w, p, account?.latest.actors))
            route(unit.name + '   ·   ' + unit.count + ' left', unit)
        }
        if (occupied(w, t) && !w.prefectLost && !inSouth(p)) {
          route('Prefect Ordan   /   The Trial', prefect)
          add(
            out,
            'p',
            j.marks.includes(writ)
              ? 'Ordan has offered you a place. Return to him to enter. Defeat ends this life.'
              : 'Approach the prefect beyond the eastern gate without a weapon in hand and with your shield down. Persuade him to sponsor you on Giedi Prime.',
          )
        }
        if (state !== 'peace')
          add(
            out,
            'p',
            w.sieges.length -
              w.lost.length +
              ' of ' +
              w.sieges.length +
              ' northern sietches remain. ' +
              (w.delay > 0 ? Math.floor(w.delay / 60) + ' minutes gained by cutting supply lines.' : ''),
          )
        if (
          !inSouth(p) &&
          (has(j, 'ride') || lastHooks(w)) &&
          !councilLost(w) &&
          !w.rallyAt &&
          w.victory === undefined &&
          !p.mounted
        ) {
          if (goal.point !== trail) route('South pass', trail)
          add(
            out,
            'p',
            touch
              ? 'At South Pass, tap the cache to draw your hooks. Tap Next for the thumper. Face the arrow, tune to 60 m and plant. Leap beside the flank as the mouth passes, then tap Cast. Steer with the stick and use Leap and Dive.'
              : 'At South Pass, press E by the cache to draw your hooks. Press Q for the thumper. Face the arrow, click to tune to 60 m and plant with Enter. Your hooks return to hand. Move to the flank, jump as the head passes, then press E to cast. Balance with A and D. W breaches and S dives.',
          )
        }
      }
    }
    if (!inSouth(p)) {
      title('Landmarks')
      route('Broken tower', { x: 226, z: -252 })
      route('Ornithopter', j.flight ?? pad, true)
      const scouts = (j.hangars ?? []).flatMap((bay, i) =>
        bay.flight && !bay.flight.piloted && (j.damage?.['dock' + (i + 1) + '.0'] ?? 0) < 100
          ? [bay.flight]
          : [],
      )
      const dist = (point: Point) => Math.hypot(p.x - point.x, p.z - point.z)
      if (scouts.length) route('Nearest city ornithopter', scouts.sort((a, b) => dist(a) - dist(b))[0])
      route('Spice field', { x: -124, z: 274 })
      if (j.war) {
        const range = (q: Point) => Math.hypot(p.x - q.x, p.z - q.z)
        const stores = terrain.sites
          .flatMap((b) => crewCamp(b, lockers?.provisions ?? 1))
          .concat(
            buriedLoot().filter((q) => {
              const b = chamber(q.x, q.z)
              return b && !b.vault && mapped(j, b) && !j.war?.lost.includes(burrows.indexOf(b))
            }),
          )
          .filter(
            (q) =>
              (!lockers || rackSupply(lockers, rackId(q), q.id, has(j, q.id)).count > 0) &&
              (j.damage?.[rackId(q) + '.0'] ?? 0) < 100 &&
              !struck(released(j), q.x, q.z, scarOf(j)),
          )
        for (const id of [
          'extractor',
          'beacon',
          'seeker',
          'burner',
          'suspensor',
          'maula',
          'lasgun',
          'launcher',
          'cutter',
        ] as const) {
          const owns = has(j, id)
          if (owns ? !needsRefit(j, id) : Object.hasOwn(weapons, id)) continue
          const store = stores.filter((q) => q.id === id).sort((a, b) => range(a) - range(b))[0]
          if (store)
            route(
              !owns ? supplies[id] : id === 'suspensor' ? 'Harness fuel' : supplies[id] + ' ammo',
              store,
            )
        }
      }
      for (const [i, b] of burrows.entries())
        if (!b.vault && mapped(j, b))
          route(
            b.name + (j.war?.lost.includes(i) ? '   ·   Fallen' : ''),
            i === 0 ? northGate : under(b, 0, -148),
          )
      if (insideValley(p.x, p.z)) route('Arrakeen', city)
      else
        route(
          'Nearest Arrakeen gate',
          cityGates.reduce((a, b) => (dist(a) <= dist(b) ? a : b)),
        )
      if (send) route('Arrakeen market', { x: city.x + 338.5, z: city.z + (p.z >= city.z ? 39 : -39) })
      if (mapped(j, burrows[2])) route('Family reserve', reserveGate)
    }
    title('Equipment')
    const items = (Object.keys(supplies) as Supply[]).filter(
      (k) => k !== 'notes' && has(j, k) && !Object.hasOwn(weapons, k),
    )
    add(
      out,
      'p',
      items.length
        ? items.map((i) => supplies[i]).join('  ·  ')
        : 'Look for the glow of a field case near wrecks and machinery.',
    )
    if (!has(j, 'stillsuit'))
      add(
        out,
        'p',
        'Find a stillsuit beneath the turquoise water mark on the left as you enter a sietch.',
      )
    const training = (Object.keys(skills) as Skill[]).filter((k) => has(j, k))
    if (training.length) {
      title('Training')
      add(out, 'p', training.map((k) => skills[k]).join('  ·  '))
    }
    title('In the field')
    add(
      out,
      'p',
      'Find water at settlements, works and the survey ridge. Pack up to three flasks at orange flags. You drink automatically at 72% water. Blue lamps in sietches refill your water and flasks. Return to matching cases for more ammo or fuel.',
    )
    if (send)
      add(
        out,
        'p',
        'Open inventory beside a traveller to share water. Salvage equipment cases for ' +
          salvagePay +
          ' solaris each. Trade at the stalls lining the main avenue in Arrakeen.',
      )
    if (has(j, 'step'))
      add(
        out,
        'p',
        (touch ? 'Tap Sandwalk' : 'Press X') +
          ' to toggle sandwalking. It quiets your steps, but worms can still hear you. Jumps and shields stay loud.',
      )
    if (has(j, 'shield'))
      add(
        out,
        'p',
        touch
          ? 'Tap Shield to toggle it. Keep it off on deep sand.'
          : 'H switches the shield. Keep it off on deep sand.',
      )
    if (has(j, 'memory') && canDraw) {
      const row = add(out, 'div', '', 'loadout')
      const ask = add(row, 'button', '')
      add(ask, 'span', 'Ancestral memory')
      add(ask, 'small', touch ? 'Ask' : 'Ask  ·  Shift + Enter')
      ask.onclick = () => {
        close(false)
        talk()
      }
    }
  }
  function talk(person?: Person, chatOnly = false) {
    if (visible()) return
    if (send && !chatOnly && person && merchant(person.post) && !opposes(j, person)) {
      company.focus = person
      company.acknowledge()
      quiet()
      counter.open(person.post.id, equipment())
      return
    }
    // Standalone field diagnostics have no Room. Prefer the same
    // hosted memory on the host, with the optional local reader offline.
    if (!account && !person && !reader) {
      reader = practiceProvider()
        .then(async (provider) => {
          previewProvider = provider
          if (!provider) {
            const r = await fetch('/api/dialogue', {
              method: 'HEAD',
              cache: 'no-store',
              signal: AbortSignal.timeout(2500),
            })
            local = r.ok && r.headers.get('X-Dialogue') === 'local'
          }
        })
        .catch(() => {})
    }
    key = person?.post.id ?? 'memory'
    partner = person?.post.role ?? 'memory'
    company.focus = person
    company.acknowledge()
    form.hidden = false
    quiet()
    $('speaker').textContent = person?.label ?? 'Ancestral memory'
    words.value = ''
    const named = person ? speaker(person.post) : 'memory'
    form.classList.toggle('in-person', !!person)
    words.placeholder = named
      ? 'Speak freely…'
      : partner === 'guard' && !person?.allied && has(j, 'voice')
        ? 'V: Drop your weapon'
        : 'Speak…'
    if (!threads.has(key)) threads.set(key, [])
    log.replaceChildren(...threads.get(key)!)
    if (named && !log.childElementCount) {
      for (const [q, a] of account?.conversations.get(named) ?? []) {
        line(q, 'you')
        line(a)
      }
    }
    const watch = !!person && defence?.allies.includes(person) && defence.state === 'waiting'
    if (watch) words.placeholder = 'Ask for their help…'
    if (!log.childElementCount)
      line(
        watch
          ? 'Two columns are coming. If they hold the line between the lamps for seven seconds, our families have no way out. Will you stand with us?'
          : ((person && welcome(person, j.war, now(), j)) ?? greeting(partner, j)),
      )
    else {
      prior = threads.get(key)!.findLast((n) => !n.className)?.textContent ?? ''
      log.scrollTop = log.scrollHeight
    }
    words.focus({ preventScroll: true })
  }
  form.onsubmit = async (e) => {
    e.preventDefault()
    if (pending) return
    if (reader && partner === 'memory') {
      const open = generation
      await reader
      if (open !== generation || pending) return
    }
    const raw = words.value.trim()
    if (!raw) {
      close()
      return
    }
    finish()
    const token = ++generation
    const history = local
      ? threads
          .get(key)!
          .filter((n) => n.className !== 'lesson')
          .slice(-6)
          .map((n) =>
            ((n.className === 'you' ? 'Traveler: ' : 'Speaker: ') + n.textContent).slice(0, 280),
          )
      : []
    line(raw, 'you')
    words.value = ''
    const person = company.focus
    if (partner !== 'memory' && !person) return line('They are no longer here.')
    if (person && defence && !/^v\s*:/i.test(raw)) {
      const result = defence.enlist(person, raw)
      if (result) {
        line(result)
        if (defence.joined) line('Three defenders rallied  ·  Esc to fight', 'lesson')
        return
      }
    }
    const deliver = (response: Lesson) => {
      if (response.order) {
        if (!send && person) compel(person, response.order)
        return line(response.words, 'lesson')
      }
      if (person) company.acknowledge(!!(response.seal || response.teach))
      line(response.words)
      if (response.sources?.length)
        line('Consulted  ·  ' + response.sources.map((x) => x.split('/').at(-1)).join('  ·  '), 'lesson')
      if (response.seal === 'trial') {
        line(
          'Three captives. Any defeat ends this life. Keep your shield and win to return free. Drop it and win to join House Harkonnen.',
        )
        line(
          'Invitation secured   ·   ' + (touch ? 'Close to enter the Trial' : 'Esc then E to enter'),
          'lesson',
        )
      }
      if (response.seal === 'oath')
        line(
          'Pledge secured   ·   ' +
            (touch
              ? 'Close and rally the tribes at the cistern'
              : 'Esc then E at the cistern to rally the tribes'),
          'lesson',
        )
      const learn = response.teach
      if (learn) {
        if (!send) award(j, learn)
        if (learn === 'ride') {
          if (!send) draw(j, 'hooks')
        } else line(skills[learn] + ' learned', 'lesson')
        save()
      }
      // Never replace a concrete lesson, warning or control with improvised
      // text. Superseded responses cannot cross conversations.
      if (!local || partner !== 'memory') return
      const node = threads.get(key)!.at(-1)!
      waiting = { node, fallback: response.words }
      node.textContent = '...'
      void fetch('/api/dialogue', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ partner, raw, history }),
      })
        .then(async (r) => (r.ok && r.status !== 204 ? r.json() : null))
        .catch(() => null)
        .then((data) => {
          if (generation === token) finish(data?.words)
        })
    }
    if (send || (!person && previewProvider)) {
      if (
        (!person && (account?.dialogue || previewProvider)) ||
        (person && speaker(person.post) && account?.dialogue && !/^v\s*:/i.test(raw))
      ) {
        status.textContent = '...'
        status.hidden = false
        form.setAttribute('aria-busy', 'true')
      }
      const timer = window.setTimeout(
        () => reply(token, { words: 'No answer. Try speaking again.' }),
        person ? 14500 : 32500,
      )
      pending = { turn: token, deliver, timer }
      if (send) return send({ kind: 'talk', id: person?.post.id ?? 'memory', line: raw, turn: token })
      const abort = (previewRequest = new AbortController())
      void practiceVoice(
        {
          ...previewThread,
          first: greeting('memory', j),
          speaker: 'memory',
          situation: 'Unsaved field visit. The traveller has awakened ancestral memory.',
          line: raw,
          choices: ['answer'],
        },
        abort.signal,
        'visit',
      )
        .catch(() => undefined)
        .then((answer) => {
          if (abort.signal.aborted || generation !== token) return
          if (!answer) return reply(token, { ...respond('memory', raw, j, prior), fallback: true })
          previewThread.turns.push([raw, answer.words])
          if (previewThread.turns.length > 10) previewThread.turns.shift()
          previewThread.memory = answer.memory
          reply(token, { words: answer.words, sources: answer.sources })
        })
    } else deliver(respond(partner, raw, j, prior))
  }
  $('endTalk').onclick = sheet.querySelector('button')!.onclick = () => close()
  return {
    visible,
    close,
    notes,
    inspect,
    refreshInventory,
    receipt,
    talk,
    reply,
    reserve,
    key: (e: KeyboardEvent) => {
      if (!visible()) return false
      // Keep keyboard navigation local to inventory and trading.
      if ((!pack.hidden || !market.hidden) && (e.code.startsWith('Arrow') || e.code === 'Tab')) {
        e.preventDefault()
        const panel = pack.hidden ? market : pack
        const choices = Array.from(panel.querySelectorAll<HTMLButtonElement>('button:enabled')).filter(
          (b) => b.getClientRects().length,
        )
        const prev = e.code === 'ArrowUp' || e.code === 'ArrowLeft' || (e.code === 'Tab' && e.shiftKey)
        const index = choices.findIndex((b) => b === document.activeElement)
        if (choices.length)
          choices[
            ((index < 0 && prev ? 0 : index) + (prev ? -1 : 1) + choices.length) % choices.length
          ].focus()
        return true
      }
      if (!market.hidden) {
        if (e.code === 'Escape' || e.code === 'KeyE') {
          e.preventDefault()
          if (!e.repeat) close()
        }
        return true
      }
      if (!pack.hidden) {
        if ((e.code === 'Enter' || e.code === 'Space') && e.target instanceof HTMLButtonElement)
          return true
        e.preventDefault()
        if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyI')) close()
        else if (!e.repeat && e.code === 'KeyN') notes(readerPosition)
        else if (!e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
          if (e.code === 'KeyQ') nextItem()
          if (e.code === 'KeyG') dropItem()
        }
        return true
      }
      if (!sheet.hidden && e.code === 'KeyI') {
        e.preventDefault()
        if (!e.repeat) inspect(readerPosition)
        return true
      }
      if (!bay.hidden) {
        if (e.code === 'Escape') {
          e.preventDefault()
          close()
        } else if (!(e.target instanceof HTMLInputElement)) {
          if (/^Digit[1-3]$/.test(e.code))
            list.querySelectorAll('button')[Number(e.code.slice(-1)) - 1]?.click()
          if (e.code === 'Enter' && !e.repeat && e.target === document.body) {
            e.preventDefault()
            unseal.click()
          }
        } else if (e.code === 'Enter') {
          e.preventDefault()
          if (!unseal.disabled) unseal.focus()
        }
        return true
      }
      if (e.code === 'Escape' || e.code === 'KeyN') {
        e.preventDefault()
        close()
      }
      return true
    },
  }
}
