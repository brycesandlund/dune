import { basinsIn, clamp, noiseSeed } from './geography.ts'
import { crag, formations } from './ranges.ts'
import { city, cityLevel, urbanFoundation } from './landmarks.ts'
import { wards } from './plateau.ts'
import { boroughs, parcels, citadelX } from './boroughs.ts'
import { northRotation } from './paracompass.ts'
import {
  targets,
  targetPoint,
  targetAt,
  worldLimit,
  scarRadius,
  type Landmark,
  type Target,
} from './strikes.ts'
import type { Terrain } from './terrain.ts'

export type Grid = { x: number; z: number; scale: number }
type Point = { x: number; z: number }
const bound = (v: number) => clamp(v, -worldLimit, worldLimit)
// World X runs right, Z runs up. The chart can move independently of
// the selected point, the player's streamed terrain and the save.
export function locate(grid: Grid, u: number, v: number) {
  return { x: Math.round(bound(grid.x + u * grid.scale)), z: Math.round(bound(grid.z - v * grid.scale)) }
}
export function magnify(grid: Grid, u: number, v: number, factor: number) {
  const scale = clamp(grid.scale * factor, 0.62, 27)
  return {
    x: bound(grid.x + u * (grid.scale - scale)),
    z: bound(grid.z - v * (grid.scale - scale)),
    scale,
  }
}

