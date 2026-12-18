import { clamp } from './geography.ts'
import { northRotation } from './paracompass.ts'
import type { Equipment } from './sites.ts'

const diameters = [24, 40, 60, 80, 100, 125, 150, 180, 220, 260, 300, 350, 400, 450]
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
  equipment: () => Equipment,
  plant: (diameter: number) => void,
) {
  const el = (id: string) => document.getElementById(id)!
  const scope = el('scope'),
    tuning = el('tuning')
  const heading = el('scopeHeading'),
    zoomLabel = el('magnification'),
    bearing = el('bearing')
  let power = 4,
    size = 4,
    wheel = 0
  let mode: 'scope' | 'thumper' | undefined
  if (touch) el('tuneGuide').textContent = 'Look to aim · Adjust size with − / +'
  function select(next?: typeof mode) {
    mode = next === mode ? undefined : next
    wheel = 0
    scope.hidden = mode !== 'scope'
    tuning.hidden = mode !== 'thumper'
    el('less').hidden = el('more').hidden = !mode
    el('plant').hidden = tuning.hidden
    el('thumperKey').textContent = tuning.hidden ? 'Thumper' : 'Cancel'
    el('scopeKey').textContent = scope.hidden ? 'Scope' : 'Lower'
  }
  function adjust(step: number) {
    if (mode === 'thumper') size = clamp(size + step, 0, diameters.length - 1)
    else power = clamp(power + step, 2, 12)
  }
  function key(code: string) {
    if (code === 'KeyQ' && equipment().scope) select('scope')
    else if (code === 'KeyT' && equipment().thumper) select('thumper')
    else if (mode === 'thumper' && (code === 'Enter' || code === 'NumpadEnter')) plant(diameters[size])
    else if (mode === 'thumper' && (code === 'ArrowUp' || code === 'ArrowDown'))
      adjust(code === 'ArrowUp' ? 1 : -1)
    else if (mode && (code === 'PageUp' || code === 'PageDown')) adjust(code === 'PageUp' ? 1 : -1)
    else return false
    return true
  }
  el('scopeKey').onclick = () => key('KeyQ')
  el('thumperKey').onclick = () => key('KeyT')
  el('less').onclick = () => adjust(-1)
  el('more').onclick = () => adjust(1)
  el('plant').onclick = () => key('Enter')
  return {
    close: () => select(),
    key,
    get zoom() {
      return mode === 'scope' ? power : 1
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
        el('scopeKey').hidden = !equipment().scope
        el('thumperKey').hidden = !equipment().thumper
      }
      if (!mode) return
      if (!playing || !equipment()[mode]) {
        select()
        return
      }
      const label = bearingLabel(yaw)
      if (mode === 'scope') {
        if (heading.textContent !== label) heading.textContent = label
        const zoom = power + '×'
        if (zoomLabel.textContent !== zoom) zoomLabel.textContent = zoom
      } else {
        if (bearing.textContent !== label) bearing.textContent = label
        const diameter = 'Ø ' + diameters[size] + ' m'
        if (el('diameter').textContent !== diameter) el('diameter').textContent = diameter
      }
    },
  }
}
