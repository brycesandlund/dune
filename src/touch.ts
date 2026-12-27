import { stickDirection } from './thumbstick.ts'
import './touch.css'

// The same server sends equipment hints to keyboard and touch clients.
export function touchHint(text: string) {
  return text
    .replace(/Space to rise +· +C to descend +· +Shift for speed/, 'Hold Up or Down to change altitude')
    .replace(/Space lift +[·/] +C land/, 'Hold Up to lift off and Down to land')
    .replace('Space to lift  ·  C to land  ·  E to leave', 'Hold Up to lift off and Down to land')
    .replace('Click to fire  ·  Hold right to zoom', 'Tap Fire to shoot and Aim to zoom')
    .replace('Click to mark', 'Tap Mark to flag')
    .replace('Click to reload', 'Tap Refill to reload')
    .replace('E to release', 'Tap Dismount to release')
    .replace('E beside a fallen', 'Tap Draw beside a fallen')
    .replace('H to activate', 'Tap Shield to activate')
    .replace(/V to (engage|disengage)/, 'Tap Float to $1')
    .replace('Hold X to sandwalk', 'Tap Sandwalk')
    .replace('Tab to read', 'Open your pack to read')
    .replace('Shift + Enter to listen', 'Open your pack to listen')
    .replace('Jump and press E to cast', 'Leap and tap Cast')
    .replace(/Q (for|to)/, 'Next $1')
    .replace('Click to look', 'Tap Look')
    .replace('Click to attack', 'Tap the item action')
    .replace('Click to tune', 'Tap Tune')
    .replace('Click to plant', 'Tap Plant')
    .replace('Click to use', 'Tap the item action')
}
type TouchActions = {
  look: (dx: number, dy: number) => void
  jump: () => void
  trigger: (held: boolean) => void
  action: () => void
  closeChat: () => boolean
}
const el = (id: string) => document.getElementById(id)!
type Finger = { id: number; x: number; y: number }

