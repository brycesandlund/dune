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
}

async function request(change?: object): Promise<Run> {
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
  const run = await request()
  let pending: Promise<void> = Promise.resolve()
  let latest = run.seq
  let failed = false
  function save(player: Player, survival: Survival) {
    const { x, z, yaw, pitch } = player
    const { time, water } = survival
    const seq = ++latest
    pending = request({ id: run.id, seq, x, z, yaw, pitch, time, water, found: run.found })
      .then(() => {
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
