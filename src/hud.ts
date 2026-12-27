import {
  daylightAt,
  hydrationEstimate,
  horizonTime,
  nextHorizon,
  timeLabel,
  type Survival,
} from './cycle.ts'
import type { Beacon, BeaconSignal } from './online/protocol.ts'
import { inSouth } from './campaign/atlas.ts'
import { isGun, magazine, ammunition, type Reload } from './stores.ts'
import { has, type Journey } from './journey.ts'
import { reserve } from './sites.ts'
import type { Equipment } from './sites.ts'
import type { Player } from './player.ts'
import { gauges } from './gauges.ts'

const byId = (id: string) => document.getElementById(id)!
const water = byId('water')
const reading = byId('reading')
const fatigue = byId('fatigue')
const unit = byId('units') as HTMLSelectElement
const waterStyle = byId('waterStyle') as HTMLInputElement
const tempStyle = byId('tempStyle') as HTMLInputElement
// Hidden input values track their attributes, so capture the initial styles
// before applying saved preferences.
const defaultGauge = waterStyle.value
const defaultDisplay = tempStyle.value
export const hudFields = [unit, waterStyle, tempStyle]
const sample = byId('testFill') as HTMLInputElement
export const gallery = byId('gallery') as HTMLDialogElement
const numbers = (i: number) => String(i).padStart(2, '0')
const styles = [
  'Coordinates',
  'Horizon',
  'Sun & moon',
  'Ambient',
  'Amber',
  'Thermometer',
  'Brackets',
  'Scale',
  'High contrast',
  'Glass',
]

function gauge(index: number, id: string) {
  const { path, width, scale, edge = 1.45, breadth = 1 } = gauges[index - 1]
  return `<svg class="gauge" viewBox="-4 0 62 126" style="--scale:${scale};transform:scaleX(${breadth})" aria-hidden="true">
  <defs>
    <linearGradient id="pool${id}" x1="0" y1="0" x2=".13" y2="1">
      <stop stop-color="#94eeff"/><stop offset=".34" stop-color="#3ebdee"/><stop offset="1" stop-color="#2788d9"/>
    </linearGradient>
    <path id="figure${id}" d="${path}"/>
    <clipPath id="clip${id}"><use href="#figure${id}"/></clipPath>
  </defs>
  <use href="#figure${id}" fill="#09121e" fill-opacity=".55" stroke="#111c28" stroke-opacity=".58" stroke-width="${width + edge}" stroke-linejoin="round"/>
  <g clip-path="url(#clip${id})"><path class="level" fill="url(#pool${id})" stroke="#d8fcff" stroke-width="1.7"/></g>
  <use href="#figure${id}" stroke="#fffaf0" stroke-width="${width}" stroke-linejoin="round" fill="none"/>
  </svg>`
}

function fillGauge(level: Element, fill: number, tilt = 0, ripple = 0) {
  const y = 123 - 120 * fill
  level.setAttribute('d', `M-28 ${y + tilt} Q0 ${y - ripple} 27 ${y} T82 ${y - tilt} V130 H-28Z`)
}

// All simulation temperatures remain in Celsius.
export function temperature(celsius: number, units = unit.value, decimals = 1) {
  const fahrenheit = units !== 'C'
  return (fahrenheit ? celsius * 1.8 + 32 : celsius).toFixed(decimals) + '°' + (fahrenheit ? 'F' : 'C')
}
const sun =
  '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></svg>'
const moon =
  '<svg class="moon" viewBox="0 0 24 24"><path d="M10 2.5A9.7 9.7 0 1 0 21.5 14 8.7 8.7 0 0 1 10 2.5Z"/></svg>'
const thermometer =
  '<svg viewBox="0 0 16 28"><path d="M4 18V5a3 3 0 0 1 6 0v13a5 5 0 1 1-6 0ZM7 22V11m6-6h2m-2 5h2m-2 5h2"/><circle cx="7" cy="22" r="1.2"/></svg>'
function display(node: HTMLElement, style: number, celsius: number, units: string, sunUp: boolean) {
  const value = temperature(celsius, units, [2, 3, 6, 9].includes(style) ? 0 : 1)
  // A rounded reading can stay unchanged through either horizon crossing.
  const crescent = style === 3 && !sunUp
  const key = style + value + (crescent ? 'moon' : '')
  if (node.dataset.value === key) return
  node.dataset.value = key
  node.dataset.style = String(style)
  const icon = style === 3 ? (sunUp ? sun : moon) : style === 6 ? thermometer : ''
  node.innerHTML = `${icon}<span>${value.slice(0, -2)}<small>${value.slice(-2)}</small></span>`
}

const chronometer = byId('chronometer')
const horizon = byId('horizon') as HTMLTimeElement
const hydration = byId('hydration')
function text(id: string, value: string) {
  const node = byId(id)
  if (node.textContent !== value) node.textContent = value
}

