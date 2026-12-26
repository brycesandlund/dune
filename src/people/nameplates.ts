import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { speaker } from '../campaign/house.ts'
import { cover, type Battlefield } from '../combat.ts'
import type { Direction } from '../cycle.ts'
import { clamp } from '../geography.ts'
import { obstruction } from '../works/space.ts'
import { residentName } from './names.ts'

type Subject = Direction & {
  id: string
  label: string
  style: string
  height: number
  range: number
  d: number
}

// Check the head, not the floating text, so a wall, ridge or harvester
// that hides someone also hides their name.
export function unobscured(world: Battlefield, eye: Direction, head: Direction) {
  const x = head.x - eye.x,
    y = head.y - eye.y,
    z = head.z - eye.z
  const d = Math.hypot(x, y, z)
  if (d < 0.05) return false
  const dir = { x: x / d, y: y / d, z: z / d }
  const limit = Math.max(0, d - 0.15)
  return (
    cover(world, eye, dir, limit) >= limit &&
    !world.hulls.some((h) => obstruction(eye, dir, limit, h) < limit)
  )
}

export function nameplates(camera: FreeCamera, world: Battlefield) {
  const root = document.getElementById('humanNames')!
  const labels: HTMLSpanElement[] = []
  const visibility = new Map<string, { until: number; clear: boolean }>()
  const crowd: Subject[] = []
  let scan = -Infinity
  const positions: { x: number; y: number; width: number }[] = []
  return (active: boolean, wind = 0) => {
    root.hidden = !active
    if (!active) {
      scan = -Infinity
      return
    }
    const now = performance.now(),
      eye = camera.position
    const zoom = Math.min(2.5, 1.08 / camera.fov)
    const reach = (1 - 0.87 * wind) * zoom
    if (now - scan >= 80) {
      scan = now
      crowd.length = 0
      world.fieldLife?.visit(eye, 23 * reach, (q) => {
        if (q.kind !== 'human') return
        crowd.push({
          x: q.x,
          y: q.y,
          z: q.z,
          id: q.id,
          label: residentName(q.id),
          style: '',
          height: 1.81 * q.scale,
          range: 23,
          d: 0,
        })
      })
      for (const [id, v] of visibility) if (now > v.until + 250) visibility.delete(id)
    }
    const people = crowd.slice()
    for (const person of world.people.values()) {
      const { post, traveller } = person
      const d2 = (person.x - eye.x) ** 2 + (person.z - eye.z) ** 2
      if (d2 > (52 * reach) ** 2 || (person.hp <= 0 && !traveller)) continue
      const named = speaker(post) || post.id === 'watch/0'
      const h = person.target(1.81)
      people.push({
        id: post.id,
        x: h.x,
        z: h.z,
        y: person.y,
        label: traveller?.name ?? (named ? person.label : residentName(post.id)),
        style: traveller ? 'companion' : named ? 'teacher' : '',
        height: person.hp <= 0 ? 0.58 : h.y - person.y - (traveller?.crouch ?? 0) * 0.5,
        range: traveller ? 52 : named ? 39 : 28,
        d: 0,
      })
    }
    // Reproject each render, even between server frames. Give companions
    // and speakers first claim on space when the market is crowded.
    for (const p of people) p.d = Math.hypot(p.x - eye.x, p.z - eye.z, p.y + p.height - eye.y)
    people.sort((a, b) => Number(!a.style) - Number(!b.style) || a.d - b.d)
    const m = camera.getScene().getTransformMatrix().m
    positions.length = 0
    for (const p of people) {
      if (positions.length >= 12) break
      const r = p.range * reach
      if (p.d >= r || p.d < 0.56) continue
      const x = p.x,
        y = p.y + p.height,
        z = p.z
      const w = x * m[3] + y * m[7] + z * m[11] + m[15]
      if (w < 0.22) continue
      const u = (1 + (x * m[0] + y * m[4] + z * m[8] + m[12]) / w) * 0.5 * innerWidth
      const v = (1 - (x * m[1] + y * m[5] + z * m[9] + m[13]) / w) * 0.5 * innerHeight - 8
      const width = 14 + p.label.length * 4.2
      if (u < width || u > innerWidth - width || v < 22 || v > innerHeight) continue
      if (positions.some((q) => Math.abs(q.x - u) < width + q.width && Math.abs(q.y - v) < 23)) continue
      let seen = visibility.get(p.id)
      if (!seen || now >= seen.until) {
        seen = { until: now + 95, clear: unobscured(world, eye, { x, y: y - 0.14, z }) }
        visibility.set(p.id, seen)
      }
      if (!seen.clear) continue
      const label = (labels[positions.length] ??= root.appendChild(document.createElement('span')))
      if (label.textContent !== p.label) label.textContent = p.label
      if (label.className !== p.style) label.className = p.style
      label.hidden = false
      label.style.transform =
        'translate3d(' + Math.round(u) + 'px,' + Math.round(v) + 'px,0) translate(-50%,-100%)'
      label.style.opacity = String(Math.min(p.style ? 1 : 0.86, clamp(4 * (1 - p.d / r))))
      positions.push({ x: u, y: v, width })
    }
    for (let i = positions.length; i < labels.length; i++) labels[i].hidden = true
  }
}
