import { coordinates, DAY, heavens, PEAK_AIR, Survival, timeLabel } from './cycle.ts'
import { wormCamera } from './wormRenderer.ts'
import {
  Worm,
  wormView,
  encounters,
  maxWorms,
  type Encounter,
  type Charge,
  type WormView,
} from './worm.ts'
import { session } from './session.ts'
import { equipment, labels, reserve, type Site } from './sites.ts'
import { Exploration } from './exploration.ts'
import { paracompass } from './paracompass.ts'
import { fieldTools, lensFov } from './fieldTools.ts'
import { stormAt, stormExposure, stormSpeed, stormLead } from './storm.ts'
import {
  applyHud,
  gallery,
  hud,
  hudFields,
  openGallery,
  refreshHudSettings,
  temperature,
} from './hud.ts'
import { clamp, mix } from './terrain.ts'
import { createEngine, createWorld } from './world.ts'
import { renderSize, MAX_HEIGHT } from './resolution.ts'
import { Player } from './player.ts'
import { Soundscape, gustAt } from './sound.ts'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const canvas = el<HTMLCanvasElement>('world')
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
// Keep the original storage slots stable when the visible controls move.
const pref = [
  ...['res', 'sun', 'wind', 'volume', 'look', 'motion', 'perf', 'steps'].map((id) =>
    el<HTMLInputElement | HTMLSelectElement>(id),
  ),
  ...hudFields,
]
let timer: number
function message(text: string, ms = 3100) {
  clearTimeout(timer)
  hint.textContent = text
  hint.classList.toggle('show', !!text)
  timer = window.setTimeout(() => hint.classList.remove('show'), ms)
}

