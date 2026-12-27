import { arena } from './trial/view.ts'
import { buttons, type BeaconSignal } from './online/protocol.ts'
import { Spice } from './spice.ts'
import { visions } from './visions.ts'
import { campaignAction, campaignHud, campaignHint } from './campaign/hud.ts'
import './seeker.css'
import { seekerView } from './seekerView.ts'
import { Channel } from './online/channel.ts'
import { Defence, fronts, type Front } from './defence.ts'
import { markLine } from './works/beacons.ts'
import { diagnosticAccess, fieldVisits, playParams } from './visits.ts'
import { atBasin, pickupVisit, extractionLead, thumperTarget, cuttingSignal } from './works/operation.ts'
import { Riding, crosswind } from './riding.ts'
import { Relay, ShockWave, StreetView } from './reserve.ts'
import { ammunition, isGun, drinkStored, flaskCount, maxFlasks, packFlask } from './stores.ts'
import { pad, shelter } from './landmarks.ts'
import { resolve } from './works/space.ts'
import { Aftermath } from './aftermath.ts'
import { Battle } from './combat.ts'
import { nameplates } from './people/nameplates.ts'
import { effects } from './works/effects.ts'
import { field } from './field.ts'
import { Ritual } from './ritual.ts'
import { attend } from './works/keeper.ts'
import { interaction } from './interaction.ts'
import { controlGuide, renderGuide } from './controls.ts'
import { canCycle, cycle, discard, ensureActive, itemName, switchable, toolHint } from './loadout.ts'
import { canTake, collectDrop, emptyPack, pickupPrompt, spoils } from './loot.ts'
import { nearbyDrop, placeDrop, leavePack, lookingAtPack, type Drop } from './drops.ts'
import { has, newJourney, award, skills, draw, hooksDrawn, inHand } from './journey.ts'
import { supplies } from './landmarks.ts'
import { blade } from './arms.ts'
import { coordinates, DAY, dayAtDawn, heavens, PEAK_AIR, Survival, timeLabel } from './cycle.ts'
import { wormCamera } from './wormRenderer.ts'
import {
  Worm,
  swallowDuration,
  wormView,
  encounters,
  maxWorms,
  type Encounter,
  type Charge,
  type WormView,
} from './worm.ts'
import { replica } from './online/replica.ts'
import { presence } from './online/view.ts'
import { lobby } from './online/lobby.ts'
import { supply } from './provisions.ts'
import { equipment, labels, reserve, type Site } from './sites.ts'
import { Exploration } from './exploration.ts'
import { rememberSight, waypoint } from './visionMap.ts'
import { paracompass } from './paracompass.ts'
import { closestCraft, stations, stationGun } from './flight.ts'
import { touchControls, touchHint } from './touch.ts'
import { fieldTools, lensFov, firstCrawlerSize, bearingLabel } from './fieldTools.ts'
import { turbulence, fatalSpeed } from './airspace.ts'
import { stormAt, stormExposure, stormSunlight, stormSpeed, stormLead, weatherAt } from './storm.ts'
import {
  applyHud,
  gallery,
  hud,
  storesHud,
  rescueHud,
  beaconHud,
  hudFields,
  openGallery,
  refreshHudSettings,
  temperature,
} from './hud.ts'
import { clamp, mix } from './terrain.ts'
import { GUARD } from './stream.ts'
import { createEngine, createWorld } from './world.ts'
import { renderSize, autoLimits } from './resolution.ts'
import { Person } from './people/patrol.ts'
import { Player } from './player.ts'
import { Soundscape, gustAt } from './sound.ts'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const menu = el('menu'),
  boot = el('boot'),
  panel = el<HTMLDialogElement>('panel')
const hint = el('hint'),
  stats = el('stats')
const audio = new Soundscape()
const keys = new Set<string>()
const slider = (name: string) => el<HTMLInputElement>(name)
const range = (name: string) => slider(name).valueAsNumber
const res = el<HTMLSelectElement>('res')
const quality = el<HTMLSelectElement>('quality')
const dimFlash = slider('dimBurn')
const pref = [
  ...['res', 'sun', 'volume', 'look', 'motion', 'perf', 'steps'].map((id) =>
    el<HTMLInputElement | HTMLSelectElement>(id),
  ),
  ...hudFields,
  dimFlash,
  slider('music'),
  slider('autoFullscreen'),
  quality,
]
// Slot 2 used to store wind. Keep subsequent sound, input and HUD
// settings in their original slots across upgrades and open tabs.
function prefSlot(field: (typeof pref)[number]) {
  const index = pref.indexOf(field)
  return index < 2 ? index : index + 1
}
let timer: number
function message(text: string, ms = 3100) {
  clearTimeout(timer)
  hint.textContent = document.body.classList.contains('touch') ? touchHint(text) : text
  hint.classList.toggle('show', !!text)
  timer = window.setTimeout(() => hint.classList.remove('show'), ms)
}

const storageKey = 'sirocco-1'
function readPreferences(): unknown[] {
  const raw = localStorage.getItem(storageKey)
  if (!raw) return []
  try {
    const values = JSON.parse(raw)
    return Array.isArray(values) ? values : []
  } catch {
    return []
  }
}
function lobbyLevel() {
  try {
    const saved = readPreferences()
    const level = (id: string) => {
      const field = slider(id)
      const value = Number(saved[prefSlot(field)] ?? field.value)
      return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) / 100 : range(id) / 100
    }
    return level('volume') * level('music')
  } catch {
    return (range('volume') * range('music')) / 10000
  }
}

