import { hallWaterKey } from '../src/provisions.ts'
import { raiderId, deckId } from '../src/campaign/population.ts'
import { Occupation } from './occupation.ts'
import { Resistance } from './resistance.ts'
import { trial } from '../src/trial/duel.ts'
import {
  disarmed,
  enlisted,
  needsOath,
  occupied,
  trialPost,
  writ,
  remnant,
} from '../src/campaign/house.ts'
import { defenceId, fleetAt, emplacements } from '../src/campaign/cover.ts'
import { city, burrows, under, chamber, shelter, riderPost } from '../src/landmarks.ts'
import { award, has, draw, fallen } from '../src/journey.ts'
import { cellSeed, clamp, rand } from '../src/geography.ts'
import { DAY, type Direction } from '../src/cycle.ts'
import {
  lastHooks,
  councilLost,
  approach,
  hostile,
  orderReady,
  chapter,
  rally,
  dropShip,
  trooper,
  strength,
  siegeEnds,
} from '../src/campaign/state.ts'
import {
  exitSand,
  council,
  landing,
  latitude,
  passage,
  rangeTo,
  inSouth,
  trail,
  type Place,
} from '../src/campaign/atlas.ts'
import { bombardment } from '../src/campaign/bombardment.ts'
import { deployed, dropPost } from '../src/campaign/people.ts'
import {
  aircraftCount,
  cliffTargets,
  barrage,
  battleClock,
  flightLine,
  hostileSide,
  infantry,
  nearCourt,
  pairs,
  shotInterval,
  salvoCount,
  siegeShot,
  type Clock,
} from '../src/campaign/battle.ts'
import type { Posting } from '../src/people/patrol.ts'
import { distance, type Hull } from '../src/combat.ts'
import { precinct } from '../src/works/caverns.ts'
import { losses } from '../src/works/machinery.ts'
import type { Room } from './room.ts'
import type { Traveller } from './character.ts'
import { checkBurners } from './equipment.ts'

