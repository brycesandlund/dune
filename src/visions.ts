import { dishes, type Meal, type Glimpse, type Vision, type Source } from './spice.ts'
import './visions.css'

const places: Record<Glimpse, string> = {
  palace: 'Arrakeen',
  sanctuary: 'Sietch Tabr',
  jaws: 'The maker',
  crossing: 'The southern council',
  reserves: 'The hidden reserve',
  night: 'The fall of Arrakeen',
  pool: 'The Water of Life',
}

const traces: Record<Source, string> = {
  storm: 'Spice on the wind',
  worm: 'Spice in the wake',
  wings: 'Spice beneath the wings',
  harvester: 'Spice from the harvest',
  blast: 'Spice in the dust',
  meal: 'Spice on your tongue',
}

// The live scene and controls continue underneath. Load only the selected
// view, with a still from the same shot for reduced motion or video failure.
export function visions(eat: (id: string) => void, sound: () => void) {
  const root = document.getElementById('prescience')!
  const frame = root.querySelector<HTMLElement>('.glimpse')!
  const film = root.querySelector('video')!
  const meal = document.getElementById('meal')!
  let offer: Meal | undefined
  let request: AbortController | undefined
  let url: string | undefined
  let pending: Vision | undefined
  let end = 0

  function hide() {
    root.hidden = meal.hidden = true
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
      if (request) next = undefined
      if (offer?.id !== next?.id || offer?.dish !== next?.dish) {
        offer = next
        meal.hidden = !next
        if (next) meal.querySelector('strong')!.textContent = dishes[next.dish]
      }
    },
  }
}
