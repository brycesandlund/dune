import { garrison } from '../campaign/people.ts'
import { city, burrows, under, mentors, riderPost } from '../landmarks.ts'
import { guardPost, type Posting } from './patrol.ts'
import type { Basin } from '../geography.ts'

// Stable post IDs let several overlapping observer windows share one patrol.
export function posts(
  terrain: { cx: number; cz: number; sites: Basin[] },
  include: (p: Posting) => void,
) {
  garrison({ x: terrain.cx, z: terrain.cz }, include)
  for (const site of terrain.sites) {
    if (Math.hypot(site.x - terrain.cx, site.z - terrain.cz) > 1090) continue
    for (const post of guardPost(site)) include(post)
  }
  if (Math.hypot(city.x - terrain.cx, city.z - terrain.cz) < 1200) {
    include({
      id: 'marshal',
      role: 'marshal',
      variant: 1,
      ...mentors().marshal,
      weapon: 'sword',
      yaw: 1.57,
      route: [],
    })
    for (const s of [-1, 1])
      for (let k = 0; k < 6; k++) {
        const x = city.x + 93.5 + k * 49
        const z = city.z + 41.57 * s
        include({
          id: 'stall/' + s + '/' + k,
          role: 'artisan',
          variant: (k + s + 1) % 4,
          x: x + 0.61 * s,
          z,
          weapon: 'crysknife',
          yaw: s === 1 ? Math.PI : 0,
          route: [],
        })
        const a = x - 21 + 5 * ((k + 1) % 3),
          b = z - 11.7 * s
        const start = { x: a, z: b }
        const end = { x: a + 33 + 12 * (k % 4), z: b - 1.31 * s }
        include({
          id: 'buyer/' + s + '/' + k,
          role: 'artisan',
          variant: (k + 2) % 4,
          ...(s === 1 ? start : end),
          yaw: s * 1.57,
          weapon: 'crysknife',
          route: s === 1 ? [end, start] : [start, end],
        })
        if (k % 2)
          include({
            id: 'walk/' + s + '/' + k,
            role: 'artisan',
            variant: (k + 1) % 4,
            x: x - 6,
            z: city.z + s * 5,
            weapon: 'crysknife',
            yaw: s === 1 ? Math.PI : 0,
            route: [
              { x: x - 5, z: city.z - 9 * s },
              { x: x + 9, z: city.z - 12 * s },
              { x: x + 15, z: city.z + 15 * s },
              { x: x - 7, z: city.z + 11 * s },
            ],
          })
      }
    for (let k = 0; k < 5; k++) {
      const x = city.x + 82 * k + 25,
        z = city.z + (k % 2 ? 24 : -24)
      include({
        id: 'city/' + k,
        role: 'scout',
        variant: k % 4,
        x,
        z,
        weapon: 'maula',
        yaw: k % 2 ? 1.57 : -1.57,
        route: [
          { x: x + 115, z },
          { x: x + 77, z: z * 0.99 },
          { x, z },
        ],
      })
    }
  }
  for (const b of burrows) {
    if (b.vault || Math.hypot(b.x - terrain.cx, b.z - terrain.cz) > 970) continue
    // The stills are worked in pairs. Others cross the hall to the
    // basin or take water back towards the public steps.
    for (const s of [-1, 1]) {
      const point = (x: number, z: number) => under(b, x * s, z)
      const seats = [point(10.25, -2.34), point(10.1, -0.86), point(9.24, 16.8), point(9.89, 18.48)]
      for (const [i, seat] of seats.entries()) {
        include({
          id: b.name + '/steward/' + s + '/' + i,
          role: 'keeper',
          variant: (i + (s > 0 ? 1 : 2)) % 4,
          ...seat,
          weapon: 'crysknife',
          yaw: (i % 2 ? -2.43 : 0.32) * s + (b.turn === 1 ? 0 : Math.PI),
          route: [],
        })
      }
      const route = [point(3.28, -18), point(7.28, -8), point(7.7, 15), point(3.97, 22), point(1.77, 14)]
      if (s < 0) route.reverse()
      include({
        id: b.name + '/bearer/' + s,
        role: 'keeper',
        variant: s + 1,
        ...route[4],
        weapon: 'crysknife',
        yaw: 0,
        route,
      })
    }
    const sentries = [under(b, -14, 8), riderPost(b), under(b, -6, -34), under(b, 16, -7)]
    for (const [i, at] of sentries.entries())
      include({
        id: b.name + i,
        role: i === 0 && b === burrows[0] ? 'adept' : i === 1 && b === burrows[0] ? 'rider' : 'scout',
        variant: [3, 2, 1, 0][i],
        ...at,
        weapon: i === 2 ? 'maula' : 'crysknife',
        route: i < 2 ? [] : [under(b, 3, -29), under(b, 11, 4), under(b, -8, -4)],
        yaw: (i % 2 ? -0.4 : 0.4) + (b.turn === 1 ? Math.PI : 0),
      })
  }
}
