import { west } from './cycle.ts'
import type { Site } from './sites.ts'
import { CELL, cellKey, type Exploration } from './exploration.ts'
import { HALF, N, STEP, type Terrain } from './terrain.ts'

// Paint a small, world-aligned chart with a margin. Walking translates it
// under the bezel. Turning only rotates the needle. The terrain itself
// needs resampling about once per 20 m, independently of frame rate.
const colors = { water: '#ff8342', chronometer: '#ffda63', paracompass: '#6ce7be', hydration: '#69bdff' }
const RADIUS = 90
const MARGIN = 20
const REVEAL = 54
const HALF_CHART = RADIUS + MARGIN
const SCALE = 2 / STEP
const SIZE = 2 * HALF_CHART * SCALE
// East points right and north points up, using the same pole as coordinates().
const northRotation = Math.atan2(-west.z, -west.x)

function layer(size: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  return canvas.getContext('2d')!
}

// Static raking light keeps dunes legible even on a moonless night.
// Interpolate the streamed heights before drawing the contour lines.
function relief(ctx: CanvasRenderingContext2D, terrain: Terrain, x: number, z: number) {
  const { height, light, cx, cz } = terrain
  const left = Math.round((x - cx + HALF - HALF_CHART) / STEP)
  const top = Math.round((z - cz + HALF + HALF_CHART) / STEP)
  const image = ctx.createImageData(SIZE, SIZE)
  const pixels = image.data
  let p = 0
  for (let row = 0; row < SIZE; row++) {
    const base = (top - (row >> 1)) * N + left
    const v = (row % 2) / 2
    for (let col = 0; col < SIZE; col++) {
      const k = base + (col >> 1)
      const u = (col % 2) / 2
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
      pixels[p++] = 195 * tone + 29 * spice
      pixels[p++] = 152 * tone - 37 * spice
      pixels[p++] = 98 * tone - 28 * spice + 22 * rock
      pixels[p++] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
}

export function paracompass(terrain: Terrain, exploration: Exploration) {
  const bezel = document.getElementById('paracompass')!
  const map = document.getElementById('chart') as HTMLCanvasElement
  const needle = document.getElementById('needle')!
  const chart = map.getContext('2d')!
  map.width = map.height = SIZE
  map.style.width = map.style.height = (100 * HALF_CHART) / RADIUS + '%'
  const ground = layer(SIZE)
  const r = REVEAL * SCALE
  const stamp = layer(Math.ceil(2 * r))
  const gradient = stamp.createRadialGradient(r, r, 0, r, r, r)
  gradient.addColorStop(0.84, '#fff')
  gradient.addColorStop(1, 'transparent')
  stamp.fillStyle = gradient
  stamp.fillRect(0, 0, 2 * r, 2 * r)
  let centerX = Infinity,
    centerZ = Infinity,
    seen = -1

  let marked: Site[] | undefined
  function reveal(flags: Site[]) {
    // Look up only the cells around the chart, even after a long run.
    const reach = HALF_CHART + REVEAL
    chart.clearRect(0, 0, SIZE, SIZE)
    for (let j = Math.ceil((centerZ - reach) / CELL); j * CELL <= centerZ + reach; j++) {
      for (let i = Math.ceil((centerX - reach) / CELL); i * CELL <= centerX + reach; i++) {
        if (!exploration.cells.has(cellKey(i, j))) continue
        const x = (HALF_CHART + i * CELL - centerX) * SCALE
        const y = (HALF_CHART + centerZ - j * CELL) * SCALE
        chart.drawImage(stamp.canvas, x - r, y - r)
      }
    }
    chart.globalCompositeOperation = 'source-in'
    chart.drawImage(ground.canvas, 0, 0)
    // Draw unclaimed flags only through the same exploration mask. A
    // cache on the far side of the map never leaks through the black.
    chart.globalCompositeOperation = 'source-atop'
    for (const site of flags) {
      const dx = site.x - centerX,
        dz = site.z - centerZ
      if (Math.max(Math.abs(dx), Math.abs(dz)) > HALF_CHART) continue
      chart.save()
      chart.translate((HALF_CHART + dx) * SCALE, (HALF_CHART - dz) * SCALE)
      chart.rotate(Math.PI / 4 - northRotation)
      chart.fillStyle = '#211915'
      chart.fillRect(-8, -8, 16, 16)
      chart.fillStyle = colors[site.item ?? 'water']
      chart.fillRect(-5, -5, 10, 10)
      chart.restore()
    }
    marked = flags
    chart.globalCompositeOperation = 'source-over'
    seen = exploration.cells.size
  }

  return (x: number, z: number, yaw: number, flags: Site[]) => {
    bezel.hidden = false
    if (Math.max(Math.abs(x - centerX), Math.abs(z - centerZ)) > MARGIN - STEP) {
      centerX = Math.round(x / STEP) * STEP
      centerZ = Math.round(z / STEP) * STEP
      relief(ground, terrain, centerX, centerZ)
      seen = -1
    }
    if (seen !== exploration.cells.size || marked !== flags) reveal(flags)
    const dx = ((centerX - x) * 50) / HALF_CHART
    const dy = ((z - centerZ) * 50) / HALF_CHART
    map.style.transform = `translate(-50%, -50%) rotate(${northRotation}rad) translate(${dx}%, ${dy}%)`
    needle.style.transform = `rotate(${yaw + northRotation}rad)`
  }
}
