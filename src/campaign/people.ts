import { trialPost, remnant, outriders } from './house.ts'
import { city, burrows, type Control } from '../landmarks.ts'
import { wards } from '../plateau.ts'
import { boroughs } from '../boroughs.ts'
import { cellSeed, rand, clamp, smooth } from '../geography.ts'
import type { Posting } from '../people/patrol.ts'
import { south, sura, hearths, rangeTo, type Place } from './atlas.ts'
import { hostile, cityAge, trooper, type War } from './state.ts'

// A lane too short for a few full strides is a place to stand. Walkers
// ease to a halt, take a breath and turn on the spot before setting off.
// Evaluate from shared time so streaming in never resets a walk.
export function footTraffic(r: { span: number; angle: number; pace: number; phase: number }, t: number) {
  const { span, angle, pace, phase } = r
  if (span < 1.8) return { walk: 0, yaw: angle, stride: 0 }
  const ramp = 0.52
  const travel = (2 * span) / pace + ramp
  const rest = 1.45 + phase * 1.35
  const leg = travel + rest
  const tick = (t + phase * 2 * leg) % (2 * leg)
  const out = tick < leg
  const elapsed = out ? tick : tick - leg
  const tail = Math.max(0, travel - elapsed)
  // Integrate the trapezoidal speed profile over one leg.
  const along =
    elapsed < ramp
      ? (pace * elapsed ** 2) / (2 * ramp)
      : tail < ramp
        ? 2 * span - (pace * tail ** 2) / (2 * ramp)
        : pace * (elapsed - ramp * 0.5)
  const turn = smooth(clamp(((elapsed - travel) / rest - 0.15) / 0.7))
  return {
    walk: (out ? 1 : -1) * (along - span),
    yaw: angle + Math.PI * (out ? turn : 1 - turn),
    stride: clamp(Math.min(elapsed, tail) / ramp),
  }
}

// Real, interactive sentries and residents. Large distant foot traffic
// uses the same streets but needs no socket or skeleton of its own.
export function garrison(p: Place | undefined, add: (post: Posting) => void) {
  const post = (
    id: string,
    x: number,
    z: number,
    k: number,
    side: number,
    walk: number,
    role: Posting['role'] = 'guard',
  ) => {
    if (p && rangeTo({ x, z }, p) > 1150) return
    add({
      id,
      x,
      z,
      variant: k % 4,
      yaw: side * 1.57,
      role,
      route: walk
        ? [
            { x: x + side * walk, z },
            { x, z },
          ]
        : [],
      weapon: id.startsWith('tribe/') ? (k % 7 ? 'crysknife' : 'maula') : k % 3 ? 'lasgun' : 'maula',
    })
  }
  if (!p || rangeTo(p, city) < 1800) {
    for (let i = 0; i < 18; i++) {
      const s = i % 2 ? -1 : 1
      post(
        'gate/' + i,
        city.x + 23 + 60 * Math.floor(i / 2),
        city.z + s * (i > 15 ? 16 : 19),
        i,
        1,
        i < 14 ? 66 : 0,
      )
    }
  }
  for (const b of boroughs) {
    const x = city.x + b.x,
      z = city.z + b.z + Math.sign(-b.j - 0.5) * (wards.depth / 2 - 2.3)
    if (p && rangeTo(p, { x, z }) > 1050) continue
    post('ward/' + b.key, x - 74, z, b.i % 4, 1, 146)
  }
  if (p && rangeTo(p, south) < 1120) {
    const roll = rand(cellSeed(397, 1, 42))
    for (let i = 0; i < 32; i++) {
      const a = i * 0.81
      let r = i < 4 ? 6 : 15 + roll() * 14
      if (hearths.some((v) => Math.hypot(r * Math.sin(a) - v.x, r * Math.cos(a) - v.z) < 2.6)) r -= 3.6
      post(
        'tribe/' + i,
        i === 0 ? sura.x : south.x + r * Math.sin(a),
        i === 0 ? sura.z : south.z + r * Math.cos(a),
        i,
        i % 2 ? -1 : 1,
        i < 4 ? 0 : 5 + 7 * roll(),
        i % 3 ? 'keeper' : 'scout',
      )
    }
  }
}
// Relief columns occupy different points on the actual street grid.
// They spread from the old court to the far wards. The shift is part of
// the ID so yesterday's dead cannot consume today's reinforcements.
const housePosts: Posting[] = []
garrison(undefined, (p) => housePosts.push(p))
export const cityGuards: readonly Posting[] = housePosts
export function streetName(p: Place) {
  return p.x > city.x - 140
    ? 'Eastern gate'
    : p.x < city.x - 1680
      ? 'Western wards'
      : p.z < city.z
        ? 'Northern wards'
        : 'Southern wards'
}
const avenues = cityGuards.filter((p) => p.id.startsWith('ward/'))
export function reliefSize(day: number) {
  // Four reinforcements per street at full occupation. After the streets fill,
  // fresh arrivals replace losses at dawn and hunt players in mobile squads.
  return day < 1 ? 0 : Math.min(avenues.length * 4, 12 + (day - 1) * (10 + day * 2))
}
export function reliefPost(day: number, slot: number): Posting {
  const rank = Math.floor(slot / avenues.length)
  const anchor = avenues[(slot * 17) % avenues.length]
  const side = rank % 2 ? -1 : 1
  const x = anchor.x + 18 + rank * 29
  const z = anchor.z + side * 1.7
  const veteran = slot % 4 === 0
  return {
    id: 'relief/' + day + '/' + slot,
    role: 'guard',
    variant: slot % 4,
    weapon: veteran && slot % 8 === 0 ? 'sword' : slot % 3 === 1 ? 'maula' : 'lasgun',
    sardaukar: veteran,
    x,
    z,
    yaw: side * 1.57,
    route: [
      { x: x + side * 24, z },
      { x, z },
    ],
  }
}
export function dropPost(w: War | undefined, id: string): Posting | undefined {
  if (id === 'prefect') return trialPost
  if (id.startsWith('relief/')) {
    const [, day, slot] = id.split('/').map(Number)
    if (Number.isSafeInteger(day) && Number.isSafeInteger(slot) && slot >= 0 && slot < reliefSize(day))
      return reliefPost(day, slot)
    return
  }
  if (id.startsWith('remnant/')) return remnant.find((p) => p.id === id)
  if (!w || !id.startsWith('lance/')) return
  const [, n, k] = id.split('/')
  const lift = w.patrols.find((p) => p.id === 'drop-' + n)
  if (!lift) return
  const { x, z } = trooper(lift, Number(k), lift.at + 55)
  return {
    id,
    x,
    z,
    variant: Number(k) % 2,
    role: 'guard',
    weapon: Number(k) % 4 ? 'lasgun' : 'maula',
    yaw: lift.yaw,
    route: [],
  }
}
export function settlementControl(w: War | undefined, time: number): Control {
  if (!w || time < w.occupied) return 'atreides'
  return w.victory !== undefined ? 'fremen' : 'harkonnen'
}

