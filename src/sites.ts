import { ridgeHeight } from './terrain.ts'
import { cellSeed, rand } from './geography.ts'

// One full survey post per district. The old central ridge is now a
// destination, with its original post and five separately recoverable tools.
export function station(seed: number, i: number, j: number) {
  const rng = rand(cellSeed(seed ^ 5892, i, j))
  if (i === 0 && j === 0) return { x: 8 + Math.round(6 * rng()), z: 122 + Math.round(8 * rng()) }
  return { x: i * 440 + Math.round(rng() * 260 - 130), z: j * 440 + Math.round(rng() * 260 - 130) }
}
export const reserve = 0.28

export const labels = {
  chronometer: 'Chronometer',
  paracompass: 'Paracompass',
  hydration: 'Hydration monitor',
  thumper: 'Thumper',
  scope: 'Field scope',
}
export type Instrument = keyof typeof labels
const instruments = Object.keys(labels) as Instrument[]

export function equipment(found: string[]) {
  // Original, unprefixed district IDs still represent water posts.
  return {
    thermometer: found.some((key) => !key.includes(':')),
    chronometer: found.some((key) => key.startsWith('chronometer:')),
    paracompass: found.some((key) => key.startsWith('paracompass:')),
    hydration: found.some((key) => key.startsWith('hydration:')),
    thumper: found.some((key) => key.startsWith('thumper:')),
    scope: found.some((key) => key.startsWith('scope:')),
  }
}
export type Equipment = ReturnType<typeof equipment>

export interface Site {
  id: string
  x: number
  z: number
  item?: Instrument
}

// Spread the ridge instruments along a broad fan inside the survey grid.
function ridgeCaches(seed: number, post: Site, rng: () => number) {
  const height = ridgeHeight(seed)
  const eye = height(post.x, post.z) + 1.7
  // Draw from the original pool first so existing runs keep their three
  // ridge finds, then place the two active tools on the return slopes.
  const order: Instrument[] = ['chronometer', 'paracompass', 'hydration']
  return [-1.4, Math.PI, 1.4, -2.25, 2.25].map((sector) => {
    if (!order.length) order.push('thumper', 'scope')
    const item = order.splice(Math.floor(rng() * order.length), 1)[0]
    let best = -Infinity
    let x = 0,
      z = 0
    for (let n = 0; n < 18; n++) {
      const angle = sector + (rng() - 0.5) * 0.26
      const range = 152 + 45 * rng()
      const dx = Math.round(range * Math.sin(angle))
      const dz = Math.round(range * Math.cos(angle))
      const flag = height(post.x + dx, post.z + dz) + 2.2
      let clearance = Infinity
      for (let step = 1; step < 24; step++) {
        const t = step / 24
        clearance = Math.min(
          clearance,
          eye + (flag - eye) * t - height(post.x + dx * t, post.z + dz * t),
        )
      }
      if (clearance > best) {
        best = clearance
        x = post.x + dx
        z = post.z + dz
      }
      if (best > 1) break
    }
    return { id: item + ':' + post.id, item, x, z }
  })
}

export function district(seed: number, i: number, j: number): Site[] {
  const post = { id: i + ',' + j, ...station(seed, i, j) }
  const rng = rand(cellSeed(seed ^ 0x39127, i, j))
  if (!i && !j) return [post, ...ridgeCaches(seed, post, rng)]
  // A single outlying cache gives travelers another chance to find gear.
  const item = instruments[Math.floor(rng() * instruments.length)]
  const x = 440 * i + (rng() < 0.5 ? -1 : 1) * Math.round(165 + 30 * rng())
  const z = 440 * j + Math.round(340 * rng() - 170)
  const sites: Site[] = [post, { id: item + ':' + post.id, item, x, z }]
  // Some districts have a second water survey. Pick the emptiest
  // quadrant, keeping a margin from the next district and its supplies.
  if (rng() < 0.7) {
    let best = 0
    for (const s of [-1, 1])
      for (const d of [-1, 1]) {
        const a = i * 440 + s * Math.round(111 + 48 * rng())
        const b = j * 440 + d * Math.round(111 + 48 * rng())
        const gap = Math.min(Math.hypot(a - post.x, b - post.z), Math.hypot(a - x, b - z))
        if (gap > best) {
          best = gap
          sites[2] = { id: post.id + ',water', x: a, z: b }
        }
      }
  }
  return sites
}
