import { pursuing } from '../people/alarm.ts'
import { city } from '../plateau.ts'
import { hooksDrawn, type Journey } from '../journey.ts'
import type { War } from './state.ts'
import { guardPost, type Posting } from '../people/patrol.ts'
import { courierBasin } from '../geography.ts'

export const writ = 'seal/trial'
export const oath = 'seal/council'
export const iron = 'house/iron'
export const prefect = { x: city.x + 690, z: city.z }
export const speaker = (post: Pick<Posting, 'id' | 'role'>) => {
  if (post.id === 'tribe/0') return 'elder'
  if (post.id === 'prefect') return 'prefect'
  const role = post.role
  if (role === 'adept' || role === 'guide' || role === 'marshal' || role === 'rider') return role
}
export type Speaker = NonNullable<ReturnType<typeof speaker>>
export function occupied(w: War, time: number) {
  return (
    time >= w.occupied && w.victory === undefined && w.conquest === undefined && w.rallyAt === undefined
  )
}
export const enlisted = (j: Journey) => j.marks.includes(iron)
export const disarmed = (j: Journey) =>
  !j.equipped && !hooksDrawn(j) && j.tool !== 'burner' && j.tool !== 'seeker' && !j.shield
export const trialPost: Posting = {
  id: 'prefect',
  role: 'guard',
  variant: 1,
  ...prefect,
  yaw: Math.PI / 2,
  weapon: 'maula',
  route: [],
}
export function needsOath(w: War, j: Journey) {
  return w.petition && !enlisted(j) && !j.marks.includes(oath) && !w.speakerLost
}

// Remnants of the airfield detail regroup at the old landing pad. Keep
// stable IDs so deaths survive district streaming, disconnects and sieges.
export const remnant: Posting[] = [
  [197, -289],
  [211, -294],
  [223, -283],
  [201, -270],
  [212, -264],
  [226, -270],
].map(([x, z], i) => ({
  id: 'remnant/' + i,
  role: 'guard',
  x,
  z,
  variant: i % 3,
  yaw: i * 2.35,
  weapon: i === 1 ? 'lasgun' : i % 2 ? 'sword' : 'maula',
  route: [],
}))
// This camp has fixed inhabitants like the sietches. Its coordinates and
// patrol routes are independent of the procedural elevation at the site.
export const outriders = guardPost(courierBasin(() => 0)).filter((q) => q.role !== 'guard')

// An unarmed approach to the prefect is an invitation to parley.
export function threatens(j: Journey, who: { local: boolean; post: Posting }, provoked = false) {
  if (who.post.id === 'prefect' && !provoked && disarmed(j) && !pursuing(j, who)) return false
  return opposes(j, who)
}
export function opposes(j: Journey, who: { local: boolean; post: Posting }) {
  if (pursuing(j, who)) return true
  if (!enlisted(j)) return !who.local
  return who.local && who.post.role !== 'artisan'
}
