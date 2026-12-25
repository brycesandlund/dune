import { clamp } from './geography.ts'
import { northRotation } from './paracompass.ts'
import type { HandItem } from './journey.ts'

export const diameters = [24, 40, 60, 80, 100, 125, 150, 180, 220, 260, 300, 350, 400, 450]
// First setting whose smallest possible roll clears the crawler's 24 m bite radius.
export const firstCrawlerSize = 60
export const powers = [2, 4, 8] as const
const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
export function bearingLabel(yaw: number) {
  const angle = ((Math.round(((yaw + northRotation) * 180) / Math.PI) % 360) + 360) % 360
  return String(angle).padStart(3, '0') + '° ' + directions[Math.round(angle / 45) % 8]
}
export function lensFov(fov: number, zoom: number) {
  return 2 * Math.atan(Math.tan(fov / 2) / zoom)
}

export function fieldTools(
  touch: boolean,
  held: () => HandItem | undefined,
  plant: (diameter: number) => void,
) {
  const el = (id: string) => document.getElementById(id)!
  const scope = el('scope'),
    tuning = el('tuning')
  const zoomLabel = el('magnification'),
    bearing = el('bearing')
  let power = 0,
    rifle = 1,
    size = 4,
    wheel = 0
  let mode: 'scope' | 'thumper' | 'rifle' | undefined
  if (touch) el('tuneGuide').textContent = 'Face your target · Adjust size with − / +'
  function showPower() {
    zoomLabel.textContent = powers[power] + '×'
    zoomLabel.animate([{ opacity: 1 }, { opacity: 1, offset: 0.62 }, { opacity: 0 }], { duration: 1650 })
  }
  function select(next?: typeof mode) {
    mode = next === mode ? undefined : next
    wheel = 0
    scope.hidden = mode !== 'scope'
    if (!scope.hidden) showPower()
    if (mode === 'rifle') el('riflePower').textContent = powers[rifle] + '×'
    tuning.hidden = mode !== 'thumper'
    el('less').hidden = el('more').hidden = !mode
    el('plant').hidden = tuning.hidden
  }
  function adjust(step: number) {
    if (mode === 'thumper') size = clamp(size + step, 0, diameters.length - 1)
    else if (mode === 'rifle') {
      rifle = clamp(rifle + step, 0, powers.length - 1)
      el('riflePower').textContent = powers[rifle] + '×'
    } else if (mode === 'scope') {
      power = clamp(power + step, 0, powers.length - 1)
      showPower()
    }
  }
  function use() {
    const item = held()
    if (item !== 'scope' && item !== 'thumper') return
    if (item === 'thumper' && mode === 'thumper') plant(diameters[size])
    else select(item)
  }
  function key(code: string) {
    if (mode === 'thumper' && (code === 'Enter' || code === 'NumpadEnter')) use()
    else if (mode === 'thumper' && (code === 'ArrowUp' || code === 'ArrowDown'))
      adjust(code === 'ArrowUp' ? 1 : -1)
    else if (mode && (code === 'PageUp' || code === 'PageDown')) adjust(code === 'PageUp' ? 1 : -1)
    else return false
    return true
  }
  el('less').onclick = () => adjust(-1)
  el('more').onclick = () => adjust(1)
  el('plant').onclick = () => key('Enter')
  return {
    use,
    close: () => select(),
    key,
    aim(held: boolean) {
      if (held && !mode) select('rifle')
      if (!held && mode === 'rifle') select()
    },
    get rifleZoom() {
      return mode === 'rifle' ? powers[rifle] : 1
    },
    get handsFree() {
      return !mode || mode === 'rifle'
    },
    get settingThumper() {
      return mode === 'thumper'
    },
    get zoom() {
      return mode === 'scope' ? powers[power] : 1
    },
    scroll(delta: number, unit: number) {
      if (!mode) return false
      wheel -= delta * (unit === 1 ? 32 : unit === 2 ? 300 : 1)
      if (Math.abs(wheel) >= 48) {
        adjust(Math.sign(wheel))
        wheel = 0
      }
      return true
    },
    update(yaw: number, playing: boolean) {
      if (touch) {
        el('fieldKeys').hidden = !playing
        const item = held()
        el('touchNext').hidden = el('touchUse').hidden = !item
        const label =
          mode === 'scope'
            ? 'Lower'
            : mode === 'thumper'
              ? 'Cancel'
              : item === 'scope'
                ? 'Look'
                : item === 'thumper'
                  ? 'Tune'
                  : 'Use'
        if (el('touchUse').textContent !== label) el('touchUse').textContent = label
      }
      if (!mode) return
      if (!playing || (mode !== 'rifle' && held() !== mode)) {
        select()
        return
      }
      if (mode === 'thumper') {
        const label = bearingLabel(yaw)
        if (bearing.textContent !== label) bearing.textContent = label
        const diameter = 'Ø ' + diameters[size] + ' m'
        if (el('diameter').textContent !== diameter) el('diameter').textContent = diameter
      }
    },
  }
}
