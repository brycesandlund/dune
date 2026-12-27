import { clamp, smooth } from '../geography.ts'
import type { Direction } from '../cycle.ts'
import { burrows, city, cityLevel } from '../landmarks.ts'
import type { Effect } from '../combat.ts'
import type { Listener } from '../wormSound.ts'
import { rangeTo } from './atlas.ts'
import { approach, dropShip, elapsedAt, stations, type War } from './state.ts'
import {
  barrage,
  columnAt,
  infantry,
  ranks,
  battleClock,
  flyover,
  salvoCount,
  siegeShot,
  shotInterval,
  stationFall,
} from './battle.ts'
import { bombardment, missilePosition } from './bombardment.ts'
import { defenceId, fleetAt } from './cover.ts'
import type { Journey } from '../journey.ts'

// Each listener mixes their own bearings, departures and arrivals. The
// host only transmits exceptional events, e.g. shooting down a transport.
export type Report = { kind: Effect; at: Direction; power: number }
export type FieldSound = ReturnType<typeof fieldSound>
function bearing(p: Direction, a: Direction, yaw: number) {
  const x = a.x - p.x,
    z = a.z - p.z
  return clamp(
    (x * Math.cos(yaw) - z * Math.sin(yaw)) / Math.max(4, Math.hypot(x, z, 0.64 * (p.y - a.y))),
    -0.98,
    0.98,
  )
}
// Sample the ranks as each wave starts moving. This uses the same
// transport losses, strategic holds and movement as the visible army.
export function columnCry(w: War, listener: Listener, t: number, previous: number) {
  const c = battleClock(w, t)
  if (!c.active || !(previous < t) || t - previous > 0.7 || rangeTo(listener.position, city) > 1400)
    return
  const before = battleClock(w, previous).age
  for (let wave = 0; wave < 4; wave++) {
    const at = columnAt(c.reverse, wave).start + (c.reverse ? 4 : 10)
    if (c.age < at || before >= at) continue
    const group = { x: 0, y: 0, z: 0 }
    let n = 0
    for (let i = 0; i < ranks * 3; i += 3) {
      const f = infantry(c, w, wave * ranks * 8 + i, true, t)
      if (!f || !f.pace || f.guard > 1) continue
      group.x += f.x
      group.y += f.y
      group.z += f.z
      n++
    }
    if (n < 3) continue
    group.x /= n
    group.y /= n
    group.z /= n
    return battleCry(group, listener, 455)
  }
}

// Ordinary patrols don't have scheduled waves. Require a cluster on the
// same side to start charging before committing to a single group voice.
export function squadCenter(runners: (Direction & { local: boolean })[]) {
  for (const lead of runners) {
    let x = 0,
      y = 0,
      z = 0,
      count = 0
    for (const other of runners) {
      if (other.local !== lead.local || (other.x - lead.x) ** 2 + (other.z - lead.z) ** 2 >= 39 ** 2)
        continue
      x += other.x
      y += other.y
      z += other.z
      count++
    }
    if (count >= 3) return { x: x / count, y: y / count, z: z / count }
  }
}

export function battleCry(group: Direction, listener: Listener, reach: number) {
  const p = listener.position
  const range = Math.hypot(p.x - group.x, p.y - group.y, p.z - group.z)
  if (range >= reach) return
  return {
    pan: 0.83 * bearing(p, group, listener.rotation.y),
    gain: (1 - smooth(range / reach)) / (1 + (1.4 * range) / reach),
  }
}