// The occupation ledger counts the original post IDs. Other watches have
// distinct identities, so a dead defender never removes the next garrison.
export function watchPost(post: Posting, control: Control): Posting {
  if (post.role !== 'guard' || control === 'harkonnen') return post
  const freed = control === 'fremen'
  return {
    ...post,
    id: post.id + (freed ? '~F' : '~A'),
    variant: (post.variant + (freed ? 2 : 1)) % 4,
    weapon: freed ? (post.variant % 2 ? 'maula' : 'crysknife') : post.weapon,
  }
}
function reliefFront(w: War, time: number) {
  return city.x + 532 - 3.69 * Math.max(0, cityAge(w, time) - 10) - 41
}
// Only rebuild the staffed positions as the front reaches another pair of gates.
export function relievedGates(w: War | undefined, t: number) {
  if (!w || w.rallyAt === undefined) return 0
  return Math.max(0, Math.min(9, 9 - Math.ceil((reliefFront(w, t) - city.x - 23) / 60)))
}
export function currentWatch(p: Posting, w: War | undefined, time: number) {
  if (!w || p.role !== 'guard') return p
  return watchPost(p, relieved(w, time, p) ? 'fremen' : settlementControl(w, time))
}

export const isGuard = (p: Posting) => p.role === 'guard'
// Each captured stretch receives a relief guard. The next line stays
// hostile until the player has ordered the reserve forward.
export function relieved(w: War | undefined, t: number, post: Posting) {
  if (!w || !isGuard(post)) return false
  if (w.victory !== undefined) return true
  if (w.rallyAt === undefined || !post.id.startsWith('gate/')) return false
  return post.x >= reliefFront(w, t)
}
export function friendly(w: War | undefined, t: number, post: Posting) {
  return post.id.startsWith('remnant/') || !isGuard(post) || !hostile(w, t) || relieved(w, t, post)
}
export function deployed(w: War, id: string) {
  if (id.startsWith('relief/')) return !!w.garrison && id.startsWith('relief/' + w.garrison.day + '/')
  if (id.startsWith('lance/')) {
    const carrier = 'drop-' + id.split('/')[1]
    return !w.victory && w.patrols.some((p) => p.id === carrier)
  }
  if (w.conquest !== undefined && (id.startsWith('tribe/') || id.startsWith('remnant/'))) return false
  if (id.startsWith('tribe/')) return true
  if (w.lost.some((i) => id.startsWith(burrows[i].name))) return false
  if (id.endsWith('/guide') || id.endsWith('/lookout')) {
    if (w.conquest !== undefined) return false
    if (outriders.some((q) => q.id === id)) return true
    // Survey parties withdraw when the last northern refuge has fallen.
    if (w.lost.length === w.sieges.length || w.resistance?.slice(2, -1).every((n) => n === 0))
      return false
  }
  return true
}
