import { blade, weapons, type Weapon } from '../src/arms.ts'
import { cover, distance, toward } from '../src/combat.ts'
import { diameters, firstCrawlerSize } from '../src/fieldTools.ts'
import { clamp } from '../src/geography.ts'
import { has, draw, award, recovered, releaseReserve, launch, well } from '../src/journey.ts'
import { supplies, burrows } from '../src/landmarks.ts'
import { compel, respond, greeting, talkHeight, talkRange, type Lesson } from '../src/people/lessons.ts'
import { equipment, labels, reserve } from '../src/sites.ts'
import { isTarget } from '../src/strikes.ts'
import { thumperTarget } from '../src/works/operation.ts'
import { HEARING, REACH, RESUPPLY, type Action, type Input } from '../src/online/protocol.ts'
import type { Traveller } from './character.ts'
import type { Room } from './room.ts'

function validAction(a: Action) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return false
  const id = 'id' in a && typeof a.id === 'string' && a.id.length > 0 && a.id.length <= 80
  const line = 'line' in a && typeof a.line === 'string' && a.line.length > 0 && a.line.length <= 320
  switch (a.kind) {
    case 'jump':
    case 'rise':
    case 'mount':
    case 'shield':
    case 'drink':
      return true
    case 'take':
    case 'revive':
    case 'extract':
      return id
    case 'talk':
      return id && line && Number.isSafeInteger(a.turn) && a.turn >= 0
    case 'say':
      return line
    case 'thumper':
      return diameters.includes(a.diameter)
    case 'equip':
      return (
        a.item === undefined ||
        a.item === 'hooks' ||
        (typeof a.item === 'string' && Object.hasOwn(weapons, a.item))
      )
    case 'strike':
      return typeof a.target === 'string' && a.target.length < 24 && isTarget(a.target)
    case 'fire':
      return (
        (a.stab === undefined || typeof a.stab === 'boolean') &&
        (a.rocket === undefined || typeof a.rocket === 'boolean')
      )
    default:
      return false
  }
}
export function validInput(v: Input) {
  return (
    !!v &&
    v.type === 'input' &&
    Number.isSafeInteger(v.seq) &&
    v.seq > 0 &&
    Number.isInteger(v.mask) &&
    v.mask >= 0 &&
    v.mask <= 255 &&
    (v.aboard === undefined || typeof v.aboard === 'boolean') &&
    Number.isFinite(v.yaw) &&
    Math.abs(v.yaw) <= 1e6 &&
    Number.isFinite(v.pitch) &&
    Math.abs(v.pitch) <= (v.aboard ? 3.1 : 1.55) &&
    (v.actions === undefined ||
      (Array.isArray(v.actions) && v.actions.length <= 8 && v.actions.every(validAction)))
  )
}

function canReach(t: Traveller, at: { x: number; y: number; z: number }, range: number) {
  if (distance(t.p, at) > range) return false
  const from = { x: t.p.x, y: t.p.y + talkHeight, z: t.p.z },
    to = { x: at.x, y: at.y + talkHeight, z: at.z }
  const d = distance(from, to)
  return cover(t.battle.world, from, toward(from, to), d) >= d - 0.16
}
// Select a casualty on the authority, with the same line-of-sight and
// distance checks used when the revive action arrives. This keeps the
// prompt out of reach of a predicted client walking ahead of the server.
export function rescueTarget(room: Room, t: Traveller) {
  if (t.down || t.drink || t.p.mounted || t.p.footing.down) return
  let best = REACH,
    id: string | undefined
  for (const other of room.party.values()) {
    if (other === t || !other.down) continue
    const d = distance(t.p, other.p)
    if (d <= best && canReach(t, other.p, REACH)) {
      best = d
      id = other.identity.id
    }
  }
  return id
}
function take(room: Room, t: Traveller, id: string) {
  const { field, time, spent } = room
  const { p, life, found, j } = t
  const rack = field.racks.get(id)
  const site = field.stations.get(id)
  const item = rack ?? site
  if (!item) return
  const key = rack ? id : 'p' + Math.round(item.x) + ',' + Math.round(item.z)
  if (
    !field.intact(key, item) ||
    Math.hypot(p.x - item.x, p.z - item.z, p.y - field.floor(item.x, item.z)) > (rack ? 2.95 : 2.6)
  )
    return t.note('Move closer to the supply')
  if (spent.has(id)) return t.note('Someone has already taken this supply')
  if (rack) {
    if (!award(j, rack.id)) return
    if (Object.hasOwn(weapons, rack.id)) {
      t.battle.cancelAttack()
      draw(j, rack.id as Weapon)
    }
    life.stillsuit = has(j, 'stillsuit')
    const tip =
      rack.id === 'handbook'
        ? '  ·  Hold X to sandwalk'
        : rack.id === 'shield'
          ? '  ·  H to activate'
          : rack.id === 'stillsuit'
            ? '  ·  Water recovery active'
            : ''
    t.note(supplies[rack.id] + tip)
  } else if (site) {
    const gear = equipment(found)
    if (site.item) {
      if (gear[site.item]) return
      t.note(
        labels[site.item] +
          ' recovered' +
          (site.item === 'scope' ? '  ·  Q to look' : site.item === 'thumper' ? '  ·  T to set' : ''),
      )
    } else {
      if (gear.thermometer && life.water >= 0.999) return t.note('Water full')
      life.water = clamp(life.water + reserve)
      t.note(gear.thermometer ? 'Water recovered' : 'Water recovered  ·  Thermometer found')
    }
    if (!found.includes(id)) found.push(id)
  }
  spent.set(id, time + RESUPPLY)
  t.notes.push({ type: 'pickup', water: !!site && !site.item })
  room.dirty = true
}

