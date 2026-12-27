import { dishes, type Meal, type Glimpse, type Vision, type Source } from './spice.ts'
import './visions.css'

import { places, waypoint } from './visionMap.ts'
import { bearingLabel } from './fieldTools.ts'
import { coordinates } from './cycle.ts'
import type { Journey } from './journey.ts'
import type { Player } from './player.ts'

const traces: Record<Source, string> = {
  storm: 'Spice on the wind',
  wings: 'Spice beneath the wings',
  harvester: 'Spice from the harvest',
  blast: 'Spice in the dust',
  meal: 'Spice on your tongue',
}

// The live scene and controls continue underneath. Load only the selected
// view, with a still from the same shot for reduced motion or video failure.
export function visions(
  eat: (id: string) => void,
  sound: () => void,
  player: () => Player,
  journey: () => Journey,
) {
  const root = document.getElementById('prescience')!
  const frame = root.querySelector<HTMLElement>('.glimpse')!
  const film = root.querySelector('video')!
  const meal = document.getElementById('meal')!
  let offer: Meal | undefined
  let request: AbortController | undefined
  let url: string | undefined
  let pending: Vision | undefined
  let end = 0
  let sceneId: Glimpse | undefined
  const pathHint = document.getElementById('visionPath')!
  const dial = document.getElementById('visionDial')!.querySelector('i')!
  const place = pathHint.querySelector('b')!,
    details = pathHint.querySelector('small')!
  function locate() {
    const j = journey(),
      p = player()
    const mark = j.sights?.find((s) => s.scene === sceneId)
    if (!mark) return
    const q = waypoint(mark, p, j.war?.lost)
    const dx = q.x - p.x,
      dz = q.z - p.z
    const yaw = Math.atan2(dx, dz)
    const destination =
      q.scene === 'pool' && q.name === places.pool
        ? 'Basin'
        : q.scene === 'palace' && q.name === places.palace
          ? 'City centre'
          : q.name
    const label = destination + '   ·   ' + Math.round(Math.hypot(dx, dz)) + ' m'
    const location = bearingLabel(yaw) + '   /   ' + coordinates(q.x, q.z)
    if (place.textContent !== label) place.textContent = label
    if (details.textContent !== location) details.textContent = location
    dial.style.transform = 'rotate(' + (yaw - p.yaw) + 'rad)'
    pathHint.hidden = false
  }

  function hide() {
    pathHint.hidden = root.hidden = meal.hidden = true
    sceneId = undefined
    document.body.classList.remove('dreaming')
    pending = offer = undefined
    if (!request) return
    request.abort()
    request = undefined
    film.pause()
    if (url) {
      film.removeAttribute('src')
      film.load()
      URL.revokeObjectURL(url)
      url = undefined
    }
    frame.style.backgroundImage = ''
  }
  async function show({ scene, source }: Vision, still: boolean) {
    sceneId = scene
    locate()
    const controller = (request = new AbortController())
    const path = '/visions/' + scene
    root.querySelector('.insight strong')!.textContent = places[scene]
    root.querySelector('.insight span')!.textContent = traces[source]
    frame.style.backgroundImage = 'url("' + path + '.jpg")'
    film.hidden = true
    root.hidden = false
    document.body.classList.add('dreaming')
    end = performance.now() + 5900
    sound()
    if (still) return
    try {
      const response = await fetch(path + '.mp4', { signal: controller.signal })
      if (!response.ok) return
      const blob = await response.blob()
      if (request !== controller || performance.now() > end - 4800) return
      url = URL.createObjectURL(blob)
      film.muted = true
      film.src = url
      await film.play()
      if (request === controller) film.hidden = false
    } catch {
      // Aborted on dismissal, unsupported codec or an offline connection.
    }
  }
  function use() {
    if (request) hide()
    else if (offer) {
      eat(offer.id)
      meal.hidden = true
      offer = undefined
    } else return false
    return true
  }
  document.getElementById('wakeVision')!.onclick = use
  meal.onclick = use
  return {
    hide,
    use,
    receive(vision: Vision) {
      pending = vision
    },
    update(visible: boolean, next: Meal | undefined, still: boolean) {
      if (!visible) {
        if (request || offer) hide()
        return
      }
      if (request && performance.now() >= end) hide()
      if (!request && pending) {
        void show(pending, still || matchMedia('(prefers-reduced-motion: reduce)').matches)
        pending = undefined
      }
      if (request) {
        locate()
        next = undefined
      }
      if (offer?.id !== next?.id || offer?.dish !== next?.dish) {
        offer = next
        meal.hidden = !next
        if (next) meal.querySelector('strong')!.textContent = dishes[next.dish]
      }
    },
  }
}
