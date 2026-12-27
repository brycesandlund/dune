import type { Beacon } from './online/protocol.ts'
import { inSouth } from './campaign/atlas.ts'
import { DEEP } from './geography.ts'
import { west } from './cycle.ts'
import type { Site } from './sites.ts'
import { CELL, cellKey, cellLocation, type Exploration } from './exploration.ts'
import { clamp, HALF, N, STEP, type Terrain } from './terrain.ts'

// Paint a small, world-aligned chart with a margin. Walking translates it
// under the bezel. Turning only rotates the needle. The terrain itself
// needs resampling about once per 20 m, independently of frame rate.
const colors = {
  water: '#ff8342',
  chronometer: '#ffda63',
  paracompass: '#6ce7be',
  hydration: '#69bdff',
  thumper: '#ff6269',
  scope: '#fff5e2',
}
const REVEAL = 54
const SIZE = 544
const MARGIN = 20
export const MAX_RADIUS = 900

// Normalize trackpad pixels and mouse notches. Limit large momentum
// events so a single flick never skips the entire range.
export function zoomRadius(radius: number, deltaY: number, mode: number) {
  const pixels = deltaY * (mode === 1 ? 32 : mode === 2 ? 300 : 1)
  return clamp(radius * Math.exp(clamp(pixels * 0.002, -0.55, 0.55)), 45, MAX_RADIUS)
}
// East points right and north points up, using the same pole as coordinates().
export const northRotation = Math.atan2(-west.z, -west.x)

// These use the chart's own north transform and scale. Draw over the
// exploration mask without modifying any of the recorded cells.
export function rescuePin(dx: number, dz: number, radius: number) {
  const angle = Math.atan2(dx, dz) + northRotation
  const range = Math.hypot(dx, dz) / radius
  // Keep the cross on its actual bearing as it nears the needle. Leave
  // room at the outer rim for the off-chart arrow at the smallest HUD size.
  const offset = 50 * clamp(range, 0.26, 0.79)
  return {
    left: 50 + Math.sin(angle) * offset,
    top: 50 - Math.cos(angle) * offset,
    angle,
    edge: range > 1,
  }
}

function layer(size: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  return canvas.getContext('2d')!
}

