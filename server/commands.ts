import { launch as launchSeeker, endLink, sting } from './seeker.ts'
import { converse, remember } from './parley.ts'
import { yields } from '../src/campaign/fieldLife.ts'
import { duelAction } from '../src/trial/duel.ts'
import { balance, merchant, isWare, unavailable, wares, salvagePay, type Ware } from '../src/market.ts'
import { opposes, speaker } from '../src/campaign/house.ts'
import { trail, rangeTo } from '../src/campaign/atlas.ts'
import { signal } from './campaign.ts'
import { ignite } from './equipment.ts'
import { blade, weapons, type Weapon } from '../src/arms.ts'
import { pinSight, rememberSight } from '../src/visionMap.ts'
import { glimpses, inReach } from '../src/spice.ts'
import { distance } from '../src/combat.ts'
import { diameters, firstCrawlerSize } from '../src/fieldTools.ts'
import { clamp } from '../src/geography.ts'
import { collectDrop } from '../src/loot.ts'
import { placeDrop, withinReach } from '../src/drops.ts'
import {
  cycle,
  discard,
  ensureActive,
  isHandItem,
  itemName,
  pickUpDrop,
  toolHint,
} from '../src/loadout.ts'
import {
  has,
  ownsHooks,
  inHand,
  draw,
  award,
  recovered,
  releaseReserve,
  launch,
  well,
} from '../src/journey.ts'
import { board, disembark, operate } from './crew.ts'
import { drinkingWater, fountain, supplies, burrows } from '../src/landmarks.ts'
import { talkRange } from '../src/people/lessons.ts'
import { supply, rackSupply } from '../src/provisions.ts'
import {
  shareAmount,
  drinkStored,
  maxFlasks,
  packFlask,
  fillAtWell,
  flaskCount,
  isGun,
  needsRefit,
  refit,
} from '../src/stores.ts'
import { equipment, labels } from '../src/sites.ts'
import { isTarget } from '../src/strikes.ts'
import { thumperTarget } from '../src/works/operation.ts'
import {
  BEACON_SECONDS,
  HEARING,
  REACH,
  RESUPPLY,
  type Action,
  type Input,
} from '../src/online/protocol.ts'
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
    case 'punch':
    case 'refill':
    case 'drink':
    case 'float':
    case 'burner':
    case 'beacon':
    case 'seeker':
    case 'sting':
    case 'recall':
    case 'signal':
      return true
    case 'buy':
      return id && isWare(a.item)
    case 'share':
      return id && (a.gift === 'water' || a.gift === 'flask')
    case 'take':
    case 'revive':
    case 'extract':
    case 'eat':
      return id
    case 'silence':
      return Number.isSafeInteger(a.turn) && a.turn >= 0
    case 'talk':
      return id && line && Number.isSafeInteger(a.turn) && a.turn >= 0
    case 'say':
      return line
    case 'thumper':
      return diameters.includes(a.diameter)
    case 'pin':
      return glimpses.includes(a.scene)
    case 'cycle':
      return true
    case 'drop':
      return isHandItem(a.item)
    case 'strike':
      return typeof a.target === 'string' && a.target.length < 24 && isTarget(a.target)
    case 'reload':
      return a.rocket === undefined || typeof a.rocket === 'boolean'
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
    (v.arena === undefined || typeof v.arena === 'boolean') &&
    (v.remote === undefined || typeof v.remote === 'boolean') &&
    !(v.remote && (v.aboard || v.arena)) &&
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
  return inReach(t.battle, t.p, at, range)
}
// Select a casualty on the authority, with the same line-of-sight and
// distance checks used when the revive action arrives. This keeps the
// prompt out of reach of a predicted client walking ahead of the server.
export function rescueTarget(room: Room, t: Traveller) {
  if (t.trial || t.down || t.drink || t.p.mounted || t.p.footing.down) return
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
export function canShare(t: Traveller, other: Traveller) {
  if (
    t === other ||
    !t.online ||
    !other.online ||
    t.trial ||
    other.trial ||
    t.down ||
    other.down ||
    t.p.mounted ||
    other.p.mounted ||
    t.drink ||
    other.drink ||
    t.p.footing.down
  )
    return false
  return canReach(t, other.p, REACH)
}
function share(room: Room, t: Traveller, action: Extract<Action, { kind: 'share' }>) {
  const other = Array.from(room.party.values()).find((q) => q.identity.id === action.id)
  if (!other || !canShare(t, other)) return t.note('Move within 3 m of the traveller')
  let gift = 'a flask'
  if (action.gift === 'flask') {
    if (!t.j.flasks) return t.note('No spare flasks')
    if (!packFlask(other.j, other.life)) return t.note('Their flasks are full')
    t.j.flasks--
  } else {
    const amount = shareAmount(t.life.water, other.life.water)
    if (amount < 0.005) return t.note('No water to transfer')
    t.life.water -= amount
    other.life.water += amount
    drinkStored(t.j, t.life)
    gift = Math.round(amount * 100) + '% water'
  }
  t.note('Gave ' + gift + ' to ' + other.identity.name)
  other.note(t.identity.name + ' gave you ' + gift)
  other.notes.push({ type: 'pickup', water: true })
  room.dirty = true
}
function buy(room: Room, t: Traveller, id: string, item: Ware) {
  const trader = room.people.get(id)
  const { j, life, found } = t
  if (
    !trader ||
    !merchant(trader.post) ||
    trader.hp <= 0 ||
    trader.footing.down ||
    opposes(j, trader) ||
    !canReach(t, trader, talkRange) ||
    room.field.destroyed(trader.x, trader.z)
  )
    return t.note('Return to an open market stall')
  if (!isWare(item)) return
  const reason = unavailable(item, j, equipment(found))
  if (reason) return t.note(reason)
  switch (item) {
    case 'water':
      if (!packFlask(j, life)) return
      break
    case 'ammo': {
      const gun = j.equipped
      if (!isGun(gun)) return
      refit(j, gun)
      if (j.ammo?.[gun]?.loaded === 0) t.battle.reload()
      break
    }
    case 'fuel':
      refit(j, 'suspensor')
      break
    case 'paracompass':
    case 'hydration':
      found.push(item + ':market')
      break
    case 'stillsuit':
    case 'shield':
      if (!award(j, item)) return
      life.stillsuit = has(j, 'stillsuit')
      break
    default:
      if (!pickUpDrop(j, found, item)) return
      t.battle.cancelAttack()
  }
  const ware = wares[item]
  j.solari = balance(j) - ware.cost
  t.notes.push({ type: 'pickup', water: item === 'water' })
  t.note(ware.title + '  ·  Paid ' + ware.cost + ' solaris')
  room.dirty = true
}
function take(room: Room, t: Traveller, id: string) {
  const { field, time, spent } = room
  const { p, life, found, j } = t
  if (id.startsWith('drop/')) {
    const index = room.drops.findIndex((d) => d.id === id)
    const drop = room.drops[index]
    if (!drop) return t.note('Already picked up')
    if (!withinReach(p, drop, field, t.battle.world)) return t.note('Move closer to the item')
    const result = collectDrop(j, found, drop)
    if (!result)
      return t.note(
        drop.item === 'pack' ? 'Nothing else fits' : 'Already carrying ' + itemName(drop.item),
      )
    if (result.empty) room.drops.splice(index, 1)
    life.stillsuit = has(j, 'stillsuit')
    t.battle.cancelAttack()
    t.notes.push({ type: 'pickup', water: false })
    t.note('Picked up ' + result.label)
    room.dirty = true
    return
  }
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
  const water = !!site && !site.item
  const service = rack && has(j, rack.id)
  const { next } = rack ? rackSupply(room, id, rack.id, service) : supply(room, id, water)
  if (!next) return t.note('Supplies depleted')
  if (rack && service) {
    if (!needsRefit(j, rack.id)) return
    refit(j, rack.id)
    if (isGun(rack.id) && j.equipped === rack.id && j.ammo?.[rack.id]?.loaded === 0) t.battle.reload()
    t.note(rack.id === 'suspensor' ? 'Harness refueled' : supplies[rack.id] + '  ·  Reserve full')
  } else if (rack) {
    if (!award(j, rack.id)) return
    if (Object.hasOwn(weapons, rack.id)) {
      t.battle.cancelAttack()
      draw(j, rack.id as Weapon)
    }
    life.stillsuit = has(j, 'stillsuit')
    const tips: Partial<Record<typeof rack.id, string>> = {
      handbook: '  ·  X to toggle sandwalk',
      notes: '  ·  N to read',

      suspensor: '  ·  V to engage  ·  Refuel here',
      shield: '  ·  H to activate',
      stillsuit: '  ·  Water recovery active',
    }
    const tip =
      rack.id === 'extractor' || rack.id === 'burner' || rack.id === 'beacon' || rack.id === 'seeker'
        ? toolHint(rack.id, inHand(j))
        : (tips[rack.id] ?? '')
    // Currency comes from the physical case once per traveller. Dropping,
    // reloading or waiting for the contents to restock cannot mint money.
    const salvage = !t.salvaged.has(id)
    if (salvage) {
      t.salvaged.add(id)
      j.solari = balance(j) + salvagePay
    }
    t.note(supplies[rack.id] + tip + (salvage ? '  ·  +' + salvagePay + ' solaris' : ''))
  } else if (site) {
    const gear = equipment(found)
    if (site.item) {
      if (gear[site.item]) return
      t.note(
        labels[site.item] +
          ' recovered' +
          (site.item === 'scope' || site.item === 'thumper' ? toolHint(site.item, inHand(j)) : ''),
      )
    } else {
      const result = packFlask(j, life)
      if (!result) {
        if (gear.thermometer) return t.note('Flasks full')
        found.push(id)
        t.notes.push({ type: 'pickup', water: false })
        t.note('Thermometer found  ·  Flasks full')
        room.dirty = true
        return
      }
      t.note(result + '  ·  ' + flaskCount(j) + (!gear.thermometer ? '  ·  Thermometer found' : ''))
    }
    if (!found.includes(id)) found.push(id)
  }
  ensureActive(j, equipment(found))
  spent.set(next, time + (water ? 180 : RESUPPLY))
  t.notes.push({ type: 'pickup', water })
  room.dirty = true
}

export function act(room: Room, t: Traveller, a: Action) {
  const { field, party, time, history, people } = room
  const { p, j, battle } = t
  if (t.trial) {
    duelAction(t.trial, a)
    return
  }
  if (a.kind === 'say') {
    const text = a.line
      .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (!text || time - t.lastSay < 0.55) return
    t.lastSay = time
    for (const other of party.values())
      if (other.online && !other.trial && distance(p, other.p) <= HEARING && other.notes.length < 32)
        other.notes.push({ type: 'chat', name: t.identity.name, text })
    return
  }
  if (t.down || j.defeat || t.drink) return
  if (a.kind === 'pin') {
    if (pinSight(j, a.scene)) room.dirty = true
    return
  }
  if (p.footing.down) {
    if (a.kind === 'rise' || a.kind === 'jump') p.footing.rise()
    return
  }
  if (t.seeker) {
    if (a.kind === 'sting') return sting(t)
    if (t.seeker.dash || (a.kind !== 'recall' && a.kind !== 'cycle')) return
    endLink(t, time, 'Hunter-Seeker   ·   Recalled', false)
    if (a.kind === 'recall') return
  }
  if (a.kind === 'punch') return battle.punch(p)
  if (a.kind === 'seeker') return launchSeeker(room, t)
  if (a.kind === 'eat') {
    const vision = t.spice.eat(a.id, time, p, battle, people)
    if (vision) {
      rememberSight(j, vision.scene, p, room.field.ground, room.war.lost)
      t.notes.push({ type: 'vision', vision })
      room.dirty = true
    }
    return
  }
  if (a.kind === 'reload' || a.kind === 'fire') {
    if (t.craft) operate(t, room, a.kind === 'reload', !!a.rocket)
    else if (!p.mounted) {
      if (a.kind === 'reload') battle.reload()
      else battle.shoot(p, j.equipped, undefined, !!a.stab)
    }
    return
  }
  if (a.kind === 'mount') {
    if (t.craft) return disembark(room, t)
    if (p.floating) return t.note('Land first   ·   V to disengage')
    if (t.riding.use(room.worm, p)) {
      battle.cancelAttack()
      room.dirty = true
      return
    }
    return board(room, t)
  }
  if (p.mounted) {
    // Key edges survive a press and release between two 25 Hz inputs.
    const line = t.riding.active?.hooks
    if (a.kind === 'jump' && line?.secured && !line.arc && !line.exit) line.arc = 0.0001
    return
  }
  switch (a.kind) {
    case 'buy':
      return buy(room, t, a.id, a.item)
    case 'share':
      return share(room, t, a)
    case 'beacon': {
      if (!t.online || j.tool !== 'beacon' || !has(j, 'beacon')) return
      if (t.beacon && t.beacon.until > time) {
        t.beacon = undefined
        return t.note('Beacon off')
      }
      const wait = Math.ceil(t.lastBeacon + 5 - time)
      if (wait > 0) return t.note('Beacon recharging  ·  ' + wait + ' s')
      // Mark the transmitted spot once, never a live position feed. The
      // command takes no coordinates or identity from the client.
      const { x, y, z } = p
      const { id, name } = t.identity
      t.lastBeacon = time
      t.beacon = { id, name, x, y, z, until: time + BEACON_SECONDS }
      return t.note('Beacon sent  ·  Use again to cancel')
    }
    case 'burner':
      if (j.tool === 'burner') ignite(room, t)
      return
    case 'signal':
      signal(room, t)
      return
    case 'float':
      if (!has(j, 'suspensor')) return t.note('Find a suspensor harness in a salvage yard')
      if (!p.floating && j.fuel === 0) return t.note('Harness empty   ·   Refuel at a salvage yard')
      p.floating = !p.floating
      p.airborne = true
      p.vy = p.floating ? 4.1 : Math.min(0, p.vy)
      if (!p.floating) p.roll = 0
      t.note(
        p.floating
          ? 'Suspensors   ·   Space to rise   ·   C to descend   ·   Shift for speed'
          : 'Suspensors off',
      )
      room.dirty = true
      return
    case 'jump':
      if (!p.airborne || p.climbing) {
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
    case 'cycle': {
      const held = inHand(j)
      if (cycle(j, equipment(t.found))?.id === held) return
      battle.cancelAttack()
      room.dirty = true
      return
    }
    case 'drop': {
      if (p.airborne || p.floating) return t.note('Land before dropping equipment')
      const at = placeDrop(p, room.drops, field, battle.world)
      if (!at) return t.note('Clear some ground for the drop')
      const ammo = isGun(a.item) ? j.ammo?.[a.item] : undefined
      if (!discard(j, t.found, a.item)) return
      if (a.item === 'beacon') t.beacon = undefined
      room.drops.push({ ...at, id: 'drop/' + ++room.dropSerial, item: a.item, ammo })
      battle.cancelAttack()
      t.note('Dropped ' + itemName(a.item))
      room.dirty = true
      return
    }
    case 'take':
      take(room, t, a.id)
      break
    case 'thumper': {
      if (j.tool !== 'thumper' || !equipment(t.found).thumper || time - t.lastPlant < 0.08) return
      t.lastPlant = time
      const target = a.diameter >= firstCrawlerSize ? thumperTarget(field.sounds, p, time) : undefined
      // At the crossing a trained rider can use a travelling beat.
      // The worm still varies in heading and size, but exposes a flank.
      const travel = ownsHooks(j) && has(j, 'ride') && rangeTo(trail, p) < 80
      const error = room.worm.plant(field.ground, p, a.diameter, target?.at, travel)
      t.note(error ?? 'Thumper planted  ·  Move sideways to clear the path')
      if (!error) {
        if (travel && j.tool === 'thumper') draw(j, 'hooks')
        room.dirty = true
      }
      break
    }
    case 'silence':
      if (t.speaking?.turn === a.turn) t.silence()
      return
    case 'talk': {
      if (a.id === 'memory') return remember(room, t, a.line.trim(), a.turn)
      const who = people.get(a.id)
      const valid = () =>
        !!who &&
        people.get(a.id) === who &&
        who.hp > 0 &&
        !who.footing.down &&
        canReach(t, who, who.local || speaker(who.post) ? talkRange : 21)
      if (!who || !valid() || !a.line.trim()) {
        if (t.notes.length < 32)
          t.notes.push({ type: 'reply', turn: a.turn, response: { words: 'Move closer to speak.' } })
        return
      }
      converse(room, t, who, a.line.trim(), a.turn, valid)
      break
    }
    case 'extract': {
      if (!has(j, 'extractor') || t.life.water >= 0.995) return
      const who = people.get(a.id)
      const remains = room.fieldLife.remains(a.id)
      let value: number
      if (who && who.hp <= 0 && canReach(t, who, 2.7) && award(history, 'draw/' + a.id)) {
        value = recovered
      } else if (remains && canReach(t, remains, 2.7)) {
        room.fieldLife.state.bodies[a.id].drained = true
        value = yields[remains.kind]
      } else return
      const gain = Math.min(1 - t.life.water, value)
      t.life.water = clamp(t.life.water + gain)
      t.notes.push({ type: 'pickup', water: true })
      t.note('Water reclaimed  ·  +' + Number((gain * 100).toFixed(1)) + '%')
      room.dirty = true
      break
    }
    case 'refill':
      if (
        (t.life.water < 0.995 || (j.flasks ?? 0) < maxFlasks) &&
        burrows.some((b, i) => drinkingWater(p, b) && field.intactSection(i, fountain.section))
      ) {
        fillAtWell(j, t.life)
        t.notes.push({ type: 'pickup', water: true })
        t.note('Water full  ·  ' + flaskCount(j))
        room.dirty = true
      }
      break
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