function broadcast(room: Room, text: string) {
  for (const t of room.party.values()) t.note(text)
  room.dirty = true
}
export function relocate(room: Room, t: Traveller, to: Place, yaw: number) {
  const { p } = t
  if (t.riding.active) {
    const w = t.riding.active
    delete w.hooks
    w.age = Math.min(323, w.age)
    w.dive = 0.001
    t.riding.active = undefined
  }
  t.battle.cancelAttack()
  p.footing.reset()
  t.keys.clear()
  t.pressure = 0
  t.engulf = undefined
  Object.assign(p, {
    x: to.x,
    z: to.z,
    y: room.field.floor(to.x, to.z),
    yaw,
    pitch: 0.042,
    roll: 0,
    vy: 0,
    vx: 0,
    vz: 0,
    airborne: false,
    climbing: false,
    mounted: false,
    floating: false,
    bob: 0,
  })
  t.syncTarget()
  room.dirty = true
}
function liberate(room: Room) {
  const { war: w, time } = room
  w.victory = time
  w.patrols = []
  delete w.garrison
  delete w.ambush
  if (w.siege && !w.siege.razed && !w.siege.stopped) w.siege.recalled = time
  broadcast(
    room,
    w.rallyAt === undefined
      ? 'The last occupier has fallen   ·   Arrakeen is free'
      : 'The standard flies   ·   Arrakeen is free',
  )
}
export function signal(room: Room, t: Traveller) {
  const { p } = t,
    { war: w, time } = room
  if (p.airborne || p.mounted || p.floating || t.trial) return
  if (t.j.marks.includes(writ) && occupied(w, time) && !enlisted(t.j)) {
    const sponsor = room.people.get(trialPost.id)
    if (
      sponsor &&
      sponsor.hp > 0 &&
      !sponsor.footing.down &&
      distance(p, sponsor) <= 3.25 &&
      time >= t.provokedUntil
    ) {
      if (!disarmed(t.j))
        return t.note('Cycle to a harmless tool or drop your weapon, then lower your shield')
      t.silence()
      t.battle.cancelAttack()
      t.keys.clear()
      p.vx = p.vy = p.vz = 0
      t.j.marks.splice(t.j.marks.indexOf(writ), 1)
      t.beacon = undefined
      t.trial = trial(has(t.j, 'blade'))
      room.dirty = true
      return
    }
  }
  if (inSouth(p) && distance(p, { ...council, y: 9 }) < 12) {
    if (enlisted(t.j) || w.conquest !== undefined || w.victory !== undefined || councilLost(w)) {
      relocate(room, t, trail, 1.4)
      return t.note('Returned to South Pass')
    }
    if (time < w.occupied) {
      relocate(room, t, trail, 1.4)
      return t.note('The tribes hold their oath until Arrakeen falls')
    }
    const recruiting = !w.rallyAt && !w.victory
    if (recruiting) {
      if (needsOath(w, t.j)) return t.note('Seek Sura at the cistern   ·   Ask for her oath')
      w.rallyAt = time
      w.casualties = {}
      delete w.dazzled
      broadcast(room, 'The south has risen   ·   Advance on the eastern gate')
    }
    let i = 0
    for (const q of room.party.values()) {
      if (
        enlisted(q.j) ||
        (!recruiting && q !== t) ||
        q.down ||
        !inSouth(q.p) ||
        !q.online ||
        q.p.mounted
      )
        continue
      relocate(
        room,
        q,
        { x: rally[0].x + 72, z: rally[0].z + (i++ % 2 ? 1 : -1) * Math.ceil((i - 1) / 2) * 1.8 },
        -Math.PI / 2,
      )
      q.life.water = 1
    }
    return
  }
  if (!enlisted(t.j) && w.rallyAt && !w.victory) {
    const flag = rally[w.orders.length]
    if (distance(p, { ...flag, y: 9 }) > 17) return t.note('Reach the standard at ' + flag.name)
    if (!orderReady(w, time)) return t.note('Hold until the columns are in position')
    w.orders.push(time)
    if (w.orders.length === rally.length) liberate(room)
    else broadcast(room, 'Advance to ' + rally[w.orders.length].name)
    return
  }
  if (rangeTo(p, trail) < 12 && !lastHooks(w) && !enlisted(t.j) && !has(t.j, 'ride'))
    return t.note('Learn to ride from Stilgar in Sietch Tabr')
  if (rangeTo(p, trail) < 12) {
    if (lastHooks(w) || enlisted(t.j)) award(t.j, 'ride')
    const hooks = draw(t.j, 'hooks')
    const hasThumper = t.found.some((key) => key.startsWith('thumper:'))
    if (!hasThumper && award(t.j, 'pass-thumper')) t.found.push('thumper:pass')
    t.life.water = 1
    t.note(
      !hooks
        ? 'Retrieve your maker hooks before riding'
        : hasThumper || t.found.includes('thumper:pass')
          ? 'Maker hooks ready   ·   Q for thumper   ·   Click to tune'
          : 'Retrieve your thumper or find one at a red flag',
    )
    room.dirty = true
  }
}

// The closed door is also the recovery point. A player who left before
// a collapse cannot log back into a sealed hall. Victims present at
// impact must still be revived under the normal multiplayer rules.
export function clearCave(room: Room, t: Traveller, now: number, collapse?: number) {
  const { p } = t
  const i = room.war.lost.find((k) => {
    if (collapse !== undefined && collapse !== k) return false
    const b = burrows[k]
    if (chamber(p.x, p.z) === b && shelter(p.x, p.y, p.z) > 0.05) return true
    // Include the sloping tunnel between the hall and the blockfall.
    const approach = (p.z - b.z) * b.turn
    return approach >= -156 && approach <= -103 && Math.abs(p.x - b.x) < 9 && p.y < b.level + 29
  })
  if (i === undefined) return
  const b = burrows[i]
  const prone = !!t.down
  relocate(room, t, under(b, clamp((p.x - b.x) * 0.29, -6, 6), -178), b.turn === 1 ? 0 : Math.PI)
  if (collapse !== undefined) room.down(t, 'blast', now)
  else t.note(b.name + ' collapsed while you were away')
  if (prone) t.p.footing.topple(1)
}

