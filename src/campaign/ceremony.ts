import { Model, brass, type Paint, type V, shade, sides } from '../works/model.ts'
import { clamp, smooth } from '../geography.ts'
import { escortAt } from './population.ts'
import type { FieldLife } from './fieldLife.ts'
import { city, cityLevel } from '../landmarks.ts'
import type { Pool, Batch } from './batches.ts'
import { standard, type War } from './state.ts'

type Banner = ReturnType<typeof standard>
const hues: Record<Banner, Paint> = {
  Atreides: [0.041, 0.172, 0.147, 4],
  Harkonnen: [0.366, 0.022, 0.013, 4],
  Fremen: [0.037, 0.158, 0.25, 4],
}

// One continuous folded hanging. The emblems are woven into the face
// itself, so no two sheets compete for depth in the wind.
function hanging(house: Banner) {
  const m = new Model()
  const main = hues[house],
    gold: Paint = [0.883, 0.536, 0.195, 4],
    light: Paint = [0.921, 0.806, 0.57, 4]
  const thread = house === 'Harkonnen' ? ([0.039, 0.026, 0.023, 4] as Paint) : light
  const warp = 48,
    weft = 68
  const point = (i: number, j: number): V => {
    const u = i / warp,
      v = j / weft
    return [
      0.31 * Math.cos(u * 32 - v * 1.87) +
        0.122 * Math.cos(54 * u + 0.7 * v) -
        0.103 * Math.cos(8 * u + 3 * v),
      -v * (27 + 1.13 * Math.sin(u * Math.PI) ** 5),
      (u - 0.5) * 14,
    ]
  }
  const pattern = (u: number, v: number): Paint => {
    const a = Math.abs(u)
    if (a > 0.96 || v < 0.035 || v > 0.957 || (a > 0.795 && a < 0.844)) return gold
    if (a > 0.87 && Math.floor(v * 52) & 1) return light
    if (a > 0.777) return main
    if (house === 'Fremen') {
      const dune = v + 0.044 * Math.sin(4.81 * u + 1.3)
      if (u * u + ((v - 0.473) * 4) ** 2 < 0.073) return gold
      if (
        (dune > 0.56 && dune < 0.585) ||
        (dune > 0.627 && dune < 0.646) ||
        (dune > 0.687 && dune < 0.708)
      )
        return thread
      if (a < 0.017 || (Math.abs(a - 0.38) < 0.013 && (v < 0.31 || v > 0.77))) return gold
    } else if (house === 'Harkonnen') {
      if (v > 0.35 && v < 0.64 && (a < 0.386 || (a < 0.617 && v > 0.457 && v < 0.54))) return thread
      if (
        ((v > 0.24 && v < 0.46) || (v > 0.55 && v < 0.76)) &&
        Math.abs((Math.abs(v - 0.5) - 0.063) * 2 + a - 0.717) < 0.12
      )
        return thread
    } else {
      if (a < 0.062 && v > 0.29 && v < 0.71) return gold
      if (v > 0.47 - a * 0.27 && v < 0.59 - a * 0.392 && a < 0.683) return thread
      if (v > 0.614 - a * 0.29 && v < 0.682 - a * 0.311 && a < 0.42) return thread
    }
    return main
  }
  m.rail(brass, [0, 0.17, -7.88], [0, 0.17, 7.88], 0.24, 8)
  for (let i = 0; i < warp; i++)
    for (let j = 0; j < weft; j++) {
      const dye = shade(
        pattern((2 * (i + 0.5)) / warp - 1, (j + 0.5) / weft),
        0.92 + 0.11 * Math.sin(0.65 * i),
      )
      dye[3] = 4 + 16 * 16
      m.face(dye, point(i, j), point(i, j + 1), point(i + 1, j + 1), point(i + 1, j))
    }
  return m
}
export function procession(make: Pool, escort: Batch, flags: Record<Banner, Batch>, life: FieldLife) {
  const cloth = new Map<Banner, Batch>()
  return (w: War, time: number, dx: number, dz: number) => {
    if (Math.abs(dz) > 1440 || dx < -1740 || dx > 2010) return
    const banner = standard(w, time)
    let batch = cloth.get(banner)
    if (!batch) {
      batch = make('Palace colours ' + banner, () => hanging(banner), 6)
      cloth.set(banner, batch)
    }
    const win = w.victory === undefined ? -1 : time - w.victory
    const arrival = win >= 0 ? win : banner === 'Harkonnen' ? time - w.occupied : 100
    const unfurl = 0.012 + 0.988 * smooth(clamp(arrival / 3.95))
    const t = time * 1.31
    if (!life.destroyed(city.x - 34, city.z))
      batch.put(city.x - 34, cityLevel + 32, city.z, 0, 1, 0, 0, t, unfurl)
    for (const s of sides) {
      if (!life.destroyed(city.x - 16, city.z + s * 26))
        batch.put(city.x - 16, cityLevel + 38, city.z + s * 26, 0, 0.674, 0, 0, t + 2 * s, unfurl)
      if (!life.destroyed(city.x + 546, city.z + s * 42))
        batch.put(city.x + 546, cityLevel + 73, city.z + s * 42, 0, 1.87, 0, 0, t + s * 0.57, unfurl)
    }
    if (win < 0 || dx > 580 || Math.abs(dz) > 459) return
    for (const s of sides)
      for (let i = 0; i < 24; i++) {
        const { id, x, z, yaw: angle, scale, advance } = escortAt(win, s, i)
        if (life.state.bodies[id] || life.destroyed(x, z)) continue
        const lift = win - 5 - i * 0.23
        const salute = smooth(clamp(lift / 0.64)) * smooth(clamp((17 - lift) / 4))
        const step = (advance > 0 && advance < 1 ? 1 : 0.043) * Math.sin(time * 8.23 + 0.87 * i)
        escort.put(
          x,
          cityLevel,
          z,
          angle,
          scale,
          0,
          0,
          step,
          salute * (0.76 + 0.066 * Math.sin(4 * lift)),
          salute * 0.71,
        )
        if (i % 6 === 0) flags.Fremen.put(x, cityLevel, z + s * 0.88, -1 + s * 0.32, 0.74, 0, 0, t + i)
      }
  }
}
