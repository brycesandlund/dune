import { cache, emplacements, defenceId, fleetAt, overrun } from './cover.ts'
import { wildlife } from './fauna.ts'
import type { FieldLife } from './fieldLife.ts'
import { outposts } from './refuge.ts'
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture'
import { Vector2 } from '@babylonjs/core/Maths/math.vector'
import type { Direction } from '../cycle.ts'
import type { Journey } from '../journey.ts'
import type { Works } from '../works/scene.ts'
import type { Terrain } from '../terrain.ts'
import {
  aircraftCount,
  batteryAim,
  barrage,
  battleClock,
  flightLine,
  flyover,
  shotInterval,
  stationFall,
  salvoCount,
  siegeShot,
  type Clock,
} from './battle.ts'
import { bombardment, missilePosition } from './bombardment.ts'
import { batches } from './batches.ts'
import { parade } from './march.ts'
import { ordnance } from './ordnance.ts'
import { monitor, transport, skiff, gunBase, antiAir, penetrator } from './ships.ts'
import { stormExposure, type stormAt } from '../storm.ts'
import { approach, escort, elapsedAt, dropShip, stations, type War } from './state.ts'
import { burrows, city, cityLevel, under } from '../landmarks.ts'
import { clamp, smooth, rand, cellSeed } from '../geography.ts'
import { rangeTo } from './atlas.ts'
import { sides } from '../works/model.ts'
import { stoneBurner } from '../works/lockers.ts'