// Two independent pointers own movement and look. Buttons capture additional
// fingers for held actions (rise, descend and fire) without resetting either.
export function touchControls(canvas: HTMLCanvasElement, keys: Set<string>, actions: TouchActions) {
  const controls = el('fieldKeys'),
    stick = el('stick'),
    thumb = stick.querySelector('i')!
  document.body.classList.add('touch')
  el('speakMenu').textContent = 'Nearby chat'

  // On iOS the keyboard resizes the visual viewport without moving fixed
  // controls in the layout viewport. Keep conversations in the visible area.
  const viewport = window.visualViewport
  if (viewport) {
    const adjustKeyboard = () => {
      const inset = Math.max(0, innerHeight - viewport.height - viewport.offsetTop)
      document.body.style.setProperty('--keyboard', inset + 'px')
      document.body.style.setProperty('--visible-h', viewport.height + 'px')
    }
    viewport.addEventListener('resize', adjustKeyboard)
    viewport.addEventListener('scroll', adjustKeyboard)
    adjustKeyboard()
  }
  let move: Finger | undefined, look: Finger | undefined
  let radius = 48
  let driving = false
  let repeatFire = false
  const setKey = (key: string, on: boolean) => (on ? keys.add(key) : keys.delete(key))
  const available = () => !controls.hidden && document.body.classList.contains('play')
  function steer(x: number, y: number) {
    const s = stickDirection(x, y, radius)
    thumb.style.transform = 'translate(' + s.x + 'px,' + s.y + 'px)'
    stick.classList.toggle('sprinting', s.sprint)
    setKey('KeyA', s.left)
    setKey('KeyD', s.right)
    setKey('KeyW', s.up)
    setKey('KeyS', s.down)
    setKey('ShiftLeft', s.sprint)
  }
  function center() {
    move = undefined
    steer(0, 0)
    stick.removeAttribute('style')
    stick.classList.remove('held')
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return
    e.preventDefault()
    if (actions.closeChat() || !available()) return
    const finger = { id: e.pointerId, x: e.clientX, y: e.clientY }
    if (finger.x < innerWidth * 0.46) {
      if (move) return
      const rect = stick.getBoundingClientRect()
      radius = rect.width * 0.41
      const cx = rect.left + rect.width / 2,
        cy = rect.top + rect.height / 2
      // Grab the existing ring or let the player put it wherever comfortable.
      if (Math.hypot(finger.x - cx, finger.y - cy) < rect.width * 0.58) {
        finger.x = cx
        finger.y = cy
      } else {
        stick.style.left = finger.x - rect.width / 2 + 'px'
        stick.style.top = finger.y - rect.height / 2 + 'px'
        stick.style.bottom = 'auto'
      }
      move = finger
      stick.classList.add('held')
      steer(e.clientX - finger.x, e.clientY - finger.y)
    } else {
      if (look) return
      look = finger
    }
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (move?.id === e.pointerId) steer(e.clientX - move.x, e.clientY - move.y)
    if (look?.id === e.pointerId) {
      actions.look((e.clientX - look.x) * 2.2, (e.clientY - look.y) * 2.2)
      look.x = e.clientX
      look.y = e.clientY
    }
  })
  const end = (e: PointerEvent) => {
    if (move?.id === e.pointerId) center()
    if (look?.id === e.pointerId) look = undefined
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(event, end)
  const stops = new Set<() => void>()
  function hold(id: string, press: () => void, release: () => void) {
    const button = el(id)
    let held: number | undefined
    const stop = () => {
      if (held === undefined) return
      held = undefined
      button.classList.remove('held')
      release()
    }
    stops.add(stop)
    button.onpointerdown = (e) => {
      if (held !== undefined || !available()) return
      e.preventDefault()
      button.setPointerCapture(e.pointerId)
      button.classList.add('held')
      held = e.pointerId
      press()
    }
    button.onlostpointercapture =
      button.onpointerup =
      button.onpointercancel =
        (e) => {
          if (e.pointerId === held) stop()
        }
    button.onclick = (e) => {
      if (e.detail === 0 && available()) {
        press()
        release()
      }
    }
  }
  hold(
    'touchUse',
    () => (repeatFire ? actions.trigger(true) : actions.action()),
    () => actions.trigger(false),
  )
  hold(
    'touchJump',
    () => {
      keys.add('Space')
      actions.jump()
    },
    () => keys.delete('Space'),
  )
  hold(
    'touchLow',
    () => {
      setKey('KeyC', driving || !keys.has('KeyC'))
      keys.delete('KeyX')
    },
    () => {
      if (driving) keys.delete('KeyC')
    },
  )
  el('touchStep').onclick = () => {
    setKey('KeyX', !keys.has('KeyX'))
    keys.delete('KeyC')
  }
  function reset() {
    if (move) center()
    look = undefined
    for (const stop of stops) stop()
    keys.delete('KeyX')
    keys.delete('KeyC')
  }
  window.addEventListener('blur', reset)
  window.addEventListener('orientationchange', reset)
  function visible(show: boolean) {
    if (controls.hidden === !show) return
    if (!show) reset()
    controls.hidden = !show
  }
  function button(id: string, label: string | false, pressed?: boolean) {
    const node = el(id)
    if (node.hidden !== !label) node.hidden = !label
    if (!label) return
    if (node.textContent !== label) node.textContent = label
    if (pressed === undefined) {
      if (node.hasAttribute('aria-pressed')) node.removeAttribute('aria-pressed')
    } else if (node.getAttribute('aria-pressed') !== String(pressed))
      node.setAttribute('aria-pressed', String(pressed))
  }
  function mode(vertical: boolean, fire: boolean) {
    if (vertical !== driving) {
      reset()
      driving = vertical
    }
    repeatFire = fire
  }
  return { visible, mode, button, reset }
}
