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
const pref = ['res', 'sun', 'wind', 'volume', 'look', 'motion', 'perf', 'steps'].map((id) =>
  el<HTMLInputElement | HTMLSelectElement>(id),
)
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
  const seed = Number(params.get('seed') ?? 7109)
  // Field visits use real world coordinates. Return to start always brings
  // you back to the original ridge, with the same seed.
  const visits = new Map([
    ['spice', { x: -173, z: 347, yaw: -0.32, pitch: 0.092 }],
    ['flats', { x: 275, z: -226, yaw: -0.88, pitch: 0.11 }],
    ['worm', { x: 3152, z: -84, yaw: -0.205, pitch: 0.105 }],
  ])
  const visit = visits.get(params.get('region') ?? '')
  const world = await createWorld(engine, Number.isSafeInteger(seed) ? seed : 7109, visit)
  const { terrain } = world
  const diagnostics = params.has('stream')
  let returning = false
  let player = new Player(terrain)
  if (visit) Object.assign(player, visit, { y: terrain.sample(visit.x, visit.z) })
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
  let targetSun = 10,
    lastSun = -1,
    unmuted = 68
  const touch = matchMedia('(pointer:coarse)').matches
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
    for (const input of pref) {
      if (input.type === 'range')
        input.nextElementSibling!.textContent = input.value + (input.id === 'sun' ? '°' : '%')
    }
    targetSun = range('sun')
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
  // have changed the sun since this tab last loaded its settings.
  function save(changed?: (typeof pref)[number]) {
    try {
      const saved = changed ? readPreferences() : []
      pref.forEach((input, i) => {
        if (changed && changed !== input) return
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
      save(control)
    }
    control.onpointerup = commit
    control.onpointercancel = commit
    control.onlostpointercapture = commit
    return () => pointer !== null
  }
  const environment = ['sun', 'wind'].map((id) => {
    const control = slider(id)
    return { control, dragging: captureRange(control) }
  })
  el('defaults').onclick = () => {
    pref.forEach((field, i) => (field.value = defaults[i]))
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
      for (const { control, dragging } of environment) {
        const value = saved[pref.indexOf(control)]
        if (!dragging() && typeof value === 'string' && value !== control.value) {
          control.value = value
          refresh()
        }
      }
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
  function openTab(settings: boolean) {
    el('settings').hidden = !settings
    el('controls').hidden = settings
    el('panelTitle').textContent = settings ? 'Settings' : 'Controls'
    panel.showModal()
  }
  el('tune').onclick = () => openTab(true)
  el('help').onclick = () => openTab(false)
  el('back').onclick = el('close').onclick = () => panel.close()
  panel.onclick = (e) => {
    if (e.target === panel && !(e.target as HTMLElement).matches(':hover')) panel.close()
  }
  el('spawn').onclick = () => {
    returning = true
    el('enter').setAttribute('disabled', '')
    started = false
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
    if (document.pointerLockElement) document.exitPointerLock()
    document.body.classList.remove('play')
    menu.hidden = false
    touchMenu.hidden = true
    el('paused').hidden = false
    el('enter').querySelector('span')!.textContent = 'Resume'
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
    if (returning || playing || panel.open || first) return
    if (!touch) lock()
    audio.start()
    playing = true
    menu.hidden = true
    touchMenu.hidden = !touch
    document.body.classList.add('play')
    if (!started)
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
  window.onblur = () => {
    pause()
    audio.pause()
  }
  const look = (dx: number, dy: number) => player.look(dx, dy, range('look') * 0.000022)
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
    if (e.metaKey || e.altKey || e.ctrlKey || panel.open || e.repeat) return
    if (e.code === 'KeyM') el('audio').click()
    if (!playing) {
      if (e.code === 'Enter' && document.activeElement === document.body) play()
      return
    }
    if (e.code === 'Escape') {
      pause()
      return
    }
    if (e.code === 'Space') {
      e.preventDefault()
      player.jump()
    }
    if (e.code === 'KeyP') capture = true
    if (e.code === 'KeyF') {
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
  function tick(dt: number) {
    const status = world.advance(returning ? 0 : player.x, returning ? 0 : player.z)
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
    if (playing && !waiting) {
      player.move(
        dt,
        keys,
        (x, z, yaw, side, speed) => {
          world.tracks.add(x, z, yaw, side, speed)
          const { worm, drum } = terrain.conditions(x, z)
          audio.step(side, speed, worm, drum)
        },
        range('motion') * 0.01,
      )
    }
    const wind = range('wind') * 0.01
    if (playing || !started) {
      world.tracks.fade(dt, wind)
      clock += dt
      windTime += dt * wind
    }
    const gust = gustAt(clock)
    audio.update(dt, wind, player, gust)
    if (targetSun !== lastSun) {
      world.sunlight(targetSun)
      lastSun = targetSun
    }
    const camera = world.camera
    const breathing = ((0.008 + 0.009 * player.sprint) * Math.sin(clock * 1.43) * range('motion')) / 100
    camera.position.set(player.x, player.y + player.eye + player.bob + breathing, player.z)
    camera.rotation.set(player.pitch, player.yaw, player.roll)
    camera.fov = mix(camera.fov, 1.08 + 0.055 * player.sprint, dt * 5)
    world.animate(player, clock, breathing, windTime, wind)
    world.render(windTime, wind, gust)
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
      tick(Math.min(idle, 0.06))
      idle = 0
      return
    }
    tick(clamp(delta, 0.001, 0.06))
    if (first && world.scene.isReady()) {
      first = false
      menu.hidden = false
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
          ? [Math.round(player.x) + ', ' + Math.round(player.z) + ' m', describeSand(), world.stats()]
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
