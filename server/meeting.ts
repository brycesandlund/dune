import { relocate } from './campaign.ts'
import { council } from '../src/campaign/atlas.ts'
import { prefect } from '../src/campaign/house.ts'
import { mentors } from '../src/landmarks.ts'
import { DAY } from '../src/cycle.ts'
import type { Meeting } from '../src/online/protocol.ts'
import type { Room } from './room.ts'
import type { Traveller } from './character.ts'

// An unsaved conversation visit is a private room, never a playable seed.
// The server positions the visitor itself and runs the real range checks.
export function meeting(room: Room, t: Traveller, visit: Meeting) {
  const m = mentors()
  const { war: w } = room
  if (visit === 'sura' || visit === 'ordan') {
    room.time += 3 * DAY
    w.occupied = room.time - 182
    w.invasion = w.occupied - 224
    w.nextPatrol = w.nextAmbush = w.nextSiege = room.time + 720
  }
  const [point, yaw] = {
    nima: [m.guide, -0.32],
    elya: [m.adept, 0],
    hadir: [m.rider, 0],
    varro: [m.marshal, -Math.PI / 2],
    sura: [{ x: council.x, z: council.z + 6 }, 0],
    ordan: [prefect, -Math.PI / 2],
  }[visit] as [typeof m.rider, number]
  relocate(room, t, { x: point.x - Math.sin(yaw) * 2.34, z: point.z - Math.cos(yaw) * 2.34 }, yaw)
  room.tick(t.inputAt)
}