async function main() {
  const engine = await createEngine(canvas)
  const params = new URLSearchParams(location.search)
  let diagnostics = params.has('stream')
  const hudDemo = params.has('hud')
  const preview = slider('previewInstruments')
  preview.checked = params.has('instruments')
  const testLink =
    preview.checked || hudDemo || params.has('seed') || params.has('region') || params.has('storm')
  let account =
    diagnostics || testLink
      ? undefined
      : await session().catch((error) => {
          console.error(error)
          return null
        })
  if (account === null) {
    boot.innerHTML =
      '<span>Save server unavailable</span><a style="color:inherit" href="">Reconnect</a><a style="color:inherit" href="?seed=7109">Explore without saving</a>'
    return
  }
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
  const visibleGear = () => (!account && preview.checked ? allGear : gear)
  const life = new Survival()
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
  const initial = heavens(life.time, life.calendar)
  el('coordinates').hidden = true
  // Field visits use real world coordinates. Return to start always brings
  // you back to the original ridge, with the same seed.
  const region = params.get('region') ?? ''
  let encounter = Object.hasOwn(encounters, region) ? (region as Encounter) : undefined
  const visits = new Map([
    ['spice', { x: -173, z: 347, yaw: -0.32, pitch: 0.092 }],
    ['flats', { x: 275, z: -226, yaw: -0.88, pitch: 0.11 }],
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
  const world = await createWorld(engine, Number.isSafeInteger(seed) ? seed : 7109, initial, start)
  const { terrain } = world
  let returning = false
  let player = new Player(terrain)
  if (start) {
    const { x, z, yaw, pitch } = start
    Object.assign(player, { x, z, yaw, pitch: aerial ? 0.35 : pitch, y: terrain.sample(x, z) })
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
  let worm = new Worm(terrain.seed, savedRun?.worm)
  const views = new Map<Charge, WormView>()
  const stormOrigin = (z: number) => z + stormSpeed * (life.time + stormLead)
  let stormPreview = params.has('storm') ? stormOrigin(0) : undefined
  worm.caught = !!savedRun?.swallowed
  const dead = () => life.dead || worm.caught
  let engulfed = 0
  const blackout = el('blackout')
  let sky = initial
  let checkpoint = life.time
  let jumps = 0
  let site: Site | undefined
  let map: ReturnType<typeof paracompass> | undefined
  const collect = el('collect')
  const touch = matchMedia('(pointer:coarse)').matches
  const tools = fieldTools(touch, visibleGear, (diameter) => {
    if (!playing || dead() || !visibleGear().thumper) return
    const error = worm.plant(terrain, player, diameter)
    if (error) {
      message(error, 2200)
      return
    }
    tools.close()
    saveRun()
    message('Thumper planted  ·  Clear the area')
  })
  addEventListener(
    'wheel',
    (event) => {
      if (!playing || dead() || event.ctrlKey || event.metaKey || !event.deltaY) return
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
  function saveRun() {
    const active = account
    if (!active) return
    checkpoint = life.time
    void active.save(player, life, worm).then(() => {
      el('saveAlert').hidden = !active.failed
    })
  }
  function recover() {
    if (!playing || dead() || player.free || !site || found.includes(site.id)) return
    const { id, item } = site
    const first = !gear.thermometer
    found.push(id)
    if (item) gear[item] = true
    else {
      gear.thermometer = true
      life.water = Math.min(1, life.water + reserve)
    }
    site = undefined
    collect.hidden = true
    saveRun()
    if (!item) message(first ? 'Water recovered  ·  Thermometer found' : 'Water recovered')
    else if (item === 'scope' && !touch) message('Field scope  ·  Q to look  ·  Scroll to zoom')
    else if (item === 'thumper' && !touch) message('Thumper  ·  T to set on deep sand')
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
        ' m to thumper · Ø ' +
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
    started = Boolean(savedRun?.seq),
    dragging = false,
    touching = false
  let clock = 0,
    windTime = 0,
    capture = false
  let autoHeight = MAX_HEIGHT,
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
    document.body.classList.add('ended')
    if (worm.caught) blackout.style.opacity = '1'
    el('paused').hidden = false
    el('paused').textContent = worm.caught ? 'Swallowed by a sandworm' : 'Lost to thirst'
    el('coordinates').hidden = true
    el('enter').querySelector('span')!.textContent = 'New run'
  }
  if (dead()) ended()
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
  addEventListener('resize', resize)
  const defaults = pref.map((field) => field.value)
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
    el('audio').classList.toggle('alternate', !volume)
    el('audio').ariaLabel = el('audio').title = volume ? 'Mute sound' : 'Enable sound'
    stats.hidden = !diagnostics && !slider('perf').checked
  }
  // A shared resolution link previews a preset without overwriting the
  // player's saved choice when they edit a different setting.
  let preferredSize = res.value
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
  // Merge each control with the latest saved values. Another tab can
  // have changed the wind since this tab last loaded its settings.
  function save(...changed: typeof pref) {
    try {
      const saved = changed.length ? readPreferences() : []
      pref.forEach((input, i) => {
        if (input.id === 'sun' || (changed.length && !changed.includes(input))) return
        saved[i] =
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
  try {
    const saved = readPreferences()
    pref.forEach((field, i) => {
      if (field.id === 'sun') return
      if (typeof saved[i] === 'string' && field.type !== 'checkbox') field.value = saved[i]
      if (field.type === 'checkbox') slider(field.id).checked = saved[i] === true
    })
  } catch {
    /* use defaults */
  }
  preferredSize = res.value || '0'
  const preset = params.get('res')
  if (preset && Array.from(res.options).some((option) => option.value === preset)) res.value = preset
  function selectSize() {
    preferredSize = res.value
    if (params.has('res')) {
      const url = new URL(location.href)
      url.searchParams.delete('res')
      history.replaceState(history.state, '', url)
    }
    resize()
  }
  for (const input of pref)
    input.oninput = () => {
      if (input.id === 'sun') {
        if (!account) life.time = Math.floor(life.time / DAY) * DAY + (range('sun') * DAY) / 1440
        dial()
        return
      }
      if (input === res) selectSize()
      if (input.id === 'volume' || input.id === 'wind') audio.start()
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
      if (control.id !== 'sun') save(control)
    }
    control.onpointerup = commit
    control.onpointercancel = commit
    control.onlostpointercapture = commit
    return () => pointer !== null
  }
  const gameSpeed = el<HTMLSelectElement>('gameSpeed')
  gameSpeed.value = '1'
  captureRange(slider('sun'))
  const windDragging = captureRange(slider('wind'))
  el('defaults').onclick = () => {
    pref.forEach((field, i) => (field.value = defaults[i]))
    gameSpeed.value = '1'
    slider('perf').checked = false
    refresh()
    selectSize()
    save()
  }
  refresh()
  resize()
  function syncEnvironment() {
    try {
      const saved = readPreferences()
      for (const control of [...hudFields, slider('wind')]) {
        if (control.id === 'wind' && windDragging()) continue
        const value = saved[pref.indexOf(control)]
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
    document.body.classList.toggle('testing', !account)
    el('timeControl').hidden = el('spawn').hidden = !!account
    el('diagnosticLabel').textContent = diagnostics ? 'Disable diagnostics' : 'Enable diagnostics'
    el('diagnosticNote').textContent =
      diagnostics && !testLink ? 'Return to saved run' : 'Unsaved test mode'
    stats.textContent = ''
    stats.hidden = !diagnostics && !slider('perf').checked
  }
  showDiagnosticsMode()
  el('diagnostics').onclick = () => {
    const url = new URL(location.href)
    if (diagnostics) url.searchParams.delete('stream')
    else url.searchParams.set('stream', '')

    // Never reconnect a modified test world to a live save. Re-enter through
    // the server checkpoint. Other test links can toggle the overlay in place.
    if ((diagnostics && !testLink) || (account && dead())) {
      location.replace(url.href)
      return
    }
    // Pause already checkpointed this position. Detach before enabling flight,
    // time changes or pickups, leaving the current scene intact for inspection.
    account = undefined
    diagnostics = !diagnostics
    history.replaceState(history.state, '', url)
    showDiagnosticsMode()
  }
  function openTab(settings: boolean) {
    el('settings').hidden = !settings
    el('controls').hidden = settings
    el('panelTitle').textContent = settings ? 'Settings' : 'Controls'
    panel.showModal()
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
    el('coordinates').hidden = true
    returning = true
    el('enter').setAttribute('disabled', '')
    started = false
    encounter = undefined
    swarm = undefined
    worm = new Worm(terrain.seed)
    world.tracks.clear()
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
  if (!document.fullscreenEnabled) el('fullscreen').hidden = true
  el('fullscreen').onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }
  document.onfullscreenchange = () => {
    el('fullscreen').classList.toggle('alternate', !!document.fullscreenElement)
    el('fullscreen').ariaLabel = el('fullscreen').title = document.fullscreenElement
      ? 'Exit fullscreen'
      : 'Fullscreen'
  }
  function pause() {
    if (!playing) return
    playing = false
    tools.close()
    if (document.pointerLockElement) document.exitPointerLock()
    document.body.classList.remove('play')
    menu.hidden = false
    touchMenu.hidden = true
    el('paused').hidden = false
    el('enter').querySelector('span')!.textContent = 'Resume'
    el('coordinates').hidden = false
    el('coordinates').textContent = coordinates(player.x, player.z)
    dial()
    // A strike commits death immediately. The server rejects writes
    // to a retired run, including a second checkpoint from this pause.
    if (!worm.caught) saveRun()
    if (dead()) ended()
    keys.clear()
    dragging = false
    touching = false
    message('')
    audio.pause()
  }
  function lock() {
    if (!canvas.requestPointerLock) return
    try {
      canvas.requestPointerLock()?.catch(() => {})
    } catch {
      message('Drag to look around  ·  Esc to pause')
    }
  }
  function play() {
    if (returning || playing || gallery.open || panel.open || first) return
    if (dead()) {
      if (!account) {
        const next = new URL(location.href)
        next.searchParams.delete('water')
        location.href = next.href
        return
      }
      const enter = el<HTMLButtonElement>('enter')
      enter.disabled = true
      if (account.failed) saveRun()
      void account
        .restart()
        .then(() => location.reload())
        .catch(() => {
          enter.disabled = false
          el('saveAlert').hidden = false
        })
      return
    }
    if (!touch) lock()
    audio.start()
    playing = true
    menu.hidden = true
    touchMenu.hidden = !touch
    document.body.classList.add('play')
    if (!started && swarm) {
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
          { x: swarm.x + offset, z: swarm.z, yaw, free: false, airborne: false },
          diameter,
        )
      }
    } else if (!started && encounter) worm.summon(terrain, player, encounter)
    else if (!started)
      message(
        touch
          ? 'Drag left to move  ·  Swipe right to look'
          : 'WASD   Move     ·     Mouse   Look     ·     Shift   Sprint     ·     C   Crouch     ·     Esc   Pause',
        5800,
      )
    started = true
  }
  el('enter').onclick = play
  touchMenu.onclick = pause
  document.onpointerlockchange = () => {
    if (!document.pointerLockElement && playing) pause()
  }
  document.onpointerlockerror = () => {
    if (playing) message('Drag to look around  ·  Esc to pause')
  }
  addEventListener('pagehide', pause)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  })
  window.onblur = () => {
    pause()
    audio.pause()
  }
  const look = (dx: number, dy: number) => {
    if (!worm.caught) player.look(dx, dy, (range('look') * 0.000022) / tools.zoom)
  }
  canvas.onmousedown = () => {
    if (playing && !document.pointerLockElement) {
      dragging = true
      lock()
    }
  }
  window.onmouseup = () => (dragging = false)
  window.onmousemove = (e) => {
    if (playing && (document.pointerLockElement || dragging)) look(e.movementX, e.movementY)
  }
  let left = -1,
    tx = 0,
    ty = 0,
    rx = 0,
    ry = 0
  canvas.ontouchstart = (e) => {
    e.preventDefault()
    for (const pt of e.changedTouches) {
      if (pt.clientX < innerWidth * 0.46) {
        left = pt.identifier
        tx = pt.clientX
        ty = pt.clientY
        touching = true
      } else {
        rx = pt.clientX
        ry = pt.clientY
      }
    }
  }
  canvas.ontouchmove = (e) => {
    e.preventDefault()
    for (const pt of e.changedTouches) {
      if (touching && pt.identifier === left) {
        const x = pt.clientX - tx,
          y = pt.clientY - ty
        keys.clear()
        if (Math.abs(x) > 18) keys.add(x > 0 ? 'KeyD' : 'KeyA')
        if (Math.abs(y) > 13) keys.add(y > 0 ? 'KeyS' : 'KeyW')
        if (y < -70) keys.add('ShiftLeft')
      } else {
        look((pt.clientX - rx) * 2.2, (pt.clientY - ry) * 2.2)
        rx = pt.clientX
        ry = pt.clientY
      }
    }
  }
  canvas.ontouchend = canvas.ontouchcancel = (e: TouchEvent) => {
    for (const pt of e.changedTouches)
      if (pt.identifier === left) {
        touching = false
        keys.clear()
      }
  }
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.altKey || e.ctrlKey || gallery.open || panel.open || e.repeat) return
    if (e.code === 'KeyM') el('audio').click()
    if (!playing) {
      if (e.code === 'Enter' && document.activeElement === document.body) play()
      return
    }
    if (e.code === 'Escape') {
      pause()
      return
    }
    const faster = e.key === '+' || e.key === '=' || e.code === 'NumpadAdd' || e.code === 'BracketRight'
    const slower = e.key === '-' || e.code === 'NumpadSubtract' || e.code === 'BracketLeft'
    if (!account && (faster || slower || e.code === 'Backslash')) {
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
    if (tools.key(e.code)) {
      if (e.code === 'KeyQ' || e.code === 'KeyT') message('')
      e.preventDefault()
      return
    }
    if (e.code === 'KeyT') message('Find a thumper at a red flag with two stripes')
    if (e.code === 'KeyQ') message('Find a field scope at a white flag with two stripes')
    if (e.code === 'Space') {
      e.preventDefault()
      if (!player.free && !player.airborne) jumps++
      player.jump()
    }
    if (e.code === 'KeyP') capture = true
    if (e.code === 'KeyE') recover()
    if (!account && e.code === 'KeyG') {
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
      player.toggleFlight()
      message(player.free ? 'Free camera   ·   Space / C   Rise / descend   ·   F   Walk' : 'On foot')
    }
    keys.add(e.code)
  })
  addEventListener('keyup', (e) => keys.delete(e.code))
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
  let blocked = false
  function simulate(dt: number, activeTime: number, waiting: boolean, wind: number) {
    const oldX = player.x,
      oldZ = player.z
    let landing = 0
    if (playing && !waiting && !worm.caught) {
      player.move(
        dt,
        keys,
        (x, z, yaw, side, speed) => {
          world.tracks.add(x, z, yaw, side, speed)
          const { worm, drum } = terrain.conditions(x, z)
          if (!side) landing = speed
          audio.step(side, speed, worm, drum)
        },
        range('motion') * 0.01,
        life.pace,
        tools.zoom,
      )
    }
    if (!waiting) {
      world.sites.refresh(player.x, player.z, found, gear, tools.zoom > 1)
      site = player.free || worm.caught ? undefined : world.sites.nearby(player)
      collect.hidden = !site
      if (site && playing)
        collect.textContent =
          (touch ? '' : 'E  ·  ') +
          'Recover ' +
          (site.item
            ? labels[site.item].toLowerCase()
            : gear.thermometer
              ? 'water'
              : 'water & thermometer')
      life.sample(sky.solar, world.exposure(player.x, player.z), Math.hypot(player.vx, player.vz))
      if (playing && worm.caught) {
        engulfed += dt
        if (engulfed >= (worm.state.charges[0]?.below ? 2.75 : 1.45)) pause()
      } else if (playing) {
        if (player.free) life.time += activeTime
        else {
          exploration.visit(player.x, player.z)
          life.advance(activeTime, jumps)
        }
        jumps = 0
        const visible = visibleGear()
        hud(life, player, visible, range('motion') / 100)
        if (visible.paracompass) {
          map ??= paracompass(terrain, exploration)
          map.update(player.x, player.z, player.yaw, world.sites.flags, dt)
        } else if (map) el('paracompass').hidden = true
        if (life.dead) pause()
        else {
          const { charges, count } = worm.state
          const previous = charges.length
          const locked = charges.reduce((n, w) => n + Number(w.locked), 0)
          const speed = Math.hypot(player.x - oldX, player.z - oldZ) / dt
          worm.advance(dt, terrain, player, speed, landing)
          if (worm.caught) {
            document.body.classList.add('engulfed')
            message('')
          }
          if (
            worm.caught ||
            count !== worm.state.count ||
            previous !== charges.length ||
            locked !== charges.reduce((n, w) => n + Number(w.locked), 0) ||
            life.time - checkpoint >= 5
          )
            saveRun()
        }
      }
    }
    if (playing || !started) {
      world.tracks.fade(dt, wind)
      clock += dt
      windTime += dt * wind
    }
  }
  function tick(dt: number, activeTime: number) {
    sky = heavens(life.time, life.calendar)
    const status = world.advance(returning ? 0 : player.x, returning ? 0 : player.z, sky)
    if (returning && status === 'ready') {
      player = new Player(terrain)
      returning = false
      el('enter').removeAttribute('disabled')
      el('enter').querySelector('span')!.textContent = 'Enter desert'
    }
    const waiting = status === 'waiting' || status === 'error'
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
    const wind = range('wind') * 0.01
    // Keep physics steps bounded while drawing only once per real frame.
    const rate = playing && !account ? Number(gameSpeed.value) : 1
    const steps = Math.ceil(rate)
    for (let i = 0; i < steps; i++) {
      if (i > 0 && !playing) break
      if (i > 0) sky = heavens(life.time, life.calendar)
      simulate((dt * rate) / steps, (activeTime * rate) / steps, waiting, wind)
    }
    const weather = stormAt(terrain.seed, life.time, player.z, stormPreview)
    const local = stormExposure(weather, player.z)
    const localWind = mix(wind, 1.65, local.wind)
    const gust = gustAt(clock)
    // The strongest nearby shock owns the camera. Keep the simulation
    // order intact and give the killing charge priority through blackout.
    const approaches = worm.caught && !playing ? [] : worm.state.charges
    const pairs = approaches.map(
      (w, i) => [w, wormView(w, terrain, player, i === 0 ? engulfed : 0)] as const,
    )
    if (!worm.caught) pairs.sort(([, a], [, b]) => b.shake - a.shake || a.range / a.r - b.range / b.r)
    views.clear()
    for (const [w, v] of pairs) views.set(w, v)
    const wakes = [...views.values()]
    const view = wakes[0]
    if (!engulfed) player.follow(...wakes)
    world.worms.update(views)
    audio.thump(world.sites.thumpers(views, player), player)
    audio.update(dt, localWind, player, gust, sky.night, life.stress, life.critical, local)
    tools.update(player.yaw, playing && !dead())
    const camera = world.camera
    const breathing = ((0.008 + 0.009 * player.sprint) * Math.sin(clock * 1.43) * range('motion')) / 100
    camera.position.set(player.x, player.y + player.eye + player.bob + breathing, player.z)
    camera.rotation.set(
      player.pitch,
      player.yaw,
      player.roll + (0.017 * life.critical * Math.sin(clock * 2.8) * range('motion')) / 100,
    )
    camera.fov = mix(
      camera.fov,
      lensFov(1.08 + 0.055 * player.sprint, tools.zoom),
      1 - Math.exp(-dt * 19),
    )
    world.animate(player, clock, breathing, windTime, localWind, worm.caught)
    // Leave the target on the ridge so the pursuit runs even from above.
    if (aerial && encounter && !player.free) {
      const bearing = encounters.overlook.start.yaw
      // Leave room for the full 450 m mouth at the ridge.
      camera.position.x -= Math.sin(bearing) * 305
      camera.position.z -= Math.cos(bearing) * 305
      camera.position.y += 200 - player.footing.height
    } else if (view && !player.free) wormCamera(camera, view, range('motion') / 100, engulfed)
    audio.quake(views, worm.state.pressure, engulfed, camera)
    world.tracks.setWake(wakes, camera.position)
    if (playing && worm.caught)
      blackout.style.opacity = String(clamp((engulfed - (approaches[0]?.below ? 1.56 : 0.38)) / 0.68))
    world.render(
      windTime,
      wind,
      gust,
      life.time,
      clamp((life.air - 22) / (PEAK_AIR - 22)) + 0.4 * life.stress,
      weather,
    )
    if (capture) {
      capture = false
      engine.onEndFrameObservable.addOnce(download)
    }
  }
  let idle = 0
  engine.runRenderLoop(() => {
    const delta = engine.getDeltaTime() / 1000
    // Keep the animated menu light on battery. Bypass the idle cap for
    // live tuning and profiling, and freeze the landscape when paused.
    if (!playing && !first && stats.hidden && !panel.open) {
      idle += delta
      if (idle < 0.031) return
      tick(Math.min(idle, 0.06), 0)
      idle = 0
      return
    }
    tick(clamp(delta, 0.001, 0.06), clamp(delta, 0, 1))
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
    if (playing && res.value === '0' && delta > 0 && delta < 0.15) {
      measure += delta
      frames++
      if (measure > 2) {
        const fps = frames / measure
        const prev = autoHeight
        if (fps < 52) {
          autoHeight = Math.max(720, Math.round(Math.min(engine.getRenderHeight(), autoHeight) * 0.85))
          margin = 0
        } else if (fps > 58 && ++margin >= 3) {
          autoHeight = Math.min(MAX_HEIGHT, Math.round(autoHeight * 1.08))
          margin = 0
        }
        if (prev !== autoHeight) resize()
        frames = measure = 0
      }
    }
  })
}
main().catch((error) => {
  console.error(error)
  boot.innerHTML =
    '<span>Could not start the desert.</span><a style="color:inherit" href="?webgl">Try WebGL 2</a>'
})