export function fieldSound(j: Journey, w: War, listener: Listener, t: number, previous: number) {
  const { position: p, rotation } = listener
  const dt = Math.min(0.31, Math.max(0, t - previous))
  const before = t - dt
  let weight = 0,
    pan = 0,
    metal = 0,
    beam = 0,
    pass = 0,
    pitch = 1
  let effect: Report | undefined,
    score = 0
  const rumble = (point: Direction, span: number, power: number) => {
    const k = power / (1 + Math.hypot(point.x - p.x, point.z - p.z, point.y - p.y) / span) ** 1.53
    weight += k
    pan += bearing(p, point, rotation.y) * k
  }
  const report = (kind: Effect, at: Direction, age: number, power: number) => {
    if (age < 0 || age >= dt) return
    const near = power / (61 + Math.hypot(at.x - p.x, at.z - p.z, at.y - p.y))
    if (near > score) {
      score = near
      effect = { kind, at, power }
    }
  }
  const c = battleClock(w, t)
  if (w.victory !== undefined && t - w.victory < 25 && rangeTo(p, city) < 3150) {
    const elapsed = t - w.victory
    const envelope = smooth(clamp(elapsed / 3.3)) * smooth(clamp((25 - elapsed) / 6))
    for (let wing = 0; wing < 3; wing++) {
      const leader = flyover(elapsed, wing, 0)
      const radial = p.x - leader.x
      const distance = Math.hypot(radial, p.z - leader.z, p.y - leader.y)
      const weight = envelope / (1 + (distance / 247) ** 2)
      rumble(leader, 221, weight * 1.97)
      if (weight > pass) {
        pitch = 1 + (0.244 * radial) / Math.max(25, distance)
        pass = weight
      }
    }
  } else if (c.active && rangeTo(p, city) < 3150) {
    const { age, now } = c
    const origin = w.rallyAt ?? w.invasion
    const gate = { x: city.x + 380, y: 190, z: city.z }
    const power = smooth(clamp(age / 12)) * smooth(clamp((224 - age) / 31))
    rumble(gate, 635, power * 2.13)
    if (!c.reverse) {
      for (const round of bombardment) {
        const since = now - round.impact
        if (since < -round.duration || since > 2.4) continue
        const at = missilePosition(round, since)
        if (since < 0) {
          const power = smooth(clamp((since + round.duration) / 2))
          rumble(at, 136, 0.85 * round.scale * power)
          report('shield', at, since + round.brake, 2.21 * round.scale)
        } else {
          report(round.primary ? 'crash' : 'blast', round.to, since, 3.67 * round.scale)
          rumble(round.to, 272, round.scale * 1.6 * (1 - smooth(since / 2.4)))
        }
      }
    }
    const end = Math.floor(now / shotInterval)
    for (let i = Math.max(0, end - 13); i <= end; i++) {
      const shot = barrage(c, i)
      if (!shot) continue
      if (
        shot.gun &&
        (j.damage?.[defenceId(fleetAt(w, t), (i * 7) % stations.length) + '.0'] ?? 0) >= 100
      )
        continue
      const loss = j.marks.find((k) => k.startsWith('wreck/' + shot.ship + '@'))
      if (loss && Number(loss.split('@')[1]) < origin + shot.start) continue
      report(shot.gun ? 'lasgun' : 'launcher', shot.from, now - shot.start, shot.gun ? 2.51 : 3.24)
      if (!shot.gun) report('blast', shot.to, now - shot.start - shot.duration, 1.46)
    }
    for (const [i, at] of stations.entries())
      report('crash', { ...at, y: cityLevel + 3 }, now - elapsedAt(w, stationFall(i)), 1.91)
    // A moving line of steel, with the loudest clashes at the rank
    // currently locking blades on the avenue.
    for (let line = 0; line < 4; line++) {
      const { front, start } = columnAt(c.reverse, line)
      const since = age - start - 18
      if (since < 0 || since > 40) continue
      const n = Math.floor((t + line * 0.081) * 5.21)
      const x = city.x + front + Math.sin(n * 21.13) * 14
      const at = { x, y: cityLevel + 1.24, z: city.z + Math.cos(n * 7.25) * 17 }
      const next = rangeTo(p, at)
      metal = Math.max(metal, smooth(clamp((174 - next) / 155)) * clamp((175 - p.y) / 105))
      if (next < 86) report(n % 3 ? 'sword' : 'shield', at, t + line * 0.081 - n / 5.21, 1.35)
    }
  }
  for (const pin of w.patrols) {
    const a = dropShip(pin, t)
    if (a.age >= 48 || a.age < 0 || rangeTo(p, a) > 1320) continue
    const loss = j.marks.find((k) => k.startsWith('wreck/' + pin.id + '@'))
    if (loss) {
      report('crash', a, t - Number(loss.split('@')[1]), 1.52)
      continue
    }
    rumble(a, 168, 1.8 * smooth(clamp(a.age / 2)) * smooth(clamp((48 - a.age) / 7)))
  }
  const siege = w.siege
  if (siege && rangeTo(p, burrows[siege.index]) < 2510) {
    const loss = siege.stopped ?? siege.sunk
    const pos = approach(siege, loss ?? t)
    if (loss === undefined) rumble(pos, 633, 2.57)
    else report('crash', pos, t - loss, 2.66)
    for (let i = 0; i < salvoCount(siege); i++) {
      const shot = siegeShot(siege, i)
      if (!shot) continue
      report('launcher', shot.from, t - siege.at - shot.start, 4.37)
      report('blast', shot.to, t - siege.at - shot.start - shot.duration, 1.76)
    }
    if (siege.razed) report('crash', { ...burrows[siege.index], y: 30 }, t - siege.razed, 3.42)
  }
  if (w.ambush && rangeTo(w.ambush.site, p) < 1250) {
    const a = t - w.ambush.at
    const source = { ...w.ambush.site, y: 42 }
    beam = (smooth(clamp(a * 4)) * smooth(clamp((16 - a) * 4))) / (1 + rangeTo(source, p) / 316)
    report('cutter', source, a, 4.65)
    report('cutter', source, a - 3.44, 4.65)
    report('crash', source, a - 16, 2.13)
    rumble(source, 241, beam * 1.17)
  }
  for (const charge of w.burners)
    if (rangeTo(p, charge) < 805) report('blast', charge, t - charge.at, 1.67)
  return {
    power: Math.min(1.45, weight),
    pan: pan / Math.max(0.05, weight),
    metal,
    beam,
    pass,
    pitch,
    effect,
  }
}
