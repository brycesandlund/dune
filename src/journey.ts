import { isTarget, struck, scarOf, scarRadius, type Target } from './strikes.ts'
import type { Airframe } from './flight.ts'
import {
  burrows,
  pad,
  buriedLoot,
  under,
  localBasins,
  camp,
  armory,
  mentors,
  supplies,
  type Supply,
} from './landmarks.ts'
import type { Equipment } from './sites.ts'
import { type Weapon, weapons } from './arms.ts'
import { guardPost, type Point } from './people/patrol.ts'

export const iron = 'house/iron'
export const enlisted = (j: Journey) => j.marks.includes(iron)

export const skills = {
  step: 'Sandwalk',
  voice: 'The Voice',
  ride: 'Worm riding',
  blade: 'Blade training',
  vault: 'Vault bearings',
  memory: 'Ancestral memory',
}
export type Skill = keyof typeof skills
export type Reward = Skill | Supply
export const recovered = 0.3
export type Defeat = 'combat' | 'water of life' | 'fall' | 'blast' | 'crash'
export type HandTool = 'extractor' | 'burner' | 'scope' | 'thumper' | 'beacon' | 'seeker'
export function isHandTool(item: unknown): item is HandTool {
  return (
    item === 'seeker' ||
    item === 'beacon' ||
    item === 'extractor' ||
    item === 'burner' ||
    item === 'scope' ||
    item === 'thumper'
  )
}
export type HandItem = Weapon | 'hooks' | HandTool
export interface Journey {
  // Public calendar on the replica. Private character saves contain no world state.
  war?: import('./campaign/state.ts').War
  flight?: Airframe
  sights?: import('./visionMap.ts').Sight[]
  marks: string[]
  // Independent of inventory and quest flags. Only local damage needs
  // an entry. One strike is enough to reconstruct its entire footprint.
  damage?: Record<string, number>
  releasedAt?: number
  alarms?: import('./people/alarm.ts').Alarms
  solari?: number
  flasks?: number
  fuel?: number
  ammo?: import('./stores.ts').Armory
  // One store per airframe. The first aircraft retains its original save keys.
  hangars?: { flight?: Airframe; ordnance?: import('./stores.ts').Armory }[]
  ordnance?: import('./stores.ts').Armory
  equipped?: Weapon
  tool?: HandTool
  // A rider from an older checkpoint already owns the pair from the lesson.
  hookPair?: boolean
  hooks?: boolean
  shield: boolean
  defeat?: Defeat
}
export function newJourney(): Journey {
  return { marks: [], shield: false }
}
export function has(j: Journey, what: Reward) {
  return j.marks.includes(what) || (what === 'step' && j.marks.includes('handbook'))
}
// Each traveller charts their own entrances. Knowing the reserve
// bearings is the only shortcut to marking an unvisited gallery.
export function mapped(j: Journey, hall: (typeof burrows)[number]) {
  return j.marks.includes('passage/' + burrows.indexOf(hall)) || (hall.vault && has(j, 'vault'))
}

export function ownsHooks(j: Journey) {
  return j.hookPair ?? has(j, 'ride')
}
export function hooksDrawn(j: Journey) {
  return !j.equipped && !j.tool && j.hooks !== false && ownsHooks(j)
}
export function inHand(j: Journey): HandItem | undefined {
  return j.equipped ?? j.tool ?? (hooksDrawn(j) ? 'hooks' : undefined)
}
export function ownsHandItem(j: Journey, item: HandItem, kit?: Equipment) {
  if (item === 'scope' || item === 'thumper') return !!kit?.[item]
  return item === 'hooks' ? ownsHooks(j) : has(j, item)
}
export function draw(j: Journey, item?: HandItem, kit?: Equipment) {
  if (item && !ownsHandItem(j, item, kit)) return false
  j.tool = isHandTool(item) ? item : undefined
  j.equipped = item === 'hooks' || isHandTool(item) ? undefined : item
  if (ownsHooks(j) || j.hooks !== undefined) j.hooks = item === 'hooks'
  return true
}
export function award(j: Journey, what: string) {
  if (j.marks.includes(what)) return false
  j.marks.push(what)
  return true
}
export function hitsAircraft(j: Journey, k: Target, radius = scarRadius) {
  const location = j.flight ?? pad
  return (j.damage?.['dock.0'] ?? 0) < 100 && struck(k, location.x, location.z, radius)
}
// Store damage at the instant of release. Flying into the ruins later
// must not destroy an aircraft that was elsewhere during the strike.
export function releaseReserve(j: Journey, k: Target, time = 0, remotePilot = false) {
  if (released(j) || (!remotePilot && j.flight?.piloted) || !isTarget(k)) return false
  award(j, 'strike/' + k)
  j.releasedAt = time
  if (!j.flight?.piloted && hitsAircraft(j, k)) award(j, 'wreck/scout')
  return true
}
export const well = (b: (typeof burrows)[number]) => under(b, 0, 27)
export const launch = () => under(burrows[2], 0, 11)
const distance = (p: Point, q: Point) => Math.hypot(q.x - p.x, q.z - p.z)

