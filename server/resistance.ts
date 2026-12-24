import { sweepSeconds } from '../src/strikes.ts'
import { groups } from '../src/campaign/resistance.ts'
import { enlisted } from '../src/campaign/house.ts'
import type { Room } from './room.ts'

// Recount when the permanent ledger changes. Never count sleeping patrols,
// crowd meshes, or infinitely generated scouts as additional populations.
export class Resistance {
  private marks = -1
  private lost = -1
  private front = -1
  tally(room: Room) {
    const { war: w, history, time, field } = room
    if (w.victory !== undefined || w.conquest !== undefined || time < w.occupied) return
    const front =
      history.releasedAt === undefined ? -1 : Math.min(sweepSeconds, time - history.releasedAt)
    if (this.marks === history.marks.length && this.lost === w.lost.length && this.front === front)
      return
    // A strike targeting the southern camp can remove its speaker even
    // before the first defection. Don't direct visitors to a dead elder.
    if (!w.resistance && !Array.from(room.party.values()).some((t) => enlisted(t.j))) {
      if (this.front === front) return
      this.front = front
      if (!groups()[1].members.some((q) => field.destroyed(q.x, q.z))) return
    }
    this.front = front
    this.marks = history.marks.length
    this.lost = w.lost.length
    const missing = new Set<string>()
    for (const k of history.marks) {
      if (k.startsWith('fall/')) missing.add(k.slice(5, k.indexOf('@')))
      if (k.startsWith('lost/')) missing.add(k.slice(5))
    }
    // If a single teacher is lost in a multiplayer hunt, the other
    // travellers can still reach the south before the whole hall falls.
    if (
      groups()[1].members.some(
        (q) => q.id === 'tribe/0' && (missing.has(q.id) || field.destroyed(q.x, q.z)),
      )
    )
      w.speakerLost = true
    if (groups().some((g) => g.members.some((q) => q.role === 'rider' && missing.has(q.id))))
      w.missingRider = true
    const old = w.resistance
    const remaining = groups().map((g, i) => {
      if ('hall' in g && w.lost.includes(g.hall)) return 0
      const live = g.members.filter((q) => !missing.has(q.id) && !field.destroyed(q.x, q.z))
      if (!live.length && old?.[i])
        for (const t of room.party.values()) t.note(g.name + '   ·   Last position lost')
      return live.length
    })
    if (old && remaining.every((v, k) => v === old[k])) return
    w.resistance = remaining
    room.dirty = true
    if (remaining.some(Boolean)) return
    w.conquest = time
    w.patrols = []
    w.orders = []
    delete w.rallyAt
    delete w.ambush
    delete w.siege
    for (const t of room.party.values())
      t.note(
        enlisted(t.j) ? 'Victory   ·   House Harkonnen holds Arrakis' : 'The last resistance has fallen',
      )
  }
}