let level: SVGPathElement
function selectGauge(index: number) {
  if (water.dataset.style === String(index)) return
  water.dataset.style = String(index)
  water.innerHTML = gauge(index, 'Main')
  level = water.querySelector<SVGPathElement>('.level')!
}

const flasks = byId('flasks')
const fuel = byId('fuel')
const rounds = byId('rounds')
const reloadStatus = byId('reloadStatus')

// Rescue crosses always retain a dedicated bearing. Live travellers
// only disclose their location when they send a meeting point.
type Observer = Pick<Player, 'x' | 'y' | 'z' | 'yaw'>
function bearingHud(id: string) {
  const row = byId(id)
  const arrow = byId(id + 'Bearing')
  return (p: Observer, calls: Beacon[], self?: string) => {
    let nearest: Beacon | undefined
    let distance = Infinity,
      count = 0
    for (const b of calls) {
      if (b.id === self) continue
      count++
      if (inSouth(b) !== inSouth(p)) continue
      const d = Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z)
      if (d < distance) {
        nearest = b
        distance = d
      }
    }
    row.hidden = !count
    if (!count) return
    const target = nearest ?? calls.find((q) => q.id !== self)!
    const name = self ? target.name : 'Rescue'
    arrow.style.display = nearest && distance > 2 ? '' : 'none'
    const more = count > 1 ? '  +' + (count - 1) : ''
    if (!nearest) return text(id + 'Range', name + (inSouth(p) ? ' · North' : ' · South') + more)
    const dy = nearest.y - p.y
    const height = distance < 40 && Math.abs(dy) > 3 ? (dy > 0 ? ' above' : ' below') : ''
    text(id + 'Range', (self ? name + ' · ' : '') + Math.round(distance) + ' m' + height + more)
    arrow.style.transform = 'rotate(' + (Math.atan2(nearest.x - p.x, nearest.z - p.z) - p.yaw) + 'rad)'
  }
}
export const rescueHud = bearingHud('distress')
const meetingHud = bearingHud('rendezvous')
const broadcast = byId('broadcast')
export function beaconHud(p: Observer, signals: BeaconSignal[], self: string, now: number) {
  meetingHud(p, signals, self)
  const own = signals.find((q) => q.id === self)
  broadcast.hidden = !own
  if (own) {
    const left = Math.max(0, Math.ceil(own.until - now))
    text('broadcastTime', 'Sending · ' + Math.floor(left / 60) + ':' + numbers(left % 60))
  }
}

export function storesHud(
  j: Journey,
  player: Player,
  reload?: Reload,
  mounted?: 'launcher' | 'lasgun',
  tank?: number,
) {
  const count = j.flasks ?? 0
  if (flasks.dataset.count !== String(count)) {
    flasks.dataset.count = String(count)
    flasks.setAttribute('aria-label', count + ' of 3 spare flasks')
    flasks.querySelectorAll('use').forEach((node, i) => node.classList.toggle('full', i < count))
  }
  fuel.hidden = tank === undefined && (player.mounted || !has(j, 'suspensor'))
  if (!fuel.hidden) {
    const value = tank ?? j.fuel ?? 1
    text('charge', Math.ceil(value * 100) + '%')
    fuel.classList.toggle('low', value <= 0.2)
    fuel.classList.toggle('engaged', player.floating || tank !== undefined)
    fuel.style.setProperty('--level', String(value))
  }
  const gun = mounted ?? (player.mounted ? undefined : j.equipped)
  const air = !!mounted
  rounds.hidden = !isGun(gun)
  let status = ''
  if (isGun(gun)) {
    const { loaded, spare } = ammunition(air ? j.ordnance : j.ammo, gun, air)
    const { size } = magazine(gun, air)
    text('loaded', String(loaded))
    text('clipSize', '/ ' + size)
    text('spare', '+ ' + spare)
    rounds.classList.toggle('low', !loaded || (size > 1 && loaded <= size * 0.25))
    const busy = reload && reload.air === air
    const level = busy ? 1 - reload.left / magazine(reload.gun, air).seconds : loaded / size
    rounds.style.setProperty('--level', String(level))
    if (busy)
      status =
        'Reloading' + (reload.gun !== gun ? (reload.gun === 'launcher' ? ' rockets' : ' laser') : '')
    else if (!loaded && !spare) status = air ? 'Rearm at pad' : 'Out of ammo'
    else if (!loaded) status = 'R  ·  Reload'
    else if (!spare) status = 'Last magazine'
  }
  reloadStatus.hidden = !status
  text('reloadStatus', status)
}