export function campaignView(
  scene: Scene,
  shader: ShaderMaterial,
  j: Journey,
  terrain: Terrain,
  works: Works,
  grain: BaseTexture,
  air: ShaderMaterial,
  life: FieldLife,
) {
  const { make, finish } = batches(scene, shader)
  const animals = wildlife(make, life)
  const { draw, descent, crew, raiders, fallen } = parade(make, life)
  const refuge = outposts(make, terrain)
  const fx = ordnance(scene, grain)
  const landing = make('descent carriers', transport, 34)
  const siege = make('siege monitor', monitor, 4)
  const casings = make('orbital penetrators', penetrator, 16, false)
  const artillery = make('battery', gunBase, 11)
  const turret = make('twin repeaters', antiAir, 11)
  const fleet = {
    iron: make('lances', () => skiff('iron'), 300, false),
    legion: make('legion', () => skiff('legion'), 115, false),
    hawk: make('air guard', () => skiff('hawk'), 120, false),
    tribes: make('desert wings', () => skiff('tribes'), 240, false),
  }
  const armada = new Vector2()
  const devices = make('burner', stoneBurner, 40)
  const wrecks = new Map<string, number>()
  let seen = 0
  function cityBattle(w: War, t: number, p: Direction, c: Clock, dimFlash: boolean) {
    const { age, now } = c
    const near = rangeTo(p, city)
    if (c.active && !c.reverse && near < 6300) {
      armada.set(
        age,
        smooth(clamp(age / 8)) * smooth(clamp((220 - age) / 34)) * smooth(clamp((6300 - near) / 1950)),
      )
    }
    // The falling column can be seen well before the detailed street battle.
    if (c.active && !c.reverse && w.victory === undefined && near < 6100) {
      for (const round of bombardment) {
        const relative = now - round.impact
        if (relative < -round.duration || relative > 7.5) continue
        if (relative < 0) {
          const v = missilePosition(round, relative)
          casings.put(
            v.x,
            v.y,
            v.z,
            Math.atan2(round.dx, round.dz),
            round.casing,
            Math.atan(Math.hypot(round.dx, round.dz)),
          )
        }
        fx.penetration(round, relative, dimFlash)
      }
    }
    if (near > 2675) return
    const fleetId = fleetAt(w, t)
    for (const [i, at] of stations.entries()) {
      if (works.destroyed(at.x, at.z)) continue
      const y = cityLevel
      const fall = stationFall(i)
      const burning = c.active && !w.victory && age > fall
      const post = emplacements[i]
      const destroyed =
        overrun(w, t, i) ||
        !works.fixture(defenceId(fleetId, i), post[0], post[0].a, post[0].b, post[0].h)
      const use = destroyed ? -1.66 : 0
      artillery.put(at.x, y + use, at.z, 0, 1, 0, destroyed ? 0.17 : 0, 0, 0, 0, destroyed ? 0.25 : 1)
      if (!destroyed) {
        let yaw = 1.51,
          pitch = -0.06
        if (c.active) {
          const a = now * 0.33 + i
          yaw += Math.sin(a) * 0.91
          pitch = -0.844 + 0.307 * Math.cos(a * 1.9)
          // Track the next gunner solution before the projectile leaves.
          for (
            let k = Math.floor((now - 0.31) / shotInterval);
            k <= Math.floor((now + 2.44) / shotInterval);
            k++
          ) {
            if (k % 3 !== 1 || (k * 7) % stations.length !== i) continue
            const shot = barrage(c, k)
            if (!shot) continue
            const track = batteryAim(at, shot.to, k)
            const turn = smooth(clamp((now - shot.start + 2.44) / 1.84))
            const delta = track.yaw - yaw
            yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * turn
            pitch += (track.pitch - pitch) * turn
            if (now >= shot.start && now < shot.start + 0.27) {
              pitch -= 0.058 * Math.sin(((now - shot.start) / 0.27) * Math.PI)
            }
          }
        }
        turret.put(at.x, y + 5.68, at.z - 1.31, yaw, 1, pitch)
      }
      if (burning) {
        const hit = { ...at, y: y + 4.53 }
        fx.fire(hit, now - elapsedAt(w, fall), i, 21)
        fx.blaze(hit, now, i, 10 + 3 * (i % 3))
      } else if (!overrun(w, t, i)) {
        const team = fleetId === 2 ? 'tribes' : fleetId === 1 ? 'iron' : 'hawk'
        for (let k = 1; k < post.length; k++) {
          const q = post[k]
          if (works.fixture(defenceId(fleetId, i, k), q, q.a, q.b, q.h))
            fleet[team].put(q.x, q.y + 1.68, q.z, Math.PI * 0.48, 0.92)
        }
      }
    }
    if (w.victory !== undefined) {
      if (t - w.victory > 25) return
      // Three chevrons bank across the court, clearing the roof of the
      // palace and departing above the gate. No combat after surrender.
      const elapsed = t - w.victory
      for (let k = 0; k < 3; k++)
        for (let l = -5; l <= 5; l++) {
          const { path, x, y, z } = flyover(elapsed, k, l)
          fleet.tribes.put(
            x,
            y,
            z,
            Math.PI / 2,
            1.14,
            0.41 * Math.sin((path - 1.5) * 0.682),
            0.27 * Math.sin(0.6 * path),
            0.262 * Math.sin(t * 29 + 0.56 * l),
          )
          fx.flare({ x: x - 6, y, z }, 13, 1.03, [0.58, 0.74, 1])
        }
      return
    }
    if (!c.active) return
    for (let i = 0; i < aircraftCount; i++) {
      const f = flightLine(c, i)
      if (!f) continue
      const drop = f.scale > 3
      const sink = t - (wrecks.get(f.id) ?? Infinity)
      if (sink > 0.0) {
        fx.fire(f, sink, i, drop ? 28 : 12)
        if (sink > 2.8) continue
      }
      const dt = Math.max(0, sink)
      const y = f.y - dt * dt * 22
      if (drop) landing.put(f.x, y, f.z, f.yaw, 1.42, f.pitch, f.bank * 0.14 + dt * 0.74)
      else
        fleet[f.team].put(
          f.x,
          y,
          f.z,
          f.yaw,
          f.scale,
          f.pitch + dt * 0.54,
          f.bank + dt * 3.3,
          0.213 * Math.sin(t * 27 + i),
        )
      if (f.wreck > 0.0 && y <= 18) fx.fire(f, f.wreck * 0.28, i, 11, 1, 4)
      if (f.wreck > 0.0 || sink > 0.0) {
        for (let j = 0; j < 5; j++)
          fx.puff(
            { x: f.x, y: y + j * 7, z: f.z },
            8.5 + j,
            11,
            1,
            now,
            i,
            j === 0 ? 1 : 0.12,
            [1, 0.66, 0.31],
            0.784,
          )
      } else {
        const back = {
          x: f.x - Math.sin(f.yaw) * 5 * f.scale,
          y: y - 0.71,
          z: f.z - Math.cos(f.yaw) * 5 * f.scale,
        }
        fx.flare(
          back,
          f.scale * (drop ? 9.8 : 10.5),
          drop ? 1.45 : 1.88,
          f.team === 'iron' || f.team === 'legion' ? [1, 0.48, 0.125] : [0.46, 0.79, 0.94],
        )
      }
    }
    // Use absolute travel times for projectile tails and ground impacts.
    const end = Math.floor(now / shotInterval)
    for (let i = Math.max(0, end - 29); i <= end; i++) {
      const shot = barrage(c, i)
      if (shot?.gun && (j.damage?.[defenceId(fleetId, (i * 7) % stations.length) + '.0'] ?? 0) >= 100)
        continue
      if (!shot || (wrecks.get(shot.ship) ?? Infinity) < t - (now - shot.start)) continue
      fx.rocket(shot.from, shot.to, now - shot.start, shot.duration, i, shot.gun)
    }
    if (age > 41 && age < 212) {
      for (let i = 0; i < 9; i++) {
        const at = i * 13.4 + 43
        if (age < at || age > at + 61) continue
        const x = city.x + 443 - 47 * i,
          z = city.z + (i % 2 ? -1 : 1) * (57 + Math.abs(Math.cos(i)) * 47)
        const hit = { x, y: cityLevel + 12, z }
        fx.fire(hit, now - elapsedAt(w, at), i + 23, 21)
        fx.blaze(hit, now, i + 3, 12 + 4 * Math.cos(i))
      }
    }
  }
  function deployments(w: War, t: number, p: Direction, dimFlash: boolean, night: number) {
    const s = w.siege
    if (s) {
      const b = burrows[s.index]
      const a = approach(s, s.stopped ?? s.sunk ?? t),
        fall = t - (s.stopped ?? s.sunk ?? Infinity)
      if (rangeTo(b, p) < 2640) {
        if (s.support)
          for (const side of sides) {
            const o = escort(s, t, side)
            siege.put(o.x, o.y, o.z, o.yaw, 2.07)
          }
        if (fall < 3.8) {
          const dt = Math.max(0, fall)
          siege.put(a.x, a.y - dt * dt * 17, a.z, a.yaw, 1, dt * 0.193, dt * 0.42)
        }
        for (let i = 0; i < salvoCount(s); i++) {
          const shot = siegeShot(s, i)
          if (!shot) continue
          const d = t - s.at - shot.start
          fx.rocket(shot.from, shot.to, d, shot.duration, i, false, 1.39, b.turn)
          fx.breach(shot.to, d - shot.duration, i, b.turn)
        }
        if (fall >= 0 && fall < 9) fx.fire({ x: a.x, y: Math.max(20, a.y - 34), z: a.z }, fall, 42, 117)
        if (s.razed) fx.fire({ ...under(b, 0, -117), y: b.level + 16 }, t - s.razed, 17, 93)
      }
    }
    for (const pin of w.patrols) {
      const d = dropShip(pin, t)
      const age = d.age,
        loss = t - (wrecks.get(pin.id) ?? Infinity)
      if (age < 0 || age > 48 || rangeTo(pin, p) > 1550) continue
      const fall = Math.max(0, loss)
      if (fall < 2.66)
        landing.put(
          d.x,
          d.y - fall * fall * 13,
          d.z,
          d.yaw,
          1,
          -0.17 * clamp((age - 32) / 14),
          fall * 0.51,
        )
      if (loss >= 0) fx.fire(pin, loss, 51, 24)
      if (age >= 13 && age <= 37 && loss < 1) {
        const force = clamp((age - 13) / 4) * clamp((37 - age) / 4)
        // The wash slips down the dune instead of hanging at the
        // altitude of the landing marker. Accelerate out, then settle.
        for (let i = 0; i < 28; i++) {
          const a = i * 2.41
          const phase = (age * 0.42 + i * 0.317) % 1
          const r = 2.81 + (1 - (1 - phase) ** 2) * (13 + Math.sin(i * 1.31) * 6.2)
          const x = pin.x + Math.sin(a) * r,
            z = pin.z + Math.cos(a) * r
          const y = terrain.sample(x, z) + 0.36 + 0.87 * phase
          fx.puff(
            { x, y, z },
            4.6 + 5 * phase,
            1.29 + phase * 2.24,
            5,
            age,
            i,
            0,
            [0.843 - 0.59 * night, 0.605 - 0.41 * night, 0.391 - 0.198 * night],
            0.48 * force * Math.sin(phase * Math.PI),
          )
        }
        fx.flare({ ...d, y: d.y - 5.3 }, 5.6, 1.17)
      }
    }
    for (const m of works.sounds) if (!m.stopped && rangeTo(p, m) < 742) crew(w, t, m)
    if (w.ambush) {
      const a = w.ambush
      const k = t - a.at
      const m = works.sounds.find((m) => m.id === a.id)
      if (m && k >= 0 && k < 30) {
        for (const s of sides) {
          const pos = { x: a.site.x + 175 * s, z: a.site.z - 188 }
          const src = { ...pos, y: terrain.sample(pos.x, pos.z) + 1.52 }
          const aim = {
            x: m.x + Math.sin(k * 0.51) * 9 + 19 * s,
            y: m.y + (m.heavy ? 38 : 15) + 3 * Math.cos(k),
            z: m.z - (m.heavy ? 19 : 12),
          }
          const active = raiders(a, s, k, aim, (x, z) => terrain.sample(x, z))
          if (active && k < 16 && k > (s + 1) * 1.72) {
            fx.trail(src, aim, 1.01, 1.84, [0.62, 0.94, 1])
            fx.flare(aim, 26, 2.37, [0.6, 0.86, 1])
          }
          if (active && k > (s + 1) * 2.07) {
            fx.fire(aim, k - (s + 1) * 2.07, 45, 14)
            fx.blaze(aim, t, 79 + s, 8 + 4 * clamp(k / 13))
          }
        }
        if (m.stopped) fx.fire({ ...m, y: m.y + 14.1 }, k - 16, 71, 48)
      }
    }
    for (const b of w.burners) {
      const age = t - b.at
      if (age < 0) {
        devices.put(b.x, b.y - 0.05, b.z, 0, 1.86)
        fx.flare({ ...b, y: b.y + 0.39 }, 1.25, Math.cos(6.28 * age) * 0.545 + 0.647)
      } else if (dimFlash) {
        fx.dust(b, age, 51, 11 + age * 7, 0.54 * clamp(1 - age / 5))
      } else {
        fx.fire(b, age, 51, 23)
        fx.flare(b, 261 * clamp(age * 13), Math.max(0, 7 - age * 4.9), [1, 0.993, 0.957])
      }
    }
  }
  return (
    t: number,
    p: Direction,
    night: number,
    weather: ReturnType<typeof stormAt>,
    dimFlash: boolean,
  ) => {
    const w = j.war
    armada.set(0, 0)
    const gust = stormExposure(weather, p.z, p.x).wind
    fx.begin(p, night, gust)
    life.update(t, [p], w, !w, wrecks)
    animals(p, t, gust)
    if (w) {
      if (seen > j.marks.length) {
        seen = 0
        wrecks.clear()
      }
      for (; seen < j.marks.length; seen++) {
        const mark = j.marks[seen]
        if (!mark.startsWith('wreck/')) continue
        const [id, at] = mark.slice(6).split('@')
        wrecks.set(id, Number(at))
      }
      const c = battleClock(w, t)
      const store =
        rangeTo(p, cache) < 1480 &&
        works.fixture('pass', { ...cache, y: terrain.sample(cache.x + 0.96, cache.z) }, 0.67, 1.41, 1.01)
      refuge(w, p, store, fx, t, night, j.damage)
      fallen(p, t)
      draw(w, t, p, c, (v, i) => fx.duel(v, c.now, i), fx.contact)
      descent(
        w,
        t,
        (x, z) => terrain.sample(x, z),
        (id) => wrecks.get(id) ?? Infinity,
      )
      cityBattle(w, t, p, c, dimFlash)
      deployments(w, t, p, dimFlash, night)
    }
    air.setVector2('armada', armada)
    finish(works.casters)
    fx.finish()
    return fx.lights
  }
}