// Sample only for a change of map extent. Work in blocks so a distant
// summit costs nothing in the thousands of pixels outside its footprint.
function contours(terrain: Terrain, grid: Grid, w: number, h: number) {
  const s = grid.scale,
    noise = noiseSeed(terrain.seed)
  const r = Math.hypot(w, h) * s * 0.5
  const sites = basinsIn(terrain.seed, grid.x, grid.z, r + 1570, noise)
  const rocks = formations(terrain.seed, grid.x, grid.z, sites, noise, r)
  const field = new Float32Array(w * h)
  const x0 = grid.x - w * 0.5 * s,
    z0 = grid.z + h * 0.5 * s
  const block = 24
  const half = block * 0.5 * s
  for (let j = 0; j < h; j += block)
    for (let i = 0; i < w; i += block) {
      const cx = x0 + i * s + half,
        cz = z0 - j * s - half
      const near = sites.filter(
        (b) =>
          Math.abs(b.x - cx) <= b.length + b.width + half &&
          Math.abs(b.z - cz) <= b.length + b.width + half,
      )
      const peaks = rocks.filter(
        ([x, z, a, b]) => Math.abs(x - cx) <= a * 1.8 + half && Math.abs(z - cz) <= b * 1.8 + half,
      )
      for (let row = j; row < Math.min(h, j + block); row++)
        for (let col = i; col < Math.min(w, i + block); col++) {
          const x = x0 + col * s,
            z = z0 - row * s
          let height = terrain.sand(x, z, undefined, near)
          for (const [a, b, rx, rz, top] of peaks)
            height = Math.max(height, crag(noise, x, z, (x - a) / rx, (z - b) / rz, top))
          field[col + row * w] = height + (cityLevel - height) * urbanFoundation(x, z)
        }
    }
  const paper = document.createElement('canvas')
  paper.width = w
  paper.height = h
  const c = paper.getContext('2d')!,
    img = c.createImageData(w, h)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = i + j * w,
        y = field[k]
      const dx = field[i ? k - 1 : k] - field[i < w - 1 ? k + 1 : k]
      const dz = field[j ? k - w : k] - field[j < h - 1 ? k + w : k]
      const relief = (dx + dz) / Math.sqrt(1.7 * s * s + dx * dx + dz * dz)
      const ink = Math.abs(y - 35 * Math.round(y / 35))
      const contour = clamp(1 - ink / (0.8 + Math.min(5, s * 0.47)))
      const light = clamp(0.25 + relief * 0.28 + Math.min(0.37, y * 0.0011) + contour * 0.127)
      img.data[k * 4] = 23 + 151 * light
      img.data[k * 4 + 1] = 22 + 109 * light
      img.data[k * 4 + 2] = 19 + 69 * light
      img.data[k * 4 + 3] = 255
    }
  c.putImageData(img, 0, 0)
  return { paper, sites }
}
export function survey(terrain: Terrain, choose: (order?: Target) => void) {
  const canvas = document.querySelector<HTMLCanvasElement>('#survey')!
  const ctx = canvas.getContext('2d')!
  const X = document.querySelector<HTMLInputElement>('#gridX')!,
    Z = document.querySelector<HTMLInputElement>('#gridZ')!
  const w = canvas.width,
    h = canvas.height
  let grid: Grid
  let mark: Target | undefined
  let ground: ReturnType<typeof contours>
  let repaint = 0
  const draw = () => {
    repaint = 0
    const { x, z, scale: s } = grid
    const u = (a: number) => w * 0.5 + (a - x) / s,
      v = (b: number) => h * 0.5 - (b - z) / s
    ctx.drawImage(ground.paper, 0, 0, w, h)
    const rect = (a: number, b: number, dx: number, dz: number) =>
      ctx.fillRect(u(a - dx * 0.5), v(b + dz * 0.5), dx / s, dz / s)
    const segment = (a: number, b: number, c: number, d: number) => {
      ctx.beginPath()
      ctx.moveTo(a, b)
      ctx.lineTo(c, d)
      ctx.stroke()
    }
    if (
      u(city.x + wards.left) < w &&
      u(city.x + wards.right) > 0 &&
      v(city.z - wards.side) > 0 &&
      v(city.z + wards.side) < h
    ) {
      ctx.fillStyle = '#b49162a1'
      ctx.strokeStyle = '#efd495ad'
      ctx.lineWidth = 2
      ctx.strokeRect(
        u(city.x + wards.left),
        v(city.z + wards.side),
        (wards.right - wards.left) / s,
        (wards.side * 2) / s,
      )
      for (const b of boroughs)
        for (const p of parcels(b)) rect(city.x + b.x + p.x, city.z + b.z + p.z, p.w, p.d)
      ctx.fillStyle = '#edca87a6'
      for (const offset of [-35, 0, 35])
        rect(city.x + citadelX + offset, city.z, 308, 466 - 3 * Math.abs(offset))
      rect(city.x - 207, city.z, 296, 326)
      ctx.strokeRect(u(city.x - 491), v(city.z + 305), 982 / s, 610 / s)
    }
    ctx.lineWidth = 1
    ctx.strokeStyle = '#ffe3a635'
    const step = [50, 100, 250, 500, 1000, 2000, 5000].find((f) => f / s > 116)!
    for (let i = Math.ceil((x - w * s * 0.5) / step) * step; i < x + w * s * 0.5; i += step)
      segment(u(i), 0, u(i), h)
    for (let j = Math.ceil((z - h * s * 0.5) / step) * step; j < z + h * s * 0.5; j += step)
      segment(0, v(j), w, v(j))
    for (const b of ground.sites) {
      ctx.save()
      ctx.translate(u(b.x), v(b.z))
      ctx.rotate(-b.angle)
      ctx.strokeStyle = b.rich ? '#fd915caa' : '#ffe3a690'
      ctx.setLineDash([7, 5])
      ctx.strokeRect(
        (-b.length * 0.68) / s,
        (-b.width * 0.68) / s,
        (1.36 * b.length) / s,
        (1.36 * b.width) / s,
      )
      ctx.restore()
    }
    ctx.save()
    ctx.translate(54, 52)
    ctx.fillStyle = '#ffdda2'
    ctx.font = '600 19px monospace'
    ctx.fillText('N', -6, -21)
    ctx.rotate(-northRotation)
    ctx.beginPath()
    ctx.moveTo(0, -25)
    ctx.lineTo(8, 11)
    ctx.lineTo(0, 5)
    ctx.lineTo(-8, 11)
    ctx.fill()
    ctx.restore()
    ctx.fillStyle = ctx.strokeStyle = '#ffe2b0'
    ctx.lineWidth = 2
    segment(26, h - 26, 26 + step / s, h - 26)
    for (const i of [26, 26 + step / s]) segment(i, h - 33, i, h - 21)
    ctx.font = '18px monospace'
    ctx.fillText(step + ' m', 26, h - 41)
    for (const [i, b] of Object.values(targets).entries()) {
      const a = u(b.x),
        k = v(b.z)
      ctx.fillStyle = '#ffdda4'
      ctx.fillRect(a - 4, k - 4, 8, 8)
      ctx.fillStyle = '#120e0ad6'
      ctx.fillRect(a + 9, k - 36, 41, 29)
      ctx.fillStyle = '#ffdda4'
      ctx.fillText('0' + (i + 1), a + 18, k - 15)
    }
    if (!mark) return
    const p = targetPoint(mark)
    const a = u(p.x),
      b = v(p.z)
    ctx.strokeStyle = '#ffad7b'
    ctx.fillStyle = '#ff653c33'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(a, b, scarRadius / s, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.strokeStyle = '#fff2cf'
    for (const j of [-1, 1]) {
      segment(a + j * 7, b, a + j * 22, b)
      segment(a, b + j * 7, a, b + j * 22)
    }
    ctx.fillStyle = '#fff4d4'
    ctx.fillRect(a - 2, b - 2, 4, 4)
  }
  // While dragging, translate the last relief immediately. Rebuild it
  // after the pointer stops moving or the wheel settles.
  const refresh = () => {
    if (repaint) cancelAnimationFrame(repaint)
    repaint = requestAnimationFrame(() => {
      ground = contours(terrain, { ...grid, scale: grid.scale * 2 }, w / 2, h / 2)
      canvas.style.transform = ''
      draw()
    })
  }
  function select(order?: Target, follow = false, write = true) {
    mark = order
    if (order) {
      const p = targetPoint(order)
      if (write) {
        X.value = String(p.x)
        Z.value = String(p.z)
      }
      if (follow) {
        grid.x = p.x
        grid.z = p.z
        refresh()
      }
    }
    if (ground && !repaint) draw()
    choose(order)
  }
  for (const input of [X, Z])
    input.oninput = () => {
      const choice = targetAt(X.valueAsNumber, Z.valueAsNumber)
      select(choice, !!choice, false)
    }
  const where = (e: MouseEvent) => {
    const box = canvas.parentElement!.getBoundingClientRect()
    return [
      ((e.clientX - box.left) * w) / box.width - w / 2,
      ((e.clientY - box.top) * h) / box.height - h / 2,
    ]
  }
  let drag: { id: number; u: number; v: number; grid: Grid; moved: boolean } | undefined
  canvas.onpointerdown = (e) => {
    if (e.button || drag) return
    canvas.setPointerCapture(e.pointerId)
    const [u, v] = where(e)
    drag = { id: e.pointerId, u, v, grid: { ...grid }, moved: false }
  }
  canvas.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return
    const [u, v] = where(e)
    const dx = u - drag.u,
      dy = v - drag.v
    if (!drag.moved && Math.hypot(dx, dy) < 6) return
    drag.moved = true
    grid = { ...grid, x: bound(drag.grid.x - dx * grid.scale), z: bound(drag.grid.z + dy * grid.scale) }
    canvas.style.transform = 'translate(' + (dx * 100) / w + '%,' + (dy * 100) / h + '%)'
  }
  canvas.onpointerup = (e) => {
    if (!drag || drag.id !== e.pointerId) return
    if (drag.moved) refresh()
    else {
      const [u, v] = where(e)
      const p = locate(grid, u, v)
      select(targetAt(p.x, p.z))
    }
    drag = undefined
  }
  canvas.onlostpointercapture = () => {
    if (drag) {
      drag = undefined
      refresh()
    }
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (drag) return
    const [u, v] = where(e)
    grid = magnify(grid, u, v, Math.exp(clamp(e.deltaY * (e.deltaMode ? 0.076 : 0.003), -0.45, 0.45)))
    refresh()
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-lens]'))
    b.onclick = () => {
      grid = magnify(grid, 0, 0, Number(b.dataset.lens))
      refresh()
    }
  function reset() {
    mark = undefined
    X.value = Z.value = ''
    grid = { x: -1600, z: 214, scale: 6.9 }
    refresh()
    choose()
  }
  document.getElementById('surveyHome')!.onclick = reset
  return {
    reset,
    focus: (name: Landmark) => {
      grid.scale = 3.8
      select(name, true)
    },
  }
}