export function hud(life: Survival, player: Player, gear: Equipment, motion: number, stored = 0) {
  const { time, water: fill, critical } = life
  const tilt =
    motion * (Math.sin(time * 2.4) * 0.48 + Math.sin(player.phase * Math.PI) * player.strideWeight * 1.7)
  const ripple = motion * Math.cos(time * 3) * 0.85
  selectGauge(Number(waterStyle.value))
  fillGauge(level, fill, tilt, ripple)
  water.setAttribute('aria-valuenow', String(Math.round(100 * fill)))
  level.style.opacity = String(1 - critical * (0.19 + 0.16 * Math.sin(time * 6)))
  fatigue.style.opacity = String(critical * (0.68 + 0.11 * motion * Math.sin(time * 6)))
  reading.hidden = !gear.thermometer
  if (gear.thermometer) display(reading, Number(tempStyle.value), life.air, unit.value, daylightAt(time))
  chronometer.hidden = !gear.chronometer
  if (gear.chronometer) {
    text('localTime', timeLabel(time))
    const event = daylightAt(time) ? 'sunset' : 'sunrise'
    if (horizon.dataset.event !== event) {
      horizon.dataset.event = event
      horizon.ariaLabel = nextHorizon(time)
      horizon.dateTime = horizonTime(time)
      text('eventTime', horizon.dateTime)
    }
  }
  hydration.hidden = !gear.hydration
  if (gear.hydration) {
    const rate = player.free ? 0 : life.rate
    text('remaining', fill > 0 && fill < 0.001 ? '<0.1%' : (100 * fill).toFixed(1) + '%')
    text('estimate', hydrationEstimate(fill + stored * reserve, rate))
    text('loss', (rate ? '−' : '') + (rate * 6000).toFixed(2) + '%/min')
    hydration.classList.toggle('low', fill < 0.15)
  }
}

export function refreshHudSettings() {
  const a = Number(waterStyle.value),
    b = Number(tempStyle.value)
  if (!Number.isInteger(a) || !gauges[a - 1]) waterStyle.value = defaultGauge
  if (!Number.isInteger(b) || !styles[b - 1]) tempStyle.value = defaultDisplay
  if (!unit.value) unit.value = 'F'
  byId('stylePair').textContent =
    'W' + numbers(Number(waterStyle.value)) + ' / T' + numbers(Number(tempStyle.value)) + '  ›'
}

// The picker uses sample values. Styling the locked thermometer must never
// reveal the temperature in a real run or modify the player's reserves.
let figure = Number(defaultGauge),
  style = Number(defaultDisplay),
  previewDay = true,
  units = 'F'
function choices(group: string, names: string[], choose: (i: number) => void) {
  return names.map((name, i) => {
    const button = document.createElement('button')
    button.title = name
    button.setAttribute('aria-label', name + ' ' + numbers(i + 1))
    button.innerHTML =
      (group === 'waterChoices' ? gauge(i + 1, 'Option' + i) : '<span class="temperature"></span>') +
      '<span class="choiceNumber mono">' +
      numbers(i + 1) +
      '</span>'
    button.onclick = () => {
      choose(i + 1)
      preview()
    }
    byId(group).append(button)
    return button
  })
}
const figures = choices(
  'waterChoices',
  gauges.map((g) => g.name),
  (i) => (figure = i),
)
const readings = choices('tempChoices', styles, (i) => (style = i))
const buttons = byId('unitChoices').querySelectorAll('button')
buttons.forEach(
  (button) =>
    (button.onclick = () => {
      units = button.value
      preview()
    }),
)
function preview() {
  const sampleAir = previewDay ? 38 : 20
  const amount = sample.valueAsNumber / 100
  byId('sampleValue').textContent = sample.value + '%'
  figures.forEach((button, i) => {
    button.setAttribute('aria-pressed', String(figure === i + 1))
    fillGauge(button.querySelector('.level')!, amount)
  })
  readings.forEach((button, i) => {
    button.setAttribute('aria-pressed', String(style === i + 1))
    display(button.querySelector('.temperature')!, i + 1, sampleAir, units, previewDay)
  })
  buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.value === units)))
  byId('selection').textContent =
    `W${numbers(figure)}  ${gauges[figure - 1].name}    /    T${numbers(style)}  ${styles[style - 1]}`
  selectGauge(figure)
  fillGauge(level, amount)
  water.setAttribute('aria-valuenow', sample.value)
  level.style.opacity = '1'
  reading.hidden = false
  display(reading, style, sampleAir, units, previewDay)
}

export function openGallery(sunUp: boolean) {
  previewDay = sunUp
  figure = Number(waterStyle.value)
  style = Number(tempStyle.value)
  units = unit.value
  preview()
  gallery.showModal()
}
sample.oninput = preview
byId('dismiss').onclick = () => gallery.close()
export function applyHud() {
  waterStyle.value = String(figure)
  tempStyle.value = String(style)
  unit.value = units
  refreshHudSettings()
  gallery.close()
}