// Static raking light keeps dunes legible even on a moonless night.
// Interpolate the streamed heights before drawing the contour lines.
function relief(ctx: CanvasRenderingContext2D, terrain: Terrain, x: number, z: number, detail: number) {
  const { height, light, cx, cz } = terrain
  const left = Math.round((x - cx + HALF) / STEP) - SIZE / (2 * detail)
  const top = Math.round((z - cz + HALF) / STEP) + SIZE / (2 * detail)
  const image = ctx.createImageData(SIZE, SIZE)
  const pixels = image.data
  let p = 0
  for (let row = 0; row < SIZE; row++) {
    const y = top - Math.floor(row / detail)
    const base = y * N + left
    const v = row / detail - Math.floor(row / detail)
    for (let col = 0; col < SIZE; col++) {
      const k = base + Math.floor(col / detail)
      if (y <= 0 || y >= N || k < y * N || k >= (y + 1) * N - 1) {
        // Never wrap into the next terrain row while streaming a new strip.
        p += 4
        continue
      }
      const u = col / detail - Math.floor(col / detail)
      const h = height[k]
      const dx = height[k + 1] - h,
        dy = height[k - N] - h
      const twist = height[k + 1 - N] - h - dx - dy
      const elevation = h + dx * u + dy * v + twist * u * v
      const slope = (dx + dy + twist * (u + v)) / STEP
      const shade = slope / Math.sqrt(1 + slope * slope)
      const rock = light[4 * k + 2] / 255
      const spice = light[4 * k] / 255
      const contour = Math.abs(elevation - Math.round(elevation / 4) * 4)
      const ink = Math.max(0, 1 - contour / 0.46)
      const tone = (1 + 0.47 * shade - 0.31 * ink) * (1 - 0.53 * rock)
      // Same packed substrate and threshold as Terrain.conditions. Anchor
      // hatching to the ground so it survives a chart recentre or zoom.
      const bed = light[4 * k + 3]
      const danger = rock <= 0.18 && bed >= DEEP * 0.55
      const hatch = danger && ((x + z + ((col - row) * STEP) / detail) & 15) < 3
      const heat = danger ? (bed > DEEP + 8 ? 1.18 : 0.83) : 0
      const dye = hatch ? 0.74 : 1
      pixels[p++] = (195 * tone + 29 * spice + heat * 34) * dye
      pixels[p++] = (152 * tone - 37 * spice - heat * 63) * dye
      pixels[p++] = (98 * tone - 28 * spice + 22 * rock - heat * 44) * dye
      pixels[p++] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
}

export function paracompass(terrain: Terrain, exploration: Exploration) {
  const bezel = document.getElementById('paracompass')!
  const map = document.getElementById('chart') as HTMLCanvasElement
  const needle = document.getElementById('needle')!
  const pins = document.getElementById('rescuePins')!
  const bar = document.getElementById('mapScale')!
  const habitat = document.getElementById('mapHabitat')!
  const chart = map.getContext('2d')!
  map.width = map.height = SIZE
  map.style.width = map.style.height = '100%'
  const ground = layer(SIZE)
  const revealed = layer(SIZE)
  const r = (REVEAL * 4) / STEP
  const stamp = layer(Math.ceil(2 * r))
  const gradient = stamp.createRadialGradient(r, r, 0, r, r, r)
  gradient.addColorStop(0.84, '#fff')
  gradient.addColorStop(1, 'transparent')
  stamp.fillStyle = gradient
  stamp.fillRect(0, 0, 2 * r, 2 * r)
  let centerX = Infinity,
    centerZ = Infinity,
    seen = -1

  let radius = 90,
    target = radius,
    detail = 2
  let scale = detail / STEP,
    halfChart = SIZE / (2 * scale)
  let hideBar: number
  function zoom(delta: number, mode: number) {
    setRadius(zoomRadius(target, delta, mode))
  }
  // On touchscreens the instrument cycles through four readable ranges.
  bezel.onclick = () =>
    setRadius(target < 90 ? 90 : target < 300 ? 300 : target < MAX_RADIUS ? MAX_RADIUS : 45)
  function setRadius(value: number) {
    target = value
    bar.classList.add('show')
    clearTimeout(hideBar)
    hideBar = window.setTimeout(() => bar.classList.remove('show'), 1500)
  }
  let marked: Site[] | undefined
  function reveal() {
    // Look up only the cells around the chart, even after a long run.
    const reach = halfChart + REVEAL
    const brush = REVEAL * scale
    revealed.clearRect(0, 0, SIZE, SIZE)
    const xi = Math.ceil((centerX - reach) / CELL),
      xf = Math.floor((centerX + reach) / CELL)
    const zi = Math.ceil((centerZ - reach) / CELL),
      zf = Math.floor((centerZ + reach) / CELL)
    const mark = (i: number, j: number) => {
      const x = (halfChart + i * CELL - centerX) * scale
      const y = (halfChart + centerZ - j * CELL) * scale
      revealed.drawImage(stamp.canvas, x - brush, y - brush, 2 * brush, 2 * brush)
    }
    // Wide views are usually sparse. Visit the shorter of the two lists.
    if (exploration.cells.size < (xf - xi + 1) * (zf - zi + 1)) {
      for (const key of exploration.cells) {
        const { i, j } = cellLocation(key)
        if (i >= xi && i <= xf && j >= zi && j <= zf) mark(i, j)
      }
    } else {
      for (let j = zi; j <= zf; j++)
        for (let i = xi; i <= xf; i++) if (exploration.cells.has(cellKey(i, j))) mark(i, j)
    }
    revealed.globalCompositeOperation = 'source-in'
    revealed.drawImage(ground.canvas, 0, 0)
    revealed.globalCompositeOperation = 'source-over'
    seen = exploration.cells.size
  }

  function markFlags(flags: Site[]) {
    chart.clearRect(0, 0, SIZE, SIZE)
    chart.drawImage(revealed.canvas, 0, 0)
    // Draw unclaimed flags only through the same exploration mask. A
    // cache on the far side of the map never leaks through the black.
    chart.globalCompositeOperation = 'source-atop'
    for (const site of flags) {
      const dx = site.x - centerX,
        dz = site.z - centerZ
      if (Math.max(Math.abs(dx), Math.abs(dz)) > halfChart) continue
      chart.save()
      chart.translate((halfChart + dx) * scale, (halfChart - dz) * scale)
      chart.rotate(Math.PI / 4 - northRotation)
      const size = (radius * scale) / ((90 * 2) / STEP)
      chart.scale(size, size)
      chart.fillStyle = '#211915'
      chart.fillRect(-8, -8, 16, 16)
      chart.fillStyle = colors[site.item ?? 'water']
      chart.fillRect(-5, -5, 10, 10)
      chart.restore()
    }
    marked = flags
    chart.globalCompositeOperation = 'source-over'
  }

  type Pin = Pick<Beacon, 'x' | 'z' | 'name'>
  function markCalls(x: number, z: number, beacons: Beacon[], signals: Beacon[], sights: Pin[]) {
    let count = 0
    // Draw the rescue crosses last so a shared bearing stays readable.
    for (const group of [sights, signals, beacons])
      for (const b of group) {
        if (inSouth(b) !== inSouth({ x, z })) continue
        // The most recent vision keeps a rim pointer while out of range.
        if (group === sights && b !== sights.at(-1) && Math.hypot(b.x - x, b.z - z) > radius) continue
        let pin = pins.children[count++] as HTMLElement | undefined
        if (!pin) {
          pin = document.createElement('i')
          pins.append(pin)
        }
        const { left, top, angle, edge } = rescuePin(b.x - x, b.z - z, radius)
        pin.style.left = left + '%'
        pin.style.top = top + '%'
        pin.style.setProperty('--toward', angle + 'rad')
        pin.classList.toggle('edge', edge)
        pin.classList.toggle('signal', group === signals)
        pin.classList.toggle('sight', group === sights)
        pin.classList.toggle('tracked', group === sights && b === sights.at(-1))
        if (pin.title !== b.name) pin.title = b.name
      }
    while (pins.childElementCount > count) pins.lastElementChild!.remove()
  }
  function update(
    x: number,
    z: number,
    yaw: number,
    flags: Site[],
    dt: number,
    beacons: Beacon[] = [],
    signals: Beacon[] = [],
    sights: Pin[] = [],
  ) {
    bezel.hidden = false
    const bed = terrain.conditions(x, z)
    const label = bed.drum > 0.1 ? 'Drum sand' : bed.wormTerritory ? 'Worm territory' : ''
    if (habitat.textContent !== label) {
      habitat.hidden = !label
      habitat.textContent = label
    }
    const zooming = target !== radius
    if (zooming) {
      radius += (target - radius) * (1 - Math.exp(-dt * 18))
      if (Math.abs(target - radius) < 0.1) radius = target
      // The circular opening occupies 86% of the housing diameter.
      const metres = radius < 75 ? 25 : radius < 150 ? 50 : radius < 350 ? 100 : radius < 700 ? 200 : 500
      bar.style.width = (43 * metres) / radius + '%'
      if (bar.textContent !== metres + ' m') bar.textContent = metres + ' m'
    }
    // More samples per terrain cell at close range. Leave a small dead
    // band at each boundary so trackpad jitter doesn't rebuild the chart.
    let next = detail
    // At full range sample every third terrain point. The chart always
    // includes the visible circle plus the margin for recentring.
    if (radius > 630) next = 1 / 3
    else if (radius > 300 && (detail !== 1 / 3 || radius < 590)) next = 1 / 2
    else if (radius > 130 && radius <= 300 && (detail >= 1 || radius < 265)) next = 1
    else if (radius < 55) next = 4
    else if ((detail === 4 && radius > 62) || (detail <= 1 && radius < 115)) next = 2
    if (next !== detail || Math.max(Math.abs(x - centerX), Math.abs(z - centerZ)) > MARGIN) {
      detail = next
      scale = detail / STEP
      halfChart = SIZE / (2 * scale)
      centerX = Math.round(x / STEP) * STEP
      centerZ = Math.round(z / STEP) * STEP
      relief(ground, terrain, centerX, centerZ, detail)
      seen = -1
    }
    const changed = seen !== exploration.cells.size
    if (changed) reveal()
    if (changed || zooming || marked !== flags) markFlags(flags)
    const dx = ((centerX - x) * 50) / halfChart
    const dy = ((z - centerZ) * 50) / halfChart
    map.style.transform = `translate(-50%, -50%) scale(${halfChart / radius}) rotate(${northRotation}rad) translate(${dx}%, ${dy}%)`
    if (sights.length || beacons.length || signals.length || pins.childElementCount)
      markCalls(x, z, beacons, signals, sights)
    needle.style.transform = `rotate(${yaw + northRotation}rad)`
  }
  return { update, zoom }
}