function ruin(room: Room, index: number, now: number) {
  const b = burrows[index]
  if (b.vault || room.war.lost.includes(index)) return
  room.war.lost.push(index)
  const damage = (room.history.damage ??= {})
  damage['g' + index + '.0'] = 100
  damage[hallWaterKey(b)] = 100
  for (const box of precinct(b)) damage['g' + index + '.' + (box.part ?? 0)] = 100
  for (const [id, r] of room.field.racks) if (chamber(r.x, r.z) === b) damage[id + '.0'] = 100
  for (const r of [under(b, -7.8, -16), under(b, 10, -14)])
    damage['s' + Math.round(r.x) + ',' + Math.round(r.z) + '.0'] = 100
  room.field.syncDamage()
  for (const [id, p] of room.people)
    if (id.startsWith(b.name) || chamber(p.x, p.z) === b) {
      // As with the travellers, leave their gear outside the sealed hall.
      room.losePerson(p, under(b, clamp((p.x - b.x) * 0.29, -6, 6), -178))
    }
  for (const t of room.party.values()) clearCave(room, t, now, index)
  broadcast(
    room,
    b.name + ' has fallen   ·   ' + (room.war.sieges.length - room.war.lost.length) + ' refuges remain',
  )
}
function hull(
  id: string,
  at: Direction & { yaw: number },
  time: number,
  a: number,
  h: number,
  b: number,
  strength: number,
  title: string,
): Hull {
  return {
    id,
    site: { x: at.x, z: at.z, cos: Math.cos(at.yaw), sin: -Math.sin(at.yaw) },
    reach: Math.max(a, b) + 6,
    boxes: [{ x: 0, z: 0, a, b, low: at.y - h, high: at.y + h }],
    time,
    strength,
    title,
  }
}