async function main() {
  const canTest = await diagnosticAccess()
  const params = playParams(location.search, canTest)
  if (!canTest && location.search) {
    const url = new URL(location.href)
    url.search = params.toString()
    history.replaceState(history.state, '', url)
  }
  el('testVisit').hidden = !canTest
  const destinations = canTest ? fieldVisits(params) : undefined
  let diagnostics = params.has('stream')
  const hudDemo = params.has('hud')
  const preview = slider('previewInstruments')
  preview.checked = params.has('instruments') || ['gear', '1'].includes(params.get('kit') ?? '')
  const testLink = preview.checked || hudDemo || params.has('region') || params.has('storm')
  const campaign = params.get('campaign')
  // A shared resolution link previews a preset without overwriting the
  // player's saved choice when they edit a different setting.
  let preferredSize = res.value
  // Merge with settings changed in other tabs.
  function save(...changed: typeof pref) {
    try {
      const saved = changed.length ? readPreferences() : []
      pref.forEach((input) => {
        if (input.id === 'sun' || (changed.length && !changed.includes(input))) return
        saved[prefSlot(input)] =
          input === res
            ? preferredSize
            : input.type === 'checkbox'
              ? slider(input.id).checked
              : input.value
      })
      localStorage.setItem(storageKey, JSON.stringify(saved))
      el('storageWarning').hidden = true
    } catch {
      el('storageWarning').hidden = false
    }
  }
  function clearResolutionPreview() {
    if (!params.has('res')) return
    params.delete('res')
    const url = new URL(location.href)
    url.searchParams.delete('res')
    history.replaceState(history.state, '', url)
  }
  // Give slower devices a lower starting budget before the first scene.
  const arrivalQuality = el<HTMLSelectElement>('arrivalQuality')
  const qualityName = el('lobbyGraphics').querySelector('strong')!
  arrivalQuality.replaceChildren(...Array.from(quality.options, (option) => option.cloneNode(true)))
  try {
    const saved = readPreferences()[prefSlot(quality)]
    if (typeof saved === 'string') arrivalQuality.value = saved
  } catch {
    /* Browser storage is optional. */
  }
  arrivalQuality.value ||= quality.value
  qualityName.textContent = arrivalQuality.value
  arrivalQuality.onchange = () => {
    qualityName.textContent = quality.value = arrivalQuality.value
    preferredSize = res.value = '0'
    clearResolutionPreview()
    save(quality, res)
  }
  const account = campaign
    ? await Channel.visit(campaign, params)
    : diagnostics || testLink
      ? undefined
      : await lobby(params, lobbyLevel(), canTest)
  if (account && !campaign)
    audio.shared = () => {
      const score = account.latest.score
      return score
        ? {
            ...score,
            position: score.position + Math.max(0, performance.now() - account.received) / 1000,
          }
        : null
    }
  const engine = await createEngine(el<HTMLCanvasElement>('world')).catch((error) => {
    account?.close()
    throw error
  })
  const canvas = el<HTMLCanvasElement>('world')
  const savedRun = account?.run
  const found = savedRun?.found ?? []
  const exploration = new Exploration(savedRun?.explored)
  const gear = equipment(found)
  if (hudDemo) gear.thermometer = true
  const allGear = {
    thermometer: true,
    chronometer: true,
    paracompass: true,
    hydration: true,
    scope: true,
    thumper: true,
  }
  // A diagnostic preview also needs real, removable handheld instruments.
  const visibleGear = () =>
    !account && preview.checked ? { ...allGear, scope: gear.scope, thumper: gear.thumper } : gear
  const life = new Survival()
  const journey = savedRun?.journey ?? newJourney()
  if (!account && params.has('kit') && preview.checked) {
    for (const item of Object.keys(supplies)) award(journey, item)
    if (params.get('kit') === '1') {
      for (const k of Object.keys(skills)) award(journey, k)
      draw(journey, 'crysknife')
    }
  }
  function previewTools() {
    if (account) return
    for (const id of ['scope', 'thumper'] as const) {
      const key = id + ':preview'
      if (preview.checked && !gear[id]) found.push(key)
      else if (!preview.checked && found.includes(key)) found.splice(found.indexOf(key), 1)
    }
    Object.assign(gear, equipment(found))
    if (hudDemo) gear.thermometer = true
    ensureActive(journey, gear, false)
  }
  preview.onchange = previewTools
  previewTools()
  life.stillsuit = has(journey, 'stillsuit')
  if (savedRun) {
    life.calendar = savedRun.calendar
    life.water = savedRun.water
    life.time = savedRun.time
  } else {
    life.calendar = clamp(Number(params.get('calendar')) || 0, 0, 352)
    if (params.has('hour')) life.time = (clamp(Number(params.get('hour')) || 0, 0, 24) * DAY) / 24
    if (params.has('water')) life.water = clamp(Number(params.get('water')) || 0, 0, 100) / 100
  }
  const seed = savedRun?.seed ?? Number(params.get('seed') ?? 7109)
  const region = params.get('region') ?? ''
  const shock = account ? new ShockWave() : undefined
  const street = !account && region === 'aftershock' ? new StreetView(life.time) : undefined
  const groundVisit = !account && region === 'footing'
  let rescue = region === 'rescue' || region === 'extraction' || groundVisit
  if (region === 'shields' && !params.has('hour')) life.time += 39
  if (rescue) life.time = pickupVisit(region === 'rescue')
  const initial = heavens(life.time, life.calendar)
  el('coordinates').hidden = true
  // Field visits use real world coordinates. Return to start always brings
  // you back to the original ridge, with the same seed.
  let encounter = Object.hasOwn(encounters, region) ? (region as Encounter) : undefined
  const visits = new Map<string, { x: number; z: number; yaw: number; pitch: number }>([
    ['gate', fronts.gate],
    ['pass', fronts.pass],
    ['extraction', { x: -81, z: 160, yaw: -0.225, pitch: 0.326 }],
    ['footing', { x: -75.253, z: 252.186, yaw: -0.5, pitch: 0.037 }],
    ['rescue', { x: -81, z: 160, yaw: -0.225, pitch: 0.077 }],
    ['spice', { x: -173, z: 347, yaw: -0.32, pitch: 0.092 }],
    ['shields', { x: -235, z: 176, yaw: -0.472, pitch: -0.444 }],
    ['harvester', { x: -143, z: 286, yaw: -0.85, pitch: -0.215 }],
    ['carryall', { x: -95, z: 238, yaw: -0.92, pitch: -0.47 }],
    ['mountains', { x: -43, z: 269, yaw: 0.92, pitch: -0.39 }],
    ['ornithopter', { x: 206.95, z: -269.87, yaw: 3.081, pitch: -0.099 }],
    ['pilot', { x: 211.45, z: -277.3, yaw: -2.811, pitch: -0.28 }],
    ['fremen', { x: 226.3, z: -254.74, yaw: -0.06, pitch: 0.18 }],
    ['harkonnen', { x: -125, z: 272.1, yaw: 0.405, pitch: 0.19 }],
    ['citylights', { x: 1230, z: 255, yaw: -Math.PI / 2, pitch: 0.21 }],
    ['arrakeen', { x: -2510, z: 211, yaw: -1.53, pitch: 0.305 }],
    ['city', { x: -1289, z: 258, yaw: -Math.PI / 2, pitch: -0.244 }],
    ['palace', { x: -1755, z: 249, yaw: -Math.PI / 2, pitch: -0.291 }],
    ['marshal', { x: -1937.1, z: 170, yaw: -Math.PI / 2, pitch: 0.24 }],
    ['rih', { x: 432, z: -745, yaw: Math.PI, pitch: -0.155 }],
    ['suit', { x: 265.42, z: 353.42, yaw: -0.44, pitch: 0.092 }],
    ['ritual', { x: 272, z: 395.44, yaw: 0, pitch: 0.107 }],
    ['sietch', { x: 272, z: 347, yaw: 0, pitch: -0.178 }],
    ['entrance', { x: 272, z: 181, yaw: 0, pitch: -0.2 }],
    ['adept', { x: 258, z: 377.4, yaw: 0, pitch: 0.193 }],
    ['rider', { x: 287, z: 381.3, yaw: 0, pitch: 0.177 }],
    ['aftershock', StreetView.start],
    ['demolition', { x: -1337, z: 358, yaw: -Math.PI / 2, pitch: -0.227 }],
    ['reserve', { x: -364, z: -269.8, yaw: Math.PI, pitch: 0.07 }],
    ['vault', { x: -364, z: -235, yaw: Math.PI, pitch: -0.33 }],
    ['foundations', { x: 311, z: -369, yaw: -0.48, pitch: 0.47 }],
    ['ruins', { x: 275, z: -283, yaw: -0.58, pitch: -0.316 }],
    ['passage', { x: 152.099, z: -166.327, yaw: -0.24, pitch: 0.16 }],
    ['ladder', { x: 182.673, z: -153.697, yaw: 2.90159, pitch: 0.16 }],
    ['wreck', { x: 266, z: -251, yaw: -0.61, pitch: -0.18 }],
    ['derelict', { x: 2042.33, z: -490.21, yaw: -2.442, pitch: -0.2 }],
    ['traps', { x: -563.13, z: 2152.85, yaw: -1.356, pitch: -0.22 }],
    ['flats', { x: 275, z: -226, yaw: -0.88, pitch: 0.11 }],
    ['hooks', { x: 3183, z: -84, yaw: -2.531, pitch: -0.036 }],
    ['worm', { x: 3152, z: -84, yaw: -0.205, pitch: 0.105 }],
  ])
  const aerial = encounter === 'overlook' && params.has('aerial')
  let swarm = region === 'swarm' && seed === 7109 ? visits.get('worm') : undefined
  const visit = swarm
    ? { ...swarm, z: swarm.z - 465, yaw: 0, pitch: 0.21 }
    : encounter
      ? encounters[encounter].start
      : visits.get(region)
  const start = savedRun ?? visit
  const world = await createWorld(
    engine,
    Number.isSafeInteger(seed) ? seed : 7109,
    initial,
    start,
    journey,
    account?.identity.outfit,
  ).catch((error) => {
    account?.close()
    engine.dispose()
    throw error
  })
  const { terrain, fleet } = world
  let flight = world.flight
  if (street) world.burst.prepare(street.point)
  let returning = false
  function collide(p: Player) {
    world.works.collide(p)
    for (const plane of fleet) if (!plane.consumed && plane.stopped) resolve(p, plane.dock)
  }
  let player = new Player(
    terrain,
    collide,
    (p, v, d) => world.works.trace(p, v, d),
    (p) => world.works.ladder(p),
  )
  if (start) {
    const { x, z, yaw, pitch } = start
    Object.assign(player, { x, z, yaw, pitch: aerial ? 0.35 : pitch, y: terrain.sample(x, z) })
  }
  if (region === 'citylights' && !account) {
    player.toggleFlight()
    player.y = 820
    if (!params.has('hour')) life.time = (22 * DAY) / 24
  }
  if (region === 'arrakeen' && !account) {
    player.toggleFlight()
    player.y = 334
  }
  if (!account && flight.active) flight.attach(player)
  if (region === 'foundations' && !account) {
    player.toggleFlight()
    player.y = 121
  }
  if (groundVisit) {
    // An on-foot angle on the late pickup, just outside the bite. The
    // two observers use the ordinary patrol, collision and recovery rules.
    for (const [variant, across, forward] of [
      [0, -2.37, 3.67],
      [1, 3.56, 7.55],
    ]) {
      const id = 'rim/' + variant
      const s = Math.sin(player.yaw),
        c = Math.cos(player.yaw)
      const scout = new Person({
        id,
        role: 'scout',
        variant,
        weapon: variant ? 'crysknife' : 'maula',
        x: player.x + across * c + forward * s,
        z: player.z - across * s + forward * c,
        yaw: player.yaw - 0.29 * across,
        route: [],
      })
      scout.duty = { pace: 0 }
      world.company.people.set(id, scout)
    }
  } else if (rescue) {
    player.toggleFlight()
    player.y = region === 'rescue' ? 55 : 81
  }
  if (swarm) {
    player.toggleFlight()
    player.y += 215
  }
  if (params.has('storm') && !start) {
    player.pitch = -0.12
    player.yaw = 0.04
  } else if (!account && !visit && initial.night > 0.5) {
    player.pitch = -0.43
    player.yaw = -0.4
  }
  let worm = new Worm(terrain.seed)
  const views = new Map<Charge, WormView>()
  const stormOrigin = (z: number) => z + stormSpeed * (life.time + stormLead)
  let stormPreview = params.has('storm') ? stormOrigin(0) : undefined
  const dead = () =>
    account ? !!account.latest.self.down : life.dead || worm.caught || !!journey.defeat
  let engulfed = 0
  const blackout = el('blackout')
  let sky = initial
  let jumps = 0
  let site: Site | undefined
  let map: ReturnType<typeof paracompass> | undefined
  const ritual = new Ritual()
  const attendWell = attend(world.works)
  const nearPlane = world.camera.minZ
  const aftermath = new Aftermath()
  if (!account && region === 'ritual' && !params.has('untrained')) award(journey, 'voice')
  const collect = el('collect')
  const touch = matchMedia('(pointer:coarse)').matches
  const tools = fieldTools(
    touch,
    () => inHand(journey),
    (diameter) => {
      if (!playing || dead() || journey.tool !== 'thumper' || !gear.thumper) return
      if (account) {
        account.act({ kind: 'thumper', diameter })
        tools.close()
        return
      }
      const target =
        diameter >= firstCrawlerSize ? thumperTarget(world.works.sounds, player, life.time) : undefined
      const error = worm.plant(terrain, player, diameter, target?.at)
      if (error) {
        message(error, 2200)
        return
      }
      tools.close()
      message('Thumper planted  ·  Move sideways to clear the path')
    },
  )
  addEventListener(
    'wheel',
    (event) => {
      if (
        !playing ||
        dead() ||
        ritual.active ||
        journal.visible() ||
        relay.target ||
        event.ctrlKey ||
        event.metaKey ||
        room?.typing() ||
        !event.deltaY
      )
        return
      if (!quickControls.hidden) {
        event.preventDefault()
        quickControls.scrollTop += event.deltaY * (event.deltaMode ? 22 : 1)
        return
      }
      if (ring) {
        event.preventDefault()
        ring.scroll(event.deltaY, event.deltaMode)
        return
      }
      if (tools.scroll(event.deltaY, event.deltaMode)) {
        event.preventDefault()
        return
      }
      if (!map || el('paracompass').hidden) return
      event.preventDefault()
      map.zoom(event.deltaY, event.deltaMode)
    },
    { passive: false },
  )
  // Clients never submit checkpoints. Only the host persists a world.
  const unsaved = () => {}
  const battle = new Battle(
    {
      sample: (x, z) => world.works.floor(x, z),
      trace: (p, v, d) => world.works.trace(p, v, d),
      people: world.company.people,
      time: () => life.time,
      loot: (who) =>
        leavePack(who, spoils(who), world.lockers.drops, () => ++localDropSerial, world.works),
      reloaded: () => audio.pickup('clasp'),
      fieldLife: world.fieldLife,
      hulls: world.works.hulls,
      hit: world.works.hit,
    },
    journey,
    unsaved,
    message,
    (f) => audio.weapon(f),
  )
  if (!account && region === 'demolition') {
    for (const item of ['launcher', 'cutter', 'lasgun']) award(journey, item)
    draw(journey, 'launcher')
  }
  if (!account && region === 'shields') {
    for (const item of ['shield', 'lasgun', 'launcher']) award(journey, item)
    draw(journey, 'lasgun')
    // Follow the real patrol, including at a custom time of day. Aim
    // just behind the cockpit as the banked aircraft comes into view.
    flight.patrol(life.time + 0.29, 0, player, battle, false)
    const s = flight.sentry
    const x = s.x - 2 * Math.sin(s.yaw) - player.x
    const z = s.z - 2 * Math.cos(s.yaw) - player.z
    player.yaw = Math.atan2(x, z)
    player.pitch = Math.atan2(player.y + player.eye - s.y - 1.4, Math.hypot(x, z))
  }
  const localSpice = account ? undefined : new Spice()
  const dream = visions(
    (id) => {
      if (account) return account.act({ kind: 'eat', id })
      const vision = localSpice?.eat(id, life.time, player, battle, world.company.people)
      if (vision) {
        rememberSight(journey, vision.scene, player, terrain)
        dream.receive(vision)
      }
    },
    () => audio.vision(),
    () => player,
    () => journey,
  )
  const defence =
    !account && Object.hasOwn(fronts, region) ? new Defence(region as Front, battle) : undefined
  if (defence) markLine(world.works, defence)
  const dartCamera = account
    ? seekerView(world.works, world.camera, battle.world, journey, touch)
    : undefined
  const namesAbove = nameplates(world.camera, battle.world, journey)
  const fx = effects(world.works, world.camera, battle, world.burst)
  let trigger = false,
    aiming = false
  function release() {
    trigger = aiming = false
    tools.aim(false)
  }
  const zoom = () =>
    flight.active && aiming
      ? flight.localSeat === 3
        ? 8
        : flight.localSeat === 0
          ? 2.5
          : 4
      : Math.max(tools.rifleZoom, tools.zoom)
  const relay = new Relay((f) => audio.weapon(f))
  let localDropSerial = 0
  function changeGrip() {
    if (!playing || dead() || worm.caught || !switchable(player) || account?.latest.self.trial)
      return false
    release()
    tools.close()
    return true
  }
  function nextItem() {
    if (!changeGrip()) return
    const held = inHand(journey)
    const next = cycle(journey, gear, !!account)
    if (!next) return message('No items to switch   ·   I   Inventory', 1250)
    if (held !== next.id) battle.cancelAttack()
    account?.act({ kind: 'cycle' })
    message(next.label + '   ·   ' + next.use + (isGun(next.id) ? '   ·   R reload' : ''), 1450)
    audio.pickup('clasp')
  }
  function dropItem() {
    const item = inHand(journey)
    if (!item || !changeGrip()) return
    if (player.airborne || player.floating) return message('Land before dropping equipment')
    if (account) return account.act({ kind: 'drop', item })
    const drops = world.lockers.drops
    const at = placeDrop(player, drops, world.works, battle.world)
    if (!at) return message('Clear some ground for the drop')
    const ammo = isGun(item) ? journey.ammo?.[item] : undefined
    if (!discard(journey, found, item, false)) return
    battle.cancelAttack()
    Object.assign(gear, equipment(found))
    drops.push({ ...at, id: 'drop/' + ++localDropSerial, item, ammo })
    message('Dropped ' + itemName(item))
  }
  const canCarry = (drop: Drop) => canTake(journey, gear, drop)
  function rescueOrLoot() {
    const drops = world.lockers.drops
    const drop = nearbyDrop(player, drops, world.works, battle.world, canCarry)
    const rescue = room?.rescue()
    if (rescue && (!drop || !lookingAtPack(player, drop, world.works))) return rescue
    if (!drop) return
    return {
      dropped: true,
      label: pickupPrompt(journey, gear, drop),
      run() {
        if (!changeGrip()) return
        if (account) return account.act({ kind: 'take', id: drop.id })
        const i = drops.indexOf(drop)
        if (i < 0) return
        const result = collectDrop(journey, found, drop)
        if (!result) return
        if (result.empty) drops.splice(i, 1)
        life.stillsuit = has(journey, 'stillsuit')
        battle.cancelAttack()
        Object.assign(gear, equipment(found))
        audio.pickup('clasp')
        message('Picked up ' + result.label)
      },
    }
  }
  const journal = field(
    journey,
    world.company,
    unsaved,
    () => {
      if (!touch && playing) lock()
    },
    () => {
      keys.clear()
      release()
      tools.close()
      if (document.pointerLockElement) document.exitPointerLock()
    },
    (target) => relay.start(target),
    visibleGear,
    nextItem,
    dropItem,
    terrain,
    () => life.time,
    defence,
    account?.act,
    world.lockers,
    account,
    () => world.sites.flags,
  )
  el('touchPack').onclick = () => {
    if (
      playing &&
      !dead() &&
      !worm.caught &&
      !ritual.active &&
      !relay.target &&
      !account?.latest.self.trial &&
      !room?.typing()
    )
      journal.inspect(player)
  }
  const interactions = interaction(
    world,
    journey,
    life,
    journal,
    unsaved,
    message,
    (kind) => audio.pickup(kind),
    (b) => {
      if (!ritual.start(b, journey)) return
      keys.clear()
      release()
      tools.close()
      battle.cancelAttack()
      el('vow').textContent = has(journey, 'voice')
        ? 'Use your training to change the poison.'
        : 'Without training in the Voice, this poison will kill you.'
      el('trance').classList.toggle('poison', !has(journey, 'voice'))
      message('')
    },
    account?.act,
  )
  function drink() {
    if (ritual.ready) account?.act({ kind: 'drink' })
    ritual.accept()
  }
  el('sip').onclick = drink
  el('withdraw').onclick = () => ritual.leave()
  function offering(dt: number) {
    const event = ritual.step(dt, account ? { ...journey, marks: journey.marks.slice() } : journey)
    if (event === 'stopper') audio.pickup('clasp')
    if (event === 'sip') audio.pickup('flask')
    if (event === 'awaken') message('Ancestral memory  ·  Shift + Enter to listen', 5500)
    if (!account && event === 'poison') pause()
    const active = ritual.active
    document.body.classList.toggle('inRite', active)
    el('rite').hidden = !active
    el('offering').hidden = !ritual.ready
    if (active) {
      const { vision } = ritual.sample()
      el('trance').style.opacity = String(vision * (1 - clamp((ritual.drink - 4.54) / 1.03)))
    }
  }
  const dispatch = campaignHud(audio)
  let action: ReturnType<typeof interactions.nearby>
  const riding = new Riding(worm, player, journey, unsaved, message)
  const shared =
    account &&
    replica(
      account,
      world,
      player,
      life,
      battle,
      worm,
      riding,
      exploration,
      found,
      gear,
      (f) => {
        if (playing) audio.weapon(f)
      },
      collide,
    )
  const room =
    account &&
    presence(
      account,
      player,
      canTest,
      () => {
        keys.clear()
        release()
        dragging = false
        if (document.pointerLockElement) document.exitPointerLock()
      },
      () => {
        if (playing && !touch) lock()
      },
    )
  let lastFired = -Infinity
  let mountedGun: 'lasgun' | 'launcher' = 'lasgun'
  const mountType = () => stationGun(flight.localSeat, mountedGun)
  const aircraftWeapon = () => {
    if (touch) {
      if (flight.localSeat === 3) return 'Navigator'
      if (flight.localSeat === 4) return 'Engineer'
      return mountType() === 'lasgun' ? 'Wing laser' : 'Rockets'
    }
    if (flight.localSeat === 3) return 'Click to mark   ·   Hold right for 8×'
    if (flight.localSeat === 4) {
      const wait = Math.ceil(flight.serviceAt - life.time)
      const laser = ammunition(journey.ordnance, 'lasgun', true),
        rocket = ammunition(journey.ordnance, 'launcher', true)
      return (
        'Laser ' +
        laser.loaded +
        ' + ' +
        laser.spare +
        '   /   Rockets ' +
        rocket.loaded +
        ' + ' +
        rocket.spare +
        '   ·   ' +
        (wait > 0 ? 'Service in ' + wait + ' s' : 'Click to reload')
      )
    }
    return (
      (mountType() === 'lasgun' ? 'Wing laser' : 'Rockets') +
      (flight.localSeat === 0 ? '   ·   Q switch' : '   ·   R reload')
    )
  }
  function punch() {
    if (
      !switchable(player) ||
      !tools.handsFree ||
      room?.typing() ||
      battle.cooldown > 0 ||
      battle.reloading ||
      account?.latest.self.seeker
    )
      return
    if (!account) return battle.punch(player)
    const now = performance.now()
    if (now - lastFired < 65) return
    lastFired = now
    account.act({ kind: 'punch' })
  }
  const fire = (stab = false) => {
    if (riding.active || player.footing.down) return
    const gun = flight.active ? mountType() : journey.equipped
    if (!flight.active && !inHand(journey) && !stab) return punch()
    if (isGun(gun)) {
      if (battle.reloading) return
      const rounds = ammunition(flight.active ? journey.ordnance : journey.ammo, gun, flight.active)
      if (!rounds.loaded && !rounds.spare) return
    }
    if (account) {
      const now = performance.now()
      if ((!gun && !flight.active) || now - lastFired < 65 || battle.cooldown > 0 || room?.typing())
        return
      lastFired = now
      account.act({ kind: 'fire', stab, rocket: gun === 'launcher' })
      return
    }
    const sight = !flight.active && (gun === 'lasgun' || gun === 'cutter') ? world.camera : undefined
    battle.shoot(player, gun, sight, stab)
  }
  function recover() {
    if (!playing || dead() || player.free) return
    if (account?.latest.self.trial) return account.act({ kind: 'signal' })
    if (ritual.active) return drink()
    if (player.footing.down) return account ? account.act({ kind: 'rise' }) : player.footing.rise()
    // Perform the advertised action even beside another body or aircraft.
    if (action && 'dropped' in action && !player.mounted) return action.run()
    const revive = room?.rescue()
    if (!player.mounted && revive) return revive.run()
    if (account) {
      if (
        riding.active ||
        flight.active ||
        flight.nearby(player) ||
        (player.airborne && tools.handsFree && hooksDrawn(journey))
      ) {
        account.act({ kind: 'mount' })
        release()
        tools.close()
      } else if (action) action.run()
      else if (site) account.act({ kind: 'take', id: site.id })
      return
    }
    if ((riding.active || tools.handsFree) && riding.use(worm, player)) {
      if (dead()) return pause()
      if (riding.active && !riding.active.hooks?.exit) audio.pickup('clasp')
      release()
      tools.close()
      return
    }
    if (flight.active) {
      const error = flight.exit(player, battle.world.trace)
      if (error) return message(error, 1650)
      battle.cancelAttack()
      if (
        (flight.stores.ordnance || flight.fuel < 1) &&
        fleet.some((q) => Math.hypot(flight.ship.x - q.home.x, flight.ship.z - q.home.z) <= 45)
      ) {
        flight.stores.ordnance = undefined
        flight.refuel()
        message('On foot  ·  Aircraft rearmed and refuelled')
      } else message('On foot', 1100)
      release()
      return
    }
    if (flight.nearby(player)) {
      battle.cancelAttack()
      flight.attach(player)
      world.works.takeOff(flight.dockId)
      tools.close()
      release()
      message('Space to lift  ·  C to land  ·  E to leave', 4100)
      return
    }
    if (playing && !dead() && !player.free && action) {
      const use = action
      action = undefined
      collect.hidden = true
      use.run()
      if (dead()) pause()
      return
    }
    if (!playing || dead() || player.free || !site) return
    const { id, item } = site
    const first = !gear.thermometer
    const { next } = supply(world.lockers, id, !item)
    if (!next) return
    const result = item ? undefined : packFlask(journey, life)
    if (!item && !result) {
      if (first) {
        gear.thermometer = true
        found.push(id)
        audio.pickup('clasp')
      }
      return message(first ? 'Thermometer found  ·  Flasks full' : 'Flasks full')
    }
    world.lockers.spent.add(next)
    if (!found.includes(id)) found.push(id)
    audio.pickup(item ? 'clasp' : 'flask')
    if (item) gear[item] = true
    else gear.thermometer = true
    ensureActive(journey, gear, false)
    site = undefined
    collect.hidden = true
    if (!item) message(result + '  ·  ' + flaskCount(journey) + (first ? '  ·  Thermometer found' : ''))
    else if (item === 'scope' || item === 'thumper')
      message(labels[item] + toolHint(item, inHand(journey)))
    else message(labels[item] + ' recovered')
  }
  collect.onclick = recover
  function describeWorm() {
    if (worm.caught) return 'Engulfed'
    const { pressure, charges } = worm.state
    const vibration = 'Vibration ' + Math.round(pressure * 100) + '%'
    if (!charges.length) return vibration
    if (charges.length > 1) {
      const distances = charges.map((w) => {
        const label = w.dive ? '↓' : w.thumper ? 'T' : ''
        return label + Math.max(0, Math.ceil(w.remaining))
      })
      return charges.length + ' worms · ' + distances.join(' / ') + ' m · ' + vibration
    }
    const charge = charges[0]
    const { x, z, dive, locked, radius } = charge
    const label = dive ? 'Diving' : locked ? (charge.below ? 'Sinkhole' : 'Breach') : 'Wormsign'
    if (charge.thumper && !dive && charge.remaining > 0)
      return (
        label +
        ' · ' +
        Math.ceil(charge.remaining) +
        (charge.runout ? ' m to strike · Ø ' : ' m to thumper · Ø ') +
        Math.round(radius * 2) +
        ' m'
      )
    const distance =
      charge.below && locked
        ? Math.hypot(
            x + charge.dx * charge.remaining - player.x,
            z + charge.dz * charge.remaining - player.z,
          )
        : Math.hypot(x - player.x, z - player.z)
    return label + ' · ' + Math.round(distance) + ' m · Ø ' + Math.round(radius * 2) + ' m'
  }
  function describeSand() {
    const { rock, spice, wormTerritory, drum, flat } = terrain.conditions(player.x, player.z)
    if (rock) return 'Bedrock'
    return [
      flat > 0.8 ? 'Flat' : 'Dunes',
      spice > 0.05 ? 'Spice ' + Math.round(spice * 100) + '%' : '',
      wormTerritory ? 'Worm territory' : 'Shallow sand',
      drum > 0.35 ? 'Drum sand' : '',
    ]
      .filter(Boolean)
      .join(' · ')
  }
  let playing = false,
    started = false,
    dragging = false
  let clock = 0,
    windTime = 0,
    capture = false
  let limits = autoLimits(touch, innerWidth, innerHeight)
  let autoHeight = limits.initial,
    count = 0,
    elapsed = 0,
    frames = 0,
    margin = 0,
    measure = 0,
    first = true
  let unmuted = 68
  function dial() {
    slider('sun').value = String(Math.floor(((life.time % DAY) * 1440) / DAY))
    slider('sun').nextElementSibling!.textContent = timeLabel(life.time)
  }
  dial()
  if (started) el('enter').querySelector('span')!.textContent = 'Resume'
  function ended() {
    // Standalone diagnostic runs have no server to drop the player's kit.
    leavePack(
      player,
      emptyPack(journey, found),
      world.lockers.drops,
      () => ++localDropSerial,
      world.works,
    )
    Object.assign(gear, equipment(found))
    life.stillsuit = false
    document.body.classList.add('ended')
    if (worm.caught) blackout.style.opacity = ''
    el('paused').hidden = false
    el('paused').textContent = worm.caught
      ? 'Swallowed by a sandworm'
      : journey.defeat
        ? {
            combat: 'Fell in battle',
            'water of life': 'Lost to the water of life',
            fall: 'Lost in the fall',
            blast: 'Caught in the blast',
            crash: 'Lost in a crash',
          }[journey.defeat]
        : 'Lost to thirst'
    el('coordinates').hidden = true
    el('enter').querySelector('span')!.textContent = 'New run'
  }
  if (!account && dead()) ended()
  const touchMenu = el('touchPause')
  function resize() {
    const size = renderSize(
      res.value,
      innerWidth,
      innerHeight,
      devicePixelRatio,
      autoHeight,
      engine.getCaps().maxTextureSize,
    )
    engine.setSize(size.width, size.height)
    el('pixels').textContent = engine.getRenderWidth() + ' × ' + engine.getRenderHeight() + ' px'
    measure = 0
    frames = 0
    margin = 0
  }
  addEventListener('resize', () => {
    const next = autoLimits(touch, innerWidth, innerHeight, quality.value)
    autoHeight = clamp(Math.round((autoHeight * next.initial) / limits.initial), next.min, next.max)
    limits = next
    resize()
  })
  const defaults = pref.map((field) => field.value)
  function showTrack() {
    const label = el('musicTitle')
    label.textContent = label.title = audio.track
    label.hidden = !label.textContent
  }
  function refresh() {
    refreshHudSettings()
    for (const input of pref) {
      if (input.type === 'range' && input.id !== 'sun')
        input.nextElementSibling!.textContent = input.value + '%'
    }
    dial()
    const volume = range('volume')
    if (volume) unmuted = volume
    audio.level(volume / 100)
    audio.stepLevel = range('steps') / 100
    audio.musicVolume(range('music') / 100)
    showTrack()
    el('audio').classList.toggle('alternate', !volume)
    el('audio').ariaLabel = el('audio').title = volume ? 'Mute sound' : 'Enable sound'
    stats.hidden = !diagnostics && !slider('perf').checked
  }
  try {
    const saved = readPreferences()
    pref.forEach((field) => {
      const i = prefSlot(field)
      if (field.id === 'sun') return
      if (typeof saved[i] === 'string' && field.type !== 'checkbox') field.value = saved[i]
      if (field.type === 'checkbox' && typeof saved[i] === 'boolean') slider(field.id).checked = saved[i]
    })
  } catch {
    /* use defaults */
  }
  preferredSize = res.value || '0'
  const preset = params.get('res')
  if (preset && Array.from(res.options).some((option) => option.value === preset)) res.value = preset
  function setQuality() {
    quality.value ||= 'high'
    limits = autoLimits(touch, innerWidth, innerHeight, quality.value)
    autoHeight = limits.initial
    world.quality(quality.value)
    el('qualityHint').textContent =
      quality.value === 'high'
        ? 'Full shadows and storm detail'
        : quality.value === 'low'
          ? 'Fastest · lighter shadows and dust'
          : 'Balanced shadows and dust'
  }
  setQuality()
  function selectSize() {
    preferredSize = res.value
    clearResolutionPreview()
    resize()
  }
  for (const input of pref)
    input.oninput = () => {
      if (input.id === 'sun') {
        if (!account) life.time = Math.floor(life.time / DAY) * DAY + (range('sun') * DAY) / 1440
        dial()
        return
      }
      if (input === quality) {
        setQuality()
        // Return to the adaptive budget even from an explicit 4K preset.
        res.value = '0'
        selectSize()
        save(quality, res)
        return
      }
      if (input === res) selectSize()
      if (input.id === 'volume') audio.start()
      refresh()
      save(input)
    }
  // Own the pointer gesture so a native range cancellation cannot undo
  // the last preview. Leave keyboard and accessibility input native.
  function captureRange(control: HTMLInputElement) {
    let pointer: number | null = null
    function preview(e: PointerEvent) {
      const rect = control.getBoundingClientRect()
      const radius = 8
      const fraction = clamp((e.clientX - rect.left - radius) / (rect.width - 2 * radius))
      const value = Math.round(mix(Number(control.min), Number(control.max), fraction))
      if (value === control.valueAsNumber) return
      control.valueAsNumber = value
      control.dispatchEvent(new Event('input', { bubbles: true }))
    }
    control.onpointerdown = (e) => {
      if (e.button !== 0 || !e.isPrimary || pointer !== null) return
      e.preventDefault()
      control.focus({ preventScroll: true })
      control.setPointerCapture(e.pointerId)
      pointer = e.pointerId
      preview(e)
    }
    control.onpointermove = (e) => {
      if (e.pointerId === pointer && e.buttons & 1) preview(e)
    }
    function commit(e: PointerEvent) {
      if (e.pointerId !== pointer) return
      pointer = null
    }
    control.onpointerup = commit
    control.onpointercancel = commit
    control.onlostpointercapture = commit
  }
  const gameSpeed = el<HTMLSelectElement>('gameSpeed')
  gameSpeed.value = '1'
  captureRange(slider('sun'))
  el('defaults').onclick = () => {
    pref.forEach((field, i) => (field.value = defaults[i]))
    gameSpeed.value = '1'
    slider('perf').checked = false
    slider('autoFullscreen').checked = true
    refresh()
    setQuality()
    selectSize()
    save()
  }
  refresh()
  resize()
  function syncEnvironment() {
    try {
      const saved = readPreferences()
      for (const control of hudFields) {
        const value = saved[prefSlot(control)]
        if (typeof value === 'string' && value !== control.value) control.value = value
      }
      refresh()
    } catch {
      el('storageWarning').hidden = false
    }
  }
  addEventListener('storage', (event) => {
    if (event.key === storageKey) syncEnvironment()
  })
  addEventListener('pageshow', (event) => {
    if (event.persisted) syncEnvironment()
  })
  function showDiagnosticsMode() {
    el('diagnostics').hidden = !canTest
    document.body.classList.toggle('testing', !account || !!campaign)
    el('visitBar').hidden = !!account && !campaign
    el('timeControl').hidden = el('spawn').hidden = !!account
    el('diagnosticLabel').textContent = diagnostics ? 'Disable diagnostics' : 'Enable diagnostics'
    el('diagnosticNote').textContent =
      diagnostics && !testLink ? 'Return to worlds' : 'Unsaved test mode'
    stats.textContent = ''
    stats.hidden = !diagnostics && !slider('perf').checked
  }
  showDiagnosticsMode()
  el('diagnostics').onclick = () => {
    if (!canTest) return
    const url = new URL(location.href)
    if (diagnostics) url.searchParams.delete('stream')
    else url.searchParams.set('stream', '')

    if (account || !testLink) {
      account?.close()
      location.replace(url.href)
      return
    }
    diagnostics = !diagnostics
    history.replaceState(history.state, '', url)
    showDiagnosticsMode()
  }
  // Shared play continues behind the menu. A new life or a change of
  // seat can invalidate the visible controls even while the guide is open.
  const quickControls = el('quickControls')
  let sandwalkOn = false
  function toggleSandwalk() {
    if (!has(journey, 'step')) return
    sandwalkOn = !sandwalkOn
    message(sandwalkOn ? 'Sandwalk on' : 'Sandwalk off', 1550)
  }
  let guideKey = ''
  let nextGuideCheck = 0
  function refreshGuide() {
    const self = account?.latest.self
    const context = {
      mode: !account ? 'field' : campaign ? 'rehearsal' : 'world',
      touch,
      seat: flight.active ? flight.localSeat : undefined,
      riding: !!riding.active,
      sandwalkOn,
      meal: !!(self?.meal ?? localSpice?.offer),
      trial: self?.trial && { stage: self.trial.stage, dropped: !!self.trial.dropped },
    } as const
    const kit = visibleGear()
    const key = JSON.stringify([context, journey.marks, journey.hookPair, kit.scope, kit.thumper])
    nextGuideCheck = performance.now() + 500
    if (key === guideKey) return
    guideKey = key
    const groups = controlGuide(journey, kit, context)
    renderGuide(el('guide'), groups)
    renderGuide(el('quickGuide'), groups)
    el('dialogueNotice').hidden = !!context.trial || context.riding || flight.active
    el('chatSaved').hidden = context.mode !== 'world'
  }
  function openTab(settings: boolean) {
    if (!settings) refreshGuide()
    el('settings').hidden = !settings
    el('controls').hidden = settings
    el('panelTitle').textContent = settings ? 'Settings' : 'Controls'
    panel.showModal()
    panel.scrollTop = 0
  }
  // Commit in the click handler. A reload can preempt the dialog's close event.
  el('applyHud').onclick = () => {
    applyHud()
    save(...hudFields)
  }
  el('customize').onclick = () => {
    panel.close()
    openGallery(sky.sunUp)
  }
  el('tune').onclick = () => openTab(true)
  el('help').onclick = () => openTab(false)
  el('back').onclick = el('close').onclick = () => panel.close()
  panel.onclick = (e) => {
    if (e.target === panel && !(e.target as HTMLElement).matches(':hover')) panel.close()
  }
  el('spawn').onclick = () => {
    if (account) return
    if (defence || groundVisit || street) {
      const url = new URL(location.href)
      url.searchParams.set('region', 'ridge')
      location.replace(url)
      return
    }
    el('coordinates').hidden = true
    returning = true
    el('enter').setAttribute('disabled', '')
    started = false
    encounter = undefined
    swarm = undefined
    rescue = false
    riding.active = undefined
    flight.ship.piloted = false
    worm = new Worm(terrain.seed)
    world.tracks.clear()
    terrain.scour.clear()
    el('enter').querySelector('span')!.textContent = 'Returning…'
    el('paused').hidden = true
    panel.close()
  }
  el('audio').onclick = () => {
    slider('volume').value = String(range('volume') ? 0 : unmuted)
    refresh()
    save(slider('volume'))
    if (range('volume')) audio.start()
    if (playing) message(range('volume') ? 'Sound on' : 'Sound off', 1300)
  }
  const fullscreen = el('fullscreen')
  const automatic = slider('autoFullscreen')
  fullscreen.hidden = el('fullscreenSetting').hidden = !document.fullscreenEnabled
  function enterFullscreen() {
    if (!document.fullscreenEnabled || document.fullscreenElement) return
    // A denied request (e.g. an embedded window) must never prevent play.
    void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {
      if (playing) message('Fullscreen unavailable  ·  Esc for menu')
    })
  }
  fullscreen.onclick = () => {
    automatic.checked = !document.fullscreenElement
    save(automatic)
    if (automatic.checked) enterFullscreen()
    else void document.exitFullscreen().catch(() => {})
  }
  document.onfullscreenchange = () => {
    const full = !!document.fullscreenElement
    fullscreen.classList.toggle('alternate', full)
    fullscreen.ariaLabel = fullscreen.title = full ? 'Exit fullscreen' : 'Fullscreen'
    if (!full) pause()
    resize()
  }
  function pause() {
    if (!playing) return
    playing = false
    if (!account?.latest.self.down) account?.menu(true)
    quickControls.hidden = true
    dream.hide()
    room?.close(false)
    release()
    journal.close(false)
    tools.close()
    if (document.pointerLockElement) document.exitPointerLock()
    document.body.classList.remove('play')
    namesAbove(false)
    menu.hidden = false
    touchMenu.hidden = true
    el('paused').hidden = false
    el('enter').querySelector('span')!.textContent = 'Resume'
    el('coordinates').hidden = false
    el('coordinates').textContent = coordinates(player.x, player.z)
    dial()
    if (!account && dead()) ended()
    keys.clear()
    dragging = false
    thumbs?.visible(false)
    message('')
    audio.pause(dead() && !document.hidden)
    showTrack()
  }
  // A lock may arrive after focus moved to a menu, the inventory or chat.
  // Only the play surface can own it, even on a delayed browser response.
  function looking() {
    return playing && !document.hidden && !journal.visible() && !room?.typing()
  }
  function lock() {
    if (touch || !looking() || document.pointerLockElement || !canvas.requestPointerLock) return
    try {
      canvas.requestPointerLock()?.catch(() => {})
    } catch {
      message('Drag to look around  ·  Esc for menu')
    }
  }
  function play() {
    if (returning || playing || gallery.open || panel.open || destinations?.open || first) return
    if (account && (!account.online || (account.latest.paused && !account.latest.menuPaused) || dead()))
      return
    if (dead()) {
      const next = new URL(location.href)
      next.searchParams.delete('water')
      location.href = next.href
      return
    }
    // Nearby chat is also available on the pause screen. Leaving its input
    // open here would consume every key and suppress clicks in the desert.
    room?.close(false)
    account?.menu(false)
    playing = true
    menu.hidden = true
    touchMenu.hidden = !touch
    document.body.classList.add('play')
    // Both calls need the Play gesture. Fullscreen consumes user activation.
    if (!touch) lock()
    if (automatic.checked) enterFullscreen()
    audio.start()
    if (!started && rescue) {
      const works = terrain.sites.find((m) => m.x === -173)!
      if (!worm.extraction(terrain, atBasin(works, 53, 0), extractionLead, 88))
        message('No route through deep sand')
    } else if (!started && street) {
      message('Eastern horizon   ·   Strike in 3 seconds', 2400)
    } else if (!started && region === 'foundations') {
      const site = terrain.sites.find((s) => s.x === 224)
      if (!site || !worm.extraction(terrain, atBasin(site, -5, 10), 11, 68))
        message('No route through deep sand')
    } else if (!started && region === 'shields') {
      battle.hot = 15
      message('Hold right click to aim   ·   Scroll to zoom   ·   H   Shield   ·   Q   Rockets', 4700)
    } else if (!started && region === 'hooks' && player.x > 3100) {
      award(journey, 'ride')
      worm.state.count++
      worm.state.charges.push({
        x: 3152,
        z: -166,
        dx: 0,
        dz: 1,
        age: 22,
        speed: 22,
        radius: 29,
        remaining: 82,
        below: false,
        dive: 0,
        locked: true,
      })
      draw(journey, 'hooks')
      message('Wait for the jaw to pass  ·  Jump and press E to cast', 3400)
    } else if (!started && swarm) {
      // Plant across the ridge using ordinary targeting and arrival rolls.
      // On this seed two of the big worms breach side by side.
      for (const [offset, yaw, diameter] of [
        [0, 0.1, 100],
        [150, 0.36, 260],
        [-150, -0.4, 350],
        [-224, -0.26, 450],
        [224, 0.31, 450],
      ]) {
        worm.plant(
          terrain,
          { x: swarm.x + offset, z: swarm.z, yaw: yaw + Math.PI, free: false, airborne: false },
          diameter,
        )
      }
    } else if (!started && encounter) worm.summon(terrain, player, encounter)
    else if (!started)
      message(
        account && !touch
          ? (campaignHint(campaign) ??
              'WASD   Move     ·     E   Interact     ·     Y   Speak nearby     ·     I   Inventory     ·     Tab   Controls     ·     Esc   Menu')
          : touch
            ? 'Push past the ring to sprint  ·  Swipe right to look'
            : 'WASD   Move     ·     Shift   Sprint     ·     E   Interact     ·     I   Inventory     ·     Tab   Controls     ·     Esc   Pause',
        5800,
      )
    started = true
  }
  el('enter').onclick = play
  touchMenu.onclick = pause
  document.onpointerlockchange = () => {
    if (document.pointerLockElement === canvas) {
      if (!looking()) document.exitPointerLock()
    } else if (looking()) pause()
  }
  document.onpointerlockerror = () => {
    if (looking()) message('Drag to look around  ·  Esc to pause')
  }
  addEventListener('pagehide', pause)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pause()
      audio.pauseScore()
    }
  })
  window.onblur = () => {
    pause()
    audio.pause()
  }
  const look = (dx: number, dy: number) => {
    if (account?.latest.self.trial?.stage === 'entry') return
    if (!worm.caught && !ritual.active && !journal.visible() && !room?.typing())
      player.look(dx, dy, (range('look') * 0.000022) / (ring?.zoom ?? zoom()))
  }
  canvas.oncontextmenu = (e) => {
    if (playing) e.preventDefault()
  }
  function useTool() {
    if (journey.tool === 'seeker')
      account?.act({ kind: account.latest.self.seeker ? 'sting' : 'seeker' })
    else if (journey.tool === 'beacon') account?.act({ kind: 'beacon' })
    else if (journey.tool === 'burner') account?.act({ kind: 'burner' })
    else if (journey.tool === 'extractor') {
      const drawWater = interactions.siphon(player)
      if (drawWater) drawWater.run()
      else message(life.water >= 0.995 ? 'Water full' : 'Stand beside a fallen person or animal', 1400)
    } else {
      message('')
      tools.use()
    }
  }
  canvas.onmousedown = (event) => {
    if (!playing || dead() || ritual.active || journal.visible() || relay.target) return
    // Clicking away from the composer resumes looking without firing.
    if (room?.typing()) return room.close()
    if (account?.latest.self.trial) {
      if (event.button === 0 || event.button === 2)
        account.act({ kind: 'fire', stab: event.button === 2 })
      if (!document.pointerLockElement) {
        dragging = true
        lock()
      }
      return
    }
    if (
      event.button === 0 &&
      !player.mounted &&
      player.airborne &&
      tools.handsFree &&
      hooksDrawn(journey)
    ) {
      recover()
      return
    }
    if (switchable(player) && journey.tool) {
      if (event.button === 0) useTool()
      if (event.button === 2 && account?.latest.self.seeker) account.act({ kind: 'recall' })
      else if (event.button === 2) tools.close()
    }
    if (
      !player.free &&
      !player.footing.down &&
      tools.handsFree &&
      (flight.active || journey.equipped || (!player.mounted && !inHand(journey)))
    ) {
      if (event.button === 0) {
        trigger = true
        fire()
      }
      if (event.button === 2) {
        if (flight.active) aiming = true
        else if (!player.mounted && journey.equipped && blade(journey.equipped)) fire(true)
        else if (!player.mounted && (journey.equipped === 'lasgun' || journey.equipped === 'cutter'))
          tools.aim(true)
      }
    }
    if (playing && !document.pointerLockElement && !journal.visible()) {
      dragging = true
      lock()
    }
  }
  window.onmouseup = (e) => {
    dragging = false
    if (e.button === 0) trigger = false
    if (e.button === 2) {
      aiming = false
      tools.aim(false)
    }
  }
  window.onmousemove = (e) => {
    if (playing && (document.pointerLockElement || dragging)) look(e.movementX, e.movementY)
  }
  function reload() {
    const gun = flight.active ? mountType() : journey.equipped
    if (!isGun(gun) || battle.reloading) return
    if (account) return account.act({ kind: 'reload', rocket: gun === 'launcher' })
    return battle.reload(gun, flight.active)
  }
  function shield() {
    if (account?.latest.self.trial) return account.act({ kind: 'shield' })
    if (!has(journey, 'shield')) return
    if (account) return account.act({ kind: 'shield' })
    journey.shield = !journey.shield
    message(journey.shield ? 'Shield on  ·  Worms can hear it' : 'Shield off')
  }
  function switchGuns() {
    mountedGun = mountedGun === 'lasgun' ? 'launcher' : 'lasgun'
    message(aircraftWeapon(), 1100)
  }
  const thumbs = touch
    ? touchControls(canvas, keys, {
        sandwalk: toggleSandwalk,
        look,
        closeChat: () => {
          if (!room?.typing()) return false
          room.close()
          return true
        },
        jump: () => {
          if (flight.active || player.free || player.floating) return
          if (riding.active || account?.latest.self.trial) return account?.act({ kind: 'jump' })
          if (player.footing.down) return recover()
          if (!account && !player.airborne) jumps++
          jump()
        },
        trigger: (held) => {
          trigger = held
          if (held) fire()
        },
        action: () => {
          if (account?.latest.self.trial) return account.act({ kind: 'fire' })
          if (flight.active) return fire()
          if (tools.settingThumper) tools.close()
          else if (hooksDrawn(journey)) {
            if (player.airborne) recover()
            else jump()
          } else if (journey.tool) useTool()
          else fire()
        },
      })
    : undefined
  if (thumbs) {
    el('touchNext').onclick = () => {
      if (account?.latest.self.trial) ring?.toggleGlasses()
      else if (flight.active) switchGuns()
      else nextItem()
    }
    el('touchAlt').onclick = () => {
      if (account?.latest.self.trial) account.act({ kind: 'fire', stab: true })
      else if (flight.active) aiming = !aiming
      else if (journey.equipped && blade(journey.equipped)) fire(true)
      else if (journey.equipped === 'lasgun' || journey.equipped === 'cutter')
        tools.aim(tools.mode !== 'rifle')
      else punch()
    }
    el('touchExit').onclick = () =>
      account?.latest.self.seeker ? account.act({ kind: 'recall' }) : recover()
    el('touchReload').onclick = reload
    el('touchFloat').onclick = () => account?.act({ kind: 'float' })
    el('touchShield').onclick = shield
    el('touchChat').hidden = !account
    el('touchChat').onclick = () => room?.open()
  }
  function showThumbs() {
    if (!thumbs) return
    const available =
      playing &&
      !dead() &&
      !worm.caught &&
      !journal.visible() &&
      !room?.typing() &&
      !ritual.active &&
      !relay.target
    thumbs.visible(available)
    if (!available) return
    // The arena has its own touch controls. Keep just look and movement.
    if (account?.latest.self.trial) {
      thumbs.mode(false, false)
      return
    }
    const ridingNow = !!riding.active
    const seat = flight.active ? flight.localSeat : -1
    const remote = !!account?.latest.self.seeker
    const charging = account?.latest.self.linkReady
    const onFoot = !remote && !flight.active && !ridingNow && !player.free && !player.footing.down
    const flying = remote || seat === 0 || player.floating || player.free
    const item = onFoot && inHand(journey)
    const gun = flight.active ? mountType() : onFoot ? journey.equipped : undefined
    const ranged = isGun(gun)
    const knife = !!gun && blade(gun)
    const scope = gun === 'lasgun' || gun === 'cutter'
    const { button } = thumbs
    const unarmed = onFoot && !item
    thumbs.mode(flying || ridingNow, ranged || unarmed)
    button('touchShield', onFoot && has(journey, 'shield') && 'Shield', journey.shield)
    button('touchFloat', !!account && onFoot && has(journey, 'suspensor') && 'Float', !!player.floating)
    button('touchStep', onFoot && !flying && has(journey, 'step') && 'Sandwalk', sandwalkOn)
    button('touchExit', remote ? 'Recall' : ridingNow ? 'Dismount' : flight.active && 'Exit')
    button('touchJump', ridingNow ? 'Leap' : flying ? 'Up' : seat < 0 && !player.footing.down && 'Jump')
    button(
      'touchLow',
      ridingNow ? 'Dive' : flying ? 'Down' : onFoot && 'Crouch',
      onFoot && !flying ? keys.has('KeyC') : undefined,
    )
    button(
      'touchNext',
      seat === 0
        ? 'Switch'
        : !!item && !tools.settingThumper && canCycle(journey, gear, !!account) && 'Next',
    )
    button('touchReload', ranged && 'Reload')
    button(
      'touchAlt',
      knife
        ? 'Stab'
        : scope || (flight.active && seat !== 4)
          ? 'Aim'
          : onFoot && !!item && tools.handsFree && 'Punch',
      knife ? undefined : aiming || tools.mode === 'rifle',
    )
    button(
      'touchUse',
      unarmed
        ? 'Punch'
        : remote
          ? 'Strike'
          : item === 'seeker'
            ? charging && account && charging > account.latest.time
              ? Math.ceil(charging - account.latest.time) + ' s'
              : 'Launch'
            : knife
              ? 'Slice'
              : ranged
                ? 'Fire'
                : seat === 3
                  ? 'Mark'
                  : seat === 4
                    ? 'Refill'
                    : tools.mode === 'scope'
                      ? 'Lower'
                      : tools.settingThumper
                        ? 'Cancel'
                        : item === 'hooks' && has(journey, 'ride')
                          ? player.airborne
                            ? 'Cast'
                            : 'Leap'
                          : item === 'thumper'
                            ? 'Tune'
                            : item === 'scope'
                              ? 'Look'
                              : item === 'extractor'
                                ? 'Draw'
                                : item === 'beacon'
                                  ? account?.ledger.signals.some((q) => q.id === account.identity.id)
                                    ? 'Cancel'
                                    : 'Signal'
                                  : item === 'burner' && 'Plant',
    )
  }
  addEventListener('keydown', (e) => {
    if (
      !account?.latest.self.trial &&
      room?.key(
        e,
        !journal.visible() &&
          !ritual.active &&
          !relay.target &&
          !panel.open &&
          !gallery.open &&
          !destinations?.open,
      )
    )
      return
    if (!account?.latest.self.trial && !account?.latest.self.seeker && journal.key(e)) return
    if (
      e.code === 'Tab' &&
      playing &&
      !e.altKey &&
      !e.metaKey &&
      !e.ctrlKey &&
      !room?.typing() &&
      !panel.open
    ) {
      e.preventDefault()
      if (!e.repeat) {
        refreshGuide()
        quickControls.scrollTop = 0
        quickControls.hidden = false
      }
      return
    }
    if (
      e.metaKey ||
      e.altKey ||
      e.ctrlKey ||
      gallery.open ||
      panel.open ||
      destinations?.open ||
      e.repeat
    )
      return
    if (e.code === 'KeyM') el('audio').click()
    if (!playing) {
      if (e.code === 'Enter' && document.activeElement === document.body) play()
      return
    }
    if (e.code === 'Escape') {
      pause()
      return
    }
    if (account?.latest.self.seeker) {
      e.preventDefault()
      if (e.code === 'KeyE') account.act({ kind: 'recall' })
      else if (e.code === 'KeyQ') account.act({ kind: 'cycle' })
      else keys.add(e.code)
      return
    }
    if (account?.latest.self.trial) {
      e.preventDefault()
      if (e.code === 'KeyE') account.act({ kind: 'signal' })
      else if (e.code === 'Space') account.act({ kind: 'jump' })
      else if (e.code === 'KeyH') account.act({ kind: 'shield' })
      else if (e.code === 'KeyQ') ring?.toggleGlasses()
      else keys.add(e.code)
      return
    }
    if (ritual.active) {
      e.preventDefault()
      if (e.code === 'KeyE') drink()
      if (e.code === 'KeyR' || e.code === 'Backspace') ritual.leave()
      return
    }
    if (relay.target) return
    if (e.code === 'KeyB' && dream.use()) return
    const faster = e.key === '+' || e.key === '=' || e.code === 'NumpadAdd' || e.code === 'BracketRight'
    const slower = e.key === '-' || e.code === 'NumpadSubtract' || e.code === 'BracketLeft'
    if ((!account || campaign) && (faster || slower || e.code === 'Backslash')) {
      e.preventDefault()
      if (e.code === 'Backslash') gameSpeed.value = '1'
      else
        gameSpeed.selectedIndex = clamp(
          gameSpeed.selectedIndex + (faster ? 1 : -1),
          0,
          gameSpeed.length - 1,
        )
      message('Game speed · ' + gameSpeed.value + '×', 1200)
      return
    }
    if (worm.caught) return
    if (e.code === 'KeyX') return toggleSandwalk()
    if (e.code === 'KeyN' || e.code === 'KeyI') {
      e.preventDefault()
      if (e.code === 'KeyI') journal.inspect(player)
      else journal.notes(player)
      return
    }
    if (defence && defence.state !== 'holding' && e.code === 'KeyR' && !e.repeat) {
      if (defence.state === 'waiting') defence.begin(false)
      else location.reload()
      return
    }
    if (riding.active) {
      if (e.code === 'Space') e.preventDefault()
      if (!e.repeat && (e.code === 'Space' || e.code === 'KeyW')) account?.act({ kind: 'jump' })
      if (e.code === 'KeyE') return recover()
      if (e.code === 'KeyP') capture = true
      keys.add(e.code)
      return
    }
    if (e.code === 'KeyR' && !e.repeat && !player.footing.down) return reload()
    if (account && !player.mounted && !player.footing.down) {
      if (e.code === 'KeyV') return account.act({ kind: 'float' })
      if (e.code === 'Space' && player.floating) {
        e.preventDefault()
        keys.add(e.code)
        return
      }
    }
    if (flight.active) {
      if (e.code === 'Space') e.preventDefault()
      if (e.code === 'KeyE') return recover()
      if (e.code === 'KeyP') capture = true
      if (e.code === 'KeyQ' && flight.localSeat === 0 && !e.repeat) return switchGuns()
      keys.add(e.code)
      return
    }
    if (player.footing.down && /^(Key[QGE]|Enter|NumpadEnter|Space)$/.test(e.code)) {
      e.preventDefault()
      if (!e.repeat && (e.code === 'Space' || e.code === 'KeyE')) recover()
      return
    }
    if (account && e.code === 'KeyF' && !e.repeat) return punch()
    if (e.code === 'KeyQ') return nextItem()
    if (e.code === 'KeyG' && (account || !e.shiftKey)) return dropItem()
    if (tools.key(e.code)) {
      e.preventDefault()
      return
    }
    if (e.code === 'Enter') {
      e.preventDefault()
      const awakened = has(journey, 'memory')
      const person =
        awakened && e.shiftKey
          ? undefined
          : interactions.nearest(player, has(journey, 'voice') ? 21 : 3.25)
      if (person || awakened) journal.talk(person)
      else message('Move closer to speak')
      return
    }
    if (e.code === 'KeyH') return shield()
    if (e.code === 'Space') {
      e.preventDefault()
      if (account) account.act({ kind: 'jump' })
      else if (!player.free && !player.airborne) jumps++
      player.jump()
    }
    if (e.code === 'KeyP') capture = true
    if (e.code === 'KeyE') {
      e.preventDefault()
      return recover()
    }
    if (!account && e.shiftKey && e.code === 'KeyG') {
      stormPreview = stormOrigin(player.z)
      message(`Sandstorm approaching from the west  ·  ${stormLead} seconds`)
    }
    if (!account && e.code === 'KeyB' && !player.free) {
      if (worm.state.charges.length >= maxWorms) message('All worm approaches active')
      else if (!terrain.conditions(player.x, player.z).wormTerritory)
        message('Move onto deep sand to call a worm')
      else message(worm.summon(terrain, player) ? '' : 'No clear path through the sand')
    }
    if (!account && e.code === 'KeyF') {
      release()
      player.toggleFlight()
      message(player.free ? 'Free camera   ·   Space / C   Rise / descend   ·   F   Walk' : 'On foot')
    }
    keys.add(e.code)
  })
  addEventListener('keyup', (e) => {
    if (e.code === 'Tab') quickControls.hidden = true
    keys.delete(e.code)
  })
  function download() {
    canvas.toBlob((blob) => {
      if (!blob) {
        message('Capture unavailable')
        return
      }
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = 'Capture-' + Date.now() + '.png'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 2500)
      message('Screenshot saved', 1400)
    })
  }
  function jump() {
    account?.act({ kind: 'jump' })
    player.jump()
  }
  function prompts() {
    if (!account) flight = closestCraft(fleet, player)
    world.sites.refresh(player.x, player.z, found, gear, world.lockers, journey, zoom() > 1)
    const busy =
      player.free || player.mounted || dead() || player.footing.down || !!account?.latest.self.seeker
    site = busy ? undefined : world.sites.nearby(player)
    const hooks = riding.prompt(worm, player)
    action = busy
      ? undefined
      : (rescueOrLoot() ??
        (account && journey.war
          ? campaignAction(journey.war, player, life.time, journey, account.act)
          : undefined) ??
        (hooks
          ? {
              label: touch ? (player.airborne ? 'Throw hooks' : 'Jump for the flank') : hooks,
              run: jump,
            }
          : flight.nearby(player)
            ? {
                label:
                  flight.count === stations.length
                    ? 'Ornithopter full   ·   7 / 7'
                    : 'Board ornithopter   ·   ' +
                      stations[Math.max(0, flight.crew.indexOf(null))].role +
                      '   ·   ' +
                      flight.count +
                      ' / 7',
                run: recover,
              }
            : interactions.nearby(player)))
    if (!busy && !action && !site && account?.latest.self.share?.length)
      action = { label: 'Share water', run: () => journal.inspect(player) }
    const rise = player.footing.waiting && !dead()
    const ladder = !busy && player.nearLadder()
    collect.hidden = !site && !action && !rise && !ladder
    if (rise && playing) collect.textContent = touch ? 'Get up' : 'Space  ·  Get up'
    else if (ladder && !action && !site && playing)
      collect.textContent = touch ? 'Ladder  ·  Up / down to climb' : 'Ladder  ·  W up  ·  S down'
    else if (action && playing) collect.textContent = (touch ? '' : 'E  ·  ') + action.label
    else if (site && playing) {
      const { item, id } = site
      const { count } = supply(world.lockers, id, !item)
      const packed = (journey.flasks ?? 0) >= maxFlasks
      const label = item
        ? 'Recover ' + labels[item].toLowerCase()
        : packed
          ? gear.thermometer
            ? 'Flasks full'
            : 'Take thermometer'
          : (life.water <= 1 - reserve ? 'Drink' : 'Pack flask') +
            (!gear.thermometer ? ' and take thermometer' : '')
      const stock = item
        ? count > 1
          ? '  ·  ×' + count
          : ''
        : '  ·  ' + count + (count === 1 ? ' flask' : ' flasks')
      collect.textContent =
        (touch || (!item && gear.thermometer && packed) ? '' : 'E  ·  ') + label + stock
    }
  }
  function instruments(dt: number) {
    const visible = visibleGear()
    hud(life, player, visible, range('motion') / 100, journey.flasks)
    storesHud(
      journey,
      player,
      battle.reloading,
      flight.active ? mountType() : undefined,
      flight.active ? flight.fuel : undefined,
    )
    const focus = account?.latest.self.seeker ?? player
    if (account) {
      rescueHud(focus, account.ledger.beacons)
      beaconHud(focus, account.ledger.signals, account.identity.id, account.latest.time)
    }
    if (visible.paracompass) {
      map ??= paracompass(terrain, exploration)
      map.update(
        focus.x,
        focus.z,
        focus.yaw,
        world.sites.flags,
        dt,
        account?.ledger.beacons,
        account?.ledger.signals,
        journey.sights?.map((s) => waypoint(s, focus, journey.war?.lost)),
      )
    } else if (map) el('paracompass').hidden = true
  }
  let blocked = false
  let heard: BeaconSignal[] = []
  function receive(dt: number) {
    if (!account || !shared || !room) return
    const bite = account.latest.self.engulf
    const age = bite ? Math.max(0.001, life.time - bite.at) : 0
    const caught = !!(
      bite &&
      playing &&
      account.online &&
      age < bite.duration + 0.24 &&
      account.latest.worms.some((w) => w.id === bite.worm)
    )
    if (caught !== worm.caught) {
      document.body.classList.toggle('engulfed', caught)
      worm.caught = caught
      if (!caught) blackout.style.opacity = ''
    }
    engulfed = caught ? age : 0
    const incapacitated = room.update(playing, pause, caught)
    if (incapacitated && ritual.active) {
      ritual.hall = undefined
      offering(0)
    }
    for (const note of account.notices.splice(0)) {
      if (note.type === 'vision') dream.receive(note.vision)
      if (note.type === 'chat') room.hear(note.name, note.text)
      if (note.type === 'reply') journal.reply(note.turn, note.response)
      if (note.type === 'note') {
        message(note.text)
        journal.receipt(note.text)
      }
      if (note.type === 'pickup' && playing) audio.pickup(note.water ? 'flask' : 'clasp')
      if (note.type === 'relay') relay.start(note.target)
    }
    const calls = account.ledger.signals
    if (playing && heard !== calls) {
      const incoming = calls.filter(
        (call) => !heard.some((prev) => prev.id === call.id && prev.until === call.until),
      )
      heard = calls
      if (incoming.length) {
        audio.beacon()
        const friends = incoming.filter((q) => q.id !== account.identity.id)
        if (friends.length) message(friends.map((q) => q.name).join(' · ') + '  ·  Beacon received')
      }
    }
    const active =
      playing &&
      !incapacitated &&
      !journal.visible() &&
      !ritual.active &&
      !room.typing() &&
      !relay.target &&
      !blocked
    if (active && trigger && tools.handsFree) fire()
    const { slip, landed, changedMount } = shared.simulate(
      dt,
      keys,
      range('motion') / 100,
      zoom(),
      (x, z, yaw, side, speed) => {
        if (!active) return
        if (player.onStructure) return audio.steel(side, speed, player.climbing)
        const { worm, drum, rock } = terrain.conditions(x, z)
        if (!rock) world.tracks.add(x, z, yaw, side, speed)
        audio.step(side, speed, worm, drum, rock, player.shuffle > 0.5 && !!side && !rock)
      },
      active,
    )
    flight = closestCraft(fleet, player)
    if (slip || changedMount) {
      release()
      tools.close()
    }
    if (landed && playing) audio.tumble(player.footing.side)
    clock += dt
    followSand(0)
    if (!player.mounted && !incapacitated && !blocked) player.follow(...world.works.waves)
    if (!blocked && !relay.target) prompts()
    if (playing) instruments(dt)
  }
  function simulate(dt: number, waiting: boolean, wind: number) {
    if (journal.visible()) return
    const oldX = player.x,
      oldZ = player.z
    let landing = 0
    const sandwalk = has(journey, 'step') && player.canSandwalk(keys)
    if (playing && !waiting && !worm.caught) {
      if (player.mounted) player.arrowLook(dt, keys, zoom())
      if (flight.active) {
        const impact = flight.fly(
          dt,
          player,
          keys,
          battle.world.trace,
          range('motion') * 0.01,
          turbulence(terrain.seed, life.time, flight.ship, stormPreview),
        )
        if (impact >= fatalSpeed) {
          const at = { x: player.x, y: player.y, z: player.z }
          battle.flash('crash', at, at, 4.75)
          journey.defeat = 'crash'
          return pause()
        }
        if (impact >= 10) battle.land(0.12 + 0.047 * (impact - 10), 'crash')
      } else if (!player.mounted) {
        const damage = player.move(
          dt,
          keys,
          (x, z, yaw, side, speed) => {
            if (player.onStructure) return audio.steel(side, speed, player.climbing)
            const { worm, drum, rock } = terrain.conditions(x, z)
            if (!rock) world.tracks.add(x, z, yaw, side, speed)
            if (!side) landing = speed
            audio.step(side, speed, worm, drum, rock, sandwalk && !!side && !rock)
          },
          range('motion') * 0.01,
          life.pace,
          zoom(),
          sandwalk,
          player.floating ? turbulence(terrain.seed, life.time, player, stormPreview) : undefined,
        )
        battle.land(damage, player.floating ? 'crash' : 'fall')
        if (journey.defeat === 'fall' || journey.defeat === 'crash') return pause()
      }
    }
    if (!waiting) {
      world.company.step(playing ? dt : 0, player, battle.world.loot)
      const engage = playing && !worm.caught && !player.free
      if (defence) {
        if (engage) defence.step(dt, player)
        const panel = el('defence')
        const info = defence.status()
        if (panel.textContent !== info) panel.textContent = info
        panel.hidden = false
      }
      flight.patrol(life.time, playing ? dt : 0, player, battle, engage, defence?.air)
      if (!tools.handsFree || player.footing.down || (player.mounted && !flight.active))
        battle.cancelAttack()
      if (engage && trigger && tools.handsFree) fire()
      battle.step(playing ? dt : 0, player, engage && !player.mounted)
      prompts()
      life.sample(
        sky.solar,
        stormSunlight(
          stormAt(terrain.seed, life.time, player.z, stormPreview, player.x),
          player,
          sky.solar,
        ) * (flight.active ? 0.27 : world.exposure(player.x, player.z)),
        player.mounted ? 0 : Math.hypot(player.vx, player.vz),
      )
      if (playing && worm.caught) {
        engulfed += dt
        const charge = worm.state.charges[0]
        if (engulfed >= (charge?.below ? swallowDuration(charge) + 0.24 : 1.45)) pause()
      } else if (playing) {
        if (player.free) life.time += dt
        else {
          exploration.visit(player.x, player.z)
          life.advance(dt, jumps)
          if (drinkStored(journey, life)) {
            audio.pickup('flask')
            message('Drank a flask  ·  ' + flaskCount(journey))
          }
        }
        jumps = 0
        instruments(dt)
        if (life.dead || journey.defeat) pause()
        else {
          const { charges } = worm.state
          const speed = Math.hypot(player.x - oldX, player.z - oldZ) / dt
          const natural = !rescue && !encounter && !swarm && !player.free
          if (natural) {
            world.works.cutting(worm, life.time, dt)
            worm.patrol(terrain, world.company.people.values(), life.time, dt)
          }
          const cutter =
            natural && (charges.length || worm.state.pressure > 0.95)
              ? cuttingSignal(world.works.sounds, player, life.time)
              : undefined
          worm.advance(
            dt,
            terrain,
            player,
            Math.abs(player.y - player.surfaceAt(player.x, player.z)) < 0.45 ? speed : 0,
            landing,
            journey.shield,
            cutter,
            sandwalk,
          )
          riding.step(worm, player, dt, keys)
          if (journey.defeat) {
            pause()
            return
          }
          if (worm.caught) {
            document.body.classList.add('engulfed')
            message('')
          }
        }
      }
    }
    if (playing || !started) {
      world.tracks.fade(dt * wind)
      clock += dt
      windTime += dt * wind
    }
    followSand(playing && !waiting && !dead() ? dt : 0)
    if (playing && !waiting && !dead()) world.works.strike(life.time)
  }
  // Resolve every body against the same two instants, even if diagnostic
  // speed divides one rendered frame into several simulation steps.
  function followSand(dt: number) {
    const before = world.works.waves
    const charges = worm.state.charges
    if (charges.length || before.length) {
      // The strongest nearby shock owns the camera. Keep the simulation
      // order intact and give the killing charge priority through blackout.
      const approaches = worm.caught && !playing ? [] : charges
      const pairs = approaches.map((w, i) => {
        // An online charge already includes the elapsed time since contact.
        const v = wormView(w, terrain, player, !account && i === 0 ? engulfed : 0)
        const bite = account?.latest.self.engulf
        if (bite && i === 0 && v.radial) v.swallowed = clamp(engulfed / bite.duration)
        return [w, v] as const
      })
      if (!worm.caught) pairs.sort(([, a], [, b]) => b.shake - a.shake || a.range / a.r - b.range / b.r)
      views.clear()
      for (const [w, v] of pairs) views.set(w, v)
      world.works.waves = [...views.values()]
    }
    if (account) return
    terrain.scour.update(views, clock, windTime)
    world.company.rideSand(dt, before)
    if (engulfed || (!charges.length && !before.length && !player.footing.down)) return
    const reaction = player.rideSand(dt, before, world.works.waves, riding.bracing(worm, player))
    if (reaction === 'slip') {
      release()
      tools.close()
      collect.hidden = true
    } else if (reaction === 'land') audio.tumble(player.footing.side)
  }
  const dawn = el('daybreak')
  const passageScreen = el('passage')
  let shownDay = 0
  dawn.onanimationend = () => {
    dawn.hidden = true
  }
  function announceDay() {
    // The world clock runs in the lobby. Wait for a visible frame of play
    // before counting the current day as announced.
    if (!playing || dead() || document.hidden || !boot.hidden || blocked || !passageScreen.hidden) {
      dawn.hidden = true
      return
    }
    const day = Math.max(1, dayAtDawn(life.time))
    if (day <= shownDay) return
    shownDay = day
    dawn.querySelector('span')!.textContent = 'Day ' + day
    // A sunrise just after joining still gets its full time on screen.
    if (!dawn.hidden) for (const animation of dawn.getAnimations()) animation.currentTime = 0
    dawn.hidden = false
  }
  let curtainUntil = 0
  let previousHemisphere = player.x < -24000
  let focusYaw = 0,
    focusPitch = 0
  let linked = false
  let ring: ReturnType<typeof arena> | undefined
  function tick(dt: number) {
    if (!has(journey, 'step')) sandwalkOn = false
    if (sandwalkOn && playing) keys.add('KeyX')
    else keys.delete('KeyX')
    if (!quickControls.hidden && (!playing || journal.visible() || room?.typing()))
      quickControls.hidden = true
    if (touch) showThumbs()
    if (!playing) audio.farewell(dead())
    if (journal.visible() || account?.latest.self.trial || ritual.active) dream.hide()
    if (!account && journal.visible()) return audio.pauseScore()
    if (account?.latest.paused) dt = 0
    if (ritual.active) offering(playing || account ? dt : 0)
    if (account?.practice)
      account.advance(playing && (!blocked || !!ring) ? dt * Math.min(8, Number(gameSpeed.value)) : 0)
    // Keep the desert scene resident for the return. Its predicted movement
    // and combat must never run or send another input while in the ring.
    if (!first && account && account.latest.self.trial) {
      namesAbove(false)
      const match = account.latest.self.trial
      if (!ring) {
        dawn.hidden = true
        release()
        tools.close()
        journal.close(false)
        room?.close(false)
        keys.clear()
        player.yaw = match.yaw
        player.pitch = match.pitch
        ring = arena(engine, account.act)
      }
      room?.update(playing, pause)
      if (playing && match.stage !== 'entry') player.arrowLook(dt, keys, ring.zoom)
      if (playing) account.input(buttons(keys), player.yaw, player.pitch, performance.now(), false, true)
      ring.draw(match, dt, player.yaw, player.pitch, range('motion') / 100)
      audio.trial(match)
      if (playing)
        audio.score({
          scene: match.stage === 'dead' ? 'loss' : match.round === 2 ? 'finalist' : 'arena',
        })
      return
    }
    if (ring && account) {
      ring.dispose()
      ring = undefined
      audio.trial()
      keys.clear()
      player.yaw = account.latest.self.yaw
      player.pitch = account.latest.self.pitch
    }
    if (account) {
      receive(dt)
      if (linked !== !!account.latest.self.seeker) {
        linked = !!account.latest.self.seeker
        release()
        keys.clear()
        tools.close()
        if (linked) {
          message('')
          audio.pickup('clasp')
        }
      }
      if (journey.war) dispatch(player, journey, life.time, account, playing && !dead(), !!riding.active)
    }
    const { wind, drift } = weatherAt(terrain.seed, life.time)
    if (account) {
      // Footprints weather in world time, including accelerated travel.
      if (windTime) world.tracks.fade(drift - windTime)
      windTime = drift
    }
    sky = heavens(life.time, life.calendar)
    if (relay.frame(world, player, playing || account ? dt : 0, life.time, clock, windTime, wind, sky)) {
      if (playing) audio.score({ scene: 'atomic', lead: relay.untilImpact })
      return
    }
    const status = world.advance(returning ? 0 : player.x, returning ? 0 : player.z, sky)
    if (returning && status === 'ready') {
      player = new Player(
        terrain,
        collide,
        (p, v, d) => world.works.trace(p, v, d),
        (p) => world.works.ladder(p),
      )
      returning = false
      el('enter').removeAttribute('disabled')
      el('enter').querySelector('span')!.textContent = 'Enter desert'
    }
    const waiting = status === 'waiting' || status === 'error'
    const isSouth = player.x < -24000
    if (account && isSouth !== previousHemisphere) {
      previousHemisphere = isSouth
      passageScreen.querySelector('span')!.textContent = isSouth
        ? 'Beyond the storm'
        : journey.war?.rallyAt
          ? 'The southern host'
          : 'The northern pass'
      passageScreen.querySelector('strong')!.textContent = isSouth
        ? 'The deep south'
        : journey.war?.rallyAt
          ? 'Arrakeen'
          : 'Arrakis'
      passageScreen.hidden = false
      passageScreen.classList.add('veil')
      keys.clear()
      release()
      curtainUntil = performance.now() + 1280
    }
    if (curtainUntil) {
      const now = performance.now()
      if (waiting || Math.abs(terrain.cx - player.x) > 220)
        curtainUntil = Math.max(curtainUntil, now + 160)
      if (now > curtainUntil || status === 'error') {
        passageScreen.classList.remove('veil')
        if (now > curtainUntil + 720 || status === 'error') {
          passageScreen.hidden = true
          curtainUntil = 0
        }
      }
    }
    if (waiting !== blocked) {
      blocked = waiting
      message(
        status === 'error'
          ? 'Terrain worker stopped. Reload to continue.'
          : waiting
            ? 'Loading terrain…'
            : '',
        60000,
      )
    }
    // Share the elapsed time between the crawler, the sky and the worm.
    // Split slow frames into short physics steps so a hitch cannot let
    // the pickup clock race ahead of an approaching mouth.
    const rate = playing && !account ? Number(gameSpeed.value) : 1
    const steps = Math.ceil(rate * Math.max(1, dt / 0.06))
    for (let i = 0; !account && !ritual.active && i < steps; i++) {
      if (i > 0) {
        // Even at maximum diagnostic speed, stop within a single
        // physics step of the guard while the worker catches up.
        if (
          !playing ||
          Math.max(Math.abs(player.x - terrain.cx), Math.abs(player.z - terrain.cz)) >= GUARD
        )
          break
        sky = heavens(life.time, life.calendar)
      }
      simulate((dt * rate) / steps, waiting, wind)
    }
    announceDay()
    const weather = stormAt(terrain.seed, life.time, player.z, stormPreview, player.x)
    const local = stormExposure(weather, player.z, player.x)
    const localWind = mix(wind, 1.65 * local.force, local.wind)
    const gust = gustAt(windTime)
    const wakes = world.works.waves
    if (
      !flight.active &&
      Math.abs(flight.ship.x - terrain.cx) < 940 &&
      Math.abs(flight.ship.z - terrain.cz) < 940
    )
      flight.settle(world.works.floor(flight.ship.x, flight.ship.z))
    const view = wakes[0]
    const present =
      playing &&
      !dead() &&
      !ritual.active &&
      !blocked &&
      !document.hidden &&
      !journal.visible() &&
      !room?.typing() &&
      !relay.target &&
      !tools.settingThumper &&
      passageScreen.hidden === true
    if (localSpice && present) {
      localSpice.visit(life.time, player, battle, world.company.people)
      const bed = terrain.conditions(player.x, player.z)
      const vision = localSpice.breathe(
        life.time,
        dt * rate,
        player,
        bed.rock ? 0 : bed.spice,
        world.works.floor(player.x, player.z),
        {
          wind: local.wind,
          engines: world.works.sounds,
          flight,
          fleet,
          flashes: battle.flashes,
        },
      )
      if (vision) {
        rememberSight(journey, vision.scene, player, terrain)
        dream.receive(vision)
      }
    }
    dream.update(present, account?.latest.self.meal ?? localSpice?.offer, range('motion') === 0)
    if (account) audio.seekers(player, account.latest.self.seeker, account.latest.seekers)
    audio.thump(world.sites.thumpers(views, player), player)
    audio.update(
      dt,
      localWind,
      player,
      gust,
      sky.night,
      life.stress,
      life.critical,
      { wind: local.wind * local.force, rumble: local.rumble * local.force },
      shelter(player.x, player.y, player.z),
    )
    journal.refreshInventory()
    if (
      (!quickControls.hidden || (panel.open && !el('controls').hidden)) &&
      performance.now() >= nextGuideCheck
    )
      refreshGuide()
    tools.update(player.yaw, playing && !dead() && switchable(player) && !room?.typing())
    const camera = world.camera
    const breathing = ((0.008 + 0.009 * player.sprint) * Math.sin(clock * 1.43) * range('motion')) / 100
    camera.position.set(player.x, player.y + player.eye + player.bob + breathing, player.z)
    const footing = player.footing
    const motion = range('motion') / 100
    const lurch = Math.min(1.13, 1.54 - player.pitch) * footing.nod * motion
    camera.rotation.set(
      player.pitch + lurch,
      player.yaw,
      player.roll +
        motion *
          (0.017 * life.critical * Math.sin(clock * 2.8) +
            footing.side * (0.108 * footing.brace + 0.112 * footing.landing)),
    )
    if (riding.active) {
      const bow = views.get(riding.active)?.bow ?? 0
      const facing = Math.cos(player.yaw - Math.atan2(riding.active.dx, riding.active.dz))
      camera.rotation.x = clamp(camera.rotation.x - motion * bow * 0.54 * facing, -1.54, 1.54)
    }
    // Frame the speaker beside the dialogue without changing the player's
    // actual aim on the server. The conversation stays live during combat.
    const person = world.company.focus
    const dx = (person?.x ?? player.x) - player.x,
      dz = (person?.z ?? player.z) - player.z
    const distance = Math.hypot(dx, dz)
    const close = person && distance > 0.24 && distance < 5.1
    const wide = innerWidth >= 800 && innerHeight >= 510
    const lens = close ? clamp(distance * 0.81, 1, 2.49) : zoom()
    camera.fov = mix(camera.fov, lensFov(1.08 + 0.055 * player.sprint, lens), 1 - Math.exp(-dt * 13))
    const turn = close ? Math.atan2(dx, dz) - player.yaw : 0
    const offset =
      close && wide ? Math.atan(0.36 * Math.tan(camera.fov / 2) * engine.getAspectRatio(camera)) : 0
    const raise = close
      ? Math.atan2(camera.position.y - person.y - person.scale * (wide ? 1.41 : 1.34), distance) -
        player.pitch
      : 0
    const follow = 1 - Math.exp(-dt * 13)
    focusYaw = mix(focusYaw, Math.atan2(Math.sin(turn), Math.cos(turn)) + offset, follow)
    focusPitch = mix(focusPitch, raise, follow)
    camera.rotation.y += focusYaw
    camera.rotation.x += focusPitch
    const fallen = dead() && !(playing && worm.caught)
    const gripping = player.climbing && !battle.cooldown && tools.rifleZoom <= 1
    world.animate(
      player,
      clock,
      breathing,
      windTime,
      localWind,
      linked || worm.caught || ritual.active || fallen,
      gripping,
    )
    // WebGL normally trades near-field depth for a stable skyline.
    // Restore close focus in the hall as the spout reaches the lips.
    camera.minZ = ritual.active ? 0.05 : nearPlane
    attendWell(ritual, camera, playing ? dt : 0)
    // Leave the target on the ridge so the pursuit runs even from above.
    if (aerial && encounter && !player.free) {
      const bearing = encounters.overlook.start.yaw
      // Leave room for the full 450 m mouth at the ridge.
      camera.position.x -= Math.sin(bearing) * 305
      camera.position.z -= Math.cos(bearing) * 305
      camera.position.y += 200 - player.footing.height
    } else if (view && !player.free && !player.mounted)
      wormCamera(camera, view, range('motion') / 100, engulfed)
    const { crater, age } = world.works
    const blast =
      street?.step(life.time, journey, player, (f) => audio.weapon(f)) ??
      (crater && shock?.observe(age, crater, player, (f) => audio.weapon(f)))
    if (blast) {
      world.works.age = blast.age
      if (blast.age < 2 && shelter(player.x, player.y, player.z) < 0.85 && !worm.caught) {
        blackout.style.background = '#fff4d6'
        blackout.style.opacity = String(0.77 * Math.exp(-blast.age * 3.41))
      } else if (blackout.style.background) {
        blackout.style.background = ''
        blackout.style.opacity = ''
      }
      if (blast.impact >= 0 && blast.impact < 3 && !dead()) {
        const kick = motion * Math.exp(-blast.impact * 1.79)
        camera.rotation.x += 0.021 * kick * Math.sin(blast.impact * 24)
        camera.rotation.z += 0.009 * kick * Math.sin(blast.impact * 32)
      }
    }
    if (account) dartCamera!(account.latest, player, present, dt)
    if (fallen) {
      const spot = {
        x: player.x,
        y: world.works.floor(player.x, player.z),
        z: player.z,
        yaw: player.yaw,
      }
      const view = aftermath.view(battle.world, spot, engine.getAspectRatio(camera), dt, motion > 0)
      camera.position.set(view.x, view.y, view.z)
      camera.rotation.set(view.pitch, view.yaw, 0)
      camera.fov = view.fov
      world.company.showCasualty(spot, account?.identity.outfit, account?.identity.sex === 'woman')
    } else {
      aftermath.reset()
      world.company.showCasualty()
    }
    world.fields.update(
      battle,
      camera,
      playing ? dt : 0,
      clock,
      range('motion') / 100,
      !linked && !player.free && !player.mounted && !dead(),
    )
    fx.render(
      player,
      clock,
      dt,
      playing &&
        !linked &&
        !ritual.active &&
        !dead() &&
        !player.free &&
        !player.mounted &&
        !player.footing.down &&
        !gripping &&
        tools.handsFree,
      tools.rifleZoom > 1,
    )
    if (account && journey.tool === 'seeker' && !linked && present) {
      const ready = Math.ceil((account.latest.self.linkReady ?? 0) - account.latest.time)
      const armed = el('armed')
      const hint = ready > 0 ? 'Recharging  ' + ready + ' s' : touch ? 'Tap launch' : 'Click to launch'
      armed.textContent = 'Hunter-Seeker   ·   ' + hint
    }
    if (tools.settingThumper) el('dot').hidden = false
    el('mount').classList.toggle('pilot', flight.active)
    if (flight.active) {
      el('dot').hidden = false
      const stats =
        Math.round(flight.above) +
        ' m  ·  ' +
        Math.round(Math.hypot(player.vx, player.vz) * 3.6) +
        ' km/h'
      const call =
        !flight.fuel && !flight.stopped
          ? 'Engine out  ·  '
          : local.wind > 0.55 && !flight.stopped
            ? 'Turbulence  ·  '
            : flight.threat > 0.15
              ? 'Incoming  ·  '
              : flight.stopped && !touch
                ? 'E  ·  Exit  /  '
                : ''
      const outOfView =
        aiming ||
        player.pitch < -0.1 ||
        canvas.clientWidth < 1040 ||
        canvas.clientWidth < 1.47 * canvas.clientHeight
      const text =
        stations[flight.localSeat].role +
        '  ' +
        Math.max(1, flight.count) +
        '/7  ·  ' +
        call +
        (outOfView || flight.localSeat !== 0 ? stats + '  ·  ' : '') +
        aircraftWeapon()
      if (el('mount').textContent !== text) el('mount').textContent = text
    }
    const mark = flight.waypoint
    const guide = el('course')
    guide.hidden = !(mark && flight.active && present && mark.until > life.time)
    if (!guide.hidden && mark) {
      const x = mark.x - player.x,
        z = mark.z - player.z
      const heading = Math.atan2(x, z)
      guide.querySelector('span')!.style.transform = 'rotate(' + (heading - player.yaw) + 'rad)'
      guide.querySelector('b')!.textContent =
        bearingLabel(heading) + '  ·  ' + Math.round(Math.hypot(x, z)) + ' m'
    }
    const hooks = riding.active?.hooks
    if (hooks) {
      const slip = hooks.roll + hooks.speed * 0.34
      const text = hooks.exit
        ? 'Releasing'
        : Math.abs(slip) > 0.59
          ? slip > 0
            ? touch
              ? 'Lean left'
              : 'A   ·   Lean left'
            : touch
              ? 'Lean right'
              : 'D   ·   Lean right'
          : !hooks.secured
            ? touch
              ? 'Balance with the stick'
              : 'A   ·   Balance   ·   D'
            : touch
              ? crosswind(riding.active!) > 0.25
                ? 'Crosswind  ·  Hold Dive to brace'
                : 'Steer with the stick'
              : crosswind(riding.active!) > 0.25
                ? 'Crosswind   ·   A / D  Balance   ·   S  Brace   ·   E  Release'
                : 'A / D  Turn   ·   W  Breach   ·   S  Dive   ·   E  Release'
      if (el('mount').textContent !== text) el('mount').textContent = text
      el('tilt').style.setProperty('--lean', String(clamp(hooks.roll, -1, 1)))
      el('tilt').classList.toggle('slip', Math.abs(hooks.roll) > 0.64)
    }
    el('tilt').hidden = !hooks
    el('mount').hidden = !flight.active && !hooks
    const rider = riding.active
    fx.hold(
      playing &&
        !ritual.active &&
        !dead() &&
        !player.free &&
        !player.footing.down &&
        !battle.punching &&
        !gripping &&
        (!!rider || (!player.mounted && hooksDrawn(journey) && tools.handsFree)),
      life.stillsuit,
      clock,
      rider,
      rider && views.get(rider),
    )
    const eye = camera.position
    const indoor = shelter(eye.x, eye.y, eye.z)
    if (playing)
      audio.score(
        {
          player,
          time: life.time,
          rate: account?.practice ? Number(gameSpeed.value) : rate,
          water: life.water,
          night: sky.night,
          indoor,
          spice: terrain.conditions(player.x, player.z).spice,
          // The stationary southern storm belt has no arrival deadline.
          front: weather.height > 900 ? undefined : weather.front,
          rumble: local.rumble,
          riding: !!hooks,
          flight,
          battle,
          war: journey.war,
          charges: worm.state.charges,
          ritual,
        },
        journal.visible() || room?.typing(),
      )
    audio.settlement(world.company.people.values(), camera, indoor, sky.night)
    audio.campaign(journey, camera, life.time, player, hooks?.heave ?? 0)
    audio.wings(flight, camera, fleet)
    audio.engines(world.works.sounds, camera)
    audio.rigging(world.works.cables, camera, localWind, gust)
    audio.quake(views, worm.state.pressure, engulfed, camera)
    world.tracks.setWake(wakes, camera.position)
    if (playing && worm.caught)
      blackout.style.opacity = String(
        view?.radial ? clamp((view.swallowed - 0.77) / 0.22) : clamp((engulfed - 0.38) / 0.68),
      )
    world.worms.update(views, camera, engine.getAspectRatio(camera))
    world.render(
      windTime,
      wind,
      gust,
      life.time,
      clamp((life.air - 22) / (PEAK_AIR - 22)) + 0.4 * life.stress,
      weather,
      false,
      dimFlash.checked,
    )
    const travel = el('travelRate')
    const travelSpeed = account?.latest.travelRate ?? 1
    travel.hidden = !present || travelSpeed < 1.05 || capture
    if (!travel.hidden) {
      const label = 'TRAVEL  ' + travelSpeed.toFixed(1) + '×'
      if (travel.textContent !== label) travel.textContent = label
    }
    namesAbove(present && el('prescience').hidden && !capture, local.wind)
    if (capture) {
      capture = false
      engine.onEndFrameObservable.addOnce(download)
    }
  }
  let idle = 0
  engine.runRenderLoop(() => {
    const delta = engine.getDeltaTime() / 1000
    // Resize before drawing. Resizing the back buffer between scene.render()
    // and WebGPU's end-of-frame submit destroys the frame being submitted.
    if (playing && res.value === '0' && !document.hidden && delta > 0 && delta < 1) {
      measure += delta
      frames++
      if (measure >= 1.2) {
        const fps = frames / measure
        const prev = autoHeight
        if (fps < 52) {
          autoHeight = Math.max(
            limits.min,
            Math.round(
              Math.min(engine.getRenderHeight(), autoHeight) * Math.max(0.65, Math.sqrt(fps / 60)),
            ),
          )
          margin = 0
        } else if (fps <= 58) margin = 0
        else if (++margin >= 5 && autoHeight < Math.min(limits.max, innerHeight * devicePixelRatio)) {
          autoHeight = Math.min(limits.max, Math.round(autoHeight * 1.08))
          margin = 0
        }
        if (prev !== autoHeight) resize()
        frames = measure = 0
      }
    }
    // Keep the animated menu light on battery. Bypass the idle cap for
    // live tuning and profiling. The host keeps running in menus.
    const background = document.hidden || !document.hasFocus()
    if (!playing && !first && (background || (stats.hidden && !panel.open))) {
      idle += delta
      if (idle < (background ? 1 / 12 : 0.031)) return
      tick(Math.min(idle, background ? 0.12 : 0.06))
      idle = 0
      return
    }
    // Bound catch-up work after a suspended tab or a shader compile.
    tick(clamp(delta, 0.001, 0.24))
    if (first && world.scene.isReady()) {
      first = false
      menu.hidden = false
      if (hudDemo) openGallery(sky.sunUp)
      boot.classList.add('loaded')
      setTimeout(() => (boot.hidden = true), 560)
    }
    elapsed += delta
    count++
    if (elapsed >= 0.55) {
      stats.textContent = [
        engine.isWebGPU ? 'WebGPU' : 'WebGL 2',
        engine.getRenderWidth() + ' × ' + engine.getRenderHeight(),
        Math.round(count / elapsed) + ' fps',
        ((1000 * elapsed) / count).toFixed(1) + ' ms',
        ...(diagnostics
          ? [
              Math.round(player.x) + ', ' + Math.round(player.z) + ' m',
              describeSand(),
              describeWorm(),
              world.stats(),
              timeLabel(life.time) + ' · ' + gameSpeed.value + '×',
              temperature(life.air),
              'Sun ' + Math.round(life.sunlight * 100) + '%',
              'Water ' +
                (life.water * 100).toFixed(1) +
                '% (−' +
                (life.rate * 6000).toFixed(2) +
                '%/min)',
              'Moons ' +
                Math.round(sky.first.phase * 100) +
                '% / ' +
                Math.round(sky.second.phase * 100) +
                '%',
            ]
          : []),
      ].join('   ·   ')
      count = elapsed = 0
    }
  })
}
main().catch((error) => {
  console.error(error)
  boot.innerHTML =
    '<span>Could not start the desert.</span><a style="color:inherit" href="?webgl">Try WebGL 2</a>'
})
