import type { Journey } from './journey.ts'
import type { Worm, WormCheckpoint } from './worm.ts'
import type { Survival } from './cycle.ts'
import type { Player } from './player.ts'

interface Run {
  id: string
  seed: number
  seq: number
  calendar: number
  time: number
  water: number
  x: number
  z: number
  yaw: number
  pitch: number
  found: string[]
  explored: number[]
  worm?: WormCheckpoint
  swallowed?: boolean
  journey?: Journey
}

async function request<T>(change?: string): Promise<T> {
  const response = await fetch(
    '/api/run',
    change
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: change,
          keepalive: true,
        }
      : { cache: 'no-store' },
  )
  if (!response.ok) throw new Error('Run unavailable: ' + response.status)
  return response.json()
}

export async function session() {
  const run = await request<Run>()
  let staged = run.explored.length
  const recorded = { ...run.journey?.damage }
  const queue: string[] = []
  let pending: Promise<void> | undefined
  let latest = run.seq
  let failed = false
  let terminal = false
  // Locations, inventory and water are checked together on the server. A
  // pickup must reach it before a later checkpoint at a different location.
  // Freeze each delta right now, including the current worm/flight poses.
  function flush(): Promise<void> {
    if (pending) return pending
    if (!queue.length) return Promise.resolve()
    pending = (async () => {
      try {
        while (queue.length) {
          await request(queue[0])
          queue.shift()
        }
        failed = false
      } catch {
        // Retry from the first unacknowledged find on the next checkpoint.
        failed = true
      } finally {
        pending = undefined
      }
    })()
    return pending
  }
  function save(player: Player, survival: Survival, worm: Worm) {
    if (terminal) return flush()
    const { x, z, yaw, pitch } = player
    const { time, water } = survival
    const end = run.explored.length
    const visits = run.explored.slice(Math.max(staged, end - 512))
    const receipt = Array.from(crypto.getRandomValues(new Uint32Array(4)), (v) =>
      v.toString(16).padStart(8, '0'),
    ).join('')
    // Snapshot only newly scarred parcels. Revisiting a damaged city
    // should cost the same as visiting an intact one on the wire.
    const impacts: Journey['damage'] = {}
    const prior = run.journey?.damage
    if (prior)
      for (const key of Object.keys(prior)) {
        if (recorded[key] === prior[key]) continue
        recorded[key] = impacts[key] = prior[key]
      }
    queue.push(
      JSON.stringify({
        id: run.id,
        receipt,
        seq: ++latest,
        x,
        z,
        yaw,
        pitch,
        time,
        water,
        found: run.found,
        worm: worm.state,
        swallowed: worm.caught,
        journey: prior ? { ...run.journey, damage: undefined } : run.journey,
        impacts: prior ? impacts : undefined,
        visits,
      }),
    )
    staged = end
    terminal = worm.caught || water === 0 || !!run.journey?.defeat
    return flush()
  }
  return {
    run,
    save,
    get failed() {
      return failed
    },
    async restart() {
      await flush()
      if (failed) throw new Error('Could not save death')
      await request(JSON.stringify({ id: run.id, restart: true }))
    },
  }
}
