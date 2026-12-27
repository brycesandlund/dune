import { sector, enemyPositions } from './resistance.ts'
import { enlisted, needsOath, occupied, prefect, writ } from './house.ts'
import {
  lastHooks,
  councilLost,
  castGuide,
  blindness,
  chapter,
  cityAge,
  objective,
  orderAges,
  orderReady,
  rally,
  scouts,
  siegeUnderway,
  siegeEnds,
  type War,
} from './state.ts'
import { belt, crossing, passage, council, sura, latitude, inSouth, rangeTo, trail } from './atlas.ts'
import { burrows, city } from '../landmarks.ts'
import type { Channel } from '../online/channel.ts'
import { bearingLabel } from '../fieldTools.ts'
import { has, hooksDrawn, type Journey } from '../journey.ts'
import type { Player } from '../player.ts'
import type { Soundscape } from '../sound.ts'
import './hud.css'

const openings: Record<string, string> = {
  laststand: 'Right click   Thrust   ·   Defeat the last occupier',
  reinforcements: 'Dawn is near   ·   Tab   Check the garrison in field notes',
  visions: 'The harvester is lifting spice dust   ·   B   Leave the vision',
  meal: 'B   Share the meal   ·   E   Talk to the keeper',
  riding: 'W   Breach     ·     S   Dive     ·     A / D   Steer     ·     E   Release',
  crossing: 'A / D   Balance against the wind     ·     Hold S to brace',
  burner:
    'V   Fly     ·     Space / C   Rise / sink     ·     Click to arm burner   (bright flash in 12 s)',
  pass: 'E   Take supplies     ·     Q   Thumper     ·     Click to tune     ·     Enter   Plant',
  south: 'V   Land     ·     Approach the central cistern to meet the council',
  ordan: 'E   Talk to Prefect Ordan     ·     Keep weapons away and your shield off',
  sura: 'E   Talk to Sura     ·     Win the council’s support',
  nima: 'E   Speak to Chani about crossing the sand',
  hadir: 'E   Ask Stilgar about riding a maker',
  elya: 'E   Speak to Sister Jessica about the Voice',
  varro: 'E   Speak to Captain Gurney about his blade or the family secret',
  oath: 'E   Speak with Sura     ·     Ask her to bring the tribes north',
  retake: 'Advance with your troops     ·     E   Give the order at each standard',
  wildlife: 'Click for field scope     ·     Scroll to magnify     ·     Move slowly',
  siege: 'Hold left mouse to cut through the hull     ·     V   Fly     ·     Space / C   Rise / sink',
  raid: 'V   Fly     ·     Space / C   Rise / sink     ·     Click for field scope',
  invasion: 'WASD   Fly     ·     Space / C   Rise / sink     ·     Click to fire rockets',
  defence: 'WASD   Fly     ·     Space / C   Rise / sink     ·     Click to fire rockets',
  duel: 'Left mouse   Slice     ·     Right mouse   Thrust     ·     H   Shield',
  valley: 'WASD   Fly     ·     Space / C   Rise / sink     ·     Click for field scope',
  skyline: 'WASD   Fly     ·     Space / C   Rise / sink     ·     Click for field scope',
  patrol: 'Watch the landing     ·     Right click to aim     ·     Q   Next weapon',
}
export function campaignHint(visit: string | null) {
  return visit ? openings[visit] : undefined
}

export function campaignAction(w: War, p: Player, time: number, j: Journey, send: Channel['act']) {
  if (p.airborne || p.mounted) return
  const prompt = (label: string) => ({ label, run: () => send({ kind: 'signal' }) })
  if (occupied(w, time) && !w.prefectLost && j.marks.includes(writ) && rangeTo(p, prefect) < 3.25)
    return prompt('Enter the Trial   ·   Defeat is final')
  if (
    inSouth(p) &&
    rangeTo(p, council) < 11.8 &&
    (enlisted(j) || councilLost(w) || w.victory !== undefined)
  )
    return prompt('Return to South Pass')
  if (inSouth(p) && rangeTo(p, council) < 11.8 && !(occupied(w, time) && needsOath(w, j)))
    return prompt(
      time < w.occupied
        ? 'Return to the northern pass'
        : w.rallyAt
          ? 'Join the army in the north'
          : 'Rally the tribes and return north',
    )
  if (rangeTo(p, trail) < 11.7)
    return prompt(
      !has(j, 'ride') && (lastHooks(w) || enlisted(j))
        ? 'Take the last maker hooks'
        : 'Resupply for the crossing',
    )
  if (
    !enlisted(j) &&
    w.rallyAt &&
    !w.victory &&
    rangeTo(p, rally[w.orders.length]) < 16.85 &&
    orderReady(w, time)
  )
    return prompt(rally[w.orders.length].order)
}

