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
}

async function request<T>(change?: object): Promise<T> {
  const response = await fetch(
    '/api/run',
    change
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(change),
          keepalive: true,
        }
      : { cache: 'no-store' },
  )
  if (!response.ok) throw new Error('Run unavailable: ' + response.status)
  return response.json()
}

export async function session() {
  const run = await request<Run>()
  let acknowledged = run.explored.length
  let pending: Promise<void> = Promise.resolve()
  let latest = run.seq
  let failed = false
  function save(player: Player, survival: Survival, worm: Worm) {
    const { x, z, yaw, pitch } = player
    const { time, water } = survival
    const seq = ++latest
    // Resend outstanding cells until acknowledged, even on a pagehide save.
    // If offline for several minutes, prioritize the latest part of the route
    // so an oversized map can never block a water or death checkpoint.
    const end = run.explored.length
    const visits = run.explored.slice(Math.max(acknowledged, end - 512))
    pending = request<{ seq: number }>({
      id: run.id,
      seq,
      x,
      z,
      yaw,
      pitch,
      time,
      water,
      found: run.found,
      worm: worm.state,
      swallowed: worm.caught,
      visits,
    })
      .then(() => {
        acknowledged = Math.max(acknowledged, end)
        if (seq === latest) failed = false
      })
      .catch(() => {
        if (seq === latest) failed = true
      })
    return pending
  }
  return {
    run,
    save,
    get failed() {
      return failed
    },
    async restart() {
      await pending
      if (failed) throw new Error('Could not save death')
      await request({ id: run.id, restart: true })
    },
  }
}