// Structural damage is append-only too. A packet from an older district
// cannot repair a wall, bring back an old cache or restart a cloud.
export function validDamage(before: Journey['damage'], next: Journey['damage']) {
  if (next === undefined) return before === undefined
  if (!next || typeof next !== 'object' || Array.isArray(next)) return false
  if (before && Object.keys(before).some((k) => !Object.hasOwn(next, k) || next[k] < before[k]))
    return false
  for (const k of Object.keys(next)) {
    // Extra suffixes are cleared piles of masonry on a large city lot.
    if (next[k] === 101 && /^[abw]\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(k)) continue
    if (!/^(?:camp|pass|dock\d?|[abgwf]\d{1,3}|[ypsl]-?\d{1,7},-?\d{1,7})\.\d{1,3}$/.test(k))
      return false
    if (!Number.isSafeInteger(next[k]) || next[k] < 1 || next[k] > 101) return false
  }
  return true
}

// Facts are append-only for the lifetime of a run. Check every new find
// against that run's world and reject a duplicate before crediting water.
// The browser simulates combat. This validates progression, not hit accuracy.
export function verifyJourney(previous: Journey, j: Journey, seed: number, p: Point): number | null {
  if (
    !j ||
    !Array.isArray(j.marks) ||
    !validDamage(previous.damage, j.damage) ||
    (j.releasedAt !== previous.releasedAt &&
      (previous.releasedAt !== undefined ||
        j.releasedAt === undefined ||
        !Number.isFinite(j.releasedAt) ||
        j.releasedAt < 0 ||
        !!released(previous))) ||
    j.marks.length < previous.marks.length ||
    j.marks.length > previous.marks.length + 24 ||
    j.marks.length > 512 ||
    previous.marks.some((key, i) => j.marks[i] !== key) ||
    typeof j.shield !== 'boolean' ||
    (j.shield && !j.marks.includes('shield')) ||
    (j.flight?.piloted && (j.marks.includes('wreck/scout') || (j.damage?.['dock.0'] ?? 0) >= 100)) ||
    (j.hooks !== undefined &&
      (typeof j.hooks !== 'boolean' ||
        !j.marks.includes('ride') ||
        (j.hooks && j.equipped !== undefined))) ||
    (j.tool !== undefined &&
      ((j.tool !== 'burner' && j.tool !== 'extractor' && j.tool !== 'beacon' && j.tool !== 'seeker') ||
        !has(j, j.tool) ||
        j.equipped !== undefined ||
        j.hooks)) ||
    (j.equipped !== undefined &&
      (!Object.hasOwn(weapons, j.equipped) || !j.marks.includes(j.equipped))) ||
    (j.defeat !== undefined &&
      !['combat', 'water of life', 'fall', 'blast', 'crash'].includes(j.defeat)) ||
    Object.keys(j).some(
      (k) =>
        ![
          'marks',
          'shield',
          'equipped',
          'tool',
          'hooks',
          'defeat',
          'flight',
          'damage',
          'releasedAt',
        ].includes(k),
    )
  )
    return null
  if (
    j.releasedAt !== previous.releasedAt &&
    !j.marks.some((k) => typeof k === 'string' && k.startsWith('strike/'))
  )
    return null
  let water = 0
  if (j.marks.length === previous.marks.length) return water
  const checked = new Set(previous.marks)
  const teachers = mentors()
  const taught: Record<Exclude<Skill, 'memory'>, Point> = {
    voice: teachers.adept,
    step: teachers.guide,
    blade: teachers.marshal,
    vault: teachers.marshal,
    ride: teachers.rider,
  }
  const sites = localBasins(seed, p.x, p.z)
  for (let i = previous.marks.length; i < j.marks.length; i++) {
    const fact = j.marks[i]
    if (typeof fact !== 'string' || checked.has(fact) || fact.length > 83) return null
    if (Object.hasOwn(supplies, fact)) {
      if (
        ![...sites.flatMap(camp), ...armory('atreides'), ...buriedLoot()].some(
          (f) => fact === f.id && distance(p, f) < 4,
        )
      )
        return null
    } else if (Object.hasOwn(taught, fact)) {
      if (distance(p, taught[fact as keyof typeof taught]) > 6) return null
    } else if (fact === 'memory') {
      if (!checked.has('voice') || !burrows.some((b) => !b.vault && distance(p, well(b)) < 4.4))
        return null
    } else if (fact.startsWith('strike/')) {
      const order = fact.slice(7)
      if (
        !isTarget(order) ||
        j.flight?.piloted ||
        hitsAircraft(j, order, scarOf(j)) !== (j.marks[i + 1] === 'wreck/scout') ||
        distance(p, launch()) > 5 ||
        [...checked].some((k) => k.startsWith('strike/'))
      )
        return null
      if (j.marks[i + 1] === 'wreck/scout') {
        checked.add(j.marks[++i])
      }
    } else if (fact.startsWith('lost/')) {
      const id = fact.slice(5)
      const [x, z] = id.split('/')[0].split(',').map(Number)
      if (
        !Number.isSafeInteger(x) ||
        !Number.isSafeInteger(z) ||
        Math.hypot(x - p.x, z - p.z) > 1630 ||
        !localBasins(seed, x, z)
          .flatMap(guardPost)
          .some((g) => g.id === id && g.role === 'guard')
      )
        return null
    } else if (fact.startsWith('fall/') || fact.startsWith('draw/')) {
      const [id] = fact.slice(5).split('@')
      const old = fallen(checked, id)
      if (fact.startsWith('draw/')) {
        if (
          fact !== 'draw/' + id ||
          checked.has('lost/' + id) ||
          !old ||
          !checked.has('extractor') ||
          distance(old, p) > 3.5
        )
          return null
        water += recovered
      } else {
        const point = fallen([fact], id)
        if (
          old ||
          !point ||
          ![point.x, point.z].every(Number.isFinite) ||
          distance(point, p) > 1260 ||
          fact !== recordFall(id, point)
        )
          return null
        const sentry = localBasins(seed, point.x, point.z)
          .flatMap(guardPost)
          .find((g) => g.id === id && g.role === 'guard')
        if (!sentry || distance(sentry, point) > 175) return null
      }
    } else {
      if (
        !/^(?:wreck\/(?:crawler|carrier|gunship)|swallowed\/crawler)(?:\/-?\d+,-?\d+)?@\d{1,10}\.\d{3}$/.test(
          fact,
        )
      )
        return null
      const [target] = fact.split('@')
      if ([...checked].some((k) => k.startsWith(target + '@'))) return null
    }
    checked.add(fact)
  }
  return water
}

// Keep a fallen patrol at the actual place they fell, even when that
// district was streamed out. Coordinates are quantized to decimetres.
export const recordFall = (id: string, p: Point) =>
  'fall/' + id + '@' + Math.round(p.x * 10) + ',' + Math.round(p.z * 10)
export function fallen(keys: Iterable<string>, id: string) {
  const prefix = 'fall/' + id + '@'
  for (const k of keys)
    if (k.startsWith(prefix)) {
      const [x, z] = k.slice(prefix.length).split(',').map(Number)
      return { x: x / 10, z: z / 10 }
    }
}

export function released(j: Journey) {
  return j.marks.find((k) => k.startsWith('strike/'))?.slice(7) as Target | undefined
}