export function act(room: Room, t: Traveller, a: Action) {
  const { field, party, time, history, people } = room
  const { p, j, battle } = t
  if (a.kind === 'say') {
    const text = a.line
      .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (!text || time - t.lastSay < 0.55) return
    t.lastSay = time
    for (const other of party.values())
      if (other.online && distance(p, other.p) <= HEARING && other.notes.length < 32)
        other.notes.push({ type: 'chat', name: t.identity.name, text })
    return
  }
  if (t.down || j.defeat || t.drink) return
  if (p.footing.down) {
    if (a.kind === 'rise' || a.kind === 'jump') p.footing.rise()
    return
  }
  if (a.kind === 'fire') {
    if (!t.riding.active)
      battle.shoot(
        p,
        room.pilot === t ? (a.rocket ? 'launcher' : 'lasgun') : j.equipped,
        undefined,
        !!a.stab,
      )
    return
  }
  if (a.kind === 'mount') {
    if (t.riding.use(room.worm, p)) {
      battle.cancelAttack()
      room.dirty = true
      return
    }
    const f = field.plane
    if (room.pilot === t) {
      const error = f.exit(p, (o, v, d) => field.trace(o, v, d, true))
      if (error) return t.note(error)
      room.pilot = undefined
      history.flight = f.ship
      t.note('On foot')
    } else if (room.pilot) {
      t.note('Ornithopter occupied')
      return
    } else if (f.nearby(p)) {
      room.pilot = t
      f.attach(p)
      j.shield = false
      t.note('Space to lift  ·  C to land  ·  E to leave')
    } else return
    battle.cancelAttack()
    room.dirty = true
    return
  }
  if (p.mounted) return
  switch (a.kind) {
    case 'jump':
      if (!p.airborne) {
        p.jump()
        t.jumps++
      }
      break
    case 'revive': {
      const other = Array.from(party.values()).find((q) => q.identity.id === a.id)
      if (!other || other === t || !other.down) return
      if (!canReach(t, other.p, REACH)) return t.note('Move closer to revive')
      other.revive()
      t.note('Revived ' + other.identity.name)
      room.dirty = true
      break
    }
    case 'shield':
      if (has(j, 'shield')) {
        j.shield = !j.shield
        t.note(j.shield ? 'Shield on  ·  Worms can hear it' : 'Shield off')
      }
      break
    case 'equip':
      if (draw(j, a.item)) battle.cancelAttack()
      break
    case 'take':
      take(room, t, a.id)
      break
    case 'thumper': {
      if (!equipment(t.found).thumper || time - t.lastPlant < 0.08) return
      t.lastPlant = time
      const target = a.diameter >= firstCrawlerSize ? thumperTarget(field.sounds, p, time) : undefined
      const error = room.worm.plant(field.ground, p, a.diameter, target?.at)
      t.note(error ?? 'Thumper planted  ·  Move sideways to clear the path')
      if (!error) room.dirty = true
      break
    }
    case 'talk': {
      const reply = (response: Lesson) => {
        if (t.notes.length < 32) t.notes.push({ type: 'reply', turn: a.turn, response })
      }
      const who = people.get(a.id)
      if (!who || who.hp <= 0 || who.footing.down || !canReach(t, who, who.local ? talkRange : 21))
        return reply({ words: 'Move closer to speak.' })
      const role = who.post.role
      const response = respond(role, a.line, j, t.history.get(a.id) ?? greeting(role, j))
      if (response.order) {
        compel(who, response.order)
        room.commanders.set(who, t)
      } else t.history.set(a.id, response.words)
      if (response.teach && award(j, response.teach)) {
        if (response.teach === 'ride') draw(j, 'hooks')
        room.dirty = true
      }
      reply(response)
      break
    }
    case 'extract': {
      const who = people.get(a.id)
      if (
        !has(j, 'extractor') ||
        !who ||
        who.local ||
        who.hp > 0 ||
        t.life.water >= 0.995 ||
        distance(who, p) > 2.7
      )
        return
      if (award(history, 'draw/' + a.id)) {
        t.life.water = clamp(t.life.water + recovered)
        t.notes.push({ type: 'pickup', water: true })
        t.note('Water reclaimed')
        room.dirty = true
      }
      break
    }
    case 'drink':
      if (
        !has(j, 'memory') &&
        burrows.some(
          (b, i) => !b.vault && field.dais(i) && distance(p, { ...well(b), y: b.level }) < 4.18,
        )
      ) {
        t.drink = time + 4.47
        battle.cancelAttack()
        room.dirty = true
      }
      break
    case 'strike': {
      const desk = launch()
      if (
        p.y < 5 &&
        Math.hypot(p.x - desk.x, p.z - desk.z) < 3.5 &&
        field.dais(2) &&
        releaseReserve(history, a.target, time, true)
      ) {
        t.notes.push({ type: 'relay', target: a.target })
        room.dirty = true
      } else t.note('Reserve unavailable')
      break
    }
  }
}
