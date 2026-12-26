import { burrows, pad, under } from '../landmarks.ts'
import { posts } from '../people/posts.ts'
import type { Posting } from '../people/patrol.ts'
import { cityGuards, streetName, dropPost } from './people.ts'
import { remnant, outriders } from './house.ts'
import type { Actor } from '../online/protocol.ts'
import { council, inSouth, rangeTo, trail, type Place } from './atlas.ts'
import type { War } from './state.ts'

// Use the actual streamed posts, including named residents. A defeat can
// never be inferred merely from an empty observer window or an unloaded NPC.
export function positions() {
  const at = (p: Place, prefix: string) => {
    const group: Posting[] = []
    posts({ cx: p.x, cz: p.z, sites: [] }, (q) => {
      if (q.id.startsWith(prefix)) group.push(q)
    })
    return group
  }
  return [
    { name: 'Atreides remnant', point: pad, members: remnant },
    { name: 'Southern tribes', point: council, members: at(council, 'tribe/') },
    ...burrows.flatMap((b, i) =>
      b.vault ? [] : [{ name: b.name, point: under(b, 0, -146), members: at(b, b.name), hall: i }],
    ),
    { name: 'Courier camp', point: outriders[0], members: outriders },
  ]
}
let roster: ReturnType<typeof positions> | undefined
export const groups = () => (roster ??= positions())
// A district can span several kilometres. Use a living post as the
// long-distance bearing, then follow the closest trooper in view.
const addresses = new Map(cityGuards.map((post) => [post.id, streetName(post)]))
export function enemyPositions(w: War, p: Place, actors: Actor[] = []) {
  const units = (w.garrison?.units ?? []).map((unit) => ({ ...unit }))
  const nearby = new Map<string, Actor>()
  for (const a of actors) {
    if (a[10] <= 0) continue
    const id = a[0]
    const post = addresses.get(id) ?? dropPost(w, id)
    const name = id.startsWith('lance/')
      ? 'Search parties'
      : typeof post === 'string'
        ? post
        : post && !id.startsWith('remnant/')
          ? streetName(post)
          : units.find((u) => u.id === id)?.name
    if (!name) continue
    const old = nearby.get(name)
    if (!old || Math.hypot(a[1] - p.x, a[3] - p.z) < Math.hypot(old[1] - p.x, old[3] - p.z))
      nearby.set(name, a)
  }
  for (const unit of units) {
    const a = nearby.get(unit.name)
    if (a) Object.assign(unit, { id: a[0], x: a[1], z: a[3] })
  }
  return units.sort((a, b) => rangeTo(a, p) - rangeTo(b, p))
}
export function sector(w: War, p: Place, actors: Actor[] = []) {
  const bands = groups()
  let next: (typeof bands)[number] | undefined
  for (const [i, g] of bands.entries()) {
    if (inSouth(g.point) !== inSouth(p) || !w.resistance?.[i]) continue
    if (!next || rangeTo(p, g.point) < rangeTo(p, next.point)) next = g
  }
  if (!next)
    return inSouth(p) ? { point: council, name: 'Return north' } : { point: trail, name: 'South Pass' }

  // Guide the player through the entrance first, then to a survivor.
  // Reaching the last defender must not require searching an empty hall.
  if ('hall' in next && rangeTo(p, burrows[next.hall]) > 156) return next
  let best = Infinity,
    point = next.point
  for (const a of actors) {
    if (a[10] <= 0 || !next.members.some((q) => q.id === a[0])) continue
    const d = Math.hypot(p.x - a[1], p.z - a[3])
    if (d < best) {
      best = d
      point = { x: a[1], z: a[3] }
    }
  }
  return { point, name: next.name }
}
