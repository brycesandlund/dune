import { rand, cellSeed, smooth, clamp } from '../geography.ts'
import { START, type Direction } from '../cycle.ts'
import { urbanFoundation, chamber } from '../landmarks.ts'
import type { Habitat, Quarry } from './fieldLife.ts'
const tau = 2 * Math.PI
export type Startle = { at: number; yaw: number; x: number; z: number }
export type Animal = Quarry & {
  kind: 'mouse' | 'fox' | 'hawk'
  pitch: number
  bank: number
  twitch: number
  turn: number
  foot: number
  range: number
}

type Den = { id: string; x: number; z: number; phase: number; yaw: number; scale: number; fox: boolean }
// Thin existing colonies and thermals without rerolling species, paths or IDs.
function inhabited(seed: number, i: number, j: number) {
  return cellSeed(seed, i, j) >>> 0 < 0.4 * 4294967296
}
function dens(seed: number, cx: number, cz: number) {
  const list: Den[] = []
  for (let i = cx - 3; i <= cx + 3; i++)
    for (let j = cz - 3; j <= cz + 3; j++) {
      // Sparse, stable pockets. Keep the same den positions as before.
      if (rand(cellSeed(seed ^ 0x34ab53, i, j))() > 0.18 || !inhabited(seed, i, j)) continue
      const pick = rand(cellSeed(seed + 19712, i, j))
      const x = (i + pick()) * 51,
        z = (j + pick()) * 51
      if (urbanFoundation(x, z) || chamber(x, z)) continue
      const fox = pick() < 0.182
      const brood = fox || pick() < 0.84 ? 1 : 2
      for (let k = 0; k < brood; k++)
        list.push({
          id: 'den/' + i + ',' + j + '/' + k,
          x: x + pick() * 5,
          z: z + pick() * 5,
          phase: pick() * 41,
          yaw: pick() * tau,
          scale: 0.79 + 0.38 * pick(),
          fox,
        })
    }
  // One known burrow for the wildlife lookout.
  list.push({ id: 'lookout/mouse', x: -4.03, z: 109.66, phase: 0, yaw: -2.41, scale: 1.14, fox: false })
  return list
}