const angle = (p: Player, at: { x: number; z: number }) => Math.atan2(at.x - p.x, at.z - p.z)
export function campaignHud(audio: Soundscape) {
  const eye = document.getElementById('afterimage')!
  const touch = matchMedia('(pointer: coarse)').matches
  const dim = document.getElementById('dimBurn') as HTMLInputElement
  const bar = document.getElementById('situation')!
  const line = bar.querySelector('strong')!
  const detail = bar.querySelector('span')!
  const pointer = bar.querySelector('i')!
  let tick = 0
  return (p: Player, j: Journey, time: number, c: Channel, live: boolean, riding: boolean) => {
    const w = j.war!
    const state = chapter(w, time)
    const burn = blindness(c.latest.self.sight, time)
    const alarm = w.burners.find((b) => time >= b.at - 12.2 && time <= b.at && rangeTo(b, p) < 622)
    const s = siegeUnderway(w)
    eye.style.opacity = burn.toFixed(4)
    eye.classList.toggle('dim', dim.checked)
    let heading = '',
      info = '',
      direction
    if (alarm) {
      const count = Math.ceil(alarm.at - time)
      heading = 'Stone burner   /   ' + count.toString().padStart(2, '0')
      info = Math.round(rangeTo(alarm, p)) + ' m   ·   Turn away or find cover'
      if (tick !== count && live) audio.alarm(count, false)
      tick = count
    } else if (tick) {
      if (live) audio.alarm(0, true)
      tick = 0
    }
    if (
      !heading &&
      burn > 0.1 &&
      c.latest.self.sight &&
      (burn === 1 || time <= c.latest.self.sight.at + c.latest.self.sight.seconds + 4)
    ) {
      const s = c.latest.self.sight
      heading = s.scar === 1 ? 'Sight lost' : s.scar > 0 ? 'Retinal damage' : 'Flash blindness'
      info =
        time < s.at + s.seconds && s.scar !== 1
          ? (s.scar > 0 ? 'Partial recovery in ' : 'Clearing in ') +
            Math.ceil(s.at + s.seconds - time) +
            ' s'
          : 'Permanent for this life'
    } else if (
      !heading &&
      state === 'free' &&
      (time - w.victory! < 60 || (enlisted(j) && !inSouth(p)))
    ) {
      heading = enlisted(j) ? 'Defeat   /   Arrakeen is free' : 'Victory   /   Arrakeen is free'
      info =
        w.rallyAt === undefined
          ? 'The last occupation force has fallen'
          : 'The southern tribes hold the north'
    } else if (!heading && state === 'conquest') {
      heading = enlisted(j) ? 'Victory   /   House Harkonnen' : 'Arrakis has fallen'
      info = 'No Fremen or Atreides forces remain'
    } else if (
      !heading &&
      enlisted(j) &&
      state !== 'free' &&
      w.resistance &&
      !riding &&
      !(hooksDrawn(j) && rangeTo(trail, p) < 380)
    ) {
      const next = sector(w, p, c.latest.actors)
      const at = w.resistance[0],
        fremen = w.resistance.slice(1).reduce((a, b) => a + b, 0)
      heading = 'Harkonnen   /   ' + next.name
      info =
        Math.round(rangeTo(next.point, p)) + ' m   ·   ' + at + ' Atreides   ·   ' + fremen + ' Fremen'
      direction = angle(p, next.point)
    } else if (
      !heading &&
      occupied(w, time) &&
      !w.prefectLost &&
      !j.equipped &&
      rangeTo(p, prefect) < 74
    ) {
      heading = 'Prefect Ordan'
      info = j.marks.includes(writ)
        ? touch
          ? 'The Trial awaits   ·   Tap to enter'
          : 'The Trial awaits   ·   E to enter'
        : touch
          ? 'Keep weapons away and shield off   ·   Tap to speak'
          : 'Keep weapons away and shield off   ·   E to speak'
      direction = angle(p, prefect)
    } else if (!heading && inSouth(p)) {
      heading = 'Southern hemisphere'
      const returning = w.rallyAt || w.victory !== undefined || councilLost(w)
      const petition = !returning && occupied(w, time) && needsOath(w, j)
      const destination = petition ? sura : council
      const label = returning
        ? 'Return north'
        : petition
          ? 'Find Sura by the cistern'
          : 'Council of the tribes'
      info = label + '   ·   ' + Math.round(rangeTo(destination, p)) + ' m'
      direction = angle(p, destination)
    } else if (!heading && !riding && latitude(p.x, p.z) > belt + 60) {
      heading = 'Storm belt'
      info = 'Only a worm can carry you through'
      direction = angle(p, trail)
    } else if (!heading && state === 'liberation' && !(s && rangeTo(p, burrows[s.index]) < 980)) {
      const flag = rally[w.orders.length]
      heading = flag.name + '   ·   ' + Math.round(rangeTo(flag, p)) + ' m'
      direction = angle(p, flag)
      const wait = Math.ceil(orderAges[w.orders.length] - cityAge(w, time))
      info = orderReady(w, time) ? flag.order : 'Hold with the southern columns   ·   ' + wait + ' s'
    } else if (!heading && state === 'invasion' && (rangeTo(p, city) < 2400 || time - w.invasion < 12)) {
      const a = cityAge(w, time)
      heading = 'Arrakeen   /   Under siege'
      info =
        a < 20
          ? 'Fleet above the basin'
          : a < 55
            ? 'Air defence engaged'
            : a < 162
              ? 'Sardaukar in the streets'
              : 'The last Atreides line'
    } else if (!heading && !p.mounted && j.tool === 'thumper' && rangeTo(trail, p) < 80) {
      heading = 'South pass'
      info = touch
        ? 'Face the arrow   ·   Tune to 60 m   ·   Tap Plant'
        : 'Face the arrow   ·   Tune to 60 m   ·   Enter to plant'
      direction = angle(p, crossing)
    } else if (!heading && !p.mounted && hooksDrawn(j) && rangeTo(trail, p) < 380) {
      const advice = castGuide(c.latest.worms, p)
      if (advice) {
        heading = advice.heading
        info = touch
          ? advice.info
              .replace('E   ·   Throw both hooks', 'Tap Cast')
              .replace('Space to jump', 'Tap Leap')
              .replace('E to cast', 'tap Cast')
          : advice.info
        direction = advice.direction
      } else if (rangeTo(trail, p) < 80) {
        heading = 'South pass'
        info = touch
          ? 'Face the arrow   ·   Next for thumper   ·   Tap Tune'
          : 'Face the arrow   ·   Q for thumper   ·   Click to tune'
        direction = angle(p, crossing)
      }
    }
    if (!heading && s && !enlisted(j)) {
      heading = burrows[s.index].name + '   /   ' + Math.max(0, Math.ceil(siegeEnds(s) - time)) + ' s'
      info = s.support ? 'Evacuate the sietch' : 'Destroy the siege ship'
      direction = angle(p, burrows[s.index])
    } else if (!heading && riding) {
      const goal = objective(w, time, p, true)
      const at = goal.point
      direction = angle(p, at)
      heading = latitude(p.x, p.z) > 4700 ? 'The storm belt' : goal.name
      info =
        heading === 'The storm belt'
          ? Math.max(0, Math.round(passage - latitude(p.x, p.z))) + ' m south'
          : bearingLabel(direction) + '   ·   ' + Math.round(rangeTo(p, at)) + ' m'
    }
    const g = w.garrison
    if (!heading && g && g.harkonnen + g.sardaukar <= 10 && !enlisted(j) && !inSouth(p)) {
      const next = enemyPositions(w, p, c.latest.actors)[0]
      if (next) {
        heading = next.name + '   /   ' + (g.harkonnen + g.sardaukar) + ' left'
        direction = angle(p, next)
        info = Math.round(rangeTo(p, next)) + ' m   ·   ' + bearingLabel(direction)
      }
    }
    if (!heading) {
      const warning = scouts(w, time)
      if (
        warning &&
        (warning.left > 225 || (warning.left <= 60 && warning.left > 48) || warning.left <= 11)
      ) {
        heading = warning.name
        info = warning.info
        direction = angle(p, warning.point)
      }
    }
    bar.hidden = !live || !heading
    if (bar.hidden) return
    if (line.textContent !== heading) line.textContent = heading
    if (detail.textContent !== info) detail.textContent = info
    pointer.hidden = direction === undefined
    if (direction !== undefined) pointer.style.transform = 'rotate(' + (direction - p.yaw) + 'rad)'
    bar.classList.toggle('urgent', !!alarm)
    bar.classList.toggle(
      'decided',
      (state === 'conquest' || state === 'free') &&
        time - (w.victory ?? w.conquest!) < 8 &&
        !alarm &&
        !burn,
    )
  }
}