export class Campaign {
  private occupation = new Occupation()
  private resistance = new Resistance()
  readonly wrecks = new Map<string, number>()
  private checked = 0
  private lastStage = ''
  private nextStrike = new WeakMap<Traveller, number>()
  private ambient = 0
  private lastAttack = 0
  private raidTime = -Infinity
  // Persist credits in the ledger itself. Replay old destruction marks
  // after restart without granting the same delay a second time.
  private losses(room: Room) {
    const { war: w, history, time } = room
    for (; this.checked < history.marks.length; this.checked++) {
      const mark = history.marks[this.checked]
      if (!/^(wreck|swallowed)\//.test(mark)) continue
      const [asset, when] = mark.slice(mark.indexOf('/') + 1).split('@')
      const at = Number(when)
      if (this.wrecks.has(asset) || !Number.isFinite(at)) continue
      this.wrecks.set(asset, at)
      if (asset.startsWith('inv-air-')) w.casualties[asset] = at
      if (!hostile(w, time) || at < w.occupied || w.lost.length === w.sieges.length) continue
      const credit = asset.startsWith('crawler')
        ? 440
        : asset.startsWith('carrier')
          ? 305
          : asset.startsWith('drop-') || asset === 'gunship'
            ? 160
            : 0
      if (!credit || w.delay >= DAY * 1.35 || history.marks.includes('interdict/' + asset)) continue
      award(history, 'interdict/' + asset)
      const add = Math.min(DAY * 1.35 - w.delay, credit)
      w.delay += add
      w.nextSiege += add
      broadcast(
        room,
        'Enemy supply line severed   ·   +' + Math.floor(add / 60) + ' min for the sietches',
      )
    }
  }
  private siege(room: Room, now: number) {
    const { war: w, seed, time, field } = room
    const roll = rand(cellSeed(seed, 731, w.attempts))
    const b = w.sieges.find((i) => !w.lost.includes(i))
    if (b !== undefined && time >= w.nextSiege && (!w.siege || w.siege.stopped || w.siege.razed)) {
      const support = w.attempts - w.lost.length >= 2
      w.siege = { at: time, id: 'siege-' + ++w.attempts, index: b, support }
      w.nextSiege = time + DAY * (0.89 + 0.35 * roll() - 0.13 * w.lost.length)
      this.raidTime = time
      broadcast(
        room,
        (support ? 'Siege fleet   ·   Evacuate ' : 'Siege ship approaching ') + burrows[b].name,
      )
    }
    const s = w.siege
    if (!s) return
    s.faces ??= cliffTargets(s, (x, z) => field.floor(x, z))
    const pos = approach(s, time)
    if (s.razed || (s.stopped !== undefined && time > s.stopped + 2.5)) {
      if (time - (s.razed ?? s.stopped!) > 34) delete w.siege
      return
    }
    const hit = this.wrecks.get(s.id)
    if (hit !== undefined && !s.support && !s.stopped) {
      s.stopped = hit
      w.nextSiege = Math.min(w.nextSiege, time + DAY * 0.31)
      broadcast(room, 'Siege broken   ·   ' + burrows[s.index].name + ' holds')
    } else if (hit === undefined && !s.stopped)
      field.hulls.push(hull(s.id, pos, time, 79, 32, 114, 8.4, 'Siege monitor'))
    else if (s.sunk === undefined && s.support) {
      s.sunk = hit
      w.nextSiege += 0.11 * DAY
      broadcast(room, 'Flagship down   ·   The outer fleet is firing   ·   Evacuate now')
    }
    // Different flight times mean a later salvo can land first.
    for (let i = 0; i < salvoCount(s); i++) {
      const v = siegeShot(s, i)
      if (!v) continue
      const impact = s.at + v.start + v.duration
      if (impact > time || impact <= this.raidTime || time - impact > 0.08) continue
      if (i % 4 === 0) field.hit(v.to, 'crash')
      this.shock(room, v.to, 38)
    }
    this.raidTime = time
    if (!s.stopped && time >= siegeEnds(s)) {
      s.razed = time
      ruin(room, s.index, now)
    }
  }
  private patrols(room: Room) {
    const { war: w, field, time, seed } = room
    if (time >= w.nextPatrol) {
      const dice = rand(cellSeed(seed, 75, ++w.sorties))
      const players = Array.from(room.party.values()).filter(
        (t) => t.online && !t.trial && !t.down && !enlisted(t.j) && !inSouth(t.p),
      )
      const mark = players[Math.floor(dice() * players.length)]
      const force = strength(w, time)
      if (mark) {
        const p = mark.p,
          radius = 100 + dice() * 67
        for (let k = 0; k < 20; k++) {
          const angle = p.yaw + (k === 0 ? (dice() - 0.5) * 1.56 : dice() * Math.PI * 2)
          const x = p.x + radius * Math.sin(angle),
            z = p.z + radius * Math.cos(angle)
          const y = field.floor(x, z)
          if (
            y > p.y + 63 ||
            Math.abs(field.floor(x + 4, z) - y) > 3.4 ||
            field.trace({ x, y: y + 1, z }, { x: 0, y: 1, z: 0 }, 48) < 48 ||
            field.destroyed(x, z)
          )
            continue
          w.patrols.push({
            id: 'drop-' + w.sorties,
            at: time,
            x,
            y,
            z,
            yaw: angle + Math.PI,
            count: Math.min(16, 5 + Math.floor(10 * force + 2 * dice())),
          })
          break
        }
      }
      w.nextPatrol = time + (mark ? (240 + 200 * dice()) * (1 - force * 0.74) : 42)
    }
    if (w.patrols.length && time - w.patrols[0].at >= 215)
      w.patrols = w.patrols.filter((a) => time - a.at < 215)
    for (const p of w.patrols) {
      const age = time - p.at
      const lost = this.wrecks.get(p.id) ?? Infinity
      if (age < 48 && time < lost)
        field.hulls.push(hull(p.id, dropShip(p, time), time, 18, 6, 14, 3, 'Patrol carrier'))
      for (let k = 0; k < p.count; k++) {
        if (!trooper(p, k, Math.min(time, lost)).landed) continue
        const id = 'lance/' + p.id.slice(5) + '/' + k
        if (room.fieldLife.state.bodies[id]) continue
        const post = dropPost(w, id)!
        if (Array.from(room.party.values()).some((t) => rangeTo(t.p, post) < 1080))
          field.posts.set(id, post)
      }
    }
  }
  private harvest(room: Room) {
    const { war: w, time, field } = room
    if (time > w.nextAmbush && w.lost.length < w.sieges.length && !w.ambush) {
      const dice = rand(cellSeed(room.seed, 81, Math.floor(w.nextAmbush)))
      const targets = field.sounds.filter(
        (s) =>
          !s.stopped &&
          !s.grounded &&
          s.y < s.site.level + 18 &&
          Array.from(room.party.values()).some((t) => rangeTo(s, t.p) < 1040),
      )
      const m = targets[Math.floor(dice() * targets.length)]
      if (m) {
        w.ambush = { id: m.id, at: time, site: { x: m.site.x, z: m.site.z } }
        broadcast(room, 'Fremen raiders   ·   Spice field under attack')
      }
      w.nextAmbush = time + (m ? 445 + 584 * dice() : 51)
    }
    if (w.ambush) {
      const raid = w.ambush
      if (
        time >= raid.at + 16 &&
        losses(room.history, raid.id).lost > time &&
        [-1, 1].some((side) => !room.fieldLife.state.bodies[raiderId(raid.at, side, 0)])
      ) {
        award(room.history, 'wreck/' + raid.id + '@' + time.toFixed(3))
        room.dirty = true
      }
      if (time >= raid.at + 30) delete w.ambush
    }
    if (time < this.ambient) return
    this.ambient = time + 1.65
    for (const m of field.sounds) {
      if (
        m.stopped ||
        m.grounded ||
        [-1, 1].every((side) => room.fieldLife.state.bodies[deckId(m.id, side, 'Harkonnen')])
      )
        continue
      for (const t of room.party.values()) {
        if (t.trial || enlisted(t.j) || t.down || distance(t.p, m) > 106 || t.riding.active) continue
        const source = { x: m.x, y: m.y + (m.heavy ? 52 : 21), z: m.z }
        const aim = { x: t.p.x, y: t.p.y + 1.15, z: t.p.z }
        const hit = Math.sin(time * 4.8 + m.x) > -0.42
        if (!hit) aim.x += 3
        if (t.battle.incoming('lasgun', source, aim, 0.18, hit))
          t.battle.wound(0.168, t.p, false, t.j.shield, source)
      }
    }
  }
  private shock(room: Room, at: Direction, radius: number) {
    for (const t of room.party.values()) {
      const d = distance(t.p, at)
      if (t.trial || t.down || d >= radius) continue
      t.battle.wound(1.26 * (1 - d / radius), t.p, false, t.j.shield, at)
      if (!t.p.mounted && !t.p.floating && d < 0.77 * radius)
        t.p.footing.topple(t.p.z - at.z > 0 ? 1 : -1)
    }
  }
  private forces(room: Room, c: Clock) {
    const { field, time, war: w } = room
    if (w.victory !== undefined) return
    const party = Array.from(room.party.values()).filter(
      (t) => !t.trial && !t.down && rangeTo(t.p, city) < 2800,
    )
    if (party.length)
      for (let i = 0; i < aircraftCount; i++) {
        const f = flightLine(c, i)
        if (!f || f.wreck || this.wrecks.has(f.id) || !party.some((q) => distance(q.p, f) < 1650))
          continue
        field.hulls.push(
          hull(
            f.id,
            f,
            time,
            7 * f.scale,
            2.75 * f.scale,
            9 * f.scale,
            f.scale > 2 ? 3 : 1,
            'Assault wing',
          ),
        )
      }
    const walkers = party.filter((t) => !enlisted(t.j) && nearCourt(t.p, 240) && t.p.y < 155)
    if (walkers.length)
      for (let i = 0; i < pairs; i++) {
        const f = infantry(c, w, i, !c.reverse, time)
        if (!f || f.fall > 0 || !hostileSide(f.team)) continue
        let nearest = Infinity,
          target: Traveller | undefined
        for (const t of walkers) {
          const d = distance(f, t.p)
          if (d < nearest) {
            nearest = d
            target = t
          }
        }
        if (!target || nearest > 130) continue
        const ahead = (target.p.x - f.x) * Math.sin(f.yaw) + (target.p.z - f.z) * Math.cos(f.yaw)
        if (
          nearest < 1.91 &&
          f.swing > 0.67 &&
          ahead > nearest * 0.32 &&
          f.y <= target.p.y + 1.5 &&
          time >= (this.nextStrike.get(target) ?? 0)
        ) {
          target.battle.wound(0.22, target.p, true, false, f)
          this.nextStrike.set(target, time + 1.37)
        }
      }
    // Use shared elapsed time for missile launches and impacts. A column
    // waiting for an order must never inflict the same explosion twice.
    const before = this.lastAttack
    if (c.now > before && c.now - before < 0.2) {
      if (!c.reverse) {
        for (const round of bombardment) {
          if (round.impact <= before || round.impact > c.now) continue
          field.hit(round.to, 'crash')
          this.shock(room, round.to, 23 * round.scale)
        }
      }
      for (
        let i = Math.max(0, Math.floor((c.now - 4) / shotInterval));
        i <= Math.floor(c.now / shotInterval);
        i++
      ) {
        const shot = barrage(c, i)
        if (!shot || (this.wrecks.get(shot.ship) ?? Infinity) < time - (c.now - shot.start)) continue
        const at = shot.start + shot.duration
        if (at <= before || at > c.now) continue
        if (shot.gun) {
          const k = (i * 7) % emplacements.length
          if (!field.intact(defenceId(fleetAt(w, time), k), emplacements[k][0])) continue
          if (i % 5 === 1 && !this.wrecks.has(shot.ship))
            award(room.history, 'wreck/' + shot.ship + '@' + time.toFixed(3))
          continue
        }
        field.hit(shot.to, 'crash')
        this.shock(room, shot.to, 14)
      }
    }
    this.lastAttack = c.now
  }
  post(room: Room, p: Posting) {
    const { war: w, time } = room
    // Retain bodies at the site of the final engagement.
    if (w.conquest !== undefined && fallen(room.history.marks, p.id)) return true
    if (!deployed(w, p.id)) return false
    if (w.conquest !== undefined && p.role !== 'guard' && p.role !== 'artisan') return false
    if (time >= w.occupied && (p.id === 'marshal' || p.id.startsWith('city/'))) return false
    if (inSouth(p) && !p.id.startsWith('tribe/')) return false
    return true
  }
  prepare(room: Room, now: number) {
    const { war: w, field, time } = room
    this.losses(room)
    // A strike can reach the rider's post before a siege ever arrives.
    // Keep the crossing available to a late joiner in a devastated world.
    if (!lastHooks(w) && room.history.releasedAt !== undefined) {
      const teacher = riderPost(burrows[0])
      if (field.destroyed(teacher.x, teacher.z)) {
        w.missingRider = true
        room.dirty = true
      }
    }
    const stage = chapter(w, time)
    if (this.lastStage && stage !== this.lastStage) {
      if (stage === 'invasion') broadcast(room, 'Nightfall   ·   A fleet over Arrakeen')
      if (stage === 'occupation')
        broadcast(room, 'Arrakeen has fallen   ·   Rally the south or eliminate the occupiers')
    }
    this.lastStage = stage
    if (
      occupied(w, time) &&
      !w.prefectLost &&
      ((room.people.get('prefect')?.hp ?? 1) <= 0 ||
        field.destroyed(trialPost.x, trialPost.z) ||
        room.history.marks.includes('lost/prefect') ||
        fallen(room.history.marks, 'prefect'))
    ) {
      w.prefectLost = true
      room.dirty = true
    }
    if (occupied(w, time) && Array.from(room.party.values()).some((t) => rangeTo(t.p, trialPost) < 930))
      field.posts.set(trialPost.id, trialPost)
    else field.posts.delete(trialPost.id)
    for (const id of field.posts.keys()) if (id.startsWith('lance/')) field.posts.delete(id)
    if (time >= w.occupied && w.victory === undefined) {
      for (const post of remnant) {
        if (Array.from(room.party.values()).some((t) => rangeTo(t.p, post) < 930))
          field.posts.set(post.id, post)
        else field.posts.delete(post.id)
      }
    } else for (const post of remnant) field.posts.delete(post.id)
    if (hostile(w, time) && w.conquest === undefined) {
      this.patrols(room)
      // A column may hold at the gate indefinitely. The rest of the
      // north stays at war until the standard is raised in the court.
      this.siege(room, now)
      this.harvest(room)
    } else if (w.victory !== undefined && time - w.victory > 34) {
      delete w.siege
    }
    const c = battleClock(w, time)
    if (c.active) this.forces(room, c)
    else {
      delete w.dazzled
    }
    this.occupation.deploy(room)
    for (const [id, p] of field.posts) if (!this.post(room, p)) field.posts.delete(id)
  }
  finish(room: Room) {
    this.resistance.tally(room)
    if (room.war.conquest !== undefined) delete room.war.garrison
    else if (this.occupation.defeated(room)) liberate(room)
    checkBurners(room)
    for (const t of room.party.values()) {
      if (t.trial || t.down) continue
      const { p } = t
      if (t.riding.active && !inSouth(p) && latitude(p.x, p.z) > passage) {
        relocate(room, t, landing, -Math.PI / 2)
        t.life.water = Math.max(t.life.water, 0.61)
        t.note(
          councilLost(room.war)
            ? 'The council has fallen   ·   Return at the cistern'
            : enlisted(t.j)
              ? 'Southern outpost   ·   Return at the cistern'
              : 'Beyond the storm   ·   Find the council at the cistern',
        )
      }
    }
  }
}
