import { enlisted, type Journey } from '../journey.ts'
import { blade } from '../arms.ts'
import type { Person } from './patrol.ts'
import type { Quarry } from '../campaign/fieldLife.ts'
import { hostileSide } from '../campaign/battle.ts'

// A personal list of witnesses. Retaining the post's allegiance prevents
// a relief guard inheriting a vendetta when the city changes hands.
export type Alarms = Record<string, { until: number; local: boolean }>
export const alarmSeconds = 75
export function pursuing(j: Journey, who: Pick<Person, 'post' | 'local'>) {
  return j.alarms?.[who.post.id]?.local === who.local
}
export function expireAlarms(j: Journey, now: number) {
  if (!j.alarms) return
  for (const [id, alarm] of Object.entries(j.alarms)) if (now >= alarm.until) delete j.alarms[id]
  if (!Object.keys(j.alarms).length) j.alarms = undefined
}

// The victim can fight back. Neighbours rally to a person they live or
// serve with, even if that person was part of the instanced street crowd.
export function alertWitnesses(
  j: Journey,
  people: Iterable<Person>,
  victim: Person | Quarry,
  now: number,
) {
  if ('kind' in victim && victim.kind !== 'human') return false
  const local = 'post' in victim ? victim.local : victim.team ? !hostileSide(victim.team) : true
  // Fighting an opposing faction is open combat. Only a betrayal
  // needs to turn otherwise friendly witnesses against this traveller.
  if (local === enlisted(j)) return false
  const witnesses: { who: Person; distance: number }[] = []
  for (const who of people) {
    if (
      who.traveller ||
      who.hp <= 0 ||
      who.duty ||
      who.dropped ||
      who.post.role === 'artisan' ||
      who.local !== local
    )
      continue
    const distance = Math.hypot(who.x - victim.x, who.y - victim.y, who.z - victim.z)
    const reach = who.post.id.startsWith('ward/') ? 165 : 100
    if (distance <= reach) witnesses.push({ who, distance })
  }
  witnesses.sort((a, b) => a.distance - b.distance)
  let raised = false
  for (const { who } of witnesses.slice(0, 6)) {
    if (!pursuing(j, who)) raised = true
    j.alarms ??= {}
    j.alarms[who.post.id] = { local, until: now + alarmSeconds }
  }
  return raised
}

export function pursue(who: Person) {
  if (who.order || who.dropped || who.stunned > 0 || who.hp <= 0) return
  if (who.post.role === 'keeper') who.disarmed = false
  if (!who.disarmed) who.alert = Math.max(who.alert, blade(who.post.weapon) ? 4 : 2)
}