// Paths follow the world clock. Only the server starts an escape in a
// shared world. Publish the initial heading once, then reconstruct the arc
// for every observer, including someone who joined halfway through it.
export class Wildlife {
  private cells = new Map<string, Den[]>()
  readonly visible = new Map<string, Animal>()
  update(
    seed: number,
    time: number,
    works: Habitat,
    nearby: Direction[],
    flights: Record<string, Startle>,
    bodies: Record<string, unknown>,
    authoritative: boolean,
  ) {
    this.visible.clear()
    if (authoritative)
      for (const [id, q] of Object.entries(flights)) if (time - q.at > 15) delete flights[id]
    const elapsed = time - START
    for (const p of nearby) {
      const cx = Math.floor(p.x / 51),
        cz = Math.floor(p.z / 51)
      const key = cx + ',' + cz
      let samples = this.cells.get(key)
      if (!samples) {
        if (this.cells.size >= 96) this.cells.delete(this.cells.keys().next().value!)
        this.cells.set(key, (samples = dens(seed, cx, cz)))
      }
      for (const d of samples) {
        const { id } = d
        if (bodies[id] || this.visible.has(id)) continue
        const fox = d.fox,
          reach = fox ? 102 : 42
        const r = (d.x - p.x) ** 2 + (d.z - p.z) ** 2
        if (r > reach * reach || works.destroyed(d.x, d.z)) continue
        const t = elapsed + d.phase,
          pace = fox ? 11.95 : 6.3
        const phase = (t / pace) % 1
        const move = smooth(clamp((phase - 0.58) / 0.42))
        const run = Math.sin(move * Math.PI)
        const home = Math.floor(t / pace)
        const arc = (home + move) * 2.431
        const step = fox ? 6.4 : 1.517
        let x = d.x + step * Math.sin(arc),
          z = d.z + step * (Math.cos(arc) - 1)
        const y = works.floor(x, z)
        let yaw = d.yaw + arc + 0.117 * Math.sin(t * 1.7)
        const along = 1 - smooth(clamp((phase - 0.89) / 0.11))
        yaw +=
          Math.atan2(Math.sin(Math.PI / 2 - d.yaw), Math.cos(Math.PI / 2 - d.yaw)) *
          smooth(clamp((phase - 0.54) / 0.09)) *
          along
        let distance = Infinity
        let from = p
        for (const q of nearby) {
          const k = (x - q.x) ** 2 + (z - q.z) ** 2 + (y - q.y + 1.5) ** 2
          if (k < distance) {
            distance = k
            from = q
          }
        }
        let flee = flights[id]
        if (authoritative && !flee && distance < (fox ? 7.6 : 2.07) ** 2) {
          flee = { at: time, yaw: Math.atan2(x - from.x, z - from.z), x, z }
          flights[id] = flee
        }
        let speed = run
        if (flee) {
          const dt = Math.max(0, time - flee.at)
          const burst = smooth(clamp(dt / (fox ? 2.26 : 1.49)))
          const length = burst * (fox ? 12.6 : 4.61)
          const a = flee.yaw + 0.262 * Math.sin(7.6 * burst)
          const goalX = flee.x + Math.sin(a) * length
          const goalZ = flee.z + Math.cos(a) * length
          const back = smooth(clamp((dt - 7) / (fox ? 6 : 4)))
          yaw += Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)) * smooth(clamp(dt / 0.16)) * (1 - back)
          const homeAngle = Math.atan2(x - goalX, z - goalZ) - yaw
          yaw +=
            Math.atan2(Math.sin(homeAngle), Math.cos(homeAngle)) *
            smooth(clamp(13 * back)) *
            smooth(clamp(12 * (1 - back)))
          x = goalX + (x - goalX) * back
          z = goalZ + (z - goalZ) * back
          speed = Math.max(Math.sin(Math.PI * burst), Math.sin(Math.PI * back), back * run)
        }
        const foot = speed * Math.sin(t * (fox ? 18 : 15))
        const jump = fox ? 0.044 * foot * foot : 0.133 * speed * Math.abs(Math.sin(t * 10.5))
        const sn = Math.sin(yaw),
          cs = Math.cos(yaw),
          l = fox ? 0.29 : 0.076
        const forward = works.floor(x + sn * l, z + cs * l) - works.floor(x - sn * l, z - cs * l)
        const across = works.floor(x + cs * l, z - sn * l) - works.floor(x - cs * l, z + sn * l)
        const grade = Math.hypot(forward, across)
        if (grade > l * 2.44) continue
        const pitch = -Math.atan2(forward, 2 * l)
        const bank = Math.atan2(across * Math.cos(pitch), 2 * l)
        const scale = d.scale * smooth(clamp((l * 2.44 - Math.abs(grade)) / (l * 0.67)))
        if (scale < 0.05) continue
        this.visible.set(id, {
          id,
          kind: fox ? 'fox' : 'mouse',
          x,
          y: (flee ? works.floor(x, z) : y) + jump + (fox ? 0.008 : 0.002),
          z,
          yaw,
          scale,
          pitch: pitch + speed * (fox ? 0.061 * foot : 0.35),
          bank,
          twitch: 0.079 + 0.07 * Math.sin(t * 3.8),
          turn: 0.219 * Math.sin(t * 4.2),
          foot,
          range: Math.sqrt(r) / reach,
        })
      }

      // Broad thermals. The shadow passes over the sand before the bird.
      const u = Math.floor(p.x / 352),
        v = Math.floor(p.z / 352)
      for (let i = u - 1; i <= u + 1; i++)
        for (let j = v - 1; j <= v + 1; j++) {
          const n = cellSeed(seed + 717, i, j)
          if (n % 7 !== 0 || !inhabited(seed, i, j)) continue
          const id = 'sky/' + i + ',' + j
          if (bodies[id] || this.visible.has(id)) continue
          const a = elapsed * 0.143 + (n % 70)
          const x = 352 * i + 65 * Math.sin(a),
            z = 352 * j + 45 + 93 * Math.cos(a)
          const r2 = (x - p.x) ** 2 + (z - p.z) ** 2
          if (r2 > 367 ** 2) continue
          const h = 68 + Math.sin(a * 0.483) * 21
          const ground = works.floor(x, z)
          const y = h + Math.max(ground * 0.83, works.floor(352 * i, 352 * j + 45), ground - 35)
          const flap =
            0.063 +
            0.49 *
              Math.sin(19.32 * elapsed + (n % 4)) *
              smooth(clamp(4 * Math.sin(elapsed * 0.83 + (n % 14)) - 2.8))

          this.visible.set(id, {
            id,
            kind: 'hawk',
            x,
            y,
            z,
            yaw: Math.atan2(65 * Math.cos(a), -93 * Math.sin(a)),
            scale: 1.17,
            pitch: 0,
            bank: -0.238,
            twitch: flap,
            turn: 0,
            foot: 0,
            range: Math.sqrt(r2) / 367,
          })
        }
    }
  }
}
